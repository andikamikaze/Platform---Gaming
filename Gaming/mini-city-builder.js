/*
  Mini City Builder — template-compatible version.
  1. META.id must match the filename (mini-city-builder.js).
  2. All game logic lives in mount().
  3. Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- mini-city-builder (.mcb-) ---- */
.mcb{--mcb-r:#3b82f6;--mcb-c:#10b981;--mcb-i:#f59e0b;--mcb-o:#8b5cf6;color:var(--gui-ink);font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-panel.mcb-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:64px 10px 10px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.mcb.game-fill>.game-panel.mcb-board{flex:1 1 auto}
.mcb.game-fill>.game-panel.mcb-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.mcb .gui-board-top{z-index:3}
.mcb [data-board] .gui-ov{z-index:4}
.mcb-main{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:10px;align-items:start;min-height:0;flex:1 1 auto;overflow:auto}
.mcb-card{border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);padding:10px;min-width:0}
.mcb-playcol{display:flex;flex-direction:column;gap:8px;min-width:0}
.mcb-side{display:flex;flex-direction:column;gap:10px;min-width:0}
.mcb-cardhead{display:flex;align-items:center;justify-content:space-between;gap:8px;font:700 12px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.mcb-sub{font:600 11px/1 ui-monospace,monospace;color:var(--gui-muted);text-transform:uppercase;letter-spacing:.04em}
.mcb-svg{display:block;width:100%;max-width:560px;height:auto;margin:0 auto;border-radius:10px;touch-action:manipulation}
.mcb-cell{cursor:pointer;transition:fill .12s,stroke .12s}
.mcb-cell.ok{fill:#dcfce7;stroke:#22c55e}
.mcb-cell.no{fill:#f8fafc;stroke:#e2e8f0}
.mcb-cell.demo{fill:#fee2e2;stroke:#ef4444}
.mcb-note{min-height:20px;font:600 12px/1.45 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted);text-align:center}
.mcb-demands{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.mcb-drow{display:grid;grid-template-columns:24px 1fr 34px;gap:8px;align-items:center}
.mcb-dletter{display:grid;place-items:center;width:24px;height:24px;border-radius:7px;color:#fff;font:700 11px/1 ui-monospace,monospace}
.mcb-dtrack{position:relative;height:10px;border-radius:999px;background:var(--gui-surface-soft);overflow:hidden;border:1px solid var(--gui-line)}
.mcb-dfill{display:block;height:100%;border-radius:999px;transition:width .2s ease}
.mcb-dval{font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted);text-align:right;font-variant-numeric:tabular-nums}
.mcb-pal{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.mcb-palbtn{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font:inherit;cursor:pointer;min-height:64px;transition:border-color .15s,background .15s,transform .15s}
.mcb-palbtn svg{width:28px;height:28px;display:block}
.mcb-palbtn span{font:600 11px/1.1 ui-sans-serif,system-ui,sans-serif;text-align:center}
.mcb-palbtn kbd{margin-left:4px;font:700 9px/1 ui-monospace,monospace;color:var(--gui-muted)}
.mcb-palbtn .cost{font:700 10px/1 ui-monospace,monospace;color:var(--gui-muted)}
.mcb-palbtn:hover:not(:disabled){border-color:var(--gui-accent);transform:translateY(-1px)}
.mcb-palbtn.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.mcb-palbtn:disabled{opacity:.45;cursor:not-allowed}
.mcb-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}
.mcb-btn{min-height:40px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font:700 12px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
.mcb-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.mcb-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.mcb-btn.primary:hover:not(:disabled){opacity:.92;color:var(--gui-on-primary)}
.mcb-btn.toggled{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.mcb-btn:disabled{opacity:.45;cursor:not-allowed}
.mcb-strikes b{color:var(--gui-red)}
.game-app.mcb .gui-chip i.pos{color:var(--gui-green);font-style:normal;font-weight:700;margin-left:4px}
.game-app.mcb .gui-chip i.neg{color:var(--gui-red);font-style:normal;font-weight:700;margin-left:4px}
.mcb .gui-pad.custom-pad{display:none;gap:8px;justify-content:center;align-items:center;padding:8px 0 0}
.mcb.touch .gui-pad.custom-pad{display:flex}
.mcb-dpad{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(3,44px);gap:4px}
.mcb-dpad [data-vc="up"]{grid-area:1/2}
.mcb-dpad [data-vc="left"]{grid-area:2/1}
.mcb-dpad [data-vc="ok"]{grid-area:2/2}
.mcb-dpad [data-vc="right"]{grid-area:2/3}
.mcb-dpad [data-vc="down"]{grid-area:3/2}
.mcb-vc{display:grid;place-items:center;width:44px;height:44px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font:700 16px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.mcb-vc.ok{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.mcb-vc:active{transform:translateY(1px)}
@media (max-width:920px){
  .mcb-main{grid-template-columns:1fr}
  .mcb-side{display:grid;grid-template-columns:1fr 1fr}
}
@media (max-width:640px){
  .game-panel.mcb-board{padding:72px 8px 8px}
  .mcb-main{gap:8px}
  .mcb-side{grid-template-columns:1fr}
  .mcb-pal{grid-template-columns:repeat(4,minmax(0,1fr))}
  .mcb-controls{grid-template-columns:repeat(3,minmax(0,1fr))}
  .mcb-card{padding:8px}
  .mcb-cardhead{font-size:11px}
}
@media (prefers-reduced-motion:reduce){
  .mcb-palbtn,.mcb-btn,.mcb-dfill,.mcb-cell{transition:none!important}
}
`;


export const META = {
    id: "mini-city-builder",
    name: "Mini City Builder",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Build a thriving city to 150 citizens. Place buildings beside roads, follow demand bars, and keep the treasury alive.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 42V22l8-6 8 6v20"/><path d="M22 42V14h12l8 8v20"/><path d="M8 42h34"/><path d="M28 22h4M36 22h-4M28 30h4M36 30h-4M12 30h4M12 36h4"/></svg>',
    bg: ["#fcd34d", "#d97706"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"mini-city-builder"), GAME_CSS);
    const { playerName = "Player", onExit = () => { } } = context;

    /* ================= constants & catalog ================= */
    const GRID = 9;
    const TARGET = 150;
    const ROUNDS = 48;          // final census after this many rounds
    const STRIKES = 3;          // bankruptcies before you lose
    const START_MONEY = 140;
    const START_POP = 6;
    const MIN_FRONTAGE = 34;    // generator guarantee: enough road-side plots

    const B = {
        road: { label: "Road", cost: 5, upkeep: 0, income: 0, cap: 0, jobs: 0, happy: 0 },
        house: { label: "House", cost: 20, upkeep: 0, income: 0, cap: 12, jobs: 0, happy: 0 },
        apartment: { label: "Apartment", cost: 40, upkeep: 1, income: 0, cap: 32, jobs: 0, happy: 0 },
        shop: { label: "Shop", cost: 25, upkeep: 1, income: 7, cap: 0, jobs: 6, happy: 0 },
        office: { label: "Office", cost: 55, upkeep: 1, income: 10, cap: 0, jobs: 8, happy: 1 },
        factory: { label: "Factory", cost: 60, upkeep: 2, income: 14, cap: 0, jobs: 10, happy: -8 },
        park: { label: "Park", cost: 15, upkeep: 0, income: 0, cap: 0, jobs: 0, happy: 6 },
        landmark: { label: "Landmark", cost: 90, upkeep: 2, income: 2, cap: 0, jobs: 0, happy: 14 },
    };
    const TYPES = Object.keys(B);
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const ZONES = [["R", "Residential", "var(--mcb-r)"], ["C", "Commercial", "var(--mcb-c)"],
    ["I", "Industrial", "var(--mcb-i)"], ["O", "Office", "var(--mcb-o)"]];

    /* ================= campaign levels (100 handcrafted) ================= */
    // 100 predefined scenarios: kondisi awal, event script, target, batas waktu/hari.
    // Level 101+ uses procedural generator (see generateEndlessLevel).
    const LEVELS = [
      {id:1,name:"First Blocks",targetPop:25,rounds:40,strikes:3,startMoney:200,startPop:6,mapSeed:2654435761,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:2,name:"Roadside Start",targetPop:32,rounds:40,strikes:3,startMoney:178,startPop:6,mapSeed:1013904226,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:3,name:"Small Grant",targetPop:34,rounds:40,strikes:3,startMoney:176,startPop:6,mapSeed:3668339987,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:4,name:"Waterfront",targetPop:36,rounds:40,strikes:3,startMoney:174,startPop:6,mapSeed:2027808452,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:5,name:"Morning Market",targetPop:38,rounds:40,strikes:3,startMoney:172,startPop:6,mapSeed:387276917,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:6,name:"Happy Neighbors",targetPop:40,rounds:40,strikes:3,startMoney:180,startPop:6,mapSeed:3041712678,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:7,name:"Tight Budget",targetPop:42,rounds:40,strikes:3,startMoney:178,startPop:6,mapSeed:1401181143,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:8,name:"Factory Day",targetPop:44,rounds:40,strikes:3,startMoney:176,startPop:6,mapSeed:4055616904,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:9,name:"Park Opening",targetPop:46,rounds:40,strikes:3,startMoney:174,startPop:6,mapSeed:2415085369,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:10,name:"Town Census",targetPop:70,rounds:38,strikes:3,startMoney:172,startPop:6,mapSeed:774553834,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:11,name:"Growing Pains",targetPop:42,rounds:40,strikes:3,startMoney:173,startPop:6,mapSeed:3428989595,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:12,name:"Twin Roads",targetPop:44,rounds:40,strikes:3,startMoney:171,startPop:6,mapSeed:1788458060,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:13,name:"River Bend",targetPop:46,rounds:40,strikes:3,startMoney:169,startPop:6,mapSeed:147926525,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:14,name:"Shop Street",targetPop:48,rounds:40,strikes:3,startMoney:167,startPop:6,mapSeed:2802362286,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:15,name:"Rush Hour",targetPop:50,rounds:40,strikes:3,startMoney:165,startPop:6,mapSeed:1161830751,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:16,name:"Green Belt",targetPop:52,rounds:40,strikes:3,startMoney:173,startPop:6,mapSeed:3816266512,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:17,name:"Office Debut",targetPop:54,rounds:40,strikes:3,startMoney:171,startPop:6,mapSeed:2175734977,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:18,name:"Rainy Day",targetPop:56,rounds:40,strikes:3,startMoney:169,startPop:6,mapSeed:535203442,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:19,name:"Land Boom",targetPop:58,rounds:40,strikes:3,startMoney:167,startPop:6,mapSeed:3189639203,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:20,name:"City Fair",targetPop:60,rounds:38,strikes:3,startMoney:165,startPop:6,mapSeed:1549107668,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:21,name:"Budget Crunch",targetPop:54,rounds:39,strikes:3,startMoney:166,startPop:6,mapSeed:4203543429,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:22,name:"Industrial Push",targetPop:56,rounds:39,strikes:3,startMoney:164,startPop:6,mapSeed:2563011894,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:23,name:"Commuter Town",targetPop:58,rounds:39,strikes:3,startMoney:162,startPop:6,mapSeed:922480359,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:24,name:"Lakeside",targetPop:60,rounds:39,strikes:3,startMoney:160,startPop:6,mapSeed:3576916120,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:25,name:"Housing Drive",targetPop:95,rounds:36,strikes:3,startMoney:158,startPop:6,mapSeed:1936384585,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:26,name:"Tax Season",targetPop:64,rounds:39,strikes:3,startMoney:166,startPop:6,mapSeed:295853050,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:27,name:"Power Lunch",targetPop:66,rounds:39,strikes:3,startMoney:164,startPop:6,mapSeed:2950288811,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:28,name:"Corner Lot",targetPop:68,rounds:39,strikes:3,startMoney:162,startPop:6,mapSeed:1309757276,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:29,name:"Trade Week",targetPop:70,rounds:39,strikes:3,startMoney:160,startPop:6,mapSeed:3964193037,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:30,name:"Civic Pride",targetPop:72,rounds:37,strikes:3,startMoney:158,startPop:6,mapSeed:2323661502,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:31,name:"Dense Block",targetPop:66,rounds:38,strikes:3,startMoney:159,startPop:6,mapSeed:683129967,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:32,name:"Bridgeworks",targetPop:68,rounds:38,strikes:3,startMoney:157,startPop:6,mapSeed:3337565728,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:33,name:"Market Crash",targetPop:70,rounds:38,strikes:3,startMoney:155,startPop:6,mapSeed:1697034193,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:34,name:"Boom Town",targetPop:72,rounds:38,strikes:3,startMoney:153,startPop:6,mapSeed:56502658,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:35,name:"Pollution Scare",targetPop:74,rounds:38,strikes:3,startMoney:151,startPop:6,mapSeed:2710938419,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:36,name:"Office Park",targetPop:76,rounds:38,strikes:3,startMoney:159,startPop:6,mapSeed:1070406884,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:37,name:"Harbor View",targetPop:78,rounds:38,strikes:3,startMoney:157,startPop:6,mapSeed:3724842645,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:38,name:"Strike Watch",targetPop:80,rounds:38,strikes:3,startMoney:155,startPop:6,mapSeed:2084311110,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:39,name:"Festival Prep",targetPop:82,rounds:38,strikes:3,startMoney:153,startPop:6,mapSeed:443779575,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:40,name:"Midpoint City",targetPop:84,rounds:36,strikes:3,startMoney:151,startPop:6,mapSeed:3098215336,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:41,name:"Narrow Margin",targetPop:78,rounds:37,strikes:3,startMoney:152,startPop:6,mapSeed:1457683801,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:42,name:"Fast Growth",targetPop:80,rounds:37,strikes:3,startMoney:150,startPop:6,mapSeed:4112119562,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:43,name:"Canal District",targetPop:82,rounds:37,strikes:3,startMoney:148,startPop:6,mapSeed:2471588027,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:44,name:"Factory Row",targetPop:84,rounds:37,strikes:3,startMoney:146,startPop:6,mapSeed:831056492,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:45,name:"Premium Lots",targetPop:86,rounds:37,strikes:3,startMoney:144,startPop:6,mapSeed:3485492253,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:46,name:"Storm Budget",targetPop:88,rounds:37,strikes:3,startMoney:152,startPop:6,mapSeed:1844960718,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:47,name:"Job Fair",targetPop:90,rounds:37,strikes:3,startMoney:150,startPop:6,mapSeed:204429183,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:48,name:"High Demand",targetPop:92,rounds:37,strikes:3,startMoney:148,startPop:6,mapSeed:2858864944,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:49,name:"Garden City",targetPop:94,rounds:37,strikes:3,startMoney:146,startPop:6,mapSeed:1218333409,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:50,name:"Census Push",targetPop:130,rounds:34,strikes:3,startMoney:144,startPop:6,mapSeed:3872769170,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:51,name:"Urban Sprawl",targetPop:90,rounds:36,strikes:3,startMoney:145,startPop:6,mapSeed:2232237635,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:52,name:"Cash Squeeze",targetPop:92,rounds:36,strikes:3,startMoney:143,startPop:6,mapSeed:591706100,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:53,name:"Smokestack",targetPop:94,rounds:36,strikes:3,startMoney:141,startPop:6,mapSeed:3246141861,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:54,name:"Metro Plan",targetPop:96,rounds:36,strikes:3,startMoney:139,startPop:6,mapSeed:1605610326,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:55,name:"Flood Plain",targetPop:98,rounds:36,strikes:3,startMoney:137,startPop:6,mapSeed:4260046087,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:56,name:"Investor Day",targetPop:100,rounds:36,strikes:3,startMoney:145,startPop:6,mapSeed:2619514552,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:57,name:"Rush Build",targetPop:102,rounds:36,strikes:3,startMoney:143,startPop:6,mapSeed:978983017,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:58,name:"Happy Hour",targetPop:104,rounds:36,strikes:3,startMoney:141,startPop:6,mapSeed:3633418778,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:59,name:"Office Boom",targetPop:106,rounds:36,strikes:3,startMoney:139,startPop:6,mapSeed:1992887243,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:60,name:"Hard Census",targetPop:108,rounds:34,strikes:3,startMoney:137,startPop:6,mapSeed:352355708,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:61,name:"Lean Season",targetPop:102,rounds:36,strikes:3,startMoney:138,startPop:6,mapSeed:3006791469,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:62,name:"Crossroads",targetPop:104,rounds:36,strikes:3,startMoney:136,startPop:6,mapSeed:1366259934,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:63,name:"Warehouse Era",targetPop:106,rounds:36,strikes:3,startMoney:134,startPop:6,mapSeed:4020695695,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:64,name:"Rent Spike",targetPop:108,rounds:36,strikes:3,startMoney:132,startPop:6,mapSeed:2380164160,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:65,name:"Gridlock",targetPop:110,rounds:36,strikes:3,startMoney:130,startPop:6,mapSeed:739632625,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:66,name:"Grand Park",targetPop:112,rounds:36,strikes:3,startMoney:138,startPop:6,mapSeed:3394068386,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:67,name:"Factory Strike",targetPop:114,rounds:36,strikes:3,startMoney:136,startPop:6,mapSeed:1753536851,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:68,name:"Skylines",targetPop:116,rounds:36,strikes:3,startMoney:134,startPop:6,mapSeed:113005316,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:69,name:"Tax Hike",targetPop:118,rounds:36,strikes:3,startMoney:132,startPop:6,mapSeed:2767441077,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:70,name:"Frontier",targetPop:120,rounds:34,strikes:3,startMoney:130,startPop:6,mapSeed:1126909542,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:71,name:"Island Plot",targetPop:145,rounds:35,strikes:2,startMoney:131,startPop:6,mapSeed:3781345303,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:72,name:"Mega Block",targetPop:147,rounds:35,strikes:2,startMoney:129,startPop:6,mapSeed:2140813768,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:73,name:"Austerity",targetPop:149,rounds:35,strikes:2,startMoney:127,startPop:6,mapSeed:500282233,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:74,name:"Trade Hub",targetPop:151,rounds:35,strikes:2,startMoney:125,startPop:6,mapSeed:3154717994,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:75,name:"Smog Alert",targetPop:153,rounds:32,strikes:2,startMoney:123,startPop:6,mapSeed:1514186459,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:76,name:"Monument Plan",targetPop:155,rounds:35,strikes:2,startMoney:131,startPop:6,mapSeed:4168622220,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:77,name:"Crowded Streets",targetPop:157,rounds:35,strikes:2,startMoney:129,startPop:6,mapSeed:2528090685,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:78,name:"Payroll Day",targetPop:159,rounds:35,strikes:2,startMoney:127,startPop:6,mapSeed:887559150,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:79,name:"Resilience",targetPop:161,rounds:35,strikes:2,startMoney:125,startPop:6,mapSeed:3541994911,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:80,name:"Last Stretch",targetPop:163,rounds:33,strikes:2,startMoney:123,startPop:6,mapSeed:1901463376,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:81,name:"Iron Budget",targetPop:145,rounds:34,strikes:2,startMoney:124,startPop:6,mapSeed:260931841,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:82,name:"Waterways",targetPop:147,rounds:34,strikes:2,startMoney:122,startPop:6,mapSeed:2915367602,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:83,name:"Corporate Mile",targetPop:149,rounds:34,strikes:2,startMoney:120,startPop:6,mapSeed:1274836067,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:84,name:"Housing Crunch",targetPop:151,rounds:34,strikes:2,startMoney:118,startPop:6,mapSeed:3929271828,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:85,name:"Black Friday",targetPop:153,rounds:34,strikes:2,startMoney:116,startPop:6,mapSeed:2288740293,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:86,name:"Green Mandate",targetPop:155,rounds:34,strikes:2,startMoney:124,startPop:6,mapSeed:648208758,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:87,name:"Factory Belt",targetPop:157,rounds:34,strikes:2,startMoney:122,startPop:6,mapSeed:3302644519,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:88,name:"Civic Center",targetPop:159,rounds:34,strikes:2,startMoney:120,startPop:6,mapSeed:1662112984,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:89,name:"Population Surge",targetPop:161,rounds:34,strikes:2,startMoney:118,startPop:6,mapSeed:21581449,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:90,name:"Final Push",targetPop:163,rounds:32,strikes:2,startMoney:116,startPop:6,mapSeed:2676017210,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
      {id:91,name:"Marathon Day",targetPop:160,rounds:33,strikes:2,startMoney:117,startPop:6,mapSeed:1035485675,events:[{atRound:10,type:"grant",amount:40,text:"Community grant: +40 cash."}]},
      {id:92,name:"No Margin",targetPop:162,rounds:33,strikes:2,startMoney:115,startPop:6,mapSeed:3689921436,events:[{atRound:8,type:"grant",amount:30,text:"Local sponsor: +30 cash."}]},
      {id:93,name:"Storm After Storm",targetPop:164,rounds:33,strikes:2,startMoney:113,startPop:6,mapSeed:2049389901,events:[{atRound:15,type:"tax",amount:25,text:"Road repairs tax: -25 cash."}]},
      {id:94,name:"Debt Spiral",targetPop:166,rounds:33,strikes:2,startMoney:111,startPop:6,mapSeed:408858366,events:[{atRound:12,type:"grant",amount:35,text:"Harbor fee income: +35 cash."}]},
      {id:95,name:"Mega Factory",targetPop:168,rounds:33,strikes:2,startMoney:109,startPop:6,mapSeed:3063294127,events:[{atRound:6,type:"pop_boom",amount:4,text:"New families arrived: +4 citizens."}]},
      {id:96,name:"Office Siege",targetPop:170,rounds:33,strikes:2,startMoney:117,startPop:6,mapSeed:1422762592,events:[{atRound:18,type:"grant",amount:25,text:"Park donation: +25 cash."}]},
      {id:97,name:"Last Grant",targetPop:172,rounds:33,strikes:2,startMoney:115,startPop:6,mapSeed:4077198353,events:[{atRound:10,type:"tax",amount:30,text:"Unexpected bill: -30 cash."}]},
      {id:98,name:"Happy Collapse",targetPop:174,rounds:33,strikes:2,startMoney:113,startPop:6,mapSeed:2436666818,events:[{atRound:14,type:"tax",amount:20,text:"Equipment fine: -20 cash."}]},
      {id:99,name:"Strike Zone",targetPop:176,rounds:33,strikes:2,startMoney:111,startPop:6,mapSeed:796135283,events:[{atRound:20,type:"grant",amount:50,text:"Festival grant: +50 cash."}]},
      {id:100,name:"Metropolis",targetPop:178,rounds:30,strikes:2,startMoney:120,startPop:6,mapSeed:3450571044,events:[{atRound:5,type:"pop_boom",amount:3,text:"Word spread: +3 citizens."},{atRound:25,type:"tax",amount:20,text:"Census fee: -20 cash."}]},
    ];


    const SAVE_KEY = "miniCityBuilderCampaign_v1";
    const SAVE_VER = 1;

    function loadProgress() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return { ver: SAVE_VER, unlocked: 1, best: {} };
            const data = JSON.parse(raw);
            if (!data || data.ver !== SAVE_VER || typeof data.unlocked !== "number") {
                return { ver: SAVE_VER, unlocked: 1, best: {} };
            }
            return {
                ver: SAVE_VER,
                unlocked: Math.max(1, Math.min(1000, (data.unlocked | 0))),
                best: (data.best && typeof data.best === "object") ? data.best : {},
            };
        } catch (_) {
            return { ver: SAVE_VER, unlocked: 1, best: {} };
        }
    }
    function saveProgress(prog) {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(prog)); } catch (_) { /* storage blocked */ }
    }
    function resetOldProgress() {
        // Versioned key prevents old random-play progress from leaking in.
        // Remove legacy unversioned keys if they ever existed.
        try {
            ["miniCityBuilderProgress", "mini-city-builder-progress", "miniCityBuilderBest"].forEach((k) => localStorage.removeItem(k));
        } catch (_) { /* ignore */ }
    }

    function getLevelDef(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= LEVELS.length) return { ...LEVELS[n - 1], endless: false };
        return generateEndlessLevel(n);
    }

    function generateEndlessLevel(n) {
        // Endless generator for 101+: deterministic per level number, escalating KPI/pressure.
        const tier = n - 100; // 1..∞
        const targetPop = 170 + tier * 3;
        const rounds = Math.max(24, 34 - Math.floor(tier / 5));
        const strikes = tier >= 20 ? 1 : 2;
        const startMoney = Math.max(70, 130 - tier * 2);
        const startPop = 6;
        const mapSeed = (Math.imul(n, 1103515245) + 12345) >>> 0;
        const events = [];
        // periodic event script (deterministic)
        if (tier % 3 === 0) events.push({ atRound: 8, type: "tax", amount: 20 + (tier % 5) * 5, text: "Emergency tax: -" + (20 + (tier % 5) * 5) + " cash." });
        if (tier % 2 === 0) events.push({ atRound: 15, type: "grant", amount: 25 + (tier % 4) * 5, text: "Relief grant: +" + (25 + (tier % 4) * 5) + " cash." });
        if (tier % 4 === 1) events.push({ atRound: 6, type: "pop_boom", amount: 3 + (tier % 3), text: "Migrant wave: +" + (3 + (tier % 3)) + " citizens." });
        if (tier % 5 === 2) events.push({ atRound: 20, type: "tax", amount: 30, text: "Infrastructure bill: -30 cash." });
        events.sort((a,b)=>a.atRound-b.atRound || a.type.localeCompare(b.type));
        return {
            id: n,
            name: "Endless " + tier,
            targetPop,
            rounds,
            strikes,
            startMoney,
            startPop,
            mapSeed,
            events,
            endless: true,
        };
    }


    /* ================= helpers ================= */
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID && y < GRID;

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* ================= pure rules ================= */
    function roadAdj(g, x, y) {
        return DIRS.some(([dx, dy]) => inGrid(x + dx, y + dy) && g[y + dy][x + dx] === "road");
    }
    function frontageCells(g) {
        const out = [];
        for (let y = 0; y < GRID; y++)
            for (let x = 0; x < GRID; x++)
                if (g[y][x] === null && roadAdj(g, x, y)) out.push([x, y]);
        return out;
    }
    function counts(g) {
        const c = {}; TYPES.forEach((t) => (c[t] = 0));
        for (const row of g) for (const t of row) if (t in c) c[t]++;
        return c;
    }
    function capacityOf(c) { return c.house * B.house.cap + c.apartment * B.apartment.cap; }

    function demands(c, pop) {
        const jobs = c.shop * B.shop.jobs + c.office * B.office.jobs + c.factory * B.factory.jobs;
        return {
            R: clamp(Math.round(55 + (jobs * 1.8 - pop) * 1.1), 0, 100),
            C: clamp(Math.round(30 + (pop - c.shop * 14) * 2.4), 0, 100),
            I: clamp(Math.round(45 + (pop * 0.5 - c.factory * 16) * 1.8), 0, 100),
            O: clamp(Math.round(8 + (pop - 55) * 2.0 - c.office * 12), 0, 100),
            jobs,
        };
    }

    function econ(city) {
        const c = counts(city.grid);
        const happy = city.cheatHappy ? 100
            : clamp(50 + c.park * 6 + c.landmark * 14 + c.office * 1 - c.factory * 8, 0, 100);
        const d = demands(c, city.pop);
        const wf = d.jobs > 0 ? clamp((city.pop * 0.6) / d.jobs, 0.5, 1) : 1;
        let income = 0;
        income += c.shop * B.shop.income * (0.5 + d.C / 200) * wf;
        income += c.office * B.office.income * (0.5 + d.O / 200) * wf;
        income += c.factory * B.factory.income * (0.5 + d.I / 200) * wf;
        income += c.landmark * B.landmark.income;
        let upkeep = 0;
        for (const t of TYPES) upkeep += c[t] * B[t].upkeep;
        if (city.cheatUpkeep) upkeep = 0;
        return { c, d, happy, income: Math.round(income), upkeep };
    }

    function tickCity(city) {
        const e = econ(city);
        city.happy = e.happy;
        city.money += e.income - e.upkeep;
        if (city.money < 0) { city.strikes++; city.money = 0; }
        const cap = capacityOf(e.c);
        const target = cap * (0.45 + (0.55 * e.happy) / 100);
        const gap = target - city.pop;
        if (gap > 0) city.pop = Math.min(cap, city.pop + Math.min(8, gap * 0.3) * (0.5 + (0.5 * e.d.R) / 100));
        else if (gap < 0) city.pop = Math.max(0, city.pop - Math.min(5, -gap * 0.25));
        if (e.happy < 20 && city.pop > 0) city.pop = Math.max(0, city.pop - 2);
    }

    function canPlace(city, type, x, y) {
        if (!inGrid(x, y) || !B[type]) return { ok: false, reason: "bad" };
        const cell = city.grid[y][x];
        if (cell === "water") return { ok: false, reason: "water" };
        if (cell !== null) return { ok: false, reason: "occupied" };
        if (!city.cheatFree && city.money < B[type].cost) return { ok: false, reason: "money" };
        if (!roadAdj(city.grid, x, y)) return { ok: false, reason: "road" };
        return { ok: true, reason: "" };
    }
    function place(city, type, x, y) {
        const chk = canPlace(city, type, x, y);
        if (!chk.ok) return false;
        city.grid[y][x] = type;
        if (!city.cheatFree) city.money -= B[type].cost;
        return true;
    }
    function demolish(city, x, y) {
        if (!inGrid(x, y)) return false;
        const t = city.grid[y][x];
        if (!t || t === "water") return false;
        city.grid[y][x] = null;
        city.money += Math.floor(B[t].cost / 2);
        return true;
    }

    /* ================= solvable random map generator ================= */
    function makeMap(seed) {
        const rnd = mulberry32(seed);
        const base = Array.from({ length: GRID }, () => Array(GRID).fill(null));
        const r1 = 1 + Math.floor(rnd() * 3);
        const r2 = 5 + Math.floor(rnd() * 3);
        for (let x = 0; x < GRID; x++) { base[r1][x] = "road"; base[r2][x] = "road"; }
        for (const c of [1 + Math.floor(rnd() * 3), 5 + Math.floor(rnd() * 3)])
            for (let y = r1 + 1; y < r2; y++) base[y][c] = "road";
        const bx = Math.floor(rnd() * GRID), up = rnd() < 0.5, len = 1 + Math.floor(rnd() * 2);
        const anchor = up ? r1 : r2;
        for (let k = 1; k <= len; k++) {
            const y = up ? anchor - k : anchor + k;
            if (inGrid(bx, y) && base[y][bx] === null) base[y][bx] = "road";
        }
        const blobs = 2 + Math.floor(rnd() * 2);
        for (let i = 0; i < blobs; i++) {
            let sx = -1, sy = -1;
            for (let a = 0; a < 20; a++) {
                const xx = Math.floor(rnd() * GRID), yy = Math.floor(rnd() * GRID);
                if (base[yy][xx] === null) { sx = xx; sy = yy; break; }
            }
            if (sx < 0) continue;
            const size = 2 + Math.floor(rnd() * 3);
            const cells = [[sx, sy]];
            base[sy][sx] = "water";
            while (cells.length < size) {
                const [cx, cy] = cells[Math.floor(rnd() * cells.length)];
                const [dx, dy] = DIRS[Math.floor(rnd() * 4)];
                const nx = cx + dx, ny = cy + dy;
                if (inGrid(nx, ny) && base[ny][nx] === null) { base[ny][nx] = "water"; cells.push([nx, ny]); }
                else break;
            }
        }
        return base;
    }

    /* Greedy planner: used as a solvability proof for generated maps. */
    function bestRoad(city) {
        const g = city.grid;
        const fr = frontageCells(g);
        const set = new Set(fr.map(([x, y]) => x + "," + y));
        const sorted = fr.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let best = null, bs = -Infinity;
        for (const [x, y] of sorted) {
            let score = 0;
            for (const [dx, dy] of DIRS) {
                const nx = x + dx, ny = y + dy;
                if (inGrid(nx, ny) && g[ny][nx] === null && !set.has(nx + "," + ny)) score++;
            }
            score -= Math.abs(x - 4) * 0.01 + Math.abs(y - 4) * 0.01;
            if (score > bs) { bs = score; best = [x, y]; }
        }
        return best;
    }

    function greedyAction(city, cfg) {
        const targetPopGoal = (cfg && cfg.targetPop) || TARGET;
        const g = city.grid, c = counts(g), money = city.money, pop = city.pop;
        const d = demands(c, pop), happy = city.happy;
        const fr = frontageCells(g);
        const e = econ(city), net = e.income - e.upkeep;
        const cap = capacityOf(c);
        const proj = cap * (0.45 + (0.55 * happy) / 100);
        const afford = (t) => money >= B[t].cost + (net < 0 ? 8 : 0) && fr.length > 0;

        if (fr.length < 4 && money >= B.road.cost) {
            const r = bestRoad(city);
            if (r) return { t: "build", b: "road", x: r[0], y: r[1] };
        }
        if (!fr.length) { // sealed city: reopen frontage by demolishing the cheapest plot
            const opts = [];
            for (let y = 0; y < GRID; y++)
                for (let x = 0; x < GRID; x++) {
                    const t = g[y][x];
                    if (t && t !== "water" && t !== "road" && roadAdj(g, x, y)) opts.push([B[t].cost, x, y]);
                }
            opts.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
            if (opts.length) return { t: "demolish", x: opts[0][1], y: opts[0][2] };
            return { t: "pass" };
        }
        const need = Math.max(0, (targetPopGoal + 18) - proj);
        const utils = [];
        const rt = money >= B.apartment.cost + 30 ? "apartment" : "house";
        utils.push([d.R * 1.2 + Math.min(need, 50) * 0.5, rt]);
        if (happy < 70 && cap >= Math.min(140, targetPopGoal)) utils.push([(70 - happy) * 2, money >= 130 ? "landmark" : "park"]);
        if (d.C >= 20) utils.push([d.C, "shop"]);
        if (d.O >= 20) utils.push([d.O, "office"]);
        if (d.I >= 20 && happy >= 58) utils.push([d.I, "factory"]);
        utils.sort((a, b) => b[0] - a[0]);
        const top = utils[0][0];
        for (const [u, t] of utils)
            if (afford(t) && u >= Math.max(20, top * 0.45))
                return { t: "build", b: t, x: fr[0][0], y: fr[0][1] };
        return { t: "pass" }; // save up for what the city actually wants
    }

    function simulateWin(base, cfg) {
        const targetPopGoal = (cfg && cfg.targetPop) || TARGET;
        const roundsLimit = (cfg && cfg.rounds) || ROUNDS;
        const strikesLimit = (cfg && cfg.strikes) || STRIKES;
        const startMoneyVal = (cfg && cfg.startMoney) != null ? cfg.startMoney : START_MONEY;
        const startPopVal = (cfg && cfg.startPop) != null ? cfg.startPop : START_POP;
        const city = makeCity(base, startMoneyVal, startPopVal);
        if (!city) return false;
        for (let r = 0; r < roundsLimit; r++) {
            const a = greedyAction(city, cfg);
            if (a.t === "build") place(city, a.b, a.x, a.y);
            else if (a.t === "demolish") demolish(city, a.x, a.y);
            tickCity(city);
            if (city.pop >= targetPopGoal) return true;
            if (city.strikes >= strikesLimit) return false;
        }
        return false;
    }

    function generateBase(seed, cfg) {
        for (let k = 0; k < 60; k++) {
            const s = (seed + k) >>> 0;
            const base = makeMap(s);
            if (makeCity(base, cfg && cfg.startMoney, cfg && cfg.startPop) && simulateWin(base, cfg)) return { base, seed: s };
        }
        // Guaranteed-open fallback layout (verified solvable).
        const base = Array.from({ length: GRID }, () => Array(GRID).fill(null));
        for (let x = 0; x < GRID; x++) { base[2][x] = "road"; base[6][x] = "road"; }
        for (let y = 3; y < 6; y++) { base[y][2] = "road"; base[y][6] = "road"; }
        return { base, seed };
    }

    /* ================= match state ================= */
    let state = null;
    let destroyed = false;
    let progress = loadProgress();

    function makeCity(base, startMoneyVal, startPopVal) {
        const grid = base.map((row) => row.slice());
        const fr = frontageCells(grid);
        if (fr.length < MIN_FRONTAGE) return null;
        grid[fr[0][1]][fr[0][0]] = "house";   // free starter blocks
        grid[fr[1][1]][fr[1][0]] = "shop";
        return {
            grid,
            money: typeof startMoneyVal === "number" ? startMoneyVal : START_MONEY,
            pop: typeof startPopVal === "number" ? startPopVal : START_POP,
            happy: 50,
            strikes: 0,
            cheatHappy: false,
            cheatFree: false,
            cheatUpkeep: false,
        };
    }

    function newMatch(levelNum) {
        const lvl = getLevelDef(levelNum || (progress && progress.unlocked) || 1);
        const levelNumActual = lvl.id;
        const gen = generateBase(lvl.mapSeed >>> 0, lvl);
        const city = makeCity(gen.base, lvl.startMoney, lvl.startPop) || makeCity(gen.base, START_MONEY, START_POP);
        state = {
            v: 3,
            seed: gen.seed,
            base: gen.base,
            city,
            name: playerName || "You",
            moves: 0,
            round: 0,
            phase: "playing",
            result: null,
            cheated: false,
            last: null,
            levelNum: levelNumActual,
            levelDef: lvl,
            targetPop: lvl.targetPop,
            roundsLimit: lvl.rounds,
            strikesLimit: lvl.strikes,
            events: Array.isArray(lvl.events) ? lvl.events.map((e) => ({ ...e, fired: false })) : [],
            eventNote: "",
        };
        cursor = { x: 4, y: 4 };
        selType = "house";
        demolishMode = false;
        noteKey = "";
        paused = false;
    }

    function applyDueEvents() {
        if (!state || !Array.isArray(state.events)) return;
        for (const ev of state.events) {
            if (ev.fired || state.round < (ev.atRound | 0)) continue;
            ev.fired = true;
            const city = state.city;
            if (ev.type === "grant") {
                city.money += Math.max(0, ev.amount | 0);
            } else if (ev.type === "tax") {
                city.money = Math.max(0, city.money - Math.max(0, ev.amount | 0));
            } else if (ev.type === "pop_boom") {
                const cap = capacityOf(counts(city.grid));
                city.pop = Math.min(cap > 0 ? cap : city.pop + (ev.amount | 0), Math.max(0, city.pop + (ev.amount | 0)));
            } else if (ev.type === "pop_drop") {
                city.pop = Math.max(0, city.pop - Math.max(0, ev.amount | 0));
            }
            if (ev.text) state.eventNote = ev.text;
        }
    }

    function persistWin() {
        if (!state || !state.result || !state.result.win || state.cheated) return;
        const n = state.levelNum | 0;
        const prevBest = progress.best[String(n)];
        const score = Math.round((state.city.pop || 0) * 10 + (state.city.money || 0) - state.round * 2);
        if (!prevBest || score > prevBest.score) {
            progress.best[String(n)] = { score, pop: Math.round(state.city.pop), money: Math.floor(state.city.money), rounds: state.round };
        }
        if (n >= progress.unlocked && n < 1000) progress.unlocked = n + 1;
        saveProgress(progress);
    }

    function checkEnd() {
        const c = state.city;
        const target = state.targetPop || TARGET;
        const strikesLimit = state.strikesLimit || STRIKES;
        const roundsLimit = state.roundsLimit || ROUNDS;
        if (c.strikes >= strikesLimit) { state.result = { win: false, reason: "bankrupt" }; state.phase = "over"; return; }
        if (c.pop >= target) { state.result = { win: true, reason: "target" }; state.phase = "over"; persistWin(); return; }
        if (state.round >= roundsLimit) {
            const win = c.pop >= target;
            state.result = { win, reason: "census" };
            state.phase = "over";
            if (win) persistWin();
        }
    }

    function afterAction() {
        state.round++;
        tickCity(state.city);
        applyDueEvents();
        // events can change money/pop; re-check end conditions after events
        checkEnd();
    }

    function applyCheat(k) {
        const city = state.city;
        const target = (state && state.targetPop) || TARGET;
        if (k === "money") city.money += 500;
        else if (k === "fill") city.pop = Math.max(city.pop, capacityOf(counts(city.grid)));
        else if (k === "happy") { city.cheatHappy = !city.cheatHappy; if (city.cheatHappy) city.happy = 100; }
        else if (k === "free") city.cheatFree = !city.cheatFree;
        else if (k === "upkeep") city.cheatUpkeep = !city.cheatUpkeep;
        else if (k === "win") { city.pop = Math.max(city.pop, target); checkEnd(); }
        state.cheated = true;
    }

    function applyAction(action) {
        if (destroyed || !state || !action || typeof action.t !== "string") return;
        if (action.t === "rematch") { newMatch(state.levelNum || 1); render(); return; }
        if (action.t === "next") {
            const next = Math.max(1, ((state && state.levelNum) || 1) + 1);
            newMatch(next);
            render();
            return;
        }
        if (action.t === "goto") {
            const n = Math.max(1, Math.min(progress.unlocked || 1, action.level | 0));
            newMatch(n);
            render();
            return;
        }
        if (action.t === "cheat") {
            if (state.phase !== "playing") return;
            applyCheat(action.k); render(); return;
        }
        if (state.phase !== "playing") return;
        const city = state.city;
        if (action.t === "build") {
            const x = action.x | 0, y = action.y | 0;
            if (!B[action.b] || !place(city, action.b, x, y)) return;
            state.last = { act: "build", b: action.b };
        } else if (action.t === "demolish") {
            const x = action.x | 0, y = action.y | 0;
            if (!demolish(city, x, y)) return;
            state.last = { act: "demolish" };
        } else if (action.t === "pass") {
            state.last = { act: "pass" };
        } else return;
        state.moves++;
        afterAction();
        render();
    }

    function submitAction(action) { applyAction(action); }

    /* ================= UI ================= */
    let selType = "house";
    let demolishMode = false;
    let cursor = { x: 4, y: 4 };
    let cheatOpen = false, paused = false;
    let padOn = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    let noteKey = "";

    /* Show How to play on entry (global how-to is suppressed for this game id). */
    let helpOpen = true;
    try { localStorage.setItem("mini-city-help-seen", "1"); } catch (_) { /* storage blocked */ }

    const ICONS = {
        house: '<path d="M-12 2 L0 -10 L12 2 Z" fill="#2563eb"/><rect x="-9" y="2" width="18" height="10" rx="1" fill="#93c5fd"/><rect x="-2.5" y="5" width="5" height="7" fill="#1e3a8a"/>',
        apartment: '<rect x="-8" y="-13" width="16" height="25" rx="1.5" fill="#6366f1"/><g fill="#c7d2fe"><rect x="-5" y="-10" width="4" height="3"/><rect x="1" y="-10" width="4" height="3"/><rect x="-5" y="-4" width="4" height="3"/><rect x="1" y="-4" width="4" height="3"/><rect x="-5" y="2" width="4" height="3"/><rect x="1" y="2" width="4" height="3"/></g><rect x="-2" y="7" width="4" height="5" fill="#312e81"/>',
        shop: '<rect x="-10" y="-2" width="20" height="12" rx="1" fill="#34d399"/><path d="M-11 -2 h22 v-6 h-22 Z" fill="#f59e0b"/><rect x="-3" y="2" width="6" height="8" fill="#065f46"/>',
        office: '<rect x="-7" y="-14" width="14" height="26" rx="1.5" fill="#8b5cf6"/><path d="M-7 -8 h14 M-7 -2 h14 M-7 4 h14" stroke="#ddd6fe" stroke-width="1.5"/><rect x="-2" y="8" width="4" height="4" fill="#4c1d95"/>',
        factory: '<rect x="-11" y="-2" width="22" height="12" rx="1" fill="#94a3b8"/><path d="M-11 -2 l7 -6 v6 l7 -6 v6 Z" fill="#64748b"/><rect x="6" y="-14" width="4" height="9" fill="#475569"/><rect x="-7" y="2" width="5" height="5" fill="#334155"/>',
        park: '<circle cy="-4" r="8" fill="#22c55e"/><circle cx="7" cy="2" r="4" fill="#4ade80"/><rect x="-1.5" y="3" width="3" height="8" fill="#92400e"/>',
        landmark: '<path d="M0 -13 L4 -4 L4 10 H-4 L-4 -4 Z" fill="#f59e0b"/><circle cy="-13" r="2.5" fill="#fbbf24"/><rect x="-8" y="10" width="16" height="3" rx="1" fill="#d97706"/>',
    };
    const PAL_ICONS = {
        road: '<rect x="3" y="3" width="18" height="18" rx="3" fill="#475569"/><path d="M6 12 h12" stroke="#e5e7eb" stroke-width="2" stroke-dasharray="3 3"/>',
        house: '<path d="M4 11 L12 4 L20 11 Z" fill="#2563eb"/><rect x="6" y="11" width="12" height="8" fill="#93c5fd"/>',
        apartment: '<rect x="7" y="3" width="10" height="17" rx="1" fill="#6366f1"/><g fill="#c7d2fe"><rect x="9" y="5" width="2.5" height="2.5"/><rect x="12.5" y="5" width="2.5" height="2.5"/><rect x="9" y="9" width="2.5" height="2.5"/><rect x="12.5" y="9" width="2.5" height="2.5"/></g>',
        shop: '<rect x="5" y="10" width="14" height="9" fill="#34d399"/><path d="M4 10 h16 v-4 h-16 Z" fill="#f59e0b"/>',
        office: '<rect x="8" y="3" width="8" height="17" rx="1" fill="#8b5cf6"/><path d="M8 8 h8 M8 13 h8" stroke="#ddd6fe" stroke-width="1.5"/>',
        factory: '<rect x="4" y="11" width="16" height="8" fill="#94a3b8"/><path d="M4 11 l5 -4 v4 l5 -4 v4 Z" fill="#64748b"/><rect x="15" y="4" width="3" height="7" fill="#475569"/>',
        park: '<circle cx="12" cy="9" r="6" fill="#22c55e"/><rect x="11" y="14" width="2" height="6" fill="#92400e"/>',
        landmark: '<path d="M12 3 L15 9 L15 19 H9 L9 9 Z" fill="#f59e0b"/><circle cx="12" cy="3" r="2" fill="#fbbf24"/>',
    };

    createGameShell(root, {
      prefix: "mcb",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best", "target"] },
      info: [
        { raw: '<span class="gui-chip"><i class="game-status-dot on" data-dot></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip">LVL <b data-hud="level">1</b><span data-hud="levelname" style="margin-left:6px;opacity:.8"></span></span>' },
        { raw: '<span class="gui-chip">CASH <b data-hud="money">0</b><i data-hud="net"></i></span>' },
        { raw: '<span class="gui-chip">POP <b data-hud="pop">0</b>/<b data-hud="target">150</b></span>' },
        { raw: '<span class="gui-chip">HAPPY <b data-hud="happy">0</b>%</span>' },
        { raw: '<span class="gui-chip">ROUND <b data-hud="round">1</b>/<b data-hud="rounds">48</b></span>' },
        { raw: '<span class="gui-chip mcb-strikes" data-hud="strikes" hidden>S <b data-hud="strikesv">0</b>/<b data-hud="strikesmax">3</b></span>' },
      ],
      board: {
        type: "builder",
        build(board) {
          board.insertAdjacentHTML("beforeend", `
    <div class="mcb-main">
      <div class="mcb-card mcb-playcol">
        <div class="mcb-cardhead"><span data-me-title>Your city</span><span class="mcb-sub">build beside roads</span></div>
        <svg class="mcb-svg" viewBox="0 0 396 396" data-grid role="img" aria-label="Your city grid"></svg>
        <div class="mcb-note" data-note aria-live="polite"></div>
      </div>
      <div class="mcb-side">
        <div class="mcb-card">
          <div class="mcb-cardhead"><span>Demand</span><span class="mcb-sub">build what's high</span></div>
          <div class="mcb-demands" data-demands></div>
        </div>
        <div class="mcb-card">
          <div class="mcb-pal" data-pal></div>
          <div class="mcb-controls">
            <button type="button" class="mcb-btn primary" data-act="pass">Pass</button>
            <button type="button" class="mcb-btn" data-act="demolish" aria-pressed="false">Demolish</button>
            <button type="button" class="mcb-btn" data-act="pad" aria-pressed="false">Pad</button>
          </div>
        </div>
      </div>
    </div>`);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play", closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              `Reach the level's <b>citizen target</b> before the round limit ends. Too many bankruptcies and the city fails.`,
              "Campaign: 100 handcrafted scenarios, then endless generated scenarios from level 101+.",
              "One action per round — build, demolish (half refund), or pass. After each action, taxes collect and the city grows. Scenario events may trigger on certain rounds.",
            ] },
            { title: "City rules", items: [
              "Everything must touch a road. Roads extend from existing roads; water is blocked.",
              "Follow the demand bars: R housing, C shops, I factories, O offices. High demand = faster growth and better income.",
              "Happiness fills housing. Parks and landmarks raise it, factories drag it down. Jobs attract residents.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">Click</span> build · <span class="gui-kbd">Right-click</span> demolish · <span class="gui-kbd">wheel</span> cycle · <span class="gui-kbd">1–8</span> pick building',
              '<span class="gui-kbd">arrows</span> / <span class="gui-kbd">WASD</span> move · <span class="gui-kbd">Enter</span> build · <span class="gui-kbd">X</span> demolish · <span class="gui-kbd">Space</span> pass',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap the grid, or use the on-screen pad to cycle, move, build and demolish. Enable the pad with the Pad button.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats", closeLabel: "Close", closeAction: "close-cheats",
          paragraph: "",
          paragraphs: ["Using any cheat marks this match. Cheats don't spend your turn."],
          cardActions: [
            ["money", "+500 cash"], ["fill", "Fill all housing"], ["happy", "Max happiness"],
            ["free", "Free builds"], ["upkeep", "No upkeep"], ["win", "Win now"],
          ].map(([value, label]) => ({ key: "cheat", value, label, attrs: ` data-cheatlabel="${value}"` })),
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-over-title>City report</span>',
          body: '<p data-over-reason></p><p data-over-stats></p><p data-over-level style="opacity:.85"></p>',
          footHTML: '<div class="gui-foot"><button class="gui-btn gui-primary" type="button" data-next>Next level</button><button class="gui-btn" type="button" data-restart>Retry level</button><button class="gui-btn" type="button" data-exit>Exit game</button></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          mk("button", { class: "mcb-vc", type: "button", "data-vc": "cycle", "aria-label": "Cycle building", text: "⟳" }, padEl);
          const dpad = mk("div", { class: "mcb-dpad" }, padEl);
          for (const [vc, area, glyph, label] of [
            ["up", "u", "▲", "Move up"], ["left", "l", "◀", "Move left"],
            ["ok", "o", "✓", "Build here"], ["right", "r", "▶", "Move right"],
            ["down", "d", "▼", "Move down"],
          ]) {
            const attrs = { type: "button", "data-vc": vc, "aria-label": label, text: glyph };
            if (vc === "ok") attrs.class = "mcb-vc ok";
            mk("button", attrs, dpad);
          }
          mk("button", { class: "mcb-vc", type: "button", "data-vc": "del", "aria-label": "Demolish here", text: "⌫" }, padEl);
        },
      },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const appEl = $("[data-mcb]");
    const boardEl = $("[data-grid]");
    const palEl = $("[data-pal]"), demEl = $("[data-demands]"), noteEl = $("[data-note]");
    const statusEl = $("[data-status]"), dotEl = $("[data-dot]");
    const ovHelp = $('[data-ov="help"]'), ovCheats = $('[data-ov="cheats"]'),
        ovPause = $('[data-ov="pause"]'), ovOver = $('[data-ov="over"]');

    /* palette + demand rows built once */
    palEl.innerHTML = TYPES.map((t, i) =>
        `<button type="button" class="mcb-palbtn" data-pick="${t}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${PAL_ICONS[t]}</svg>
      <span>${B[t].label}<kbd>${i + 1}</kbd></span><span class="cost">${B[t].cost}</span>
    </button>`).join("");
    demEl.innerHTML = ZONES.map(([k, label, color]) =>
        `<div class="mcb-drow" title="${label} demand">
      <span class="mcb-dletter" style="background:${color}">${k}</span>
      <span class="mcb-dtrack"><span class="mcb-dfill" data-dfill="${k}" style="background:${color};width:0%"></span></span>
      <span class="mcb-dval" data-dval="${k}">0</span>
    </div>`).join("");

    /* ---------------- board rendering ---------------- */
    const CELL = 42, MARGIN = 9;
    const px = (x) => MARGIN + x * CELL, py = (y) => MARGIN + y * CELL;

    function roadMarks(g, x, y) {
        const cx = px(x) + CELL / 2, cy = py(y) + CELL / 2;
        const h = (inGrid(x - 1, y) && g[y][x - 1] === "road") || (inGrid(x + 1, y) && g[y][x + 1] === "road");
        const v = (inGrid(x, y - 1) && g[y - 1][x] === "road") || (inGrid(x, y + 1) && g[y + 1][x] === "road");
        let s = "";
        if (h || !v) s += `<path d="M${px(x) + 5} ${cy} H${px(x) + CELL - 5}" stroke="#e5e7eb" stroke-width="2" stroke-dasharray="6 5" opacity=".65"/>`;
        if (v) s += `<path d="M${cx} ${py(y) + 5} V${py(y) + CELL - 5}" stroke="#e5e7eb" stroke-width="2" stroke-dasharray="6 5" opacity=".65"/>`;
        return s;
    }

    function boardSVG(city, interactive, myTurn) {
        let cells = "", builds = "";
        for (let y = 0; y < GRID; y++)
            for (let x = 0; x < GRID; x++) {
                const t = city.grid[y][x];
                const X = px(x) + 1.5, Y = py(y) + 1.5, S = CELL - 3;
                if (t === "road") {
                    cells += `<rect ${interactive ? `data-cell="${x},${y}"` : ""} x="${X}" y="${Y}" width="${S}" height="${S}" rx="6" fill="#475569"/>` + roadMarks(city.grid, x, y);
                    continue;
                }
                if (t === "water") {
                    cells += `<rect x="${X}" y="${Y}" width="${S}" height="${S}" rx="6" fill="#dbeafe"/>
            <path d="M${px(x) + 10} ${py(y) + 22} q4 -3 8 0 q4 3 8 0 q4 -3 8 0" stroke="#93c5fd" stroke-width="1.5" fill="none"/>`;
                    continue;
                }
                let cls = "mcb-cell", fill = "#fafafa", stroke = "#e5e7eb";
                if (interactive && state && state.phase === "playing" && myTurn) {
                    if (t === null) cls += canPlace(city, selType, x, y).ok && !demolishMode ? " ok" : " no";
                    else if (demolishMode) cls += " demo";
                }
                cells += `<rect class="${cls}" ${interactive ? `data-cell="${x},${y}"` : ""} x="${X}" y="${Y}" width="${S}" height="${S}" rx="6" fill="${fill}" stroke="${stroke}"/>`;
                if (t) builds += `<g transform="translate(${px(x) + CELL / 2},${py(y) + CELL / 2}) scale(.92)">${ICONS[t]}</g>`;
            }
        let cursorMark = "";
        if (interactive && state && state.phase === "playing") {
            cursorMark = `<rect x="${px(cursor.x) + 1}" y="${py(cursor.y) + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="8"
        fill="none" stroke="${myTurn ? "#2563eb" : "#9ca3af"}" stroke-width="2" stroke-dasharray="5 4"/>`;
        }
        return `<rect x="0" y="0" width="396" height="396" rx="10" fill="#ffffff"/>${cells}<g pointer-events="none">${builds}</g><g pointer-events="none">${cursorMark}</g>`;
    }

    /* ---------------- render ---------------- */
    function note(msg) { noteEl.textContent = msg; }

    function contextualNote() {
        const key = state.seed + ":" + state.moves + ":" + state.phase + ":" + (state.eventNote || "");
        if (key === noteKey) return;
        noteKey = key;
        if (state.phase === "over") { note(""); return; }
        if (state.eventNote) {
            const msg = state.eventNote;
            state.eventNote = "";
            note(msg);
            return;
        }
        if (state.moves === 0) {
            const t = state.targetPop || TARGET;
            const r = state.roundsLimit || ROUNDS;
            note(`Level ${state.levelNum}: reach ${t} citizens in ${r} rounds. Build beside roads and follow demand bars.`);
            return;
        }
        const city = state.city;
        note(city.money < B.park.cost ? "Low on cash — pass to collect taxes." : "Pick a plot beside a road to build.");
    }

    function render() {
        if (destroyed || !state) return;
        const my = state.city;
        const playing = state.phase === "playing";
        const e = econ(my);
        const target = state.targetPop || TARGET;
        const roundsLimit = state.roundsLimit || ROUNDS;
        const strikesLimit = state.strikesLimit || STRIKES;

        /* status */
        if (paused) { statusEl.textContent = "Paused"; dotEl.className = "game-status-dot wait"; }
        else if (state.phase === "over") {
            statusEl.textContent = state.result.win ? "You win" : "City failed";
            dotEl.className = state.result.win ? "game-status-dot on" : "game-status-dot";
        } else { statusEl.textContent = "Building"; dotEl.className = "game-status-dot on"; }

        /* HUD */
        $('[data-me-title]').textContent = `Level ${state.levelNum}${state.levelDef && state.levelDef.endless ? "+" : ""} · ${state.levelDef ? state.levelDef.name : "City"}`;
        $('[data-hud="level"]').textContent = String(state.levelNum);
        const ln = $('[data-hud="levelname"]');
        if (ln) ln.textContent = state.levelDef ? state.levelDef.name : "";
        $('[data-hud="money"]').textContent = Math.floor(my.money);
        const netEl = $('[data-hud="net"]'), net = e.income - e.upkeep;
        netEl.textContent = (net >= 0 ? "+" : "−") + Math.abs(net);
        netEl.className = net >= 0 ? "pos" : "neg";
        $('[data-hud="pop"]').textContent = Math.round(my.pop);
        $('[data-hud="target"]').textContent = String(target);
        $('[data-hud="happy"]').textContent = Math.round(my.happy);
        $('[data-hud="round"]').textContent = Math.min(state.round + 1, roundsLimit);
        $('[data-hud="rounds"]').textContent = String(roundsLimit);
        $('[data-hud="strikes"]').hidden = my.strikes === 0;
        $('[data-hud="strikesv"]').textContent = my.strikes;
        const sm = $('[data-hud="strikesmax"]');
        if (sm) sm.textContent = String(strikesLimit);

        /* demand bars */
        for (const [k] of ZONES) {
            $(`[data-dfill="${k}"]`).style.width = e.d[k] + "%";
            $(`[data-dval="${k}"]`).textContent = e.d[k];
        }

        /* palette + controls */
        palEl.querySelectorAll("[data-pick]").forEach((btn) => {
            const t = btn.dataset.pick;
            btn.classList.toggle("on", t === selType && !demolishMode);
            btn.disabled = !playing || (!my.cheatFree && my.money < B[t].cost);
        });
        $('[data-act="pass"]').disabled = !playing;
        const demoBtn = $('[data-act="demolish"]');
        demoBtn.classList.toggle("toggled", demolishMode);
        demoBtn.setAttribute("aria-pressed", String(demolishMode));
        demoBtn.textContent = demolishMode ? "Demolish: on" : "Demolish";
        $('[data-act="pad"]').setAttribute("aria-pressed", String(padOn));
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", state.cheated);
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const plabel = pbtn.querySelector(".gui-btn-label");
            if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        }

        /* cheat toggle labels */
        const flags = { happy: my.cheatHappy, free: my.cheatFree, upkeep: my.cheatUpkeep };
        const labels = { happy: "Max happiness", free: "Free builds", upkeep: "No upkeep" };
        root.querySelectorAll("[data-cheatlabel]").forEach((btn) => {
            const k = btn.dataset.cheatlabel;
            if (k in flags) setToggleLabel(btn, `${labels[k]}: ${flags[k] ? "on" : "off"}`);
            btn.classList.toggle("toggled", flags[k]);
        });

        /* board */
        boardEl.innerHTML = boardSVG(my, true, playing);

        /* overlays — help > cheats > pause > result, mutually suppressing */
        ovHelp.hidden = !helpOpen;
        ovCheats.hidden = !cheatOpen || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatOpen;
        if (state.phase === "over" && !helpOpen && !cheatOpen && !paused) {
            const r = state.result;
            const title = $('[data-over-title]');
            title.textContent = r.win ? "Your city thrives!" : "City report";
            title.className = r.win ? "win" : "lose";
            const why = r.reason === "target" ? `reached ${target} citizens`
                : r.reason === "bankrupt" ? `went bankrupt ${strikesLimit} time${strikesLimit === 1 ? "" : "s"}`
                    : `finished at ${Math.round(my.pop)} citizens after round ${roundsLimit}`;
            $('[data-over-reason]').textContent = r.win
                ? `You ${why}.${state.cheated ? " (cheats were used)" : ""}`
                : `Your city ${why}.${state.cheated ? " (cheats were used)" : ""}`;
            $('[data-over-stats]').textContent =
                `${Math.round(my.pop)}/${target} citizens · ${Math.floor(my.money)} cash · ${Math.round(my.happy)}% happy · ${my.strikes}/${strikesLimit} strikes.`;
            const overLevel = $('[data-over-level]');
            if (overLevel) {
                const nextN = state.levelNum + 1;
                const nextLabel = nextN > 100 ? `Endless ${nextN - 100}` : `Level ${nextN}`;
                overLevel.textContent = r.win
                    ? (state.cheated ? `Level ${state.levelNum} cleared with cheats (progress not saved).` : `Level ${state.levelNum} cleared. ${nextLabel} unlocked.`)
                    : `Level ${state.levelNum} failed. Target: ${target} citizens in ${roundsLimit} rounds.`;
            }
            const nextBtn = ovOver.querySelector('[data-next]');
            if (nextBtn) {
                nextBtn.hidden = !r.win;
                nextBtn.textContent = (state.levelNum >= 100) ? "Next endless" : "Next level";
            }
            ovOver.hidden = false;
        } else ovOver.hidden = true;

        contextualNote();
    }

    /* ---------------- player intents ---------------- */
    function tryBuild(x, y) {
        if (paused || !state || state.phase !== "playing") return;
        const chk = canPlace(state.city, selType, x, y);
        if (!chk.ok) {
            note(chk.reason === "money" ? `Not enough cash for a ${B[selType].label}.`
                : chk.reason === "road" ? "Every building must touch a road."
                    : chk.reason === "water" ? "You can't build on water."
                        : "That plot is occupied.");
            return;
        }
        cursor = { x, y };
        submitAction({ t: "build", b: selType, x, y });
    }
    function tryDemolish(x, y) {
        if (paused || !state || state.phase !== "playing") return;
        const t = state.city.grid[y]?.[x];
        if (!t || t === "water") { note("Nothing to demolish there."); return; }
        cursor = { x, y };
        submitAction({ t: "demolish", x, y });
    }
    function cycleType(dir) {
        const i = TYPES.indexOf(selType);
        selType = TYPES[(i + dir + TYPES.length) % TYPES.length];
        demolishMode = false;
        render();
        note(`${B[selType].label} — cost ${B[selType].cost}.`);
    }
    function moveCursor(dx, dy) {
        cursor = { x: clamp(cursor.x + dx, 0, GRID - 1), y: clamp(cursor.y + dy, 0, GRID - 1) };
        render();
    }

    /* ---------------- overlay / HUD controls ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function togglePause() {
        if (!state || state.phase === "over") return;
        paused = !paused;
        render();
    }
    function restartMatch() { submitAction({ t: "rematch" }); }

    /* ---------------- events ---------------- */
    function handleClick(event) {
        const el = event.target;
        if (!(el instanceof Element)) return;
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-cheats]")) { cheatOpen = !cheatOpen; helpOpen = false; render(); return; }
        if (el.closest("[data-close-cheats]")) { cheatOpen = false; render(); return; }
        if (el.closest("[data-pause]")) { togglePause(); return; }
        if (el.closest("[data-resume]")) { if (paused) togglePause(); return; }
        if (el.closest("[data-next]")) { submitAction({ t: "next" }); return; }
        if (el.closest("[data-restart]")) { restartMatch(); return; }

        const act = el.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "pass") { if (state && state.phase === "playing") submitAction({ t: "pass" }); }
            else if (a === "demolish") { demolishMode = !demolishMode; render(); note(demolishMode ? "Tap a building to demolish it (half refund)." : "Demolish mode off."); }
            else if (a === "pad") { padOn = !padOn; appEl.classList.toggle("touch", padOn); render(); }
            return;
        }
        const pick = el.closest("[data-pick]");
        if (pick) {
            selType = pick.dataset.pick;
            demolishMode = false;
            render();
            note(`${B[selType].label} — cost ${B[selType].cost}${B[selType].cap ? `, houses ${B[selType].cap}` : ""}${B[selType].income ? `, earns up to ${B[selType].income}/round` : ""}.`);
            return;
        }
        const cheat = el.closest("[data-cheat]");
        if (cheat) { submitAction({ t: "cheat", k: cheat.dataset.cheat }); return; }

        const vc = el.closest("[data-vc]");
        if (vc) {
            const v = vc.dataset.vc;
            if (v === "up") moveCursor(0, -1);
            else if (v === "down") moveCursor(0, 1);
            else if (v === "left") moveCursor(-1, 0);
            else if (v === "right") moveCursor(1, 0);
            else if (v === "ok") tryBuild(cursor.x, cursor.y);
            else if (v === "del") tryDemolish(cursor.x, cursor.y);
            else if (v === "cycle") cycleType(1);
            return;
        }
        const cell = el.closest("[data-cell]");
        if (cell && boardEl.contains(cell)) {
            const [x, y] = cell.dataset.cell.split(",").map(Number);
            if (demolishMode) tryDemolish(x, y);
            else tryBuild(x, y);
        }
    }

    function handleContext(event) {
        const cell = event.target instanceof Element ? event.target.closest("[data-cell]") : null;
        if (!cell || !boardEl.contains(cell)) return;
        event.preventDefault();
        const [x, y] = cell.dataset.cell.split(",").map(Number);
        tryDemolish(x, y);
    }

    function handleWheel(event) {
        if (!state || state.phase !== "playing" || helpOpen || cheatOpen || paused) return;
        event.preventDefault();
        cycleType(event.deltaY > 0 ? 1 : -1);
    }

    function handleKey(event) {
        if (destroyed || event.metaKey || event.ctrlKey || event.altKey) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = event.key, code = event.code;

        /* Keyboard priority: help → cheats → pause/Escape → game actions */
        if (code === "KeyH") { toggleHelp(); event.preventDefault(); return; }
        if (code === "KeyC") {
            if (!helpOpen) { cheatOpen = !cheatOpen; render(); }
            event.preventDefault(); return;
        }
        if (code === "KeyP" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else togglePause();
            event.preventDefault(); return;
        }
        if (helpOpen || cheatOpen || paused) return;
        if (!state) return;

        if (code === "KeyR") { restartMatch(); event.preventDefault(); return; }
        if (k === "Enter") {
            event.preventDefault();
            if (state.phase === "over") {
                if (state.result && state.result.win) submitAction({ t: "next" });
                else restartMatch();
            } else tryBuild(cursor.x, cursor.y);
            return;
        }
        if (k === " ") {
            event.preventDefault();
            if (state.phase === "playing") submitAction({ t: "pass" });
            return;
        }
        const moves = {
            ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
            w: [0, -1], W: [0, -1], s: [0, 1], S: [0, 1], a: [-1, 0], A: [-1, 0]
        };
        if (k in moves) { event.preventDefault(); moveCursor(...moves[k]); return; }
        if (k >= "1" && k <= "8") { selType = TYPES[Number(k) - 1]; demolishMode = false; render(); note(`${B[selType].label} — cost ${B[selType].cost}.`); return; }
        if (k === "x" || k === "X" || k === "Delete" || k === "Backspace") { event.preventDefault(); tryDemolish(cursor.x, cursor.y); return; }
        if (k === "d" || k === "D") { demolishMode = !demolishMode; render(); return; }
        if (k === "v" || k === "V") { padOn = !padOn; appEl.classList.toggle("touch", padOn); render(); return; }
        if (k === "q" || k === "Q") { cycleType(-1); return; }
        if (k === "e" || k === "E") { cycleType(1); return; }
    }

    root.addEventListener("click", handleClick);
    boardEl.addEventListener("contextmenu", handleContext);
    boardEl.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("keydown", handleKey);

    /* ---------------- boot ---------------- */
    resetOldProgress();
    progress = loadProgress();
    newMatch(progress.unlocked || 1);
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"mini-city-builder"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("contextmenu", handleContext);
            boardEl.removeEventListener("wheel", handleWheel);
            window.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}