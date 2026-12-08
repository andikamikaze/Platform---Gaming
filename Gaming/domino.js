/* ==== GAME: domino.js ==== */
/* Domino - Draw / Block / All Fives. Solo vs bot or online (room). */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- domino (.dm-) ---- */
.dm{color:var(--gui-ink);font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.dm *{box-sizing:border-box}
.dm.game-fill>.dm-panel[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;padding:58px 12px 12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.dm.game-fill>.dm-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.dm .dm-panel[data-board] .gui-board-top{z-index:3}
.dm .dm-panel[data-board] .gui-ov{z-index:4}
.dm .dm-board{display:flex;flex-direction:column;gap:8px;flex:1 1 auto;min-height:0;min-width:0}
.dm .dm-opp{flex:none}
.dm .dm-label{display:block;margin-bottom:5px;color:var(--gui-muted);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase}
.dm .dm-row{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;min-width:0}
.dm .dm-chip{font:inherit}
.dm .dm-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--gui-green)}
.dm .dm-tile{flex:none;display:block;width:66px;height:44px;filter:drop-shadow(0 2px 2px rgba(0,0,0,.28))}
.dm .dm-vert{width:44px;height:88px}
.dm .dm-mini{width:42px;height:28px}
.dm .dm-vert.dm-mini{width:24px;height:48px}
.dm .dm-back{flex:none;width:42px;height:28px;border:1px solid #64748b;border-radius:5px;background:repeating-linear-gradient(45deg,#334155 0 5px,#475569 5px 10px);box-shadow:inset 0 0 0 2px #1e293b}
.dm .dm-chainwrap{display:flex;align-items:center;justify-content:center;gap:12px;flex:1 1 auto;min-height:100px;min-width:0;padding:6px 0;border-top:1px solid var(--gui-line);border-bottom:1px solid var(--gui-line)}
.dm .dm-chainbox{display:flex;align-items:center;flex:1 1 auto;min-width:0;overflow-x:auto;overflow-y:hidden;padding:6px 2px;touch-action:pan-x;scrollbar-width:thin}
.dm .dm-chain{display:flex;align-items:center;gap:2px;flex:none;margin:0 auto}
.dm .dm-empty{color:var(--gui-muted);font-size:22px}
.dm .dm-end{display:grid;place-items:center;flex:none;width:46px;height:46px;border:1px solid var(--gui-line);border-radius:50%;background:var(--gui-surface);color:var(--gui-ink);font:800 17px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation;transition:border-color .15s,background .15s,color .15s}
.dm .dm-end:hover:not(:disabled){border-color:var(--gui-accent)}
.dm .dm-end:disabled{opacity:.45;cursor:default}
.dm .dm-end.dm-live{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.dm .dm-msg{flex:none;min-height:18px;color:var(--gui-muted);font-size:11px;text-align:center}
.dm .dm-hand{flex-wrap:nowrap;justify-content:flex-start;justify-content:safe center;flex:none;gap:6px;min-height:52px;overflow-x:auto;padding:6px 2px;touch-action:pan-x;scrollbar-width:thin}
.dm .dm-cell{position:relative;display:block;flex:none;padding:2px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);line-height:0;cursor:pointer;transition:border-color .15s,transform .15s,opacity .15s}
.dm .dm-cell .dm-tile{width:60px;height:40px}
.dm .dm-cell:hover:not(.dm-dim){border-color:var(--gui-accent)}
.dm .dm-cell.dm-ok{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.dm .dm-cell.dm-dim{opacity:.42}
.dm .dm-cell.dm-sel{border-color:var(--gui-accent);outline:2px solid var(--gui-accent);outline-offset:2px;transform:translateY(-2px)}
.dm .dm-cell.dm-hint{border-color:var(--gui-amber)}
.dm .dm-hintbadge{position:absolute;top:-7px;right:-7px;padding:1px 4px;border:1px solid var(--gui-amber);border-radius:5px;background:var(--gui-surface);color:var(--gui-amber);font:800 9px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;line-height:1.4}
.dm .dm-controls{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;flex:none}
.dm .dm-nav{display:flex;gap:6px}
.dm .dm-primary{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.dm .dm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:6px 12px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.dm .dm-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.dm .dm-btn:disabled{opacity:.4;cursor:not-allowed}
.dm .dm-btn.dm-acc,.dm .dm-btn.dm-acc:hover:not(:disabled){border-color:var(--gui-accent);background:var(--gui-accent);color:var(--gui-on-primary)}
.dm .dm-btn.dm-acc:hover:not(:disabled){opacity:.9}
.dm .dm-btn kbd{padding:1px 4px;border:1px solid currentColor;border-radius:4px;font:inherit;opacity:.7}
.dm .dm-head h3{margin:0;color:var(--gui-ink);font-size:15px}
.dm .dm-stats{display:grid;gap:8px}
.dm .dm-stats p{margin:0;color:var(--gui-muted);font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.dm .dm-stack{display:grid;gap:8px}
.dm .dm-wide{width:100%}
.dm .dm-wait{color:var(--gui-muted);text-align:center}
.dm .dm-win{color:var(--gui-green)}
.dm .dm-lose{color:var(--gui-red)}
.dm .dm-cheats{display:grid;gap:8px}
.dm .dm-crow{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink)}
.dm .dm-sw{position:relative;flex:none;width:42px;height:24px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);cursor:pointer}
.dm .dm-sw span{position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--gui-muted);transition:transform .15s,background .15s}
.dm .dm-sw[aria-pressed="true"]{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.dm .dm-sw[aria-pressed="true"] span{transform:translateX(18px);background:var(--gui-accent)}
.dm .dm-small{min-height:30px;padding:4px 10px}
.dm .dm-peek{display:flex;flex-wrap:wrap;gap:4px;padding:8px;border:1px solid var(--gui-line);border-radius:10px}
.dm .dm-sep{margin:10px 0 2px;color:var(--gui-muted);font-size:10px;letter-spacing:.1em;text-transform:uppercase}
.dm .dm-foot{display:flex;align-items:center;justify-content:flex-end;gap:10px}
.dm .dm-note{color:var(--gui-muted);font-size:10px}
@media (max-width:640px){
  .dm.game-fill>.dm-panel[data-board]{padding:62px 8px 8px}
  .dm .dm-board{gap:6px}
  .dm .dm-tile{width:54px;height:36px}
  .dm .dm-vert{width:36px;height:72px}
  .dm .dm-mini{width:36px;height:24px}
  .dm .dm-vert.dm-mini{width:22px;height:44px}
  .dm .dm-cell .dm-tile{width:48px;height:32px}
  .dm .dm-chainwrap{gap:6px;min-height:80px;padding:4px 0}
  .dm .dm-end{width:44px;height:44px;font-size:15px}
  .dm .dm-label{font-size:9px}
  .dm .dm-btn{min-height:44px}
}
@media (pointer:coarse){
  .dm .dm-btn,.dm .dm-end,.dm .dm-sw{min-height:44px}
}
@media (prefers-reduced-motion:reduce){
  .dm *{transition-duration:.01ms!important}
}
`;


export const META = {
    id: "domino", // harus sama dengan nama file (tanpa .js)
    name: "Domino",
    category: "board",
    catLabel: "Board",
    desc: "Draw, Block, or All Fives domino - versus the bot or a friend.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="32" height="16" rx="3" fill="#f8fafc" stroke="#94a3b8"/><line x1="24" y1="8" x2="24" y2="24" stroke="#94a3b8"/><circle cx="16" cy="16" r="2.4" fill="#1e293b" stroke="none"/><circle cx="32" cy="12.5" r="2.4" fill="#1e293b" stroke="none"/><circle cx="32" cy="19.5" r="2.4" fill="#1e293b" stroke="none"/><rect x="14" y="28" width="20" height="14" rx="3" fill="#e2e8f0" stroke="#94a3b8" transform="rotate(-8 24 35)"/><circle cx="21" cy="35" r="2.2" fill="#1e293b" stroke="none"/><circle cx="28" cy="35" r="2.2" fill="#1e293b" stroke="none"/></svg>',
    bg: ["#7c2d12", "#78350f"],
};

/* ================= pure logic (serializable state) ================= */
const TARGET = 100;
const MODES = { draw: "Draw", block: "Block", fives: "All Fives" };

/* ================= campaign: 100 predefined + endless 101+ ================= */
const SAVE_KEY = "dominoCampaign_v1";
const LEGACY_KEYS = ["dominoBest", "dominoProgress", "dominoSave"]; // no old campaign, but clear just in case

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function rngFor(seed) { return mulberry32((seed | 0) || 1); }
function shuffleSeeded(arr, rnd) {
  const c = arr.slice();
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}
function loadProgress() {
  try {
    for (const k of LEGACY_KEYS) { try { localStorage.removeItem(k); } catch (_) {} }
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { unlocked: 1 };
    const p = JSON.parse(raw);
    return { unlocked: Math.max(1, Math.min(9999, Math.floor(+p.unlocked || 1))) };
  } catch (_) { return { unlocked: 1 }; }
}
function saveProgress(unlocked) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ unlocked: Math.max(1, Math.floor(unlocked)) })); } catch (_) {}
}

const LEVELS = [
  {id:1,name:"First Draw",mode:"draw",ai:"easy",seed:1001,turn:0,objective:{type:'win'}},
  {id:2,name:"Open Hand",mode:"draw",ai:"easy",seed:1018,turn:0,objective:{type:'win'}},
  {id:3,name:"Double Start",mode:"draw",ai:"easy",seed:1035,turn:0,objective:{type:'win'}},
  {id:4,name:"Clean Match",mode:"draw",ai:"easy",seed:1052,turn:0,objective:{type:'win'}},
  {id:5,name:"Easy Yard",mode:"draw",ai:"easy",seed:1069,turn:0,objective:{type:'win'}},
  {id:6,name:"Steady Play",mode:"draw",ai:"easy",seed:1086,turn:0,objective:{type:'win'}},
  {id:7,name:"Low Pips",mode:"draw",ai:"easy",seed:1103,turn:0,objective:{type:'win'}},
  {id:8,name:"Quick Domino",mode:"draw",ai:"easy",seed:1120,turn:0,objective:{type:'win'}},
  {id:9,name:"Safe Pass",mode:"draw",ai:"easy",seed:1137,turn:0,objective:{type:'win'}},
  {id:10,name:"Warm Up",mode:"draw",ai:"easy",seed:1154,turn:0,objective:{type:'win'}},
  {id:11,name:"Block Intro",mode:"block",ai:"easy",seed:2001,turn:0,objective:{type:'win'}},
  {id:12,name:"No Yard",mode:"block",ai:"easy",seed:2020,turn:1,objective:{type:'win'}},
  {id:13,name:"Tight Block",mode:"block",ai:"easy",seed:2039,turn:0,objective:{type:'win'}},
  {id:14,name:"Hold Line",mode:"block",ai:"easy",seed:2058,turn:1,objective:{type:'win'}},
  {id:15,name:"Close Ends",mode:"block",ai:"easy",seed:2077,turn:0,objective:{type:'win'}},
  {id:16,name:"Block Patience",mode:"block",ai:"normal",seed:2096,turn:1,objective:{type:'win'}},
  {id:17,name:"Narrow Path",mode:"block",ai:"normal",seed:2115,turn:0,objective:{type:'win'}},
  {id:18,name:"Double Block",mode:"block",ai:"normal",seed:2134,turn:1,objective:{type:'win'}},
  {id:19,name:"End Control",mode:"block",ai:"normal",seed:2153,turn:0,objective:{type:'win'}},
  {id:20,name:"Block Test",mode:"block",ai:"normal",seed:2172,turn:1,objective:{type:'win'}},
  {id:21,name:"Draw Duel",mode:"draw",ai:"normal",seed:3001,turn:1,objective:{type:'win'}},
  {id:22,name:"Mid Yard",mode:"draw",ai:"normal",seed:3024,turn:0,objective:{type:'win'}},
  {id:23,name:"Pip Race",mode:"draw",ai:"normal",seed:3047,turn:0,objective:{type:'win'}},
  {id:24,name:"Chain Builder",mode:"draw",ai:"normal",seed:3070,turn:1,objective:{type:'win'}},
  {id:25,name:"Smart Draw",mode:"draw",ai:"normal",seed:3093,turn:0,objective:{type:'win'}},
  {id:26,name:"Turn Swing",mode:"draw",ai:"normal",seed:3116,turn:0,objective:{type:'win'}},
  {id:27,name:"Mixed Hand",mode:"draw",ai:"normal",seed:3139,turn:1,objective:{type:'win'}},
  {id:28,name:"Double Trouble",mode:"draw",ai:"normal",seed:3162,turn:0,objective:{type:'win'}},
  {id:29,name:"Draw Pressure",mode:"draw",ai:"normal",seed:3185,turn:0,objective:{type:'win'}},
  {id:30,name:"Midgame",mode:"draw",ai:"normal",seed:3208,turn:1,objective:{type:'win'}},
  {id:31,name:"Clean Win",mode:"draw",ai:"normal",seed:4001,turn:0,objective:{type:'win_margin',margin:5}},
  {id:32,name:"Pip Margin",mode:"draw",ai:"normal",seed:4030,turn:0,objective:{type:'win_margin',margin:7}},
  {id:33,name:"Wide Gap",mode:"draw",ai:"normal",seed:4059,turn:0,objective:{type:'win_margin',margin:9}},
  {id:34,name:"Big Domino",mode:"draw",ai:"normal",seed:4088,turn:0,objective:{type:'win_margin',margin:11}},
  {id:35,name:"Strong Finish",mode:"draw",ai:"normal",seed:4117,turn:0,objective:{type:'win_margin',margin:13}},
  {id:36,name:"Fives Intro",mode:"fives",ai:"normal",seed:5001,turn:0,objective:{type:'win'}},
  {id:37,name:"Count Five",mode:"fives",ai:"normal",seed:5032,turn:1,objective:{type:'win'}},
  {id:38,name:"Score Ten",mode:"fives",ai:"normal",seed:5063,turn:0,objective:{type:'win'}},
  {id:39,name:"End Sum",mode:"fives",ai:"normal",seed:5094,turn:1,objective:{type:'win'}},
  {id:40,name:"Fives Flow",mode:"fives",ai:"normal",seed:5125,turn:0,objective:{type:'win'}},
  {id:41,name:"Board Math",mode:"fives",ai:"normal",seed:5156,turn:1,objective:{type:'win'}},
  {id:42,name:"Five Patch",mode:"fives",ai:"normal",seed:5187,turn:0,objective:{type:'win'}},
  {id:43,name:"Pip Count",mode:"fives",ai:"normal",seed:5218,turn:1,objective:{type:'win'}},
  {id:44,name:"Fives Duel",mode:"fives",ai:"normal",seed:5249,turn:0,objective:{type:'win'}},
  {id:45,name:"Score Rush",mode:"fives",ai:"normal",seed:5280,turn:1,objective:{type:'win'}},
  {id:46,name:"Score 10",mode:"fives",ai:"normal",seed:6001,turn:0,objective:{type:'score_round',points:10}},
  {id:47,name:"Score 15",mode:"fives",ai:"normal",seed:6038,turn:0,objective:{type:'score_round',points:15}},
  {id:48,name:"Score 20",mode:"fives",ai:"normal",seed:6075,turn:0,objective:{type:'score_round',points:20}},
  {id:49,name:"Score 25",mode:"fives",ai:"normal",seed:6112,turn:0,objective:{type:'score_round',points:25}},
  {id:50,name:"Score 30",mode:"fives",ai:"normal",seed:6149,turn:0,objective:{type:'score_round',points:30}},
  {id:51,name:"Hard Block",mode:"block",ai:"normal",seed:7001,turn:1,objective:{type:'win'}},
  {id:52,name:"No Rescue",mode:"block",ai:"normal",seed:7042,turn:0,objective:{type:'win'}},
  {id:53,name:"Tight Yardless",mode:"block",ai:"normal",seed:7083,turn:1,objective:{type:'win'}},
  {id:54,name:"Locked Gate",mode:"block",ai:"normal",seed:7124,turn:0,objective:{type:'win'}},
  {id:55,name:"Block Mind",mode:"block",ai:"hard",seed:7165,turn:1,objective:{type:'win'}},
  {id:56,name:"End Trap",mode:"block",ai:"hard",seed:7206,turn:0,objective:{type:'win'}},
  {id:57,name:"Cold Block",mode:"block",ai:"hard",seed:7247,turn:1,objective:{type:'win'}},
  {id:58,name:"Block Wall",mode:"block",ai:"hard",seed:7288,turn:0,objective:{type:'win'}},
  {id:59,name:"Dead End",mode:"block",ai:"hard",seed:7329,turn:1,objective:{type:'win'}},
  {id:60,name:"Block Master",mode:"block",ai:"hard",seed:7370,turn:0,objective:{type:'win'}},
  {id:61,name:"Block Margin",mode:"block",ai:"hard",seed:8001,turn:0,objective:{type:'win_margin',margin:4}},
  {id:62,name:"Pip Squeeze",mode:"block",ai:"hard",seed:8044,turn:0,objective:{type:'win_margin',margin:6}},
  {id:63,name:"Lean Win",mode:"block",ai:"hard",seed:8087,turn:0,objective:{type:'win_margin',margin:8}},
  {id:64,name:"Tight Margin",mode:"block",ai:"hard",seed:8130,turn:0,objective:{type:'win_margin',margin:10}},
  {id:65,name:"Block Crush",mode:"block",ai:"hard",seed:8173,turn:0,objective:{type:'win_margin',margin:12}},
  {id:66,name:"Hard Draw",mode:"draw",ai:"hard",seed:9001,turn:0,objective:{type:'win'}},
  {id:67,name:"Deep Yard",mode:"draw",ai:"hard",seed:9048,turn:1,objective:{type:'win'}},
  {id:68,name:"Bot Pressure",mode:"draw",ai:"hard",seed:9095,turn:0,objective:{type:'win'}},
  {id:69,name:"Long Chain",mode:"draw",ai:"hard",seed:9142,turn:1,objective:{type:'win'}},
  {id:70,name:"Draw Grind",mode:"draw",ai:"hard",seed:9189,turn:0,objective:{type:'win'}},
  {id:71,name:"Late Draw",mode:"draw",ai:"hard",seed:9236,turn:1,objective:{type:'win'}},
  {id:72,name:"Risky Yard",mode:"draw",ai:"hard",seed:9283,turn:0,objective:{type:'win'}},
  {id:73,name:"Hard Hand",mode:"draw",ai:"hard",seed:9330,turn:1,objective:{type:'win'}},
  {id:74,name:"Draw Storm",mode:"draw",ai:"hard",seed:9377,turn:0,objective:{type:'win'}},
  {id:75,name:"Endgame Draw",mode:"draw",ai:"hard",seed:9424,turn:1,objective:{type:'win'}},
  {id:76,name:"Hard Margin",mode:"draw",ai:"hard",seed:10001,turn:0,objective:{type:'win_margin',margin:8}},
  {id:77,name:"Pip Master",mode:"draw",ai:"hard",seed:10054,turn:0,objective:{type:'win_margin',margin:10}},
  {id:78,name:"Big Gap",mode:"draw",ai:"hard",seed:10107,turn:0,objective:{type:'win_margin',margin:12}},
  {id:79,name:"Dominant",mode:"draw",ai:"hard",seed:10160,turn:0,objective:{type:'win_margin',margin:14}},
  {id:80,name:"Crushing Win",mode:"draw",ai:"hard",seed:10213,turn:0,objective:{type:'win_margin',margin:16}},
  {id:81,name:"Fives Hard",mode:"fives",ai:"hard",seed:11001,turn:1,objective:{type:'win'}},
  {id:82,name:"Sharp Count",mode:"fives",ai:"hard",seed:11060,turn:0,objective:{type:'win'}},
  {id:83,name:"Fives Trap",mode:"fives",ai:"hard",seed:11119,turn:1,objective:{type:'win'}},
  {id:84,name:"Score Fight",mode:"fives",ai:"hard",seed:11178,turn:0,objective:{type:'win'}},
  {id:85,name:"Hard Fives",mode:"fives",ai:"hard",seed:11237,turn:1,objective:{type:'win'}},
  {id:86,name:"Score 20 Hard",mode:"fives",ai:"hard",seed:11296,turn:0,objective:{type:'score_round',points:20}},
  {id:87,name:"Score 25 Hard",mode:"fives",ai:"hard",seed:11355,turn:1,objective:{type:'score_round',points:25}},
  {id:88,name:"Score 30 Hard",mode:"fives",ai:"hard",seed:11414,turn:0,objective:{type:'score_round',points:30}},
  {id:89,name:"Fives Edge",mode:"fives",ai:"hard",seed:11473,turn:1,objective:{type:'win'}},
  {id:90,name:"Fives Pro",mode:"fives",ai:"hard",seed:11532,turn:0,objective:{type:'win'}},
  {id:91,name:"Final Draw",mode:"draw",ai:"hard",seed:12001,turn:1,objective:{type:'win'}},
  {id:92,name:"Final Block",mode:"block",ai:"hard",seed:12062,turn:0,objective:{type:'win'}},
  {id:93,name:"Final Fives",mode:"fives",ai:"hard",seed:12123,turn:1,objective:{type:'win'}},
  {id:94,name:"Margin Test",mode:"draw",ai:"hard",seed:12184,turn:0,objective:{type:'win_margin',margin:12}},
  {id:95,name:"Block Siege",mode:"block",ai:"hard",seed:12245,turn:1,objective:{type:'win_margin',margin:10}},
  {id:96,name:"Score 35",mode:"fives",ai:"hard",seed:12306,turn:0,objective:{type:'score_round',points:35}},
  {id:97,name:"Last Draw",mode:"draw",ai:"hard",seed:12367,turn:1,objective:{type:'win'}},
  {id:98,name:"Last Block",mode:"block",ai:"hard",seed:12428,turn:0,objective:{type:'win'}},
  {id:99,name:"Last Fives",mode:"fives",ai:"hard",seed:12489,turn:1,objective:{type:'score_round',points:30}},
  {id:100,name:"Grand Domino",mode:"draw",ai:"hard",seed:12550,turn:0,objective:{type:'win_margin',margin:15}},
];

function makeEndlessLevel(n) {
  // Deterministic/seeded endless generator from level 101+ (no new files).
  const i = n - 101;
  const modes = ["draw", "block", "fives"];
  const mode = modes[i % 3];
  const ai = i % 5 === 0 ? "hard" : (i % 2 === 0 ? "hard" : "normal");
  const turn = i % 2 === 0 ? 0 : 1;
  const seed = 20000 + n * 97;
  let objective = { type: "win" };
  if (mode === "fives" && i % 4 === 1) objective = { type: "score_round", points: Math.min(60, 20 + Math.floor(i / 3) * 5) };
  else if (i % 4 === 3) objective = { type: "win_margin", margin: Math.min(25, 6 + Math.floor(i / 4) * 2) };
  return { id: n, name: "Endless " + n, mode, ai, seed, turn, objective, endless: true };
}
function getLevel(n) {
  const num = Math.max(1, Math.floor(+n || 1));
  if (num <= LEVELS.length) return { ...LEVELS[num - 1], num, endless: false };
  return { ...makeEndlessLevel(num), num, endless: true };
}
function objectiveText(obj) {
  if (!obj) return "Win the round";
  if (obj.type === "win_margin") return "Win by margin " + obj.margin + "+ pips";
  if (obj.type === "score_round") return "Score " + obj.points + "+ points this round";
  return "Win the round";
}
function objectiveMet(state, mySeat) {
  const obj = state.level?.objective || { type: "win" };
  const e = state.endInfo;
  if (!e) return false;
  if (obj.type === "score_round") {
    // success if player gained enough points during the round (All Fives)
    const gained = state.roundPoints ? (state.roundPoints[mySeat] || 0) : 0;
    return gained >= (obj.points || 0);
  }
  if (e.winner !== mySeat) return false;
  if (obj.type === "win_margin") {
    const myP = e.pips[mySeat] ?? 0;
    const opP = e.pips[1 - mySeat] ?? 0;
    return (opP - myP) >= (obj.margin || 0);
  }
  return true; // win
}
const pips = (t) => t.a + t.b;
const sum = (h) => h.reduce((x, t) => x + pips(t), 0);
const round5 = (n) => Math.round(n / 5) * 5;
const clone = (o) => JSON.parse(JSON.stringify(o));

function makeSet() {
    const t = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push({ a, b });
    return t;
}
function shuffle(arr) {
    const c = arr.slice();
    for (let i = c.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
}
function blank(hostSeat) {
    return {
        phase: "menu", mode: null, hostSeat,
        hands: [[], []], boneyard: [], chain: [],
        leftEnd: null, rightEnd: null, turn: 0,
        score: [0, 0], passes: 0, over: false, winner: null,
        locked: false, round: 0, last: null, endInfo: null,
        level: null, campaign: false, roundPoints: [0, 0], ai: "normal",
        campaignResult: null,
    };
}
/* Deal a round. When `level` is provided (campaign), deal is deterministic/seeded. */
function deal(mode, hostSeat, round = 1, score = [0, 0], opts = {}) {
    const level = opts.level || null;
    const seed = (level && level.seed != null) ? level.seed : (opts.seed != null ? opts.seed : null);
    const deck = seed != null ? shuffleSeeded(makeSet(), rngFor(seed)) : shuffle(makeSet());
    let turn;
    if (level && level.turn !== undefined && level.turn !== "random") turn = Number(level.turn) ? 1 : 0;
    else if (opts.turn !== undefined && opts.turn !== "random") turn = Number(opts.turn) ? 1 : 0;
    else turn = (seed != null ? rngFor(seed + 999)() : Math.random()) < 0.5 ? 0 : 1;
    return {
        ...blank(hostSeat), phase: "play", mode,
        hands: [deck.slice(0, 7), deck.slice(7, 14)],
        boneyard: deck.slice(14),
        turn,
        score: score.slice(), round,
        level,
        campaign: Boolean(opts.campaign),
        ai: (level && level.ai) || opts.ai || "normal",
        roundPoints: [0, 0],
        campaignResult: null,
    };
}
function playable(s, i) {
    const out = [];
    if (!s.chain.length) {
        s.hands[i].forEach((t, k) => out.push({ side: "R", tileIdx: k }));
        return out;
    }
    s.hands[i].forEach((t, k) => {
        if (t.a === s.leftEnd || t.b === s.leftEnd) out.push({ side: "L", tileIdx: k });
        if (t.a === s.rightEnd || t.b === s.rightEnd) out.push({ side: "R", tileIdx: k });
    });
    return out;
}
function place(s, i, tileIdx, side) {
    if (!playable(s, i).some((m) => m.tileIdx === tileIdx && m.side === side))
        return { err: "illegal" };
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    const tile = hands[i].splice(tileIdx, 1)[0];
    const chain = s.chain.map((e) => ({ ...e }));
    let L = s.leftEnd, R = s.rightEnd;
    if (!chain.length) {
        chain.push({ L: tile.a, R: tile.b }); L = tile.a; R = tile.b;
    } else if (side === "L") {
        const e = tile.a === L ? { L: tile.b, R: tile.a } : { L: tile.a, R: tile.b };
        chain.unshift(e); L = e.L;
    } else {
        const e = tile.a === R ? { L: tile.a, R: tile.b } : { L: tile.b, R: tile.a };
        chain.push(e); R = e.R;
    }
    let gained = 0;
    if (s.mode === "fives") {
        const tot = L + R;
        if (tot > 0 && tot % 5 === 0) gained = tot;
    }
    const score = s.score.slice();
    const roundPoints = (s.roundPoints || [0, 0]).slice();
    if (gained) { score[i] += gained; roundPoints[i] += gained; }
    return {
        s: {
            ...s, hands, chain, leftEnd: L, rightEnd: R, score, roundPoints,
            passes: 0, turn: 1 - i,
            last: { by: i, kind: "play", a: tile.a, b: tile.b, gained },
        },
        gained, tile,
    };
}
/* one tap: draw until something fits (or the yard runs dry) */
function drawAuto(s, i) {
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    const by = s.boneyard.slice();
    const cur = { ...s, hands, boneyard: by };
    let drew = 0;
    while (by.length && !playable(cur, i).length) {
        hands[i].push(by.shift()); drew++;
    }
    cur.last = { by: i, kind: "draw", drew };
    return { s: cur, drew, stuck: !playable(cur, i).length };
}
function pass(s) {
    const passes = s.passes + 1;
    const ns = { ...s, passes, turn: 1 - s.turn, last: { by: s.turn, kind: "pass" } };
    if (passes >= 2) {
        const p = [sum(s.hands[0]), sum(s.hands[1])];
        const winner = p[0] < p[1] ? 0 : p[1] < p[0] ? 1 : null;
        return finish(ns, winner, "locked");
    }
    return ns;
}
function finish(s, winner, kind) {
    const p = [sum(s.hands[0]), sum(s.hands[1])];
    const score = s.score.slice();
    const roundPoints = (s.roundPoints || [0, 0]).slice();
    let gained = 0;
    if (s.mode === "fives" && winner != null) {
        gained = round5(p[1 - winner]);
        score[winner] += gained;
        roundPoints[winner] += gained;
    }
    const hit = s.mode === "fives" && (score[0] >= TARGET || score[1] >= TARGET);
    // Campaign: a single scenario ends as "over" (level result). Free play keeps fives round-to-100.
    const phase = (!s.campaign && s.mode === "fives" && !hit) ? "round" : "over";
    return { ...s, score, roundPoints, over: true, winner, locked: kind === "locked", phase, endInfo: { kind, winner, pips: p, gained } };
}
function bestMove(s, i) {
    const moves = playable(s, i);
    let best = null, bv = -1e9;
    for (const m of moves) {
        const r = place(s, i, m.tileIdx, m.side);
        if (r.err) continue;
        const t = s.hands[i][m.tileIdx];
        // Heuristic: score gain, shed heavy tiles, prefer doubles, keep flexibility.
        const v = (r.gained || 0) * 100 + pips(t) + (t.a === t.b ? 5 : 0);
        if (v > bv) { bv = v; best = m; }
    }
    return best;
}
function pickBotMove(s, i) {
    const moves = playable(s, i);
    if (!moves.length) return null;
    const ai = s.ai || "normal";
    if (ai === "easy") {
        // 55% random, else best (gentle).
        if (Math.random() < 0.55) return moves[(Math.random() * moves.length) | 0];
        return bestMove(s, i);
    }
    if (ai === "normal") {
        // 15% random among legal moves for variety, else best.
        if (Math.random() < 0.15) return moves[(Math.random() * moves.length) | 0];
        return bestMove(s, i);
    }
    // hard: best move.
    return bestMove(s, i);
}
/* Firebase RTDB drops empty arrays - rebuild them on receive */
function normalize(s) {
    if (!s) return s;
    return {
        ...s,
        hands: [(s.hands && s.hands[0]) || [], (s.hands && s.hands[1]) || []],
        boneyard: s.boneyard || [], chain: s.chain || [], score: s.score || [0, 0],
        roundPoints: s.roundPoints || [0, 0],
        leftEnd: s.leftEnd ?? null, rightEnd: s.rightEnd ?? null,
        winner: s.winner ?? null, last: s.last || null, endInfo: s.endInfo || null,
        level: s.level || null, campaign: Boolean(s.campaign), ai: s.ai || "normal",
        campaignResult: s.campaignResult || null,
    };
}

/* ================= tile art ================= */
const PIPS = {
    0: [], 1: [[22, 22]],
    2: [[13, 13], [31, 31]],
    3: [[13, 13], [22, 22], [31, 31]],
    4: [[13, 13], [31, 13], [13, 31], [31, 31]],
    5: [[13, 13], [31, 13], [22, 22], [13, 31], [31, 31]],
    6: [[13, 12], [31, 12], [13, 22], [31, 22], [13, 32], [31, 32]],
};
function halfSVG(v, ox, oy) {
    return PIPS[v].map((p) =>
        '<circle cx="' + (ox + p[0]) + '" cy="' + (oy + p[1]) + '" r="3.6" fill="#18181b"/>'
    ).join("");
}
function tileSVG(t, vert, mini) {
    const cls = "dm-tile" + (vert ? " dm-vert" : "") + (mini ? " dm-mini" : "");
    if (vert) {
        return '<svg class="' + cls + '" viewBox="0 0 44 88" aria-hidden="true">' +
            '<rect x="1" y="1" width="42" height="86" rx="6" fill="#fafafa" stroke="#d4d4d8"/>' +
            '<line x1="5" y1="44" x2="39" y2="44" stroke="#d4d4d8" stroke-width="2"/>' +
            halfSVG(t.a, 0, 0) + halfSVG(t.b, 0, 44) + "</svg>";
    }
    return '<svg class="' + cls + '" viewBox="0 0 66 44" aria-hidden="true">' +
        '<rect x="1" y="1" width="64" height="42" rx="6" fill="#fafafa" stroke="#d4d4d8"/>' +
        '<line x1="33" y1="5" x2="33" y2="39" stroke="#d4d4d8" stroke-width="2"/>' +
        halfSVG(t.a, -11, 0) + halfSVG(t.b, 22, 0) + "</svg>";
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"domino"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "dm",
      boardClass: "dm-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip dm-chip"><i class="dm-dot" data-hud="dot"></i><span data-hud="status" aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="mode">Solo</span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="level" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="round" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="score" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="bone" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="chain" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="hand" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="seat" hidden></span>' },
      ],
      controls: [
        { label: "Mode", attrs: ' data-modes title="Change mode" aria-label="Change mode"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const main = mk("div", { class: "dm-board" }, board);
          const opp = mk("div", { class: "dm-opp" }, main);
          mk("span", { class: "dm-label", "data-g": "opplabel" }, opp);
          mk("div", { class: "dm-row", "data-g": "opp" }, opp);
          const chainWrap = mk("div", { class: "dm-chainwrap" }, main);
          const lend = mk("button", { class: "dm-end", type: "button", "data-end": "L", "aria-label": "Left end" }, chainWrap);
          mk("span", { class: "gui-btn-label", text: "-" }, lend);
          const box = mk("div", { class: "dm-chainbox" }, chainWrap);
          mk("div", { class: "dm-chain", "data-g": "chain" }, box);
          const rend = mk("button", { class: "dm-end", type: "button", "data-end": "R", "aria-label": "Right end" }, chainWrap);
          mk("span", { class: "gui-btn-label", text: "-" }, rend);
          mk("div", { class: "dm-msg", "data-g": "msg", "aria-live": "polite" }, main);
          mk("div", { class: "dm-row dm-hand", "data-g": "hand" }, main);
          const controls = mk("div", { class: "dm-controls" }, main);
          const nav = mk("div", { class: "dm-nav" }, controls);
          mk("button", { class: "dm-btn", type: "button", "data-act": "sel-prev", "aria-label": "Previous tile", text: "Prev" }, nav);
          mk("button", { class: "dm-btn", type: "button", "data-act": "sel-next", "aria-label": "Next tile", text: "Next" }, nav);
          mk("div", { class: "dm-primary", "data-g": "primary" }, controls);
          return {};
        },
      },
      overlays: {
        menu: { title: "Domino", body: '<div data-card="menu"></div>' },
        round: { title: "Round", body: '<div data-card="round"></div>' },
        over: { title: "Game over", body: '<div data-card="over"></div>' },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          body: '<div data-card="cheat"></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click a tile in your hand to play it; use <span class="gui-kbd">←</span> <span class="gui-kbd">→</span> to cycle legal tiles.',
              '<span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> play the selected tile; <span class="gui-kbd">L</span> / <span class="gui-kbd">E</span> pick the left / right end.',
              '<span class="gui-kbd">D</span> draw from the boneyard; <span class="gui-kbd">K</span> pass when no tile fits.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> close.',
            ] },
            { title: "Mobile", items: [
              "Tap a tile to play. The HUD holds Help, Cheats, Pause, Restart, Mode and Exit.",
              "Tap the highlighted end marker (or its on-screen button) when a tile fits both ends.",
            ] },
            { title: "Rules", items: [
              "Match a tile to either open end of the chain. First player is random.",
              "Draw: pull tiles until one fits, then play or pass. Block: pass when stuck.",
              "All Fives: matching ends summing to a multiple of 5 scores those pips; first to 100 wins.",
              "Empty your hand or lock the board with the lower pip total to win the round.",
              "Pause freezes the bot and all timers; your progress resumes exactly where it stopped.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const statusEl = $('[data-hud="status"]');
    const chips = {
        mode: $('[data-hud="mode"]'), level: $('[data-hud="level"]'), round: $('[data-hud="round"]'),
        score: $('[data-hud="score"]'), bone: $('[data-hud="bone"]'),
        chain: $('[data-hud="chain"]'), hand: $('[data-hud="hand"]'), seat: $('[data-hud="seat"]'),
    };
    const oppLabel = $('[data-g="opplabel"]');
    const oppRow = $('[data-g="opp"]');
    const chainEl = $('[data-g="chain"]');
    const chainBox = $(".dm-chainbox");
    const lendBtn = $('[data-end="L"]');
    const rendBtn = $('[data-end="R"]');
    const msgEl = $('[data-g="msg"]');
    const handEl = $('[data-g="hand"]');
    const primaryEl = $('[data-g="primary"]');
    const navPrev = $('[data-act="sel-prev"]');
    const navNext = $('[data-act="sel-next"]');
    const ov = {
        menu: $('[data-ov="menu"]'), round: $('[data-ov="round"]'),
        over: $('[data-ov="over"]'), cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'),
    };
    const card = {
        menu: $('[data-card="menu"]'), round: $('[data-card="round"]'),
        over: $('[data-card="over"]'), cheat: $('[data-card="cheat"]'),
    };
    const restartBtn = $("[data-restart]");
    const modesBtn = $("[data-modes]");
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");

    /* ---------- local (non-shared) state ---------- */
    let destroyed = false;
    let sel = -1;
    let cheatOpen = false;
    let helpOpen = true; // "How to play" muncul lebih dulu setiap kali game dibuka
    let paused = false;
    const cheats = { reveal: false, peek: false, hint: false };
    let history = [];
    let msgOverride = null;
    let lastChainLen = 0;
    const unsubs = [];
    let progress = loadProgress();
    let campaignLevel = Math.max(1, progress.unlocked || 1);

    /* Pause-aware timers: the bot and flash messages freeze, and Date.now()
       anchors shift on resume so nothing jumps ahead after unpausing. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const nowMs = () => Date.now() - pauseOffset;

    const meName = playerName || "You";
    const oppName = () => (online ? "Opponent" : "Bot");
    const mySeat = () => (online && state ? (room.isHost ? state.hostSeat : 1 - state.hostSeat) : 0);
    const priv = () => (online ? Boolean(room.isHost) : true);

    function clearTimer(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function later(key, fn, ms) {
        clearTimer(key);
        if (destroyed) return;
        if (paused) {
            deferredTimers.push({ key, fn, wait: Math.max(0, ms) });
            return;
        }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn });
        return id;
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
    function cancelBot() { clearTimer("bot"); }
    function snapshot() {
        if (online || !state) return;
        history.push(clone(state));
        if (history.length > 30) history.shift();
    }
    function flash(text) {
        msgOverride = text;
        render();
        later("flash", () => { msgOverride = null; render(); }, 900);
    }

    /* ---------- actions (host-authoritative when online) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        const t = action.type;
        const privileged = online ? actor === state.hostSeat : actor === 0;
        if (t === "start") {
            if (state.phase !== "menu" || !privileged || !MODES[action.mode]) return;
            cancelBot(); history = [];
            state = deal(action.mode, state.hostSeat);
        } else if (t === "startCampaign") {
            if (state.phase !== "menu" || !privileged || online) return;
            const n = Math.max(1, Math.floor(+action.level || campaignLevel || 1));
            campaignLevel = n;
            const lvl = getLevel(n);
            cancelBot(); history = [];
            state = deal(lvl.mode, state.hostSeat, 1, [0, 0], { level: lvl, campaign: true, ai: lvl.ai });
        } else if (t === "restart") {
            if (state.phase === "menu" || !privileged) return;
            cancelBot(); history = [];
            if (state.campaign && state.level) {
                const lvl = getLevel(state.level.num || campaignLevel || 1);
                state = deal(lvl.mode, state.hostSeat, 1, [0, 0], { level: lvl, campaign: true, ai: lvl.ai });
            } else {
                state = deal(state.mode, state.hostSeat); // same mode, fresh deal
            }
        } else if (t === "menu") {
            if (!privileged) return;
            cancelBot(); history = [];
            state = blank(state.hostSeat);
        } else if (t === "next") {
            if (state.phase !== "round" || !privileged) return;
            cancelBot(); history = [];
            state = deal(state.mode, state.hostSeat, state.round + 1, state.score);
        } else if (t === "nextLevel") {
            if (state.phase !== "over" || !privileged || !state.campaign) return;
            const cur = state.level?.num || campaignLevel || 1;
            campaignLevel = Math.max(1, cur + 1);
            const lvl = getLevel(campaignLevel);
            cancelBot(); history = [];
            state = deal(lvl.mode, state.hostSeat, 1, [0, 0], { level: lvl, campaign: true, ai: lvl.ai });
        } else if (t === "retryLevel") {
            if (state.phase !== "over" || !privileged || !state.campaign) return;
            const lvl = getLevel(state.level?.num || campaignLevel || 1);
            cancelBot(); history = [];
            state = deal(lvl.mode, state.hostSeat, 1, [0, 0], { level: lvl, campaign: true, ai: lvl.ai });
        } else if (t === "play") {
            if (state.phase !== "play" || actor !== state.turn) return;
            const r = place(state, actor, action.tileIdx | 0, String(action.side));
            if (r.err) return;
            let ns = r.s;
            if (!ns.hands[actor].length) ns = finish(ns, actor, "domino");
            else if (ns.mode === "fives" && ns.score[actor] >= TARGET)
                ns = {
                    ...ns, over: true, winner: actor, phase: "over",
                    endInfo: { kind: "target", winner: actor, pips: [sum(ns.hands[0]), sum(ns.hands[1])], gained: r.gained }
                };
            state = ns;
        } else if (t === "draw") {
            if (state.phase !== "play" || actor !== state.turn || state.mode !== "draw" ||
                !state.boneyard.length || playable(state, actor).length) return;
            const r = drawAuto(state, actor);
            let ns = r.s;
            if (r.stuck) ns = { ...pass(ns), last: { by: actor, kind: "drawpass", drew: r.drew } };
            state = ns;
        } else if (t === "pass") {
            if (state.phase !== "play" || actor !== state.turn || playable(state, actor).length) return;
            if (state.mode === "draw" && state.boneyard.length) return;
            state = pass(state);
        } else return;
        sel = -1;
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        if (!online && (action.type === "play" || action.type === "draw" || action.type === "pass")) snapshot();
        applyAction(action, online ? state.hostSeat : 0);
    }

    function maybeSaveCampaign() {
        if (online || !state || !state.campaign || state.phase !== "over") return;
        const my = mySeat();
        if (!objectiveMet(state, my)) return;
        const next = Math.max(progress.unlocked || 1, (state.level?.num || 1) + 1);
        if (next > (progress.unlocked || 1)) {
            progress = { unlocked: next };
            campaignLevel = Math.max(campaignLevel, next);
            saveProgress(next);
        }
    }

    function publish() {
        maybeSaveCampaign();
        render();
        if (online && room.isHost) room.publishState(clone(state)).catch(console.warn);
        maybeBot();
    }

    /* ---------- bot (AI mode only) ---------- */
    function maybeBot() {
        if (online || destroyed || helpOpen || !state || state.phase !== "play" || state.turn !== 1 || timers.has("bot")) return;
        later("bot", () => { botStep(); }, 650 + Math.random() * 550);
    }
    function botStep() {
        if (!state || state.phase !== "play" || state.turn !== 1) return;
        const moves = playable(state, 1);
        if (moves.length) {
            const m = pickBotMove(state, 1);
            if (!m) return;
            applyAction({ type: "play", tileIdx: m.tileIdx, side: m.side }, 1);
        } else if (state.mode === "draw" && state.boneyard.length) {
            applyAction({ type: "draw" }, 1); // maybeBot() chains the follow-up play
        } else {
            applyAction({ type: "pass" }, 1);
        }
    }

    /* ---------- cheats ---------- */
    function undo() {
        if (online || !history.length || !state || state.phase === "menu") return;
        cancelBot();
        state = history.pop();
        sel = -1;
        publish();
    }
    function cheatAction(name) {
        if (name === "reveal" || name === "peek" || name === "hint") {
            cheats[name] = !cheats[name];
            render();
            return;
        }
        if (!state || state.phase === "menu") return;
        if (name === "undo") { undo(); return; }
        if (online || state.phase !== "play") return;
        if (name === "skip") {
            if (state.turn !== 1) return;
            cancelBot(); snapshot();
            state = { ...state, turn: 0, passes: 0, last: { by: 1, kind: "skip" } };
            publish();
        } else if (name === "points") {
            if (state.mode !== "fives") return;
            snapshot();
            const score = state.score.slice();
            score[0] += 25;
            let ns = { ...state, score, last: { by: 0, kind: "cheat" } };
            if (score[0] >= TARGET)
                ns = {
                    ...ns, over: true, winner: 0, phase: "over",
                    endInfo: { kind: "target", winner: 0, pips: [sum(ns.hands[0]), sum(ns.hands[1])], gained: 25 }
                };
            state = ns;
            publish();
        } else if (name === "win") {
            snapshot(); cancelBot();
            state = finish({ ...state, last: { by: 0, kind: "cheat" } }, 0, "domino");
            publish();
        }
    }

    /* ---------- selection helpers ---------- */
    const myTurn = () => state && state.phase === "play" && state.turn === mySeat();
    function legalIdxs() {
        if (!myTurn()) return [];
        return [...new Set(playable(state, mySeat()).map((m) => m.tileIdx))];
    }
    function legalSides(k) {
        if (!myTurn()) return [];
        return playable(state, mySeat()).filter((m) => m.tileIdx === k).map((m) => m.side);
    }
    const ambiguous = (sides) => sides.length === 2 && state.leftEnd !== state.rightEnd;

    function tileClick(k) {
        if (!myTurn()) return;
        const sides = legalSides(k);
        if (!sides.length) { flash("No match"); return; }
        if (!ambiguous(sides)) {
            submitAction({ type: "play", tileIdx: k, side: sides.includes("R") ? "R" : sides[0] });
            return;
        }
        sel = sel === k ? -1 : k;
        render();
    }
    function playSelected() {
        if (!myTurn()) return;
        const idxs = legalIdxs();
        if (!idxs.length) return;
        if (sel < 0 || !idxs.includes(sel)) { sel = idxs[0]; render(); }
        const sides = legalSides(sel);
        if (ambiguous(sides)) { render(); return; } // pick a side: L/R buttons or keys
        submitAction({ type: "play", tileIdx: sel, side: sides.includes("R") ? "R" : sides[0] });
    }
    function moveSel(d) {
        const idxs = legalIdxs();
        if (!idxs.length) return;
        const pos = idxs.indexOf(sel);
        sel = pos < 0 ? idxs[d > 0 ? 0 : idxs.length - 1] : idxs[(pos + d + idxs.length) % idxs.length];
        render();
    }
    function chooseSide(side) {
        if (sel < 0 || !myTurn()) return;
        const sides = legalSides(sel);
        if (ambiguous(sides) && sides.includes(side))
            submitAction({ type: "play", tileIdx: sel, side });
    }
    const canDraw = () => myTurn() && !playable(state, mySeat()).length && state.mode === "draw" && state.boneyard.length > 0;
    const canPass = () => myTurn() && !playable(state, mySeat()).length && (state.mode !== "draw" || !state.boneyard.length);

    /* ---------- rendering ---------- */
    function lastMsg(s, my) {
        const l = s.last;
        if (!l) return "";
        const who = l.by === my ? "You" : oppName();
        if (l.kind === "play") return who + " played " + l.a + "|" + l.b + (l.gained ? " (+" + l.gained + ")" : "");
        if (l.kind === "draw") return who + " drew " + l.drew;
        if (l.kind === "drawpass") return who + " drew " + l.drew + " - passed";
        if (l.kind === "pass") return who + " passed";
        if (l.kind === "skip") return "Bot skipped";
        if (l.kind === "cheat") return "Cheat applied";
        return "";
    }
    function endReason(s, my) {
        const e = s.endInfo;
        if (!e) return "";
        const name = (w) => (w == null ? "Nobody" : w === my ? "You" : oppName());
        if (e.kind === "domino") return name(e.winner) + " dominoed" + (e.gained ? " (+" + e.gained + ")" : "");
        if (e.kind === "locked") return "Locked - You " + e.pips[my] + " / " + oppName() + " " + e.pips[1 - my] + " pips";
        if (e.kind === "target") return name(e.winner) + " reached " + TARGET;
        return "";
    }
    function cheatHTML(s) {
        const sw = (label, key) =>
            '<div class="dm-crow"><span>' + label + '</span><button type="button" class="dm-sw" data-cheat="' + key +
            '" aria-pressed="' + cheats[key] + '" aria-label="' + label + '"><span></span></button></div>';
        const btn = (label, key, dis) =>
            '<div class="dm-crow"><span>' + label + '</span><button type="button" class="dm-btn dm-small" data-cheat="' + key +
            '"' + (dis ? " disabled" : "") + ">Use</button></div>";
        const play = s && s.phase === "play";
        let h = "";
        h += '<div class="dm-cheats">';
        h += sw("Reveal opponent hand", "reveal");
        h += sw("Peek boneyard", "peek");
        if (cheats.peek && s && s.boneyard.length)
            h += '<div class="dm-peek">' + s.boneyard.map((t) => tileSVG(t, false, true)).join("") + "</div>";
        h += sw("Best-move hint", "hint");
        h += '<div class="dm-sep">Assists</div>';
        h += btn("Undo last move", "undo", online || !history.length);
        h += btn("Skip bot turn", "skip", online || !play || !s || s.turn === mySeat());
        h += btn("+25 points", "points", online || !play || !s || s.mode !== "fives");
        h += btn("Win this round", "win", online || !play);
        h += "</div>";
        h += '<div class="dm-foot"><span class="dm-note">' +
            (online ? "Assists are disabled in multiplayer." : "Press C or Esc to close") + "</span></div>";
        return h;
    }

    /* ---------- overlays / HUD sync ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
        if (!helpOpen) maybeBot(); // lanjutkan giliran bot setelah guide ditutup
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = Date.now();
            pauseTimers();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }

    function restartGame() {
        helpOpen = false;
        cheatOpen = false;
        if (paused) togglePause(false);
        if (state && state.phase !== "menu" && priv()) submitAction({ type: "restart" });
        else render();
    }

    function openModes() {
        helpOpen = false;
        cheatOpen = false;
        if (paused) togglePause(false);
        if (priv()) submitAction({ type: "menu" });
    }

    /* Overlays suppress each other: help > cheats > pause > result.
       Pause/cheat labels live in spans so the HUD icons are never replaced. */
    function syncUI() {
        const s = state;
        const suppress = cheatOpen || helpOpen || paused;
        restartBtn.disabled = !s || s.phase === "menu" || !priv();
        modesBtn.disabled = !priv();
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", disabled: online });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatOpen);
        ov.menu.hidden = s ? (s.phase !== "menu" || suppress) : suppress;
        ov.round.hidden = !s || s.phase !== "round" || suppress;
        ov.over.hidden = !s || s.phase !== "over" || suppress;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        if (cheatOpen && !helpOpen) card.cheat.innerHTML = cheatHTML(s);
        ov.help.hidden = !helpOpen;
    }

    function render() {
        const s = state;
        const my = s ? mySeat() : 0;
        const opp = 1 - my;

        if (!s) {
            statusEl.textContent = "Connecting...";
            chips.mode.textContent = "-";
            chips.round.hidden = chips.score.hidden = chips.bone.hidden =
                chips.chain.hidden = chips.hand.hidden = chips.seat.hidden = true;
            oppLabel.textContent = ""; oppRow.innerHTML = ""; chainEl.innerHTML = "";
            handEl.innerHTML = ""; primaryEl.innerHTML = ""; msgEl.textContent = "";
            lendBtn.querySelector(".gui-btn-label").textContent = "–";
            rendBtn.querySelector(".gui-btn-label").textContent = "–";
            lendBtn.disabled = rendBtn.disabled = true;
            lendBtn.classList.remove("dm-live"); rendBtn.classList.remove("dm-live");
            navPrev.disabled = navNext.disabled = true;
            card.menu.innerHTML = '<div class="dm-head"><h3>Domino</h3></div>' +
                '<div class="dm-stats"><p class="dm-wait">Waiting for host...</p></div>';
            syncUI();
            return;
        }

        const inGame = s.phase !== "menu";
        const mine = myTurn();
        const idxs = legalIdxs();
        const selSides = sel >= 0 && idxs.includes(sel) ? legalSides(sel) : [];
        const chooseSideNow = mine && selSides.length === 2 && s.leftEnd !== s.rightEnd;
        const hint = cheats.hint && mine ? bestMove(s, my) : null;

        /* status + chips */
        const camp = s.campaign && s.level;
        statusEl.textContent =
            s.phase === "menu" ? (priv() ? "Choose a mode" : "Waiting for host...") :
                s.phase === "play" ? (mine ? "Your turn" : online ? "Opponent's turn" : "Bot is thinking...") :
                    s.phase === "round" ? "Round over" :
                        camp ? (objectiveMet(s, my) ? "Level clear" : "Level failed") :
                        s.winner == null ? "Tie" : s.winner === my ? "You win" : oppName() + " wins";
        chips.mode.textContent = s.mode ? MODES[s.mode] : "-";
        chips.level.hidden = !camp;
        if (camp) {
            const ln = s.level.num || 1;
            chips.level.textContent = (ln > LEVELS.length ? "Endless " + ln : "Level " + ln + "/100") + " - " + (s.level.name || "");
        }
        chips.round.hidden = !(inGame && s.mode === "fives" && !camp);
        chips.score.hidden = !(inGame && s.mode === "fives");
        if (inGame && s.mode === "fives") {
            if (!camp) chips.round.textContent = "Round " + s.round;
            const rp = s.roundPoints || [0, 0];
            chips.score.textContent = camp
                ? ("Pts " + (rp[my] || 0) + "/" + (s.level?.objective?.type === "score_round" ? s.level.objective.points : "-"))
                : ("You " + s.score[my] + " / " + s.score[opp]);
        }
        chips.bone.hidden = !inGame;
        if (inGame) chips.bone.textContent = "Yard " + s.boneyard.length;
        chips.chain.hidden = !inGame;
        if (inGame) chips.chain.textContent = "Chain " + s.chain.length;
        chips.hand.hidden = !inGame;
        if (inGame) chips.hand.textContent = "Hand " + s.hands[my].length;
        chips.seat.hidden = !(online && inGame);
        if (online && inGame) chips.seat.textContent = "You are P" + (my + 1);

        /* opponent */
        oppLabel.textContent = inGame ? oppName() + " - " + s.hands[opp].length : "";
        oppRow.innerHTML = !inGame ? "" :
            cheats.reveal ? s.hands[opp].map((t) => tileSVG(t, false, true)).join("") :
                s.hands[opp].map(() => '<span class="dm-back"></span>').join("");

        /* chain + ends */
        chainEl.innerHTML = s.chain.length
            ? s.chain.map((e) => tileSVG({ a: e.L, b: e.R }, e.L === e.R, false)).join("")
            : '<span class="dm-empty">-</span>';
        if (s.chain.length > lastChainLen) chainBox.scrollLeft = chainBox.scrollWidth;
        lastChainLen = s.chain.length;
        lendBtn.querySelector(".gui-btn-label").textContent = s.leftEnd ?? "–";
        rendBtn.querySelector(".gui-btn-label").textContent = s.rightEnd ?? "–";
        const lLive = chooseSideNow && selSides.includes("L");
        const rLive = chooseSideNow && selSides.includes("R");
        lendBtn.disabled = !lLive; rendBtn.disabled = !rLive;
        lendBtn.classList.toggle("dm-live", lLive);
        rendBtn.classList.toggle("dm-live", rLive);

        /* message */
        const objMsg = (camp && inGame) ? ("Objective: " + objectiveText(s.level.objective)) : "";
        msgEl.textContent = msgOverride ??
            (s.phase === "round" || s.phase === "over" ? endReason(s, my) :
                inGame ? (lastMsg(s, my) || objMsg) : "");

        /* hand */
        handEl.innerHTML = s.hands[my].map((t, k) => {
            const ok = mine && idxs.includes(k);
            const cls = "dm-cell" + (ok ? " dm-ok" : " dm-dim") +
                (k === sel ? " dm-sel" : "") +
                (hint && hint.tileIdx === k ? " dm-hint" : "");
            const badge = hint && hint.tileIdx === k ? '<i class="dm-hintbadge">' + hint.side + "</i>" : "";
            return '<button type="button" class="' + cls + '" data-k="' + k + '" aria-label="Tile ' + t.a + " " + t.b + '">' +
                tileSVG(t, false, false) + badge + "</button>";
        }).join("");

        /* virtual controls */
        navPrev.disabled = navNext.disabled = !mine || !idxs.length;
        let p = "";
        if (chooseSideNow) {
            p = '<button type="button" class="dm-btn dm-acc" data-side="L">Left ' + s.leftEnd + " <kbd>L</kbd></button>" +
                '<button type="button" class="dm-btn dm-acc" data-side="R">' + s.rightEnd + " Right <kbd>E</kbd></button>";
        } else if (mine && idxs.length) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="play">Play <kbd>Enter</kbd></button>';
        } else if (canDraw()) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="draw">Draw ' + s.boneyard.length + " <kbd>D</kbd></button>";
        } else if (canPass()) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="pass">Pass <kbd>K</kbd></button>';
        } else {
            p = '<button type="button" class="dm-btn" disabled>' + (inGame && s.phase === "play" ? "Wait" : "-") + "</button>";
        }
        primaryEl.innerHTML = p;

        /* overlay cards (visibility handled by syncUI) */
        if (s.phase === "menu") {
            const campN = Math.max(1, progress.unlocked || 1);
            const campLabel = campN > LEVELS.length ? "Campaign - Endless " + campN : "Campaign - Level " + campN;
            card.menu.innerHTML = '<div class="dm-head"><h3>Domino</h3></div>' +
                '<div class="dm-stats"><p>Campaign 100 level + endless 101+. Atau main free play.</p></div>' +
                '<div class="dm-foot dm-stack">' + (priv()
                    ? (!online ? '<button type="button" class="dm-btn dm-acc dm-wide" data-act="start-campaign">' + esc(campLabel) + "</button>" : "") +
                    '<button type="button" class="dm-btn ' + (online ? "dm-acc " : "") + 'dm-wide" data-mode="draw">Free Play - Draw</button>' +
                    '<button type="button" class="dm-btn dm-wide" data-mode="block">Free Play - Block</button>' +
                    '<button type="button" class="dm-btn dm-wide" data-mode="fives">Free Play - All Fives - to ' + TARGET + "</button>"
                    : '<p class="dm-wait">Waiting for host...</p>') + "</div>";
        }
        if (s.phase === "round") {
            card.round.innerHTML = '<div class="dm-head"><h3>Round ' + s.round + "</h3></div>" +
                '<div class="dm-stats"><p>' + esc(endReason(s, my)) +
                "</p><p>You " + s.score[my] + " / " + esc(oppName()) + " " + s.score[opp] + "</p></div>" +
                '<div class="dm-foot dm-stack">' + (priv()
                    ? '<button type="button" class="dm-btn dm-acc dm-wide" data-act="next">Next round</button>'
                    : '<p class="dm-wait">Waiting for host...</p>') + "</div>";
        }
        if (s.phase === "over") {
            const tie = s.winner == null;
            const you = !tie && s.winner === my;
            const camp = s.campaign && s.level;
            const met = camp ? objectiveMet(s, my) : you;
            const title = camp ? (met ? "Level Clear" : "Level Failed") : (tie ? "Tie" : you ? "You win" : oppName() + " wins");
            const cls = camp ? (met ? "dm-win" : "dm-lose") : (tie ? "" : you ? "dm-win" : "dm-lose");
            let detail = endReason(s, my);
            if (camp) {
                const obj = s.level.objective;
                detail += " - Objective: " + objectiveText(obj);
                if (obj.type === "score_round") detail += " (You scored " + ((s.roundPoints && s.roundPoints[my]) || 0) + ")";
                if (obj.type === "win_margin" && s.endInfo && s.endInfo.winner === my) {
                    const mg = (s.endInfo.pips[1 - my] ?? 0) - (s.endInfo.pips[my] ?? 0);
                    detail += " (Margin " + mg + ")";
                }
            } else if (s.mode === "fives") {
                detail += " - final You " + s.score[my] + " / " + oppName() + " " + s.score[opp];
            }
            let buttons = "";
            if (priv()) {
                if (camp) {
                    if (met) buttons += '<button type="button" class="dm-btn dm-acc dm-wide" data-act="next-level">Next level</button>';
                    buttons += '<button type="button" class="dm-btn ' + (met ? "" : "dm-acc ") + 'dm-wide" data-act="retry-level">Retry</button>';
                    buttons += '<button type="button" class="dm-btn dm-wide" data-act="modes">Menu</button>';
                } else {
                    buttons += '<button type="button" class="dm-btn dm-acc dm-wide" data-act="restart">Play again</button>' +
                        '<button type="button" class="dm-btn dm-wide" data-act="modes">Change mode</button>';
                }
            } else {
                buttons = '<p class="dm-wait">Waiting for host...</p>';
            }
            card.over.innerHTML = '<div class="dm-head"><h3 class="' + cls + '">' + esc(title) + "</h3></div>" +
                '<div class="dm-stats"><p>' + esc(detail) + "</p></div>" +
                '<div class="dm-foot dm-stack">' + buttons + "</div>";
        }
        syncUI();
    }

    /* ---------- input: mouse / touch ---------- */
    function handleClick(event) {
        const el = event.target.closest(
            "[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close]," +
            "[data-pause],[data-resume],[data-restart],[data-modes],[data-act]," +
            "[data-mode],[data-cheat],[data-k],[data-side],[data-end]"
        );
        if (!el || el.disabled) return;
        /* HUD / modal controls first - they keep working while paused. */
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-cheats")) {
            if (!online) { cheatOpen = !cheatOpen; render(); }
            return;
        }
        if (el.hasAttribute("data-cheats-close")) { cheatOpen = false; render(); return; }
        if (el.hasAttribute("data-pause")) { togglePause(); return; }
        if (el.hasAttribute("data-resume")) { togglePause(false); return; }
        if (el.hasAttribute("data-restart")) { restartGame(); return; }
        if (el.hasAttribute("data-modes")) { openModes(); return; }
        /* Cheat panel controls must be handled while cheatOpen is true. */
        if (el.dataset.cheat) { cheatAction(el.dataset.cheat); return; }
        if (helpOpen || cheatOpen || paused) return;
        if (el.dataset.mode) { submitAction({ type: "start", mode: el.dataset.mode }); return; }
        const act = el.dataset.act;
        if (act) {
            if (act === "close-cheats") { cheatOpen = false; render(); }
            else if (act === "restart") submitAction({ type: "restart" });
            else if (act === "modes") submitAction({ type: "menu" });
            else if (act === "next") submitAction({ type: "next" });
            else if (act === "start-campaign") { if (!online) submitAction({ type: "startCampaign", level: Math.max(campaignLevel, progress.unlocked || 1) }); }
            else if (act === "next-level") submitAction({ type: "nextLevel" });
            else if (act === "retry-level") submitAction({ type: "retryLevel" });
            else if (act === "sel-prev") moveSel(-1);
            else if (act === "sel-next") moveSel(1);
            else if (act === "play") playSelected();
            else if (act === "draw") { if (canDraw()) submitAction({ type: "draw" }); }
            else if (act === "pass") { if (canPass()) submitAction({ type: "pass" }); }
            return;
        }
        if (el.dataset.side) { chooseSide(el.dataset.side); return; }
        if (el.dataset.end) { chooseSide(el.dataset.end); return; }
        if (el.dataset.k !== undefined) { tileClick(+el.dataset.k); return; }
    }

    /* ---------- input: keyboard ---------- */
    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const tag = (event.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable) return;
        const code = event.code || "";
        const k = event.key;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") {
            if (!event.repeat) toggleHelp();
            event.preventDefault();
            return;
        }
        if (code === "KeyC") {
            if (!event.repeat && !online && !helpOpen) { cheatOpen = !cheatOpen; render(); }
            event.preventDefault();
            return;
        }
        if (code === "KeyP") {
            if (!event.repeat && !online && !helpOpen && !cheatOpen) togglePause();
            event.preventDefault();
            return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else if (paused) togglePause(false);
            else if (sel >= 0) { sel = -1; render(); }
            event.preventDefault();
            return;
        }
        if (code === "KeyR") {
            if (!event.repeat) restartGame();
            event.preventDefault();
            return;
        }
        if (tag === "button") return; /* keep native Enter/Space on HUD buttons */
        if (helpOpen || cheatOpen || paused || !state) return;
        if (code === "KeyN") { if (!event.repeat && priv()) submitAction({ type: "restart" }); return; }
        if (code === "KeyU") { if (!event.repeat) undo(); return; }
        if (state.phase !== "play") return;
        if (k === "ArrowLeft") { moveSel(-1); event.preventDefault(); }
        else if (k === "ArrowRight") { moveSel(1); event.preventDefault(); }
        else if (k === "Enter" || k === " ") { playSelected(); event.preventDefault(); }
        else if (k === "l" || k === "L") chooseSide("L");
        else if (k === "e" || k === "E") chooseSide("R");
        else if (k === "d" || k === "D") { if (canDraw()) submitAction({ type: "draw" }); }
        else if (k === "k" || k === "K") { if (canPass()) submitAction({ type: "pass" }); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- boot ---------- */
    if (online) {
        const offRoom = room.onRoom?.((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") unsubs.push(offRoom);
        if (room.isHost) {
            // random seat assignment: host may be P1 or P2
            state = blank(Math.random() < 0.5 ? 0 : 1);
            publish();
            const offAction = room.onAction?.((action) => applyAction(action, 1 - state.hostSeat));
            if (typeof offAction === "function") unsubs.push(offAction);
        } else {
            const offState = room.onState?.((nextState) => {
                if (!nextState) return;
                state = normalize(nextState);
                sel = -1;
                render();
            });
            if (typeof offState === "function") unsubs.push(offState);
        }
    } else {
        state = blank(0);
        render();
    }
    void roomData;

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"domino"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            cancelBot();
            for (const rec of timers.values()) clearTimeout(rec.id);
            timers.clear();
            deferredTimers = [];
            unsubs.forEach((u) => { try { u(); } catch (e) { console.warn(e); } });
            root.replaceChildren();
        },
    };
}
