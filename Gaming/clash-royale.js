import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "clash-royale",
  name: "Clash Royale",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Deploy cards, spend elixir, and destroy enemy towers in a fast 1v1 arena battle.",
  bg: ["#1d4ed8", "#0f172a"],
  bestKey: "clashRoyaleBest",
};

const GAME_CSS = `
/* ---- clash-royale (.cr-) ---- */
.cr [data-board]{position:relative;overflow:hidden;min-height:min(72dvh,720px);padding:48px 0 0;background:linear-gradient(180deg,#0b1220,#111827)}
.cr [data-board]:has(.gui-ov:not([hidden])){min-height:min(76dvh,760px)}
.cr .cr-canvas{display:block;width:100%;height:auto;max-width:100%;margin:0 auto;border-radius:12px;touch-action:none;user-select:none}
.cr .gui-board-top{pointer-events:none}
.cr .gui-board-top .gui-chip{background:color-mix(in srgb,var(--gui-surface) 88%,transparent);backdrop-filter:blur(4px)}
.cr .cr-hand{position:absolute;left:10px;right:10px;bottom:10px;z-index:2;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;pointer-events:auto}
.cr .cr-card{appearance:none;border:1px solid var(--gui-line);background:color-mix(in srgb,var(--gui-surface) 92%,#0f172a);color:var(--gui-ink);border-radius:12px;padding:8px 6px;min-height:74px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.18);transition:transform .12s,border-color .12s,background .12s}
.cr .cr-card:hover{border-color:var(--gui-accent)}
.cr .cr-card.sel{border-color:var(--gui-accent);background:var(--gui-accent-soft);transform:translateY(-2px)}
.cr .cr-card:disabled{opacity:.45;cursor:not-allowed;transform:none}
.cr .cr-card b{font-size:11px;line-height:1.2;text-align:center}
.cr .cr-card small{font-size:10px;color:var(--gui-muted);line-height:1.2;text-align:center}
.cr .cr-card .cr-cost{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:999px;background:#7c3aed;color:#fff;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;margin-bottom:2px}
.cr .cr-card.next{opacity:.85}
.cr .cr-card.next .cr-cost{background:#475569}
.cr .cr-banner{position:absolute;left:50%;top:58px;transform:translateX(-50%);z-index:2;padding:6px 12px;border-radius:999px;background:rgba(15,23,42,.78);color:#fff;font:700 12px/1.2 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .2s}
.cr .cr-banner.on{opacity:1}
@media (max-width:640px){
  .cr [data-board]{padding-top:44px;min-height:min(68dvh,620px)}
  .cr .cr-hand{gap:6px;bottom:8px;left:8px;right:8px}
  .cr .cr-card{min-height:68px;padding:6px 4px;border-radius:10px}
  .cr .cr-card b{font-size:10px}
  .cr .cr-card small{font-size:9px}
}
`;

const W = 540, H = 960;
const RIVER_Y = H / 2;
const BRIDGE_W = 92;
const BRIDGES = [W * 0.28, W * 0.72];
const MATCH_TIME = 180;
const DOUBLE_TIME = 60;
const OVERTIME_TIME = 120;
const TICK = 1 / 60;
const MAX_ELIXIR = 10;
const START_ELIXIR = 5;
const ELIXIR_RATE = 1 / 2.8;
const ELIXIR_RATE_X2 = 1 / 1.4;
const PROGRESS_KEY = "clashRoyaleCampaign_v1";
const LEGACY_KEYS = [META.bestKey, "clashRoyaleBest"];
const MAX_PREDEFINED = 100;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
};

const CARDS = {
  knight:   { id:"knight",   name:"Knight",   type:"troop",    cost:3, hp:420, dmg:45,  hit:1.1, speed:42, range:24, radius:16, color:"#60a5fa", desc:"Tough melee fighter." },
  archers:  { id:"archers",  name:"Archers",  type:"troop",    cost:3, hp:160, dmg:28,  hit:1.0, speed:44, range:120,radius:13, color:"#f472b6", count:2, desc:"Two ranged shooters." },
  spears:   { id:"spears",   name:"Spearmen", type:"troop",    cost:2, hp:140, dmg:22,  hit:0.9, speed:58, range:22, radius:12, color:"#34d399", count:3, desc:"Fast cheap swarm." },
  giant:    { id:"giant",    name:"Giant",    type:"troop",    cost:5, hp:980, dmg:70,  hit:1.5, speed:28, range:24, radius:20, color:"#fb923c", towerOnly:true, desc:"Slow tower crusher." },
  bomber:   { id:"bomber",   name:"Bomber",   type:"troop",    cost:3, hp:170, dmg:65,  hit:1.4, speed:40, range:95, radius:14, color:"#f87171", splash:45, desc:"Area damage thrower." },
  fireball: { id:"fireball", name:"Fireball", type:"spell",    cost:4, dmg:170, radius:58, color:"#f97316", desc:"Area spell damage." },
  arrows:   { id:"arrows",   name:"Arrows",   type:"spell",    cost:3, dmg:95,  radius:72, color:"#a78bfa", desc:"Wide area spell." },
  cannon:   { id:"cannon",   name:"Cannon",   type:"building", cost:3, hp:420, dmg:55,  hit:0.9, range:125,radius:22, life:24, color:"#94a3b8", desc:"Defensive building." },
};
const DECK = ["knight","archers","spears","giant","bomber","fireball","arrows","cannon"];

const LEVELS = [
  {id:1, name:"Training Camp", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:6, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.6,thinkMax:2.4,aggression:0.15}, towers:{playerKingHp:2600,playerPrincessHp:1500,enemyKingHp:1500,enemyPrincessHp:850}, reward:10},
  {id:2, name:"Bridge Drill", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:6, botElixirStart:3, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.59,thinkMax:2.39,aggression:0.16}, towers:{playerKingHp:2595,playerPrincessHp:1497,enemyKingHp:1515,enemyPrincessHp:860}, reward:10},
  {id:3, name:"First Skirmish", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:6, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.58,thinkMax:2.38,aggression:0.17}, towers:{playerKingHp:2591,playerPrincessHp:1494,enemyKingHp:1530,enemyPrincessHp:871}, reward:10},
  {id:4, name:"Arrow Alley", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:6, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.57,thinkMax:2.37,aggression:0.17}, towers:{playerKingHp:2587,playerPrincessHp:1492,enemyKingHp:1545,enemyPrincessHp:881}, reward:10},
  {id:5, name:"Cannon Yard", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:6, botElixirStart:3, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.56,thinkMax:2.36,aggression:0.18}, towers:{playerKingHp:2583,playerPrincessHp:1489,enemyKingHp:1560,enemyPrincessHp:892}, reward:12},
  {id:6, name:"Spear Scout", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.55,thinkMax:2.34,aggression:0.19}, towers:{playerKingHp:2579,playerPrincessHp:1487,enemyKingHp:1575,enemyPrincessHp:903}, reward:12},
  {id:7, name:"Knight's Trial", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.55,thinkMax:2.33,aggression:0.2}, towers:{playerKingHp:2575,playerPrincessHp:1484,enemyKingHp:1590,enemyPrincessHp:913}, reward:12},
  {id:8, name:"Bomber Lane", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:3, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.54,thinkMax:2.32,aggression:0.2}, towers:{playerKingHp:2571,playerPrincessHp:1482,enemyKingHp:1606,enemyPrincessHp:924}, reward:12},
  {id:9, name:"Twin Towers", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.53,thinkMax:2.31,aggression:0.21}, towers:{playerKingHp:2567,playerPrincessHp:1479,enemyKingHp:1621,enemyPrincessHp:934}, reward:12},
  {id:10, name:"River Crossing", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:3, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.52,thinkMax:2.3,aggression:0.22}, towers:{playerKingHp:2563,playerPrincessHp:1477,enemyKingHp:1636,enemyPrincessHp:945}, reward:14},
  {id:11, name:"Elixir Basics", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.51,thinkMax:2.29,aggression:0.23}, towers:{playerKingHp:2559,playerPrincessHp:1474,enemyKingHp:1651,enemyPrincessHp:956}, reward:14},
  {id:12, name:"Guard Post", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.5,thinkMax:2.28,aggression:0.23}, towers:{playerKingHp:2555,playerPrincessHp:1472,enemyKingHp:1666,enemyPrincessHp:966}, reward:14},
  {id:13, name:"Left Push", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.49,thinkMax:2.27,aggression:0.24}, towers:{playerKingHp:2551,playerPrincessHp:1469,enemyKingHp:1681,enemyPrincessHp:977}, reward:14},
  {id:14, name:"Right Push", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.48,thinkMax:2.26,aggression:0.25}, towers:{playerKingHp:2547,playerPrincessHp:1467,enemyKingHp:1696,enemyPrincessHp:987}, reward:14},
  {id:15, name:"Split Lane", objective:{type:"crowns",target:1,text:"Win the battle (1+ crown)"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.47,thinkMax:2.24,aggression:0.26}, towers:{playerKingHp:2543,playerPrincessHp:1464,enemyKingHp:1712,enemyPrincessHp:998}, reward:16},
  {id:16, name:"Tower Pressure", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.46,thinkMax:2.23,aggression:0.26}, towers:{playerKingHp:2539,playerPrincessHp:1462,enemyKingHp:1727,enemyPrincessHp:1009}, reward:16},
  {id:17, name:"Quick Defense", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.45,thinkMax:2.22,aggression:0.27}, towers:{playerKingHp:2535,playerPrincessHp:1459,enemyKingHp:1742,enemyPrincessHp:1019}, reward:16},
  {id:18, name:"Counter March", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","spears","cannon","bomber","arrows","fireball","giant"],thinkMin:1.45,thinkMax:2.21,aggression:0.28}, towers:{playerKingHp:2531,playerPrincessHp:1457,enemyKingHp:1757,enemyPrincessHp:1030}, reward:16},
  {id:19, name:"Fireball Test", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","spears","archers","arrows","cannon","fireball","bomber","giant"],thinkMin:1.44,thinkMax:2.2,aggression:0.29}, towers:{playerKingHp:2527,playerPrincessHp:1454,enemyKingHp:1772,enemyPrincessHp:1040}, reward:16},
  {id:20, name:"Giant Steps", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["spears","archers","knight","cannon","arrows","bomber","fireball","giant"],thinkMin:1.43,thinkMax:2.19,aggression:0.29}, towers:{playerKingHp:2523,playerPrincessHp:1452,enemyKingHp:1787,enemyPrincessHp:1051}, reward:18},
  {id:21, name:"Arena Gate", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.42,thinkMax:2.18,aggression:0.3}, towers:{playerKingHp:2519,playerPrincessHp:1449,enemyKingHp:1803,enemyPrincessHp:1062}, reward:18},
  {id:22, name:"Stone Bridge", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.41,thinkMax:2.17,aggression:0.31}, towers:{playerKingHp:2515,playerPrincessHp:1446,enemyKingHp:1818,enemyPrincessHp:1072}, reward:18},
  {id:23, name:"Scout Patrol", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.4,thinkMax:2.16,aggression:0.32}, towers:{playerKingHp:2511,playerPrincessHp:1444,enemyKingHp:1833,enemyPrincessHp:1083}, reward:18},
  {id:24, name:"Shield Wall", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.39,thinkMax:2.14,aggression:0.32}, towers:{playerKingHp:2507,playerPrincessHp:1441,enemyKingHp:1848,enemyPrincessHp:1093}, reward:18},
  {id:25, name:"Arrow Rain", objective:{type:"crowns",target:2,text:"Win by 2+ crowns"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.38,thinkMax:2.13,aggression:0.33}, towers:{playerKingHp:2503,playerPrincessHp:1439,enemyKingHp:1863,enemyPrincessHp:1104}, reward:20},
  {id:26, name:"Cannon Corner", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.37,thinkMax:2.12,aggression:0.34}, towers:{playerKingHp:2498,playerPrincessHp:1436,enemyKingHp:1878,enemyPrincessHp:1115}, reward:20},
  {id:27, name:"Bomber Rush", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.36,thinkMax:2.11,aggression:0.35}, towers:{playerKingHp:2494,playerPrincessHp:1434,enemyKingHp:1893,enemyPrincessHp:1125}, reward:20},
  {id:28, name:"Knight Parade", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.35,thinkMax:2.1,aggression:0.35}, towers:{playerKingHp:2490,playerPrincessHp:1431,enemyKingHp:1909,enemyPrincessHp:1136}, reward:20},
  {id:29, name:"Spear Swarm", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.35,thinkMax:2.09,aggression:0.36}, towers:{playerKingHp:2486,playerPrincessHp:1429,enemyKingHp:1924,enemyPrincessHp:1146}, reward:20},
  {id:30, name:"River Raid", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:4, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.34,thinkMax:2.08,aggression:0.37}, towers:{playerKingHp:2482,playerPrincessHp:1426,enemyKingHp:1939,enemyPrincessHp:1157}, reward:22},
  {id:31, name:"Castle Foothold", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.33,thinkMax:2.07,aggression:0.38}, towers:{playerKingHp:2478,playerPrincessHp:1424,enemyKingHp:1954,enemyPrincessHp:1168}, reward:22},
  {id:32, name:"Dual Lanes", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.32,thinkMax:2.06,aggression:0.38}, towers:{playerKingHp:2474,playerPrincessHp:1421,enemyKingHp:1969,enemyPrincessHp:1178}, reward:22},
  {id:33, name:"Swift Strike", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.31,thinkMax:2.04,aggression:0.39}, towers:{playerKingHp:2470,playerPrincessHp:1419,enemyKingHp:1984,enemyPrincessHp:1189}, reward:22},
  {id:34, name:"Iron Guard", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.3,thinkMax:2.03,aggression:0.4}, towers:{playerKingHp:2466,playerPrincessHp:1416,enemyKingHp:2000,enemyPrincessHp:1200}, reward:22},
  {id:35, name:"Flame Alley", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.29,thinkMax:2.02,aggression:0.41}, towers:{playerKingHp:2462,playerPrincessHp:1414,enemyKingHp:2015,enemyPrincessHp:1210}, reward:24},
  {id:36, name:"Giant's Shadow", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.28,thinkMax:2.01,aggression:0.42}, towers:{playerKingHp:2458,playerPrincessHp:1411,enemyKingHp:2030,enemyPrincessHp:1221}, reward:24},
  {id:37, name:"Siege Drill", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.27,thinkMax:2,aggression:0.42}, towers:{playerKingHp:2454,playerPrincessHp:1409,enemyKingHp:2045,enemyPrincessHp:1231}, reward:24},
  {id:38, name:"Tower Trade", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.26,thinkMax:1.99,aggression:0.43}, towers:{playerKingHp:2450,playerPrincessHp:1406,enemyKingHp:2060,enemyPrincessHp:1242}, reward:24},
  {id:39, name:"Bridge Control", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.25,thinkMax:1.98,aggression:0.44}, towers:{playerKingHp:2446,playerPrincessHp:1404,enemyKingHp:2075,enemyPrincessHp:1253}, reward:24},
  {id:40, name:"Elixir Edge", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.25,thinkMax:1.97,aggression:0.45}, towers:{playerKingHp:2442,playerPrincessHp:1401,enemyKingHp:2090,enemyPrincessHp:1263}, reward:26},
  {id:41, name:"Royal Outpost", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.24,thinkMax:1.96,aggression:0.45}, towers:{playerKingHp:2438,playerPrincessHp:1398,enemyKingHp:2106,enemyPrincessHp:1274}, reward:26},
  {id:42, name:"Battle March", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.23,thinkMax:1.94,aggression:0.46}, towers:{playerKingHp:2434,playerPrincessHp:1396,enemyKingHp:2121,enemyPrincessHp:1284}, reward:26},
  {id:43, name:"Shock Volley", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.22,thinkMax:1.93,aggression:0.47}, towers:{playerKingHp:2430,playerPrincessHp:1393,enemyKingHp:2136,enemyPrincessHp:1295}, reward:26},
  {id:44, name:"Fortified Lane", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.21,thinkMax:1.92,aggression:0.48}, towers:{playerKingHp:2426,playerPrincessHp:1391,enemyKingHp:2151,enemyPrincessHp:1306}, reward:26},
  {id:45, name:"Twin Push", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.2,thinkMax:1.91,aggression:0.48}, towers:{playerKingHp:2422,playerPrincessHp:1388,enemyKingHp:2166,enemyPrincessHp:1316}, reward:28},
  {id:46, name:"Counter Strike", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.19,thinkMax:1.9,aggression:0.49}, towers:{playerKingHp:2418,playerPrincessHp:1386,enemyKingHp:2181,enemyPrincessHp:1327}, reward:28},
  {id:47, name:"Fire Line", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.18,thinkMax:1.89,aggression:0.5}, towers:{playerKingHp:2414,playerPrincessHp:1383,enemyKingHp:2196,enemyPrincessHp:1337}, reward:28},
  {id:48, name:"Stone Guard", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","giant","archers","spears","bomber","fireball","arrows","cannon"],thinkMin:1.17,thinkMax:1.88,aggression:0.51}, towers:{playerKingHp:2410,playerPrincessHp:1381,enemyKingHp:2212,enemyPrincessHp:1348}, reward:28},
  {id:49, name:"Ambush Point", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["knight","archers","bomber","giant","fireball","arrows","cannon","spears"],thinkMin:1.16,thinkMax:1.87,aggression:0.51}, towers:{playerKingHp:2406,playerPrincessHp:1378,enemyKingHp:2227,enemyPrincessHp:1359}, reward:28},
  {id:50, name:"Crown Chase", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.15,thinkMax:1.86,aggression:0.52}, towers:{playerKingHp:2402,playerPrincessHp:1376,enemyKingHp:2242,enemyPrincessHp:1369}, reward:30},
  {id:51, name:"War Camp", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.15,thinkMax:1.84,aggression:0.53}, towers:{playerKingHp:2397,playerPrincessHp:1373,enemyKingHp:2257,enemyPrincessHp:1380}, reward:30},
  {id:52, name:"Frontline", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.14,thinkMax:1.83,aggression:0.54}, towers:{playerKingHp:2393,playerPrincessHp:1371,enemyKingHp:2272,enemyPrincessHp:1390}, reward:30},
  {id:53, name:"Heavy March", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:1.13,thinkMax:1.82,aggression:0.54}, towers:{playerKingHp:2389,playerPrincessHp:1368,enemyKingHp:2287,enemyPrincessHp:1401}, reward:30},
  {id:54, name:"Blazing Bridge", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.12,thinkMax:1.81,aggression:0.55}, towers:{playerKingHp:2385,playerPrincessHp:1366,enemyKingHp:2303,enemyPrincessHp:1412}, reward:30},
  {id:55, name:"Defender's Stand", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.11,thinkMax:1.8,aggression:0.56}, towers:{playerKingHp:2381,playerPrincessHp:1363,enemyKingHp:2318,enemyPrincessHp:1422}, reward:32},
  {id:56, name:"Rival Arena", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:1.1,thinkMax:1.79,aggression:0.57}, towers:{playerKingHp:2377,playerPrincessHp:1361,enemyKingHp:2333,enemyPrincessHp:1433}, reward:32},
  {id:57, name:"Siege Line", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.09,thinkMax:1.78,aggression:0.57}, towers:{playerKingHp:2373,playerPrincessHp:1358,enemyKingHp:2348,enemyPrincessHp:1443}, reward:32},
  {id:58, name:"Storm Arrows", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.08,thinkMax:1.77,aggression:0.58}, towers:{playerKingHp:2369,playerPrincessHp:1356,enemyKingHp:2363,enemyPrincessHp:1454}, reward:32},
  {id:59, name:"Giant Escort", objective:{type:"crowns",target:1,text:"Win the battle"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:1.07,thinkMax:1.76,aggression:0.59}, towers:{playerKingHp:2365,playerPrincessHp:1353,enemyKingHp:2378,enemyPrincessHp:1465}, reward:32},
  {id:60, name:"Bomber Trap", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:180, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.06,thinkMax:1.74,aggression:0.6}, towers:{playerKingHp:2361,playerPrincessHp:1351,enemyKingHp:2393,enemyPrincessHp:1475}, reward:34},
  {id:61, name:"King's Road", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.05,thinkMax:1.73,aggression:0.6}, towers:{playerKingHp:2357,playerPrincessHp:1348,enemyKingHp:2409,enemyPrincessHp:1486}, reward:34},
  {id:62, name:"Iron Bridge", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:1.05,thinkMax:1.72,aggression:0.61}, towers:{playerKingHp:2353,playerPrincessHp:1345,enemyKingHp:2424,enemyPrincessHp:1496}, reward:34},
  {id:63, name:"Elite Scout", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.04,thinkMax:1.71,aggression:0.62}, towers:{playerKingHp:2349,playerPrincessHp:1343,enemyKingHp:2439,enemyPrincessHp:1507}, reward:34},
  {id:64, name:"Tower Gambit", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.03,thinkMax:1.7,aggression:0.63}, towers:{playerKingHp:2345,playerPrincessHp:1340,enemyKingHp:2454,enemyPrincessHp:1518}, reward:34},
  {id:65, name:"Double Lane", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:1.02,thinkMax:1.69,aggression:0.63}, towers:{playerKingHp:2341,playerPrincessHp:1338,enemyKingHp:2469,enemyPrincessHp:1528}, reward:36},
  {id:66, name:"Relentless Push", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1.01,thinkMax:1.68,aggression:0.64}, towers:{playerKingHp:2337,playerPrincessHp:1335,enemyKingHp:2484,enemyPrincessHp:1539}, reward:36},
  {id:67, name:"Cannon Siege", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:1,thinkMax:1.67,aggression:0.65}, towers:{playerKingHp:2333,playerPrincessHp:1333,enemyKingHp:2500,enemyPrincessHp:1550}, reward:36},
  {id:68, name:"Firestorm", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:0.99,thinkMax:1.66,aggression:0.66}, towers:{playerKingHp:2329,playerPrincessHp:1330,enemyKingHp:2515,enemyPrincessHp:1560}, reward:36},
  {id:69, name:"Knight's Charge", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.98,thinkMax:1.64,aggression:0.67}, towers:{playerKingHp:2325,playerPrincessHp:1328,enemyKingHp:2530,enemyPrincessHp:1571}, reward:36},
  {id:70, name:"Spear Flood", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.97,thinkMax:1.63,aggression:0.67}, towers:{playerKingHp:2321,playerPrincessHp:1325,enemyKingHp:2545,enemyPrincessHp:1581}, reward:38},
  {id:71, name:"Royal Siege", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:0.96,thinkMax:1.62,aggression:0.68}, towers:{playerKingHp:2317,playerPrincessHp:1323,enemyKingHp:2560,enemyPrincessHp:1592}, reward:38},
  {id:72, name:"Dark Arena", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.95,thinkMax:1.61,aggression:0.69}, towers:{playerKingHp:2313,playerPrincessHp:1320,enemyKingHp:2575,enemyPrincessHp:1603}, reward:38},
  {id:73, name:"Crown Assault", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.95,thinkMax:1.6,aggression:0.7}, towers:{playerKingHp:2309,playerPrincessHp:1318,enemyKingHp:2590,enemyPrincessHp:1613}, reward:38},
  {id:74, name:"Fortress Gate", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:0.94,thinkMax:1.59,aggression:0.7}, towers:{playerKingHp:2305,playerPrincessHp:1315,enemyKingHp:2606,enemyPrincessHp:1624}, reward:38},
  {id:75, name:"War Drums", objective:{type:"crowns",target:2,text:"Win by 2+ crowns"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.93,thinkMax:1.58,aggression:0.71}, towers:{playerKingHp:2301,playerPrincessHp:1313,enemyKingHp:2621,enemyPrincessHp:1634}, reward:40},
  {id:76, name:"Blitz Lane", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.92,thinkMax:1.57,aggression:0.72}, towers:{playerKingHp:2296,playerPrincessHp:1310,enemyKingHp:2636,enemyPrincessHp:1645}, reward:40},
  {id:77, name:"Tower Breaker", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:0.91,thinkMax:1.56,aggression:0.73}, towers:{playerKingHp:2292,playerPrincessHp:1308,enemyKingHp:2651,enemyPrincessHp:1656}, reward:40},
  {id:78, name:"Grand Push", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.9,thinkMax:1.54,aggression:0.73}, towers:{playerKingHp:2288,playerPrincessHp:1305,enemyKingHp:2666,enemyPrincessHp:1666}, reward:40},
  {id:79, name:"Last Stand", objective:{type:"crowns",target:1,text:"Win the battle"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","archers","knight","fireball","arrows","cannon","spears"],thinkMin:0.89,thinkMax:1.53,aggression:0.74}, towers:{playerKingHp:2284,playerPrincessHp:1303,enemyKingHp:2681,enemyPrincessHp:1677}, reward:40},
  {id:80, name:"Warlord's Test", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:170, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","knight","bomber","archers","fireball","arrows","spears","cannon"],thinkMin:0.88,thinkMax:1.52,aggression:0.75}, towers:{playerKingHp:2280,playerPrincessHp:1300,enemyKingHp:2776,enemyPrincessHp:1687}, reward:42},
  {id:81, name:"Champion Gate", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.87,thinkMax:1.51,aggression:0.76}, towers:{playerKingHp:2276,playerPrincessHp:1297,enemyKingHp:2792,enemyPrincessHp:1698}, reward:42},
  {id:82, name:"Master Arena", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.86,thinkMax:1.5,aggression:0.76}, towers:{playerKingHp:2272,playerPrincessHp:1295,enemyKingHp:2807,enemyPrincessHp:1709}, reward:42},
  {id:83, name:"Royal Gauntlet", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.85,thinkMax:1.49,aggression:0.77}, towers:{playerKingHp:2268,playerPrincessHp:1292,enemyKingHp:2822,enemyPrincessHp:1719}, reward:42},
  {id:84, name:"Titan March", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.85,thinkMax:1.48,aggression:0.78}, towers:{playerKingHp:2264,playerPrincessHp:1290,enemyKingHp:2837,enemyPrincessHp:1730}, reward:42},
  {id:85, name:"Inferno Bridge", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:5, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.84,thinkMax:1.47,aggression:0.79}, towers:{playerKingHp:2260,playerPrincessHp:1287,enemyKingHp:2852,enemyPrincessHp:1740}, reward:44},
  {id:86, name:"Siege Master", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.83,thinkMax:1.46,aggression:0.79}, towers:{playerKingHp:2256,playerPrincessHp:1285,enemyKingHp:2867,enemyPrincessHp:1751}, reward:44},
  {id:87, name:"Crown Hunt", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.82,thinkMax:1.44,aggression:0.8}, towers:{playerKingHp:2252,playerPrincessHp:1282,enemyKingHp:2883,enemyPrincessHp:1762}, reward:44},
  {id:88, name:"Iron Fortress", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.81,thinkMax:1.43,aggression:0.81}, towers:{playerKingHp:2248,playerPrincessHp:1280,enemyKingHp:2898,enemyPrincessHp:1772}, reward:44},
  {id:89, name:"Deadly Volley", objective:{type:"crowns",target:1,text:"Win the battle"}, time:160, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.8,thinkMax:1.42,aggression:0.82}, towers:{playerKingHp:2244,playerPrincessHp:1277,enemyKingHp:2913,enemyPrincessHp:1783}, reward:44},
  {id:90, name:"King's Challenge", objective:{type:"destroy_king",text:"Destroy the enemy King Tower"}, time:160, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.79,thinkMax:1.41,aggression:0.82}, towers:{playerKingHp:2240,playerPrincessHp:1275,enemyKingHp:2928,enemyPrincessHp:1793}, reward:46},
  {id:91, name:"Grandmaster I", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.78,thinkMax:1.4,aggression:0.83}, towers:{playerKingHp:2236,playerPrincessHp:1272,enemyKingHp:2943,enemyPrincessHp:1804}, reward:46},
  {id:92, name:"Grandmaster II", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.77,thinkMax:1.39,aggression:0.84}, towers:{playerKingHp:2232,playerPrincessHp:1270,enemyKingHp:2958,enemyPrincessHp:1815}, reward:46},
  {id:93, name:"Grandmaster III", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.76,thinkMax:1.38,aggression:0.85}, towers:{playerKingHp:2228,playerPrincessHp:1267,enemyKingHp:2973,enemyPrincessHp:1825}, reward:46},
  {id:94, name:"Grandmaster IV", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.75,thinkMax:1.37,aggression:0.85}, towers:{playerKingHp:2224,playerPrincessHp:1265,enemyKingHp:2989,enemyPrincessHp:1836}, reward:46},
  {id:95, name:"Grandmaster V", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.75,thinkMax:1.36,aggression:0.86}, towers:{playerKingHp:2220,playerPrincessHp:1262,enemyKingHp:3004,enemyPrincessHp:1846}, reward:48},
  {id:96, name:"Legend Arena", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.74,thinkMax:1.34,aggression:0.87}, towers:{playerKingHp:2216,playerPrincessHp:1260,enemyKingHp:3019,enemyPrincessHp:1857}, reward:48},
  {id:97, name:"Ultimate Siege", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.73,thinkMax:1.33,aggression:0.88}, towers:{playerKingHp:2212,playerPrincessHp:1257,enemyKingHp:3034,enemyPrincessHp:1868}, reward:48},
  {id:98, name:"Final Crown", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],thinkMin:0.72,thinkMax:1.32,aggression:0.88}, towers:{playerKingHp:2208,playerPrincessHp:1255,enemyKingHp:3049,enemyPrincessHp:1878}, reward:48},
  {id:99, name:"Royal Champion", objective:{type:"crowns",target:1,text:"Win the battle"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],thinkMin:0.71,thinkMax:1.31,aggression:0.89}, towers:{playerKingHp:2204,playerPrincessHp:1252,enemyKingHp:3064,enemyPrincessHp:1889}, reward:48},
  {id:100, name:"Arena Legend", objective:{type:"destroy_king",text:"Defeat the Arena Legend (destroy King Tower)"}, time:150, playerElixirStart:5, botElixirStart:6, elixirRateMul:1, bot:{deck:["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],thinkMin:0.7,thinkMax:1.3,aggression:0.9}, towers:{playerKingHp:2200,playerPrincessHp:1250,enemyKingHp:3080,enemyPrincessHp:1900}, reward:100},
];

function seededRand(seed) {
  let t = (seed >>> 0) || 1;
  return function() {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(arr, rand) { return arr[Math.floor(rand() * arr.length)]; }

function generateEndlessLevel(levelNum) {
  const n = levelNum;
  const rand = seededRand(n * 2654435761);
  const tier = n - MAX_PREDEFINED; // 1-based endless index
  const t = Math.min(1, tier / 120);
  const namesA = ["Endless Siege", "Endless Arena", "Endless Assault", "Endless War", "Endless Onslaught", "Endless Gauntlet", "Endless Rift"];
  const namesB = ["North", "South", "East", "West", "Prime", "Alpha", "Omega", "Storm", "Iron", "Crimson"];
  const name = pick(namesA, rand) + " " + pick(namesB, rand) + " " + n;
  const enemyKing = Math.floor(2800 + tier * 18 + rand() * 120);
  const enemyPrincess = Math.floor(1750 + tier * 12 + rand() * 80);
  const playerKing = Math.max(1700, Math.floor(2200 - Math.min(300, tier * 3)));
  const playerPrincess = Math.max(950, Math.floor(1250 - Math.min(180, tier * 2)));
  const time = tier % 3 === 0 ? 150 : (tier % 3 === 1 ? 160 : 170);
  const pStart = 5;
  const bStart = Math.min(7, 5 + Math.floor(tier / 20));
  const thinkMin = +(Math.max(0.35, 0.75 - Math.min(0.25, tier * 0.004))).toFixed(2);
  const thinkMax = +(Math.max(0.75, 1.35 - Math.min(0.35, tier * 0.005))).toFixed(2);
  const aggression = +(Math.min(0.99, 0.75 + Math.min(0.24, tier * 0.003))).toFixed(2);
  const deckPool = [
    ["giant","bomber","fireball","archers","knight","arrows","cannon","spears"],
    ["giant","fireball","bomber","knight","archers","arrows","cannon","spears"],
    ["bomber","giant","knight","archers","fireball","arrows","spears","cannon"],
    ["giant","knight","bomber","archers","fireball","arrows","cannon","spears"],
  ];
  // deterministic deck shuffle
  const baseDeck = pick(deckPool, rand).slice();
  for (let i = baseDeck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = baseDeck[i]; baseDeck[i] = baseDeck[j]; baseDeck[j] = tmp;
  }
  const objectiveRoll = Math.floor(rand() * 10);
  let objective;
  if (objectiveRoll === 0) objective = { type: "destroy_king", text: "Endless challenge: destroy the King Tower" };
  else if (objectiveRoll === 1) objective = { type: "crowns", target: 2, text: "Endless challenge: win by 2+ crowns" };
  else objective = { type: "crowns", target: 1, text: "Endless challenge: win the battle" };
  const reward = 30 + Math.floor(tier / 2);
  return {
    id: n,
    name,
    objective,
    time,
    playerElixirStart: pStart,
    botElixirStart: bStart,
    elixirRateMul: 1.0,
    bot: { deck: baseDeck, thinkMin, thinkMax, aggression },
    towers: { playerKingHp: playerKing, playerPrincessHp: playerPrincess, enemyKingHp: enemyKing, enemyPrincessHp: enemyPrincess },
    reward,
    endless: true,
  };
}

function getLevelConfig(levelNum) {
  const n = Math.max(1, Math.floor(levelNum || 1));
  if (n <= MAX_PREDEFINED) return LEVELS[n - 1];
  return generateEndlessLevel(n);
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && p.version === 1) {
        return {
          version: 1,
          level: Math.max(1, Math.floor(p.level || 1)),
          bestLevel: Math.max(1, Math.floor(p.bestLevel || p.level || 1)),
          trophies: Math.max(0, Math.floor(p.trophies || 0)),
        };
      }
    }
  } catch {}
  // Reset/migrate legacy progress so old random/progress does not leak.
  try {
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
  } catch {}
  return { version: 1, level: 1, bestLevel: 1, trophies: 0 };
}

function saveProgress(progress) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {}
}


function cardById(id) { return CARDS[id]; }

function makeTower(side, kind, x, y, hpOverride) {
  const isKing = kind === "king";
  const maxHp = hpOverride != null ? hpOverride : (isKing ? 2400 : 1400);
  return {
    id: `${side}-${kind}-${x}`,
    side, kind, x, y,
    hp: maxHp,
    maxHp,
    range: isKing ? 130 : 120,
    dmg: isKing ? 55 : 45,
    hit: 0.9,
    cd: 0,
    active: !isKing,
    dead: false,
    radius: isKing ? 34 : 28,
  };
}

function initialTowers(towerCfg = {}) {
  const pK = towerCfg.playerKingHp ?? 2400;
  const pP = towerCfg.playerPrincessHp ?? 1400;
  const eK = towerCfg.enemyKingHp ?? 2400;
  const eP = towerCfg.enemyPrincessHp ?? 1400;
  return [
    makeTower("player", "princess", W * 0.22, H - 210, pP),
    makeTower("player", "king", W * 0.5, H - 105, pK),
    makeTower("player", "princess", W * 0.78, H - 210, pP),
    makeTower("enemy", "princess", W * 0.22, 210, eP),
    makeTower("enemy", "king", W * 0.5, 105, eK),
    makeTower("enemy", "princess", W * 0.78, 210, eP),
  ];
}

function shuffle(arr, rand=Math.random) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--) { const j=Math.floor(rand()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

function newMatch(levelNum = 1) {
  const cfg = getLevelConfig(levelNum);
  const deck = shuffle(DECK);
  const botDeckBase = Array.isArray(cfg.bot?.deck) && cfg.bot.deck.length === 8 ? cfg.bot.deck.slice() : DECK.slice();
  const botDeck = shuffle(botDeckBase);
  return {
    phase: "play", // play | overtime | over
    levelNum: Math.max(1, Math.floor(levelNum)),
    levelCfg: cfg,
    timeLeft: cfg.time ?? MATCH_TIME,
    overtime: false,
    elixir: clamp(cfg.playerElixirStart ?? START_ELIXIR, 0, MAX_ELIXIR),
    botElixir: clamp(cfg.botElixirStart ?? START_ELIXIR, 0, MAX_ELIXIR),
    crowns: { player: 0, enemy: 0 },
    towers: initialTowers(cfg.towers || {}),
    units: [],
    buildings: [],
    effects: [],
    deckQueue: deck.slice(4),
    hand: deck.slice(0,4),
    next: deck[4],
    botQueue: botDeck.slice(4),
    botHand: botDeck.slice(0,4),
    botNext: botDeck[4],
    selected: null,
    winner: null,
    reason: "",
    botTimer: 1.2,
    botThinkMin: cfg.bot?.thinkMin ?? 0.9,
    botThinkMax: cfg.bot?.thinkMax ?? 1.8,
    botAggression: cfg.bot?.aggression ?? 0.35,
    elixirRateMul: cfg.elixirRateMul ?? 1,
    frozen: false,
    lastTick: 0,
  };
}

function sideSign(side) { return side === "player" ? -1 : 1; }
function enemySide(side) { return side === "player" ? "enemy" : "player"; }
function inOwnHalf(side, y) { return side === "player" ? y > RIVER_Y - 10 : y < RIVER_Y + 10; }
function laneForX(x) { return x < W / 2 ? "left" : "right"; }
function bridgeX(lane) { return lane === "left" ? BRIDGES[0] : BRIDGES[1]; }
function deployLimitY(side) {
  // if enemy princess on that lane is dead, allow some forward placement
  return side === "player" ? RIVER_Y + 8 : RIVER_Y - 8;
}

function canDeploy(state, side, cardId, x, y) {
  const card = cardById(cardId);
  if (!card || state.phase === "over") return false;
  const el = side === "player" ? state.elixir : state.botElixir;
  if (el < card.cost) return false;
  x = clamp(x, 40, W - 40);
  y = clamp(y, 60, H - 60);
  if (card.type === "spell") return true;
  // deployment side rules
  const lane = laneForX(x);
  const enemyPrincessDead = state.towers.some(t => t.side === enemySide(side) && t.kind === "princess" && t.dead && ((lane === "left" && t.x < W/2) || (lane === "right" && t.x > W/2)));
  if (side === "player") {
    const limit = enemyPrincessDead ? RIVER_Y - 70 : RIVER_Y + 8;
    if (y < limit) return false;
  } else {
    const limit = enemyPrincessDead ? RIVER_Y + 70 : RIVER_Y - 8;
    if (y > limit) return false;
  }
  return true;
}

function spendElixir(state, side, amount) {
  if (side === "player") state.elixir = clamp(state.elixir - amount, 0, MAX_ELIXIR);
  else state.botElixir = clamp(state.botElixir - amount, 0, MAX_ELIXIR);
}

function cycleHand(state, side, cardId) {
  const hand = side === "player" ? state.hand : state.botHand;
  const queue = side === "player" ? state.deckQueue : state.botQueue;
  const idx = hand.indexOf(cardId);
  if (idx < 0) return;
  const next = queue.shift();
  queue.push(cardId);
  hand[idx] = next;
  if (side === "player") state.next = state.deckQueue[0] || cardId;
  else state.botNext = state.botQueue[0] || cardId;
}

function spawnTroop(state, side, card, x, y) {
  const count = card.count || 1;
  for (let i = 0; i < count; i++) {
    const ox = count === 1 ? 0 : (i - (count - 1) / 2) * 18;
    const oy = count === 1 ? 0 : (i % 2 === 0 ? -8 : 8);
    state.units.push({
      id: Math.random().toString(36).slice(2,9),
      side, card: card.id,
      x: clamp(x + ox, 30, W - 30),
      y: clamp(y + oy, 40, H - 40),
      hp: card.hp, maxHp: card.hp,
      dmg: card.dmg, hit: card.hit, cd: Math.random() * 0.3,
      speed: card.speed, range: card.range, radius: card.radius,
      splash: card.splash || 0, towerOnly: !!card.towerOnly,
      color: card.color, lane: laneForX(x),
    });
  }
}

function spawnBuilding(state, side, card, x, y) {
  state.buildings.push({
    id: Math.random().toString(36).slice(2,9),
    side, card: card.id,
    x: clamp(x, 40, W - 40), y: clamp(y, 60, H - 60),
    hp: card.hp, maxHp: card.hp,
    dmg: card.dmg, hit: card.hit, cd: 0,
    range: card.range, radius: card.radius, life: card.life, color: card.color,
  });
}

function damageTower(state, tower, dmg) {
  if (tower.dead) return;
  tower.hp -= dmg;
  if (tower.kind === "king" && !tower.active) tower.active = true;
  if (tower.hp <= 0) {
    tower.hp = 0; tower.dead = true;
    state.crowns[tower.side === "player" ? "enemy" : "player"] += 1;
    state.effects.push({ type:"ring", x:tower.x, y:tower.y, r:20, maxR:70, life:0.8, color:"#fbbf24" });
    if (tower.kind === "princess") {
      const king = state.towers.find(t => t.side === tower.side && t.kind === "king");
      if (king) king.active = true;
    }
    if (tower.kind === "king") {
      const winner = tower.side === "player" ? "enemy" : "player";
      endMatch(state, winner, "King tower destroyed");
    }
  }
}

function applySpell(state, side, card, x, y) {
  const foe = enemySide(side);
  for (const u of state.units) {
    if (u.side !== foe) continue;
    if (dist(x,y,u.x,u.y) <= card.radius) u.hp -= card.dmg;
  }
  for (const b of state.buildings) {
    if (b.side !== foe) continue;
    if (dist(x,y,b.x,b.y) <= card.radius + b.radius) b.hp -= card.dmg;
  }
  for (const t of state.towers) {
    if (t.side !== foe || t.dead) continue;
    if (dist(x,y,t.x,t.y) <= card.radius + t.radius) damageTower(state, t, card.dmg);
  }
  state.effects.push({ type:"ring", x, y, r:10, maxR:card.radius, life:0.45, color:card.color });
}

function deployCard(state, side, cardId, x, y) {
  if (!canDeploy(state, side, cardId, x, y)) return false;
  const card = cardById(cardId);
  spendElixir(state, side, card.cost);
  cycleHand(state, side, cardId);
  if (card.type === "spell") applySpell(state, side, card, x, y);
  else if (card.type === "building") spawnBuilding(state, side, card, x, y);
  else spawnTroop(state, side, card, x, y);
  state.effects.push({ type:"pulse", x, y, r:8, maxR:28, life:0.3, color: side === "player" ? "#60a5fa" : "#f87171" });
  return true;
}

function targetFor(unit, state) {
  const foe = enemySide(unit.side);
  let best = null, bestD = Infinity;
  const consider = (obj, type) => {
    const d = dist(unit.x, unit.y, obj.x, obj.y) - (obj.radius || 0);
    if (d < bestD) { bestD = d; best = { obj, type }; }
  };
  if (!unit.towerOnly) {
    for (const u of state.units) if (u.side === foe && u.hp > 0) consider(u, "unit");
    for (const b of state.buildings) if (b.side === foe && b.hp > 0) consider(b, "building");
  }
  for (const t of state.towers) if (t.side === foe && !t.dead && (t.kind !== "king" || t.active)) consider(t, "tower");
  // if king inactive and no princess targets, include it? no, only when active
  if (!best) {
    for (const t of state.towers) if (t.side === foe && !t.dead) consider(t, "tower");
  }
  return best;
}

function moveUnit(unit, state, dt) {
  const target = targetFor(unit, state);
  if (!target) return;
  const obj = target.obj;
  const d = dist(unit.x, unit.y, obj.x, obj.y) - (obj.radius || 0);
  if (d <= unit.range) return;
  // pathing: move toward bridge when on own side and need to cross river
  let tx = obj.x, ty = obj.y;
  const needBridge = (unit.side === "player" && unit.y > RIVER_Y && obj.y < RIVER_Y) || (unit.side === "enemy" && unit.y < RIVER_Y && obj.y > RIVER_Y);
  if (needBridge) {
    const bx = bridgeX(unit.lane || laneForX(unit.x));
    const onBridgeY = unit.side === "player" ? RIVER_Y + 20 : RIVER_Y - 20;
    const pastBridgeY = unit.side === "player" ? RIVER_Y - 20 : RIVER_Y + 20;
    const atBridgeX = Math.abs(unit.x - bx) < 26;
    if (!atBridgeX) { tx = bx; ty = onBridgeY; }
    else if ((unit.side === "player" && unit.y > pastBridgeY) || (unit.side === "enemy" && unit.y < pastBridgeY)) { tx = bx; ty = obj.y; }
  }
  const dx = tx - unit.x, dy = ty - unit.y;
  const len = Math.hypot(dx, dy) || 1;
  unit.x = clamp(unit.x + (dx / len) * unit.speed * dt, 24, W - 24);
  unit.y = clamp(unit.y + (dy / len) * unit.speed * dt, 24, H - 24);
}

function attackTarget(state, attacker, target, dt, isTower=false) {
  attacker.cd -= dt;
  if (attacker.cd > 0) return;
  const obj = target.obj;
  const d = dist(attacker.x, attacker.y, obj.x, obj.y) - (obj.radius || 0);
  const range = attacker.range + (isTower ? 0 : 0);
  if (d > range) return;
  attacker.cd = attacker.hit;
  if (target.type === "unit") {
    obj.hp -= attacker.dmg;
    if (attacker.splash) {
      for (const u of state.units) {
        if (u.side !== obj.side || u === obj) continue;
        if (dist(obj.x, obj.y, u.x, u.y) <= attacker.splash) u.hp -= attacker.dmg * 0.7;
      }
    }
  } else if (target.type === "building") {
    obj.hp -= attacker.dmg;
  } else if (target.type === "tower") {
    damageTower(state, obj, attacker.dmg);
  }
  state.effects.push({ type:"hit", x:obj.x, y:obj.y, life:0.18, color: attacker.color || "#fff" });
}

function updateUnits(state, dt) {
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const target = targetFor(u, state);
    if (target) {
      const d = dist(u.x,u.y,target.obj.x,target.obj.y) - (target.obj.radius||0);
      if (d <= u.range) attackTarget(state, u, target, dt);
      else moveUnit(u, state, dt);
    } else {
      u.y += sideSign(u.side) * u.speed * dt;
    }
  }
  state.units = state.units.filter(u => u.hp > 0);
}

function updateBuildings(state, dt) {
  for (const b of state.buildings) {
    b.life -= dt;
    if (b.life <= 0) { b.hp = 0; continue; }
    b.cd -= dt;
    if (b.cd > 0) continue;
    const foe = enemySide(b.side);
    let best=null, bestD=Infinity;
    for (const u of state.units) {
      if (u.side !== foe || u.hp <= 0) continue;
      const d = dist(b.x,b.y,u.x,u.y);
      if (d <= b.range && d < bestD) { bestD=d; best={obj:u,type:"unit"}; }
    }
    if (best) { b.cd = b.hit; best.obj.hp -= b.dmg; state.effects.push({type:"hit",x:best.obj.x,y:best.obj.y,life:0.15,color:b.color}); }
  }
  state.buildings = state.buildings.filter(b => b.hp > 0);
}

function updateTowers(state, dt) {
  for (const t of state.towers) {
    if (t.dead || !t.active) continue;
    t.cd -= dt;
    if (t.cd > 0) continue;
    const foe = enemySide(t.side);
    let best=null, bestD=Infinity;
    const consider = (obj,type) => {
      const d = dist(t.x,t.y,obj.x,obj.y);
      if (d <= t.range && d < bestD) { bestD=d; best={obj,type}; }
    };
    for (const u of state.units) if (u.side === foe && u.hp > 0) consider(u,"unit");
    for (const b of state.buildings) if (b.side === foe && b.hp > 0) consider(b,"building");
    if (best) { t.cd = t.hit; if (best.type === "unit") best.obj.hp -= t.dmg; else if (best.type === "building") best.obj.hp -= t.dmg; state.effects.push({type:"hit",x:best.obj.x,y:best.obj.y,life:0.15,color:"#fde68a"}); }
  }
  state.units = state.units.filter(u => u.hp > 0);
  state.buildings = state.buildings.filter(b => b.hp > 0);
}

function endMatch(state, winner, reason) {
  if (state.phase === "over") return;
  state.phase = "over";
  state.winner = winner; // "player" | "enemy" | "draw"
  state.reason = reason;
}

function checkTimerEnd(state) {
  if (state.phase === "over") return;
  if (state.timeLeft > 0) return;
  if (!state.overtime) {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(state, state.crowns.player > state.crowns.enemy ? "player" : "enemy", "Time over");
      return;
    }
    state.overtime = true;
    state.phase = "overtime";
    state.timeLeft = OVERTIME_TIME;
    return;
  }
  // overtime ended: tiebreak by lowest tower HP remaining total? PRD says lowest-HP tower has more HP loses; simplified: compare lowest remaining tower hp, else draw
  const lowest = (side) => {
    const hs = state.towers.filter(t => t.side === side && !t.dead).map(t => t.hp);
    return hs.length ? Math.min(...hs) : 0;
  };
  const lp = lowest("player"), le = lowest("enemy");
  if (lp === le) endMatch(state, "draw", "Draw");
  else endMatch(state, lp > le ? "player" : "enemy", "Tiebreaker");
}

function updateElixir(state, dt) {
  const base = (state.timeLeft <= DOUBLE_TIME || state.overtime) ? ELIXIR_RATE_X2 : ELIXIR_RATE;
  const rate = base * (state.elixirRateMul || 1);
  state.elixir = clamp(state.elixir + rate * dt, 0, MAX_ELIXIR);
  state.botElixir = clamp(state.botElixir + rate * dt, 0, MAX_ELIXIR);
}

function botThink(state, dt) {
  state.botTimer -= dt;
  if (state.botTimer > 0 || state.phase === "over") return;
  const tMin = state.botThinkMin ?? 0.9;
  const tMax = state.botThinkMax ?? 1.8;
  state.botTimer = tMin + Math.random() * Math.max(0.1, tMax - tMin);
  const playable = state.botHand.filter(id => cardById(id).cost <= state.botElixir);
  if (!playable.length) { state.botTimer = 0.35; return; }
  // simple priorities: defend if enemy near bot towers, else push
  let threat = null, threatD = Infinity;
  for (const u of state.units) {
    if (u.side !== "player") continue;
    if (u.y < RIVER_Y) { const d = RIVER_Y - u.y; if (d < threatD) { threatD=d; threat=u; } }
  }
  let cardId = playable[Math.floor(Math.random()*playable.length)];
  const aggression = state.botAggression ?? 0.35;
  // prefer cheap defense or aggressive push based on level aggression
  if (threat) {
    const defPool = ["cannon","spears","archers","knight","bomber","arrows","fireball","giant"];
    const def = playable.find(id => defPool.includes(id));
    if (def) cardId = def;
    // occasionally spell the threat cluster on harder levels
    if (Math.random() < aggression * 0.35) {
      const spell = playable.find(id => id === "fireball" || id === "arrows");
      if (spell) cardId = spell;
    }
  } else {
    const pushPool = ["giant","knight","archers","bomber","spears","fireball","arrows","cannon"];
    const push = playable.find(id => pushPool.includes(id));
    if (push && (state.botElixir >= 5 || Math.random() < aggression)) cardId = push;
    if (Math.random() < aggression * 0.25) {
      const heavy = playable.find(id => id === "giant" || id === "bomber");
      if (heavy) cardId = heavy;
    }
  }
  const card = cardById(cardId);
  let x = W * (0.3 + Math.random()*0.4), y = 260;
  if (card.type === "spell") {
    // target player cluster near bridge or tower
    let tx=W/2, ty=H-260, best=0;
    for (const u of state.units) if (u.side==="player") { let n=0; for (const o of state.units) if (o.side==="player" && dist(u.x,u.y,o.x,o.y)<card.radius) n++; if (n>best){best=n;tx=u.x;ty=u.y;} }
    if (best===0) { tx = W/2; ty = H-220; }
    x=tx; y=ty;
  } else if (threat) {
    x = clamp(threat.x + (Math.random()-0.5)*40, 60, W-60);
    y = clamp(threat.y - 40, 120, RIVER_Y - 30);
    if (card.type === "building") y = clamp(threat.y - 70, 140, RIVER_Y - 40);
  } else {
    const lane = Math.random() < 0.5 ? "left" : "right";
    x = bridgeX(lane) + (Math.random()-0.5)*30;
    y = card.type === "building" ? 300 : 260;
    if (card.id === "giant") y = 170;
  }
  deployCard(state, "enemy", cardId, x, y);
}

function updateEffects(state, dt) {
  for (const e of state.effects) {
    e.life -= dt;
    if (e.type === "ring" || e.type === "pulse") e.r = lerp(e.r, e.maxR, 0.18);
  }
  state.effects = state.effects.filter(e => e.life > 0);
}

function step(state, dt) {
  if (state.phase === "over") return;
  if (!state.frozen) state.timeLeft -= dt;
  if (state.timeLeft <= 0) { state.timeLeft = 0; checkTimerEnd(state); }
  updateElixir(state, dt);
  botThink(state, dt);
  updateUnits(state, dt);
  updateBuildings(state, dt);
  updateTowers(state, dt);
  updateEffects(state, dt);
  // sudden death: first tower in overtime wins (any tower destroyed gives crown; if crowns changed in overtime and unequal, winner)
  if (state.overtime && state.phase !== "over") {
    if (state.crowns.player !== state.crowns.enemy) {
      endMatch(state, state.crowns.player > state.crowns.enemy ? "player" : "enemy", "Sudden death tower");
    }
  }
}

function drawArena(ctx, state) {
  ctx.clearRect(0,0,W,H);
  // background
  const g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#7f1d1d"); g.addColorStop(0.48,"#7f1d1d");
  g.addColorStop(0.48,"#1e3a8a"); g.addColorStop(0.52,"#1e3a8a");
  g.addColorStop(0.52,"#14532d"); g.addColorStop(1,"#14532d");
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  // lanes ground
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.fillRect(0,0,W*0.5-46,H);
  ctx.fillRect(W*0.5+46,0,W*0.5-46,H);
  // river
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(0,RIVER_Y-22,W,44);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  for (let i=0;i<8;i++){ ctx.fillRect(i*80+((Date.now()/40)%80), RIVER_Y-4, 36, 3); }
  // bridges
  for (const bx of BRIDGES) {
    ctx.fillStyle = "#92400e";
    ctx.fillRect(bx-BRIDGE_W/2, RIVER_Y-30, BRIDGE_W, 60);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(bx-BRIDGE_W/2+6, RIVER_Y-24, BRIDGE_W-12, 48);
  }
  // mid line
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.setLineDash([8,8]); ctx.beginPath(); ctx.moveTo(0,RIVER_Y); ctx.lineTo(W,RIVER_Y); ctx.stroke(); ctx.setLineDash([]);
  // deploy limit hint
  if (state.selected && state.phase !== "over") {
    ctx.fillStyle = "rgba(96,165,250,0.08)";
    ctx.fillRect(0,RIVER_Y,W,H-RIVER_Y);
  }
}

function drawTower(ctx, t) {
  if (t.dead) return;
  ctx.save();
  ctx.translate(t.x,t.y);
  ctx.fillStyle = t.side === "player" ? "#2563eb" : "#dc2626";
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 2;
  const r = t.radius;
  ctx.beginPath();
  ctx.moveTo(-r, r); ctx.lineTo(-r, -r*0.3); ctx.lineTo(-r*0.5, -r); ctx.lineTo(r*0.5, -r); ctx.lineTo(r, -r*0.3); ctx.lineTo(r, r); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = t.kind === "king" ? "#fbbf24" : "#e5e7eb";
  ctx.fillRect(-r*0.45, -r*0.2, r*0.9, r*0.7);
  if (t.kind === "king" && !t.active) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-r, -r, r*2, r*2);
  }
  // hp
  const w=54,hpW=w*(t.hp/t.maxHp);
  ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(-w/2, -r-18, w, 7);
  ctx.fillStyle = t.side === "player" ? "#22c55e" : "#f97316"; ctx.fillRect(-w/2, -r-18, hpW, 7);
  ctx.strokeStyle="rgba(255,255,255,0.5)"; ctx.strokeRect(-w/2,-r-18,w,7);
  ctx.restore();
}

function drawUnit(ctx, u) {
  ctx.save();
  ctx.translate(u.x,u.y);
  ctx.fillStyle = u.color;
  ctx.strokeStyle = u.side === "player" ? "#bfdbfe" : "#fecaca";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0,0,u.radius,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#111827";
  ctx.font = "bold 10px system-ui,sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const icon = u.card === "giant" ? "G" : u.card === "archers" ? "A" : u.card === "knight" ? "K" : u.card === "spears" ? "S" : "B";
  ctx.fillText(icon,0,1);
  const w=28, hpW=w*(u.hp/u.maxHp);
  ctx.fillStyle="rgba(0,0,0,0.45)"; ctx.fillRect(-w/2,-u.radius-12,w,4);
  ctx.fillStyle="#4ade80"; ctx.fillRect(-w/2,-u.radius-12,hpW,4);
  ctx.restore();
}

function drawBuilding(ctx, b) {
  ctx.save();
  ctx.translate(b.x,b.y);
  ctx.fillStyle = b.color;
  ctx.strokeStyle = b.side === "player" ? "#bfdbfe" : "#fecaca";
  ctx.lineWidth = 2;
  ctx.fillRect(-b.radius,-b.radius,b.radius*2,b.radius*2);
  ctx.strokeRect(-b.radius,-b.radius,b.radius*2,b.radius*2);
  ctx.fillStyle="#111827"; ctx.font="bold 10px system-ui,sans-serif"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText("C",0,0);
  const w=34,hpW=w*(b.hp/b.maxHp);
  ctx.fillStyle="rgba(0,0,0,0.45)"; ctx.fillRect(-w/2,-b.radius-12,w,4);
  ctx.fillStyle="#4ade80"; ctx.fillRect(-w/2,-b.radius-12,hpW,4);
  ctx.restore();
}

function drawEffects(ctx, state) {
  for (const e of state.effects) {
    const a = clamp(e.life / 0.5, 0, 1);
    if (e.type === "ring" || e.type === "pulse") {
      ctx.globalAlpha = a;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r,0,Math.PI*2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.type === "hit") {
      ctx.globalAlpha = a;
      ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(e.x,e.y,8,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function render(ctx, state) {
  drawArena(ctx, state);
  for (const b of state.buildings) drawBuilding(ctx,b);
  for (const t of state.towers) drawTower(ctx,t);
  for (const u of state.units) drawUnit(ctx,u);
  drawEffects(ctx,state);
  // crowns/timer overlay on canvas for clarity
  ctx.fillStyle = "rgba(15,23,42,0.55)";
  ctx.fillRect(W/2-58, 8, 116, 30);
  ctx.fillStyle = "#fff"; ctx.font = "700 16px ui-monospace,SFMono-Regular,Menlo,monospace"; ctx.textAlign="center"; ctx.textBaseline="middle";
  ctx.fillText(fmtTime(state.timeLeft), W/2, 23);
  ctx.fillStyle = "#fde68a"; ctx.font = "700 14px system-ui,sans-serif";
  ctx.textAlign = "right"; ctx.fillText(String(state.crowns.enemy), W-18, 24);
  ctx.textAlign = "left"; ctx.fillText(String(state.crowns.player), 18, H-24);
  if (state.overtime || state.timeLeft <= DOUBLE_TIME) {
    ctx.fillStyle = "#a78bfa"; ctx.font = "700 12px system-ui,sans-serif"; ctx.textAlign="center";
    ctx.fillText(state.overtime ? "SUDDEN DEATH" : "x2 ELIXIR", W/2, 48);
  }
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  let progress = loadProgress();
  let levelNum = progress.level || 1;
  // Persist immediately so legacy keys are cleared/versioned progress exists.
  progress.level = levelNum;
  progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum);
  saveProgress(progress);
  let state = newMatch(levelNum);
  let raf = 0, last = 0, acc = 0;
  let destroyed = false;
  let bannerTimer = 0;

  const ui = createGameShell(root, {
    prefix: "cr",
    category: context.category || META.category,
    hud: {
      keys: { turn: "phase", gold: "elixir", score: "crowns", best: "level" },
      values: { phase: "3:00", elixir: "5/10", crowns: "0 - 0", level: "1" },
    },
    info: [
      { key: "next", label: "NEXT" },
      { key: "mode", label: "MODE" },
      { key: "objective", label: "OBJECTIVE" },
      { key: "arena", label: "ARENA" },
    ],
    controls: [],
    board: { type: "canvas", width: W, height: H, className: "cr-canvas" },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Goal", paragraphs: ["Win 100 handcrafted arena campaign levels. Each level sets towers, AI deck/behavior, and starting resources. Level 101+ generates endless scenarios."] },
          { title: "Controls", items: [
            "Select a card in your hand, then click/tap your side of the arena to deploy it.",
            "Spells can be cast anywhere. Troops and buildings deploy on your side.",
            "Press H for help, C for cheats, P to pause, R to restart level.",
          ] },
          { title: "Rules", items: [
            "Elixir regenerates up to 10. Last minute is double elixir.",
            "Princess Towers attack nearby enemies; King Tower activates after damage.",
            "Overtime is sudden death: first tower destroyed wins.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        toggles: [
          { key: "cheat", value: "freeze", label: "Freeze timer" },
        ],
        cardActions: [
          { key: "cheatact", value: "elixir", label: "Full elixir" },
          { key: "cheatact", value: "spawn", label: "Spawn Knight" },
          { key: "cheatact", value: "tower", label: "Damage enemy tower" },
          { key: "cheatact", value: "win", label: "Win level" },
        ],
        note: "Cheats are for local testing only.",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      over: {
        title: "Battle over",
        stats: [
          { label: "Crowns", key: "crowns" },
          { label: "Level", key: "level" },
          { label: "Trophies", key: "trophies" },
        ],
        primary: "Next level", primaryAction: "next",
        secondary: "Retry", secondaryAction: "restart",
      },
    },
  });

  const canvas = ui.canvas;
  const ctx = canvas.getContext("2d");
  const board = ui.board;

  // hand UI
  const handEl = document.createElement("div");
  handEl.className = "cr-hand";
  handEl.dataset.hand = "";
  board.append(handEl);
  const banner = document.createElement("div");
  banner.className = "cr-banner";
  board.append(banner);

  function showBanner(text, sec=1.6) {
    banner.textContent = text;
    banner.classList.add("on");
    bannerTimer = sec;
  }

  function persistProgress() {
    progress.level = levelNum;
    progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum);
    progress.trophies = Math.max(0, progress.trophies || 0);
    saveProgress(progress);
  }

  function updateHud() {
    const phase = state.phase === "over" ? "Over" : state.overtime ? "OT" : fmtTime(state.timeLeft);
    ui.setChip("phase", phase);
    ui.setChip("elixir", `${Math.floor(state.elixir)}/10`);
    ui.setChip("crowns", `${state.crowns.player} - ${state.crowns.enemy}`);
    ui.setChip("level", String(levelNum));
    ui.setChip("next", cardById(state.next)?.name || "—");
    ui.setChip("mode", state.timeLeft <= DOUBLE_TIME || state.overtime ? "x2" : "1v1");
    const cfg = state.levelCfg || getLevelConfig(levelNum);
    ui.setChip("objective", cfg.objective?.text || "Win the battle");
    ui.setChip("arena", cfg.endless ? `Endless ${levelNum}` : `${levelNum} / ${MAX_PREDEFINED}: ${cfg.name}`);
  }

  function renderHand() {
    handEl.replaceChildren();
    state.hand.forEach((id, i) => {
      const card = cardById(id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cr-card" + (state.selected === i ? " sel" : "");
      btn.disabled = state.phase === "over" || state.elixir < card.cost;
      btn.dataset.cardIdx = String(i);
      const cost = document.createElement("span");
      cost.className = "cr-cost";
      cost.textContent = String(card.cost);
      const name = document.createElement("b");
      name.textContent = card.name;
      const type = document.createElement("small");
      type.textContent = card.type;
      btn.append(cost, name, type);
      handEl.append(btn);
    });
    const next = document.createElement("div");
    next.className = "cr-card next";
    const nc = document.createElement("span"); nc.className = "cr-cost"; nc.textContent = String(cardById(state.next)?.cost ?? "-");
    const nn = document.createElement("b"); nn.textContent = cardById(state.next)?.name || "Next";
    const nt = document.createElement("small"); nt.textContent = "Next";
    next.append(nc, nn, nt);
    handEl.append(next);
  }

  function syncOver() {
    if (state.phase !== "over") { ui.hide("over"); return; }
    const win = state.winner === "player";
    const draw = state.winner === "draw";
    const cfg = state.levelCfg || getLevelConfig(levelNum);
    ui.overlay("over").querySelector(".gui-head h3").textContent = draw ? "Draw" : win ? "Victory" : "Defeat";
    ui.overlay("over").querySelector('[data-out="crowns"]').textContent = `${state.crowns.player} - ${state.crowns.enemy}`;
    ui.overlay("over").querySelector('[data-out="level"]').textContent = `${levelNum}${cfg.endless ? " (Endless)" : " / 100"}`;
    ui.overlay("over").querySelector('[data-out="trophies"]').textContent = String(progress.trophies || 0);
    const primary = ui.overlay("over").querySelector('[data-ui-action="next"]');
    if (primary) primary.textContent = win ? (levelNum >= MAX_PREDEFINED ? "Next endless" : "Next level") : "Retry level";
    ui.show("over");
  }

  function finishIfOver() {
    if (state.phase !== "over" || state._scored) return;
    // Enforce objective crown target when not a king-destroy win.
    const cfg = state.levelCfg || getLevelConfig(levelNum);
    if (state.winner === "player" && cfg.objective?.type === "crowns" && cfg.objective.target === 2 && state.reason !== "King tower destroyed" && state.reason !== "Sudden death tower") {
      if (state.crowns.player < 2 || state.crowns.player <= state.crowns.enemy) {
        state.winner = "enemy";
        state.reason = "Objective failed (need 2+ crowns)";
      }
    }
    state._scored = true;
    if (state.winner === "player") {
      progress.trophies = (progress.trophies || 0) + (cfg.reward || 20);
      progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum + 1);
      // advance campaign progress to next level on win
      progress.level = Math.max(progress.level || 1, levelNum + 1);
      saveProgress(progress);
      showBanner(levelNum >= MAX_PREDEFINED ? "Endless victory!" : "Victory!", 2.2);
    } else if (state.winner === "enemy") {
      progress.trophies = Math.max(0, (progress.trophies || 0) - 5);
      // keep current level on loss
      progress.level = levelNum;
      progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum);
      saveProgress(progress);
      showBanner("Defeat - try again", 2.2);
    } else {
      progress.level = levelNum;
      progress.bestLevel = Math.max(progress.bestLevel || 1, levelNum);
      saveProgress(progress);
      showBanner("Draw - try again", 2.2);
    }
    syncOver();
    renderHand();
    updateHud();
  }

  function loadLevel(n, announce = true) {
    levelNum = Math.max(1, Math.floor(n));
    state = newMatch(levelNum);
    state.frozen = ui.overlay("cheats").querySelector('[data-cheat="freeze"]')?.classList.contains("on") || false;
    ui.hide("over"); ui.hide("pause"); ui.hide("help"); ui.hide("cheats");
    ui.setButton("pause", { label: "Pause", icon: "pause" });
    renderHand(); updateHud(); syncOver();
    if (announce) {
      const cfg = state.levelCfg;
      showBanner(`Level ${levelNum}: ${cfg.name}`, 1.6);
    }
  }

  function restart() {
    loadLevel(levelNum, true);
  }

  function nextLevel() {
    if (state.phase === "over" && state.winner === "player") {
      loadLevel(levelNum + 1, true);
    } else {
      loadLevel(levelNum, true);
    }
  }

  function togglePause(force) {
    if (state.phase === "over") return;
    const ov = ui.overlay("pause");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("pause"); ui.setButton("pause", { label: "Resume", icon: "play" }); }
    else { ui.hide("pause"); ui.setButton("pause", { label: "Pause", icon: "pause" }); }
  }

  function toggleHelp(force) {
    const ov = ui.overlay("help");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("help"); ui.hide("cheats"); }
    else ui.hide("help");
  }
  function toggleCheats(force) {
    const ov = ui.overlay("cheats");
    const next = typeof force === "boolean" ? force : ov.hidden;
    if (next) { ui.show("cheats"); ui.hide("help"); }
    else ui.hide("cheats");
  }

  function boardPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width * W, 0, W),
      y: clamp((e.clientY - r.top) / r.height * H, 0, H),
    };
  }

  function onBoardPointer(e) {
    if (state.phase === "over" || !ui.overlay("pause").hidden) return;
    if (state.selected == null) return;
    const { x, y } = boardPos(e);
    const cardId = state.hand[state.selected];
    if (!cardId) return;
    if (deployCard(state, "player", cardId, x, y)) {
      state.selected = null;
      renderHand(); updateHud();
    } else {
      showBanner("Invalid placement", 0.8);
    }
  }

  function onClick(e) {
    const exitBtn = e.target.closest("[data-exit],[data-ui-action='exit']");
    if (exitBtn) { context.onExit?.(); return; }
    const uiAct = e.target.closest("[data-ui-action]");
    if (uiAct) {
      const act = uiAct.dataset.uiAction;
      if (act === "help") toggleHelp();
      else if (act === "cheats") toggleCheats();
      else if (act === "pause") togglePause();
      else if (act === "restart") restart();
      else if (act === "next") nextLevel();
      else if (act === "help-close") toggleHelp(false);
      else if (act === "cheat-close") toggleCheats(false);
      else if (act === "resume") togglePause(false);
      return;
    }
    const cheatToggle = e.target.closest("[data-cheat]");
    if (cheatToggle) {
      const v = cheatToggle.dataset.cheat;
      if (v === "freeze") {
        const on = !cheatToggle.classList.contains("on");
        cheatToggle.classList.toggle("on", on);
        const em = cheatToggle.querySelector("em");
        if (em) em.textContent = on ? "ON" : "OFF";
        state.frozen = on;
        showBanner(on ? "Timer frozen" : "Timer resumed", 1);
      }
      return;
    }
    const cheatAct = e.target.closest("[data-cheatact]");
    if (cheatAct) {
      const v = cheatAct.dataset.cheatact;
      if (v === "elixir") { state.elixir = MAX_ELIXIR; showBanner("Elixir full", 1); }
      else if (v === "spawn") {
        const y = H - 260, x = W * 0.5;
        if (state.elixir < CARDS.knight.cost) state.elixir = CARDS.knight.cost;
        deployCard(state, "player", "knight", x, y);
        showBanner("Knight spawned", 1);
      } else if (v === "tower") {
        const target = state.towers.find(t => t.side === "enemy" && !t.dead && t.kind === "princess") || state.towers.find(t => t.side === "enemy" && !t.dead);
        if (target) { damageTower(state, target, 500); showBanner("Enemy tower damaged", 1); }
      } else if (v === "win") {
        const king = state.towers.find(t => t.side === "enemy" && t.kind === "king");
        if (king && !king.dead) { damageTower(state, king, 99999); showBanner("Level won (cheat)", 1); }
      }
      renderHand(); updateHud(); syncOver();
      return;
    }
    const cardBtn = e.target.closest("[data-card-idx]");
    if (cardBtn) {
      const idx = Number(cardBtn.dataset.cardIdx);
      if (state.selected === idx) state.selected = null;
      else state.selected = idx;
      renderHand();
      return;
    }
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || e.target?.isContentEditable) return;
    const k = e.key.toLower();
    if (k === "h") { e.preventDefault(); toggleHelp(); }
    else if (k === "c") { e.preventDefault(); toggleCheats(); }
    else if (k === "p" || k === "escape") {
      if (!ui.overlay("help").hidden) { toggleHelp(false); e.preventDefault(); return; }
      if (!ui.overlay("cheats").hidden) { toggleCheats(false); e.preventDefault(); return; }
      e.preventDefault(); togglePause();
    } else if (k === "r") { e.preventDefault(); restart(); }
  }

  function frame(ts) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) banner.classList.remove("on"); }
    const paused = !ui.overlay("pause").hidden || !ui.overlay("help").hidden || !ui.overlay("cheats").hidden;
    if (!paused) {
      acc += dt;
      while (acc >= TICK) { step(state, TICK); acc -= TICK; }
      finishIfOver();
    } else {
      acc = 0;
    }
    render(ctx, state);
    updateHud();
  }

  canvas.addEventListener("pointerdown", onBoardPointer);
  root.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);

  renderHand();
  updateHud();
  showBanner(`Level ${levelNum}: ${state.levelCfg.name}`, 1.8);
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onBoardPointer);
      root.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}
