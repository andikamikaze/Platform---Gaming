/*
  rise-of-empires.js — strategy turn-based ala Rise of Kingdoms.
  1. META.id harus sama dengan nama file tanpa .js.
  2. Logika game ada di mount(). State serializable, host-authoritative.
  3. Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.roe-app{--p0:#8b5cf6;--p1:#fb7185;--bg:#0b1020;--panel:#111a30;--line:#ffffff14;--txt:#e5e7eb;--mut:#94a3b8;--gold:#fbbf24;--ok:#34d399;--bad:#f87171;color:var(--txt)}
.roe-app [hidden]{display:none!important}
.roe-app kbd{background:#0b1020;border:1px solid var(--line);border-radius:4px;padding:0 4px;font-size:10px;font-family:inherit}

/* Board layout: board-top overlay sits on top, content clears it */
.game-panel.roe-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:10px;padding-top:56px;border:1px solid var(--gui-line);border-radius:12px;background:#0d1530;overflow:hidden}
.roe-app.game-fill>.game-panel.roe-board{flex:1 1 auto}
.roe-app.game-fill>.game-panel.roe-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(72dvh,640px)}
.roe-main{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:10px;min-height:0;flex:1 1 auto;overflow:auto}
.roe-stage{position:relative;padding:0;overflow:hidden;display:flex;min-height:clamp(320px,52vh,600px);background:#0d1530;border:1px solid var(--line);border-radius:14px}
.roe-view{flex:1;display:flex;min-width:0}
.roe-view svg{width:100%;height:100%;display:block;touch-action:manipulation}
.roe-node{cursor:pointer}
.roe-node:hover .roe-hit{stroke:#fbbf24;stroke-width:1.5}
.roe-slot{cursor:pointer}

/* Sheet inside board, above content but below modals */
.roe-sheet{position:absolute;left:0;right:0;bottom:0;background:#0e1630f2;border-top:1px solid #ffffff22;padding:10px 12px;max-height:72%;overflow:auto;backdrop-filter:blur(4px);z-index:2}
.roe-sheet h3{margin:0 0 4px;font-size:13px;color:var(--txt)}
.roe-sheet .info{font-size:11.5px;color:var(--mut);line-height:1.5;margin:4px 0}
.roe-row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}
.roe-btn{border:1px solid var(--line);background:#182148;color:var(--txt);border-radius:10px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;font:inherit}
.roe-btn.primary{background:var(--ok);border-color:transparent;color:#052e22}
.roe-btn.on{border-color:var(--gold);background:#2a2f52}
.roe-btn:disabled,.roe-mini:disabled{opacity:.38;cursor:default}
.roe-bgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:6px;margin-top:8px}
.roe-bgrid button{text-align:left;border:1px solid var(--line);background:#131d3d;color:var(--txt);border-radius:10px;padding:7px 9px;font-size:11.5px;font-weight:700;cursor:pointer;font:inherit}
.roe-bgrid button small{display:block;color:var(--gold);font-weight:600;font-size:10px;margin-top:2px}
.roe-bgrid button:disabled{opacity:.38;cursor:default}

/* Side panel */
.roe-side{display:flex;flex-direction:column;gap:8px;min-height:0;overflow:auto}
.roe-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.roe-card h3{margin:0 0 6px;font-size:10.5px;text-transform:uppercase;letter-spacing:.6px;color:var(--mut)}
.roe-trow{display:flex;align-items:center;gap:6px;padding:2px 0;font-size:12px}
.roe-trow .nm{flex:1;min-width:0}
.roe-trow .nm b{color:var(--txt)}
.roe-trow small{color:var(--mut);font-size:10px}
.roe-mini{border:1px solid var(--line);background:#182148;color:var(--txt);border-radius:7px;padding:3px 7px;font-size:10.5px;font-weight:700;cursor:pointer;font:inherit}
.roe-mrow{display:flex;justify-content:space-between;gap:6px;font-size:11.5px;padding:2px 0;align-items:center}
.roe-log{font-size:11px;color:var(--mut);line-height:1.5;max-height:180px;overflow:auto}
.roe-log b{color:var(--txt);font-weight:600}
.roe-log .r{color:var(--gold);font-weight:700;margin-right:4px}

/* Note bar */
.roe-note{font-size:11.5px;color:var(--mut);padding:4px 2px 0;min-height:20px}

/* HUD chips in board-top */
.roe-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.roe-chip{display:inline-flex;align-items:center;gap:6px;background:color-mix(in srgb,var(--panel) 92%,transparent);border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:12px;white-space:nowrap;color:var(--mut);box-shadow:0 1px 2px rgba(0,0,0,.04)}
.roe-chip i{width:8px;height:8px;border-radius:50%;flex:0 0 auto;display:inline-block}
.roe-chip b{font-weight:700;color:var(--txt)}
.roe-chip small{color:var(--mut);font-size:10px}
.roe-res-compact{display:none}
.game-status .game-status-dot{background:#64748b;width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.roe-app.myturn .game-status .game-status-dot{background:var(--ok);box-shadow:0 0 8px var(--ok)}
.roe-app.wait .game-status .game-status-dot{background:var(--gold);animation:roe-blink 1s infinite}

/* End turn button emphasis */
.roe-board [data-act="end"]{background:var(--ok);border-color:var(--ok);color:#052e22}
.roe-board [data-act="end"]:hover:not(:disabled){opacity:.92;color:#052e22}
.roe-board [data-act="end"]:disabled{opacity:.38}

/* Surrender armed */
.roe-board [data-act="surrender"].armed{background:#7f1d1d;border-color:var(--bad);color:#fecaca}

/* Custom pad */
.roe-app .gui-pad.custom-pad{display:none;margin-top:10px;justify-content:space-between;align-items:flex-end;gap:12px;user-select:none}
.roe-app .gui-pad.custom-pad .gui-key{min-width:46px;min-height:44px;border:1px solid #ffffff2a;border-radius:12px;background:#131d3dcc;color:var(--txt);font-size:15px;font-weight:700;display:grid;place-items:center;touch-action:none;cursor:pointer}
.roe-app .gui-pad.custom-pad .gui-key:active,.roe-app .gui-pad.custom-pad .gui-key.on{background:#065f46dd;border-color:var(--ok)}
.roe-app.pad-on .gui-pad.custom-pad{display:grid;grid-template-columns:repeat(3,46px) 1fr 56px 56px;grid-template-rows:repeat(3,46px);gap:4px;align-items:end}
.roe-app.pad-on .gui-pad.custom-pad > span{display:none}
.roe-app.pad-on .gui-pad.custom-pad [data-k="up"]{grid-column:2;grid-row:1}
.roe-app.pad-on .gui-pad.custom-pad [data-k="left"]{grid-column:1;grid-row:2}
.roe-app.pad-on .gui-pad.custom-pad [data-k="right"]{grid-column:3;grid-row:2}
.roe-app.pad-on .gui-pad.custom-pad [data-k="down"]{grid-column:2;grid-row:3}
.roe-app.pad-on .gui-pad.custom-pad [data-k="b"]{grid-column:5;grid-row:2/4;width:56px;height:56px;border-radius:50%;align-self:end}
.roe-app.pad-on .gui-pad.custom-pad [data-k="a"]{grid-column:6;grid-row:2/4;width:56px;height:56px;border-radius:50%;align-self:end;background:#065f46dd}
@media(pointer:coarse){.roe-app .gui-pad.custom-pad{display:grid;grid-template-columns:repeat(3,46px) 1fr 56px 56px;grid-template-rows:repeat(3,46px);gap:4px;align-items:end}.roe-app .gui-pad.custom-pad > span{display:none}.roe-app .gui-pad.custom-pad [data-k="up"]{grid-column:2;grid-row:1}.roe-app .gui-pad.custom-pad [data-k="left"]{grid-column:1;grid-row:2}.roe-app .gui-pad.custom-pad [data-k="right"]{grid-column:3;grid-row:2}.roe-app .gui-pad.custom-pad [data-k="down"]{grid-column:2;grid-row:3}.roe-app .gui-pad.custom-pad [data-k="b"]{grid-column:5;grid-row:2/4;width:56px;height:56px;border-radius:50%;align-self:end}.roe-app .gui-pad.custom-pad [data-k="a"]{grid-column:6;grid-row:2/4;width:56px;height:56px;border-radius:50%;align-self:end;background:#065f46dd}}

.roe-endtitle.win{color:var(--ok)} .roe-endtitle.lose{color:var(--bad)}
@keyframes roe-blink{50%{opacity:.3}}
@keyframes roe-dash{to{stroke-dashoffset:-16}}
.roe-route{animation:roe-dash 1.2s linear infinite}

@media(max-width:900px){
  .roe-main{grid-template-columns:1fr}
  .roe-side{max-height:210px}
  .roe-stage{min-height:clamp(280px,48vh,480px)}
}
@media(max-width:640px){
  .game-panel.roe-board{padding:8px;padding-top:72px}
  .roe-chips .roe-chip{padding:3px 7px;font-size:10px}
  .roe-res-compact{display:inline-flex}
  .roe-chips .roe-chip[data-hud="food"],.roe-chips .roe-chip[data-hud="wood"],.roe-chips .roe-chip[data-hud="stone"],.roe-chips .roe-chip[data-hud="gold"]{display:none}
}
`;

export const META = {
    id: "rise-of-empires",
    name: "Rise of Empires",
    category: "strategy",
    catLabel: "Strategy",
    desc: "Bangun kota, latih pasukan, kuasai peta, dan ratakan kota lawan. Giliran demi giliran.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 42V18h4v-6h4v6h4v-6h4v6h4v-6h4v6h4V42"/><path d="M6 42h38"/><path d="M23 42v-8h6v8"/><path d="M40 18V7"/><path d="M40 7l6 2-6 2z"/></svg>',
    bg: ["#7c3aed", "#2e1065"],
    bestKey: "riseOfEmpiresWins",
};

/* ============================ PURE RULES ============================ */

const COLS = 15, ROWS = 11, CELL = 48;
const MAPW = COLS * CELL, MAPH = ROWS * CELL;
const SPEED = 4;              // sel per giliran (march cepat, tidak ribet)
const CITY_HP = 100;
const BATCH = 5;
const MAX_MARCH = 3;
const MAX_LV = 5;
const BOT_CAP = 140;          // batas pasukan bot => game selalu bisa dimenangkan
const RESPAWN = 12;           // camp barbar respawn setelah N ronde
const KINDS = ["inf", "cav", "arc", "sie"];
const RESK = ["food", "wood", "stone", "gold"];

const TROOPS = {
    inf: { label: "Infanteri", atk: 10, def: 12, counters: "cav" },
    cav: { label: "Kavaleri", atk: 13, def: 8, counters: "arc" },
    arc: { label: "Pemanah", atk: 12, def: 6, counters: "inf" },
    sie: { label: "Siege", atk: 30, def: 4, counters: "" },
};
const TRAIN_COST = {
    inf: { food: 60, wood: 30, stone: 0 },
    cav: { food: 80, wood: 45, stone: 0 },
    arc: { food: 55, wood: 55, stone: 0 },
    sie: { food: 40, wood: 70, stone: 40 },
};
const BUILD = {
    tc: { label: "Town Center", cost: { food: 120, wood: 120, stone: 120 }, desc: "+6 emas/giliran per level, membuka level bangunan lain, +15 pertahanan kota per level." },
    farm: { label: "Farm", cost: { food: 70, wood: 50, stone: 0 }, desc: "+30 makanan per giliran per level." },
    lumber: { label: "Lumber Mill", cost: { food: 50, wood: 70, stone: 0 }, desc: "+30 kayu per giliran per level." },
    quarry: { label: "Quarry", cost: { food: 50, wood: 60, stone: 20 }, desc: "+25 batu per giliran per level." },
    goldmine: { label: "Gold Mine", cost: { food: 70, wood: 70, stone: 50 }, desc: "+12 emas per giliran per level." },
    barracks: { label: "Barracks", cost: { food: 90, wood: 110, stone: 60 }, desc: "Melatih pasukan instan. Diskon 8%/level. Siege terbuka di level 2." },
    hospital: { label: "Hospital", cost: { food: 80, wood: 80, stone: 50 }, desc: "Menampung 25 pasukan luka/level, menyembuhkan 6/giliran/level (2 makanan per pasukan)." },
    warehouse: { label: "Warehouse", cost: { food: 60, wood: 90, stone: 30 }, desc: "+500 kapasitas gudang per level." },
    wall: { label: "Wall", cost: { food: 40, wood: 70, stone: 110 }, desc: "+40 pertahanan kota per level." },
};
const BUILD_MENU = ["farm", "lumber", "quarry", "goldmine", "barracks", "hospital", "warehouse", "wall"];
const GARRISON = {
    1: { inf: 6, cav: 3, arc: 0, sie: 0 },
    2: { inf: 10, cav: 6, arc: 5, sie: 0 },
    3: { inf: 16, cav: 10, arc: 8, sie: 2 },
};
const RES_OF = { farm: "food", forest: "wood", quarry: "stone", gold: "gold" };
const NODE_LABEL = { farm: "Ladang", forest: "Hutan", quarry: "Tambang Batu", gold: "Urat Emas", camp: "Camp Barbar", city: "Kota" };
const START_RES = { food: 400, wood: 400, stone: 200, gold: 50 };
const P_COLOR = ["#8b5cf6", "#fb7185"];
const P_NAME_COLOR = ["Ungu", "Merah"];

/* ============================ CAMPAIGN LEVELS (100 handcrafted) ============================ */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "riseOfEmpiresCampaign_v1";
const PROGRESS_SCHEMA = 1;
const LEVELS = [
  {id:1,name:"Perkemahan Pertama",seed:1361,briefing:"Kuasai sumber daya sekitar dan hancurkan kota musuh.",pRes:{food:520,wood:520,stone:280,gold:90},eRes:{food:220,wood:220,stone:100,gold:20},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:4,cav:2,arc:2,sie:0},pHP:100,eHP:80,botCap:30,botAggro:0.75,botPassive:true,first:"player",pSlots:["farm","lumber","barracks",null,null,null,null,null]},
  {id:2,name:"Ladang Terbuka",seed:1722,briefing:"Bangun ekonomi lalu kirim serangan pertama.",pRes:{food:518,wood:518,stone:279,gold:90},eRes:{food:223,wood:223,stone:102,gold:21},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:4,cav:2,arc:2,sie:0},pHP:100,eHP:81,botCap:32,botAggro:0.76,botPassive:true,first:"coin",pSlots:["farm","lumber",null,null,null,null,null,null]},
  {id:3,name:"Hutan Pagar",seed:2083,briefing:"Amankan hutan dan batu sebelum musuh menguat.",pRes:{food:516,wood:516,stone:278,gold:89},eRes:{food:226,wood:226,stone:104,gold:22},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:4,cav:2,arc:2,sie:0},pHP:100,eHP:81,botCap:33,botAggro:0.77,botPassive:false,first:"coin"},
  {id:4,name:"Tambang Awal",seed:2444,briefing:"Gunakan ladang dekat untuk mempercepat latihan.",pRes:{food:515,wood:515,stone:276,gold:89},eRes:{food:228,wood:228,stone:107,gold:24},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:5,cav:2,arc:2,sie:0},pHP:100,eHP:82,botCap:35,botAggro:0.78,botPassive:false,first:"coin"},
  {id:5,name:"Emas Kecil",seed:1750,briefing:"Rebut emas awal untuk unggul ekonomi.",pRes:{food:513,wood:513,stone:275,gold:89},eRes:{food:231,wood:231,stone:109,gold:25},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:5,cav:3,arc:3,sie:0},pHP:100,eHP:83,botCap:37,botAggro:0.78,botPassive:false,first:"coin"},
  {id:6,name:"Patroli Pagi",seed:2111,briefing:"Bot masih lambat - manfaatkan waktu membangun.",pRes:{food:511,wood:511,stone:274,gold:88},eRes:{food:234,wood:234,stone:111,gold:26},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:5,cav:3,arc:3,sie:0},pHP:100,eHP:84,botCap:39,botAggro:0.79,botPassive:false,first:"coin"},
  {id:7,name:"Jembatan Kayu",seed:2101,briefing:"Kirim pasukan kecil untuk mengumpulkan lalu serang camp.",pRes:{food:509,wood:509,stone:273,gold:88},eRes:{food:237,wood:237,stone:113,gold:27},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:5,cav:3,arc:3,sie:0},pHP:100,eHP:84,botCap:40,botAggro:0.8,botPassive:false,first:"coin"},
  {id:8,name:"Bukit Batu",seed:2462,briefing:"Naikkan barracks dan latih pasukan campuran.",pRes:{food:507,wood:507,stone:272,gold:88},eRes:{food:240,wood:240,stone:116,gold:28},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:6,cav:3,arc:3,sie:0},pHP:100,eHP:85,botCap:42,botAggro:0.81,botPassive:false,first:"coin"},
  {id:9,name:"Sungai Dangkal",seed:2823,briefing:"Pertahankan kota sambil membuka peta.",pRes:{food:505,wood:505,stone:270,gold:88},eRes:{food:243,wood:243,stone:118,gold:30},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:6,cav:3,arc:3,sie:0},pHP:100,eHP:86,botCap:44,botAggro:0.82,botPassive:false,first:"coin"},
  {id:10,name:"Gerbang Kayu",seed:2129,briefing:"Serangan terarah akan meruntuhkan gerbang kayu.",pRes:{food:504,wood:504,stone:269,gold:87},eRes:{food:245,wood:245,stone:120,gold:31},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:6,cav:3,arc:3,sie:0},pHP:100,eHP:86,botCap:45,botAggro:0.83,botPassive:false,first:"enemy"},
  {id:11,name:"Penjaga Utara",seed:2490,briefing:"Musuh mulai melatih pasukan lebih rutin.",pRes:{food:502,wood:502,stone:268,gold:87},eRes:{food:248,wood:248,stone:122,gold:32},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:6,cav:3,arc:3,sie:0},pHP:100,eHP:87,botCap:47,botAggro:0.84,botPassive:false,first:"coin"},
  {id:12,name:"Rawa Kabut",seed:2851,briefing:"Jaga jarak, kumpulkan sumber daya, lalu tekan.",pRes:{food:500,wood:500,stone:267,gold:87},eRes:{food:251,wood:251,stone:124,gold:33},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:6,cav:4,arc:4,sie:0},pHP:100,eHP:88,botCap:49,botAggro:0.84,botPassive:false,first:"coin"},
  {id:13,name:"Lembah Gandum",seed:3212,briefing:"Ekonomi kuat adalah kunci kemenangan.",pRes:{food:498,wood:498,stone:265,gold:86},eRes:{food:254,wood:254,stone:127,gold:35},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:7,cav:4,arc:4,sie:0},pHP:100,eHP:88,botCap:51,botAggro:0.85,botPassive:false,first:"coin"},
  {id:14,name:"Tebing Abu",seed:3202,briefing:"Musuh punya lebih banyak batu - waspadai tembok.",pRes:{food:496,wood:496,stone:264,gold:86},eRes:{food:257,wood:257,stone:129,gold:36},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:7,cav:4,arc:4,sie:0},pHP:100,eHP:89,botCap:52,botAggro:0.86,botPassive:false,first:"coin"},
  {id:15,name:"Pos Emas",seed:2508,briefing:"Rebut node emas untuk mempercepat upgrade.",pRes:{food:495,wood:495,stone:263,gold:86},eRes:{food:260,wood:260,stone:131,gold:37},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:7,cav:4,arc:4,sie:0},pHP:100,eHP:90,botCap:54,botAggro:0.87,botPassive:false,first:"coin"},
  {id:16,name:"Serangan Fajar",seed:2869,briefing:"Serang cepat sebelum bot menumpuk pasukan.",pRes:{food:493,wood:493,stone:262,gold:85},eRes:{food:262,wood:262,stone:133,gold:38},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:7,cav:4,arc:4,sie:0},pHP:100,eHP:91,botCap:56,botAggro:0.88,botPassive:false,first:"coin"},
  {id:17,name:"Jalur Kavaleri",seed:3230,briefing:"Campur kavaleri dan pemanah untuk counter.",pRes:{food:491,wood:491,stone:261,gold:85},eRes:{food:265,wood:265,stone:136,gold:39},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:8,cav:4,arc:4,sie:0},pHP:100,eHP:91,botCap:57,botAggro:0.89,botPassive:false,first:"coin"},
  {id:18,name:"Benteng Pasir",seed:3591,briefing:"Kota musuh lebih siap; bawa pasukan cukup.",pRes:{food:489,wood:489,stone:259,gold:85},eRes:{food:268,wood:268,stone:138,gold:41},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:8,cav:4,arc:4,sie:0},pHP:100,eHP:92,botCap:59,botAggro:0.9,botPassive:false,first:"coin"},
  {id:19,name:"Hutan Lebat",seed:3952,briefing:"Medan luas - manfaatkan march paralel.",pRes:{food:487,wood:487,stone:258,gold:85},eRes:{food:271,wood:271,stone:140,gold:42},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:8,cav:5,arc:5,sie:0},pHP:100,eHP:93,botCap:61,botAggro:0.9,botPassive:false,first:"coin"},
  {id:20,name:"Tambang Tua",seed:3258,briefing:"Tambang tua memberi sumber daya besar, rebut cepat.",pRes:{food:485,wood:485,stone:257,gold:84},eRes:{food:274,wood:274,stone:142,gold:43},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:8,cav:5,arc:5,sie:0},pHP:100,eHP:93,botCap:63,botAggro:0.91,botPassive:false,first:"enemy"},
  {id:21,name:"Pagar Besi",seed:3248,briefing:"Musuh mulai agresif. Siapkan pertahanan.",pRes:{food:484,wood:484,stone:256,gold:84},eRes:{food:277,wood:277,stone:144,gold:44},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:8,cav:5,arc:5,sie:0},pHP:100,eHP:94,botCap:64,botAggro:0.92,botPassive:false,first:"coin"},
  {id:22,name:"Perbukitan",seed:3609,briefing:"Gunakan siege saat menyerang kota.",pRes:{food:482,wood:482,stone:255,gold:84},eRes:{food:279,wood:279,stone:147,gold:45},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:9,cav:5,arc:5,sie:1},pHP:100,eHP:95,botCap:66,botAggro:0.93,botPassive:false,first:"coin"},
  {id:23,name:"Rute Karavan",seed:3970,briefing:"Karavan musuh kuat di ekonomi - tekan lebih awal.",pRes:{food:480,wood:480,stone:253,gold:83},eRes:{food:282,wood:282,stone:149,gold:47},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:9,cav:5,arc:5,sie:1},pHP:100,eHP:96,botCap:68,botAggro:0.94,botPassive:false,first:"coin"},
  {id:24,name:"Garnisun Kecil",seed:4331,briefing:"Garnisun musuh lebih besar dari sebelumnya.",pRes:{food:478,wood:478,stone:252,gold:83},eRes:{food:285,wood:285,stone:151,gold:48},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:9,cav:5,arc:5,sie:1},pHP:100,eHP:96,botCap:69,botAggro:0.95,botPassive:false,first:"coin"},
  {id:25,name:"Benteng Merah",seed:3637,briefing:"Benteng merah butuh pasukan campuran.",pRes:{food:476,wood:476,stone:251,gold:83},eRes:{food:288,wood:288,stone:153,gold:49},pArmy:{inf:10,cav:5,arc:5,sie:0},eArmy:{inf:9,cav:5,arc:5,sie:1},pHP:100,eHP:97,botCap:71,botAggro:0.96,botPassive:false,first:"coin"},
  {id:26,name:"Padang Angin",seed:3998,briefing:"Cuaca buruk di padang - rencanakan march dengan baik.",pRes:{food:475,wood:475,stone:250,gold:82},eRes:{food:291,wood:291,stone:156,gold:50},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:10,cav:6,arc:6,sie:1},pHP:100,eHP:98,botCap:73,botAggro:0.96,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:27,name:"Dermaga Batu",seed:4359,briefing:"Dermaga batu dijaga ketat.",pRes:{food:473,wood:473,stone:248,gold:82},eRes:{food:294,wood:294,stone:158,gold:52},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:10,cav:6,arc:6,sie:1},pHP:100,eHP:98,botCap:75,botAggro:0.97,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:28,name:"Hutan Pinus",seed:4349,briefing:"Musuh punya pasukan awal lebih banyak.",pRes:{food:471,wood:471,stone:247,gold:82},eRes:{food:296,wood:296,stone:160,gold:53},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:10,cav:6,arc:6,sie:1},pHP:100,eHP:99,botCap:76,botAggro:0.98,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:29,name:"Lereng Emas",seed:4710,briefing:"Emas jadi rebutan utama level ini.",pRes:{food:469,wood:469,stone:246,gold:82},eRes:{food:299,wood:299,stone:162,gold:54},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:10,cav:6,arc:6,sie:1},pHP:100,eHP:100,botCap:78,botAggro:0.99,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:30,name:"Menara Jaga",seed:4016,briefing:"Menara jaga musuh memperlambat seranganmu.",pRes:{food:467,wood:467,stone:245,gold:81},eRes:{food:302,wood:302,stone:164,gold:55},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:10,cav:6,arc:6,sie:1},pHP:100,eHP:101,botCap:80,botAggro:1,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:31,name:"Badai Pasir",seed:4377,briefing:"Badai pasir: sumber daya awal lebih ketat.",pRes:{food:465,wood:465,stone:244,gold:81},eRes:{food:305,wood:305,stone:167,gold:56},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:11,cav:6,arc:6,sie:1},pHP:100,eHP:101,botCap:82,botAggro:1.01,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:32,name:"Jalur Gunung",seed:4738,briefing:"Jalur gunung memaksa march lebih panjang.",pRes:{food:464,wood:464,stone:242,gold:81},eRes:{food:308,wood:308,stone:169,gold:58},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:11,cav:6,arc:6,sie:1},pHP:100,eHP:102,botCap:83,botAggro:1.02,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:33,name:"Rawa Gelap",seed:5099,briefing:"Rawa gelap menyembunyikan ancaman camp kuat.",pRes:{food:462,wood:462,stone:241,gold:80},eRes:{food:311,wood:311,stone:171,gold:59},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:11,cav:7,arc:7,sie:1},pHP:100,eHP:103,botCap:85,botAggro:1.02,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:34,name:"Benteng Ganda",seed:5460,briefing:"Musuh punya dua jalur serangan.",pRes:{food:460,wood:460,stone:240,gold:80},eRes:{food:313,wood:313,stone:173,gold:60},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:11,cav:7,arc:7,sie:2},pHP:100,eHP:103,botCap:87,botAggro:1.03,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:35,name:"Gerbang Batu",seed:4395,briefing:"Gerbang batu butuh siege yang matang.",pRes:{food:458,wood:458,stone:239,gold:80},eRes:{food:316,wood:316,stone:176,gold:61},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:12,cav:7,arc:7,sie:2},pHP:100,eHP:104,botCap:88,botAggro:1.04,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:36,name:"Pasukan Bayaran",seed:4756,briefing:"Pasukan bayaran musuh lebih kuat.",pRes:{food:456,wood:456,stone:238,gold:79},eRes:{food:319,wood:319,stone:178,gold:62},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:12,cav:7,arc:7,sie:2},pHP:100,eHP:105,botCap:90,botAggro:1.05,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:37,name:"Lembah Besi",seed:5117,briefing:"Lembah besi kaya batu - rebut untuk tembok.",pRes:{food:455,wood:455,stone:236,gold:79},eRes:{food:322,wood:322,stone:180,gold:64},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:12,cav:7,arc:7,sie:2},pHP:100,eHP:105,botCap:92,botAggro:1.06,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:38,name:"Kota Tua",seed:5478,briefing:"Kota tua musuh punya HP lebih tinggi.",pRes:{food:453,wood:453,stone:235,gold:79},eRes:{food:325,wood:325,stone:182,gold:65},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:12,cav:7,arc:7,sie:2},pHP:100,eHP:106,botCap:94,botAggro:1.07,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:39,name:"Puncak Kabut",seed:5839,briefing:"Kabut tebal: main aman dan kumpulkan intel lewat serangan kecil.",pRes:{food:451,wood:451,stone:234,gold:78},eRes:{food:327,wood:327,stone:184,gold:66},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:12,cav:7,arc:7,sie:2},pHP:100,eHP:107,botCap:95,botAggro:1.08,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:40,name:"Ladang Luas",seed:5145,briefing:"Ladang luas memberi keuntungan ekonomi jika kamu cepat.",pRes:{food:449,wood:449,stone:233,gold:78},eRes:{food:330,wood:330,stone:187,gold:67},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:13,cav:8,arc:8,sie:2},pHP:100,eHP:108,botCap:97,botAggro:1.08,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:41,name:"Serbu Cepat",seed:5506,briefing:"Bot akan menyerang lebih cepat dari biasa.",pRes:{food:447,wood:447,stone:232,gold:78},eRes:{food:333,wood:333,stone:189,gold:68},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:13,cav:8,arc:8,sie:2},pHP:100,eHP:108,botCap:99,botAggro:1.09,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:42,name:"Pertahanan Kuat",seed:5496,briefing:"Pertahanan musuh diperkuat sejak awal.",pRes:{food:445,wood:445,stone:230,gold:78},eRes:{food:336,wood:336,stone:191,gold:70},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:13,cav:8,arc:8,sie:2},pHP:100,eHP:109,botCap:100,botAggro:1.1,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:43,name:"Tambang Dalam",seed:5857,briefing:"Tambang dalam diperebutkan - jangan terlambat.",pRes:{food:444,wood:444,stone:229,gold:77},eRes:{food:339,wood:339,stone:193,gold:71},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:13,cav:8,arc:8,sie:2},pHP:100,eHP:110,botCap:102,botAggro:1.11,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:44,name:"Hutan Terlarang",seed:6218,briefing:"Hutan terlarang penuh camp berbahaya.",pRes:{food:442,wood:442,stone:228,gold:77},eRes:{food:342,wood:342,stone:196,gold:72},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:14,cav:8,arc:8,sie:2},pHP:100,eHP:110,botCap:104,botAggro:1.12,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:45,name:"Benteng Sungai",seed:5524,briefing:"Benteng sungai punya garnisun besar.",pRes:{food:440,wood:440,stone:227,gold:77},eRes:{food:344,wood:344,stone:198,gold:73},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:14,cav:8,arc:8,sie:2},pHP:100,eHP:111,botCap:106,botAggro:1.13,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:46,name:"Pengepungan",seed:5885,briefing:"Pengepungan butuh persiapan logistik.",pRes:{food:438,wood:438,stone:225,gold:76},eRes:{food:347,wood:347,stone:200,gold:75},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:14,cav:8,arc:8,sie:2},pHP:100,eHP:112,botCap:107,botAggro:1.14,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:47,name:"Jalur Emas",seed:6246,briefing:"Jalur emas menentukan pemenang level ini.",pRes:{food:436,wood:436,stone:224,gold:76},eRes:{food:350,wood:350,stone:202,gold:76},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:14,cav:9,arc:9,sie:3},pHP:100,eHP:113,botCap:109,botAggro:1.14,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:48,name:"Dataran Tinggi",seed:6607,briefing:"Dataran tinggi memberi posisi strategis.",pRes:{food:435,wood:435,stone:223,gold:76},eRes:{food:353,wood:353,stone:204,gold:77},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:14,cav:9,arc:9,sie:3},pHP:100,eHP:113,botCap:111,botAggro:1.15,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:49,name:"Kubu Selatan",seed:6597,briefing:"Kubu selatan punya pasukan awal kuat.",pRes:{food:433,wood:433,stone:222,gold:75},eRes:{food:356,wood:356,stone:207,gold:78},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:15,cav:9,arc:9,sie:3},pHP:100,eHP:114,botCap:112,botAggro:1.16,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks",null,"hospital",null,null,null]},
  {id:50,name:"Benteng Baja",seed:5903,briefing:"Benteng baja membutuhkan siege berulang.",pRes:{food:431,wood:431,stone:221,gold:75},eRes:{food:359,wood:359,stone:209,gold:79},pArmy:{inf:9,cav:5,arc:5,sie:0},eArmy:{inf:15,cav:9,arc:9,sie:3},pHP:100,eHP:115,botCap:114,botAggro:1.17,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:51,name:"Armada Darat",seed:6264,briefing:"Armada darat musuh menyerang dalam gelombang.",pRes:{food:429,wood:429,stone:219,gold:75},eRes:{food:361,wood:361,stone:211,gold:81},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:15,cav:9,arc:9,sie:3},pHP:100,eHP:115,botCap:116,botAggro:1.18,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:52,name:"Badai Panah",seed:6625,briefing:"Pemanah musuh dominan - kirim infanteri.",pRes:{food:427,wood:427,stone:218,gold:75},eRes:{food:364,wood:364,stone:213,gold:82},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:15,cav:9,arc:9,sie:3},pHP:100,eHP:116,botCap:118,botAggro:1.19,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:53,name:"Dinding Tebal",seed:6986,briefing:"Dinding musuh tebal; siapkan siege ekstra.",pRes:{food:425,wood:425,stone:217,gold:74},eRes:{food:367,wood:367,stone:216,gold:83},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:16,cav:9,arc:9,sie:3},pHP:100,eHP:117,botCap:119,botAggro:1.2,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:54,name:"Lembah Perang",seed:7347,briefing:"Lembah perang penuh pertempuran kecil.",pRes:{food:424,wood:424,stone:216,gold:74},eRes:{food:370,wood:370,stone:218,gold:84},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:16,cav:9,arc:9,sie:3},pHP:100,eHP:117,botCap:121,botAggro:1.21,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:55,name:"Kota Baja",seed:6653,briefing:"Kota baja musuh sangat tangguh.",pRes:{food:422,wood:422,stone:215,gold:74},eRes:{food:373,wood:373,stone:220,gold:85},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:16,cav:10,arc:10,sie:3},pHP:100,eHP:118,botCap:123,botAggro:1.21,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:56,name:"Serangan Malam",seed:6643,briefing:"Serangan malam: bot lebih agresif.",pRes:{food:420,wood:420,stone:213,gold:73},eRes:{food:376,wood:376,stone:222,gold:87},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:16,cav:10,arc:10,sie:3},pHP:100,eHP:119,botCap:124,botAggro:1.22,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:57,name:"Bukit Berdarah",seed:7004,briefing:"Bukit berdarah - ekspektasi korban tinggi.",pRes:{food:418,wood:418,stone:212,gold:73},eRes:{food:378,wood:378,stone:224,gold:88},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:16,cav:10,arc:10,sie:3},pHP:100,eHP:120,botCap:126,botAggro:1.23,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:58,name:"Jalur Pasokan",seed:7365,briefing:"Jalur pasokan musuh kuat; putus dengan tekanan.",pRes:{food:416,wood:416,stone:211,gold:73},eRes:{food:381,wood:381,stone:227,gold:89},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:17,cav:10,arc:10,sie:3},pHP:100,eHP:120,botCap:128,botAggro:1.24,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:59,name:"Benteng Api",seed:7726,briefing:"Benteng api menyerang lebih awal.",pRes:{food:415,wood:415,stone:210,gold:72},eRes:{food:384,wood:384,stone:229,gold:90},pArmy:{inf:9,cav:4,arc:4,sie:0},eArmy:{inf:17,cav:10,arc:10,sie:4},pHP:100,eHP:121,botCap:130,botAggro:1.25,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:60,name:"Garnisun Besar",seed:7032,briefing:"Garnisun besar menunggu di kota musuh.",pRes:{food:413,wood:413,stone:208,gold:72},eRes:{food:387,wood:387,stone:231,gold:92},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:17,cav:10,arc:10,sie:4},pHP:100,eHP:122,botCap:131,botAggro:1.26,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:61,name:"Raja Bukit",seed:7393,briefing:"Raja bukit menguasai tengah peta.",pRes:{food:411,wood:411,stone:207,gold:72},eRes:{food:390,wood:390,stone:233,gold:93},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:17,cav:10,arc:10,sie:4},pHP:100,eHP:122,botCap:133,botAggro:1.27,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:62,name:"Pagar Baja",seed:7754,briefing:"Pagar baja musuh naik cepat.",pRes:{food:409,wood:409,stone:206,gold:72},eRes:{food:393,wood:393,stone:236,gold:94},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:18,cav:11,arc:11,sie:4},pHP:100,eHP:123,botCap:135,botAggro:1.27,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:63,name:"Hutan Hitam",seed:7744,briefing:"Hutan hitam menyulitkan ekonomi.",pRes:{food:407,wood:407,stone:205,gold:71},eRes:{food:395,wood:395,stone:238,gold:95},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:18,cav:11,arc:11,sie:4},pHP:100,eHP:124,botCap:136,botAggro:1.28,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:64,name:"Tambang Emas",seed:8105,briefing:"Tambang emas musuh memberi keunggulan besar.",pRes:{food:405,wood:405,stone:204,gold:71},eRes:{food:398,wood:398,stone:240,gold:96},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:18,cav:11,arc:11,sie:4},pHP:100,eHP:125,botCap:138,botAggro:1.29,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:65,name:"Benteng Utara",seed:7411,briefing:"Benteng utara adalah target utama.",pRes:{food:404,wood:404,stone:202,gold:71},eRes:{food:401,wood:401,stone:242,gold:98},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:18,cav:11,arc:11,sie:4},pHP:100,eHP:125,botCap:140,botAggro:1.3,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:66,name:"Gelombang Besi",seed:7772,briefing:"Gelombang besi musuh datang bertubi-tubi.",pRes:{food:402,wood:402,stone:201,gold:70},eRes:{food:404,wood:404,stone:244,gold:99},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:18,cav:11,arc:11,sie:4},pHP:100,eHP:126,botCap:142,botAggro:1.31,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:67,name:"Pengepung Tangguh",seed:8133,briefing:"Pengepung musuh membawa siege lebih awal.",pRes:{food:400,wood:400,stone:200,gold:70},eRes:{food:407,wood:407,stone:247,gold:100},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:19,cav:11,arc:11,sie:4},pHP:100,eHP:127,botCap:143,botAggro:1.32,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:68,name:"Lembah Api",seed:8494,briefing:"Lembah api memaksa pertempuran sengit.",pRes:{food:398,wood:398,stone:199,gold:70},eRes:{food:409,wood:409,stone:249,gold:101},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:19,cav:11,arc:11,sie:4},pHP:100,eHP:127,botCap:145,botAggro:1.33,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:69,name:"Kota Benteng",seed:8855,briefing:"Kota benteng musuh punya HP tinggi.",pRes:{food:396,wood:396,stone:198,gold:69},eRes:{food:412,wood:412,stone:251,gold:102},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:19,cav:12,arc:12,sie:4},pHP:100,eHP:128,botCap:147,botAggro:1.33,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:70,name:"Menara Ganda",seed:7790,briefing:"Menara ganda menjaga pendekatan kota.",pRes:{food:395,wood:395,stone:196,gold:69},eRes:{food:415,wood:415,stone:253,gold:104},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:19,cav:12,arc:12,sie:4},pHP:100,eHP:129,botCap:148,botAggro:1.34,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:71,name:"Pasukan Elite",seed:8151,briefing:"Pasukan elite musuh lebih kuat dari biasa.",pRes:{food:393,wood:393,stone:195,gold:69},eRes:{food:418,wood:418,stone:256,gold:105},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:20,cav:12,arc:12,sie:4},pHP:100,eHP:129,botCap:150,botAggro:1.35,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:72,name:"Serangan Kilat",seed:8512,briefing:"Serangan kilat - jangan buang giliran.",pRes:{food:391,wood:391,stone:194,gold:68},eRes:{food:421,wood:421,stone:258,gold:106},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:20,cav:12,arc:12,sie:5},pHP:100,eHP:130,botCap:152,botAggro:1.36,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:73,name:"Dinding Ganda",seed:8873,briefing:"Dinding ganda musuh sangat keras.",pRes:{food:389,wood:389,stone:193,gold:68},eRes:{food:424,wood:424,stone:260,gold:107},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:20,cav:12,arc:12,sie:5},pHP:100,eHP:131,botCap:154,botAggro:1.37,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:74,name:"Kubu Pegunungan",seed:9234,briefing:"Kubu pegunungan sulit ditembus.",pRes:{food:387,wood:387,stone:192,gold:68},eRes:{food:426,wood:426,stone:262,gold:108},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:20,cav:12,arc:12,sie:5},pHP:100,eHP:132,botCap:155,botAggro:1.38,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine",null,"wall"]},
  {id:75,name:"Benteng Naga",seed:8540,briefing:"Benteng naga adalah ujian besar.",pRes:{food:385,wood:385,stone:190,gold:68},eRes:{food:429,wood:429,stone:264,gold:110},pArmy:{inf:9,cav:4,arc:4,sie:1},eArmy:{inf:20,cav:12,arc:12,sie:5},pHP:100,eHP:132,botCap:157,botAggro:1.39,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:76,name:"Perang Total",seed:8901,briefing:"Perang total: semua sumber daya dipertaruhkan.",pRes:{food:384,wood:384,stone:189,gold:67},eRes:{food:432,wood:432,stone:267,gold:111},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:21,cav:13,arc:13,sie:5},pHP:100,eHP:133,botCap:159,botAggro:1.39,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:77,name:"Jalur Maut",seed:8891,briefing:"Jalur maut penuh bahaya.",pRes:{food:382,wood:382,stone:188,gold:67},eRes:{food:435,wood:435,stone:269,gold:112},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:21,cav:13,arc:13,sie:5},pHP:100,eHP:134,botCap:161,botAggro:1.4,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:78,name:"Kota Terakhir",seed:9252,briefing:"Kota terakhir sebelum fase akhir.",pRes:{food:380,wood:380,stone:187,gold:67},eRes:{food:438,wood:438,stone:271,gold:113},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:21,cav:13,arc:13,sie:5},pHP:100,eHP:134,botCap:162,botAggro:1.41,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:79,name:"Pengepungan Besar",seed:9613,briefing:"Pengepungan besar membutuhkan ekonomi matang.",pRes:{food:378,wood:378,stone:185,gold:66},eRes:{food:441,wood:441,stone:273,gold:115},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:21,cav:13,arc:13,sie:5},pHP:100,eHP:135,botCap:164,botAggro:1.42,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:80,name:"Gerbang Neraka",seed:8919,briefing:"Gerbang neraka dijaga pasukan elit.",pRes:{food:376,wood:376,stone:184,gold:66},eRes:{food:443,wood:443,stone:276,gold:116},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:22,cav:13,arc:13,sie:5},pHP:100,eHP:136,botCap:166,botAggro:1.43,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:81,name:"Badai Baja",seed:9280,briefing:"Badai baja: musuh sangat agresif.",pRes:{food:375,wood:375,stone:183,gold:66},eRes:{food:446,wood:446,stone:278,gold:117},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:22,cav:13,arc:13,sie:5},pHP:100,eHP:137,botCap:167,botAggro:1.44,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:82,name:"Benteng Agung",seed:9641,briefing:"Benteng agung musuh hampir sempurna.",pRes:{food:373,wood:373,stone:182,gold:65},eRes:{food:449,wood:449,stone:280,gold:118},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:22,cav:13,arc:13,sie:5},pHP:100,eHP:137,botCap:169,botAggro:1.45,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:83,name:"Lembah Raja",seed:10002,briefing:"Lembah raja menentukan calon kaisar.",pRes:{food:371,wood:371,stone:181,gold:65},eRes:{food:452,wood:452,stone:282,gold:119},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:22,cav:14,arc:14,sie:5},pHP:100,eHP:138,botCap:171,botAggro:1.45,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:84,name:"Kota Perunggu",seed:9992,briefing:"Kota perunggu punya pertahanan berlapis.",pRes:{food:369,wood:369,stone:179,gold:65},eRes:{food:455,wood:455,stone:284,gold:121},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:22,cav:14,arc:14,sie:6},pHP:100,eHP:139,botCap:173,botAggro:1.46,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:85,name:"Pasukan Kaisar",seed:9298,briefing:"Pasukan kaisar sudah menunggu.",pRes:{food:367,wood:367,stone:178,gold:65},eRes:{food:458,wood:458,stone:287,gold:122},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:23,cav:14,arc:14,sie:6},pHP:100,eHP:139,botCap:174,botAggro:1.47,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:86,name:"Dinding Titan",seed:9659,briefing:"Dinding titan butuh banyak siege.",pRes:{food:365,wood:365,stone:177,gold:64},eRes:{food:460,wood:460,stone:289,gold:123},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:23,cav:14,arc:14,sie:6},pHP:100,eHP:140,botCap:176,botAggro:1.48,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:87,name:"Hutan Maut",seed:10020,briefing:"Hutan maut: sumber daya terbatas.",pRes:{food:364,wood:364,stone:176,gold:64},eRes:{food:463,wood:463,stone:291,gold:124},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:23,cav:14,arc:14,sie:6},pHP:100,eHP:141,botCap:178,botAggro:1.49,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:88,name:"Tambang Raja",seed:10381,briefing:"Tambang raja membuat musuh kaya.",pRes:{food:362,wood:362,stone:175,gold:64},eRes:{food:466,wood:466,stone:293,gold:125},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:23,cav:14,arc:14,sie:6},pHP:100,eHP:142,botCap:179,botAggro:1.5,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:89,name:"Pengepungan Akhir",seed:10742,briefing:"Pengepungan akhir dimulai.",pRes:{food:360,wood:360,stone:173,gold:63},eRes:{food:469,wood:469,stone:296,gold:127},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:24,cav:14,arc:14,sie:6},pHP:100,eHP:142,botCap:181,botAggro:1.51,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:2},
  {id:90,name:"Benteng Kaisar",seed:10048,briefing:"Benteng kaisar sangat kuat.",pRes:{food:358,wood:358,stone:172,gold:63},eRes:{food:472,wood:472,stone:298,gold:128},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:24,cav:15,arc:15,sie:6},pHP:100,eHP:143,botCap:183,botAggro:1.51,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:91,name:"Armada Baja",seed:10038,briefing:"Armada baja musuh terus berdatangan.",pRes:{food:356,wood:356,stone:171,gold:63},eRes:{food:475,wood:475,stone:300,gold:129},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:24,cav:15,arc:15,sie:6},pHP:100,eHP:144,botCap:185,botAggro:1.52,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:92,name:"Kota Naga",seed:10399,briefing:"Kota naga adalah tantangan legendaris.",pRes:{food:355,wood:355,stone:170,gold:62},eRes:{food:477,wood:477,stone:302,gold:130},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:24,cav:15,arc:15,sie:6},pHP:100,eHP:144,botCap:186,botAggro:1.53,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:93,name:"Dataran Kematian",seed:10760,briefing:"Dataran kematian tanpa ampun.",pRes:{food:353,wood:353,stone:168,gold:62},eRes:{food:480,wood:480,stone:304,gold:132},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:24,cav:15,arc:15,sie:6},pHP:100,eHP:145,botCap:188,botAggro:1.54,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:94,name:"Gerbang Akhir",seed:11121,briefing:"Gerbang akhir hampir terbuka.",pRes:{food:351,wood:351,stone:167,gold:62},eRes:{food:483,wood:483,stone:307,gold:133},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:25,cav:15,arc:15,sie:6},pHP:100,eHP:146,botCap:190,botAggro:1.55,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:95,name:"Benteng Terakhir",seed:10427,briefing:"Benteng terakhir sebelum kaisar.",pRes:{food:349,wood:349,stone:166,gold:62},eRes:{food:486,wood:486,stone:309,gold:134},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:25,cav:15,arc:15,sie:6},pHP:100,eHP:146,botCap:191,botAggro:1.56,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:96,name:"Raja Perang",seed:10788,briefing:"Raja perang memimpin pertahanan terakhir.",pRes:{food:347,wood:347,stone:165,gold:61},eRes:{food:489,wood:489,stone:311,gold:135},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:25,cav:15,arc:15,sie:6},pHP:100,eHP:147,botCap:193,botAggro:1.57,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:97,name:"Istana Besi",seed:11149,briefing:"Istana besi adalah benteng paling keras.",pRes:{food:345,wood:345,stone:164,gold:61},eRes:{food:492,wood:492,stone:313,gold:136},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:25,cav:16,arc:16,sie:7},pHP:100,eHP:148,botCap:195,botAggro:1.57,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:98,name:"Takhta Berdarah",seed:11139,briefing:"Takhta berdarah: pertarungan penentu.",pRes:{food:344,wood:344,stone:162,gold:61},eRes:{food:494,wood:494,stone:316,gold:138},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:26,cav:16,arc:16,sie:7},pHP:100,eHP:149,botCap:197,botAggro:1.58,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:99,name:"Perang Kaisar",seed:11500,briefing:"Perang kaisar - semuanya atau tidak sama sekali.",pRes:{food:342,wood:342,stone:161,gold:60},eRes:{food:497,wood:497,stone:318,gold:139},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:26,cav:16,arc:16,sie:7},pHP:100,eHP:149,botCap:198,botAggro:1.59,botPassive:false,first:"coin",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3},
  {id:100,name:"Kejatuhan Kaisar",seed:10806,briefing:"Kalahkan kaisar dan taklukkan kekaisaran.",pRes:{food:340,wood:340,stone:160,gold:60},eRes:{food:500,wood:500,stone:320,gold:140},pArmy:{inf:8,cav:4,arc:4,sie:1},eArmy:{inf:26,cav:16,arc:16,sie:7},pHP:100,eHP:150,botCap:200,botAggro:1.6,botPassive:false,first:"enemy",eSlots:["farm","lumber","barracks","quarry","hospital","goldmine","warehouse","wall"],eLv:3}
];

function getLevelDef(n) {
  const num = Math.max(1, Math.floor(n || 1));
  if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
  return generateEndlessLevel(num);
}
function generateEndlessLevel(num) {
  // Deterministic endless scenario for 101+. Keeps same mechanics, scales difficulty fairly.
  const i = num;
  const t = Math.min(1, (i - 100) / 100); // grows then caps
  const seed = ((i * 131) ^ ((i % 9) * 977) ^ 0xA53) >>> 0;
  const botCap = Math.round(200 + Math.min(80, (i - 100) * 1.5));
  const botAggro = +(1.6 + Math.min(0.6, (i - 100) * 0.01)).toFixed(2);
  const eHP = Math.round(150 + Math.min(80, (i - 100) * 1.2));
  const eArmy = {
    inf: Math.round(26 + Math.min(24, (i - 100) * 0.4)),
    cav: Math.round(16 + Math.min(16, (i - 100) * 0.25)),
    arc: Math.round(16 + Math.min(16, (i - 100) * 0.25)),
    sie: Math.round(7 + Math.min(10, (i - 100) * 0.15)),
  };
  const eRes = { food: 500 + (i-100)*4, wood: 500 + (i-100)*4, stone: 320 + (i-100)*3, gold: 140 + (i-100)*2 };
  const pRes = { food: Math.max(260, 340 - (i-100)*1), wood: Math.max(260, 340 - (i-100)*1), stone: Math.max(120, 160 - (i-100)*1), gold: Math.max(40, 60) };
  const names = ['Frontier Tanpa Akhir','Perang Abadi','Medan Liar','Takhta Bergeser','Badai Kekal'];
  const name = names[(i - 101) % names.length] + ' #' + i;
  const briefing = 'Mode endless: skenario terkurasi otomatis (deterministik) dengan musuh yang makin kuat. Hancurkan kota musuh.';
  const first = (i % 3 === 0) ? 'enemy' : 'coin';
  return {
    id: i, name, seed, briefing, endless: true,
    pRes, eRes,
    pArmy: { inf: 8, cav: 4, arc: 4, sie: 1 },
    eArmy, pHP: 100, eHP, botCap, botAggro, botPassive: false, first,
    eSlots: ['farm','lumber','barracks','quarry','hospital','goldmine','warehouse','wall'],
    eLv: i >= 130 ? 3 : 2,
  };
}


function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const tot = (u) => KINDS.reduce((s, k) => s + ((u && u[k]) || 0), 0);
const zeroUnits = () => ({ inf: 0, cav: 0, arc: 0, sie: 0 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const cdist = (a, b) => Math.hypot(a.col - b.col, a.row - b.row);
const travel = (d) => Math.max(1, Math.ceil(d / SPEED));
const cheb = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

function counterMul(a, b) { return TROOPS[a] && TROOPS[a].counters === b ? 1.5 : 1; }
function counterAvg(a, enemy) {
    let s = 0, w = 0;
    for (const k of KINDS) { const n = (enemy && enemy[k]) || 0; if (n > 0) { s += counterMul(a, k) * n; w += n; } }
    return w > 0 ? s / w : 1;
}
function atkPow(u, enemy, wall) {
    let p = 0;
    for (const k of KINDS) {
        const n = (u && u[k]) || 0; if (n <= 0) continue;
        let a = TROOPS[k].atk * counterAvg(k, enemy);
        if (k === "sie" && wall > 0) a *= 2;
        p += n * a;
    }
    return p;
}
function defPow(u, wall) {
    let p = 0;
    for (const k of KINDS) p += ((u && u[k]) || 0) * TROOPS[k].def;
    return p + (wall || 0);
}
function applyKills(u, kills) {
    const t = tot(u); if (t <= 0 || kills <= 0) return;
    const f = kills >= t ? 1 : kills / t;
    for (const k of KINDS) if (u[k]) u[k] = Math.max(0, u[k] * (1 - f));
}
/* Pertempuran simultan maks 10 ronde; seri = pemenang bertahan. */
function battleResolve(att, def, wall, rand) {
    const A = { ...att }, D = { ...def }, A0 = { ...att }, D0 = { ...def };
    let rounds = 0;
    while (rounds < 10 && tot(A) > 0 && tot(D) > 0) {
        rounds++;
        const dD = (atkPow(A, D, wall) * 10) / (10 + defPow(D, wall));
        const dA = (atkPow(D, A, 0) * 10) / (10 + defPow(A, 0));
        applyKills(D, dD * (0.9 + rand() * 0.2));
        applyKills(A, dA * (0.9 + rand() * 0.2));
    }
    const win = tot(D) <= 0.001 && tot(A) > 0;
    const attSurv = zeroUnits(), defSurv = zeroUnits(), attLoss = zeroUnits(), defLoss = zeroUnits();
    for (const k of KINDS) {
        attLoss[k] = Math.max(0, Math.min(A0[k], Math.round(A0[k] - A[k])));
        defLoss[k] = Math.max(0, Math.min(D0[k], Math.round(D0[k] - D[k])));
        attSurv[k] = A0[k] - attLoss[k];
        defSurv[k] = D0[k] - defLoss[k];
    }
    return { win, rounds, attSurv, defSurv, attLoss, defLoss };
}
/* Ambil pasukan proporsional dari army sesuai fraksi (preset 25/50/100%). */
function mixUnits(army, frac) {
    const out = zeroUnits();
    let any = 0;
    for (const k of KINDS) { out[k] = frac >= 1 ? army[k] : Math.floor(army[k] * frac); any += out[k]; }
    if (!any && tot(army) > 0) {
        let best = KINDS[0];
        for (const k of KINDS) if (army[k] > army[best]) best = k;
        out[best] = 1;
    }
    return out;
}
function costFor(type, level) {
    const b = BUILD[type].cost;
    return { food: b.food * level, wood: b.wood * level, stone: b.stone * level };
}
function trainCostFor(barrLv, kind, n) {
    const mul = Math.max(0.6, 1 - 0.08 * (barrLv - 1));
    const c = TRAIN_COST[kind];
    return { food: Math.round(c.food * mul) * n, wood: Math.round(c.wood * mul) * n, stone: Math.round(c.stone * mul) * n };
}
function campPower(t) { const g = GARRISON[t]; return atkPow(g, null, 0) + defPow(g, 0) * 0.5; }
function odds(myPower, enemyPower) {
    const r = myPower / Math.max(1, enemyPower);
    return r > 1.4 ? ["Tinggi", "#34d399"] : r > 0.9 ? ["Sedang", "#fbbf24"] : ["Rendah", "#f87171"];
}

/* ---------------- Random level generator (dijamin bisa diselesaikan) ----------------
   Jaminan solvability:
   - Peta terbuka tanpa obstacle => semua target selalu bisa dicapai (march lurus).
   - Tiap kota DIJAMIN punya >=1 farm/forest/quarry dalam radius 3.5 sel + 1 gold <=4.5.
   - Node resource tidak pernah habis; camp respawn tiap RESPAWN ronde => ekonomi pulih.
   - Hospital membuat kerugian bisa dipulihkan => tidak ada dead-end militer.
   - Pasukan bot dibatasi BOT_CAP, HP kota 100 & damage siege >=20 => <=5 siege menang.
   Generator memvalidasi kandidat; jika 60 percobaan gagal, dipakai layout fallback valid. */
function tierByCenter(col, row) {
    const d = Math.hypot(col - (COLS - 1) / 2, row - (ROWS - 1) / 2);
    return d <= 3 ? 3 : d <= 5.5 ? 2 : 1;
}
function campTier(col, row, cities) {
    const d = Math.min(...cities.map((c) => Math.hypot(col - c.col, row - c.row)));
    return d <= 4.5 ? 1 : d <= 7.5 ? 2 : 3;
}
function genMap(seed) {
    const corners = [{ col: 1, row: 1 }, { col: 13, row: 1 }, { col: 1, row: 9 }, { col: 13, row: 9 }];
    for (let attempt = 0; attempt < 60; attempt++) {
        const r = rng((seed + attempt * 7919) >>> 0);
        const pair = r() < 0.5 ? [0, 3] : [1, 2];
        const spawn = r() < 0.5 ? [pair[0], pair[1]] : [pair[1], pair[0]]; // acak posisi player
        const cities = spawn.map((ci, p) => ({ id: "city" + p, type: "city", owner: p, tier: 0, col: corners[ci].col, row: corners[ci].row, clearedUntil: 0 }));
        const nodes = [...cities];
        const free = (col, row) =>
            col >= 0 && col < COLS && row >= 0 && row < ROWS &&
            nodes.every((n) => cheb(n, { col, row }) >= 2);
        const place = (type, tier, col, row) => {
            if (!free(col, row)) return false;
            nodes.push({ id: type + nodes.length, type, tier, col, row, owner: -1, clearedUntil: 0 });
            return true;
        };
        let ok = true;
        for (const c of cities) {
            const dirx = c.col < COLS / 2 ? 1 : -1, diry = c.row < ROWS / 2 ? 1 : -1;
            const ring = [[2, 1], [1, 2], [2, 2], [3, 1], [1, 3], [3, 2], [2, 3], [3, 3]];
            const types = ["farm", "forest", "quarry"];
            for (const t of types) {
                let done = false;
                for (const [dx, dy] of ring) { if (place(t, 1, c.col + dx * dirx, c.row + dy * diry)) { done = true; break; } }
                if (!done) { ok = false; break; }
            }
            if (ok) {
                let done = false;
                for (const [dx, dy] of [[4, 1], [1, 4], [4, 2], [2, 4], [3, 3], [4, 3], [3, 4]]) {
                    if (place("gold", 2, c.col + dx * dirx, c.row + dy * diry)) { done = true; break; }
                }
                if (!done) ok = false;
            }
            if (!ok) break;
        }
        if (!ok) continue;
        const scatterTypes = ["farm", "farm", "farm", "forest", "forest", "forest", "quarry", "quarry", "quarry", "gold", "gold", "farm", "forest", "quarry"];
        let placed = 0;
        for (let i = 0; i < 120 && placed < scatterTypes.length; i++) {
            const col = Math.floor(r() * COLS), row = Math.floor(r() * ROWS);
            if (cities.some((c) => Math.hypot(col - c.col, row - c.row) < 3)) continue;
            const t = scatterTypes[placed];
            if (place(t, tierByCenter(col, row), col, row)) placed++;
        }
        let camps = 0;
        for (let i = 0; i < 160 && camps < 8; i++) {
            const col = Math.floor(r() * COLS), row = Math.floor(r() * ROWS);
            if (cities.some((c) => Math.hypot(col - c.col, row - c.row) < 3.5)) continue;
            if (place("camp", campTier(col, row, cities), col, row)) camps++;
        }
        /* validasi kandidat */
        const near = (c, t, rad) => nodes.some((n) => n.type === t && Math.hypot(n.col - c.col, n.row - c.row) <= rad);
        const valid = cities.every((c) => near(c, "farm", 3.5) && near(c, "forest", 3.5) && near(c, "quarry", 3.5) && near(c, "gold", 4.5))
            && nodes.filter((n) => n.type === "camp" && n.tier === 1).length >= 3
            && nodes.length >= 24;
        if (valid) return { cols: COLS, rows: ROWS, nodes, spawn };
    }
    /* Fallback layout — sudah diverifikasi memenuhi semua jaminan di atas. */
    const spawn = [0, 3];
    const cities = spawn.map((ci, p) => ({ id: "city" + p, type: "city", owner: p, tier: 0, col: corners[ci].col, row: corners[ci].row, clearedUntil: 0 }));
    const raw = [
        ["farm", 3, 1], ["forest", 1, 3], ["quarry", 3, 3], ["gold", 5, 1],
        ["farm", 11, 9], ["forest", 13, 7], ["quarry", 11, 7], ["gold", 9, 9],
        ["farm", 7, 2], ["forest", 7, 8], ["quarry", 4, 6], ["gold", 10, 4], ["farm", 9, 6], ["forest", 5, 4],
        ["camp", 2, 5], ["camp", 12, 5], ["camp", 6, 3], ["camp", 8, 7], ["camp", 5, 8], ["camp", 9, 2],
    ];
    const nodes = [...cities];
    for (const [t, col, row] of raw) {
        nodes.push({ id: t + nodes.length, type: t, tier: t === "camp" ? campTier(col, row, cities) : tierByCenter(col, row), col, row, owner: -1, clearedUntil: 0 });
    }
    return { cols: COLS, rows: ROWS, nodes, spawn };
}

/* ============================ MOUNT ============================ */

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    ensureGameStyle(META.id, GAME_CSS);
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* UI lokal (tidak dibagikan ke room) */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("riseOfEmpiresHelpSeen") === "1"; } catch (_) { /* storage blocked */ }
    const progress = loadProgress();
    const ui = {
        tab: "map", cursor: { col: 7, row: 5 }, cityCursor: 4,
        sheet: null, frac: 0.5, help: !seenHelp, cheat: false, paused: false, endClosed: false,
        pad: false, surrArm: false, counted: false, botTimer: null, surrTimer: null,
        levelNum: Math.max(1, Math.floor(progress.unlocked || 1)),
    };
    try { ui.pad = matchMedia("(pointer:coarse)").matches; } catch (_) { /* matchMedia unavailable */ }
    if (!seenHelp) {
        try { localStorage.setItem("riseOfEmpiresHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- shell (UI kit): HUD + board + overlays ---------------- */
    createGameShell(root, {
      prefix: "roe-app",
      dataKey: "app",
      boardClass: "roe-board",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "gold", "score", "best"] },
      info: [
        { raw: '<div class="roe-chips" data-chips></div>' },
      ],
      controls: [
        { label: "Peta", icon: "map", attrs: ' data-act="tab" data-tab="map"' },
        { label: "Kota", icon: "home", attrs: ' data-act="tab" data-tab="city"' },
        { label: "Akhiri Giliran", icon: "flag", attrs: ' data-act="end" data-end"' },
        { label: "Pad", icon: "gamepad2", attrs: ' data-act="padToggle" data-padbtn"' },
        { label: "Menyerah", variant: "ghost", attrs: ' data-act="surrender" data-surr"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "roe-view", "data-view": "" }, board);
          mk("div", { class: "roe-sheet", "data-sheet": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        help: {
          title: "Cara Bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Tujuan", paragraphs: [
              "Ratakan kota lawan (HP 100 \u2192 0). Kamu bermain sebagai kekaisaran <b data-helpcolor></b>; posisi spawn & siapa jalan duluan diacak tiap pertandingan.",
            ] },
            { title: "Alur giliran", items: [
              "<b>Bangun di Kota</b> \u2014 ketuk slot kosong, pilih bangunan. Ketuk bangunan untuk upgrade. Town Center membuka level bangunan lain.",
              "<b>Latih pasukan</b> \u2014 di kartu Pasukan (butuh Barracks). Instan, tanpa antrean.",
              "<b>Ketuk node peta</b> \u2014 pilih porsi pasukan (25/50/100%), tekan Kirim. Pasukan otomatis berjalan, mengumpulkan / bertempur, lalu pulang.",
              "<b>Akhiri Giliran</b> \u2014 produksi masuk, hospital menyembuhkan, pasukan bergerak & bertempur. Lalu giliran lawan.",
            ] },
            { title: "Peta", items: [
              "Ladang / Hutan / Tambang / Emas: kirim pasukan untuk mengumpulkan (tier makin tinggi = hasil makin besar).",
              "Camp Barbar: kalahkan untuk loot. Respawn setelah " + RESPAWN + " ronde.",
              "Kota lawan: menangkan siege untuk merusak HP kota (siege memberi damage ekstra). HP 0 = menang.",
            ] },
            { title: "Counter pasukan", items: [
              "Infanteri \u2192 Kavaleri \u00b7 Kavaleri \u2192 Pemanah \u00b7 Pemanah \u2192 Infanteri \u00b7 Siege \u00d72 vs tembok.",
              "Korban perang 60% menjadi <b>pasukan luka</b> dan sembuh otomatis di Hospital \u2014 jangan takut bertempur.",
            ] },
            { title: "Kontrol", items: [
              "<b>Mouse:</b> klik node/slot, klik ganda node = kirim 50% pasukan otomatis, klik kanan = tutup panel.",
              '<b>Keyboard:</b> <span class="gui-kbd">arrows</span>/<span class="gui-kbd">WASD</span> pilih \u00b7 <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Spasi</span> konfirmasi \u00b7 <span class="gui-kbd">E</span> giliran \u00b7 <span class="gui-kbd">1</span>/<span class="gui-kbd">2</span> Peta/Kota \u00b7 <span class="gui-kbd">H</span> bantuan \u00b7 <span class="gui-kbd">C</span> cheat \u00b7 <span class="gui-kbd">P</span> jeda \u00b7 <span class="gui-kbd">R</span> peta baru \u00b7 <span class="gui-kbd">Esc</span> tutup.',
              "<b>Mobile:</b> tombol virtual D-pad + A/B di bawah peta (atau tombol Pad), semua aksi bisa disentuh.",
            ] },
          ],
          primary: "Mulai bermain", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheat (mode AI)",
          closeLabel: "Tutup", closeAction: "closeCheat",
          note: "Cheat hanya tersedia saat bermain melawan bot, agar multiplayer tetap adil.",
          cardActions: [
            { key: "cheat", value: "res", label: "+1000 semua sumber daya", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "troops", label: "+20 setiap pasukan", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "heal", label: "Pulihkan kota & luka", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "build", label: "Bangunan level max", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "weaken", label: "Lemahkan lawan", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "win", label: "Menang instan", attrs: ' data-act="cheat"' },
            { key: "cheat", value: "passive", label: "Bot pasif: OFF", attrs: ' data-act="cheat" data-passive' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span class="roe-endtitle" data-endtitle></span>',
          body: '<p data-endsub></p><p data-over-note class="roe-note"></p><p data-endwait hidden>Menunggu host memulai match baru\u2026</p>',
          footHTML: '<div class="gui-foot"><button class="gui-btn gui-primary" type="button" data-act="nextOrRetry" data-nextbtn><span class="gui-btn-label">Level Berikutnya</span></button><button class="gui-btn" type="button" data-ui-action="restart" data-restart data-act="restart"><span class="gui-btn-label">Ulangi Level</span></button><button class="gui-btn" type="button" data-act="closeEnd"><span class="gui-btn-label">Lihat peta</span></button></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          const arrow = (k, d) => {
            const btn = mk("button", { class: "gui-key", type: "button", "data-act": "pad", "data-k": k, "aria-label": k }, padEl);
            const svg = mk("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, btn);
            mk("path", { d }, svg);
          };
          mk("span", {}, padEl);
          arrow("up", "M12 19V5M6 11l6-6 6 6");
          mk("span", {}, padEl);
          arrow("left", "M19 12H5M11 6l-6 6 6 6");
          mk("span", {}, padEl);
          arrow("right", "M5 12h14M13 6l6 6-6 6");
          mk("span", {}, padEl);
          arrow("down", "M12 5v14M6 13l6 6 6-6");
          mk("span", {}, padEl);
          mk("button", { class: "gui-key", type: "button", "data-act": "pad", "data-k": "b", "aria-label": "Cancel", text: "B" }, padEl);
          mk("button", { class: "gui-key", type: "button", "data-act": "pad", "data-k": "a", "aria-label": "Confirm", text: "A" }, padEl);
        },
      },
      onBuild(ui) {
        const board = ui.board;
        const view = board.querySelector("[data-view]");
        const main = ui.mk("div", { class: "roe-main" });
        const stage = ui.mk("div", { class: "roe-stage" });
        if (view) stage.append(view);
        main.append(stage);
        ui.mk("aside", { class: "roe-side", "data-side": "" }, main);
        board.insertBefore(main, board.firstChild);
        ui.mk("div", { class: "roe-note", "data-note": "" }, board);
      },
    });
    /* alias aksi standar kit ke convention lama (data-act) */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };

    const $ = (s) => root.querySelector(s);
    const appEl = $("[data-app]"), viewEl = $("[data-view]"), sheetEl = $("[data-sheet]"),
        sideEl = $("[data-side]"), chipsEl = $("[data-chips]"), noteEl = $("[data-note]"),
        endBtn = $("[data-end]"), surrBtn = $("[data-surr]"),
        helpOv = $('[data-ov="help"]'), cheatOv = $('[data-ov="cheat"]'), endOv = $('[data-ov="over"]'),
        pauseOv = $('[data-ov="pause"]');

    /* ---------------- state & helpers ---------------- */

    function dispName(p) {
        if (p === playerIndex) return playerName || "Kamu";
        return state ? state.players[p].name : "Lawan";
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (raw && raw.schema === PROGRESS_SCHEMA && Number.isFinite(raw.unlocked)) {
                return { schema: PROGRESS_SCHEMA, unlocked: Math.max(1, Math.floor(raw.unlocked)) };
            }
        } catch (_) { /* reset on bad/old data */ }
        return { schema: PROGRESS_SCHEMA, unlocked: 1 };
    }
    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schema: PROGRESS_SCHEMA, unlocked: Math.max(1, Math.floor(p.unlocked || 1)) })); } catch (_) { /* storage unavailable */ }
    }

    function buildSlotsFromDef(defSlots, defLv, isEnemy) {
        // Default: only TC lv1 at center slot 4
        const slots = Array.from({ length: 9 }, (_, i) => (i === 4 ? { type: "tc", level: 1 } : null));
        if (!Array.isArray(defSlots)) return slots;
        const lv = Math.max(1, Math.floor(defLv || 1));
        for (let i = 0; i < 9; i++) {
            if (i === 4) { slots[i] = { type: "tc", level: Math.min(MAX_LV, lv) }; continue; }
            const t = defSlots[i];
            if (typeof t === "string" && BUILD[t] && t !== "tc") slots[i] = { type: t, level: Math.min(MAX_LV, lv) };
        }
        return slots;
    }

    function newState(levelDef, levelNum) {
        const def = levelDef || getLevelDef(1);
        const seed = (def.seed >>> 0);
        const map = genMap(seed);
        const r = rng((seed ^ 0x9e3779b9) >>> 0);
        const first = def.first === "player" ? playerIndex
            : def.first === "enemy" ? (1 - playerIndex)
            : (r() < 0.5 ? 0 : 1); // coin flip
        const names = online ? ["Tuan Rumah", "Rival"] : [playerName || "Kamu", def.enemyName || "Warlord Bot"];
        const pDef = def.player || {};
        const eDef = def.enemy || {};
        const pRes = { ...START_RES, ...(def.pRes || pDef.res || {}) };
        const eRes = { ...START_RES, ...(def.eRes || eDef.res || {}) };
        const pArmy = { inf: 8, cav: 4, arc: 4, sie: 0, ...(def.pArmy || pDef.army || {}) };
        const eArmy = { inf: 8, cav: 4, arc: 4, sie: 0, ...(def.eArmy || eDef.army || {}) };
        const pHP = Number.isFinite(def.pHP) ? def.pHP : (Number.isFinite(pDef.hp) ? pDef.hp : CITY_HP);
        const eHP = Number.isFinite(def.eHP) ? def.eHP : (Number.isFinite(eDef.hp) ? eDef.hp : CITY_HP);
        const players = [0, 1].map((p) => ({
            name: names[p],
            res: p === playerIndex ? { ...pRes } : { ...eRes },
            slots: p === playerIndex ? buildSlotsFromDef(def.pSlots, def.pLv || 1, false) : buildSlotsFromDef(def.eSlots, def.eLv || 1, true),
            army: p === playerIndex ? { ...pArmy } : { ...eArmy },
            wounded: zeroUnits(),
            hp: p === playerIndex ? pHP : eHP,
            marches: [], nextId: 1,
            stats: { battles: 0, wins: 0, lost: 0 },
        }));
        // In online mode keep player sides mapped to host/guest slots (playerIndex already handled by name/owner logic?)
        // players[0] is host side, players[1] guest side in state; playerIndex decides perspective.
        // For campaign (AI mode) playerIndex is 0 so above is fine.
        if (online) {
            // Online: ignore campaign-specific asymmetry, use balanced defaults
            for (let p = 0; p < 2; p++) {
                players[p].res = { ...START_RES };
                players[p].slots = Array.from({ length: 9 }, (_, i) => (i === 4 ? { type: "tc", level: 1 } : null));
                players[p].army = { inf: 8, cav: 4, arc: 4, sie: 0 };
                players[p].hp = CITY_HP;
            }
        }
        const s = {
            seed, rngN: 0, map, first, current: first, round: 1,
            players, winner: null, reason: "", log: [], v: 1,
            cheats: { botPassive: !!def.botPassive },
            levelNum: Math.max(1, Math.floor(levelNum || def.id || 1)),
            levelName: def.name || ("Level " + (levelNum || def.id || 1)),
            levelBriefing: def.briefing || "",
            levelEndless: !!def.endless || (Math.max(1, Math.floor(levelNum || def.id || 1)) > CAMPAIGN_LEVELS),
            botCap: Number.isFinite(def.botCap) ? def.botCap : BOT_CAP,
            botAggro: Number.isFinite(def.botAggro) ? def.botAggro : 1.25,
        };
        return s;
    }
    function rand() { state.rngN++; return rng((state.seed + state.rngN * 1013904223) >>> 0)(); }
    function log(msg) {
        state.log.unshift({ r: state.round, m: msg });
        if (state.log.length > 40) state.log.pop();
    }
    const nodeById = (id) => state.map.nodes.find((n) => n.id === id) || null;
    const cityNode = (p) => state.map.nodes.find((n) => n.type === "city" && n.owner === p);
    const bLv = (P, t) => P.slots.reduce((s, x) => s + (x && x.type === t ? x.level : 0), 0);
    const tcLv = (P) => bLv(P, "tc");
    const capOf = (P) => 600 + bLv(P, "warehouse") * 500 + tcLv(P) * 100;
    const hospCap = (P) => bLv(P, "hospital") * 25;
    const wallDef = (P) => bLv(P, "wall") * 40 + tcLv(P) * 15;
    const outUnits = (P) => { const u = zeroUnits(); for (const m of P.marches) for (const k of KINDS) u[k] += m.units[k]; return u; };
    function addRes(P, gain) {
        const cap = capOf(P);
        for (const k of RESK) P.res[k] = Math.min(cap, P.res[k] + (gain[k] || 0));
    }
    function canPay(P, c) { return P.res.food >= c.food && P.res.wood >= c.wood && P.res.stone >= (c.stone || 0); }
    function pay(P, c) {
        if (!canPay(P, c)) return false;
        P.res.food -= c.food; P.res.wood -= c.wood; P.res.stone -= c.stone || 0;
        return true;
    }
    function toWounded(P, losses) {
        let left = hospCap(P) - tot(P.wounded);
        for (const k of KINDS) {
            const w = Math.min(Math.floor(losses[k] * 0.6), Math.max(0, left));
            P.wounded[k] += w; left -= w;
        }
    }
    function healTick(P) {
        let rate = bLv(P, "hospital") * 6;
        for (const k of KINDS) {
            if (rate <= 0) break;
            const n = Math.min(P.wounded[k], rate, Math.floor(P.res.food / 2));
            if (n > 0) { P.wounded[k] -= n; P.army[k] += n; P.res.food -= n * 2; rate -= n; }
        }
    }
    function prodTick(P) {
        addRes(P, {
            food: bLv(P, "farm") * 30,
            wood: bLv(P, "lumber") * 30,
            stone: bLv(P, "quarry") * 25,
            gold: bLv(P, "goldmine") * 12 + tcLv(P) * 6,
        });
    }
    function campAlive(n) { return !n.clearedUntil || state.round >= n.clearedUntil; }

    /* Pause-aware timers: bot & surrender confirmation freeze with the game.
       Date.now() due anchors are re-armed with the remaining wait on resume,
       so no time is skipped while paused. */
    const liveTimers = new Map();
    let deferredTimers = [];
    function setT(fn, ms) {
        const token = {};
        const arm = (wait) => {
            const id = setTimeout(() => { liveTimers.delete(token); fn(); }, wait);
            liveTimers.set(token, { fn, due: Date.now() + wait, id });
        };
        token.arm = arm;
        if (ui.paused) deferredTimers.push({ token, fn, wait: Math.max(0, ms) });
        else arm(ms);
        return token;
    }
    function clearT(token) {
        if (!token) return;
        const rec = liveTimers.get(token);
        if (rec) { clearTimeout(rec.id); liveTimers.delete(token); }
        deferredTimers = deferredTimers.filter((d) => d.token !== token);
    }
    function pauseTimers() {
        const now = Date.now();
        for (const [token, rec] of liveTimers) {
            clearTimeout(rec.id);
            deferredTimers.push({ token, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        liveTimers.clear();
    }
    function resumeTimers() {
        const q = deferredTimers; deferredTimers = [];
        for (const d of q) d.token.arm(d.wait);
    }
    function clearAllTimers() {
        for (const rec of liveTimers.values()) clearTimeout(rec.id);
        liveTimers.clear();
        deferredTimers = [];
    }

    /* ---------------- aksi (divalidasi, lalu mutasi state) ---------------- */

    function act(a, actor) {
        const P = state.players[actor];
        if (!P) return false;
        switch (a.type) {
            case "build": {
                const i = a.slot | 0;
                if (i < 0 || i > 8 || i === 4 || P.slots[i]) return false;
                const t = a.btype;
                if (!BUILD[t] || t === "tc") return false;
                if (!pay(P, costFor(t, 1))) return false;
                P.slots[i] = { type: t, level: 1 };
                log(`${dispName(actor)} membangun ${BUILD[t].label}.`);
                return true;
            }
            case "upgrade": {
                const s = P.slots[a.slot | 0];
                if (!s) return false;
                const max = s.type === "tc" ? MAX_LV : Math.min(MAX_LV, tcLv(P));
                if (s.level >= max) return false;
                if (!pay(P, costFor(s.type, s.level + 1))) return false;
                s.level++;
                log(`${dispName(actor)}: ${BUILD[s.type].label} naik ke level ${s.level}.`);
                return true;
            }
            case "train": {
                const k = a.kind, bl = bLv(P, "barracks");
                if (!KINDS.includes(k) || bl < 1) return false;
                if (k === "sie" && bl < 2) return false;
                const n = a.n === 3 ? 3 : 1;
                if (!pay(P, trainCostFor(bl, k, n))) return false;
                P.army[k] += BATCH * n;
                log(`${dispName(actor)} melatih ${BATCH * n} ${TROOPS[k].label}.`);
                return true;
            }
            case "march": {
                const node = nodeById(a.target);
                if (!node || P.marches.length >= MAX_MARCH) return false;
                if (node.type === "city" && node.owner === actor) return false;
                if (node.type === "camp" && !campAlive(node)) return false;
                if (node.type === "city" && state.players[node.owner].hp <= 0) return false;
                const units = zeroUnits();
                for (const k of KINDS) units[k] = Math.max(0, Math.min(P.army[k], Math.floor((a.units && a.units[k]) || 0)));
                if (tot(units) <= 0) return false;
                for (const k of KINDS) P.army[k] -= units[k];
                const home = cityNode(actor);
                const d = cdist(home, node);
                P.marches.push({
                    id: P.nextId++, target: node.id, units,
                    pos: { x: home.col, y: home.row }, phase: "out",
                    eta: travel(d), carry: null,
                });
                log(`${dispName(actor)} mengirim ${tot(units)} pasukan ke ${NODE_LABEL[node.type]} (${node.col},${node.row}).`);
                return true;
            }
            case "recall": {
                const m = P.marches.find((x) => x.id === a.id);
                if (!m || m.phase !== "out") return false;
                const home = cityNode(actor);
                m.phase = "back";
                m.eta = travel(dist(m.pos, { x: home.col, y: home.row }));
                log(`${dispName(actor)} menarik pulang satu barisan.`);
                return true;
            }
            case "end": endTurnFor(actor); return true;
            case "surrender":
                state.winner = 1 - actor;
                state.reason = `${dispName(actor)} menyerah.`;
                log(state.reason);
                return true;
            case "cheat": {
                if (online || actor !== 0) return false;
                const E = state.players[1];
                if (a.cheat === "res") { addRes(P, { food: 1000, wood: 1000, stone: 1000, gold: 1000 }); log("CHEAT: +1000 semua sumber daya."); }
                else if (a.cheat === "troops") { for (const k of KINDS) P.army[k] += 20; log("CHEAT: +20 setiap pasukan."); }
                else if (a.cheat === "heal") { P.hp = CITY_HP; for (const k of KINDS) { P.army[k] += P.wounded[k]; P.wounded[k] = 0; } log("CHEAT: kota pulih & semua luka sembuh."); }
                else if (a.cheat === "build") {
                    const fill = ["farm", "lumber", "quarry", "barracks", "hospital", "goldmine", "warehouse", "wall"];
                    P.slots = P.slots.map((s, i) => i === 4 ? { type: "tc", level: MAX_LV } : (s ? { type: s.type, level: MAX_LV } : { type: fill[i > 4 ? i - 1 : i], level: MAX_LV }));
                    log("CHEAT: semua bangunan level max.");
                }
                else if (a.cheat === "weaken") { for (const k of KINDS) E.army[k] = Math.floor(E.army[k] / 2); E.hp = Math.max(1, Math.floor(E.hp / 2)); log("CHEAT: lawan dilemahkan 50%."); }
                else if (a.cheat === "win") { state.winner = 0; state.reason = "Kemenangan via cheat."; log(state.reason); }
                else if (a.cheat === "passive") { state.cheats.botPassive = !state.cheats.botPassive; log("CHEAT: bot pasif " + (state.cheats.botPassive ? "ON" : "OFF") + "."); }
                else return false;
                return true;
            }
            case "restart": {
                if (online && actor !== 0) return false;
                if (online) {
                    const seed = (Date.now() ^ (Math.random() * 0xffffff)) >>> 0;
                    state = newState({ id: 1, seed, name: "Multiplayer", briefing: "Pertarungan multiplayer.", pRes: { ...START_RES }, eRes: { ...START_RES }, pArmy: { inf: 8, cav: 4, arc: 4, sie: 0 }, eArmy: { inf: 8, cav: 4, arc: 4, sie: 0 }, pHP: CITY_HP, eHP: CITY_HP, botCap: BOT_CAP, botAggro: 1.25, botPassive: false, first: "coin" }, 1);
                    state.levelName = "Multiplayer";
                    state.levelBriefing = "Pertarungan multiplayer.";
                } else {
                    const lvl = Math.max(1, Math.floor(ui.levelNum || 1));
                    const def = getLevelDef(lvl);
                    state = newState(def, lvl);
                    ui.levelNum = lvl;
                }
                ui.sheet = null; ui.endClosed = false; ui.counted = false; ui.surrArm = false;
                const h = cityNode(playerIndex);
                ui.cursor = { col: h.col, row: h.row };
                if (online) {
                    log(`Peta baru #${state.seed}. Koin dilempar: ${dispName(state.first)} jalan duluan.`);
                    log(`Posisi diacak: ${dispName(0)} = ${P_NAME_COLOR[0]}, ${dispName(1)} = ${P_NAME_COLOR[1]}.`);
                } else {
                    log(`Level ${state.levelNum}: ${state.levelName}. ${state.levelBriefing}`);
                    log(`Peta #${state.seed}. Koin/urutan: ${dispName(state.first)} jalan duluan.`);
                }
                return true;
            }
            case "nextLevel": {
                if (online && actor !== 0) return false;
                const next = Math.max(1, Math.floor((state?.levelNum || ui.levelNum || 1) + 1));
                ui.levelNum = next;
                const def = getLevelDef(next);
                state = newState(def, next);
                ui.sheet = null; ui.endClosed = false; ui.counted = false; ui.surrArm = false;
                ui.help = false; ui.cheat = false; ui.paused = false; resumeTimers();
                cancelBot(); clearT(ui.surrTimer); ui.surrTimer = null;
                const h = cityNode(playerIndex);
                ui.cursor = { col: h.col, row: h.row };
                log(`Level ${state.levelNum}: ${state.levelName}. ${state.levelBriefing}`);
                log(`Peta #${state.seed}. ${dispName(state.first)} jalan duluan.`);
                return true;
            }
            case "setLevel": {
                if (online && actor !== 0) return false;
                const target = Math.max(1, Math.floor(a.level || 1));
                const maxAllowed = Math.max(1, Math.floor(progress.unlocked || 1));
                const lvl = Math.min(target, maxAllowed);
                ui.levelNum = lvl;
                const def = getLevelDef(lvl);
                state = newState(def, lvl);
                ui.sheet = null; ui.endClosed = false; ui.counted = false; ui.surrArm = false;
                ui.help = false; ui.cheat = false; ui.paused = false; resumeTimers();
                cancelBot(); clearT(ui.surrTimer); ui.surrTimer = null;
                const h = cityNode(playerIndex);
                ui.cursor = { col: h.col, row: h.row };
                log(`Level ${state.levelNum}: ${state.levelName}. ${state.levelBriefing}`);
                return true;
            }
        }
        return false;
    }

    /* ---------------- giliran & resolusi ---------------- */

    function endTurnFor(p) {
        const P = state.players[p];
        prodTick(P);
        healTick(P);
        for (const m of P.marches.slice()) {
            if (state.winner !== null) break;
            advanceMarch(m, p);
        }
        for (const n of state.map.nodes)
            if (n.type === "camp" && n.clearedUntil && state.round >= n.clearedUntil) n.clearedUntil = 0;
        if (state.winner !== null) return;
        state.current = 1 - p;
        if (state.current === state.first) state.round++;
        log(`— Giliran ${dispName(state.current)} (ronde ${state.round}) —`);
    }

    function advanceMarch(m, p) {
        const P = state.players[p];
        const home = cityNode(p);
        let dest = m.phase === "back" ? home : nodeById(m.target);
        if (!dest) dest = home;
        if (m.phase === "out" && dest.type === "camp" && !campAlive(dest)) { m.phase = "back"; dest = home; }
        const d = dist(m.pos, { x: dest.col, y: dest.row });
        if (d > SPEED) {
            m.pos.x += ((dest.col - m.pos.x) / d) * SPEED;
            m.pos.y += ((dest.row - m.pos.y) / d) * SPEED;
            m.eta = Math.ceil((d - SPEED) / SPEED);
            return;
        }
        m.pos = { x: dest.col, y: dest.row };
        if (m.phase === "back") {
            for (const k of KINDS) P.army[k] += m.units[k];
            if (m.carry) addRes(P, m.carry);
            P.marches.splice(P.marches.indexOf(m), 1);
            log(`${dispName(p)}: ${tot(m.units)} pasukan pulang${m.carry ? " membawa hasil" : ""}.`);
            return;
        }
        if (RES_OF[dest.type]) {
            const res = RES_OF[dest.type];
            const amount = (res === "gold" ? 60 : 120) * dest.tier;
            m.carry = { [res]: amount };
            m.phase = "back";
            m.eta = travel(cdist(dest, home));
            log(`${dispName(p)} mengumpulkan ${amount} ${res} (tier ${dest.tier}).`);
            return;
        }
        if (dest.type === "camp") { fightCamp(m, p, dest); return; }
        if (dest.type === "city") { siegeCity(m, p, dest); return; }
        m.phase = "back"; m.eta = travel(cdist(dest, home));
    }

    function sendBack(m, p, from) {
        if (tot(m.units) <= 0) {
            const P = state.players[p];
            P.marches.splice(P.marches.indexOf(m), 1);
            log(`${dispName(p)}: tidak ada yang selamat dari ${NODE_LABEL[from.type]}.`);
            return;
        }
        m.phase = "back";
        m.eta = travel(cdist(from, cityNode(p)));
    }

    function fightCamp(m, p, node) {
        const P = state.players[p];
        const gar = { ...GARRISON[node.tier] };
        const r = battleResolve(m.units, gar, 0, rand);
        P.stats.battles++;
        toWounded(P, r.attLoss);
        m.units = r.attSurv;
        if (r.win) {
            P.stats.wins++;
            const t = node.tier;
            m.carry = { food: 70 * t, wood: 70 * t, stone: 40 * t, gold: 35 * t };
            node.clearedUntil = state.round + RESPAWN;
            log(`⚔ ${dispName(p)} menang di camp tier ${t} (${r.rounds} ronde, rugi ${tot(r.attLoss)}). Loot diangkut pulang!`);
        } else {
            P.stats.lost += tot(r.attLoss);
            log(`💥 ${dispName(p)} kalah di camp tier ${t} — rugi ${tot(r.attLoss)} pasukan.`);
        }
        sendBack(m, p, node);
    }

    function siegeCity(m, p, node) {
        const P = state.players[p], E = state.players[node.owner];
        const wall = wallDef(E);
        const r = battleResolve(m.units, E.army, wall, rand);
        P.stats.battles++;
        toWounded(P, r.attLoss);
        toWounded(E, r.defLoss);
        E.army = r.defSurv;
        m.units = r.attSurv;
        if (r.win && tot(r.attSurv) > 0) {
            P.stats.wins++;
            const dmg = Math.min(50, 20 + r.attSurv.sie * 5);
            E.hp = Math.max(0, E.hp - dmg);
            m.carry = { food: 100, wood: 100, stone: 60, gold: 60 };
            log(`🏰 ${dispName(p)} menembus kota ${dispName(node.owner)}! Damage ${dmg} (HP lawan ${E.hp}).`);
            if (E.hp <= 0) {
                state.winner = p;
                state.reason = `Kota ${dispName(node.owner)} rata dengan tanah.`;
                log(`👑 ${state.reason}`);
            }
        } else {
            P.stats.lost += tot(r.attLoss);
            log(`🛡 Siege ${dispName(p)} gagal — pertahanan ${dispName(node.owner)} bertahan (rugi ${tot(r.attLoss)}).`);
        }
        sendBack(m, p, node);
    }

    /* ---------------- bot AI (mode AI saja, jalan di sisi host/lokal) ---------------- */

    function scheduleBot() {
        if (online || ui.botTimer || destroyed || ui.paused || ui.help) return;
        ui.botTimer = setT(() => {
            ui.botTimer = null;
            if (destroyed || !state || state.winner !== null || state.current !== 1) return;
            if (ui.help || ui.paused) { scheduleBot(); return; } // tunggu tutorial / jeda selesai
            botTurn();
        }, 700);
    }
    function cancelBot() { clearT(ui.botTimer); ui.botTimer = null; }
    function botTurn() {
        const B = state.players[1], E = state.players[0];
        const A = (x) => act(x, 1);
        if (!state.cheats.botPassive) {
            /* ekonomi: bangun slot kosong sesuai prioritas */
            const prio = ["farm", "lumber", "barracks", "quarry", "hospital", "goldmine", "warehouse", "wall"];
            let built = 0;
            for (let i = 0; i < 9 && built < 2; i++) {
                if (i === 4 || B.slots[i]) continue;
                const t = prio[i > 4 ? i - 1 : i];
                if (A({ type: "build", slot: i, btype: t })) built++;
            }
            /* upgrade: TC dulu, lalu bangunan level terendah */
            if (tcLv(B) < Math.min(MAX_LV, 1 + Math.floor(state.round / 4))) A({ type: "upgrade", slot: 4 });
            else {
                let bi = -1, bl = 99;
                B.slots.forEach((s, i) => { if (s && s.type !== "tc" && s.level < Math.min(MAX_LV, tcLv(B)) && s.level < bl) { bl = s.level; bi = i; } });
                if (bi >= 0) A({ type: "upgrade", slot: bi });
            }
            /* latih menuju komposisi target, dibatasi botCap level */
            const want = { inf: 0.4, cav: 0.25, arc: 0.25, sie: 0.1 };
            const botCap = Number.isFinite(state.botCap) ? state.botCap : BOT_CAP;
            for (let n = 0; n < 3; n++) {
                const total = tot(B.army) + tot(outUnits(B));
                if (total >= botCap) break;
                let best = "inf", gap = -1;
                for (const k of KINDS) {
                    if (k === "sie" && bLv(B, "barracks") < 2) continue;
                    const g = want[k] * Math.max(1, total) - B.army[k];
                    if (g > gap) { gap = g; best = k; }
                }
                if (!A({ type: "train", kind: best, n: 1 })) break;
            }
            /* march: gather / camp / siege */
            if (B.marches.length < MAX_MARCH && tot(B.army) >= 12) {
                const targeted = new Set(B.marches.map((m) => m.target));
                const home = cityNode(1);
                const idle = tot(B.army);
                const myPower = atkPow(mixUnits(B.army, 0.6), null, 0);
                const enemyDef = defPow(E.army, wallDef(E)) + atkPow(E.army, null, 0) * 0.5;
                const enemyCity = cityNode(0);
                const aggro = Number.isFinite(state.botAggro) ? state.botAggro : 1.25;
                if (idle >= 40 && myPower > enemyDef * aggro) {
                    A({ type: "march", target: enemyCity.id, units: mixUnits(B.army, 0.9) });
                } else {
                    const camps = state.map.nodes.filter((n) => n.type === "camp" && campAlive(n) && !targeted.has(n.id) && myPower * 0.9 > campPower(n.tier) * 1.35);
                    camps.sort((a, b) => cdist(home, a) - cdist(home, b));
                    if (camps.length && idle >= 20) A({ type: "march", target: camps[0].id, units: mixUnits(B.army, 0.6) });
                    else {
                        let lowest = RESK[0];
                        for (const k of RESK) if (B.res[k] < B.res[lowest]) lowest = k;
                        const wantType = Object.keys(RES_OF).find((t) => RES_OF[t] === lowest);
                        const resNodes = state.map.nodes.filter((n) => n.type === wantType && !targeted.has(n.id));
                        resNodes.sort((a, b) => cdist(home, a) - cdist(home, b));
                        if (resNodes.length) A({ type: "march", target: resNodes[0].id, units: mixUnits(B.army, 0.3) });
                    }
                }
            }
        }
        applyAction({ type: "end" }, 1);
    }

    /* ---------------- publish / apply / submit (pola template) ---------------- */

    function render() {
        if (!state) {
            viewEl.innerHTML = '<div style="margin:auto;color:#94a3b8;font-size:13px">Menunggu state dari host…</div>';
            return;
        }
        renderHud(); renderView(); renderSheet(); renderSide(); renderChrome();
    }
    function publish() {
        render();
        if (state && state.winner === playerIndex && !ui.counted) {
            ui.counted = true;
            try {
                const k = META.bestKey, n = parseInt(localStorage.getItem(k) || "0", 10) || 0;
                localStorage.setItem(k, String(n + 1));
            } catch (e) { /* storage tidak tersedia */ }
            // Campaign progress (AI mode / local): unlock next level
            if (!online) {
                const cleared = Math.max(1, Math.floor(state.levelNum || ui.levelNum || 1));
                if (cleared >= (progress.unlocked || 1)) {
                    progress.unlocked = cleared + 1;
                    saveProgress(progress);
                }
            }
        }
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (!state || destroyed) return;
        if (state.winner !== null && !["restart", "nextLevel", "setLevel"].includes(action.type)) return;
        const turnActions = ["build", "upgrade", "train", "march", "recall", "end"];
        if (turnActions.includes(action.type) && actor !== state.current) return;
        if (action.type === "cheat" && (online || actor !== 0)) return;
        if (["restart", "nextLevel", "setLevel"].includes(action.type) && online && actor !== 0) return;
        if (!act(action, actor)) return;
        state.v++;
        publish();
        if (!online && state.winner === null && state.current === 1) scheduleBot();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------------- rendering ---------------- */

    const ICON = {
        farm: '<path d="M-12 -4h24M-12 2h24M-12 8h24" stroke="#a16207" stroke-width="2.5" fill="none"/><path d="M-8 -7v-4M-2 -7v-4M4 -7v-4M10 -7v-4" stroke="#eab308" stroke-width="2"/><circle cx="-8" cy="-13" r="2" fill="#fde047"/><circle cx="-2" cy="-13" r="2" fill="#fde047"/><circle cx="4" cy="-13" r="2" fill="#fde047"/><circle cx="10" cy="-13" r="2" fill="#fde047"/>',
        forest: '<path d="M-13 9 L-5 -9 L3 9 Z" fill="#15803d" stroke="#bbf7d0" stroke-width="1.5"/><path d="M-1 11 L7 -10 L15 11 Z" fill="#16a34a" stroke="#bbf7d0" stroke-width="1.5"/><rect x="-9" y="9" width="4" height="5" fill="#78350f"/><rect x="5" y="11" width="4" height="5" fill="#78350f"/>',
        quarry: '<path d="M-14 9 L-5 -7 L4 9 Z" fill="#6b7280" stroke="#e5e7eb" stroke-width="1.5"/><path d="M-2 11 L7 -3 L16 11 Z" fill="#9ca3af" stroke="#f3f4f6" stroke-width="1.5"/>',
        gold: '<circle r="10" fill="#b45309" stroke="#fde68a" stroke-width="2"/><circle r="5" fill="#fbbf24" stroke="#fde68a" stroke-width="1.5"/>',
        camp: '<path d="M-12 9 L0 -10 L12 9 Z" fill="#7f1d1d" stroke="#fecaca" stroke-width="2"/><line x1="0" y1="-10" x2="0" y2="9" stroke="#fecaca" stroke-width="1.5"/><path d="M8 -16 L17 -13 L8 -10 Z" fill="#ef4444"/><line x1="8" y1="-3" x2="8" y2="-16" stroke="#fecaca" stroke-width="2"/>',
        city: '<rect x="-16" y="-3" width="32" height="16" rx="2" fill="CUR" stroke="#e5e7eb" stroke-width="1.5"/><path d="M-16 -3h5v-4h5v4h5v-4h5v4h5v-4h5v4h2" fill="none" stroke="#e5e7eb" stroke-width="1.5"/><rect x="-21" y="-8" width="8" height="21" fill="CUR" stroke="#e5e7eb" stroke-width="1.5"/><rect x="13" y="-8" width="8" height="21" fill="CUR" stroke="#e5e7eb" stroke-width="1.5"/><rect x="-4" y="4" width="8" height="9" rx="2" fill="#0b1020"/><line x1="0" y1="-7" x2="0" y2="-19" stroke="#e5e7eb" stroke-width="1.5"/><path d="M0 -19 L10 -16 L0 -13 Z" fill="#fbbf24"/>',
        tc: '<rect x="-14" y="-2" width="28" height="14" rx="2" fill="#4c1d95" stroke="#ddd6fe" stroke-width="1.5"/><rect x="-19" y="-7" width="7" height="19" fill="#5b21b6" stroke="#ddd6fe" stroke-width="1.5"/><rect x="12" y="-7" width="7" height="19" fill="#5b21b6" stroke="#ddd6fe" stroke-width="1.5"/><path d="M0 -18 L9 -15 L0 -12 Z" fill="#fbbf24"/><line x1="0" y1="-6" x2="0" y2="-18" stroke="#ddd6fe" stroke-width="1.5"/>',
        goldmine: '<circle cx="4" cy="4" r="7" fill="#b45309" stroke="#fde68a" stroke-width="1.5"/><circle cx="4" cy="4" r="3.5" fill="#fbbf24"/><path d="M-14 -8 L2 -2 M-10 -12 L-14 -8 L-9 -4" stroke="#e5e7eb" stroke-width="2.5" fill="none"/>',
        barracks: '<path d="M-10 10 L8 -10 M10 10 L-8 -10" stroke="#e5e7eb" stroke-width="3"/><path d="M-12 12 h6 M6 12 h6" stroke="#fbbf24" stroke-width="3"/><circle r="3" fill="#7f1d1d" stroke="#fecaca" stroke-width="1.5"/>',
        hospital: '<rect x="-12" y="-10" width="24" height="22" rx="4" fill="#0f2b26" stroke="#6ee7b7" stroke-width="1.5"/><path d="M0 -5 v12 M-6 1 h12" stroke="#34d399" stroke-width="3.5"/>',
        warehouse: '<rect x="-13" y="-6" width="26" height="18" rx="2" fill="#3f2d12" stroke="#fcd34d" stroke-width="1.5"/><path d="M-13 -6 L0 -14 L13 -6" fill="#5b4310" stroke="#fcd34d" stroke-width="1.5"/><path d="M-4 12 v-8 h8 v8" fill="none" stroke="#fcd34d" stroke-width="1.5"/>',
        wall: '<rect x="-15" y="-6" width="30" height="18" fill="#334155" stroke="#cbd5e1" stroke-width="1.5"/><path d="M-15 0h30M-15 6h30M-8 -6v6M0 0v6M8 -6v6M-8 6v6M8 6v6" stroke="#cbd5e1" stroke-width="1"/><path d="M-15 -6h5v-4h5v4h5v-4h5v4h5v-4h5v4" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>',
    };
    const TIER_COL = { 1: "#4ade80", 2: "#fbbf24", 3: "#f87171" };
    const cityIcon = (p) => ICON.city.replaceAll("CUR", P_COLOR[p]);
    const px = (c) => c * CELL + CELL / 2;

    function renderHud() {
        const me = state.players[playerIndex], en = state.players[1 - playerIndex];
        const cap = capOf(me);
        const dot = { food: "#fbbf24", wood: "#34d399", stone: "#94a3b8", gold: "#fde047" };
        const nm = { food: "Makanan", wood: "Kayu", stone: "Batu", gold: "Emas" };
        const myTurn = state.current === playerIndex && state.winner === null;
        const statusTxt = state.winner !== null
            ? (state.winner === playerIndex ? "Menang!" : "Kalah")
            : myTurn ? "Giliranmu" : online ? "Giliran lawan" : "Bot bergerak…";
        let wins = 0;
        try { wins = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (e) { /* storage unavailable */ }
        let h = "";
        for (const k of RESK)
            h += `<span class="roe-chip" data-hud="${k}"><i style="background:${dot[k]}"></i>${nm[k]} <b>${Math.floor(me.res[k])}</b><small>/${cap}</small></span>`;
        h += `<span class="roe-chip roe-res-compact" data-hud="res">${RESK.map((k) => `<i style="background:${dot[k]}"></i><b>${Math.floor(me.res[k])}</b>`).join("")}</span>`;
        h += `<span class="roe-chip">Pasukan <b>${tot(me.army)}</b>${tot(outUnits(me)) ? `<small>+${tot(outUnits(me))} di lapangan</small>` : ""}</span>`;
        h += `<span class="roe-chip">HP <b style="color:${me.hp > 40 ? "var(--ok)" : "var(--bad)"}">${me.hp}</b></span>`;
        if (tot(me.wounded)) h += `<span class="roe-chip" data-hud="wounded">Luka <b>${tot(me.wounded)}</b><small>/${hospCap(me)}</small></span>`;
        h += `<span class="roe-chip" style="border-color:${P_COLOR[1 - playerIndex]}55">Lawan HP <b>${en.hp}</b></span>`;
        h += `<span class="roe-chip game-status" data-hud="status"><i class="game-status-dot"></i><span>${statusTxt}</span></span>`;
        const lvlLabel = state.levelEndless ? `Endless ${state.levelNum}` : `Level ${state.levelNum}/${CAMPAIGN_LEVELS}`;
        h += `<span class="roe-chip" data-hud="round">R${state.round} • ${lvlLabel}</span>`;
        h += `<span class="roe-chip" data-hud="best">${online ? "Multiplayer" : "Campaign"} • Menang <b>${wins}</b></span>`;
    }

    function renderView() {
        viewEl.innerHTML = ui.tab === "map" ? mapSvg() : citySvg();
    }

    function mapSvg() {
        const me = playerIndex;
        let s = `<svg viewBox="0 0 ${MAPW} ${MAPH}" role="img" aria-label="Peta dunia">`;
        s += `<rect width="${MAPW}" height="${MAPH}" fill="#0d1530"/>`;
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++)
            s += `<circle cx="${px(c)}" cy="${px(r)}" r="1.1" fill="#ffffff09"/>`;
        /* rute march kedua pemain */
        for (const p of [0, 1]) for (const m of state.players[p].marches) {
            const dest = m.phase === "back" ? cityNode(p) : nodeById(m.target);
            if (!dest) continue;
            s += `<line class="roe-route" x1="${px(m.pos.x)}" y1="${px(m.pos.y)}" x2="${px(dest.col)}" y2="${px(dest.row)}" stroke="${P_COLOR[p]}" stroke-width="1.5" stroke-dasharray="5 5" opacity=".5"/>`;
        }
        /* nodes */
        for (const n of state.map.nodes) {
            const x = px(n.col), y = px(n.row);
            const dead = n.type === "camp" && !campAlive(n);
            s += `<g class="roe-node" data-node="${n.id}" transform="translate(${x} ${y})" opacity="${dead ? 0.3 : 1}"><title>${NODE_LABEL[n.type]}${n.tier ? " tier " + n.tier : ""}</title>`;
            s += `<circle class="roe-hit" r="22" fill="transparent" stroke="transparent"/>`;
            if (n.type === "city") {
                s += `<circle r="24" fill="${P_COLOR[n.owner]}14" stroke="${P_COLOR[n.owner]}" stroke-width="2"/>` + cityIcon(n.owner);
                s += `<rect x="-20" y="18" width="40" height="4" rx="2" fill="#0b1020"/><rect x="-20" y="18" width="${40 * state.players[n.owner].hp / CITY_HP}" height="4" rx="2" fill="${state.players[n.owner].hp > 40 ? "#34d399" : "#f87171"}"/>`;
                s += `<text y="34" text-anchor="middle" font-size="10" fill="#cbd5e1">${n.owner === me ? " Kotamu" : " " + dispName(n.owner)}</text>`;
            } else {
                s += ICON[n.type] || "";
                if (!dead) s += `<circle cx="14" cy="-14" r="6.5" fill="#0b1020" stroke="${TIER_COL[n.tier]}" stroke-width="1.5"/><text x="14" y="-11" text-anchor="middle" font-size="8.5" font-weight="700" fill="${TIER_COL[n.tier]}">${n.tier}</text>`;
            }
            if (ui.sheet && ui.sheet.kind === "node" && ui.sheet.id === n.id)
                s += `<circle r="25" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="5 4"/>`;
            s += `</g>`;
        }
        /* token march */
        for (const p of [0, 1]) for (const m of state.players[p].marches) {
            const x = px(m.pos.x), y = px(m.pos.y);
            s += `<g transform="translate(${x} ${y})" pointer-events="none"><circle r="10" fill="${P_COLOR[p]}" stroke="#fff" stroke-width="1.5"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">${tot(m.units)}</text>${m.carry ? '<circle cx="9" cy="-9" r="4" fill="#fbbf24" stroke="#0b1020"/>' : ""}</g>`;
        }
        /* cursor keyboard/virtual */
        s += `<circle cx="${px(ui.cursor.col)}" cy="${px(ui.cursor.row)}" r="24" fill="none" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8" pointer-events="none"/>`;
        s += `</svg>`;
        return s;
    }

    function citySvg() {
        const me = state.players[playerIndex];
        let s = `<svg viewBox="0 0 ${MAPW} ${MAPH}" role="img" aria-label="Kota">`;
        s += `<rect width="${MAPW}" height="${MAPH}" fill="#0d1530"/>`;
        s += `<text x="20" y="30" font-size="12" fill="#94a3b8">Kota ${dispName(playerIndex)} — ketuk slot untuk membangun / upgrade</text>`;
        const cx = [180, 360, 540], cy = [140, 280, 420];
        for (let i = 0; i < 9; i++) {
            const x = cx[i % 3], y = cy[Math.floor(i / 3)];
            const b = me.slots[i];
            const sel = ui.sheet && (ui.sheet.kind === "slot" || ui.sheet.kind === "build") && ui.sheet.idx === i;
            const cur = ui.cityCursor === i;
            s += `<g class="roe-slot" data-slot="${i}" transform="translate(${x} ${y})">`;
            s += `<rect x="-70" y="-56" width="140" height="112" rx="14" fill="#101a36" stroke="${sel ? "#fbbf24" : cur ? "#fbbf2488" : b && b.type === "tc" ? P_COLOR[playerIndex] + "88" : "#ffffff1c"}" stroke-width="${sel || cur ? 2 : 1.2}" ${b ? "" : 'stroke-dasharray="6 5"'}/>`;
            if (b) {
                s += `<g transform="translate(0 -12) scale(1.5)">${b.type === "tc" ? ICON.tc : ICON[b.type]}</g>`;
                s += `<text y="30" text-anchor="middle" font-size="11" font-weight="700" fill="#e5e7eb">${BUILD[b.type].label}</text>`;
                for (let l = 0; l < MAX_LV; l++)
                    s += `<circle cx="${-18 + l * 9}" cy="42" r="3" fill="${l < b.level ? "#fbbf24" : "#ffffff20"}"/>`;
            } else {
                s += `<text y="6" text-anchor="middle" font-size="26" fill="#475569">+</text><text y="30" text-anchor="middle" font-size="10" fill="#475569">slot kosong</text>`;
            }
            s += `</g>`;
        }
        s += `</svg>`;
        return s;
    }

    function composerHtml(node) {
        const me = state.players[playerIndex];
        const myTurn = state.current === playerIndex && state.winner === null;
        const units = mixUnits(me.army, ui.frac);
        const n = tot(units);
        const eta = travel(cdist(cityNode(playerIndex), node));
        let h = `<div class="roe-row">`;
        for (const f of [0.25, 0.5, 1])
            h += `<button class="roe-btn ${ui.frac === f ? "on" : ""}" type="button" data-act="frac" data-frac="${f}">${f * 100}%</button>`;
        h += `</div><p class="info">Dikirim: ${KINDS.filter((k) => units[k] > 0).map((k) => units[k] + " " + TROOPS[k].label).join(", ") || "—"} • tiba ${eta} giliran • pulang ${eta} giliran.</p>`;
        const full = me.marches.length >= MAX_MARCH;
        h += `<div class="roe-row"><button class="roe-btn primary" type="button" data-act="march" data-target="${node.id}" ${!myTurn || n <= 0 || full ? "disabled" : ""}>Kirim ${n} pasukan</button><button class="roe-btn" type="button" data-act="closeSheet">Batal (Esc)</button></div>`;
        if (full) h += `<p class="info" style="color:var(--bad)">Maksimal ${MAX_MARCH} barisan di lapangan.</p>`;
        if (!myTurn) h += `<p class="info">Tunggu giliranmu.</p>`;
        return h;
    }

    function renderSheet() {
        if (!ui.sheet || !state) { sheetEl.hidden = true; sheetEl.innerHTML = ""; return; }
        const me = state.players[playerIndex];
        let h = "";
        if (ui.sheet.kind === "node") {
            const node = nodeById(ui.sheet.id);
            if (!node) { ui.sheet = null; sheetEl.hidden = true; return; }
            h += `<h3>${NODE_LABEL[node.type]}${node.tier ? " — tier " + node.tier : ""}</h3>`;
            if (node.type === "city" && node.owner === playerIndex) {
                h += `<p class="info">Ini kotamu. Kelola bangunan di tab Kota.</p><div class="roe-row"><button class="roe-btn primary" type="button" data-act="tab" data-tab="city">Buka Kota</button><button class="roe-btn" type="button" data-act="closeSheet">Tutup</button></div>`;
            } else if (RES_OF[node.type]) {
                const res = RES_OF[node.type];
                h += `<p class="info">Hasil: <b>${(res === "gold" ? 60 : 120) * node.tier} ${res}</b> per ekspedisi. Pasukan otomatis pulang setelah mengumpulkan.</p>` + composerHtml(node);
            } else if (node.type === "camp") {
                if (!campAlive(node)) {
                    h += `<p class="info">Camp sudah ditaklukkan — respawn ronde ${node.clearedUntil}.</p><div class="roe-row"><button class="roe-btn" type="button" data-act="closeSheet">Tutup</button></div>`;
                } else {
                    const g = GARRISON[node.tier];
                    const [txt, col] = odds(atkPow(mixUnits(me.army, ui.frac), g, 0), campPower(node.tier));
                    h += `<p class="info">Garnisun: ${tot(g)} pasukan. Loot: ${70 * node.tier} makanan/kayu, ${40 * node.tier} batu, ${35 * node.tier} emas. Peluang: <b style="color:${col}">${txt}</b>.</p>` + composerHtml(node);
                }
            } else if (node.type === "city") {
                const E = state.players[node.owner];
                const [txt, col] = odds(atkPow(mixUnits(me.army, ui.frac), E.army, wallDef(E)), defPow(E.army, wallDef(E)) + atkPow(E.army, null, 0) * 0.5);
                h += `<p class="info">Kota ${dispName(node.owner)} — HP ${E.hp}, garnisun ${tot(E.army)} + tembok ${wallDef(E)}. Menang siege = damage 20 (+5/siege yang selamat). Peluang: <b style="color:${col}">${txt}</b>.</p>` + composerHtml(node);
            }
        } else if (ui.sheet.kind === "slot") {
            const i = ui.sheet.idx, b = me.slots[i];
            if (!b) { ui.sheet = { kind: "build", idx: i }; return renderSheet(); }
            const max = b.type === "tc" ? MAX_LV : Math.min(MAX_LV, tcLv(me));
            const cost = costFor(b.type, b.level + 1);
            const myTurn = state.current === playerIndex && state.winner === null;
            h += `<h3>${BUILD[b.type].label} — level ${b.level}</h3><p class="info">${BUILD[b.type].desc}</p>`;
            if (b.level >= max) {
                h += `<p class="info">${b.level >= MAX_LV ? "Sudah level maksimal." : "Butuh Town Center level " + (b.level + 1) + "."}</p><div class="roe-row"><button class="roe-btn" type="button" data-act="closeSheet">Tutup</button></div>`;
            } else {
                const ok = myTurn && canPay(me, cost);
                h += `<div class="roe-row"><button class="roe-btn primary" type="button" data-act="upgrade" data-slot="${i}" ${ok ? "" : "disabled"}>Upgrade ke Lv ${b.level + 1} — ${cost.food}m ${cost.wood}k ${cost.stone}b</button><button class="roe-btn" type="button" data-act="closeSheet">Tutup</button></div>`;
            }
        } else if (ui.sheet.kind === "build") {
            const i = ui.sheet.idx;
            const myTurn = state.current === playerIndex && state.winner === null;
            h += `<h3>Bangun di slot ${i + 1}</h3><p class="info">Pilih bangunan (biaya = level 1).</p><div class="roe-bgrid">`;
            for (const t of BUILD_MENU) {
                const c = costFor(t, 1);
                const ok = myTurn && canPay(me, c);
                h += `<button type="button" data-act="build" data-slot="${i}" data-btype="${t}" ${ok ? "" : "disabled"}>${BUILD[t].label}<small>${c.food}m ${c.wood}k ${c.stone ? c.stone + "b" : ""}</small></button>`;
            }
            h += `</div><div class="roe-row"><button class="roe-btn" type="button" data-act="closeSheet">Batal</button></div>`;
        }
        sheetEl.innerHTML = h;
        sheetEl.hidden = false;
    }

    function renderSide() {
        const me = state.players[playerIndex];
        const myTurn = state.current === playerIndex && state.winner === null;
        const bl = bLv(me, "barracks");
        let h = "";
        if (!online && state) {
            const lvlLabel = state.levelEndless ? `Endless ${state.levelNum}` : `Level ${state.levelNum}/${CAMPAIGN_LEVELS}`;
            const canPrev = (state.levelNum || 1) > 1;
            const canNext = (state.levelNum || 1) < Math.max(1, Math.floor(progress.unlocked || 1));
            h += `<div class="roe-card"><h3>Campaign</h3><div class="roe-mrow"><b>${lvlLabel}</b><span style="color:var(--mut)">${state.levelName || ""}</span></div><p class="info" style="font-size:11px;color:var(--mut);margin:4px 0 0">${state.levelBriefing || ""}</p><div class="roe-mrow" style="margin-top:6px;gap:6px"><button class="roe-mini" type="button" data-act="setLevel" data-level="${Math.max(1,(state.levelNum||1)-1)}" ${canPrev?"":"disabled"}>Prev</button><span style="font-size:11px;color:var(--mut)">Progres ${Math.min(progress.unlocked || 1, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}</span><button class="roe-mini" type="button" data-act="setLevel" data-level="${Math.min(Math.max(1,Math.floor(progress.unlocked||1)), (state.levelNum||1)+1)}" ${canNext?"":"disabled"}>Next</button></div></div>`;
        }
        h += `<div class="roe-card"><h3>Pasukan ${bl ? `(Barracks Lv ${bl}, diskon ${Math.round((1 - Math.max(0.6, 1 - 0.08 * (bl - 1))) * 100)}%)` : ""}</h3>`;
        if (!bl) h += `<p class="info" style="font-size:11px;color:var(--mut)">Bangun <b>Barracks</b> di Kota untuk melatih pasukan.</p>`;
        for (const k of KINDS) {
            const c = bl ? trainCostFor(bl, k, 1) : TRAIN_COST[k];
            const lock = k === "sie" && bl < 2;
            const ok = myTurn && bl > 0 && !lock && canPay(me, c);
            h += `<div class="roe-trow"><span class="nm">${TROOPS[k].label} <b>${me.army[k]}</b>${me.wounded[k] ? ` <small>luka ${me.wounded[k]}</small>` : ""}<small> ${c.food}m ${c.wood}k ${c.stone ? c.stone + "b" : ""}${lock ? " • Barracks Lv2" : ""}</small></span><button class="roe-mini" type="button" data-act="train" data-kind="${k}" data-n="1" ${ok ? "" : "disabled"}>×${BATCH}</button><button class="roe-mini" type="button" data-act="train" data-kind="${k}" data-n="3" ${myTurn && bl > 0 && !lock && canPay(me, trainCostFor(bl, k, 3)) ? "" : "disabled"}>×${BATCH * 3}</button></div>`;
        }
        h += `</div><div class="roe-card"><h3>Barisan (${me.marches.length}/${MAX_MARCH})</h3>`;
        if (!me.marches.length) h += `<p style="font-size:11px;color:var(--mut);margin:2px 0">Tidak ada pasukan di lapangan.</p>`;
        for (const m of me.marches) {
            const dest = m.phase === "back" ? cityNode(playerIndex) : nodeById(m.target);
            const icon = m.phase === "back" ? "[kembali]" : RES_OF[dest?.type] ? "[kumpul]" : "[serang]";
            h += `<div class="roe-mrow"><span>${icon} ${dest ? NODE_LABEL[dest.type] : "?"} • ${tot(m.units)} pasukan • ${m.eta} giliran</span>${m.phase === "out" ? `<button class="roe-mini" type="button" data-act="recall" data-id="${m.id}" ${myTurn ? "" : "disabled"}>Tarik</button>` : ""}</div>`;
        }
        h += `</div><div class="roe-card"><h3>Catatan</h3><div class="roe-log">`;
        h += state.log.slice(0, 8).map((l) => `<div><span class="r">R${l.r}</span>${l.m}</div>`).join("") || "—";
        h += `</div></div>`;
        sideEl.innerHTML = h;
    }

        function hint() {
        const me = state.players[playerIndex];
        const prefix = (!online && state) ? "[L" + state.levelNum + " " + state.levelName + "] " : "";
        if (state.winner !== null) return prefix + "Pertandingan selesai.";
        if (state.current !== playerIndex) return prefix + (online ? "Menunggu giliran lawan..." : "Bot sedang bergerak...");
        if (!bLv(me, "barracks")) return prefix + "Langkah 1: buka tab Kota, bangun Farm, Lumber Mill, dan Barracks.";
        if (tot(me.army) < 10) return prefix + "Langkah 2: latih pasukan di kartu Pasukan (kanan/bawah).";
        if (!me.marches.length) return prefix + "Langkah 3: ketuk node peta (ladang/camp) lalu Kirim. Klik ganda = kirim 50% otomatis.";
        return prefix + "Akhiri giliran (E) agar produksi masuk & pasukan bergerak.";
    }

function renderChrome() {
        const myTurn = state.current === playerIndex && state.winner === null;
        appEl.classList.toggle("myturn", myTurn);
        appEl.classList.toggle("wait", !myTurn && state.winner === null);
        appEl.classList.toggle("pad-on", ui.pad);
        if (endBtn) endBtn.disabled = !myTurn || ui.help || ui.cheat || ui.paused;
        if (surrBtn) {
            surrBtn.classList.toggle("armed", ui.surrArm);
            surrBtn.title = ui.surrArm ? "Ketuk lagi untuk konfirmasi menyerah" : "Menyerah";
            surrBtn.disabled = state.winner !== null;
        }
        noteEl.textContent = hint();
        for (const b of root.querySelectorAll('[data-act="tab"]')) b.classList.toggle("on", b.dataset.tab === ui.tab);
        const cheatsBtn = $("[data-cheats]");
        if (cheatsBtn) { cheatsBtn.disabled = online; cheatsBtn.classList.toggle("on", ui.cheat && !online); }
        const newMapBtn = $("[data-newmap]"); if (newMapBtn) newMapBtn.hidden = online && !room.isHost;
        const pauseBtn = $("[data-pause]");
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ui.paused ? "Lanjut" : "Jeda";
            pauseBtn.setAttribute("aria-label", ui.paused ? "Lanjut" : "Jeda");
            pauseBtn.disabled = online;
            pauseBtn.classList.toggle("on", ui.paused);
        }
        const padBtn = $("[data-padbtn]");
        if (padBtn) padBtn.classList.toggle("on", ui.pad);
        /* Overlays suppress each other; HUD labels are updated on the label
           span so the icon is never destroyed. */
        helpOv.hidden = !ui.help;
        cheatOv.hidden = !ui.cheat || online || ui.help;
        pauseOv.hidden = !ui.paused || ui.help || ui.cheat;
        $("[data-helpcolor]").textContent = P_NAME_COLOR[playerIndex];
        const passiveBtn = $("[data-passive]");
        if (passiveBtn) {
            setToggleLabel(passiveBtn, "Bot pasif: " + (state.cheats.botPassive ? "ON" : "OFF"));
            passiveBtn.classList.toggle("on", Boolean(state.cheats.botPassive));
            const em = passiveBtn.querySelector("em");
            if (em) em.textContent = state.cheats.botPassive ? "ON" : "OFF";
        }
        const showEnd = state.winner !== null && !ui.endClosed;
        endOv.hidden = !showEnd || ui.help || ui.cheat || ui.paused;
        if (showEnd) {
            const win = state.winner === playerIndex;
            const t = $("[data-endtitle]");
            t.textContent = win ? "Kemenangan!" : "Kekalahan";
            t.className = "roe-endtitle " + (win ? "win" : "lose");
            const me = state.players[playerIndex];
            $("[data-endsub]").textContent = `${state.reason} Ronde ${state.round} • ${me.stats.wins} menang dari ${me.stats.battles} pertempuran.`;
            const hostCan = !online || room.isHost;
            const nextBtn = $("[data-nextbtn]");
            if (nextBtn) {
                nextBtn.hidden = !hostCan;
                const lbl = nextBtn.querySelector(".gui-btn-label");
                if (lbl) lbl.textContent = online ? "Match baru" : (win ? (state.levelNum >= CAMPAIGN_LEVELS ? "Level Endless Berikutnya" : "Level Berikutnya") : "Coba Lagi");
            }
            const restartBtn = endOv ? endOv.querySelector('[data-act="restart"]') : null;
            if (restartBtn) restartBtn.hidden = !hostCan;
            const waitEl = $("[data-endwait]");
            if (waitEl) waitEl.hidden = hostCan;
            const note = $("[data-over-note]");
            if (note) {
                if (!online && win && state.levelNum === CAMPAIGN_LEVELS) note.textContent = "Kamu menaklukkan semua 100 level campaign! Level 101+ adalah mode endless acak terkurasi (deterministik).";
                else if (!online && win && state.levelNum > CAMPAIGN_LEVELS) note.textContent = `Endless level ${state.levelNum} selesai. Siap untuk level ${state.levelNum + 1}?`;
                else if (!online && win) note.textContent = `Level ${state.levelNum} selesai. Level ${state.levelNum + 1} terbuka.`;
                else if (!online && !win) note.textContent = `Gagal di level ${state.levelNum}. Coba lagi dengan strategi berbeda.`;
                else note.textContent = "";
            }
        }
    }

    /* ---------------- overlay state ---------------- */

    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) {
            ui.cheat = false; ui.paused = false; resumeTimers(); cancelBot();
        } else if (!online && state?.current === 1) scheduleBot();
        render();
    }
    function toggleCheat(on) {
        if (online) return;
        ui.cheat = typeof on === "boolean" ? on : !ui.cheat;
        if (ui.cheat) { ui.help = false; ui.paused = false; resumeTimers(); }
        render();
    }
    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !ui.paused;
        if (next === ui.paused) return;
        ui.paused = next;
        if (ui.paused) { pauseTimers(); cancelBot(); }
        else { resumeTimers(); if (!ui.help && state?.current === 1) scheduleBot(); }
        render();
    }
    function restartGame() {
        ui.help = false; ui.cheat = false; ui.paused = false; resumeTimers();
        cancelBot();
        clearT(ui.surrTimer); ui.surrTimer = null; ui.surrArm = false;
        submitAction({ type: "restart" });
    }

    /* ---------------- interaksi UI ---------------- */

    function openNodeSheet(id) {
        ui.sheet = { kind: "node", id };
        render();
    }
    function closeSheet() { ui.sheet = null; render(); }
    function moveCursor(dc, dr) {
        if (ui.tab === "map") {
            ui.cursor.col = Math.max(0, Math.min(COLS - 1, ui.cursor.col + dc));
            ui.cursor.row = Math.max(0, Math.min(ROWS - 1, ui.cursor.row + dr));
        } else {
            const c = ui.cityCursor % 3, r = Math.floor(ui.cityCursor / 3);
            ui.cityCursor = Math.max(0, Math.min(2, r + dr)) * 3 + Math.max(0, Math.min(2, c + dc));
        }
        render();
    }
    function confirmPrimary() {
        if (!state) return;
        if (ui.sheet?.kind === "node") {
            const btn = sheetEl.querySelector('[data-act="march"]:not([disabled])');
            if (btn) { btn.click(); return; }
        }
        if (ui.sheet?.kind === "slot") {
            const btn = sheetEl.querySelector('[data-act="upgrade"]:not([disabled])');
            if (btn) { btn.click(); return; }
        }
        activateCursor();
    }
    function activateCursor() {
        if (ui.tab === "map") {
            const n = state.map.nodes.find((x) => x.col === ui.cursor.col && x.row === ui.cursor.row);
            if (n) openNodeSheet(n.id);
            else noteEl.textContent = "Tidak ada node di sel ini — gerakkan cursor ke ikon.";
        } else {
            const b = state.players[playerIndex].slots[ui.cityCursor];
            ui.sheet = b ? { kind: "slot", idx: ui.cityCursor } : { kind: "build", idx: ui.cityCursor };
            render();
        }
    }
    function quickMarch(nodeId) {
        if (!state || state.current !== playerIndex || state.winner !== null) return;
        const node = nodeById(nodeId);
        if (!node || (node.type === "city" && node.owner === playerIndex)) return;
        if (node.type === "camp" && !campAlive(node)) return;
        submitAction({ type: "march", target: nodeId, units: mixUnits(state.players[playerIndex].army, 0.5) });
        ui.sheet = null;
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheat(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const el = t.closest("[data-act]");
        if (el && el.dataset.act === "closeCheat") { toggleCheat(false); return; }
        if (ui.help || ui.paused || (ui.cheat && el?.dataset.act !== "cheat")) return;
        const nodeG = t.closest("[data-node]");
        if (nodeG && state) { openNodeSheet(nodeG.dataset.node); return; }
        const slotG = t.closest("[data-slot]");
        if (slotG && (!el || el.dataset.act === "build" || el.dataset.act === "upgrade")) {
            if (!el && state) {
                const i = parseInt(slotG.dataset.slot, 10);
                ui.cityCursor = i;
                ui.sheet = state.players[playerIndex].slots[i] ? { kind: "slot", idx: i } : { kind: "build", idx: i };
                render();
                return;
            }
        }
        if (!el) return;
        const a = el.dataset.act;
        if (a === "help") toggleHelp();
        else if (a === "closeHelp") toggleHelp(false);
        else if (a === "cheatToggle") toggleCheat();
        else if (a === "closeCheat") toggleCheat(false);
        else if (a === "closeEnd") { ui.endClosed = true; render(); }
        else if (a === "nextOrRetry") {
            if (!state) return;
            const won = state.winner === playerIndex;
            if (online) { restartGame(); return; }
            if (won) submitAction({ type: "nextLevel" });
            else submitAction({ type: "restart" });
        }
        else if (a === "padToggle") { ui.pad = !ui.pad; render(); }
        else if (a === "tab") { ui.tab = el.dataset.tab; ui.sheet = null; render(); }
        else if (a === "pad") {
            const k = el.dataset.k;
            if (k === "up") moveCursor(0, -1);
            else if (k === "down") moveCursor(0, 1);
            else if (k === "left") moveCursor(-1, 0);
            else if (k === "right") moveCursor(1, 0);
            else if (k === "a") confirmPrimary();
            else if (k === "b") { if (ui.sheet) closeSheet(); else if (ui.cheat) toggleCheat(false); }
        }
        else if (a === "frac") { ui.frac = parseFloat(el.dataset.frac); render(); }
        else if (a === "closeSheet") closeSheet();
        else if (a === "surrender") {
            if (!state || state.winner !== null) return;
            if (!ui.surrArm) {
                ui.surrArm = true; render();
                clearT(ui.surrTimer);
                ui.surrTimer = setT(() => { ui.surrTimer = null; ui.surrArm = false; if (!destroyed) render(); }, 2500);
            } else { ui.surrArm = false; submitAction({ type: "surrender" }); }
        }
        else if (a === "restart") restartGame();
        else if (a === "setLevel") {
            if (online) return;
            const lvl = parseInt(el.dataset.level, 10);
            if (Number.isFinite(lvl)) submitAction({ type: "setLevel", level: lvl });
        }
        else if (!state || ui.help || ui.paused || (ui.cheat && a !== "cheat")) return;
        else if (a === "build") { submitAction({ type: "build", slot: parseInt(el.dataset.slot, 10), btype: el.dataset.btype }); ui.sheet = { kind: "slot", idx: parseInt(el.dataset.slot, 10) }; render(); }
        else if (a === "upgrade") submitAction({ type: "upgrade", slot: parseInt(el.dataset.slot, 10) });
        else if (a === "train") submitAction({ type: "train", kind: el.dataset.kind, n: parseInt(el.dataset.n, 10) });
        else if (a === "march") {
            const node = nodeById(el.dataset.target);
            if (node) { submitAction({ type: "march", target: node.id, units: mixUnits(state.players[playerIndex].army, ui.frac) }); ui.sheet = null; render(); }
        }
        else if (a === "recall") submitAction({ type: "recall", id: parseInt(el.dataset.id, 10) });
        else if (a === "end") submitAction({ type: "end" });
        else if (a === "cheat") { if (!online) submitAction({ type: "cheat", cheat: el.dataset.cheat }); }
    }

    function handleDblClick(event) {
        const g = event.target.closest("[data-node]");
        if (g) quickMarch(g.dataset.node);
    }
    function handleContext(event) {
        if (ui.sheet) { event.preventDefault(); closeSheet(); }
    }
    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const tag = (event.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        const k = event.key, code = event.code || "";
        /* Keyboard priority: help -> cheats -> pause -> Escape -> game actions. */
        if (code === "KeyH" || k === "h" || k === "H" || k === "?") {
            if (!event.repeat) toggleHelp();
            event.preventDefault(); return;
        }
        if (code === "KeyC" || k === "c" || k === "C" || k === "f" || k === "F") {
            if (!event.repeat && !ui.help && !ui.paused) toggleCheat();
            event.preventDefault(); return;
        }
        if (code === "KeyP" || k === "p" || k === "P") {
            if (!event.repeat && !ui.help && !ui.cheat) togglePause();
            event.preventDefault(); return;
        }
        if (k === "Escape") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheat) toggleCheat(false);
            else if (ui.paused) togglePause(false);
            else if (ui.sheet) closeSheet();
            event.preventDefault(); return;
        }
        if (ui.help || ui.cheat || ui.paused) {
            if (k === "Enter" && ui.help) toggleHelp(false);
            event.preventDefault(); return;
        }
        if (code === "KeyR" || k === "r" || k === "R") { restartGame(); event.preventDefault(); return; }
        const map = {
            ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
            w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
        };
        if (map[k]) { moveCursor(map[k][0], map[k][1]); event.preventDefault(); return; }
        if (k === "Enter" || k === " ") { confirmPrimary(); event.preventDefault(); return; }
        if (k === "e" || k === "E") { if (state && state.current === playerIndex && state.winner === null) submitAction({ type: "end" }); event.preventDefault(); return; }
        if (k === "1") { ui.tab = "map"; ui.sheet = null; render(); return; }
        if (k === "2") { ui.tab = "city"; ui.sheet = null; render(); return; }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("dblclick", handleDblClick);
    root.addEventListener("contextmenu", handleContext);
    window.addEventListener("keydown", handleKey);

    /* ---------------- init: online (host/guest) vs AI ---------------- */

    function startCampaignLevel(levelNum, announce) {
        const lvl = Math.max(1, Math.floor(levelNum || 1));
        const def = getLevelDef(lvl);
        state = newState(def, lvl);
        ui.levelNum = lvl;
        ui.sheet = null; ui.endClosed = false; ui.counted = false; ui.surrArm = false;
        const h = cityNode(playerIndex);
        ui.cursor = { col: h.col, row: h.row };
        if (announce) {
            log(`Level ${state.levelNum}: ${state.levelName}. ${state.levelBriefing}`);
            log(`Peta #${state.seed}. ${dispName(state.first)} jalan duluan.`);
        }
        publish();
        if (!online && state.current === 1) scheduleBot();
    }

    if (online) {
        room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (room.isHost) {
            // Online keeps balanced random matches (campaign is local AI mode)
            const seed = (Date.now() ^ (Math.random() * 0xffffff)) >>> 0;
            state = newState({ id: 1, seed, name: "Multiplayer", briefing: "Pertarungan multiplayer.", pRes: { ...START_RES }, eRes: { ...START_RES }, pArmy: { inf: 8, cav: 4, arc: 4, sie: 0 }, eArmy: { inf: 8, cav: 4, arc: 4, sie: 0 }, pHP: CITY_HP, eHP: CITY_HP, botCap: BOT_CAP, botAggro: 1.25, botPassive: false, first: "coin" }, 1);
            state.levelName = "Multiplayer";
            state.levelBriefing = "Pertarungan multiplayer.";
            const h = cityNode(playerIndex);
            ui.cursor = { col: h.col, row: h.row };
            log(`Koin dilempar: ${dispName(state.first)} jalan duluan.`);
            log(`Posisi diacak: ${dispName(0)} = ${P_NAME_COLOR[0]}, ${dispName(1)} = ${P_NAME_COLOR[1]}.`);
            publish();
            room.onAction((action) => applyAction(action, 1));
        } else {
            render();
            room.onState((nextState) => {
                state = nextState;
                if (state && !ui.counted && state.winner === null) {
                    const h = cityNode(playerIndex);
                    ui.cursor = { col: h.col, row: h.row };
                }
                render();
            });
        }
    } else {
        // Campaign mode (AI): start at unlocked level
        startCampaignLevel(ui.levelNum, true);
    }

    return {
        destroy() {
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("dblclick", handleDblClick);
            root.removeEventListener("contextmenu", handleContext);
            window.removeEventListener("keydown", handleKey);
            clearAllTimers();
            ui.botTimer = null;
            ui.surrTimer = null;
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
