/* ==== GAME: pool.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
/*
  Pool — mini 8-ball (template META + mount).
  Mode: solo, lawan bot (mode "ai"), online (mode "room", host otoritatif).
  Jalankan: node tools/build-games-manifest.mjs setelah menyimpan file ini.
*/

const GAME_CSS = `
/* ---- pool (.pl-) ---- */
.game-app[data-pl].game-fill{gap:8px;min-height:0}
.game-app[data-pl] > .game-panel[data-board].pl-board{
  position:relative;display:flex;align-items:center;justify-content:center;
  flex:1 1 auto;min-width:0;min-height:0;width:100%;
  padding:76px 8px 8px;
  border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;
  background:#064e3b;
}
.game-app[data-pl] > .game-panel[data-board].pl-board:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
[data-pl] .pl-svg{
  display:block;width:100%;height:auto;max-height:100%;
  aspect-ratio:480/300;margin:auto;
  touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none;
}
[data-pl] .pl-aim{stroke:#f8fafc;stroke-width:2;stroke-dasharray:6 6;opacity:.9}
[data-pl] .pl-target{stroke:#fbbf24;stroke-width:2;opacity:.9}
[data-pl] .pl-ghost{stroke:#f8fafc;stroke-width:1.5;fill:none;opacity:.8}
[data-pl] .pl-ball{stroke:#06110c;stroke-width:1}
[data-pl] .pl-ball text{font-family:inherit;font-size:8px;font-weight:700;fill:#0f172a;text-anchor:middle}
[data-pl] .pl-msg{max-width:min(42vw,260px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;vertical-align:bottom}
[data-pl] .pl-msg.good{color:var(--gui-green);border-color:color-mix(in srgb,var(--gui-green) 35%,var(--gui-line))}
[data-pl] .pl-msg.bad{color:var(--gui-red);border-color:color-mix(in srgb,var(--gui-red) 35%,var(--gui-line))}
[data-pl] .gui-pad.custom-pad{display:none;justify-content:center;padding:0}
[data-pl].touch .gui-pad.custom-pad{display:flex}
[data-pl] .pl-pad{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;width:min(100%,560px);margin:0 auto}
[data-pl] .pl-padgrp{display:flex;gap:8px;justify-content:center}
[data-pl] .pl-padbtn{min-width:46px;min-height:46px;border-radius:12px;border:1px solid var(--gui-line);background:var(--gui-surface);font-size:17px;font-weight:700;color:var(--gui-ink);cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
[data-pl] .pl-padbtn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
[data-pl] .pl-padbtn:active{background:var(--gui-surface-soft)}
[data-pl] .pl-shoot{min-width:96px;min-height:46px;border-radius:12px;border:1px solid var(--gui-accent);background:var(--gui-accent);color:var(--gui-on-primary);font-size:13px;font-weight:800;letter-spacing:.04em;cursor:pointer;touch-action:manipulation}
[data-pl] .pl-shoot:hover{opacity:.92}
[data-pl] .pl-shoot:disabled{opacity:.45;cursor:not-allowed}
[data-pl] .pl-padlbl{font-size:10px;color:var(--gui-muted);text-align:center;margin-top:4px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
@media (max-width:640px){
  .game-app[data-pl] > .game-panel[data-board].pl-board{padding-top:72px}
  [data-pl] .pl-msg{max-width:34vw}
  [data-pl] .pl-pad{gap:6px}
  [data-pl] .pl-padbtn{min-width:42px;min-height:42px}
  [data-pl] .pl-shoot{min-width:84px;min-height:42px}
}
`;

export const META = {
    id: "pool", // harus sama dengan nama file tanpa .js
    name: "Pool",
    category: "casual",
    catLabel: "Casual",
    desc: "100 level campaign terkurasi: habiskan grupmu lalu masukkan 8-ball. Level 101+ endless. Solo, lawan bot, atau online.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="40" height="28" rx="4"/><circle cx="13" cy="24" r="4" fill="currentColor" stroke="none"/><circle cx="24" cy="19" r="4" fill="currentColor" stroke="none"/><circle cx="35" cy="24" r="4" fill="currentColor" stroke="none"/><circle cx="24" cy="29" r="4" fill="currentColor" stroke="none"/><path d="M4 10l3 3m37-3l-3 3M4 38l3-3m37 3l-3-3"/></svg>',
    bg: ["#99f6e4", "#14b8a6"],
    bestKey: "poolCampaignBest_v1",
};

/* ================= campaign progress ================= */
const CAMPAIGN_KEY = META.bestKey;
const LEGACY_PROGRESS_KEYS = ["poolBestLevel"];
const TOTAL_PREDEFINED = 100;

/* ================= aturan murni / konstanta ================= */
const W = 480, H = 300, WALL = 20, BR = 8.5, PR = 14;
const FOUL_MAX = 3, SPEED_MIN = 130, SPEED_RANGE = 540, H_STEP = 1 / 120;
const POCKETS = [
    { x: WALL, y: WALL }, { x: W / 2, y: 12 }, { x: W - WALL, y: WALL },
    { x: WALL, y: H - WALL }, { x: W / 2, y: H - 12 }, { x: W - WALL, y: H - WALL },
];
const BALL_COLORS = {
    0: "#f8fafc", 1: "#fde047", 2: "#3b82f6", 3: "#ef4444", 4: "#a78bfa",
    5: "#fb923c", 6: "#4ade80", 7: "#b45309", 8: "#111827", 9: "#fde047",
    10: "#3b82f6", 11: "#ef4444", 12: "#a78bfa", 13: "#fb923c", 14: "#4ade80", 15: "#b45309",
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;
const isStripe = (n) => n >= 9 && n <= 15;
const groupOfSeat = (s) => (s === 0 ? "solids" : "stripes");
const inGroup = (n, g) => (g === "solids" ? n >= 1 && n <= 7 : isStripe(n));
const groupLabel = (g) => (g === "solids" ? "Solid" : "Stripe");

/* ================= 100 handcrafted predefined levels (curated-embedded, static in-file) ================= */
/* Casual mechanic: layout, target, move/time limit, spawn. 101+ endless via generator. */
const LEVELS = Object.freeze([
  {id:1,name:"L1 triangle",layout:{"pattern":"triangle","cue":{"x":105.87,"y":131.83}},target:{"type":"clear","solids":2,"stripes":0},limits:{"shots":13,"fouls":4},spawn:[{"n":1,"x":305.75,"y":149.27},{"n":2,"x":325.65,"y":139.97},{"n":8,"x":299.12,"y":102.09}]},
  {id:2,name:"L2 line-h",layout:{"pattern":"line-h","cue":{"x":101.85,"y":98.2}},target:{"type":"clear","solids":2,"stripes":0},limits:{"shots":13,"fouls":4},spawn:[{"n":1,"x":180,"y":164.91},{"n":2,"x":290,"y":158.42},{"n":8,"x":400,"y":137.92}]},
  {id:3,name:"L3 line-v",layout:{"pattern":"line-v","cue":{"x":125.21,"y":227.55}},target:{"type":"clear","solids":2,"stripes":0},limits:{"shots":13,"fouls":4},spawn:[{"n":1,"x":314.13,"y":60},{"n":2,"x":319.87,"y":150},{"n":8,"x":309.88,"y":240}]},
  {id:4,name:"L4 diamond",layout:{"pattern":"diamond","cue":{"x":79.98,"y":191.38}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":330.48,"y":148.7},{"n":2,"x":357.35,"y":150.93},{"n":3,"x":302.09,"y":150.66},{"n":8,"x":330.84,"y":176.43}]},
  {id:5,name:"L5 circle",layout:{"pattern":"circle","cue":{"x":136.53,"y":135.07}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":397,"y":150},{"n":2,"x":330,"y":200.25},{"n":3,"x":263,"y":150},{"n":8,"x":330,"y":99.75}]},
  {id:6,name:"L6 scatter",layout:{"pattern":"scatter","cue":{"x":96.41,"y":78.46}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":265.06,"y":158.75},{"n":2,"x":241.66,"y":70.33},{"n":3,"x":292.64,"y":226.31},{"n":8,"x":295.81,"y":205.53}]},
  {id:7,name:"L7 zigzag",layout:{"pattern":"zigzag","cue":{"x":114.75,"y":158.31}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":170,"y":118.65},{"n":2,"x":235,"y":192.35},{"n":3,"x":300,"y":111.32},{"n":4,"x":365,"y":191.33},{"n":8,"x":430,"y":107.31}]},
  {id:8,name:"L8 clusters",layout:{"pattern":"clusters","cue":{"x":105.56,"y":214.46}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":253.33,"y":88.51},{"n":2,"x":366.04,"y":96.37},{"n":3,"x":286.92,"y":203.94},{"n":4,"x":187.06,"y":208.4},{"n":8,"x":388.91,"y":210.86}]},
  {id:9,name:"L9 cross",layout:{"pattern":"cross","cue":{"x":131.8,"y":227.7}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.24,"y":176.13},{"n":8,"x":58.49,"y":261.74}]},
  {id:10,name:"L10 sides",layout:{"pattern":"sides","cue":{"x":72.19,"y":137.98}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":86.77,"y":60},{"n":2,"x":380.96,"y":105},{"n":3,"x":108.82,"y":150},{"n":4,"x":354.16,"y":195},{"n":8,"x":97.07,"y":240}]},
  {id:11,name:"L11 triangle",layout:{"pattern":"triangle","cue":{"x":92.65,"y":63.24}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":306.97,"y":149.54},{"n":2,"x":325,"y":137.88},{"n":3,"x":373.17,"y":199.59},{"n":8,"x":165.63,"y":166.56}]},
  {id:12,name:"L12 line-h",layout:{"pattern":"line-h","cue":{"x":131.62,"y":62.98}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":180,"y":153.32},{"n":2,"x":253.33,"y":145.73},{"n":3,"x":326.67,"y":135.6},{"n":8,"x":400,"y":150.27}]},
  {id:13,name:"L13 line-v",layout:{"pattern":"line-v","cue":{"x":103.35,"y":74.09}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":311.3,"y":60},{"n":2,"x":330.84,"y":120},{"n":3,"x":311.9,"y":180},{"n":8,"x":317.05,"y":240}]},
  {id:14,name:"L14 diamond",layout:{"pattern":"diamond","cue":{"x":56.22,"y":165.79}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":329.5,"y":148.44},{"n":2,"x":357.46,"y":148.19},{"n":3,"x":305,"y":149.74},{"n":8,"x":329.18,"y":176.01}]},
  {id:15,name:"L15 circle",layout:{"pattern":"circle","cue":{"x":69.66,"y":170.98}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":397,"y":150},{"n":2,"x":330,"y":200.25},{"n":3,"x":263,"y":150},{"n":8,"x":330,"y":99.75}]},
  {id:16,name:"L16 scatter",layout:{"pattern":"scatter","cue":{"x":83.52,"y":95.92}},target:{"type":"clear","solids":3,"stripes":0},limits:{"shots":15,"fouls":4},spawn:[{"n":1,"x":375.79,"y":203.04},{"n":2,"x":332.88,"y":110.06},{"n":3,"x":401.08,"y":112.5},{"n":8,"x":236.14,"y":77.92}]},
  {id:17,name:"L17 zigzag",layout:{"pattern":"zigzag","cue":{"x":138.91,"y":93.25}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":170,"y":109.74},{"n":2,"x":235,"y":187.08},{"n":3,"x":300,"y":100.97},{"n":4,"x":365,"y":203.71},{"n":8,"x":430,"y":104.35}]},
  {id:18,name:"L18 clusters",layout:{"pattern":"clusters","cue":{"x":114.64,"y":84.66}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":248.44,"y":96.18},{"n":2,"x":365.03,"y":87.86},{"n":3,"x":298.12,"y":219.4},{"n":4,"x":196.04,"y":218.8},{"n":8,"x":386.75,"y":213.18}]},
  {id:19,name:"L19 cross",layout:{"pattern":"cross","cue":{"x":96.98,"y":178.94}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.47,"y":176.38},{"n":8,"x":422.99,"y":99.33}]},
  {id:20,name:"L20 sides",layout:{"pattern":"sides","cue":{"x":141.82,"y":234.32}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":17,"fouls":4},spawn:[{"n":1,"x":110.37,"y":60},{"n":2,"x":394.48,"y":105},{"n":3,"x":124.94,"y":150},{"n":4,"x":390.15,"y":195},{"n":8,"x":103.6,"y":240}]},
  {id:21,name:"L21 triangle",layout:{"pattern":"triangle","cue":{"x":78.13,"y":100.07}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":14,"fouls":4},spawn:[{"n":1,"x":306.36,"y":150.65},{"n":2,"x":325.72,"y":138.01},{"n":3,"x":362.25,"y":88.28},{"n":4,"x":343.41,"y":124.2},{"n":8,"x":217.67,"y":219.48}]},
  {id:22,name:"L22 line-h",layout:{"pattern":"line-h","cue":{"x":93.45,"y":97.71}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":14,"fouls":4},spawn:[{"n":1,"x":180,"y":144.49},{"n":2,"x":235,"y":158.02},{"n":3,"x":290,"y":142.41},{"n":4,"x":345,"y":162.08},{"n":8,"x":400,"y":144.01}]},
  {id:23,name:"L23 line-v",layout:{"pattern":"line-v","cue":{"x":75.24,"y":98.71}},target:{"type":"clear","solids":4,"stripes":0},limits:{"shots":14,"fouls":4},spawn:[{"n":1,"x":327.32,"y":60},{"n":2,"x":328.21,"y":105},{"n":3,"x":327.61,"y":150},{"n":4,"x":320.49,"y":195},{"n":8,"x":305.31,"y":240}]},
  {id:24,name:"L24 diamond",layout:{"pattern":"diamond","cue":{"x":131.82,"y":98.44}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":329.19,"y":148.87},{"n":2,"x":356.36,"y":150.43},{"n":3,"x":305.95,"y":150.32},{"n":4,"x":330.43,"y":176.67},{"n":5,"x":332.8,"y":117.47},{"n":8,"x":357.45,"y":177.41}]},
  {id:25,name:"L25 circle",layout:{"pattern":"circle","cue":{"x":79.84,"y":188.76}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":403,"y":150},{"n":2,"x":367.16,"y":199.03},{"n":3,"x":293.5,"y":197.41},{"n":4,"x":257,"y":150},{"n":5,"x":293.5,"y":102.59},{"n":8,"x":366.5,"y":102.59}]},
  {id:26,name:"L26 scatter",layout:{"pattern":"scatter","cue":{"x":55.91,"y":77.74}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":183.42,"y":159.38},{"n":2,"x":412.4,"y":76.52},{"n":3,"x":369.43,"y":177.15},{"n":4,"x":344.52,"y":75.13},{"n":5,"x":330.8,"y":216.12},{"n":8,"x":270.64,"y":103.34}]},
  {id:27,name:"L27 zigzag",layout:{"pattern":"zigzag","cue":{"x":87.59,"y":100.21}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":170,"y":96.67},{"n":2,"x":222,"y":181.87},{"n":3,"x":274,"y":107.8},{"n":4,"x":326,"y":200.72},{"n":5,"x":378,"y":116.63},{"n":8,"x":429.17,"y":186.96}]},
  {id:28,name:"L28 clusters",layout:{"pattern":"clusters","cue":{"x":117.43,"y":169.97}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":241.83,"y":80.78},{"n":2,"x":365.08,"y":86.65},{"n":3,"x":286.8,"y":199.37},{"n":4,"x":186.79,"y":214.31},{"n":5,"x":374.76,"y":204.04},{"n":8,"x":158.57,"y":57.97}]},
  {id:29,name:"L29 cross",layout:{"pattern":"cross","cue":{"x":74.97,"y":131.4}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":324.45,"y":177.88},{"n":5,"x":367.15,"y":46.1},{"n":8,"x":368,"y":150}]},
  {id:30,name:"L30 sides",layout:{"pattern":"sides","cue":{"x":134.59,"y":134.91}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":4},spawn:[{"n":1,"x":105.87,"y":60},{"n":2,"x":397.74,"y":96},{"n":3,"x":122.61,"y":40.53},{"n":4,"x":352.85,"y":168},{"n":5,"x":98.99,"y":204},{"n":8,"x":373.46,"y":240}]},
  {id:31,name:"L31 triangle",layout:{"pattern":"triangle","cue":{"x":100.01,"y":127.87}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":305.82,"y":149.8},{"n":2,"x":325.51,"y":141.73},{"n":3,"x":97.53,"y":149.36},{"n":4,"x":340.36,"y":125.49},{"n":5,"x":405.21,"y":191.16},{"n":8,"x":331.52,"y":172.45}]},
  {id:32,name:"L32 line-h",layout:{"pattern":"line-h","cue":{"x":117.57,"y":97.01}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":180,"y":161.21},{"n":2,"x":224,"y":142.95},{"n":3,"x":268,"y":153.16},{"n":4,"x":312,"y":153.31},{"n":5,"x":356,"y":148.73},{"n":8,"x":400,"y":143.1}]},
  {id:33,name:"L33 line-v",layout:{"pattern":"line-v","cue":{"x":79.08,"y":116.98}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":330.84,"y":60},{"n":2,"x":328.12,"y":96},{"n":3,"x":321.52,"y":132},{"n":4,"x":329.37,"y":168},{"n":5,"x":318.11,"y":204},{"n":8,"x":327.09,"y":240}]},
  {id:34,name:"L34 diamond",layout:{"pattern":"diamond","cue":{"x":63.49,"y":182.98}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":328.23,"y":148.98},{"n":2,"x":357.03,"y":148.13},{"n":3,"x":303.59,"y":149.76},{"n":4,"x":330.58,"y":174.01},{"n":5,"x":326.49,"y":117.33},{"n":8,"x":356.69,"y":174.18}]},
  {id:35,name:"L35 circle",layout:{"pattern":"circle","cue":{"x":127.89,"y":64.55}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":403,"y":150},{"n":2,"x":367.12,"y":198.89},{"n":3,"x":293.5,"y":197.41},{"n":4,"x":257,"y":150},{"n":5,"x":293.5,"y":102.59},{"n":8,"x":366.5,"y":102.59}]},
  {id:36,name:"L36 scatter",layout:{"pattern":"scatter","cue":{"x":107.38,"y":218.93}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":361.29,"y":68.51},{"n":2,"x":169.05,"y":112.5},{"n":3,"x":326.14,"y":195.26},{"n":4,"x":404.06,"y":67.82},{"n":5,"x":289.32,"y":181.99},{"n":8,"x":237.22,"y":164}]},
  {id:37,name:"L37 zigzag",layout:{"pattern":"zigzag","cue":{"x":130.75,"y":218.98}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":170,"y":95.9},{"n":2,"x":222,"y":195.92},{"n":3,"x":274,"y":110.27},{"n":4,"x":326,"y":193.65},{"n":5,"x":378,"y":113.71},{"n":8,"x":430,"y":193.91}]},
  {id:38,name:"L38 clusters",layout:{"pattern":"clusters","cue":{"x":79.03,"y":105.02}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":234,"y":102.76},{"n":2,"x":361.02,"y":98.54},{"n":3,"x":296.04,"y":217.71},{"n":4,"x":198.48,"y":217.59},{"n":5,"x":368.11,"y":216.12},{"n":8,"x":233.52,"y":79.72}]},
  {id:39,name:"L39 cross",layout:{"pattern":"cross","cue":{"x":110.42,"y":79.34}},target:{"type":"clear","solids":5,"stripes":0},limits:{"shots":16,"fouls":3},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.79,"y":175.44},{"n":5,"x":319.71,"y":251.55},{"n":8,"x":368,"y":150}]},
  {id:40,name:"L40 sides",layout:{"pattern":"sides","cue":{"x":83.7,"y":160.88}},target:{"type":"clear","solids":5,"stripes":1},limits:{"shots":18,"fouls":3},spawn:[{"n":1,"x":132.1,"y":60},{"n":2,"x":380.42,"y":90},{"n":3,"x":91.94,"y":120},{"n":4,"x":373.07,"y":150},{"n":5,"x":112.92,"y":180},{"n":9,"x":395.7,"y":210},{"n":8,"x":104.87,"y":240}]},
  {id:41,name:"L41 triangle",layout:{"pattern":"triangle","cue":{"x":66.81,"y":231.77}},target:{"type":"clear","solids":5,"stripes":1},limits:{"shots":18,"fouls":3},spawn:[{"n":1,"x":305.53,"y":150.72},{"n":2,"x":323.66,"y":140},{"n":3,"x":273.71,"y":53.14},{"n":4,"x":341.95,"y":128.04},{"n":5,"x":136.49,"y":60.02},{"n":9,"x":123.27,"y":100.32},{"n":8,"x":258.63,"y":158.51}]},
  {id:42,name:"L42 line-h",layout:{"pattern":"line-h","cue":{"x":60.52,"y":73.63}},target:{"type":"clear","solids":5,"stripes":1},limits:{"shots":18,"fouls":3},spawn:[{"n":1,"x":180,"y":151.94},{"n":2,"x":216.67,"y":156.9},{"n":3,"x":253.33,"y":135.03},{"n":4,"x":290,"y":160.73},{"n":5,"x":326.67,"y":150.32},{"n":9,"x":363.33,"y":154.21},{"n":8,"x":400,"y":146.43}]},
  {id:43,name:"L43 line-v",layout:{"pattern":"line-v","cue":{"x":64.93,"y":209.52}},target:{"type":"clear","solids":5,"stripes":1},limits:{"shots":18,"fouls":3},spawn:[{"n":1,"x":319.85,"y":60},{"n":2,"x":330.66,"y":90},{"n":3,"x":329.93,"y":120},{"n":4,"x":316.89,"y":150},{"n":5,"x":317.63,"y":180},{"n":9,"x":332.94,"y":210},{"n":8,"x":318.57,"y":240}]},
  {id:44,name:"L44 diamond",layout:{"pattern":"diamond","cue":{"x":124.42,"y":71.45}},target:{"type":"clear","solids":5,"stripes":1},limits:{"shots":18,"fouls":3},spawn:[{"n":1,"x":330.23,"y":150.03},{"n":2,"x":356.34,"y":151.18},{"n":3,"x":304.61,"y":149.44},{"n":4,"x":329.94,"y":175.83},{"n":5,"x":330.64,"y":123.64},{"n":9,"x":356.55,"y":176.29},{"n":8,"x":94.38,"y":128.47}]},
  {id:45,name:"L45 circle",layout:{"pattern":"circle","cue":{"x":67.34,"y":187.09}},target:{"type":"clear","solids":6,"stripes":1},limits:{"shots":20,"fouls":3},spawn:[{"n":1,"x":409,"y":150},{"n":2,"x":385.86,"y":191.9},{"n":3,"x":65.84,"y":52.24},{"n":4,"x":274.14,"y":191.9},{"n":5,"x":251,"y":150},{"n":6,"x":274.14,"y":108.1},{"n":9,"x":330,"y":90.75},{"n":8,"x":385.86,"y":108.1}]},
  {id:46,name:"L46 scatter",layout:{"pattern":"scatter","cue":{"x":121.44,"y":130.79}},target:{"type":"clear","solids":6,"stripes":1},limits:{"shots":20,"fouls":3},spawn:[{"n":1,"x":328.56,"y":212.24},{"n":2,"x":295.5,"y":95.94},{"n":3,"x":201.36,"y":181.92},{"n":4,"x":392.21,"y":240.25},{"n":5,"x":203.2,"y":160.14},{"n":6,"x":326.25,"y":86.91},{"n":9,"x":262.27,"y":250.2},{"n":8,"x":181.45,"y":153.7}]},
  {id:47,name:"L47 zigzag",layout:{"pattern":"zigzag","cue":{"x":127.68,"y":110.14}},target:{"type":"clear","solids":6,"stripes":1},limits:{"shots":20,"fouls":3},spawn:[{"n":1,"x":170,"y":113.31},{"n":2,"x":207.14,"y":186.22},{"n":3,"x":244.29,"y":95.15},{"n":4,"x":281.43,"y":182.97},{"n":5,"x":318.57,"y":97.31},{"n":6,"x":355.71,"y":197.95},{"n":9,"x":392.86,"y":108.04},{"n":8,"x":429.3,"y":185.42}]},
  {id:48,name:"L48 clusters",layout:{"pattern":"clusters","cue":{"x":71.32,"y":114.97}},target:{"type":"clear","solids":6,"stripes":1},limits:{"shots":20,"fouls":3},spawn:[{"n":1,"x":240.27,"y":88.15},{"n":2,"x":350.68,"y":102.88},{"n":3,"x":301.45,"y":212.81},{"n":4,"x":195.57,"y":201.13},{"n":5,"x":380.45,"y":214.5},{"n":6,"x":196.23,"y":169.91},{"n":9,"x":366.41,"y":88.65},{"n":8,"x":280.34,"y":212.24}]},
  {id:49,name:"L49 cross",layout:{"pattern":"cross","cue":{"x":89.2,"y":205.73}},target:{"type":"clear","solids":6,"stripes":1},limits:{"shots":20,"fouls":3},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":323.01,"y":176.48},{"n":5,"x":181.31,"y":216.28},{"n":6,"x":368,"y":150},{"n":9,"x":272,"y":150},{"n":8,"x":320,"y":198}]},
  {id:50,name:"L50 sides",layout:{"pattern":"sides","cue":{"x":137.66,"y":153.94}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":22,"fouls":3},spawn:[{"n":1,"x":136.65,"y":60},{"n":2,"x":361.63,"y":82.5},{"n":3,"x":132.72,"y":105},{"n":4,"x":355.08,"y":127.5},{"n":5,"x":62.06,"y":200.1},{"n":6,"x":355.23,"y":172.5},{"n":9,"x":120.86,"y":195},{"n":10,"x":378.66,"y":217.5},{"n":8,"x":109.87,"y":239.71}]},
  {id:51,name:"L51 triangle",layout:{"pattern":"triangle","cue":{"x":105.07,"y":170.67}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":305.18,"y":150.88},{"n":2,"x":323.92,"y":139.66},{"n":3,"x":436.71,"y":234.28},{"n":4,"x":341.53,"y":127.11},{"n":5,"x":150.02,"y":179.63},{"n":6,"x":340.35,"y":171.09},{"n":9,"x":336.19,"y":214.54},{"n":10,"x":210.3,"y":255.69},{"n":8,"x":99.19,"y":125.14}]},
  {id:52,name:"L52 line-h",layout:{"pattern":"line-h","cue":{"x":128.84,"y":67.65}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":180,"y":148.91},{"n":2,"x":207.5,"y":155.61},{"n":3,"x":235,"y":149.47},{"n":4,"x":262.5,"y":142.94},{"n":5,"x":290,"y":139.08},{"n":6,"x":317.5,"y":155.18},{"n":9,"x":345,"y":148.24},{"n":10,"x":372.5,"y":162.42},{"n":8,"x":400,"y":137.7}]},
  {id:53,name:"L53 line-v",layout:{"pattern":"line-v","cue":{"x":60.37,"y":106.12}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":312.14,"y":60},{"n":2,"x":312.89,"y":82.5},{"n":3,"x":310.32,"y":105},{"n":4,"x":321.01,"y":127.5},{"n":5,"x":306.6,"y":152.48},{"n":6,"x":310.68,"y":173.32},{"n":9,"x":320.08,"y":195},{"n":10,"x":296.61,"y":225.31},{"n":8,"x":318.77,"y":240}]},
  {id:54,name:"L54 diamond",layout:{"pattern":"diamond","cue":{"x":85.63,"y":63.02}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":328.88,"y":149.65},{"n":2,"x":355.68,"y":151.49},{"n":3,"x":304.57,"y":150.44},{"n":4,"x":330.79,"y":175.12},{"n":5,"x":324.05,"y":120.81},{"n":6,"x":289.85,"y":98.71},{"n":9,"x":355.5,"y":122.24},{"n":10,"x":189.63,"y":117.36},{"n":8,"x":207.34,"y":225.23}]},
  {id:55,name:"L55 circle",layout:{"pattern":"circle","cue":{"x":132.51,"y":130.95}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":412,"y":150},{"n":2,"x":392.82,"y":189.53},{"n":3,"x":352.17,"y":217.94},{"n":4,"x":289,"y":203.26},{"n":5,"x":252.95,"y":171.03},{"n":6,"x":252.95,"y":128.97},{"n":9,"x":289,"y":96.74},{"n":10,"x":344.24,"y":89.43},{"n":8,"x":392.82,"y":110.47}]},
  {id:56,name:"L56 scatter",layout:{"pattern":"scatter","cue":{"x":78.18,"y":91.71}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":405.31,"y":166.4},{"n":2,"x":283.02,"y":171.31},{"n":3,"x":278.73,"y":138.67},{"n":4,"x":347.84,"y":137.35},{"n":5,"x":261.17,"y":115.56},{"n":6,"x":109.75,"y":181.16},{"n":9,"x":209.07,"y":165.02},{"n":10,"x":228.74,"y":173.33},{"n":8,"x":409.14,"y":187.53}]},
  {id:57,name:"L57 zigzag",layout:{"pattern":"zigzag","cue":{"x":117.3,"y":127.75}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":170,"y":95.14},{"n":2,"x":202.5,"y":183.59},{"n":3,"x":235,"y":100.75},{"n":4,"x":267.5,"y":203.2},{"n":5,"x":300,"y":100.27},{"n":6,"x":332.5,"y":197.91},{"n":9,"x":365,"y":119.2},{"n":10,"x":397.5,"y":185.1},{"n":8,"x":424.66,"y":94.63}]},
  {id:58,name:"L58 clusters",layout:{"pattern":"clusters","cue":{"x":62.23,"y":108.18}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":236.52,"y":78.84},{"n":2,"x":347.9,"y":81.58},{"n":3,"x":308.67,"y":201.05},{"n":4,"x":188.2,"y":218.41},{"n":5,"x":371.41,"y":210.85},{"n":6,"x":245.98,"y":101.08},{"n":9,"x":362.59,"y":102.95},{"n":10,"x":303.89,"y":222.95},{"n":8,"x":210.17,"y":216.74}]},
  {id:59,name:"L59 cross",layout:{"pattern":"cross","cue":{"x":133.57,"y":197.16}},target:{"type":"clear","solids":6,"stripes":2},limits:{"shots":19,"fouls":3},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":317.69,"y":179.62},{"n":5,"x":389.01,"y":260.04},{"n":6,"x":368,"y":150},{"n":9,"x":272,"y":150},{"n":10,"x":328.6,"y":198.27},{"n":8,"x":324.66,"y":96.17}]},
  {id:60,name:"L60 sides",layout:{"pattern":"sides","cue":{"x":127.58,"y":177.83}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":106.26,"y":60},{"n":2,"x":392.5,"y":78},{"n":3,"x":94.13,"y":96},{"n":4,"x":341.72,"y":114},{"n":5,"x":135.54,"y":132},{"n":6,"x":387.85,"y":150},{"n":7,"x":112.25,"y":160.63},{"n":9,"x":347.55,"y":186},{"n":10,"x":122,"y":204},{"n":11,"x":396.38,"y":222},{"n":8,"x":128.41,"y":240}]},
  {id:61,name:"L61 triangle",layout:{"pattern":"triangle","cue":{"x":75.78,"y":220.4}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":305.48,"y":150.86},{"n":2,"x":324.96,"y":141.88},{"n":3,"x":424.12,"y":176.07},{"n":4,"x":343.16,"y":128.01},{"n":5,"x":208.45,"y":229.75},{"n":6,"x":340.91,"y":173.57},{"n":7,"x":43.12,"y":113.31},{"n":9,"x":415.14,"y":109.39},{"n":10,"x":358.5,"y":160.51},{"n":11,"x":281.55,"y":139.29},{"n":8,"x":364.48,"y":114.84}]},
  {id:62,name:"L62 line-h",layout:{"pattern":"line-h","cue":{"x":73.82,"y":195.95}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":180,"y":160.27},{"n":2,"x":202,"y":141.16},{"n":3,"x":224,"y":143.36},{"n":4,"x":246,"y":141.71},{"n":5,"x":268,"y":159.78},{"n":6,"x":290,"y":142.75},{"n":7,"x":312,"y":150.12},{"n":9,"x":334,"y":143.67},{"n":10,"x":361.37,"y":153.2},{"n":11,"x":383.4,"y":154.33},{"n":8,"x":395.15,"y":135.24}]},
  {id:63,name:"L63 line-v",layout:{"pattern":"line-v","cue":{"x":92.78,"y":164.29}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":310.19,"y":60},{"n":2,"x":320.11,"y":78.78},{"n":3,"x":318.22,"y":100.41},{"n":4,"x":333.13,"y":116.2},{"n":5,"x":308.23,"y":125.97},{"n":6,"x":372.81,"y":203.14},{"n":7,"x":322.37,"y":169.19},{"n":9,"x":310.81,"y":190.15},{"n":10,"x":305.08,"y":212.18},{"n":11,"x":402.79,"y":185.39},{"n":8,"x":332.68,"y":240}]},
  {id:64,name:"L64 diamond",layout:{"pattern":"diamond","cue":{"x":90.04,"y":230.74}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":331.64,"y":151.8},{"n":2,"x":357.89,"y":151.16},{"n":3,"x":304.88,"y":148.71},{"n":4,"x":331.72,"y":177.47},{"n":5,"x":331.58,"y":124.08},{"n":6,"x":356.92,"y":176.3},{"n":7,"x":192.14,"y":98.73},{"n":9,"x":301.79,"y":180.25},{"n":10,"x":309.23,"y":118.67},{"n":11,"x":380.82,"y":150.68},{"n":8,"x":277.68,"y":150.03}]},
  {id:65,name:"L65 circle",layout:{"pattern":"circle","cue":{"x":61.85,"y":162.97}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":415,"y":150},{"n":2,"x":401.51,"y":184.47},{"n":3,"x":365.31,"y":207.99},{"n":4,"x":312.23,"y":206.16},{"n":5,"x":274.34,"y":198.18},{"n":6,"x":248.44,"y":167.96},{"n":7,"x":248.44,"y":132.04},{"n":9,"x":274.34,"y":101.82},{"n":10,"x":317.9,"y":86.9},{"n":11,"x":365.31,"y":92.01},{"n":8,"x":401.51,"y":115.53}]},
  {id:66,name:"L66 scatter",layout:{"pattern":"scatter","cue":{"x":56.46,"y":165.55}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":164.46,"y":124.02},{"n":2,"x":193.02,"y":109.68},{"n":3,"x":201.16,"y":220.31},{"n":4,"x":388.55,"y":185.17},{"n":5,"x":316.12,"y":89.39},{"n":6,"x":185.71,"y":60.92},{"n":7,"x":341.15,"y":123.89},{"n":9,"x":401.81,"y":219.27},{"n":10,"x":387.79,"y":151.62},{"n":11,"x":334.94,"y":238.59},{"n":8,"x":201.33,"y":154.86}]},
  {id:67,name:"L67 zigzag",layout:{"pattern":"zigzag","cue":{"x":113.56,"y":177.54}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":170,"y":98.48},{"n":2,"x":196,"y":200.21},{"n":3,"x":222,"y":100.18},{"n":4,"x":248,"y":181.14},{"n":5,"x":274,"y":100.09},{"n":6,"x":300,"y":186.29},{"n":7,"x":326,"y":97.92},{"n":9,"x":352,"y":200.89},{"n":10,"x":378,"y":113.01},{"n":11,"x":404,"y":203.1},{"n":8,"x":430,"y":110.13}]},
  {id:68,name:"L68 clusters",layout:{"pattern":"clusters","cue":{"x":125,"y":179.71}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":237.22,"y":86.89},{"n":2,"x":346.55,"y":100.32},{"n":3,"x":298.47,"y":217.79},{"n":4,"x":191.16,"y":198.79},{"n":5,"x":381.61,"y":221.21},{"n":6,"x":251.36,"y":103.71},{"n":7,"x":365.12,"y":79.19},{"n":9,"x":103.11,"y":107.61},{"n":10,"x":212.31,"y":199.62},{"n":11,"x":380.44,"y":199.21},{"n":8,"x":425.77,"y":92.58}]},
  {id:69,name:"L69 cross",layout:{"pattern":"cross","cue":{"x":119.23,"y":154.88}},target:{"type":"clear","solids":7,"stripes":3},limits:{"shots":24,"fouls":3},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":314.79,"y":178.17},{"n":5,"x":225.94,"y":54.37},{"n":6,"x":368,"y":150},{"n":7,"x":272,"y":150},{"n":9,"x":318.29,"y":200.93},{"n":10,"x":324.84,"y":97.13},{"n":11,"x":347.83,"y":181.7},{"n":8,"x":283.69,"y":242.44}]},
  {id:70,name:"L70 sides",layout:{"pattern":"sides","cue":{"x":93.81,"y":233.21}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":3},spawn:[{"n":1,"x":124.62,"y":60},{"n":2,"x":398.29,"y":76.36},{"n":3,"x":123.64,"y":92.73},{"n":4,"x":380.32,"y":109.09},{"n":5,"x":81.73,"y":125.45},{"n":6,"x":354.06,"y":141.82},{"n":7,"x":126.08,"y":158.18},{"n":9,"x":385.79,"y":174.55},{"n":10,"x":83.79,"y":190.91},{"n":11,"x":381.16,"y":207.27},{"n":12,"x":138.7,"y":223.64},{"n":8,"x":386.7,"y":240}]},
  {id:71,name:"L71 triangle",layout:{"pattern":"triangle","cue":{"x":77.95,"y":213.23}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":305.34,"y":149.81},{"n":2,"x":325.92,"y":138.27},{"n":3,"x":66.94,"y":186.78},{"n":4,"x":343.96,"y":127.42},{"n":5,"x":367.34,"y":114.99},{"n":6,"x":332.93,"y":168.26},{"n":7,"x":188.7,"y":252.13},{"n":9,"x":51.77,"y":89.69},{"n":10,"x":388.88,"y":84.82},{"n":11,"x":285.6,"y":67.55},{"n":12,"x":186.74,"y":195.83},{"n":8,"x":134.31,"y":208.95}]},
  {id:72,name:"L72 line-h",layout:{"pattern":"line-h","cue":{"x":82.61,"y":167.71}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":180,"y":137.68},{"n":2,"x":200,"y":145.33},{"n":3,"x":220,"y":155.48},{"n":4,"x":241.16,"y":157.25},{"n":5,"x":262.17,"y":153.13},{"n":6,"x":283.66,"y":151.66},{"n":7,"x":305.26,"y":146.17},{"n":9,"x":326.52,"y":152.1},{"n":10,"x":362.2,"y":155.94},{"n":11,"x":356.09,"y":135.23},{"n":12,"x":388.46,"y":149.91},{"n":8,"x":148.94,"y":116.89}]},
  {id:73,name:"L73 line-v",layout:{"pattern":"line-v","cue":{"x":86.66,"y":225.18}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":329.91,"y":60},{"n":2,"x":312.52,"y":76.36},{"n":3,"x":301.69,"y":98.54},{"n":4,"x":424.89,"y":121.03},{"n":5,"x":321.99,"y":130.39},{"n":6,"x":314.71,"y":150.46},{"n":7,"x":281.8,"y":213.7},{"n":9,"x":318.14,"y":174.55},{"n":10,"x":89.11,"y":128.11},{"n":11,"x":302.9,"y":203.78},{"n":12,"x":390.63,"y":128.63},{"n":8,"x":308.15,"y":242.5}]},
  {id:74,name:"L74 diamond",layout:{"pattern":"diamond","cue":{"x":98.74,"y":154.56}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":328.9,"y":149.27},{"n":2,"x":355.08,"y":148.55},{"n":3,"x":305.49,"y":151.35},{"n":4,"x":330.54,"y":175.02},{"n":5,"x":329.49,"y":123.86},{"n":6,"x":190.77,"y":207.04},{"n":7,"x":357.07,"y":122.36},{"n":9,"x":301.1,"y":180.86},{"n":10,"x":309.05,"y":114.9},{"n":11,"x":380.62,"y":41.42},{"n":12,"x":278.59,"y":151.88},{"n":8,"x":139.64,"y":151.36}]},
  {id:75,name:"L75 circle",layout:{"pattern":"circle","cue":{"x":118.46,"y":155.69}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":415,"y":150},{"n":2,"x":403.61,"y":181.88},{"n":3,"x":372.5,"y":205.21},{"n":4,"x":61.45,"y":160.47},{"n":5,"x":287.5,"y":205.21},{"n":6,"x":256.39,"y":181.88},{"n":7,"x":245,"y":150},{"n":9,"x":256.39,"y":118.13},{"n":10,"x":287.5,"y":94.79},{"n":11,"x":330,"y":86.25},{"n":12,"x":372.5,"y":94.79},{"n":8,"x":403.61,"y":118.12}]},
  {id:76,name:"L76 scatter",layout:{"pattern":"scatter","cue":{"x":95.28,"y":82.68}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":311.67,"y":191.02},{"n":2,"x":357.79,"y":82.06},{"n":3,"x":166.24,"y":85.62},{"n":4,"x":289,"y":233.55},{"n":5,"x":384.52,"y":176.54},{"n":6,"x":357.71,"y":125.15},{"n":7,"x":175.41,"y":141.34},{"n":9,"x":388.28,"y":117.15},{"n":10,"x":356.84,"y":183.26},{"n":11,"x":278.42,"y":132.86},{"n":12,"x":293.19,"y":89.49},{"n":8,"x":192.08,"y":95.95}]},
  {id:77,name:"L77 zigzag",layout:{"pattern":"zigzag","cue":{"x":102.97,"y":91.74}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":170,"y":106.66},{"n":2,"x":193.64,"y":191.76},{"n":3,"x":217.27,"y":97.39},{"n":4,"x":240.91,"y":189.69},{"n":5,"x":264.55,"y":96.9},{"n":6,"x":288.18,"y":204.89},{"n":7,"x":311.82,"y":111.93},{"n":9,"x":335.45,"y":195.22},{"n":10,"x":359.09,"y":119.48},{"n":11,"x":382.73,"y":200.27},{"n":12,"x":406.36,"y":113.9},{"n":8,"x":302.03,"y":83.44}]},
  {id:78,name:"L78 clusters",layout:{"pattern":"clusters","cue":{"x":81.1,"y":218.21}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":249.62,"y":102.02},{"n":2,"x":351.97,"y":86.49},{"n":3,"x":292.26,"y":200.09},{"n":4,"x":192.28,"y":214.59},{"n":5,"x":377.78,"y":197.93},{"n":6,"x":251.92,"y":77.1},{"n":7,"x":136.02,"y":123.05},{"n":9,"x":338.87,"y":66.84},{"n":10,"x":200.74,"y":195.34},{"n":11,"x":108.24,"y":246.65},{"n":12,"x":102.36,"y":78.91},{"n":8,"x":331.71,"y":165.35}]},
  {id:79,name:"L79 cross",layout:{"pattern":"cross","cue":{"x":78.87,"y":185.95}},target:{"type":"clear","solids":7,"stripes":4},limits:{"shots":26,"fouls":2},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.15,"y":176.69},{"n":5,"x":405.18,"y":195.72},{"n":6,"x":368,"y":150},{"n":7,"x":272,"y":150},{"n":9,"x":320,"y":198},{"n":10,"x":323.54,"y":95.43},{"n":11,"x":303.92,"y":228.43},{"n":12,"x":289.71,"y":117.68},{"n":8,"x":345.23,"y":123.44}]},
  {id:80,name:"L80 sides",layout:{"pattern":"sides","cue":{"x":115.59,"y":110.61}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":119.64,"y":60},{"n":2,"x":365.62,"y":75},{"n":3,"x":84.53,"y":90},{"n":4,"x":354.6,"y":105},{"n":5,"x":134.47,"y":123.55},{"n":6,"x":342.13,"y":135},{"n":7,"x":115.92,"y":150},{"n":9,"x":388.87,"y":165},{"n":10,"x":117.68,"y":180},{"n":11,"x":396.07,"y":195},{"n":12,"x":90.82,"y":210},{"n":13,"x":395.08,"y":225},{"n":8,"x":127.12,"y":240}]},
  {id:81,name:"L81 triangle",layout:{"pattern":"triangle","cue":{"x":134.76,"y":230.92}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":305.82,"y":149.78},{"n":2,"x":325.56,"y":140.43},{"n":3,"x":106.11,"y":53.68},{"n":4,"x":341.24,"y":126.34},{"n":5,"x":349.25,"y":192.02},{"n":6,"x":330.64,"y":170.25},{"n":7,"x":392.54,"y":115.57},{"n":9,"x":226.01,"y":142.94},{"n":10,"x":278.92,"y":131.37},{"n":11,"x":49.19,"y":180.67},{"n":12,"x":365.49,"y":114.69},{"n":13,"x":71.9,"y":162.49},{"n":8,"x":365,"y":152.76}]},
  {id:82,name:"L82 line-h",layout:{"pattern":"line-h","cue":{"x":88.58,"y":90.03}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":180,"y":158.1},{"n":2,"x":198.61,"y":148.34},{"n":3,"x":220.33,"y":150.73},{"n":4,"x":238.2,"y":163.81},{"n":5,"x":257.66,"y":152.73},{"n":6,"x":271.67,"y":136.55},{"n":7,"x":293.23,"y":143.04},{"n":9,"x":314.43,"y":144.69},{"n":10,"x":326.67,"y":164.51},{"n":11,"x":347.81,"y":164.68},{"n":12,"x":365.38,"y":152.35},{"n":13,"x":386.3,"y":146.59},{"n":8,"x":407.87,"y":152.61}]},
  {id:83,name:"L83 line-v",layout:{"pattern":"line-v","cue":{"x":67.57,"y":193.69}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":311.71,"y":60},{"n":2,"x":310.56,"y":81.34},{"n":3,"x":76.58,"y":121.74},{"n":4,"x":312.27,"y":108.09},{"n":5,"x":329.32,"y":120.76},{"n":6,"x":331.13,"y":143.08},{"n":7,"x":280.23,"y":234.8},{"n":9,"x":331.45,"y":167.74},{"n":10,"x":305.32,"y":180},{"n":11,"x":307.46,"y":201.78},{"n":12,"x":372.87,"y":239.43},{"n":13,"x":334.52,"y":225},{"n":8,"x":331.56,"y":246.77}]},
  {id:84,name:"L84 diamond",layout:{"pattern":"diamond","cue":{"x":123,"y":195.55}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":330.4,"y":151.82},{"n":2,"x":357.98,"y":150.4},{"n":3,"x":305.73,"y":151.74},{"n":4,"x":332.84,"y":176.44},{"n":5,"x":329.84,"y":123.2},{"n":6,"x":357.56,"y":176.68},{"n":7,"x":360.07,"y":121.94},{"n":9,"x":168.42,"y":71.33},{"n":10,"x":300.82,"y":122.98},{"n":11,"x":383.07,"y":150.08},{"n":12,"x":279.8,"y":151.59},{"n":13,"x":196.84,"y":180.24},{"n":8,"x":322.39,"y":88.94}]},
  {id:85,name:"L85 circle",layout:{"pattern":"circle","cue":{"x":96.64,"y":119.74}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":415,"y":150},{"n":2,"x":405.26,"y":179.63},{"n":3,"x":378.29,"y":202.47},{"n":4,"x":83.5,"y":224.55},{"n":5,"x":299.86,"y":209.61},{"n":6,"x":266.38,"y":192.27},{"n":7,"x":247.47,"y":165.26},{"n":9,"x":247.47,"y":134.74},{"n":10,"x":266.38,"y":107.73},{"n":11,"x":299.86,"y":90.39},{"n":12,"x":340.25,"y":86.71},{"n":13,"x":378.29,"y":97.53},{"n":8,"x":405.26,"y":120.37}]},
  {id:86,name:"L86 scatter",layout:{"pattern":"scatter","cue":{"x":118.94,"y":104.12}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":294.19,"y":218.28},{"n":2,"x":387.68,"y":195.78},{"n":3,"x":288.93,"y":197.81},{"n":4,"x":254.73,"y":228.68},{"n":5,"x":170.85,"y":61.09},{"n":6,"x":273.28,"y":214.66},{"n":7,"x":264.73,"y":64.57},{"n":9,"x":173.94,"y":157.84},{"n":10,"x":202.95,"y":189.86},{"n":11,"x":203.02,"y":238.87},{"n":12,"x":187.43,"y":126.57},{"n":13,"x":314.74,"y":140.06},{"n":8,"x":229.44,"y":102.73}]},
  {id:87,name:"L87 zigzag",layout:{"pattern":"zigzag","cue":{"x":73.29,"y":210.27}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":170,"y":114.63},{"n":2,"x":191.67,"y":187.85},{"n":3,"x":213.33,"y":103.45},{"n":4,"x":235,"y":198.5},{"n":5,"x":256.67,"y":119.73},{"n":6,"x":278.33,"y":188.39},{"n":7,"x":300,"y":105.23},{"n":9,"x":321.67,"y":184.04},{"n":10,"x":343.33,"y":96.01},{"n":11,"x":365,"y":186.43},{"n":12,"x":386.67,"y":109.1},{"n":13,"x":408.33,"y":188.66},{"n":8,"x":423,"y":92.71}]},
  {id:88,name:"L88 clusters",layout:{"pattern":"clusters","cue":{"x":142.07,"y":122.3}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":236.54,"y":88.59},{"n":2,"x":348.94,"y":99.31},{"n":3,"x":295.61,"y":197.25},{"n":4,"x":206.55,"y":205.9},{"n":5,"x":384.35,"y":217},{"n":6,"x":256.33,"y":101.39},{"n":7,"x":348.31,"y":77.26},{"n":9,"x":305.23,"y":85.75},{"n":10,"x":198.96,"y":227.1},{"n":11,"x":160.92,"y":177.12},{"n":12,"x":335.27,"y":134.75},{"n":13,"x":368.83,"y":109.21},{"n":8,"x":314.22,"y":207.22}]},
  {id:89,name:"L89 cross",layout:{"pattern":"cross","cue":{"x":55.98,"y":181.74}},target:{"type":"clear","solids":7,"stripes":5},limits:{"shots":28,"fouls":2},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.85,"y":176.53},{"n":5,"x":327.6,"y":47.72},{"n":6,"x":368,"y":150},{"n":7,"x":272,"y":150},{"n":9,"x":320,"y":198},{"n":10,"x":326.22,"y":96.49},{"n":11,"x":296.31,"y":51.72},{"n":12,"x":289.44,"y":120.88},{"n":13,"x":344.34,"y":124.67},{"n":8,"x":209.05,"y":147.27}]},
  {id:90,name:"L90 sides",layout:{"pattern":"sides","cue":{"x":141.33,"y":208.12}},target:{"type":"clear","solids":7,"stripes":6},limits:{"shots":30,"fouls":2},spawn:[{"n":1,"x":116.11,"y":60},{"n":2,"x":373.78,"y":73.85},{"n":3,"x":100.59,"y":87.69},{"n":4,"x":348,"y":101.54},{"n":5,"x":132.91,"y":115.38},{"n":6,"x":374.56,"y":129.23},{"n":7,"x":132.33,"y":143.08},{"n":9,"x":343.41,"y":156.92},{"n":10,"x":136.63,"y":170.77},{"n":11,"x":355.8,"y":184.62},{"n":12,"x":116.16,"y":200.03},{"n":13,"x":337.32,"y":220.22},{"n":14,"x":116.76,"y":226.15},{"n":8,"x":239.99,"y":51.16}]},
  {id:91,name:"L91 triangle",layout:{"pattern":"triangle","cue":{"x":135.13,"y":230.65}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":305.11,"y":149.64},{"n":2,"x":323.54,"y":138.83},{"n":3,"x":434.87,"y":261.06},{"n":4,"x":341.7,"y":124.79},{"n":5,"x":212.41,"y":131.83},{"n":6,"x":331.2,"y":171.85},{"n":7,"x":191.69,"y":74.65},{"n":9,"x":85.63,"y":224.45},{"n":10,"x":356.75,"y":167.53},{"n":11,"x":386.13,"y":161.29},{"n":12,"x":426.79,"y":166.19},{"n":13,"x":76.2,"y":54.62},{"n":14,"x":274.92,"y":165.36},{"n":15,"x":220.81,"y":211.87},{"n":8,"x":262.79,"y":208.55}]},
  {id:92,name:"L92 line-h",layout:{"pattern":"line-h","cue":{"x":99.53,"y":147.92}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":180,"y":150.03},{"n":2,"x":199.17,"y":163.11},{"n":3,"x":211.43,"y":135.5},{"n":4,"x":232.57,"y":145.97},{"n":5,"x":247.7,"y":160.59},{"n":6,"x":421.18,"y":100.07},{"n":7,"x":281.54,"y":138.83},{"n":9,"x":406.66,"y":228.75},{"n":10,"x":305.71,"y":140.31},{"n":11,"x":324.92,"y":152.71},{"n":12,"x":374.06,"y":210.58},{"n":13,"x":352.86,"y":153.96},{"n":14,"x":368.77,"y":140.09},{"n":15,"x":382.08,"y":170.87},{"n":8,"x":197.53,"y":91.12}]},
  {id:93,name:"L93 line-v",layout:{"pattern":"line-v","cue":{"x":90.64,"y":147.69}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":334.06,"y":60},{"n":2,"x":311.16,"y":72.86},{"n":3,"x":248.31,"y":142.12},{"n":4,"x":184.03,"y":88.04},{"n":5,"x":315.21,"y":111.43},{"n":6,"x":308.58,"y":132.38},{"n":7,"x":236.32,"y":179.03},{"n":9,"x":333.17,"y":155.56},{"n":10,"x":43.05,"y":91.02},{"n":11,"x":330.32,"y":183.94},{"n":12,"x":109.85,"y":56.16},{"n":13,"x":313.65,"y":201.43},{"n":14,"x":301.82,"y":221.29},{"n":15,"x":327.23,"y":227.14},{"n":8,"x":336,"y":246.31}]},
  {id:94,name:"L94 diamond",layout:{"pattern":"diamond","cue":{"x":57.98,"y":224.98}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":330.51,"y":149.79},{"n":2,"x":355.02,"y":149.63},{"n":3,"x":303.81,"y":148.29},{"n":4,"x":329.4,"y":174.4},{"n":5,"x":329.11,"y":122.9},{"n":6,"x":334.01,"y":76.29},{"n":7,"x":357.78,"y":122.82},{"n":9,"x":300.85,"y":179.36},{"n":10,"x":308.93,"y":113.54},{"n":11,"x":106.02,"y":45.7},{"n":12,"x":279.92,"y":152},{"n":13,"x":420.39,"y":77.7},{"n":14,"x":320.98,"y":248.69},{"n":15,"x":234.51,"y":135.08},{"n":8,"x":269.56,"y":180.53}]},
  {id:95,name:"L95 circle",layout:{"pattern":"circle","cue":{"x":86.32,"y":68.18}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":415,"y":150},{"n":2,"x":407.65,"y":175.93},{"n":3,"x":386.88,"y":197.38},{"n":4,"x":355.9,"y":213.51},{"n":5,"x":312.76,"y":205.59},{"n":6,"x":287.5,"y":205.21},{"n":7,"x":261.23,"y":187.47},{"n":9,"x":246.86,"y":163.25},{"n":10,"x":246.86,"y":136.75},{"n":11,"x":261.23,"y":112.53},{"n":12,"x":287.5,"y":94.79},{"n":13,"x":321.12,"y":86.6},{"n":14,"x":356.27,"y":89.37},{"n":15,"x":386.88,"y":102.62},{"n":8,"x":407.65,"y":124.07}]},
  {id:96,name:"L96 scatter",layout:{"pattern":"scatter","cue":{"x":91.33,"y":124.44}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":281.76,"y":239.25},{"n":2,"x":347.94,"y":200.08},{"n":3,"x":391.97,"y":147.11},{"n":4,"x":181.5,"y":77.04},{"n":5,"x":258.71,"y":60.05},{"n":6,"x":228.64,"y":211.7},{"n":7,"x":347.87,"y":103.03},{"n":9,"x":363.47,"y":142.82},{"n":10,"x":317.39,"y":181.83},{"n":11,"x":312.95,"y":236.85},{"n":12,"x":319.49,"y":206.82},{"n":13,"x":229.36,"y":56.71},{"n":14,"x":385.17,"y":172.67},{"n":15,"x":292.89,"y":78.89},{"n":8,"x":160.59,"y":64.19}]},
  {id:97,name:"L97 zigzag",layout:{"pattern":"zigzag","cue":{"x":116.29,"y":183.41}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":170,"y":119.66},{"n":2,"x":188.57,"y":192.45},{"n":3,"x":207.14,"y":96.86},{"n":4,"x":225.71,"y":197.57},{"n":5,"x":244.29,"y":114.12},{"n":6,"x":262.86,"y":199.95},{"n":7,"x":281.43,"y":97.05},{"n":9,"x":300,"y":193.04},{"n":10,"x":318.57,"y":95.89},{"n":11,"x":337.14,"y":201.53},{"n":12,"x":355.71,"y":106.93},{"n":13,"x":374.29,"y":187.75},{"n":14,"x":392.86,"y":98.08},{"n":15,"x":411.43,"y":192.58},{"n":8,"x":422.77,"y":96.73}]},
  {id:98,name:"L98 clusters",layout:{"pattern":"clusters","cue":{"x":117.48,"y":198.14}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":246.7,"y":86.61},{"n":2,"x":351.37,"y":83.06},{"n":3,"x":294.84,"y":197.2},{"n":4,"x":200.13,"y":218.73},{"n":5,"x":388.5,"y":206.44},{"n":6,"x":265.66,"y":122.35},{"n":7,"x":371.52,"y":102.33},{"n":9,"x":280.27,"y":213.58},{"n":10,"x":130.16,"y":241.19},{"n":11,"x":366.21,"y":207.39},{"n":12,"x":228.66,"y":73.42},{"n":13,"x":308.1,"y":64.81},{"n":14,"x":312.77,"y":228.06},{"n":15,"x":56.74,"y":208.02},{"n":8,"x":90.5,"y":98.29}]},
  {id:99,name:"L99 cross",layout:{"pattern":"cross","cue":{"x":139.26,"y":162.73}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":320,"y":150},{"n":2,"x":344,"y":150},{"n":3,"x":296,"y":150},{"n":4,"x":322.93,"y":177.31},{"n":5,"x":122.3,"y":218.37},{"n":6,"x":368,"y":150},{"n":7,"x":272,"y":150},{"n":9,"x":319.94,"y":198.31},{"n":10,"x":324.8,"y":97.15},{"n":11,"x":242.71,"y":74.94},{"n":12,"x":294.2,"y":117},{"n":13,"x":344.58,"y":124},{"n":14,"x":122.91,"y":254.66},{"n":15,"x":392,"y":150},{"n":8,"x":320,"y":222}]},
  {id:100,name:"L100 sides",layout:{"pattern":"sides","cue":{"x":96.61,"y":165.67}},target:{"type":"clear","solids":7,"stripes":7},limits:{"shots":32,"fouls":2},spawn:[{"n":1,"x":138.44,"y":60},{"n":2,"x":381.72,"y":72.86},{"n":3,"x":117.9,"y":85.71},{"n":4,"x":367.53,"y":99.11},{"n":5,"x":82,"y":111.43},{"n":6,"x":373.96,"y":124.29},{"n":7,"x":131.29,"y":137.14},{"n":9,"x":370.1,"y":152.71},{"n":10,"x":75.18,"y":162.9},{"n":11,"x":368.18,"y":176.96},{"n":12,"x":112.67,"y":188.57},{"n":13,"x":394.65,"y":201.43},{"n":14,"x":115.07,"y":154.52},{"n":15,"x":384.4,"y":227.14},{"n":8,"x":131.03,"y":240}]},
]);

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
    const t = L2 <= 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function pathClear(x1, y1, x2, y2, balls, ignore, cl) {
    for (const b of balls) {
        if (ignore.includes(b.n)) continue;
        if (segDist(b.x, b.y, x1, y1, x2, y2) < cl) return false;
    }
    return true;
}
/* jalur bola->pocket harus lolos zona cushion (uji "jaw"), sesuai aturan physicsStep */
function pathLegal(x1, y1, x2, y2, pocket) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    const n = Math.max(2, Math.ceil(L / 3));
    for (let i = 1; i <= n; i++) {
        const t = i / n, x = x1 + dx * t, y = y1 + dy * t;
        if (Math.hypot(x - pocket.x, y - pocket.y) < 12) return true;
        const cy = y < WALL + 18 || y > H - WALL - 18;
        const cx = x < WALL + 18 || x > W - WALL - 18;
        const mx = Math.abs(x - W / 2) < 16;
        if (x < WALL + BR && !cy) return false;
        if (x > W - WALL - BR && !cy) return false;
        if (y < WALL + BR && !(cx || mx)) return false;
        if (y > H - WALL - BR && !(cx || mx)) return false;
    }
    return false;
}
/* satu bola dianggap bisa dipot: ada pocket dengan jalur bersih + posisi ghost valid */
function pottable(b, balls) {
    for (const p of POCKETS) {
        let ux = p.x - b.x, uy = p.y - b.y;
        const L = Math.hypot(ux, uy); if (L < 1) continue;
        ux /= L; uy /= L;
        if (!pathClear(b.x, b.y, p.x, p.y, balls, [b.n, 0], 2 * BR - 1.5)) continue;
        if (!pathLegal(b.x, b.y, p.x, p.y, p)) continue;
        const gx = b.x - ux * 2 * BR, gy = b.y - uy * 2 * BR;
        if (gx < WALL + BR + 1 || gx > W - WALL - BR - 1 || gy < WALL + BR + 1 || gy > H - WALL - BR - 1) continue;
        let free = true;
        for (const o of balls) {
            if (o.n === b.n || o.n === 0) continue;
            if (Math.hypot(o.x - gx, o.y - gy) < 2 * BR + 1) { free = false; break; }
        }
        if (free) return true;
    }
    return false;
}
function rackFallback(nums) {
    const ax = 306, cy = H / 2, dxr = BR * 1.74, dyr = BR * 2.02;
    const balls = [{ n: 0, x: 120, y: cy }, { n: 8, x: ax + 2 * dxr, y: cy }];
    const others = nums.filter((n) => n !== 8);
    let k = 0;
    for (let row = 0; row < 5; row++) {
        for (let i = 0; i <= row; i++) {
            if (row === 2 && i === 1) continue;
            if (k >= others.length) break;
            balls.push({ n: others[k++], x: ax + row * dxr, y: cy + (i - row / 2) * dyr });
        }
    }
    return balls;
}
/* generator level acak yang diverifikasi bisa diselesaikan.
   Bola ditempatkan satu per satu; setiap penambahan harus menjaga
   SEMUA bola tetap punya jalur pot langsung (menghapus bola hanya
   membuka jalur baru, jadi urutan pot apa pun tetap valid). */
function generateLevel(seed, level, mode) {
    const rng = mulberry32(seed);
    const ns = Math.min(2 + level, 7);
    const nt = mode === "solo" ? Math.min(1 + level, 7) : ns;
    const pick = (arr, k) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a.slice(0, k);
    };
    const nums = [...pick([1, 2, 3, 4, 5, 6, 7], ns), ...pick([9, 10, 11, 12, 13, 14, 15], nt), 8];
    const lo = WALL + BR + 8, hiX = W - WALL - BR - 8, hiY = H - WALL - BR - 8;
    const finish = (list) => list.map((b) => ({ n: b.n, x: r2(b.x), y: r2(b.y), vx: 0, vy: 0 }));
    for (let attempt = 0; attempt < 40; attempt++) {
        const balls = [{ n: 0, x: 45 + rng() * 105, y: 60 + rng() * 180 }];
        let ok = true;
        for (const n of nums) {
            let placed = false;
            for (let t = 0; t < 90; t++) {
                const x = lo + rng() * (hiX - lo), y = lo + rng() * (hiY - lo);
                if (POCKETS.some((p) => Math.hypot(x - p.x, y - p.y) < PR + BR + 8)) continue;
                if (balls.some((b) => Math.hypot(x - b.x, y - b.y) < 2 * BR + 6)) continue;
                const cand = balls.concat([{ n, x, y }]);
                if (cand.every((b) => b.n === 0 || pottable(b, cand))) {
                    balls.push({ n, x, y }); placed = true; break;
                }
            }
            if (!placed) { ok = false; break; }
        }
        if (ok) return finish(balls);
    }
    return finish(rackFallback(nums)); // fallback: rack segitiga klasik
}


function getLevelDef(level, mode) {
    if (level <= TOTAL_PREDEFINED) {
        const d = LEVELS[level - 1];
        return {
            id: d.id,
            name: d.name,
            layout: d.layout,
            target: d.target,
            limits: { shots: d.limits.shots, fouls: d.limits.fouls },
            balls: [{ n: 0, x: d.layout.cue.x, y: d.layout.cue.y, vx: 0, vy: 0 }, ...d.spawn.map((b) => ({ n: b.n, x: b.x, y: b.y, vx: 0, vy: 0 }))],
            generator: false,
        };
    }
    // 101+ endless generator: deterministic seed from level, scales difficulty
    const seed = ((level * 1103515245 + 12345) >>> 0);
    const balls = generateLevel(seed, Math.min(level, 200), mode);
    const total = balls.filter((b) => b.n !== 0).length;
    return {
        id: level,
        name: "L" + level + " endless",
        layout: { pattern: "endless", cue: { x: balls.find((b) => b.n === 0)?.x || 120, y: balls.find((b) => b.n === 0)?.y || 150 } },
        target: { type: "clear", solids: Math.min(7, 4 + Math.floor((level - 101) / 20)), stripes: Math.min(7, 3 + Math.floor((level - 101) / 15)) },
        limits: { shots: Math.max(8, Math.round(total * 2.0)), fouls: 2 },
        balls,
        generator: true,
    };
}
/* fisika satu langkah tetap (deterministik, diverifikasi via simulasi):
   - capture pocket r=12 + aturan gutter (bola tak bisa kabur)
   - cushion punya celah di pocket sudut & tengah
   - tumbukan CCD: rewind ke titik kontak eksak -> arah akurat
   - gesek eksponensial 0.75/s + linear 18px/s^2 -> settle <= ~4 dtk */
function physicsStep(list, h, potted) {
    const R = 2 * BR;
    for (const b of list) {
        b.x += b.vx * h; b.y += b.vy * h;
        let cap = false;
        for (const p of POCKETS) {
            const dx = p.x - b.x, dy = p.y - b.y;
            if (dx * dx + dy * dy < 144) { cap = true; break; }
        }
        if (!cap && (b.x < WALL - 4 || b.x > W - WALL + 4 || b.y < WALL - 4 || b.y > H - WALL + 4)) cap = true;
        if (cap) { potted.push(b.n); b.dead = true; b.vx = 0; b.vy = 0; continue; }
        if (b.x < WALL + BR && b.y > WALL + 18 && b.y < H - WALL - 18) { b.x = WALL + BR; b.vx = Math.abs(b.vx) * 0.9; }
        if (b.x > W - WALL - BR && b.y > WALL + 18 && b.y < H - WALL - 18) { b.x = W - WALL - BR; b.vx = -Math.abs(b.vx) * 0.9; }
        const tb = (b.x > WALL + 18 && b.x < W / 2 - 16) || (b.x > W / 2 + 16 && b.x < W - WALL - 18);
        if (tb && b.y < WALL + BR) { b.y = WALL + BR; b.vy = Math.abs(b.vy) * 0.9; }
        if (tb && b.y > H - WALL - BR) { b.y = H - WALL - BR; b.vy = -Math.abs(b.vy) * 0.9; }
    }
    for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.dead) continue;
        for (let j = i + 1; j < list.length; j++) {
            const b = list[j]; if (b.dead) continue;
            const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
            if (d2 > 1e-6 && d2 < R * R) {
                const rvx = a.vx - b.vx, rvy = a.vy - b.vy;
                if (rvx * dx + rvy * dy <= 0) continue;
                const A = rvx * rvx + rvy * rvy, B = 2 * (dx * rvx + dy * rvy), C = d2 - R * R;
                let s = 0;
                if (A > 1e-9) {
                    const disc = B * B - 4 * A * C;
                    if (disc >= 0) s = clamp((-B + Math.sqrt(disc)) / (2 * A), 0, h);
                }
                a.x -= a.vx * s; a.y -= a.vy * s; b.x -= b.vx * s; b.y -= b.vy * s;
                let nx = b.x - a.x, ny = b.y - a.y, d = Math.hypot(nx, ny) || 1e-4;
                nx /= d; ny /= d;
                const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
                if (rel > 0) {
                    const jj = (rel * 1.95) / 2;
                    a.vx -= jj * nx; a.vy -= jj * ny; b.vx += jj * nx; b.vy += jj * ny;
                }
                a.x += a.vx * s; a.y += a.vy * s; b.x += b.vx * s; b.y += b.vy * s;
                nx = b.x - a.x; ny = b.y - a.y; d = Math.hypot(nx, ny) || 1e-4;
                if (d < R) {
                    const push = (R - d) / 2 + 0.01; nx /= d; ny /= d;
                    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
                }
            }
        }
    }
    for (const b of list) {
        if (b.dead) continue;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp < 3) { b.vx = 0; b.vy = 0; }
        else { const f = Math.max(0, 1 - 0.75 * h - (18 * h) / sp); b.vx *= f; b.vy *= f; }
    }
    return list.filter((b) => !b.dead);
}
/* raycast untuk garis bantu cheat: tumbukan pertama / cushion */
function raycast(cue, d, balls) {
    let tBest = Infinity, hit = null;
    for (const b of balls) {
        if (b.n === 0) continue;
        const mx = cue.x - b.x, my = cue.y - b.y;
        const bd = mx * d.x + my * d.y;
        const disc = bd * bd - (mx * mx + my * my - 4 * BR * BR);
        if (disc < 0) continue;
        const t = -bd - Math.sqrt(disc);
        if (t > 0.001 && t < tBest) { tBest = t; hit = b; }
    }
    const lo = WALL + BR, hiX = W - WALL - BR, hiY = H - WALL - BR;
    let tc = Infinity;
    if (d.x > 1e-6) tc = Math.min(tc, (hiX - cue.x) / d.x);
    if (d.x < -1e-6) tc = Math.min(tc, (lo - cue.x) / d.x);
    if (d.y > 1e-6) tc = Math.min(tc, (hiY - cue.y) / d.y);
    if (d.y < -1e-6) tc = Math.min(tc, (lo - cue.y) / d.y);
    if (tc < tBest) { tBest = tc; hit = null; }
    if (!isFinite(tBest)) tBest = 60;
    return { t: tBest, ball: hit, x: cue.x + d.x * tBest, y: cue.y + d.y * tBest };
}
/* solver pot terbaik (dipakai bot + cheat auto-aim). Akurasi ~94% tanpa noise. */
function findBestShot(balls, group) {
    const cue = balls.find((b) => b.n === 0);
    if (!cue) return null;
    let targets = balls.filter((b) => inGroup(b.n, group));
    if (!targets.length) targets = balls.filter((b) => b.n === 8);
    let best = null;
    for (const t of targets) {
        for (const p of POCKETS) {
            let ux = p.x - t.x, uy = p.y - t.y;
            const d2p = Math.hypot(ux, uy); if (d2p < 1) continue;
            ux /= d2p; uy /= d2p;
            const gx = t.x - ux * 2 * BR, gy = t.y - uy * 2 * BR;
            if (gx < WALL + BR + 1 || gx > W - WALL - BR - 1 || gy < WALL + BR + 1 || gy > H - WALL - BR - 1) continue;
            let ax = gx - cue.x, ay = gy - cue.y;
            const d1 = Math.hypot(ax, ay); if (d1 < 1) continue;
            ax /= d1; ay /= d1;
            const cut = ax * ux + ay * uy;
            if (cut < 0.35) continue;
            if (!pathClear(cue.x, cue.y, gx, gy, balls, [0, t.n], 2 * BR - 0.5)) continue;
            if (!pathClear(t.x, t.y, p.x, p.y, balls, [t.n, 0], 2 * BR - 0.5)) continue;
            if (!pathLegal(t.x, t.y, p.x, p.y, p)) continue;
            if (balls.some((b) => b.n !== t.n && b.n !== 0 && Math.hypot(b.x - gx, b.y - gy) < 2 * BR + 0.5)) continue;
            const vObj = d2p * 0.95 + 65;
            const vNeed = vObj / cut + d1 * 0.9 + 35;
            if (vNeed > SPEED_MIN + SPEED_RANGE) continue; // tidak feasible dgn power maksimum
            const vCue = Math.max(160, vNeed);
            const score = cut * 2 - d1 / 600 - d2p / 900;
            if (!best || score > best.score) {
                best = { score, angle: Math.atan2(ay, ax), power: clamp((vCue - SPEED_MIN) / SPEED_RANGE, 0.05, 1), targetN: t.n };
            }
        }
    }
    return best;
}

/* ================= mount ================= */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isAuthority = !online || room.isHost;
    const uid = Math.random().toString(36).slice(2, 7);
    let roomData = room?.room || null;
    let state = null;

    ensureGameStyle(META.id, GAME_CSS);
    const ui = createGameShell(root, {
      prefix: "pl",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score"],
        values: { level: "1", left: "0", best: "0" },
      },
      info: [
        { key: "group", label: "GRUP", value: "-" },
        { key: "fouls", label: "FOUL", value: "0/" + FOUL_MAX, el: "chipfoul" },
        { key: "shots", label: "SHOT", value: "0" },
        { raw: '<span class="gui-chip game-status"><i class="game-status-dot" data-el="dot"></i><span data-status>Siap</span></span>' },
        { raw: '<span class="gui-chip gui-badge" data-el="chipcheat" hidden>CHEAT</span>' },
        { raw: '<span class="gui-chip pl-msg" data-el="banner" title="">Tarik dari bola putih untuk membidik — lepas untuk menembak.</span>' },
      ],
      controls: [
        { label: "Pad", icon: "gamepad2", attrs: ' data-act="pad" data-el="padbtn"' },
        { label: "Shoot", icon: "target", attrs: ' data-act="shoot" data-el="hudshoot"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "pl-svg", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet",
            "data-el": "svg", role: "img", "aria-label": "Meja pool",
          }, board);
          mk("g", { "data-el": "table" }, svg);
          mk("g", { "data-el": "balls" }, svg);
          mk("line", { class: "pl-aim", "data-el": "aim", visibility: "hidden" }, svg);
          mk("line", { class: "pl-target", "data-el": "target", visibility: "hidden" }, svg);
          mk("circle", { class: "pl-ghost", "data-el": "ghost", r: BR, visibility: "hidden" }, svg);
          const power = mk("g", { "data-el": "power", visibility: "hidden" }, svg);
          mk("rect", { x: WALL, y: H - 9, width: W - 2 * WALL, height: 4, rx: 2, fill: "#ffffff26" }, power);
          mk("rect", { "data-el": "powerfill", x: WALL, y: H - 9, width: 0, height: 4, rx: 2, fill: "#f59e0b" }, power);
          return { svg };
        },
      },
      overlays: {
        start: {
          title: "Pool — 8-ball mini",
          body: '<div data-el="localstart"><p>100 level campaign terkurasi + endless dari level 101. Masukkan semua bola solid (1–7), lalu 8-ball sebelum shot limit habis. Di solo, stripe adalah blocker. Scratch/pot stripe = foul; melewati foul limit level = kalah.</p></div>' +
            '<div data-el="waitbox" hidden><p>Host sedang menyiapkan meja. Kamu masuk otomatis begitu state tersedia.</p></div>',
          footHTML: '<div class="gui-foot" data-el="localstartfoot">' +
            '<button class="gui-btn gui-primary" type="button" data-act="start-solo">Solo</button>' +
            '<button class="gui-btn gui-primary" type="button" data-act="start-bot">Lawan Bot</button>' +
            '<button class="gui-btn" type="button" data-help>How to play</button></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan & foul", items: [
              "Pot semua bola grupmu (Solid 1–7 / Stripe 9–15), lalu 8-ball. Di solo, stripe adalah blocker.",
              `Scratch (bola putih masuk) atau pot stripe di solo = foul. Melebihi foul limit level = kalah. Habis shot limit = gagal. 8-ball masuk sebelum grup habis = kalah.`,
              "Giliran pertama diundi acak; pot bola sendiri berarti lanjut, gagal atau foul memindahkan giliran.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">Mouse</span> — bidik; klik atau tarik dari bola putih lalu lepas untuk menembak (makin jauh = makin kuat).',
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> bidik (<span class="gui-kbd">Shift</span> halus) · <span class="gui-kbd">↑</span> <span class="gui-kbd">↓</span> tenaga · <span class="gui-kbd">Space</span> tembak · <span class="gui-kbd">R</span> rack baru.',
              '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda.',
            ] },
            { title: "Mobile & online", items: [
              "Tarik di meja, atau pakai pad virtual L / R (bidik), - / + (tenaga), lalu SHOOT.",
              "Online: posisi (Solid/Stripe, P1/P2) dan giliran pertama diundi acak oleh host.",
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          paragraphs: ["Hanya mode lokal. Skor best tidak disimpan saat cheat dipakai."],
          toggles: [
            { key: "cheat", value: "guide", label: "Garis bantu penuh (prediksi tumbukan)" },
            { key: "cheat", value: "slow", label: "Slow motion" },
            { key: "cheat", value: "noFoul", label: "Anti-foul (scratch tidak dihitung)" },
          ],
          cardActions: [
            { key: "act", value: "autoaim", label: "Auto-aim" },
            { key: "act", value: "cheatpot", label: "Pot 1 bola" },
            { key: "act", value: "resetfouls", label: "Reset foul" },
            { key: "act", value: "cheatwin", label: "Menang instan" },
          ],
        },
        over: {
          title: '<span data-el="title">Rack selesai</span>',
          body: '<p data-el="reason"></p>',
          actions: [
            { label: "Level berikutnya", variant: "gui-primary", attrs: ' data-act="next" data-el="btnnext"' },
            { label: "Ulangi / rack baru", attrs: ' data-act="restart"' },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "pl-pad" }, padEl);
          const aim = mk("div", {}, pad);
          const aimRow = mk("div", { class: "pl-padgrp" }, aim);
          mk("button", { class: "pl-padbtn", type: "button", "data-hold": "rotL", "aria-label": "Putar bidikan kiri", text: "L" }, aimRow);
          mk("button", { class: "pl-padbtn", type: "button", "data-hold": "rotR", "aria-label": "Putar bidikan kanan", text: "R" }, aimRow);
          mk("div", { class: "pl-padlbl", text: "Bidik" }, aim);
          const shoot = mk("div", {}, pad);
          mk("button", { class: "pl-shoot", type: "button", "data-act": "shoot", "data-el": "shoot", text: "SHOOT" }, shoot);
          const power = mk("div", {}, pad);
          const powerRow = mk("div", { class: "pl-padgrp" }, power);
          mk("button", { class: "pl-padbtn", type: "button", "data-hold": "powD", "aria-label": "Kurangi tenaga", text: "-" }, powerRow);
          mk("button", { class: "pl-padbtn", type: "button", "data-hold": "powU", "aria-label": "Tambah tenaga", text: "+" }, powerRow);
          mk("div", { class: "pl-padlbl", text: "Tenaga" }, power);
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const wrap = ui.app;
    const svgEl = $('[data-el="svg"]');
    const tableG = $('[data-el="table"]');
    const ballsG = $('[data-el="balls"]');
    const aimEl = $('[data-el="aim"]');
    const targetEl = $('[data-el="target"]');
    const ghostEl = $('[data-el="ghost"]');
    const powerG = $('[data-el="power"]');
    const powerFill = $('[data-el="powerfill"]');
    const bannerEl = $('[data-el="banner"]');
    const statusEl = $("[data-status]");
    const statusDot = $('[data-el="dot"]');
    const hudLevel = $('[data-hud="level"]');
    const hudGroup = $('[data-hud="group"]');
    const hudLeft = $('[data-hud="left"]');
    const hudFouls = $('[data-hud="fouls"]');
    const hudShots = $('[data-hud="shots"]');
    const hudBest = $('[data-hud="best"]');
    const chipFoul = $('[data-el="chipfoul"]');
    const chipCheat = $('[data-el="chipcheat"]');
    const ovStart = $('[data-ov="start"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheat = $('[data-ov="cheat"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovTitle = $('[data-el="title"]');
    const ovReason = $('[data-el="reason"]');
    const localStart = $('[data-el="localstart"]');
    const localStartFoot = $('[data-el="localstartfoot"]');
    const waitBox = $('[data-el="waitbox"]');
    const btnNext = $('[data-el="btnnext"]');
    const shootBtn = $('[data-el="shoot"]');
    const hudShoot = $('[data-el="hudshoot"]');
    const restartBtn = $('[data-ui-action="restart"]');
    const cheatBtn = $('[data-ui-action="cheats"]');
    const padBtn = $('[data-el="padbtn"]');
    const pauseBtn = $('[data-ui-action="pause"]');

    /* ---------------- state lokal (non-kanonik) ---------------- */
    let begun = false, destroyed = false, dirty = true;
    let sim = null; // {id, balls, potted, acc, steps, done}
    const aim = { angle: 0, power: 0.5, visible: false, init: false };
    const held = {};
    const cheats = { guide: false, slow: false, noFoul: false };
    let cheatsUsed = false, padForced = null;
    let dragging = false, dragMoved = false, dragType = "mouse", downPt = null;
    let raf = 0, lastT = 0, botTimer = 0;
    const unsubs = [];
    let best = 0;
    try {
        best = parseInt(localStorage.getItem(CAMPAIGN_KEY) || "0", 10) || 0;
        for (const k of LEGACY_PROGRESS_KEYS) localStorage.removeItem(k);
    } catch (e) { }
    let helpOpen = false, cheatsOpen = false, paused = false, autoResume = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("poolHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("poolHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    const mySeat = () => (!online ? 0 : !state ? -1 : room.isHost ? state.hostSeat : 1 - state.hostSeat);
    function canAim() {
        if (!state || destroyed || paused || helpOpen || cheatsOpen) return false;
        if (!online && !begun) return false;
        if (state.phase !== "aim" || state.winner !== null || sim) return false;
        return state.mode === "solo" || state.turn === mySeat();
    }
    const clearBotTimer = () => { if (botTimer) { clearTimeout(botTimer); botTimer = 0; } };

    /* ---------------- render ---------------- */
    function renderTable() {
        let html = '<rect x="6" y="6" width="' + (W - 12) + '" height="' + (H - 12) + '" rx="14" fill="#0c3b2e"/>';
        html += '<rect x="' + (WALL - 3) + '" y="' + (WALL - 3) + '" width="' + (W - 2 * WALL + 6) + '" height="' + (H - 2 * WALL + 6) + '" rx="8" fill="#1a7a5c"/>';
        html += '<line x1="' + (WALL + 60) + '" y1="' + WALL + '" x2="' + (WALL + 60) + '" y2="' + (H - WALL) + '" stroke="#ffffff14" stroke-width="1.5"/>';
        html += '<circle cx="' + (WALL + 60) + '" cy="' + H / 2 + '" r="2" fill="#ffffff22"/>';
        for (const p of POCKETS) html += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + PR + '" fill="#07130d"/>';
        tableG.innerHTML = html;
    }
    function ballSvg(b) {
        const col = BALL_COLORS[b.n] || "#f8fafc";
        let inner = "";
        if (isStripe(b.n)) {
            inner =
                '<defs><clipPath id="plc' + uid + b.n + '"><circle cx="' + b.x + '" cy="' + b.y + '" r="' + BR + '"/></clipPath></defs>' +
                '<rect x="' + (b.x - BR) + '" y="' + (b.y - 3.9) + '" width="' + 2 * BR + '" height="7.8" fill="' + col + '" clip-path="url(#plc' + uid + b.n + ')"/>';
        } else if (b.n !== 0 && b.n !== 8) {
            inner = '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + BR + '" fill="' + col + '"/>';
        } else if (b.n === 8) {
            inner = '<circle cx="' + b.x + '" cy="' + b.y + '" r="' + BR + '" fill="#111827"/>';
        }
        const label =
            b.n === 0
                ? '<circle cx="' + b.x + '" cy="' + b.y + '" r="1.8" fill="#b91c1c"/>'
                : '<circle cx="' + b.x + '" cy="' + b.y + '" r="4.2" fill="#f8fafc"/><text x="' + b.x + '" y="' + (b.y + 2.8) + '">' + b.n + "</text>";
        return '<g class="pl-ball" data-n="' + b.n + '"><circle cx="' + b.x + '" cy="' + b.y + '" r="' + BR + '" fill="#f8fafc"/>' + inner + label + "</g>";
    }
    function renderBalls(list) { ballsG.innerHTML = list.map(ballSvg).join(""); }
    function setBanner(txt, tone) {
        bannerEl.textContent = txt;
        bannerEl.title = txt;
        bannerEl.className = "gui-chip pl-msg" + (tone ? " " + tone : "");
    }
    function padVisible() {
        if (padForced !== null) return padForced;
        return (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || window.innerWidth < 720;
    }
    function renderAll() {
        if (destroyed) return;
        dirty = true;
        const s = state;
        const seat = mySeat();
        const g = groupOfSeat(Math.max(seat, 0));
        const showStart = online ? !s : !begun;
        ovStart.hidden = !showStart || helpOpen || cheatsOpen || paused;
        waitBox.hidden = !online || Boolean(s) || helpOpen || cheatsOpen || paused;
        localStart.hidden = online;
        localStartFoot.hidden = online;
        ovOver.hidden = !(s && s.winner !== null) || helpOpen || cheatsOpen || paused;
        ovHelp.hidden = !helpOpen;
        ovCheat.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        hudLevel.textContent = s ? String(s.level) : "0";
        hudGroup.textContent = s ? (s.mode === "solo" ? "Solid" : groupLabel(g) + (online ? " · P" + (seat + 1) : "")) : "-";
        const list = sim ? sim.balls : s ? s.balls : [];
        hudLeft.textContent = s ? String(list.filter((b) => inGroup(b.n, g)).length) : "0";
        const foulLim = s ? (s.foulLimit || FOUL_MAX) : FOUL_MAX;
        hudFouls.textContent = s ? (s.fouls[seat] || 0) + "/" + foulLim : "0/" + FOUL_MAX;
        hudShots.textContent = s ? (s.shots[seat] || 0) + "/" + (s.shotLimit || "∞") : "0";
        hudBest.textContent = best > 0 ? "Lv " + best : "0";
        chipFoul.classList.toggle("warn", Boolean(s && (s.fouls[seat] || 0) >= ((s.foulLimit || FOUL_MAX) - 1)));
        chipCheat.hidden = online || !(cheatsUsed || cheats.guide || cheats.slow || cheats.noFoul);
        let st = "Siap", dot = "";
        if (!s) { st = "Menunggu host…"; dot = "off"; }
        else if (s.winner !== null) { st = "Selesai"; dot = "off"; }
        else if (s.phase === "shooting" || sim) { st = "Bola bergerak…"; dot = "busy"; }
        else if (!online && !begun) { st = "Pilih mode"; dot = "off"; }
        else if (s.mode === "solo" || s.turn === seat) { st = "Giliranmu"; }
        else if (s.mode === "bot") { st = "Bot berpikir…"; dot = "busy"; }
        else { st = "Giliran lawan…"; dot = "busy"; }
        statusEl.textContent = st;
        statusDot.className = "game-status-dot" + (dot ? " " + dot : "");
        if (s && s.msg) setBanner(s.msg, s.tone);
        if (s && s.winner !== null) {
            const win = s.mode === "solo" ? s.winner === 0 : s.winner === seat;
            ovTitle.textContent = s.mode === "solo" ? (win ? "Level " + s.level + " selesai!" : "Rack gagal") : win ? "Kamu menang!" : "Kamu kalah";
            ovTitle.style.color = win ? "var(--gui-green)" : "var(--gui-red)";
            ovReason.textContent =
                s.reason + " Foul: " + s.fouls[0] + "–" + s.fouls[1] + ", tembakan: " + s.shots[0] + "–" + s.shots[1] + "." +
                (cheatsUsed && !online ? " (cheat aktif — best tidak disimpan)" : "");
            btnNext.hidden = !win;
        }
        shootBtn.disabled = !canAim();
        hudShoot.disabled = !canAim();
        restartBtn.disabled = !s || (!online && !begun);
        cheatBtn.hidden = online;
        padBtn.classList.toggle("on", padVisible());
        wrap.classList.toggle("touch", padVisible());
        syncHudButtons();
    }
    function syncCheatToggles() {
        root.querySelectorAll("[data-cheat]").forEach((btn) => {
            const key = btn.dataset.cheat;
            const on = Boolean(cheats[key]);
            btn.classList.toggle("on", on);
            btn.setAttribute("aria-pressed", String(on));
            const em = btn.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }
    function syncHudButtons() {
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        cheatBtn.classList.toggle("on", !online && (cheatsUsed || cheats.guide || cheats.slow || cheats.noFoul));
        syncCheatToggles();
    }
    function drawAim() {
        const cue = state && state.balls.find((b) => b.n === 0);
        if (!aim.visible || !cue || !canAim()) {
            aimEl.setAttribute("visibility", "hidden");
            ghostEl.setAttribute("visibility", "hidden");
            targetEl.setAttribute("visibility", "hidden");
            powerG.setAttribute("visibility", "hidden");
            return;
        }
        const d = { x: Math.cos(aim.angle), y: Math.sin(aim.angle) };
        let ex, ey;
        if (cheats.guide && !online) {
            const rc = raycast(cue, d, state.balls);
            ex = rc.x; ey = rc.y;
            ghostEl.setAttribute("cx", String(ex));
            ghostEl.setAttribute("cy", String(ey));
            if (rc.ball) {
                let ux = rc.ball.x - ex, uy = rc.ball.y - ey;
                const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
                targetEl.setAttribute("x1", String(rc.ball.x));
                targetEl.setAttribute("y1", String(rc.ball.y));
                targetEl.setAttribute("x2", String(rc.ball.x + ux * 36));
                targetEl.setAttribute("y2", String(rc.ball.y + uy * 36));
                targetEl.setAttribute("visibility", "visible");
            } else targetEl.setAttribute("visibility", "hidden");
        } else {
            const len = 40 + aim.power * 120;
            ex = cue.x + d.x * len; ey = cue.y + d.y * len;
            ghostEl.setAttribute("cx", String(cue.x + d.x * (BR + 2)));
            ghostEl.setAttribute("cy", String(cue.y + d.y * (BR + 2)));
            targetEl.setAttribute("visibility", "hidden");
        }
        aimEl.setAttribute("x1", String(cue.x + d.x * (BR + 2)));
        aimEl.setAttribute("y1", String(cue.y + d.y * (BR + 2)));
        aimEl.setAttribute("x2", String(ex));
        aimEl.setAttribute("y2", String(ey));
        aimEl.setAttribute("visibility", "visible");
        ghostEl.setAttribute("visibility", "visible");
        powerG.setAttribute("visibility", "visible");
        powerFill.setAttribute("width", String((W - 2 * WALL) * aim.power));
    }

    /* ---------------- simulasi tembakan ---------------- */
    function startSim(shot) {
        const list = state.balls.map((b) => ({ n: b.n, x: b.x, y: b.y, vx: 0, vy: 0 }));
        const cue = list.find((b) => b.n === 0);
        if (!cue) { sim = null; return; }
        const sp = SPEED_MIN + shot.power * SPEED_RANGE;
        cue.vx = shot.dx * sp; cue.vy = shot.dy * sp;
        sim = { id: shot.id, balls: list, potted: [], acc: 0, steps: 0, done: false };
        aim.visible = false;
        drawAim();
        dirty = true;
    }
    function respawnCue(list) {
        let x = 120, y = H / 2, guard = 0;
        const free = (x, y) =>
            list.every((b) => (b.x - x) ** 2 + (b.y - y) ** 2 > (2 * BR + 4) ** 2) &&
            POCKETS.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (PR + BR + 6) ** 2);
        while (!free(x, y) && guard++ < 300) {
            x = WALL + BR + 6 + Math.random() * (W / 2 - WALL);
            y = WALL + BR + 6 + Math.random() * (H - 2 * WALL - 12);
        }
        list.push({ n: 0, x: r2(x), y: r2(y), vx: 0, vy: 0 });
    }
    function settle() {
        const potted = sim ? sim.potted.slice() : [];
        const rest = sim ? sim.balls : state.balls;
        sim = null;
        const by = state.shot ? state.shot.by : state.turn;
        const solo = state.mode === "solo";
        const g = groupOfSeat(by);
        state.balls = rest.map((b) => ({ n: b.n, x: r2(b.x), y: r2(b.y), vx: 0, vy: 0 }));
        state.shot = null;
        const cuePotted = potted.includes(0);
        const eight = potted.includes(8);
        const own = potted.filter((n) => inGroup(n, g)).length;
        const opp = potted.filter((n) => n !== 0 && n !== 8 && !inGroup(n, g)).length;
        const leftOwn = state.balls.filter((b) => inGroup(b.n, g)).length;
        let foul = false, msg = "", tone = "", winner = null, reason = "";
        if (cuePotted) { foul = true; msg = "Scratch! Bola putih masuk."; respawnCue(state.balls); }
        if (solo && opp > 0) { foul = true; msg = (msg ? msg + " " : "") + "Stripe adalah blocker — foul."; }
        if (cheats.noFoul && !online) foul = false;
        if (foul) state.fouls[by]++;
        if (eight) {
            const leftBefore = leftOwn + own;
            if (leftBefore > 0) { winner = solo ? -1 : 1 - by; reason = "8-ball masuk terlalu awal."; }
            else if (cuePotted) { winner = solo ? -1 : 1 - by; reason = "Scratch saat memasukkan 8-ball."; }
            else {
                winner = by;
                reason = solo
                    ? "Level " + state.level + " selesai dalam " + state.shots[0] + " tembakan."
                    : "Player " + (by + 1) + " menyelesaikan grupnya lalu 8-ball.";
            }
        }
        const foulLimit = state.foulLimit || FOUL_MAX;
        if (winner === null && state.fouls[by] >= foulLimit) {
            winner = solo ? -1 : 1 - by;
            reason = foulLimit + " foul — rack hangus.";
        }
        const shotLimit = state.shotLimit || 99;
        if (winner === null) {
            if (solo && (state.shots[0] || 0) >= shotLimit) {
                winner = -1; reason = "Shot limit habis (" + shotLimit + ").";
            } else if (!solo && (state.shots[0] || 0) >= shotLimit && (state.shots[1] || 0) >= shotLimit) {
                const l0 = state.balls.filter((b) => inGroup(b.n, groupOfSeat(0))).length;
                const l1 = state.balls.filter((b) => inGroup(b.n, groupOfSeat(1))).length;
                if (l0 !== l1) { winner = l0 < l1 ? 0 : 1; reason = "Shot limit habis — sisa bola menentukan."; }
                else { winner = by; reason = "Shot limit habis — giliran terakhir menentukan."; }
            }
        }
        if (winner !== null) {
            state.winner = winner;
            state.phase = "over";
            state.reason = reason;
            state.msg = winner === -1 ? "Rack gagal." : solo ? "Level selesai!" : "Player " + (winner + 1) + " menang!";
            state.tone = (solo ? winner === 0 : winner === mySeat()) ? "good" : "bad";
            if (solo && winner === 0 && !cheatsUsed && state.level > best) {
                best = state.level;
                try { localStorage.setItem(CAMPAIGN_KEY, String(best)); } catch (e) { }
            }
        } else {
            state.phase = "aim";
            const keep = own > 0 && !foul;
            state.turn = solo ? 0 : keep ? by : 1 - by;
            if (!msg) {
                if (own > 0) msg = "Mantap — " + own + " bola masuk." + (leftOwn === 0 ? " Grup bersih, saatnya 8-ball!" : "");
                else if (opp > 0 && !solo) msg = "Bola lawan masuk — giliran berpindah.";
                else msg = "Tidak ada bola masuk.";
            } else if (leftOwn === 0 && !eight) msg += " Saatnya 8-ball!";
            tone = foul ? "bad" : own > 0 ? "good" : "";
            state.msg = msg;
            state.tone = tone;
        }
        publish();
        if (!online && state.mode === "bot" && state.phase === "aim" && state.turn === 1) scheduleBot();
    }

    /* ---------------- game flow ---------------- */
    function newGame(gmode, level) {
        const def = getLevelDef(level, gmode);
        const hostSeat = Math.random() < 0.5 ? 0 : 1; // undian posisi pemain (online)
        const turn = gmode === "solo" ? 0 : Math.random() < 0.5 ? 0 : 1; // undian jalan duluan
        const toss =
            gmode === "solo"
                ? (def.name ? def.name + " — " : "Level " + level + " — ") + "habiskan solid lalu 8-ball. Shot: " + def.limits.shots + "."
                : "Undian: Player " + (turn + 1) + " (" + groupLabel(groupOfSeat(turn)) + ") jalan duluan. Shot: " + def.limits.shots + ".";
        return {
            v: 2, mode: gmode, level, seed: 0, hostSeat, turn,
            phase: "aim", seq: 0, shot: null, balls: def.balls,
            fouls: [0, 0], shots: [0, 0], winner: null, reason: "", msg: toss, tone: "",
            shotLimit: def.limits.shots, foulLimit: def.limits.fouls,
            levelName: def.name, target: def.target, generator: def.generator,
        };
    }
    function publish() {
        renderAll();
        if (online && room.isHost && state) {
            try { room.publishState(state).catch(console.warn); } catch (e) { console.warn(e); }
        }
    }
    function applyAction(a, actor) {
        if (destroyed || !state || !a) return;
        if (a.type === "shoot") {
            if (state.phase !== "aim" || state.winner !== null || sim) return;
            if (state.mode === "solo" ? actor !== 0 : actor !== state.turn) return;
            const dx = +a.dx, dy = +a.dy, pw = clamp(+a.power || 0, 0.05, 1);
            const L = Math.hypot(dx, dy);
            if (!(L > 0.0001)) return;
            if (!state.balls.some((b) => b.n === 0)) return;
            state.seq = (state.seq || 0) + 1;
            state.shot = { id: state.seq, dx: dx / L, dy: dy / L, power: pw, by: actor };
            state.shots[actor] = (state.shots[actor] || 0) + 1;
            state.phase = "shooting";
            state.msg = ""; state.tone = "";
            clearBotTimer();
            publish();
            startSim(state.shot);
        } else if (a.type === "restart" || a.type === "next") {
            if (online && !room.isHost) return;
            const lvl = a.type === "next" ? state.level + 1 : state.level;
            const gmode = state.mode;
            clearBotTimer();
            sim = null;
            aim.init = false; aim.visible = false;
            state = newGame(gmode, lvl);
            publish();
            if (gmode === "bot" && state.turn === 1) scheduleBot();
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            try { room.sendAction(action).catch(console.warn); } catch (e) { console.warn(e); }
            return;
        }
        applyAction(action, mySeat());
    }
    function onCanonical(next) {
        if (destroyed || !next) return;
        state = next;
        if (state.phase === "shooting" && state.shot) {
            if (!sim || sim.id !== state.shot.id) startSim(state.shot);
        } else {
            sim = null;
        }
        renderAll();
    }
    function scheduleBot() {
        clearBotTimer();
        botTimer = setTimeout(botPlay, 900 + Math.random() * 800);
    }
    function botPlay() {
        botTimer = 0;
        if (destroyed || !state || state.mode !== "bot" || state.phase !== "aim" || state.turn !== 1 || state.winner !== null) return;
        const g = groupOfSeat(1);
        const s = findBestShot(state.balls, g);
        const noise = Math.max(0.006, 0.05 - state.level * 0.006); // makin tinggi level, makin akurat
        let angle, power;
        if (s) {
            angle = s.angle + (Math.random() - 0.5) * 2 * noise;
            if (Math.random() < 0.15) angle += (Math.random() - 0.5) * 0.1; // sesekali blunder
            power = clamp(s.power * (0.92 + Math.random() * 0.16), 0.05, 1);
        } else {
            const cue = state.balls.find((b) => b.n === 0);
            let targets = state.balls.filter((b) => inGroup(b.n, g));
            if (!targets.length) targets = state.balls.filter((b) => b.n === 8);
            if (!cue || !targets.length) return;
            let t = targets[0], bd = Infinity;
            for (const b of targets) {
                const d = (b.x - cue.x) ** 2 + (b.y - cue.y) ** 2;
                if (d < bd) { bd = d; t = b; }
            }
            angle = Math.atan2(t.y - cue.y, t.x - cue.x) + (Math.random() - 0.5) * 0.06;
            power = 0.45 + Math.random() * 0.2;
        }
        applyAction({ type: "shoot", dx: Math.cos(angle), dy: Math.sin(angle), power }, 1);
    }

    /* ---------------- cheat (lokal saja) ---------------- */
    function handleCheat(op) {
        if (online || !state || !begun) return;
        cheatsUsed = true;
        const seat = mySeat();
        const g = groupOfSeat(seat);
        if (op === "autoaim") {
            const s = findBestShot(state.balls, g);
            if (!s) { setBanner("Tidak ada pot langsung dari posisi ini.", "bad"); renderAll(); return; }
            aim.angle = s.angle; aim.power = s.power; aim.init = true; aim.visible = true;
            setBanner("Auto-aim: bola " + s.targetN + ". Tekan Space / SHOOT.", "good");
            drawAim();
            return;
        }
        if (op === "resetfouls") {
            state.fouls[seat] = 0;
            state.msg = "Foul direset (cheat)."; state.tone = "";
            publish();
            return;
        }
        if (state.phase !== "aim" || state.winner !== null || sim) { setBanner("Tunggu bola berhenti dulu.", ""); return; }
        if (op === "cheatpot") {
            const targets = state.balls.filter((b) => inGroup(b.n, g));
            let n;
            if (targets.length) { const s = findBestShot(state.balls, g); n = s ? s.targetN : targets[0].n; }
            else n = 8;
            state.balls = state.balls.filter((b) => b.n !== n);
            if (n === 8) {
                state.winner = seat; state.phase = "over";
                state.reason = "Menang via cheat."; state.msg = "Level selesai!"; state.tone = "good";
            } else {
                const left = state.balls.filter((b) => inGroup(b.n, g)).length;
                state.msg = "Cheat: bola " + n + " dimasukkan." + (left === 0 ? " Saatnya 8-ball!" : "");
                state.tone = "good";
            }
            publish();
            return;
        }
        if (op === "cheatwin") {
            state.balls = state.balls.filter((b) => !inGroup(b.n, g) && b.n !== 8);
            state.winner = seat; state.phase = "over";
            state.reason = "Menang via cheat (instant win).";
            state.msg = state.mode === "solo" ? "Level selesai!" : "Kamu menang!";
            state.tone = "good";
            publish();
        }
    }

    /* ---------------- input: aiming ---------------- */
    function ensureAim() {
        if (aim.init || !state) return;
        const cue = state.balls.find((b) => b.n === 0);
        const g = groupOfSeat(Math.max(mySeat(), 0));
        let targets = state.balls.filter((b) => inGroup(b.n, g));
        if (!targets.length) targets = state.balls.filter((b) => b.n === 8);
        if (cue && targets.length) {
            let t = targets[0], bd = Infinity;
            for (const b of targets) {
                const d = (b.x - cue.x) ** 2 + (b.y - cue.y) ** 2;
                if (d < bd) { bd = d; t = b; }
            }
            aim.angle = Math.atan2(t.y - cue.y, t.x - cue.x);
        }
        aim.init = true;
    }
    function fire() {
        if (!canAim()) return;
        ensureAim();
        aim.visible = false;
        drawAim();
        submitAction({ type: "shoot", dx: Math.cos(aim.angle), dy: Math.sin(aim.angle), power: aim.power });
    }
    function svgPoint(e) {
        const r = svgEl.getBoundingClientRect();
        // SVG dipasang preserveAspectRatio="xMidYMid meet": petakan dari-area
        // viewBox yang benar-benar ter gambar (bisa letterbox saat board flex:1).
        const scale = Math.min(r.width / W, r.height / H);
        const dw = W * scale, dh = H * scale;
        const ox = r.left + (r.width - dw) / 2, oy = r.top + (r.height - dh) / 2;
        return { x: ((e.clientX - ox) / dw) * W, y: ((e.clientY - oy) / dh) * H };
    }
    function aimFromPoint(pt, withPower) {
        const cue = state && state.balls.find((b) => b.n === 0);
        if (!cue) return;
        const dx = pt.x - cue.x, dy = pt.y - cue.y, dist = Math.hypot(dx, dy);
        if (dist < 2) return;
        aim.angle = Math.atan2(dy, dx);
        aim.init = true;
        if (withPower) aim.power = clamp((dist - 10) / 170, 0.05, 1);
        aim.visible = true;
    }
    function onSvgDown(e) {
        if (!canAim()) return;
        dragging = true; dragMoved = false; dragType = e.pointerType || "mouse";
        downPt = svgPoint(e);
        try { svgEl.setPointerCapture(e.pointerId); } catch (err) { }
        aimFromPoint(downPt, true);
        e.preventDefault();
    }
    function onSvgMove(e) {
        if (!canAim()) return;
        const pt = svgPoint(e);
        if (dragging) {
            if (downPt && Math.hypot(pt.x - downPt.x, pt.y - downPt.y) > 6) dragMoved = true;
            aimFromPoint(pt, true);
        } else if ((e.pointerType || "mouse") === "mouse") {
            aimFromPoint(pt, false); // hover = bidik, tenaga tetap
        }
    }
    function onSvgUp() {
        if (!dragging) return;
        dragging = false;
        if (canAim() && (dragType === "mouse" || dragMoved)) fire();
    }
    function onSvgCancel() { dragging = false; }

    /* ---------------- input: keyboard ---------------- */
    const KEYMAP = {
        ArrowLeft: "rotL", a: "rotL", A: "rotL",
        ArrowRight: "rotR", d: "rotR", D: "rotR",
        ArrowUp: "powU", w: "powU", W: "powU",
        ArrowDown: "powD", s: "powD", S: "powD",
        Shift: "fine",
    };
    function playable() { return Boolean(state && (begun || online) && state.winner === null); }
    function setPaused(v) {
        if (!state || paused === v) return;
        paused = v;
        if (v) clearBotTimer();
        else {
            lastT = performance.now(); // geser anchor waktu agar tidak loncat saat resume
            held.rotL = held.rotR = held.powU = held.powD = held.fine = false;
            if (state.mode === "bot" && state.phase === "aim" && state.turn === 1 && !helpOpen && !cheatsOpen) scheduleBot();
        }
        renderAll();
    }
    function pauseForPanel() {
        if (playable() && !paused) { setPaused(true); autoResume = true; }
    }
    function maybeAutoResume() {
        if (autoResume && !helpOpen && !cheatsOpen) { autoResume = false; setPaused(false); }
        else renderAll();
    }
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        if (next) { cheatsOpen = false; pauseForPanel(); }
        helpOpen = next;
        if (!next) maybeAutoResume(); else renderAll();
    }
    function toggleCheats(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !cheatsOpen;
        if (next) { helpOpen = false; pauseForPanel(); }
        cheatsOpen = next;
        if (!next) maybeAutoResume(); else renderAll();
    }
    function onKeyDown(e) {
        if (destroyed || !root.isConnected || !state || e.metaKey || e.ctrlKey || e.altKey) return;
        const k = e.key, code = e.code || "";
        const helpKey = code === "KeyH" || k === "h" || k === "H" || k === "?";
        const cheatKey = code === "KeyC" || k === "c" || k === "C";
        const pauseKey = code === "KeyP" || k === "p" || k === "P" || k === "Escape";
        const restartKey = code === "KeyR" || k === "r" || k === "R";
        // Prioritas: help → cheats → pause/Escape → aksi game.
        if (helpKey) { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (cheatKey && !online) { if (!e.repeat) toggleCheats(); e.preventDefault(); return; }
        if (pauseKey) {
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (playable() || paused) setPaused(!paused);
            }
            e.preventDefault(); return;
        }
        if (restartKey) {
            if (!e.repeat && !helpOpen && !cheatsOpen && !paused && (begun || online)) submitAction({ type: "restart" });
            e.preventDefault(); return;
        }
        if (k === "Enter") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (!e.repeat && canAim()) fire();
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused || (!begun && !online)) return;
        if (KEYMAP[k]) {
            if (canAim()) { held[KEYMAP[k]] = true; if (KEYMAP[k] !== "fine") { ensureAim(); aim.visible = true; } }
            e.preventDefault();
            return;
        }
        if (k === " ") {
            if (!e.repeat && canAim()) fire();
            e.preventDefault();
        }
    }
    function onKeyUp(e) { if (KEYMAP[e.key]) held[KEYMAP[e.key]] = false; }
    function onBlur() { for (const k in held) held[k] = false; }

    /* ---------------- input: pad virtual (delegasi) ---------------- */
    function onPadDown(e) {
        const b = e.target.closest ? e.target.closest("[data-hold]") : null;
        if (!b) return;
        e.preventDefault();
        if (!canAim()) return;
        ensureAim();
        aim.visible = true;
        held[b.dataset.hold] = true;
        try { b.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onPadUp(e) {
        const b = e.target.closest ? e.target.closest("[data-hold]") : null;
        if (b) held[b.dataset.hold] = false;
    }

    /* ---------------- klik & change ---------------- */
    function onClick(e) {
        const btn = e.target.closest ? e.target.closest("[data-help],[data-help-close],[data-cheats],[data-close-cheats],[data-pause],[data-resume],[data-restart],[data-exit],[data-act],[data-cheat]") : null;
        if (!btn) return;
        if (btn.hasAttribute("data-exit")) { onExit(); return; }
        if (btn.hasAttribute("data-help")) { toggleHelp(); return; }
        if (btn.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (btn.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (btn.hasAttribute("data-close-cheats")) { toggleCheats(false); return; }
        if (btn.hasAttribute("data-pause")) { if (playable() || paused) setPaused(!paused); return; }
        if (btn.hasAttribute("data-resume")) { setPaused(false); return; }
        if (btn.hasAttribute("data-restart")) { if (state && (begun || online)) submitAction({ type: "restart" }); return; }
        if (btn.hasAttribute("data-cheat")) {
            const key = btn.dataset.cheat;
            if (key in cheats) {
                cheats[key] = !cheats[key];
                cheatsUsed = true;
                renderAll();
            }
            return;
        }
        const a = btn.dataset.act;
        if (a === "start-solo" || a === "start-bot") {
            const gmode = a === "start-solo" ? "solo" : "bot";
            clearBotTimer(); sim = null;
            aim.init = false; aim.visible = false;
            if (paused) { paused = false; autoResume = false; lastT = performance.now(); }
            state = newGame(gmode, 1);
            begun = true;
            publish();
            if (gmode === "bot" && state.turn === 1) scheduleBot();
        }
        else if (a === "help") toggleHelp();
        else if (a === "help-close") toggleHelp(false);
        else if (a === "cheat-open") toggleCheats();
        else if (a === "cheat-close") toggleCheats(false);
        else if (a === "restart") { if (state && (begun || online)) submitAction({ type: "restart" }); }
        else if (a === "next") submitAction({ type: "next" });
        else if (a === "shoot") fire();
        else if (a === "pad") { padForced = !padVisible(); renderAll(); }
        else if (a === "autoaim" || a === "cheatpot" || a === "cheatwin" || a === "resetfouls") handleCheat(a);
    }
    /* ---------------- loop utama ---------------- */
    function tick(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (paused || helpOpen || cheatsOpen) {
            // jeda: sim/bot/aim dibekukan, frame statis tetap digambar ulang
            if (dirty) { renderBalls(sim ? sim.balls : state ? state.balls : []); dirty = false; }
            return;
        }
        if (canAim()) {
            let rot = 0, pw = 0;
            if (held.rotL) rot -= 1;
            if (held.rotR) rot += 1;
            if (held.powU) pw += 1;
            if (held.powD) pw -= 1;
            if (rot || pw) {
                ensureAim();
                aim.angle += rot * (held.fine ? 0.4 : 1.7) * dt;
                aim.power = clamp(aim.power + pw * 0.85 * dt, 0.05, 1);
                aim.visible = true;
            }
        }
        if (sim && !sim.done) {
            const scale = !online && cheats.slow ? 0.35 : 1;
            sim.acc += dt * scale;
            while (sim.acc >= H_STEP && !sim.done) {
                sim.acc -= H_STEP;
                sim.steps++;
                sim.balls = physicsStep(sim.balls, H_STEP, sim.potted);
                const moving = sim.balls.some((b) => b.vx !== 0 || b.vy !== 0);
                if (!moving || sim.steps > 3600) sim.done = true;
            }
            dirty = true;
            if (sim.done && isAuthority) settle(); // guest menunggu state kanonik host
        }
        if (dirty) {
            renderBalls(sim ? sim.balls : state ? state.balls : []);
            dirty = false;
        }
        if (aim.visible) {
            if (canAim()) drawAim();
            else { aim.visible = false; drawAim(); }
        }
    }

    /* ---------------- init ---------------- */
    renderTable();
    root.addEventListener("click", onClick);
    root.addEventListener("pointerdown", onPadDown);
    root.addEventListener("pointerup", onPadUp);
    root.addEventListener("pointercancel", onPadUp);
    svgEl.addEventListener("pointerdown", onSvgDown);
    svgEl.addEventListener("pointermove", onSvgMove);
    svgEl.addEventListener("pointerup", onSvgUp);
    svgEl.addEventListener("pointercancel", onSvgCancel);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    if (online) {
        begun = true;
        const u1 = room.onRoom && room.onRoom((nextRoom) => { roomData = nextRoom; renderAll(); });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            state = newGame("online", 1); // host: undian posisi & giliran, lalu publish
            publish();
            const u2 = room.onAction((action) => applyAction(action, 1 - (state ? state.hostSeat : 0)));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState(onCanonical);
            if (typeof u3 === "function") unsubs.push(u3);
            renderAll();
        }
    } else {
        state = newGame("solo", 1); // preview meja di balik overlay start (fix layar kosong)
        begun = false;
        renderAll();
    }
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
            destroyed = true;
            cancelAnimationFrame(raf);
            clearBotTimer();
            root.removeEventListener("click", onClick);
            root.removeEventListener("pointerdown", onPadDown);
            root.removeEventListener("pointerup", onPadUp);
            root.removeEventListener("pointercancel", onPadUp);
            svgEl.removeEventListener("pointerdown", onSvgDown);
            svgEl.removeEventListener("pointermove", onSvgMove);
            svgEl.removeEventListener("pointerup", onSvgUp);
            svgEl.removeEventListener("pointercancel", onSvgCancel);
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            for (const u of unsubs) { try { if (typeof u === "function") u(); } catch (e) { } }
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}