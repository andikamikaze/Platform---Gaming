/* ==== GAME: lucky-wheel.js ==== */
/* Lucky Wheel — singleplayer casino spin, template META + mount().
   - Fixed 8-wedge wheel (no level generator).
   - Singleplayer: spin the wheel, manage coins, collect prizes.
   - Economy: start balance 100, each spin costs 10. Payouts add coins,
     Mystery can subtract. Collect all 6 prize types or hit Jackpot to win.
   - Controls: mouse click / tap on wheel or SPIN hub (no virtual pad),
     keyboard Space/Enter = spin, H = help, C = cheats, P/Esc = pause,
     R = restart.
   - Layout: HUD bar + fill-height board, overlays are internal modals. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- lucky-wheel (.lw-app) ---- */
.lw-app{color:var(--gui-ink)}
.lw-app.game-fill > .lw-board[data-board]{position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;padding:52px 12px 12px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.lw-app.game-fill > .lw-board[data-board] > .gui-board-top{z-index:3}
.lw-app.game-fill > .lw-board[data-board] > .gui-ov{z-index:4}
.lw-app.game-fill > .lw-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.lw-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,300px);gap:16px;align-items:center;width:100%;min-height:0}
.lw-wheel-wrap{position:relative;display:grid;place-items:center;min-width:0;width:min(100%,520px);max-width:100%;aspect-ratio:1/1;margin:0 auto}
.lw-wheel{display:block;width:100%;height:100%;max-width:100%;max-height:100%;border-radius:50%;cursor:pointer;transition:transform 3.7s cubic-bezier(.12,.8,.08,1);filter:drop-shadow(0 10px 24px rgba(0,0,0,.28))}
.lw-wheel.off{cursor:default}
.lw-pointer{position:absolute;top:-2px;left:50%;transform:translateX(-50%);z-index:3;pointer-events:none;filter:drop-shadow(0 2px 4px rgba(0,0,0,.45))}
.lw-hub{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:2}
.lw-spin{pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:84px;height:84px;padding:0;border:4px solid #e3b341;border-radius:50%;background:radial-gradient(circle at 35% 30%,#2b3650,#111827 72%);color:#f8fafc;font:inherit;cursor:pointer;box-shadow:0 0 0 4px #0b1020,0 8px 20px rgba(0,0,0,.35);transition:transform .15s,border-color .15s,opacity .15s}
.lw-spin b{font-size:15px;font-weight:800;letter-spacing:.08em;line-height:1}
.lw-spin small{font-size:10px;font-weight:700;color:#e3b341;line-height:1}
.lw-spin:hover:not(:disabled){transform:scale(1.04);border-color:#fcd34d}
.lw-spin:active:not(:disabled){transform:scale(.97)}
.lw-spin:disabled{opacity:.55;cursor:default;filter:saturate(.35)}
.lw-side{display:flex;flex-direction:column;gap:12px;min-width:0;align-self:stretch;justify-content:center}
.lw-player{padding:14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.lw-player.active{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.lw-p-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:13px;font-weight:700;color:var(--gui-ink)}
.lw-p-head .lw-dot{width:8px;height:8px;margin-left:auto;border-radius:50%;background:var(--gui-line);flex:none}
.lw-player.active .lw-p-head .lw-dot{background:var(--gui-accent);box-shadow:0 0 0 4px var(--gui-accent-soft)}
.lw-pos{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:22px;padding:0 6px;border-radius:999px;background:var(--gui-surface-soft);border:1px solid var(--gui-line);font-size:10px;font-weight:800;letter-spacing:.04em;color:var(--gui-muted)}
.lw-tag{margin-left:auto;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--gui-red) 12%,transparent);color:var(--gui-red);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
.lw-nums{display:flex;flex-wrap:wrap;gap:6px 14px;margin-bottom:12px;font-size:12px;color:var(--gui-muted)}
.lw-nums b{color:var(--gui-ink);font-size:14px;font-variant-numeric:tabular-nums}
.lw-next{padding:2px 8px;border-radius:999px;background:var(--gui-accent-soft);color:var(--gui-accent);font-size:10px;font-weight:700}
.lw-coll{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
.lw-cell{display:grid;place-items:center;aspect-ratio:1/1;min-width:0;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-muted);opacity:.45;transition:opacity .15s,border-color .15s,background .15s}
.lw-cell svg{display:block;width:22px;height:22px;max-width:100%;max-height:100%}
.lw-cell.got{opacity:1;border-color:color-mix(in srgb,var(--gui-accent) 45%,var(--gui-line));background:color-mix(in srgb,var(--gui-accent-soft) 70%,var(--gui-surface))}
.lw-banner{min-height:44px;padding:10px 14px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-muted);font-size:12px;line-height:1.5;text-align:center;display:grid;place-items:center}
.lw-banner b{color:var(--gui-ink)}
@media (max-width:900px){
  .lw-layout{grid-template-columns:1fr;gap:12px;align-items:stretch}
  .lw-wheel-wrap{width:min(100%,420px)}
  .lw-side{align-self:auto}
}
@media (max-width:640px){
  .lw-app.game-fill > .lw-board[data-board]{padding:46px 10px 10px}
  .lw-wheel-wrap{width:min(100%,340px)}
  .lw-spin{width:72px;height:72px;border-width:3px}
  .lw-spin b{font-size:13px}
  .lw-player{padding:12px}
  .lw-coll{gap:5px}
  .lw-cell{border-radius:8px}
  .lw-cell svg{width:20px;height:20px}
}
@media (prefers-reduced-motion:reduce){
  .lw-wheel{transition-duration:.01ms !important}
}
`;


const SEGMENTS = [
    { icon: "star", label: "Star", short: "Star", weight: 2, collect: "star", pay: 8 },
    { icon: "candy", label: "Candy", short: "Candy", weight: 2, collect: "candy", pay: 8 },
    { icon: "gem", label: "Gem", short: "Gem", weight: 2, collect: "gem", pay: 8 },
    { icon: "ticket", label: "Ticket", short: "Ticket", weight: 2, collect: "ticket", pay: 8 },
    { icon: "coin", label: "Coin x2", short: "x2", weight: 3, collect: "coin", pay: 20 },
    { icon: "coin", label: "Coin x5", short: "x5", weight: 1, collect: "coin", pay: 50 },
    { icon: "jackpot", label: "Jackpot", short: "JACKPOT", weight: 1, collect: null, pay: 100 },
    { icon: "mystery", label: "Mystery", short: "Mystery", weight: 3, collect: "mystery", pay: 0 },
];
const COLLECT_KEYS = ["star", "candy", "gem", "ticket", "coin", "mystery"];
const COLLECT_LABELS = { star: "Star", candy: "Candy", gem: "Gem", ticket: "Ticket", coin: "Coin", mystery: "Mystery" };
const SPIN_MS = 3700;
const CAMPAIGN_SCHEMA_VERSION = 2;
const PROGRESS_KEY = "luckyWheelCampaign_v2";
const LEGACY_KEYS = ["luckyWheelBest", "luckyWheelCampaign", "luckyWheelCampaign_v1"];
/* Mystery: [delta, weight] - can grow or shrink the balance */
const MYSTERY_OUTCOMES = [[-20, 2], [-10, 3], [5, 3], [15, 2], [30, 1]];
const SCRIPTED_MYSTERY_PAY = 15; // deterministic, fair payout used for handcrafted scripted mystery spins

function makeRng(seed) {
    let t = (seed >>> 0) || 1;
    return function rng() {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

const LEVELS = [
  {id:1,name:"First Spin",modal:120,spinCost:10,maxSpins:10,target:{type:'balance',value:140},seed:1101,script:[4,0,4,1,4,2,3,4,0,4]},
  {id:2,name:"Coin Warmup",modal:100,spinCost:10,maxSpins:10,target:{type:'balance',value:130},seed:1102,script:[4,1,4,2,0,4,3,0,4,1]},
  {id:3,name:"Lucky Start",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:140},seed:1103,script:[4,4,2,4,1,4,3,0,4,0,4,2]},
  {id:4,name:"Steady Gain",modal:110,spinCost:10,maxSpins:12,target:{type:'balance',value:150},seed:1104,script:[4,4,0,4,4,2,3,4,0,0,1,4]},
  {id:5,name:"Prize Peek",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:2},seed:1105,script:[0,4,1,3,2,3,4,0,1,2,3,4]},
  {id:6,name:"Triple Pick",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:3},seed:1106,script:[0,1,2,4,3,3,4,0,1,2,3,4]},
  {id:7,name:"Safe Balance",modal:130,spinCost:10,maxSpins:10,target:{type:'balance',value:160},seed:1107,script:[4,4,0,4,1,2,3,4,0,4]},
  {id:8,name:"Gem Hunt",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:3},seed:1108,script:[2,4,0,1,4,3,0,2,0,1,3,4]},
  {id:9,name:"Coin Boost",modal:90,spinCost:10,maxSpins:12,target:{type:'balance',value:130},seed:1109,script:[4,4,4,1,4,2,4,3,0,0,4,1]},
  {id:10,name:"Warmup Finale",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:160},seed:1110,script:[5,0,4,1,2,4,3,0,4,0,1,2]},
  {id:11,name:"Budget Spin",modal:100,spinCost:10,maxSpins:11,target:{type:'balance',value:140},seed:1201,script:[4,4,0,4,1,4,2,4,3,0,1]},
  {id:12,name:"Small Steps",modal:90,spinCost:10,maxSpins:12,target:{type:'balance',value:130},seed:1202,script:[4,4,0,4,1,4,2,4,3,0,1,2]},
  {id:13,name:"Candy Cash",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:3},seed:1203,script:[1,0,4,2,3,3,4,1,0,2,3,4]},
  {id:14,name:"Tight Purse",modal:80,spinCost:10,maxSpins:12,target:{type:'balance',value:120},seed:1204,script:[4,4,4,4,4,1,2,3,0,1,2,4]},
  {id:15,name:"Four of a Kind",modal:100,spinCost:10,maxSpins:14,target:{type:'collect',count:4},seed:1205,script:[0,1,2,3,4,0,4,0,1,2,3,4,0,0]},
  {id:16,name:"Coin Route",modal:100,spinCost:10,maxSpins:10,target:{type:'balance',value:150},seed:1206,script:[4,4,4,0,4,1,4,2,3,4]},
  {id:17,name:"Mystery Walk",modal:110,spinCost:10,maxSpins:12,target:{type:'balance',value:150},seed:1207,script:[4,4,0,4,1,2,4,3,0,4,0,1]},
  {id:18,name:"Ticket Dash",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:3},seed:1208,script:[3,4,0,1,2,0,4,3,0,1,2,4]},
  {id:19,name:"Lean Budget",modal:80,spinCost:10,maxSpins:10,target:{type:'balance',value:110},seed:1209,script:[4,0,4,1,4,2,3,0,4,0]},
  {id:20,name:"Double Five",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:170},seed:1210,script:[5,5,4,0,1,2,3,4,0,1,2,4]},
  {id:21,name:"Collector",modal:110,spinCost:10,maxSpins:14,target:{type:'collect',count:4},seed:1211,script:[0,2,4,1,3,0,4,0,2,1,3,4,0,0]},
  {id:22,name:"Narrow Margin",modal:90,spinCost:10,maxSpins:10,target:{type:'balance',value:130},seed:1212,script:[4,4,4,4,0,2,3,0,4,1]},
  {id:23,name:"Star Saver",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:3},seed:1213,script:[0,4,2,1,3,3,4,0,2,1,3,4]},
  {id:24,name:"Coin Ladder",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:160},seed:1214,script:[5,4,0,4,1,4,2,3,0,1,4,2]},
  {id:25,name:"Checkpoint",modal:120,spinCost:10,maxSpins:12,target:{type:'balance',value:180},seed:1215,script:[5,4,4,1,2,3,4,0,0,1,2,4]},
  {id:26,name:"Tighter Spins",modal:90,spinCost:10,maxSpins:9,target:{type:'balance',value:130},seed:1301,script:[4,4,4,4,1,2,3,0,4]},
  {id:27,name:"Risky Bet",modal:80,spinCost:10,maxSpins:10,target:{type:'balance',value:130},seed:1302,script:[5,0,1,4,2,3,0,4,0,1]},
  {id:28,name:"Four Corners",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:4},seed:1303,script:[0,3,4,1,2,0,4,0,3,1,2,4]},
  {id:29,name:"Mystery Budget",modal:90,spinCost:10,maxSpins:11,target:{type:'balance',value:130},seed:1304,script:[4,4,0,4,1,2,4,3,0,4,0]},
  {id:30,name:"Gem Rush",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:4},seed:1305,script:[2,0,1,3,4,0,2,0,1,3,4,0]},
  {id:31,name:"High Cost",modal:140,spinCost:15,maxSpins:10,target:{type:'balance',value:170},seed:1306,script:[4,5,0,1,2,4,3,0,4,0]},
  {id:32,name:"Slim Wallet",modal:70,spinCost:10,maxSpins:10,target:{type:'balance',value:110},seed:1307,script:[4,4,4,4,1,2,3,0,4,1]},
  {id:33,name:"Five Hunt",modal:110,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1308,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1]},
  {id:34,name:"Big Push",modal:100,spinCost:10,maxSpins:10,target:{type:'balance',value:170},seed:1309,script:[5,5,0,1,4,2,3,0,4,1]},
  {id:35,name:"Candy Storm",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:4},seed:1310,script:[1,2,0,3,4,0,1,2,0,3,4,0]},
  {id:36,name:"Nerve Test",modal:80,spinCost:10,maxSpins:9,target:{type:'balance',value:120},seed:1311,script:[4,4,4,4,1,2,3,0,4]},
  {id:37,name:"Prize Streak",modal:110,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1312,script:[3,0,1,2,4,7,3,0,1,2,4,0,3,0]},
  {id:38,name:"Costly Spins",modal:160,spinCost:20,maxSpins:10,target:{type:'balance',value:200},seed:1313,script:[5,4,5,0,1,2,3,0,4,1]},
  {id:39,name:"Balance Beam",modal:90,spinCost:10,maxSpins:10,target:{type:'balance',value:140},seed:1314,script:[5,0,4,1,2,3,0,4,0,1]},
  {id:40,name:"Midway Mark",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:170},seed:1315,script:[5,5,4,0,1,2,3,0,4,1,2,4]},
  {id:41,name:"Collector II",modal:120,spinCost:10,maxSpins:14,target:{type:'collect',count:4},seed:1401,script:[0,1,2,3,4,0,4,0,1,2,3,4,0,0]},
  {id:42,name:"Five Pieces",modal:120,spinCost:10,maxSpins:16,target:{type:'collect',count:5},seed:1402,script:[0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2]},
  {id:43,name:"Full Set Chase",modal:130,spinCost:10,maxSpins:18,target:{type:'all'},seed:1403,script:[0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2,3,4]},
  {id:44,name:"Ticket Run",modal:100,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1404,script:[3,0,2,1,4,7,3,0,2,1,4,0,3,0]},
  {id:45,name:"Mystery Set",modal:110,spinCost:10,maxSpins:16,target:{type:'collect',count:5},seed:1405,script:[7,0,1,2,3,4,0,0,1,2,3,4,0,0,1,2]},
  {id:46,name:"Coin Collector",modal:100,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1406,script:[4,0,1,2,3,7,4,0,1,2,3,0,4,0]},
  {id:47,name:"All Six",modal:140,spinCost:10,maxSpins:18,target:{type:'all'},seed:1407,script:[0,4,1,2,3,7,4,0,1,2,3,0,4,0,1,2,3,4]},
  {id:48,name:"Tight Collection",modal:90,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1408,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1]},
  {id:49,name:"Jackpot Dream",modal:120,spinCost:10,maxSpins:15,target:{type:'jackpot'},seed:1409,script:[4,0,1,2,3,0,4,0,1,2,3,4,0,0,6]},
  {id:50,name:"Halfway Jackpot",modal:150,spinCost:10,maxSpins:12,target:{type:'jackpot'},seed:1410,script:[4,0,1,2,3,0,4,0,1,2,3,6]},
  {id:51,name:"Pressure",modal:80,spinCost:10,maxSpins:10,target:{type:'balance',value:120},seed:1501,script:[4,4,4,4,1,2,3,0,4,1]},
  {id:52,name:"Expensive Wheel",modal:150,spinCost:15,maxSpins:12,target:{type:'balance',value:190},seed:1502,script:[5,4,0,1,2,4,3,0,4,0,1,2]},
  {id:53,name:"Five Under",modal:100,spinCost:10,maxSpins:13,target:{type:'collect',count:5},seed:1503,script:[0,1,2,3,7,4,0,1,2,3,4,0,0]},
  {id:54,name:"Balance Push",modal:90,spinCost:10,maxSpins:10,target:{type:'balance',value:150},seed:1504,script:[5,4,0,1,4,2,3,0,4,0]},
  {id:55,name:"All or Nothing",modal:140,spinCost:10,maxSpins:16,target:{type:'all'},seed:1505,script:[0,1,2,3,4,7,4,0,1,2,3,4,0,0,1,2]},
  {id:56,name:"Lean Collect",modal:90,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1506,script:[0,2,1,3,4,7,0,2,1,3,4,0,0,2]},
  {id:57,name:"High Stakes",modal:200,spinCost:25,maxSpins:10,target:{type:'balance',value:260},seed:1507,script:[5,5,5,0,1,2,3,0,4,1]},
  {id:58,name:"Quick Jackpot",modal:120,spinCost:10,maxSpins:10,target:{type:'jackpot'},seed:1508,script:[4,0,1,2,3,0,4,0,1,6]},
  {id:59,name:"Scrimp",modal:70,spinCost:10,maxSpins:10,target:{type:'balance',value:100},seed:1509,script:[4,4,0,1,2,4,3,0,4,0]},
  {id:60,name:"Prize Marathon",modal:130,spinCost:10,maxSpins:18,target:{type:'all'},seed:1510,script:[1,0,2,3,4,7,1,0,2,3,4,0,1,0,2,3,4,0]},
  {id:61,name:"Coin Squeeze",modal:80,spinCost:10,maxSpins:9,target:{type:'balance',value:120},seed:1511,script:[5,0,4,1,2,3,0,4,0]},
  {id:62,name:"Four Fast",modal:100,spinCost:10,maxSpins:10,target:{type:'collect',count:4},seed:1512,script:[0,1,2,3,4,0,4,0,1,2]},
  {id:63,name:"Bankroll Build",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:180},seed:1513,script:[5,5,0,4,1,2,3,0,4,1,2,3]},
  {id:64,name:"Mystery Marathon",modal:110,spinCost:10,maxSpins:16,target:{type:'collect',count:5},seed:1514,script:[7,0,1,2,3,4,0,0,1,2,3,4,0,0,1,2]},
  {id:65,name:"Edge Balance",modal:70,spinCost:10,maxSpins:9,target:{type:'balance',value:110},seed:1515,script:[5,4,0,1,2,3,0,4,0]},
  {id:66,name:"Costly Hunt",modal:140,spinCost:15,maxSpins:12,target:{type:'collect',count:5},seed:1601,script:[0,1,2,3,4,7,0,1,2,3,4,0]},
  {id:67,name:"Big Target",modal:100,spinCost:10,maxSpins:12,target:{type:'balance',value:190},seed:1602,script:[5,5,5,1,2,3,4,0,0,1,2,4]},
  {id:68,name:"All Six Tight",modal:120,spinCost:10,maxSpins:16,target:{type:'all'},seed:1603,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3]},
  {id:69,name:"Jackpot Mid",modal:130,spinCost:10,maxSpins:12,target:{type:'jackpot'},seed:1604,script:[4,0,1,2,3,0,4,0,1,2,6,4]},
  {id:70,name:"Thin Margin",modal:70,spinCost:10,maxSpins:8,target:{type:'balance',value:110},seed:1605,script:[5,4,0,1,2,3,0,4]},
  {id:71,name:"Premium Spin",modal:180,spinCost:20,maxSpins:10,target:{type:'balance',value:240},seed:1606,script:[5,5,0,1,4,2,3,0,4,1]},
  {id:72,name:"Five Sprint",modal:100,spinCost:10,maxSpins:12,target:{type:'collect',count:5},seed:1607,script:[0,1,2,3,4,7,0,1,2,3,4,0]},
  {id:73,name:"Balance Grind",modal:90,spinCost:10,maxSpins:12,target:{type:'balance',value:160},seed:1608,script:[5,5,0,1,4,2,3,0,4,0,1,2]},
  {id:74,name:"Full House",modal:140,spinCost:10,maxSpins:18,target:{type:'all'},seed:1609,script:[2,0,1,3,4,7,2,0,1,3,4,0,2,0,1,3,4,0]},
  {id:75,name:"Jackpot Pressure",modal:100,spinCost:10,maxSpins:10,target:{type:'jackpot'},seed:1610,script:[4,0,1,2,3,0,4,0,1,6]},
  {id:76,name:"No Room",modal:70,spinCost:10,maxSpins:9,target:{type:'balance',value:120},seed:1611,script:[5,4,0,4,1,2,3,0,0]},
  {id:77,name:"Collector III",modal:110,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1612,script:[3,1,0,2,4,7,3,1,0,2,4,0,3,1]},
  {id:78,name:"High Roller",modal:250,spinCost:25,maxSpins:12,target:{type:'balance',value:330},seed:1613,script:[5,5,5,5,0,1,2,3,0,4,1,2]},
  {id:79,name:"All Six Rush",modal:120,spinCost:10,maxSpins:15,target:{type:'all'},seed:1614,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2]},
  {id:80,name:"Late Jackpot",modal:140,spinCost:10,maxSpins:14,target:{type:'jackpot'},seed:1615,script:[4,0,1,2,3,0,4,0,1,2,3,4,0,6]},
  {id:81,name:"Crunch Time",modal:70,spinCost:10,maxSpins:8,target:{type:'balance',value:110},seed:1701,script:[5,4,0,4,1,2,3,0]},
  {id:82,name:"Costly Collect",modal:150,spinCost:15,maxSpins:14,target:{type:'collect',count:5},seed:1702,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1]},
  {id:83,name:"Banker",modal:100,spinCost:10,maxSpins:10,target:{type:'balance',value:180},seed:1703,script:[5,5,4,0,1,2,3,0,4,0]},
  {id:84,name:"Full Set Pro",modal:130,spinCost:10,maxSpins:16,target:{type:'all'},seed:1704,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3]},
  {id:85,name:"Jackpot Hunt",modal:110,spinCost:10,maxSpins:11,target:{type:'jackpot'},seed:1705,script:[4,0,1,2,3,0,4,0,1,2,6]},
  {id:86,name:"Tight Bankroll",modal:80,spinCost:10,maxSpins:9,target:{type:'balance',value:130},seed:1706,script:[5,4,0,4,1,2,3,0,4]},
  {id:87,name:"Expensive All",modal:180,spinCost:15,maxSpins:18,target:{type:'all'},seed:1707,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3,4,0]},
  {id:88,name:"Big Balance",modal:120,spinCost:10,maxSpins:12,target:{type:'balance',value:210},seed:1708,script:[5,5,4,0,1,2,3,0,4,0,1,2]},
  {id:89,name:"Mystery Master",modal:100,spinCost:10,maxSpins:14,target:{type:'collect',count:5},seed:1709,script:[7,0,1,2,3,4,0,0,1,2,3,4,0,0]},
  {id:90,name:"Final Sprint",modal:90,spinCost:10,maxSpins:10,target:{type:'balance',value:160},seed:1710,script:[5,5,0,1,4,2,3,0,4,0]},
  {id:91,name:"Master Budget",modal:70,spinCost:10,maxSpins:8,target:{type:'balance',value:120},seed:1801,script:[5,5,0,1,2,3,0,4]},
  {id:92,name:"Master Collect",modal:110,spinCost:10,maxSpins:14,target:{type:'all'},seed:1802,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1]},
  {id:93,name:"Master Jackpot",modal:120,spinCost:10,maxSpins:12,target:{type:'jackpot'},seed:1803,script:[4,0,1,2,3,0,4,0,1,2,3,6]},
  {id:94,name:"High Fee",modal:200,spinCost:25,maxSpins:10,target:{type:'balance',value:280},seed:1804,script:[5,5,5,5,0,1,2,3,4,0]},
  {id:95,name:"Lean All",modal:100,spinCost:10,maxSpins:15,target:{type:'all'},seed:1805,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2]},
  {id:96,name:"Grand Balance",modal:100,spinCost:10,maxSpins:11,target:{type:'balance',value:190},seed:1806,script:[5,5,4,0,1,2,3,0,4,0,1]},
  {id:97,name:"Grand Collect",modal:120,spinCost:10,maxSpins:16,target:{type:'all'},seed:1807,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3]},
  {id:98,name:"Grand Jackpot",modal:150,spinCost:15,maxSpins:12,target:{type:'jackpot'},seed:1808,script:[4,0,1,2,3,0,4,0,1,2,3,6]},
  {id:99,name:"Penalty Wheel",modal:90,spinCost:10,maxSpins:10,target:{type:'balance',value:150},seed:1809,script:[5,4,4,0,1,2,3,0,4,0]},
  {id:100,name:"Grand Finale",modal:130,spinCost:10,maxSpins:18,target:{type:'all'},seed:1810,script:[0,1,2,3,4,7,0,1,2,3,4,0,0,1,2,3,4,7]}
];

function targetText(target) {
    if (!target) return "Reach the goal";
    if (target.type === "balance") return "Reach balance >= " + target.value + " coins";
    if (target.type === "collect") return "Collect " + target.count + " prize types";
    if (target.type === "all") return "Collect all 6 prize types";
    if (target.type === "jackpot") return "Hit the Jackpot";
    return "Reach the goal";
}

function isTargetMet(target, p) {
    if (!target) return false;
    if (target.type === "balance") return p.coins >= target.value;
    if (target.type === "collect") return p.collected.length >= target.count;
    if (target.type === "all") return collectionComplete(p.collected);
    if (target.type === "jackpot") return !!p.hitJackpot;
    return false;
}

function generateLevel(levelNum) {
    // 101+ endless generator: deterministic seeded scenario/target.
    // Keeps casino mechanic: initial bankroll, target, round limit, seed/script event.
    const n = levelNum - 100; // 1-based endless index
    const seed = 900000 + levelNum * 1013;
    const rng = makeRng(seed);
    const tier = Math.floor(n / 10);
    const spinCost = [10, 10, 10, 15, 15, 20, 20, 25][Math.min(7, Math.floor(tier / 2))] || 10;
    const modalBase = 90 + Math.min(120, tier * 6) + Math.floor(rng() * 30);
    const modal = Math.round(modalBase / 5) * 5;
    const roll = rng();
    let target;
    let maxSpins;
    if (roll < 0.45) {
        const gain = 40 + Math.min(140, tier * 6) + Math.floor(rng() * 30);
        target = { type: "balance", value: modal + gain };
        maxSpins = 10 + Math.min(8, Math.floor(tier / 3)) + Math.floor(rng() * 3);
    } else if (roll < 0.75) {
        const count = Math.min(6, 4 + Math.floor(rng() * 2) + (tier > 8 ? 1 : 0));
        if (count >= 6) {
            target = { type: "all" };
            maxSpins = 16 + Math.min(4, Math.floor(tier / 4));
        } else {
            target = { type: "collect", count: Math.max(4, count) };
            maxSpins = 12 + Math.min(5, Math.floor(tier / 3)) + Math.floor(rng() * 2);
        }
    } else {
        target = { type: "jackpot" };
        maxSpins = 10 + Math.min(6, Math.floor(tier / 4)) + Math.floor(rng() * 3);
    }
    // Build a fair scripted sequence so generated scenario is solvable.
    const script = buildFairScript({ modal, spinCost, maxSpins, target, seed });
    return {
        id: levelNum,
        name: "Endless " + n,
        modal,
        spinCost,
        maxSpins,
        target,
        seed,
        script,
        endless: true,
    };
}

function buildFairScript(cfg) {
    const { modal, spinCost, maxSpins, target, seed } = cfg;
    const rng = makeRng(seed ^ 0xA5A5A5A5);
    const script = [];
    let coins = modal;
    const collected = [];
    const pickCollectIdx = () => {
        const order = [0,1,2,3,4,7]; // star,candy,gem,ticket,coin,mystery
        for (const i of order) { const k = SEGMENTS[i].collect; if (k && !collected.includes(k)) return i; }
        return 4;
    };
    for (let i = 0; i < maxSpins; i++) {
        if (coins < spinCost) { script.push(4); coins = Math.max(0, coins - spinCost + 20); continue; }
        let idx;
        const remaining = maxSpins - i;
        const met = isTargetMet(target, { coins, collected, hitJackpot: false });
        if (met) {
            idx = [0,1,2,3,4,7,4,0,1,2,3,4][Math.floor(rng() * 12)];
        } else if (target.type === "jackpot") {
            if (remaining <= 2 || (coins >= spinCost + 10 && rng() < 0.25)) idx = 6;
            else idx = (coins < spinCost + 20) ? 4 : [4,0,1,2,3,7,4][Math.floor(rng()*7)];
        } else if (target.type === "all" || target.type === "collect") {
            const need = target.type === "all" ? 6 : target.count;
            const missing = need - collected.length;
            if (missing >= remaining) idx = pickCollectIdx();
            else if (missing === remaining - 1 && rng() < 0.7) idx = pickCollectIdx();
            else if (coins < spinCost + 15 && !collected.includes("coin")) idx = 4;
            else if (rng() < 0.55) idx = pickCollectIdx();
            else idx = [4,4,5,0,1,2,3,7][Math.floor(rng()*8)];
        } else { // balance
            const deficit = target.value - coins;
            if (deficit <= 40 && coins - spinCost + 50 >= target.value) idx = 5;
            else if (deficit <= 10 && coins - spinCost + 20 >= target.value) idx = 4;
            else if (coins < spinCost + 20) idx = 4;
            else idx = [4,4,5,4,0,1,2,3,4,7][Math.floor(rng()*10)];
        }
        coins -= spinCost;
        const seg = SEGMENTS[idx];
        const pay = (idx === 7) ? SCRIPTED_MYSTERY_PAY : seg.pay;
        coins = Math.max(0, coins + pay);
        if (seg.collect && !collected.includes(seg.collect)) collected.push(seg.collect);
        script.push(idx);
        if (isTargetMet(target, { coins, collected, hitJackpot: idx === 6 })) {
            while (script.length < maxSpins) {
                const fill = (coins < spinCost + 10) ? 4 : [0,1,2,3,4,7,4,0,1,2,3,4][Math.floor(rng()*12)];
                coins -= spinCost;
                const p2 = (fill === 7) ? SCRIPTED_MYSTERY_PAY : SEGMENTS[fill].pay;
                coins = Math.max(0, coins + p2);
                if (SEGMENTS[fill].collect && !collected.includes(SEGMENTS[fill].collect)) collected.push(SEGMENTS[fill].collect);
                script.push(fill);
            }
            break;
        }
    }
    // Ensure solvability; if not, patch.
    let c = modal; const col = [];
    let met = false;
    for (let i=0;i<script.length;i++){ c-=spinCost; const idx=script[i]; c=Math.max(0,c+(idx===7?SCRIPTED_MYSTERY_PAY:SEGMENTS[idx].pay)); if(SEGMENTS[idx].collect && !col.includes(SEGMENTS[idx].collect)) col.push(SEGMENTS[idx].collect); if(isTargetMet(target,{coins:c,collected:col,hitJackpot:idx===6})){ met=true; break; } }
    if (!met) {
        if (target.type === 'jackpot') { script[script.length-1] = 6; }
        else if (target.type === 'balance') {
            for (let i=script.length-1;i>=0;i--) { script[i]=5; c = simCoins(modal,spinCost,script); if(c>=target.value) break; }
        } else {
            const seen = new Set();
            for (const idx of script){ const k=SEGMENTS[idx].collect; if(k) seen.add(k); }
            const missing = [];
            for (const i of [0,1,2,3,4,7]){ const k=SEGMENTS[i].collect; if(k && !seen.has(k)) missing.push(i); }
            for (let i=0;i<script.length && missing.length;i++){ const idx=script[i]; const k=SEGMENTS[idx].collect; if(!k || seen.has(k)) { script[i]=missing.shift(); } }
        }
    }
    return script;
}
function simCoins(modal, spinCost, script){
    let c=modal; for(const idx of script){ c-=spinCost; c=Math.max(0,c+(idx===7?SCRIPTED_MYSTERY_PAY:SEGMENTS[idx].pay)); } return c;
}

function getLevel(levelNum) {
    if (levelNum <= LEVELS.length) return LEVELS[levelNum - 1];
    return generateLevel(levelNum);
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { version: CAMPAIGN_SCHEMA_VERSION, maxUnlocked: 1, bestLevel: 0, bestCoins: 0 };
        const data = JSON.parse(raw);
        if (!data || data.version !== CAMPAIGN_SCHEMA_VERSION) return { version: CAMPAIGN_SCHEMA_VERSION, maxUnlocked: 1, bestLevel: 0, bestCoins: 0 };
        return {
            version: CAMPAIGN_SCHEMA_VERSION,
            maxUnlocked: Math.max(1, Math.min(9999, Number(data.maxUnlocked) || 1)),
            bestLevel: Math.max(0, Number(data.bestLevel) || 0),
            bestCoins: Math.max(0, Number(data.bestCoins) || 0),
        };
    } catch (_) {
        return { version: CAMPAIGN_SCHEMA_VERSION, maxUnlocked: 1, bestLevel: 0, bestCoins: 0 };
    }
}

function saveProgress(progress) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (_) { /* ignore */ }
}

function clearLegacyProgress() {
    for (const k of LEGACY_KEYS) {
        try { localStorage.removeItem(k); } catch (_) { /* ignore */ }
    }
}

function spinIndex(rng = Math.random) {
    let total = 0;
    for (const s of SEGMENTS) total += s.weight;
    let r = rng() * total;
    for (let i = 0; i < SEGMENTS.length; i++) {
        r -= SEGMENTS[i].weight;
        if (r < 0) return i;
    }
    return SEGMENTS.length - 1;
}

function mysteryDelta(rng = Math.random) {
    let total = 0;
    for (const [, w] of MYSTERY_OUTCOMES) total += w;
    let r = rng() * total;
    for (const [d, w] of MYSTERY_OUTCOMES) {
        r -= w;
        if (r < 0) return d;
    }
    return MYSTERY_OUTCOMES[MYSTERY_OUTCOMES.length - 1][0];
}

function collectionComplete(list) {
    const set = new Set(list);
    return COLLECT_KEYS.every((k) => set.has(k));
}

export const META = {
    id: "lucky-wheel", // harus sama dengan nama file (tanpa .js)
    name: "Lucky Wheel",
    category: "casino",
    catLabel: "Casino",
    desc: "Spin the prize wheel, collect all 6 prizes or hit the Jackpot. Every spin costs coins.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="27" r="15"/><path d="M24 12v30"/><path d="M9 27h30"/><path d="M13.4 16.4l21.2 21.2"/><path d="M34.6 16.4L13.4 37.6"/><circle cx="24" cy="27" r="3" fill="currentColor" stroke="none"/><path d="M18.5 2h11L24 9.5z" fill="currentColor" stroke="none"/></svg>',
    bg: ["#fde68a", "#fbbf24"],
    bestKey: "luckyWheelBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"lucky-wheel"), GAME_CSS);
    const { onExit = () => {} } = context;
    let state = null;

    /* ---------------- local UI state ---------------- */
    let cheatOpen = false;
    let helpOpen = true; // show How to play on game entry
    let paused = false;
    let destroyed = false;
    let spinTimer = null;
    let shownRot = 0;
    let frozenTransform = null;
    const timers = new Set();

    /* timer sadar-pause: semua deadline memakai anchor Date.now() yang
       digeser saat resume sehingga spin tidak loncat setelah freeze. */
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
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
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id) clearTimeout(rec.id);
        rec.id = 0;
        timers.delete(rec);
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        for (const rec of timers) { if (rec.id) clearTimeout(rec.id); rec.id = 0; }
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        for (const rec of timers) { rec.due += shift; rec.arm(); }
    }
    function freezeWheel() {
        if (frozenTransform != null) return;
        const m = getComputedStyle(wheelSvg).transform;
        frozenTransform = m && m !== "none" ? m : "rotate(" + shownRot + "deg)";
        wheelSvg.style.transition = "none";
        wheelSvg.style.transform = frozenTransform;
        void wheelSvg.getBoundingClientRect();
    }
    function thawWheel() {
        if (frozenTransform == null) return;
        frozenTransform = null;
        wheelSvg.style.transition = "";
        wheelSvg.style.transform = "rotate(" + shownRot + "deg)";
    }
    function syncFreeze() {
        const frozen = paused || helpOpen || cheatOpen;
        if (frozen) { freezeTimers(); freezeWheel(); }
        else { thawTimers(); thawWheel(); }
    }

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    createGameShell(root, {
        prefix: "lw-app",
        dataKey: "lw",
        category: context.category || META.category,
        boardClass: "lw-board",
        hud: {
            keys: { score: "coins", best: "best" },
            hiddenChips: ["bet", "turn"],
            values: { coins: "100", best: "0" },
        },
        info: [
            { raw: '<span class="gui-chip" data-status>Ready</span>' },
            { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1</b></span>' },
            { raw: '<span class="gui-chip">SPINS <b data-hud="spins">12</b></span>' },
            { raw: '<span class="gui-chip">TARGET <b data-hud="target">?</b></span>' },
        ],
        controls: [
            { label: "Spin", attrs: ' data-act="spin" data-spin-btn title="Space / Enter"' },
            { label: "Prev", attrs: ' data-act="prev" title="Previous level"' },
            { label: "Next", attrs: ' data-act="next" title="Next level"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const layout = mk("div", { class: "lw-layout" }, board);
                const wrap = mk("div", { class: "lw-wheel-wrap" }, layout);
                mk("svg", { class: "lw-wheel off", "data-el": "wheel", "data-act": "spin", viewBox: "-200 -200 400 400", role: "button", "aria-label": "Spin the wheel" }, wrap);
                const pointer = mk("div", { class: "lw-pointer" }, wrap);
                pointer.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 30 34" width="24" height="28" aria-hidden="true"><path d="M3 3h24L15 31z" fill="#e3b341" stroke="#0b1020" stroke-width="2.5" stroke-linejoin="round"/></svg>');
                const hub = mk("div", { class: "lw-hub" }, wrap);
                const spin = mk("button", { class: "lw-spin", type: "button", "data-act": "spin", disabled: "" }, hub);
                mk("b", { text: "SPIN" }, spin);
                mk("small", { text: "-10", "data-el": "spinCost" }, spin);
                const side = mk("div", { class: "lw-side" }, layout);
                mk("div", { "data-el": "player" }, side);
                mk("div", { class: "lw-banner", "data-el": "banner", "aria-live": "polite" }, side);
            },
        },
        overlays: {
            over: {
                title: '<span data-el="overTitle"></span>',
                body: '<p><span data-el="overSub"></span></p><p class="gui-note"><span data-el="overStats"></span></p>',
                note: "R to restart",
                primary: "Next level", primaryAction: "next",
                actions: [
                    { label: "Retry level", attrs: " data-act=\"restart\"" },
                    { label: "Exit game", attrs: " data-exit" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                note: "C to close",
                cardActions: [
                    { key: "cheat", value: "coins", label: "+100 coins" },
                    { key: "cheat", value: "spins", label: "+5 spins" },
                    { key: "cheat", value: "grant", label: "Grant missing prize" },
                    { key: "cheat", value: "jackpot", label: "Next spin: Jackpot" },
                    { key: "cheat", value: "coin5", label: "Next spin: Coin x5" },
                ],
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        "Click the wheel or the SPIN hub to spin.",
                        '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> spin · <span class="gui-kbd">R</span> restart.',
                        '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> / <span class="gui-kbd">Esc</span> pause.',
                    ] },
                    { title: "Mobile", items: [
                        "Tap SPIN in the controls or the wheel hub to spin.",
                    ] },
                                        { title: "Rules", items: [
                        "Each level gives a scenario: starting coins (modal), spin cost, spin limit, and a target.",
                        "Reach the level target to clear it. Targets can be balance, collecting prize types, collecting all 6, or hitting Jackpot.",
                        "Every spin costs coins shown on the wheel hub. Prizes pay coins; Mystery gives a fixed bonus in campaign scenarios.",
                        "Levels 1-100 are handcrafted predefined scenarios. Level 101+ uses an endless generated scenario/seed.",
                        "Progress is saved per campaign version on this device.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
    });

    /* alias legacy selectors onto kit-generated nodes */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-ov]").forEach((el) => { el.dataset.el = el.dataset.ov; });
    const bestChipEl = root.querySelector('[data-gui-hud] [data-hud="best"]');
    if (bestChipEl && bestChipEl.parentElement) bestChipEl.parentElement.dataset.bestChip = "";
    root.querySelectorAll('[data-ov="cheats"] .gui-toggle').forEach((b) => {
        if (b.firstChild && b.firstChild.nodeType === 3) {
            const label = document.createElement("span");
            label.className = "gui-btn-label";
            label.textContent = b.firstChild.textContent;
            b.firstChild.replaceWith(label);
        }
    });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const setHudButton = (action, { label, icon, active, disabled } = {}) => {
        const b = root.querySelector('[data-ui-action="' + action + '"]');
        if (!b) return;
        if (label !== undefined) {
            const span = b.querySelector(".gui-btn-label");
            if (span) span.textContent = label;
            b.setAttribute("aria-label", label);
        }
        if (icon) {
            const svg = b.querySelector("svg");
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) b.classList.toggle("on", active);
        if (disabled !== undefined) b.disabled = disabled;
    };

    const wheelSvg = $('[data-el="wheel"]');
    const playerEl = $('[data-el="player"]');
    const bannerEl = $('[data-el="banner"]');
    const statusEl = $("[data-status]");
    const spinBtn = $(".lw-spin");
    const hudSpinBtn = $("[data-spin-btn]");
    const pauseBtn = $("[data-pause]");
    const overEl = $('[data-el="over"]');
    const overTitle = $('[data-el="overTitle"]');
    const overSub = $('[data-el="overSub"]');
    const overStats = $('[data-el="overStats"]');
    const pauseEl = $('[data-el="pause"]');
    const cheatsEl = $('[data-el="cheats"]');
    const helpEl = $('[data-el="help"]');
    const bestChip = $("[data-best-chip]");
    const cheatBtns = Array.prototype.slice.call(root.querySelectorAll("[data-cheat]"));
    const hud = {
        coins: $('[data-hud="coins"]'),
        spins: $('[data-hud="spins"]'),
        prizes: $('[data-hud="prizes"]'),
        best: $('[data-hud="best"]'),
        level: $('[data-hud="level"]'),
        target: $('[data-hud="target"]'),
    };
    const spinCostEl = $('[data-el="spinCost"]');

    /* ---------------- icons ---------------- */
    const ICONS = {
        star: '<polygon points="0,-12 2.8,-3.9 11.4,-3.7 4.6,1.5 7.1,9.7 0,4.8 -7.1,9.7 -4.6,1.5 -11.4,-3.7 -2.8,-3.9" fill="#fffbeb" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/>',
        candy: '<path d="M-4 0l-9-5.5v11z" fill="#fff1f2" stroke="#be123c" stroke-width="1.4" stroke-linejoin="round"/><path d="M4 0l9-5.5v11z" fill="#fff1f2" stroke="#be123c" stroke-width="1.4" stroke-linejoin="round"/><circle r="7.5" fill="#fff1f2" stroke="#be123c" stroke-width="1.4"/><path d="M-4.5-2.6q4.5 5.2 9 0" fill="none" stroke="#be123c" stroke-width="1.4" stroke-linecap="round"/><path d="M-4.5 2q4.5-5.2 9 0" fill="none" stroke="#be123c" stroke-width="1.2" stroke-linecap="round"/>',
        gem: '<polygon points="0,-11 9,-4 5.5,10 -5.5,10 -9,-4" fill="#cffafe" stroke="#0e7490" stroke-width="1.4" stroke-linejoin="round"/><path d="M-9-4h18M0-11l-5.5 21M0-11l5.5 21" fill="none" stroke="#0e7490" stroke-width="1" opacity=".7"/>',
        ticket: '<rect x="-12" y="-7" width="24" height="14" rx="2.5" fill="#eef2ff" stroke="#4338ca" stroke-width="1.4"/><line x1="-4" y1="-7" x2="-4" y2="7" stroke="#4338ca" stroke-width="1.4" stroke-dasharray="2.4 2.2"/>',
        coin: '<circle r="11" fill="#fcd34d" stroke="#92400e" stroke-width="1.6"/><circle r="7.6" fill="none" stroke="#92400e" stroke-width="1.2" opacity=".8"/><text y="4" font-size="11" font-weight="800" text-anchor="middle" font-family="inherit" fill="#92400e">$</text>',
        jackpot: '<path d="M-11 7L-12.5-5-6-1 0-9 6-1 12.5-5 11 7z" fill="#fffbeb" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/><circle cx="-12.5" cy="-6.5" r="1.6" fill="#fbbf24"/><circle cx="0" cy="-10.5" r="1.6" fill="#fbbf24"/><circle cx="12.5" cy="-6.5" r="1.6" fill="#fbbf24"/>',
        mystery: '<circle r="11" fill="#312e81" stroke="#a5b4fc" stroke-width="1.5"/><text y="4.5" font-size="14" font-weight="800" text-anchor="middle" font-family="inherit" fill="#e0e7ff">?</text>',
    };
    const icon = (key, size) =>
        '<svg viewBox="-14 -14 28 28" width="' + size + '" height="' + size + '" aria-hidden="true">' + ICONS[key] + "</svg>";
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

    /* ---------------- static wheel art (fixed layout, muted flat wedges) ---------------- */
    {
        const P = (r, deg) => {
            const a = (deg * Math.PI) / 180;
            return (r * Math.sin(a)).toFixed(2) + " " + (-r * Math.cos(a)).toFixed(2);
        };
        const R = 185;
        let s = '<circle r="193" fill="#0e1420"/>';
        for (let i = 0; i < 8; i++) {
            const fill = SEGMENTS[i].icon === "jackpot" ? "#3d2f12" : i % 2 ? "#1c2434" : "#242e42";
            s += '<path d="M0 0 L' + P(R, i * 45 - 22.5) + " A" + R + " " + R + " 0 0 1 " + P(R, i * 45 + 22.5) +
                ' Z" fill="' + fill + '" stroke="#0e1420" stroke-width="2"/>';
        }
        s += '<circle r="' + R + '" fill="none" stroke="#e3b341" stroke-width="3" opacity=".9"/>';
        for (let i = 0; i < 8; i++) {
            const seg = SEGMENTS[i];
            s += '<g transform="rotate(' + i * 45 + ')">' +
                '<g transform="translate(0,-141) scale(1.55)">' + ICONS[seg.icon] + "</g>" +
                '<text x="0" y="-100" font-size="13" font-weight="800" text-anchor="middle" font-family="inherit" fill="#dfe5f1" stroke="#0e1420" stroke-width="2.5" paint-order="stroke">' + seg.short + "</text></g>";
        }
        s += '<circle r="86" fill="#0e1420" stroke="#2a3550" stroke-width="2"/>';
        wheelSvg.innerHTML = s;
    }

    clearLegacyProgress();
    let progress = loadProgress();
    saveProgress(progress);
    let best = progress.bestCoins || 0;
    let savedGame = null;

    /* ---------------- state ---------------- */
    function newPlayer(level) {
        return { coins: level.modal, spins: level.maxSpins, collected: [], forced: null, hitJackpot: false };
    }
    function freshState(levelNum) {
        const n = Math.max(1, Number(levelNum) || 1);
        const level = getLevel(n);
        const rng = makeRng((level.seed || n) ^ 0xC0FFEE);
        return {
            gameId: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            levelNum: n,
            level,
            phase: "idle",            // idle | spinning | over
            wheelRot: 0,
            spinId: 0,
            pendingIdx: null,         // segment index while the wheel turns
            last: null,               // { idx, pay, isNew, label }
            won: false,
            reason: "",
            rng,
            spinCount: 0,
            player: newPlayer(level),
        };
    }
    function canSpin(s, p) { return p.spins > 0 && p.coins >= s.level.spinCost; }

    /* ---------------- rules engine ---------------- */
    function startSpin() {
        const p = state.player;
        const level = state.level;
        p.coins -= level.spinCost;
        p.spins -= 1;
        let idx;
        if (p.forced != null) {
            idx = p.forced;
            p.forced = null;
        } else if (Array.isArray(level.script) && state.spinCount < level.script.length) {
            idx = level.script[state.spinCount];
        } else {
            idx = spinIndex(state.rng);
        }
        state.spinCount += 1;
        const target = (360 - idx * 45) % 360;
        const cur = ((state.wheelRot % 360) + 360) % 360;
        let delta = target - cur;
        if (delta <= 0) delta += 360;
        state.wheelRot += delta + 360 * 3;
        state.spinId += 1;
        state.pendingIdx = idx;
        state.phase = "spinning";
        state.last = null;
        publish();
        cancelTimer(spinTimer);
        spinTimer = schedule(SPIN_MS, finalizeSpin);
    }

    function finalizeSpin() {
        if (!state || state.phase !== "spinning" || state.pendingIdx == null) return;
        const idx = state.pendingIdx;
        state.pendingIdx = null;
        const p = state.player;
        const level = state.level;
        const seg = SEGMENTS[idx];
        let pay;
        if (seg.icon === "mystery") {
            // Scripted/predefined levels use deterministic fair mystery payout.
            pay = (Array.isArray(level.script)) ? SCRIPTED_MYSTERY_PAY : mysteryDelta(state.rng);
        } else {
            pay = seg.pay;
        }
        const before = p.coins;
        p.coins = Math.max(0, p.coins + pay); // balance can shrink but never below 0
        pay = p.coins - before;
        let isNew = false;
        if (seg.collect && !p.collected.includes(seg.collect)) {
            p.collected.push(seg.collect);
            isNew = true;
        }
        if (seg.icon === "jackpot") p.hitJackpot = true;
        state.last = { idx, pay, isNew, label: seg.label };
        state.phase = "idle";

        if (isTargetMet(level.target, p)) {
            return endGame(true, "Level " + state.levelNum + " clear! " + targetText(level.target) + ".");
        }
        if (!canSpin(state, p)) {
            return endGame(false, "Out of spins or coins. " + targetText(level.target) + ".");
        }
        publish();
    }

    function endGame(won, reason) {
        state.phase = "over";
        state.won = won;
        state.reason = reason;
        if (won) {
            const next = state.levelNum + 1;
            if (next > progress.maxUnlocked) progress.maxUnlocked = next;
            if (state.levelNum > progress.bestLevel) progress.bestLevel = state.levelNum;
        }
        if (state.player.coins > progress.bestCoins) progress.bestCoins = state.player.coins;
        best = progress.bestCoins;
        saveProgress(progress);
        publish();
    }

    function applyCheat(id) {
        const p = state.player;
        if (id === "coins") p.coins += 100;
        else if (id === "spins") p.spins += 5;
        else if (id === "grant") {
            const miss = COLLECT_KEYS.find((k) => !p.collected.includes(k));
            if (miss) {
                p.collected.push(miss);
                state.last = { idx: -1, pay: 0, isNew: true, label: COLLECT_LABELS[miss] + " (cheat)" };
            }
        } else if (id === "jackpot") p.forced = 6;
        else if (id === "coin5") p.forced = 5;
    }

    function applyAction(action) {
        if (!state || !action || typeof action !== "object") return;
        if (action.type === "spin") {
            if (state.phase !== "idle" || !canSpin(state, state.player)) return;
            startSpin();
        } else if (action.type === "restart") {
            cancelTimer(spinTimer);
            state = freshState(state ? state.levelNum : 1);
            publish();
        } else if (action.type === "next") {
            cancelTimer(spinTimer);
            const next = (state ? state.levelNum : 1) + 1;
            state = freshState(next);
            publish();
        } else if (action.type === "prev") {
            cancelTimer(spinTimer);
            const prev = Math.max(1, (state ? state.levelNum : 1) - 1);
            state = freshState(prev);
            publish();
        } else if (action.type === "cheat") {
            if (state.phase !== "idle") return; // no cheats mid-spin / after game over
            applyCheat(action.cheat);
            if (isTargetMet(state.level.target, state.player)) {
                endGame(true, "Level " + state.levelNum + " clear! " + targetText(state.level.target) + ".");
            } else {
                publish();
            }
        }
    }

    function publish() { render(); }

    /* ---------------- render ---------------- */
    function snapWheel(rot) {
        wheelSvg.style.transition = "none";
        wheelSvg.style.transform = "rotate(" + rot + "deg)";
        void wheelSvg.getBoundingClientRect();
        wheelSvg.style.transition = "";
    }

    function syncPauseButton() {
        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    function playerPanelHTML(p) {
        const stuck = state.phase !== "over" && !canSpin(state, p);
        const cells = COLLECT_KEYS.map((k) =>
            '<span class="lw-cell' + (p.collected.includes(k) ? " got" : "") + '">' + icon(k, 18) + "</span>"
        ).join("");
        const next = p.forced != null ? '<span class="lw-next">next: ' + SEGMENTS[p.forced].short + "</span>" : "";
        return '<div class="lw-player active">' +
            '<div class="lw-p-head"><span class="lw-pos">LV ' + state.levelNum + '</span><span>' + esc(state.level.name) + '</span>' +
            (stuck ? '<span class="lw-tag">stuck</span>' : "") + '<span class="lw-dot"></span></div>' +
            '<div class="lw-nums"><span>Coins <b>' + p.coins + "</b></span><span>Spins <b>" + p.spins + "</b></span><span>Cost <b>-" + state.level.spinCost + "</b></span>" + next + "</div>" +
            '<div class="lw-nums"><span>Goal <b>' + esc(targetText(state.level.target)) + '</b></span></div>' +
            '<div class="lw-coll">' + cells + "</div></div>";
    }

    function render() {
        if (destroyed) return;
        const frozen = paused || helpOpen || cheatOpen;
        if (!state) {
            statusEl.textContent = "Ready";
            hud.coins.textContent = "100";
            hud.spins.textContent = "12";
            hud.prizes.textContent = "0/6";
            if (hud.level) hud.level.textContent = "1";
            if (hud.target) hud.target.textContent = "?";
            bestChip.hidden = best <= 0;
            hud.best.textContent = String(best);
            spinBtn.disabled = true;
            hudSpinBtn.disabled = true;
            wheelSvg.classList.add("off");
            overEl.hidden = true;
            pauseEl.hidden = !paused || helpOpen || cheatOpen;
            cheatsEl.hidden = !cheatOpen || helpOpen;
            helpEl.hidden = !helpOpen;
            syncPauseButton();
            return;
        }
        const p = state.player;

        hud.coins.textContent = String(p.coins);
        hud.spins.textContent = String(p.spins);
        hud.prizes.textContent = p.collected.length + "/6";
        if (hud.level) hud.level.textContent = String(state.levelNum);
        if (hud.target) hud.target.textContent = targetText(state.level.target);
        if (spinCostEl) spinCostEl.textContent = "-" + state.level.spinCost;
        bestChip.hidden = best <= 0;
        hud.best.textContent = String(best);

        if (state.phase === "over") {
            statusEl.textContent = state.won ? "You win" : "Game over";
        } else if (state.phase === "spinning") {
            statusEl.textContent = "Spinning…";
        } else {
            statusEl.textContent = canSpin(state, p) ? "Ready to spin" : "No spins left";
        }

        playerEl.innerHTML = playerPanelHTML(p);

        if (state.phase === "spinning") {
            bannerEl.textContent = "Spinning…";
        } else if (state.last) {
            const L = state.last;
            const sign = L.pay > 0 ? "+" + L.pay : L.pay < 0 ? "−" + -L.pay : "±0";
            bannerEl.textContent = L.label + " " + sign + (L.isNew ? " · NEW prize!" : "");
        } else {
            bannerEl.textContent = "Level " + state.levelNum + ": " + targetText(state.level.target) + ". Each spin costs " + state.level.spinCost + " coins.";
        }

        if (state.wheelRot !== shownRot) {
            if (!frozen) {
                if (state.wheelRot < shownRot) snapWheel(state.wheelRot);
                else wheelSvg.style.transform = "rotate(" + state.wheelRot + "deg)";
            }
            shownRot = state.wheelRot;
        }

        const canSpinNow = state.phase === "idle" && canSpin(state, p) && !frozen;
        spinBtn.disabled = !canSpinNow;
        hudSpinBtn.disabled = !canSpinNow;
        wheelSvg.classList.toggle("off", !canSpinNow);
        cheatBtns.forEach((b) => {
            const k = b.dataset.cheat;
            b.disabled = state.phase !== "idle";
            if (k === "jackpot" || k === "coin5") {
                const on = p.forced === (k === "jackpot" ? 6 : 5);
                b.classList.toggle("on", on);
                const em = b.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
                const label = b.querySelector(".gui-btn-label");
                if (label) label.textContent = on ? "Armed" : (k === "jackpot" ? "Next spin: Jackpot" : "Next spin: Coin x5");
            }
        });
        syncPauseButton();

        if (state.phase === "over") {
            overTitle.textContent = state.won ? "Level " + state.levelNum + " Clear!" : "Level " + state.levelNum + " Failed";
            overSub.textContent = state.reason;
            overStats.textContent = "Balance " + p.coins + " | " + targetText(state.level.target) + " | Prizes " + p.collected.length + "/6 | Spins used " + Math.max(0, state.level.maxSpins - p.spins);
            const primary = overEl.querySelector('.gui-btn-primary');
            if (primary) {
                primary.textContent = state.won ? "Next level" : "Retry level";
                primary.setAttribute('data-ui-action', state.won ? 'next' : 'restart');
                primary.dataset.act = state.won ? 'next' : 'restart';
            }
            if (savedGame !== state.gameId) {
                savedGame = state.gameId;
            }
        }

        overEl.hidden = state.phase !== "over" || helpOpen || cheatOpen || paused;
        pauseEl.hidden = !paused || helpOpen || cheatOpen;
        cheatsEl.hidden = !cheatOpen || helpOpen;
        helpEl.hidden = !helpOpen;
    }

    /* ---------------- input ---------------- */
    function trySpin() {
        if (!state || paused || helpOpen || cheatOpen || state.phase !== "idle") return;
        if (!canSpin(state, state.player)) return;
        applyAction({ type: "spin" });
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        syncFreeze();
        render();
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        applyAction({ type: "restart" });
    }
    function nextLevel() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        applyAction({ type: "next" });
    }
    function prevLevel() {
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        syncFreeze();
        applyAction({ type: "prev" });
    }

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const a = btn.dataset.act;
            if (a === "spin") trySpin();
            else if (a === "restart") restartGame();
            else if (a === "next") nextLevel();
            else if (a === "prev") prevLevel();
            else if (a === "pause" || a === "resume") togglePause(false);
            else if (a === "cheats") toggleCheats();
            else if (a === "cheats-close") toggleCheats(false);
            else if (a === "help-close") toggleHelp(false);
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) applyAction({ type: "cheat", cheat: ch.dataset.cheat });
    }

    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (event.repeat) return;
        const code = event.code || "";
        const k = (event.key || "").toLowerCase();

        if (code === "KeyH" || k === "h") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC" || k === "c") { if (!helpOpen) toggleCheats(); event.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape" || k === "p" || k === "escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            event.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r") { if (state) restartGame(); event.preventDefault(); return; }
        if (code === "KeyN" || k === "n") { if (state) nextLevel(); event.preventDefault(); return; }
        if (code === "KeyB" || k === "b") { if (state) prevLevel(); event.preventDefault(); return; }
        if (helpOpen || cheatOpen || !state) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); event.preventDefault(); }
            return;
        }
        if (t && t.closest && t.closest("button")) return;
        if (code === "Space" || code === "Enter") { event.preventDefault(); trySpin(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    syncFreeze();

    state = freshState(1);
    publish();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"lucky-wheel"));
            destroyed = true;
            timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
            timers.clear();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
        },
    };
}