/*
 * sling-puck.js — Sling Puck
 * Template: export META + mount(root, context).
 * 1. META.id harus sama dengan nama file tanpa .js  → "sling-puck"
 * 2. Setelah edit: node tools/build-games-manifest.mjs
 * Mode: "ai" (lokal vs bot) dan "room" (online, host-authoritative).
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* Sling Puck gameplay styles (recovered + UI-kit overlay fixes) */
.sp-game{--sp-ink:#0f172a;--sp-mut:#64748b;--sp-line:#e2e8f0;--sp-blue:#2563eb;--sp-red:#ef4444;--sp-ok:#10b981}
.sp-game [hidden]{display:none!important}

/* Board-top overlay: info + controls above board (z-3), modals above them (z-4) */
.sp-game .gui-board-top{z-index:3}
.sp-game .gui-ov{z-index:4}

/* Info chips in board-top overlay */
.sp-game .sp-chip{font-size:10px;color:var(--sp-mut);background:color-mix(in srgb,var(--gui-surface,#fff) 92%,transparent);border:1px solid var(--gui-border,#e2e8f0);border-radius:999px;padding:4px 8px;display:inline-flex;gap:5px;align-items:center;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.sp-game .sp-chip b{color:var(--sp-ink);font-weight:700;font-variant-numeric:tabular-nums}
.sp-game .sp-chip.sp-you b{color:var(--sp-blue)}
.sp-game .sp-chip.sp-foe b{color:var(--sp-red)}
.sp-game .sp-chip.sp-status{max-width:26ch;overflow:hidden;text-overflow:ellipsis}
.sp-game .sp-chip.sp-status span{overflow:hidden;text-overflow:ellipsis}

/* Board */
.sp-game .game-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-width:0;min-height:0;padding:6px;background:var(--gui-surface-2,#f8fafc);border:1px solid var(--gui-border,#e2e8f0);border-radius:12px;overflow:hidden}
.sp-game .sp-board{display:block;height:100%;max-height:100%;width:auto;max-width:100%;aspect-ratio:400/560;margin:0 auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}

/* Floating message: below board-top overlay, above board, below modals */
.sp-game .sp-msg{position:absolute;top:46px;left:50%;transform:translateX(-50%);z-index:2;max-width:min(90%,420px);background:rgba(15,23,42,.88);color:#fff;border-radius:999px;padding:6px 12px;font-size:11px;font-weight:600;line-height:1.3;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.sp-game .sp-msg:empty{display:none}

/* Virtual pad */
.sp-game .sp-pad{display:none;width:100%;max-width:520px;gap:10px;align-items:flex-end;justify-content:center;flex-wrap:wrap;margin:0 auto}
.sp-game .sp-pad.on{display:flex}
.sp-game .sp-pad-group{display:flex;flex-direction:column;gap:4px;align-items:center}
.sp-game .sp-pad-group>span{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--sp-mut)}
.sp-game .sp-pad-row{display:flex;gap:4px}
.sp-game .sp-pad button{min-width:44px;min-height:44px;border:1px solid var(--gui-border,#e2e8f0);background:var(--gui-surface,#fff);border-radius:10px;color:var(--sp-ink);font-size:17px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;touch-action:none;padding:0 10px}
.sp-game .sp-pad button:active{background:#eef2f7}
.sp-game .sp-pad .sp-fire{min-width:88px;background:var(--sp-blue);border-color:var(--sp-blue);color:#fff;letter-spacing:.08em;font-size:13px}
.sp-game .sp-pad .sp-fire:active{background:#1d4ed8}

/* Result colors */
.sp-game .sp-win{color:var(--sp-ok)}
.sp-game .sp-lose{color:var(--sp-red)}

@media (prefers-reduced-motion:reduce){.sp-game *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}

@media (max-width:640px){
  .sp-game .sp-chip{padding:3px 6px;font-size:9px}
  .sp-game .sp-chip.sp-status{max-width:18ch}
  .sp-game .sp-msg{top:42px;font-size:10px;padding:5px 10px;max-width:88%}
  .sp-game .sp-pad{gap:8px}
  .sp-game .sp-pad button{min-width:42px;min-height:42px}
  .sp-game .sp-pad .sp-fire{min-width:76px}
}
`;

export const META = {
    id: "sling-puck",
    name: "Sling Puck",
    category: "board",
    catLabel: "Board",
    desc: "Lontarkan semua puck di areamu melewati celah tengah sebelum lawan mengosongkan areanya.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="7"/><path d="M15 24h4"/><path d="M29 24h4"/><circle cx="13" cy="35" r="3.4" fill="currentColor" stroke="none"/><circle cx="22" cy="35" r="3.4" fill="currentColor" stroke="none"/><circle cx="35" cy="13" r="3.4"/><circle cx="26" cy="13" r="3.4"/><path d="M24 38v-6"/><path d="M21.5 33.5l2.5 4.5 2.5-4.5"/></svg>',
    bg: ["#dbeafe", "#bfdbfe"],
    bestKey: "slingPuckCampaign_v1",
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* ================= konstanta & helper ================= */
    const W = 400, H = 560;
    const RX1 = 14, RX2 = 386, RY1 = 14, RY2 = 546;
    const WALL_Y1 = 274, WALL_Y2 = 286, MID = 280;
    const R_PUCK = 12, FRICTION = 0.982, STOP_V = 7;
    const REST_WALL = 0.86, REST_HIT = 0.94, REST_BUMP = 0.88;
    const DT = 1 / 60, SPEED_CAP = 700, PULL_K = 3.4, N_SIDE = 5;
    const OPEN_LOCK = 1.5, PUB_MS = 80, GRAB_R = 34;

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const sideOf = (y) => (y > MID ? 0 : 1); // 0 = bawah, 1 = atas
    const fmt = (s) => { const t = Math.max(0, Math.floor(s)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
    const randSeed = () => (Math.random() * 0x7fffffff) | 0;

const LEVELS = [
  {
    id:1,
    name:"Opening",
    gap:{c:200,w:145},
    bumpers:[],
    pucks:[{x:92,y:378},{x:188,y:378},{x:284,y:378},{x:140,y:420},{x:236,y:420}],
    ai:{delayMin:1.8,delayMax:2.6,aimError:0.18,powerMin:400,powerMax:520},
    objective:{type:"clear",parTime:90,parShots:18}
  },
  {
    id:2,
    name:"Wide Lane",
    gap:{c:170,w:144},
    bumpers:[],
    pucks:[{x:88,y:403},{x:205,y:371},{x:322,y:400},{x:134,y:438},{x:261,y:447}],
    ai:{delayMin:1.79,delayMax:2.58,aimError:0.178,powerMin:401,powerMax:522},
    objective:{type:"clear",parTime:90,parShots:18}
  },
  {
    id:3,
    name:"Offset",
    gap:{c:230,w:144},
    bumpers:[],
    pucks:[{x:128,y:375},{x:277,y:372},{x:211,y:419},{x:110,y:466},{x:279,y:463}],
    ai:{delayMin:1.78,delayMax:2.57,aimError:0.177,powerMin:402,powerMax:524},
    objective:{type:"clear",parTime:89,parShots:18}
  },
  {
    id:4,
    name:"Soft Angle",
    gap:{c:185,w:143},
    bumpers:[],
    pucks:[{x:73,y:412},{x:149,y:388},{x:250,y:373},{x:326,y:409},{x:202,y:470}],
    ai:{delayMin:1.76,delayMax:2.56,aimError:0.175,powerMin:404,powerMax:525},
    objective:{type:"clear",parTime:89,parShots:18}
  },
  {
    id:5,
    name:"Twin Pins",
    gap:{c:215,w:143},
    bumpers:[],
    pucks:[{x:103,y:359},{x:206,y:353},{x:309,y:368},{x:162,y:442},{x:240,y:436}],
    ai:{delayMin:1.75,delayMax:2.54,aimError:0.174,powerMin:405,powerMax:527},
    objective:{type:"clear",parTime:88,parShots:18}
  },
  {
    id:6,
    name:"First Bumper",
    gap:{c:160,w:142},
    bumpers:[{x:201,y:426,r:13}],
    pucks:[{x:118,y:396},{x:268,y:399},{x:208,y:362},{x:83,y:475},{x:313,y:478}],
    ai:{delayMin:1.74,delayMax:2.52,aimError:0.172,powerMin:406,powerMax:529},
    objective:{type:"clear",parTime:88,parShots:18}
  },
  {
    id:7,
    name:"Side Drift",
    gap:{c:240,w:142},
    bumpers:[{x:190,y:430,r:11}],
    pucks:[{x:68,y:378},{x:190,y:397},{x:337,y:381},{x:129,y:473},{x:261,y:464}],
    ai:{delayMin:1.73,delayMax:2.51,aimError:0.17,powerMin:407,powerMax:531},
    objective:{type:"clear",parTime:87,parShots:18}
  },
  {
    id:8,
    name:"Center Gap",
    gap:{c:200,w:141},
    bumpers:[{x:216,y:434,r:12}],
    pucks:[{x:118,y:355},{x:182,y:438},{x:296,y:355},{x:155,y:490},{x:254,y:490}],
    ai:{delayMin:1.72,delayMax:2.5,aimError:0.169,powerMin:408,powerMax:533},
    objective:{type:"clear",parTime:87,parShots:18}
  },
  {
    id:9,
    name:"Narrowing",
    gap:{c:175,w:141},
    bumpers:[{x:205,y:409,r:13}],
    pucks:[{x:88,y:438},{x:164,y:371},{x:240,y:380},{x:316,y:423},{x:192,y:492}],
    ai:{delayMin:1.7,delayMax:2.48,aimError:0.167,powerMin:410,powerMax:534},
    objective:{type:"clear",parTime:86,parShots:18}
  },
  {
    id:10,
    name:"Steady Aim",
    gap:{c:225,w:140},
    bumpers:[{x:194,y:413,r:11}],
    pucks:[{x:203,y:360},{x:111,y:412},{x:284,y:409},{x:72,y:471},{x:325,y:468}],
    ai:{delayMin:1.69,delayMax:2.46,aimError:0.166,powerMin:411,powerMax:536},
    objective:{type:"clear",parTime:86,parShots:18}
  },
  {
    id:11,
    name:"Crosswind",
    gap:{c:185,w:140},
    bumpers:[{x:183,y:417,r:12}],
    pucks:[{x:92,y:390},{x:209,y:395},{x:299,y:381},{x:150,y:429},{x:241,y:435}],
    ai:{delayMin:1.68,delayMax:2.45,aimError:0.164,powerMin:412,powerMax:538},
    objective:{type:"clear",parTime:85,parShots:17}
  },
  {
    id:12,
    name:"Bumper Pair",
    gap:{c:185,w:139},
    bumpers:[{x:209,y:421,r:13}],
    pucks:[{x:88,y:394},{x:200,y:368},{x:312,y:403},{x:144,y:447},{x:266,y:441}],
    ai:{delayMin:1.67,delayMax:2.44,aimError:0.162,powerMin:413,powerMax:540},
    objective:{type:"clear",parTime:85,parShots:17}
  },
  {
    id:13,
    name:"High Post",
    gap:{c:215,w:138},
    bumpers:[{x:198,y:425,r:11}],
    pucks:[{x:128,y:366},{x:272,y:369},{x:221,y:402},{x:120,y:475},{x:284,y:478}],
    ai:{delayMin:1.66,delayMax:2.42,aimError:0.161,powerMin:414,powerMax:542},
    objective:{type:"clear",parTime:84,parShots:17}
  },
  {
    id:14,
    name:"Low Post",
    gap:{c:200,w:138},
    bumpers:[{x:187,y:429,r:12}],
    pucks:[{x:73,y:403},{x:169,y:385},{x:240,y:376},{x:311,y:418},{x:207,y:464}],
    ai:{delayMin:1.64,delayMax:2.41,aimError:0.159,powerMin:416,powerMax:543},
    objective:{type:"clear",parTime:84,parShots:17}
  },
  {
    id:15,
    name:"Split Lane",
    gap:{c:200,w:137},
    bumpers:[{x:213,y:433,r:13}],
    pucks:[{x:103,y:350},{x:201,y:350},{x:299,y:350},{x:147,y:430},{x:248,y:430}],
    ai:{delayMin:1.63,delayMax:2.39,aimError:0.158,powerMin:417,powerMax:545},
    objective:{type:"clear",parTime:83,parShots:17}
  },
  {
    id:16,
    name:"Corner Pocket",
    gap:{c:175,w:137},
    bumpers:[{x:152,y:388,r:11},{x:262,y:448,r:12}],
    pucks:[{x:118,y:408},{x:263,y:396},{x:198,y:365},{x:93,y:463},{x:318,y:472}],
    ai:{delayMin:1.62,delayMax:2.38,aimError:0.156,powerMin:418,powerMax:547},
    objective:{type:"clear",parTime:83,parShots:17}
  },
  {
    id:17,
    name:"Middle Pin",
    gap:{c:225,w:136},
    bumpers:[{x:141,y:392,r:12},{x:264,y:434,r:13}],
    pucks:[{x:68,y:390},{x:210,y:407},{x:327,y:384},{x:139,y:461},{x:267,y:469}],
    ai:{delayMin:1.61,delayMax:2.36,aimError:0.154,powerMin:419,powerMax:549},
    objective:{type:"clear",parTime:82,parShots:17}
  },
  {
    id:18,
    name:"Tilted Gap",
    gap:{c:215,w:136},
    bumpers:[{x:167,y:396,r:13},{x:266,y:449,r:11}],
    pucks:[{x:118,y:367},{x:202,y:453},{x:286,y:358},{x:140,y:499},{x:259,y:505}],
    ai:{delayMin:1.6,delayMax:2.35,aimError:0.153,powerMin:420,powerMax:551},
    objective:{type:"clear",parTime:82,parShots:17}
  },
  {
    id:19,
    name:"Double Block",
    gap:{c:160,w:135},
    bumpers:[{x:156,y:400,r:11},{x:268,y:435,r:12}],
    pucks:[{x:88,y:429},{x:159,y:367},{x:230,y:383},{x:302,y:432},{x:197,y:486}],
    ai:{delayMin:1.58,delayMax:2.33,aimError:0.151,powerMin:422,powerMax:552},
    objective:{type:"clear",parTime:81,parShots:17}
  },
  {
    id:20,
    name:"Warm Up End",
    gap:{c:240,w:135},
    bumpers:[{x:145,y:404,r:12},{x:233,y:450,r:13}],
    pucks:[{x:203,y:351},{x:113,y:415},{x:274,y:412},{x:82,y:480},{x:330,y:483}],
    ai:{delayMin:1.57,delayMax:2.31,aimError:0.15,powerMin:423,powerMax:554},
    objective:{type:"clear",parTime:81,parShots:17}
  },
  {
    id:21,
    name:"Pin Alley",
    gap:{c:175,w:134},
    bumpers:[{x:134,y:408,r:13},{x:235,y:436,r:11}],
    pucks:[{x:92,y:381},{x:203,y:393},{x:289,y:384},{x:160,y:438},{x:263,y:418}],
    ai:{delayMin:1.56,delayMax:2.3,aimError:0.148,powerMin:424,powerMax:556},
    objective:{type:"clear",parTime:80,parShots:16}
  },
  {
    id:22,
    name:"Offset Pair",
    gap:{c:145,w:133},
    bumpers:[{x:160,y:412,r:11},{x:237,y:451,r:12}],
    pucks:[{x:88,y:385},{x:195,y:365},{x:302,y:385},{x:129,y:435},{x:271,y:435}],
    ai:{delayMin:1.55,delayMax:2.29,aimError:0.146,powerMin:425,powerMax:558},
    objective:{type:"clear",parTime:80,parShots:16}
  },
  {
    id:23,
    name:"Gate Shift",
    gap:{c:255,w:133},
    bumpers:[{x:149,y:387,r:12},{x:239,y:437,r:13}],
    pucks:[{x:118,y:374},{x:292,y:366},{x:191,y:425},{x:105,y:463},{x:289,y:472}],
    ai:{delayMin:1.54,delayMax:2.27,aimError:0.145,powerMin:426,powerMax:560},
    objective:{type:"clear",parTime:79,parShots:16}
  },
  {
    id:24,
    name:"Bumper Trio",
    gap:{c:210,w:132},
    bumpers:[{x:138,y:391,r:13},{x:241,y:452,r:11}],
    pucks:[{x:73,y:415},{x:171,y:380},{x:230,y:379},{x:321,y:406},{x:209,y:459}],
    ai:{delayMin:1.52,delayMax:2.25,aimError:0.143,powerMin:428,powerMax:561},
    objective:{type:"clear",parTime:79,parShots:16}
  },
  {
    id:25,
    name:"Tight Lane",
    gap:{c:190,w:132},
    bumpers:[{x:164,y:395,r:11},{x:243,y:438,r:12}],
    pucks:[{x:103,y:362},{x:196,y:368},{x:289,y:353},{x:157,y:439},{x:267,y:462}],
    ai:{delayMin:1.51,delayMax:2.24,aimError:0.142,powerMin:429,powerMax:563},
    objective:{type:"clear",parTime:78,parShots:16}
  },
  {
    id:26,
    name:"High Bounce",
    gap:{c:136,w:131},
    bumpers:[{x:153,y:399,r:12},{x:245,y:453,r:13}],
    pucks:[{x:118,y:399},{x:258,y:393},{x:188,y:368},{x:78,y:472},{x:298,y:466}],
    ai:{delayMin:1.5,delayMax:2.23,aimError:0.14,powerMin:430,powerMax:565},
    objective:{type:"clear",parTime:78,parShots:16}
  },
  {
    id:27,
    name:"Low Bounce",
    gap:{c:265,w:131},
    bumpers:[{x:142,y:403,r:13},{x:247,y:439,r:11}],
    pucks:[{x:68,y:381},{x:205,y:404},{x:342,y:387},{x:124,y:470},{x:271,y:473}],
    ai:{delayMin:1.49,delayMax:2.21,aimError:0.138,powerMin:431,powerMax:567},
    objective:{type:"clear",parTime:77,parShots:16}
  },
  {
    id:28,
    name:"Side Squeeze",
    gap:{c:225,w:130},
    bumpers:[{x:168,y:407,r:11},{x:249,y:454,r:12}],
    pucks:[{x:118,y:358},{x:197,y:450},{x:301,y:361},{x:150,y:505},{x:239,y:499}],
    ai:{delayMin:1.48,delayMax:2.2,aimError:0.137,powerMin:432,powerMax:569},
    objective:{type:"clear",parTime:77,parShots:16}
  },
  {
    id:29,
    name:"Center Post",
    gap:{c:150,w:130},
    bumpers:[{x:157,y:411,r:12},{x:251,y:440,r:13}],
    pucks:[{x:88,y:420},{x:154,y:365},{x:245,y:365},{x:311,y:420},{x:202,y:480}],
    ai:{delayMin:1.46,delayMax:2.18,aimError:0.135,powerMin:434,powerMax:570},
    objective:{type:"clear",parTime:76,parShots:16}
  },
  {
    id:30,
    name:"Trick Shot",
    gap:{c:200,w:129},
    bumpers:[{x:146,y:386,r:13},{x:253,y:426,r:11}],
    pucks:[{x:203,y:363},{x:121,y:411},{x:289,y:415},{x:92,y:468},{x:310,y:477}],
    ai:{delayMin:1.45,delayMax:2.17,aimError:0.134,powerMin:435,powerMax:572},
    objective:{type:"clear",parTime:76,parShots:16}
  },
  {
    id:31,
    name:"Pin Garden",
    gap:{c:200,w:129},
    bumpers:[{x:185,y:370,r:12},{x:135,y:451,r:11},{x:258,y:462,r:12}],
    pucks:[{x:92,y:393},{x:204,y:399},{x:304,y:387},{x:147,y:420},{x:251,y:423}],
    ai:{delayMin:1.44,delayMax:2.15,aimError:0.132,powerMin:436,powerMax:574},
    objective:{type:"clear",parTime:75,parShots:15}
  },
  {
    id:32,
    name:"Narrow Gate",
    gap:{c:170,w:128},
    bumpers:[{x:211,y:374,r:13},{x:137,y:437,r:12},{x:273,y:459,r:10}],
    pucks:[{x:88,y:397},{x:179,y:388},{x:317,y:388},{x:146,y:470},{x:243,y:447}],
    ai:{delayMin:1.43,delayMax:2.14,aimError:0.13,powerMin:437,powerMax:576},
    objective:{type:"clear",parTime:75,parShots:15}
  },
  {
    id:33,
    name:"Zig Line",
    gap:{c:230,w:127},
    bumpers:[{x:200,y:378,r:14},{x:139,y:452,r:10},{x:288,y:456,r:11}],
    pucks:[{x:128,y:369},{x:287,y:363},{x:206,y:428},{x:114,y:472},{x:305,y:484}],
    ai:{delayMin:1.42,delayMax:2.12,aimError:0.129,powerMin:438,powerMax:578},
    objective:{type:"clear",parTime:74,parShots:15}
  },
  {
    id:34,
    name:"Triple Guard",
    gap:{c:185,w:127},
    bumpers:[{x:189,y:382,r:12},{x:141,y:438,r:11},{x:266,y:453,r:12}],
    pucks:[{x:73,y:406},{x:155,y:379},{x:245,y:382},{x:331,y:415},{x:192,y:473}],
    ai:{delayMin:1.4,delayMax:2.1,aimError:0.127,powerMin:440,powerMax:579},
    objective:{type:"clear",parTime:74,parShots:15}
  },
  {
    id:35,
    name:"Soft Wall",
    gap:{c:215,w:126},
    bumpers:[{x:215,y:386,r:13},{x:143,y:453,r:12},{x:281,y:450,r:10}],
    pucks:[{x:103,y:353},{x:189,y:363},{x:304,y:356},{x:136,y:420},{x:251,y:438}],
    ai:{delayMin:1.39,delayMax:2.09,aimError:0.126,powerMin:441,powerMax:581},
    objective:{type:"clear",parTime:73,parShots:15}
  },
  {
    id:36,
    name:"Hard Angle",
    gap:{c:160,w:126},
    bumpers:[{x:204,y:390,r:14},{x:145,y:439,r:10},{x:259,y:447,r:11}],
    pucks:[{x:118,y:390},{x:278,y:390},{x:203,y:350},{x:88,y:460},{x:303,y:460}],
    ai:{delayMin:1.38,delayMax:2.08,aimError:0.124,powerMin:442,powerMax:583},
    objective:{type:"clear",parTime:73,parShots:15}
  },
  {
    id:37,
    name:"Cross Gate",
    gap:{c:240,w:125},
    bumpers:[{x:193,y:394,r:12},{x:147,y:454,r:11},{x:274,y:444,r:12}],
    pucks:[{x:68,y:393},{x:217,y:418},{x:332,y:390},{x:115,y:464},{x:277,y:478}],
    ai:{delayMin:1.37,delayMax:2.06,aimError:0.122,powerMin:443,powerMax:585},
    objective:{type:"clear",parTime:72,parShots:15}
  },
  {
    id:38,
    name:"Pin Dodge",
    gap:{c:200,w:125},
    bumpers:[{x:182,y:369,r:13},{x:112,y:440,r:12},{x:252,y:441,r:10}],
    pucks:[{x:118,y:370},{x:192,y:447},{x:291,y:364},{x:160,y:496},{x:244,y:493}],
    ai:{delayMin:1.36,delayMax:2.04,aimError:0.121,powerMin:444,powerMax:587},
    objective:{type:"clear",parTime:72,parShots:15}
  },
  {
    id:39,
    name:"Bumper Field",
    gap:{c:175,w:124},
    bumpers:[{x:208,y:373,r:14},{x:114,y:455,r:10},{x:267,y:438,r:11}],
    pucks:[{x:88,y:432},{x:173,y:383},{x:243,y:366},{x:299,y:428},{x:207,y:495}],
    ai:{delayMin:1.34,delayMax:2.03,aimError:0.119,powerMin:446,powerMax:588},
    objective:{type:"clear",parTime:71,parShots:15}
  },
  {
    id:40,
    name:"Midway",
    gap:{c:225,w:124},
    bumpers:[{x:197,y:377,r:12},{x:116,y:441,r:11},{x:282,y:464,r:12}],
    pucks:[{x:208,y:350},{x:121,y:403},{x:279,y:418},{x:77,y:477},{x:315,y:471}],
    ai:{delayMin:1.33,delayMax:2.02,aimError:0.118,powerMin:447,powerMax:590},
    objective:{type:"clear",parTime:71,parShots:15}
  },
  {
    id:41,
    name:"Tight Pair",
    gap:{c:185,w:123},
    bumpers:[{x:186,y:381,r:13},{x:118,y:456,r:12},{x:260,y:461,r:10}],
    pucks:[{x:92,y:384},{x:213,y:404},{x:294,y:390},{x:155,y:435},{x:255,y:429}],
    ai:{delayMin:1.32,delayMax:2,aimError:0.116,powerMin:448,powerMax:592},
    objective:{type:"clear",parTime:70,parShots:14}
  },
  {
    id:42,
    name:"Off Center",
    gap:{c:185,w:122},
    bumpers:[{x:212,y:385,r:14},{x:120,y:442,r:10},{x:275,y:458,r:11}],
    pucks:[{x:88,y:388},{x:199,y:352},{x:307,y:391},{x:150,y:453},{x:248,y:438}],
    ai:{delayMin:1.31,delayMax:1.99,aimError:0.114,powerMin:449,powerMax:594},
    objective:{type:"clear",parTime:70,parShots:14}
  },
  {
    id:43,
    name:"High Pins",
    gap:{c:215,w:122},
    bumpers:[{x:201,y:389,r:12},{x:122,y:457,r:11},{x:253,y:455,r:12}],
    pucks:[{x:128,y:360},{x:282,y:360},{x:193,y:422},{x:89,y:461},{x:299,y:460}],
    ai:{delayMin:1.3,delayMax:1.97,aimError:0.113,powerMin:450,powerMax:596},
    objective:{type:"clear",parTime:69,parShots:14}
  },
  {
    id:44,
    name:"Low Pins",
    gap:{c:200,w:121},
    bumpers:[{x:190,y:393,r:13},{x:124,y:443,r:12},{x:268,y:452,r:10}],
    pucks:[{x:73,y:418},{x:154,y:376},{x:235,y:385},{x:316,y:403},{x:197,y:467}],
    ai:{delayMin:1.28,delayMax:1.96,aimError:0.111,powerMin:452,powerMax:597},
    objective:{type:"clear",parTime:69,parShots:14}
  },
  {
    id:45,
    name:"Split Posts",
    gap:{c:200,w:121},
    bumpers:[{x:216,y:368,r:14},{x:126,y:458,r:10},{x:283,y:449,r:11}],
    pucks:[{x:103,y:365},{x:188,y:350},{x:294,y:359},{x:152,y:436},{x:256,y:430}],
    ai:{delayMin:1.27,delayMax:1.94,aimError:0.11,powerMin:453,powerMax:599},
    objective:{type:"clear",parTime:68,parShots:14}
  },
  {
    id:46,
    name:"Needle Gap",
    gap:{c:175,w:120},
    bumpers:[{x:205,y:372,r:12},{x:128,y:444,r:11},{x:261,y:446,r:12}],
    pucks:[{x:118,y:402},{x:273,y:408},{x:183,y:350},{x:98,y:469},{x:308,y:475}],
    ai:{delayMin:1.26,delayMax:1.93,aimError:0.108,powerMin:454,powerMax:601},
    objective:{type:"clear",parTime:68,parShots:14}
  },
  {
    id:47,
    name:"Ricochet",
    gap:{c:225,w:120},
    bumpers:[{x:194,y:376,r:13},{x:130,y:459,r:12},{x:276,y:443,r:10}],
    pucks:[{x:68,y:384},{x:196,y:411},{x:322,y:393},{x:103,y:479},{x:285,y:474}],
    ai:{delayMin:1.25,delayMax:1.91,aimError:0.106,powerMin:455,powerMax:603},
    objective:{type:"clear",parTime:67,parShots:14}
  },
  {
    id:48,
    name:"Squeeze Play",
    gap:{c:215,w:119},
    bumpers:[{x:183,y:380,r:14},{x:132,y:445,r:10},{x:254,y:440,r:11}],
    pucks:[{x:118,y:361},{x:212,y:444},{x:281,y:367},{x:145,y:505},{x:249,y:505}],
    ai:{delayMin:1.24,delayMax:1.9,aimError:0.105,powerMin:456,powerMax:605},
    objective:{type:"clear",parTime:67,parShots:14}
  },
  {
    id:49,
    name:"Four Pins",
    gap:{c:160,w:119},
    bumpers:[{x:209,y:384,r:12},{x:134,y:460,r:11},{x:269,y:437,r:12}],
    pucks:[{x:88,y:423},{x:169,y:380},{x:235,y:363},{x:306,y:438},{x:212,y:489}],
    ai:{delayMin:1.22,delayMax:1.88,aimError:0.103,powerMin:458,powerMax:606},
    objective:{type:"clear",parTime:66,parShots:14}
  },
  {
    id:50,
    name:"Half Century",
    gap:{c:240,w:118},
    bumpers:[{x:198,y:388,r:13},{x:136,y:446,r:12},{x:284,y:463,r:10}],
    pucks:[{x:203,y:350},{x:116,y:400},{x:269,y:400},{x:87,y:465},{x:320,y:465}],
    ai:{delayMin:1.21,delayMax:1.87,aimError:0.102,powerMin:459,powerMax:608},
    objective:{type:"clear",parTime:66,parShots:14}
  },
  {
    id:51,
    name:"Pin Maze",
    gap:{c:225,w:118},
    bumpers:[{x:107,y:402,r:13},{x:288,y:401,r:11},{x:162,y:465,r:12},{x:243,y:464,r:13}],
    pucks:[{x:75,y:389},{x:188,y:384},{x:273,y:371},{x:140,y:423},{x:236,y:430}],
    ai:{delayMin:1.2,delayMax:1.85,aimError:0.1,powerMin:460,powerMax:610},
    objective:{type:"clear",parTime:65,parShots:13}
  },
  {
    id:52,
    name:"Narrow Drift",
    gap:{c:195,w:117},
    bumpers:[{x:133,y:377,r:11},{x:290,y:387,r:12},{x:177,y:462,r:13},{x:264,y:463,r:11}],
    pucks:[{x:88,y:400},{x:205,y:377},{x:323,y:394},{x:134,y:441},{x:260,y:430}],
    ai:{delayMin:1.19,delayMax:1.83,aimError:0.098,powerMin:461,powerMax:612},
    objective:{type:"clear",parTime:65,parShots:13}
  },
  {
    id:53,
    name:"Offset Maze",
    gap:{c:205,w:116},
    bumpers:[{x:122,y:381,r:12},{x:292,y:402,r:13},{x:155,y:459,r:11},{x:225,y:451,r:12}],
    pucks:[{x:141,y:353},{x:273,y:372},{x:211,y:413},{x:110,y:469},{x:279,y:475}],
    ai:{delayMin:1.18,delayMax:1.82,aimError:0.097,powerMin:462,powerMax:614},
    objective:{type:"clear",parTime:64,parShots:13}
  },
  {
    id:54,
    name:"Bumper Cross",
    gap:{c:160,w:116},
    bumpers:[{x:111,y:385,r:13},{x:294,y:388,r:11},{x:170,y:456,r:12},{x:246,y:479,r:13}],
    pucks:[{x:73,y:409},{x:149,y:373},{x:250,y:388},{x:326,y:412},{x:204,y:461}],
    ai:{delayMin:1.16,delayMax:1.81,aimError:0.095,powerMin:464,powerMax:615},
    objective:{type:"clear",parTime:64,parShots:13}
  },
  {
    id:55,
    name:"Hard Gate",
    gap:{c:240,w:115},
    bumpers:[{x:137,y:389,r:11},{x:296,y:403,r:12},{x:185,y:453,r:13},{x:274,y:487,r:11}],
    pucks:[{x:103,y:356},{x:206,y:359},{x:309,y:362},{x:152,y:442},{x:240,y:448}],
    ai:{delayMin:1.15,delayMax:1.79,aimError:0.094,powerMin:465,powerMax:617},
    objective:{type:"clear",parTime:63,parShots:13}
  },
  {
    id:56,
    name:"Side Trap",
    gap:{c:185,w:115},
    bumpers:[{x:126,y:393,r:12},{x:298,y:389,r:13},{x:163,y:450,r:11},{x:235,y:446,r:12}],
    pucks:[{x:92,y:393},{x:267,y:405},{x:208,y:356},{x:83,y:478},{x:313,y:469}],
    ai:{delayMin:1.14,delayMax:1.78,aimError:0.092,powerMin:466,powerMax:619},
    objective:{type:"clear",parTime:63,parShots:13}
  },
  {
    id:57,
    name:"Center Trap",
    gap:{c:215,w:114},
    bumpers:[{x:115,y:397,r:13},{x:263,y:404,r:11},{x:178,y:447,r:12},{x:256,y:474,r:13}],
    pucks:[{x:68,y:375},{x:190,y:395},{x:337,y:375},{x:129,y:455},{x:265,y:440}],
    ai:{delayMin:1.13,delayMax:1.76,aimError:0.09,powerMin:467,powerMax:621},
    objective:{type:"clear",parTime:62,parShots:13}
  },
  {
    id:58,
    name:"Double Squeeze",
    gap:{c:175,w:114},
    bumpers:[{x:104,y:401,r:11},{x:265,y:390,r:12},{x:156,y:444,r:13},{x:247,y:482,r:11}],
    pucks:[{x:119,y:371},{x:207,y:441},{x:296,y:370},{x:155,y:493},{x:261,y:505}],
    ai:{delayMin:1.12,delayMax:1.75,aimError:0.089,powerMin:468,powerMax:623},
    objective:{type:"clear",parTime:62,parShots:13}
  },
  {
    id:59,
    name:"Pin Press",
    gap:{c:200,w:113},
    bumpers:[{x:130,y:376,r:12},{x:267,y:376,r:13},{x:171,y:441,r:11},{x:245,y:441,r:12}],
    pucks:[{x:88,y:435},{x:164,y:377},{x:232,y:373},{x:316,y:426},{x:192,y:483}],
    ai:{delayMin:1.1,delayMax:1.73,aimError:0.087,powerMin:470,powerMax:624},
    objective:{type:"clear",parTime:61,parShots:13}
  },
  {
    id:60,
    name:"Veteran",
    gap:{c:250,w:113},
    bumpers:[{x:119,y:380,r:13},{x:269,y:391,r:11},{x:186,y:467,r:12},{x:266,y:469,r:13}],
    pucks:[{x:203,y:357},{x:111,y:418},{x:295,y:412},{x:72,y:474},{x:325,y:480}],
    ai:{delayMin:1.09,delayMax:1.72,aimError:0.086,powerMin:471,powerMax:626},
    objective:{type:"clear",parTime:61,parShots:13}
  },
  {
    id:61,
    name:"Tough Lane",
    gap:{c:200,w:112},
    bumpers:[{x:108,y:384,r:11},{x:271,y:377,r:12},{x:164,y:464,r:13},{x:257,y:477,r:11}],
    pucks:[{x:76,y:390},{x:208,y:381},{x:299,y:396},{x:150,y:432},{x:241,y:426}],
    ai:{delayMin:1.08,delayMax:1.7,aimError:0.084,powerMin:472,powerMax:628},
    objective:{type:"clear",parTime:60,parShots:12}
  },
  {
    id:62,
    name:"Bumper Quad",
    gap:{c:170,w:111},
    bumpers:[{x:134,y:388,r:12},{x:273,y:392,r:13},{x:179,y:461,r:11},{x:248,y:485,r:12}],
    pucks:[{x:88,y:391},{x:200,y:374},{x:312,y:397},{x:144,y:450},{x:266,y:453}],
    ai:{delayMin:1.07,delayMax:1.69,aimError:0.082,powerMin:473,powerMax:630},
    objective:{type:"clear",parTime:60,parShots:12}
  },
  {
    id:63,
    name:"High Barrier",
    gap:{c:230,w:111},
    bumpers:[{x:123,y:392,r:13},{x:275,y:378,r:11},{x:157,y:458,r:12},{x:246,y:444,r:13}],
    pucks:[{x:129,y:358},{x:252,y:355},{x:201,y:416},{x:120,y:478},{x:284,y:469}],
    ai:{delayMin:1.06,delayMax:1.67,aimError:0.081,powerMin:474,powerMax:632},
    objective:{type:"clear",parTime:59,parShots:12}
  },
  {
    id:64,
    name:"Low Barrier",
    gap:{c:185,w:110},
    bumpers:[{x:112,y:396,r:11},{x:277,y:393,r:12},{x:172,y:455,r:13},{x:237,y:452,r:11}],
    pucks:[{x:73,y:400},{x:169,y:370},{x:240,y:370},{x:311,y:400},{x:204,y:455}],
    ai:{delayMin:1.04,delayMax:1.66,aimError:0.079,powerMin:476,powerMax:633},
    objective:{type:"clear",parTime:59,parShots:12}
  },
  {
    id:65,
    name:"Shifted Gate",
    gap:{c:215,w:110},
    bumpers:[{x:138,y:400,r:12},{x:279,y:379,r:13},{x:187,y:452,r:11},{x:258,y:480,r:12}],
    pucks:[{x:103,y:368},{x:201,y:356},{x:308,y:359},{x:147,y:433},{x:245,y:442}],
    ai:{delayMin:1.03,delayMax:1.64,aimError:0.078,powerMin:477,powerMax:635},
    objective:{type:"clear",parTime:58,parShots:12}
  },
  {
    id:66,
    name:"Pin Cluster",
    gap:{c:160,w:109},
    bumpers:[{x:127,y:404,r:13},{x:281,y:394,r:11},{x:135,y:469,r:12},{x:219,y:468,r:13}],
    pucks:[{x:92,y:408},{x:251,y:407},{x:198,y:359},{x:93,y:466},{x:318,y:463}],
    ai:{delayMin:1.02,delayMax:1.63,aimError:0.076,powerMin:478,powerMax:637},
    objective:{type:"clear",parTime:58,parShots:12}
  },
  {
    id:67,
    name:"Tight Squeeze",
    gap:{c:240,w:109},
    bumpers:[{x:116,y:379,r:11},{x:283,y:380,r:12},{x:180,y:446,r:13},{x:247,y:447,r:11}],
    pucks:[{x:68,y:387},{x:210,y:413},{x:327,y:378},{x:139,y:464},{x:268,y:472}],
    ai:{delayMin:1.01,delayMax:1.61,aimError:0.074,powerMin:479,powerMax:639},
    objective:{type:"clear",parTime:57,parShots:12}
  },
  {
    id:68,
    name:"Angle Test",
    gap:{c:200,w:108},
    bumpers:[{x:105,y:383,r:12},{x:285,y:395,r:13},{x:158,y:443,r:11},{x:238,y:455,r:12}],
    pucks:[{x:124,y:355},{x:202,y:438},{x:287,y:360},{x:140,y:502},{x:259,y:496}],
    ai:{delayMin:1,delayMax:1.6,aimError:0.073,powerMin:480,powerMax:641},
    objective:{type:"clear",parTime:57,parShots:12}
  },
  {
    id:69,
    name:"Cross Pins",
    gap:{c:175,w:108},
    bumpers:[{x:131,y:387,r:13},{x:287,y:381,r:11},{x:173,y:469,r:12},{x:259,y:483,r:13}],
    pucks:[{x:88,y:426},{x:163,y:372},{x:230,y:377},{x:301,y:435},{x:197,y:498}],
    ai:{delayMin:0.98,delayMax:1.58,aimError:0.071,powerMin:482,powerMax:642},
    objective:{type:"clear",parTime:56,parShots:12}
  },
  {
    id:70,
    name:"Pressure",
    gap:{c:225,w:107},
    bumpers:[{x:120,y:391,r:11},{x:289,y:396,r:12},{x:188,y:466,r:13},{x:250,y:462,r:11}],
    pucks:[{x:203,y:350},{x:134,y:421},{x:261,y:415},{x:82,y:483},{x:330,y:474}],
    ai:{delayMin:0.97,delayMax:1.57,aimError:0.07,powerMin:483,powerMax:644},
    objective:{type:"clear",parTime:56,parShots:12}
  },
  {
    id:71,
    name:"Sharp Aim",
    gap:{c:185,w:107},
    bumpers:[{x:109,y:395,r:12},{x:291,y:382,r:13},{x:166,y:463,r:11},{x:248,y:450,r:12}],
    pucks:[{x:85,y:371},{x:203,y:378},{x:275,y:351},{x:160,y:420},{x:246,y:416}],
    ai:{delayMin:0.96,delayMax:1.55,aimError:0.068,powerMin:484,powerMax:646},
    objective:{type:"clear",parTime:55,parShots:11}
  },
  {
    id:72,
    name:"Narrow Port",
    gap:{c:185,w:106},
    bumpers:[{x:135,y:399,r:13},{x:293,y:397,r:11},{x:181,y:460,r:12},{x:269,y:478,r:13}],
    pucks:[{x:88,y:403},{x:195,y:371},{x:324,y:407},{x:129,y:438},{x:271,y:443}],
    ai:{delayMin:0.95,delayMax:1.54,aimError:0.066,powerMin:485,powerMax:648},
    objective:{type:"clear",parTime:55,parShots:11}
  },
  {
    id:73,
    name:"Four Guards",
    gap:{c:215,w:105},
    bumpers:[{x:124,y:403,r:11},{x:295,y:383,r:12},{x:159,y:457,r:13},{x:230,y:466,r:11}],
    pucks:[{x:129,y:370},{x:286,y:350},{x:191,y:419},{x:105,y:466},{x:289,y:463}],
    ai:{delayMin:0.94,delayMax:1.52,aimError:0.065,powerMin:486,powerMax:650},
    objective:{type:"clear",parTime:54,parShots:11}
  },
  {
    id:74,
    name:"Pin Net",
    gap:{c:200,w:105},
    bumpers:[{x:113,y:378,r:12},{x:297,y:398,r:13},{x:174,y:454,r:11},{x:251,y:465,r:12}],
    pucks:[{x:73,y:412},{x:164,y:388},{x:230,y:373},{x:329,y:413},{x:212,y:470}],
    ai:{delayMin:0.92,delayMax:1.51,aimError:0.063,powerMin:488,powerMax:651},
    objective:{type:"clear",parTime:54,parShots:11}
  },
  {
    id:75,
    name:"Offset Net",
    gap:{c:200,w:104},
    bumpers:[{x:102,y:382,r:13},{x:262,y:384,r:11},{x:152,y:451,r:12},{x:242,y:473,r:13}],
    pucks:[{x:104,y:350},{x:196,y:353},{x:290,y:367},{x:169,y:421},{x:250,y:436}],
    ai:{delayMin:0.91,delayMax:1.49,aimError:0.062,powerMin:489,powerMax:653},
    objective:{type:"clear",parTime:53,parShots:11}
  },
  {
    id:76,
    name:"Five Pins",
    gap:{c:175,w:104},
    bumpers:[{x:208,y:366,r:12},{x:104,y:429,r:11},{x:277,y:413,r:12},{x:170,y:486,r:10},{x:256,y:490,r:11}],
    pucks:[{x:118,y:396},{x:250,y:393},{x:175,y:359},{x:78,y:475},{x:298,y:478}],
    ai:{delayMin:0.9,delayMax:1.48,aimError:0.06,powerMin:490,powerMax:655},
    objective:{type:"clear",parTime:53,parShots:11}
  },
  {
    id:77,
    name:"Hard Squeeze",
    gap:{c:225,w:103},
    bumpers:[{x:197,y:370,r:13},{x:106,y:415,r:12},{x:292,y:410,r:10},{x:161,y:494,r:11},{x:230,y:489,r:12}],
    pucks:[{x:68,y:378},{x:205,y:410},{x:342,y:381},{x:124,y:473},{x:271,y:464}],
    ai:{delayMin:0.89,delayMax:1.46,aimError:0.058,powerMin:491,powerMax:657},
    objective:{type:"clear",parTime:52,parShots:11}
  },
  {
    id:78,
    name:"Center Siege",
    gap:{c:215,w:103},
    bumpers:[{x:186,y:374,r:14},{x:108,y:430,r:10},{x:270,y:407,r:11},{x:122,y:493,r:12},{x:234,y:479,r:10}],
    pucks:[{x:118,y:355},{x:197,y:435},{x:301,y:355},{x:156,y:489},{x:248,y:505}],
    ai:{delayMin:0.88,delayMax:1.45,aimError:0.057,powerMin:492,powerMax:659},
    objective:{type:"clear",parTime:52,parShots:11}
  },
  {
    id:79,
    name:"Side Siege",
    gap:{c:160,w:102},
    bumpers:[{x:212,y:378,r:12},{x:110,y:416,r:11},{x:285,y:433,r:12},{x:143,y:481,r:10},{x:268,y:489,r:11}],
    pucks:[{x:87,y:439},{x:154,y:371},{x:246,y:380},{x:317,y:421},{x:202,y:492}],
    ai:{delayMin:0.86,delayMax:1.43,aimError:0.055,powerMin:494,powerMax:660},
    objective:{type:"clear",parTime:51,parShots:11}
  },
  {
    id:80,
    name:"Final Prep",
    gap:{c:240,w:102},
    bumpers:[{x:201,y:382,r:13},{x:112,y:431,r:12},{x:263,y:430,r:10},{x:171,y:489,r:11},{x:272,y:500,r:12}],
    pucks:[{x:204,y:350},{x:132,y:404},{x:289,y:409},{x:92,y:471},{x:310,y:468}],
    ai:{delayMin:0.85,delayMax:1.42,aimError:0.054,powerMin:495,powerMax:662},
    objective:{type:"clear",parTime:51,parShots:11}
  },
  {
    id:81,
    name:"Elite Gate",
    gap:{c:175,w:101},
    bumpers:[{x:190,y:357,r:14},{x:114,y:417,r:10},{x:278,y:427,r:11},{x:162,y:468,r:12},{x:276,y:498,r:10}],
    pucks:[{x:92,y:390},{x:198,y:396},{x:304,y:381},{x:145,y:429},{x:246,y:436}],
    ai:{delayMin:0.84,delayMax:1.4,aimError:0.052,powerMin:496,powerMax:664},
    objective:{type:"clear",parTime:50,parShots:10}
  },
  {
    id:82,
    name:"Pin Storm",
    gap:{c:145,w:100},
    bumpers:[{x:216,y:361,r:12},{x:116,y:432,r:11},{x:293,y:424,r:12},{x:123,y:496,r:10},{x:280,y:488,r:11}],
    pucks:[{x:88,y:394},{x:183,y:370},{x:319,y:402},{x:144,y:450},{x:251,y:441}],
    ai:{delayMin:0.83,delayMax:1.39,aimError:0.05,powerMin:497,powerMax:666},
    objective:{type:"clear",parTime:50,parShots:10}
  },
  {
    id:83,
    name:"Narrow Storm",
    gap:{c:255,w:100},
    bumpers:[{x:205,y:365,r:13},{x:118,y:418,r:12},{x:271,y:421,r:10},{x:144,y:484,r:11},{x:254,y:487,r:12}],
    pucks:[{x:128,y:366},{x:287,y:369},{x:206,y:422},{x:112,y:474},{x:294,y:478}],
    ai:{delayMin:0.82,delayMax:1.37,aimError:0.049,powerMin:498,powerMax:668},
    objective:{type:"clear",parTime:49,parShots:10}
  },
  {
    id:84,
    name:"Bumper Storm",
    gap:{c:210,w:99},
    bumpers:[{x:194,y:369,r:14},{x:120,y:433,r:10},{x:286,y:418,r:11},{x:172,y:492,r:12},{x:258,y:477,r:10}],
    pucks:[{x:73,y:403},{x:159,y:385},{x:245,y:376},{x:331,y:418},{x:192,y:464}],
    ai:{delayMin:0.8,delayMax:1.36,aimError:0.047,powerMin:500,powerMax:669},
    objective:{type:"clear",parTime:49,parShots:10}
  },
  {
    id:85,
    name:"Cross Storm",
    gap:{c:190,w:99},
    bumpers:[{x:183,y:373,r:12},{x:122,y:419,r:11},{x:264,y:415,r:12},{x:163,y:471,r:10},{x:225,y:467,r:11}],
    pucks:[{x:103,y:350},{x:198,y:350},{x:304,y:350},{x:151,y:435},{x:248,y:444}],
    ai:{delayMin:0.79,delayMax:1.34,aimError:0.046,powerMin:501,powerMax:671},
    objective:{type:"clear",parTime:48,parShots:10}
  },
  {
    id:86,
    name:"Offset Storm",
    gap:{c:135,w:98},
    bumpers:[{x:209,y:377,r:13},{x:124,y:434,r:12},{x:279,y:412,r:10},{x:124,y:499,r:11},{x:229,y:486,r:12}],
    pucks:[{x:116,y:401},{x:277,y:380},{x:191,y:350},{x:88,y:463},{x:303,y:472}],
    ai:{delayMin:0.78,delayMax:1.33,aimError:0.044,powerMin:502,powerMax:673},
    objective:{type:"clear",parTime:48,parShots:10}
  },
  {
    id:87,
    name:"Precision",
    gap:{c:265,w:98},
    bumpers:[{x:198,y:381,r:14},{x:126,y:420,r:10},{x:294,y:409,r:11},{x:145,y:487,r:12},{x:233,y:476,r:10}],
    pucks:[{x:68,y:390},{x:201,y:417},{x:332,y:384},{x:132,y:456},{x:276,y:458}],
    ai:{delayMin:0.77,delayMax:1.31,aimError:0.042,powerMin:503,powerMax:675},
    objective:{type:"clear",parTime:47,parShots:10}
  },
  {
    id:88,
    name:"Master Aim",
    gap:{c:225,w:97},
    bumpers:[{x:187,y:356,r:12},{x:128,y:406,r:11},{x:272,y:406,r:12},{x:173,y:466,r:10},{x:237,y:466,r:11}],
    pucks:[{x:118,y:367},{x:199,y:448},{x:291,y:358},{x:160,y:499},{x:244,y:505}],
    ai:{delayMin:0.76,delayMax:1.3,aimError:0.041,powerMin:504,powerMax:677},
    objective:{type:"clear",parTime:47,parShots:10}
  },
  {
    id:89,
    name:"Iron Gate",
    gap:{c:150,w:97},
    bumpers:[{x:213,y:360,r:13},{x:130,y:421,r:12},{x:287,y:432,r:10},{x:134,y:494,r:11},{x:241,y:485,r:12}],
    pucks:[{x:88,y:429},{x:174,y:368},{x:237,y:385},{x:319,y:432},{x:207,y:486}],
    ai:{delayMin:0.74,delayMax:1.28,aimError:0.039,powerMin:506,powerMax:678},
    objective:{type:"clear",parTime:46,parShots:10}
  },
  {
    id:90,
    name:"Gauntlet",
    gap:{c:200,w:96},
    bumpers:[{x:202,y:364,r:14},{x:132,y:407,r:10},{x:265,y:429,r:11},{x:155,y:482,r:12},{x:275,y:495,r:10}],
    pucks:[{x:210,y:350},{x:101,y:413},{x:286,y:404},{x:77,y:480},{x:315,y:483}],
    ai:{delayMin:0.73,delayMax:1.27,aimError:0.038,powerMin:507,powerMax:680},
    objective:{type:"clear",parTime:46,parShots:10}
  },
  {
    id:91,
    name:"Grand Pin",
    gap:{c:200,w:96},
    bumpers:[{x:191,y:368,r:12},{x:134,y:422,r:11},{x:280,y:426,r:12},{x:146,y:490,r:10},{x:249,y:494,r:11}],
    pucks:[{x:92,y:381},{x:194,y:402},{x:294,y:384},{x:160,y:442},{x:246,y:430}],
    ai:{delayMin:0.72,delayMax:1.25,aimError:0.036,powerMin:508,powerMax:682},
    objective:{type:"clear",parTime:45,parShots:9}
  },
  {
    id:92,
    name:"Twin Siege",
    gap:{c:170,w:95},
    bumpers:[{x:217,y:372,r:13},{x:136,y:408,r:12},{x:295,y:423,r:10},{x:174,y:469,r:11},{x:253,y:484,r:12}],
    pucks:[{x:88,y:385},{x:191,y:350},{x:307,y:385},{x:151,y:439},{x:256,y:435}],
    ai:{delayMin:0.71,delayMax:1.24,aimError:0.034,powerMin:509,powerMax:684},
    objective:{type:"clear",parTime:45,parShots:9}
  },
  {
    id:93,
    name:"Tight Core",
    gap:{c:230,w:94},
    bumpers:[{x:206,y:376,r:14},{x:138,y:423,r:10},{x:273,y:420,r:11},{x:135,y:497,r:12},{x:287,y:494,r:10}],
    pucks:[{x:128,y:378},{x:282,y:366},{x:196,y:425},{x:100,y:463},{x:302,y:466}],
    ai:{delayMin:0.7,delayMax:1.22,aimError:0.033,powerMin:510,powerMax:686},
    objective:{type:"clear",parTime:44,parShots:9}
  },
  {
    id:94,
    name:"Bumper Web",
    gap:{c:185,w:94},
    bumpers:[{x:195,y:380,r:12},{x:103,y:409,r:11},{x:288,y:417,r:12},{x:156,y:485,r:10},{x:224,y:493,r:11}],
    pucks:[{x:71,y:415},{x:154,y:382},{x:235,y:379},{x:320,y:405},{x:197,y:458}],
    ai:{delayMin:0.68,delayMax:1.21,aimError:0.031,powerMin:512,powerMax:687},
    objective:{type:"clear",parTime:44,parShots:9}
  },
  {
    id:95,
    name:"Last Drift",
    gap:{c:215,w:93},
    bumpers:[{x:184,y:384,r:13},{x:105,y:424,r:12},{x:266,y:414,r:10},{x:147,y:493,r:11},{x:228,y:483,r:12}],
    pucks:[{x:103,y:362},{x:214,y:366},{x:294,y:353},{x:152,y:439},{x:260,y:445}],
    ai:{delayMin:0.67,delayMax:1.19,aimError:0.03,powerMin:513,powerMax:689},
    objective:{type:"clear",parTime:43,parShots:9}
  },
  {
    id:96,
    name:"Final Gate",
    gap:{c:160,w:93},
    bumpers:[{x:210,y:359,r:14},{x:107,y:410,r:10},{x:281,y:411,r:11},{x:175,y:472,r:12},{x:262,y:493,r:10}],
    pucks:[{x:130,y:387},{x:268,y:381},{x:178,y:376},{x:98,y:472},{x:308,y:466}],
    ai:{delayMin:0.66,delayMax:1.18,aimError:0.028,powerMin:514,powerMax:691},
    objective:{type:"clear",parTime:43,parShots:9}
  },
  {
    id:97,
    name:"Needle Port",
    gap:{c:240,w:92},
    bumpers:[{x:199,y:363,r:12},{x:109,y:425,r:11},{x:296,y:408,r:12},{x:166,y:480,r:10},{x:236,y:492,r:11}],
    pucks:[{x:68,y:381},{x:195,y:404},{x:322,y:387},{x:119,y:470},{x:281,y:473}],
    ai:{delayMin:0.65,delayMax:1.16,aimError:0.026,powerMin:515,powerMax:693},
    objective:{type:"clear",parTime:42,parShots:9}
  },
  {
    id:98,
    name:"Grand Squeeze",
    gap:{c:200,w:92},
    bumpers:[{x:188,y:367,r:13},{x:111,y:411,r:12},{x:274,y:434,r:10},{x:157,y:488,r:11},{x:270,y:500,r:12}],
    pucks:[{x:118,y:358},{x:212,y:450},{x:281,y:361},{x:132,y:505},{x:236,y:498}],
    ai:{delayMin:0.64,delayMax:1.15,aimError:0.025,powerMin:516,powerMax:695},
    objective:{type:"clear",parTime:42,parShots:9}
  },
  {
    id:99,
    name:"Puck Master",
    gap:{c:175,w:91},
    bumpers:[{x:214,y:371,r:14},{x:113,y:426,r:10},{x:289,y:431,r:11},{x:118,y:487,r:12},{x:274,y:492,r:10}],
    pucks:[{x:82,y:419},{x:169,y:365},{x:246,y:354},{x:317,y:413},{x:212,y:480}],
    ai:{delayMin:0.62,delayMax:1.13,aimError:0.023,powerMin:518,powerMax:696},
    objective:{type:"clear",parTime:41,parShots:9}
  },
  {
    id:100,
    name:"Champion",
    gap:{c:225,w:91},
    bumpers:[{x:203,y:375,r:12},{x:115,y:412,r:11},{x:267,y:428,r:12},{x:176,y:475,r:10},{x:248,y:491,r:11}],
    pucks:[{x:203,y:350},{x:120,y:379},{x:272,y:394},{x:87,y:468},{x:320,y:477}],
    ai:{delayMin:0.61,delayMax:1.12,aimError:0.022,powerMin:519,powerMax:698},
    objective:{type:"clear",parTime:41,parShots:9}
  }
];


    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "slingPuckCampaign_v1";

    function loadProgress() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (!raw) return { schemaVersion: 1, unlocked: 1, bestTime: null };
            const p = JSON.parse(raw);
            if (!p || p.schemaVersion !== 1) return { schemaVersion: 1, unlocked: 1, bestTime: null };
            return {
                schemaVersion: 1,
                unlocked: clamp((p.unlocked | 0) || 1, 1, 9999),
                bestTime: (typeof p.bestTime === "number" && isFinite(p.bestTime) && p.bestTime > 0) ? p.bestTime : null,
            };
        } catch {
            return { schemaVersion: 1, unlocked: 1, bestTime: null };
        }
    }
    function saveProgress(p) {
        try {
            localStorage.setItem(PROGRESS_KEY, JSON.stringify({
                schemaVersion: 1,
                unlocked: clamp((p.unlocked | 0) || 1, 1, 9999),
                bestTime: (typeof p.bestTime === "number" && isFinite(p.bestTime) && p.bestTime > 0) ? p.bestTime : null,
            }));
        } catch { /* ignore */ }
    }
    function getLevelDef(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= CAMPAIGN_LEVELS) {
            const def = LEVELS[n - 1];
            return { ...def, levelNum: n, endless: false, seed: n * 10007 };
        }
        return generateEndlessLevel(n);
    }
    function buildRoundFromDef(def) {
        const gap = [def.gap.c - def.gap.w / 2, def.gap.c + def.gap.w / 2];
        const bumpers = [];
        for (const b of (def.bumpers || [])) {
            bumpers.push({ x: b.x, y: b.y, r: b.r });
            bumpers.push({ x: W - b.x, y: H - b.y, r: b.r });
        }
        const pucks = [];
        for (const p of (def.pucks || [])) {
            pucks.push(mkPuck(p.x, p.y, 0));
            pucks.push(mkPuck(W - p.x, H - p.y, 1));
        }
        return { gap, bumpers, pucks };
    }
    /* Endless 101+: deterministic seeded generator (fair/solvable layout attempt) */
    function generateEndlessLevel(levelNum) {
        const n = Math.max(101, levelNum | 0);
        const seed = ((n * 1103515245 + 12345) >>> 0);
        const rnd = mulberry32(seed);
        const gapW = clamp(96 - Math.min(18, (n - 101) * 0.25), 78, 96) + rnd() * 6;
        const cMin = RX1 + 46 + gapW / 2, cMax = RX2 - 46 - gapW / 2;
        const gc = cMin + rnd() * (cMax - cMin);
        const gapC = Math.round(gc);
        const bumpers = [];
        const bcount = Math.min(5, 3 + Math.floor((n - 101) / 25));
        for (let i = 0; i < bcount; i++) {
            let placed = false;
            for (let t = 0; t < 60 && !placed; t++) {
                const r = 10 + rnd() * 5;
                const x = RX1 + 34 + rnd() * (RX2 - RX1 - 68);
                const y = WALL_Y2 + 56 + rnd() * (RY2 - 40 - (WALL_Y2 + 56));
                if (x < RX1 + r + 26 || x > RX2 - r - 26) continue;
                if (y > RY2 - r - 30) continue;
                if (bumpers.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 48)) continue;
                bumpers.push({ x: Math.round(x), y: Math.round(y), r: Math.round(r) });
                placed = true;
            }
        }
        const pts = [];
        const ts = [
            { x: gapC - gapW / 2 + 18, y: MID },
            { x: gapC, y: MID },
            { x: gapC + gapW / 2 - 18, y: MID },
        ];
        const testBumpers = [];
        for (const b of bumpers) { testBumpers.push({x:b.x,y:b.y,r:b.r}); testBumpers.push({x:W-b.x,y:H-b.y,r:b.r}); }
        let fails = 0;
        while (pts.length < N_SIDE && fails < 500) {
            fails++;
            const x = RX1 + 30 + rnd() * (RX2 - RX1 - 60);
            const y = WALL_Y2 + 70 + rnd() * (RY2 - 46 - (WALL_Y2 + 70));
            if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < R_PUCK * 2.8)) continue;
            if (testBumpers.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + R_PUCK + 10)) continue;
            if (!ts.some((t) => lineClear(x, y, t.x, t.y, testBumpers, R_PUCK + 2))) continue;
            pts.push({ x: Math.round(x), y: Math.round(y) });
        }
        const safe = [{x:104,y:388},{x:200,y:388},{x:296,y:388},{x:152,y:430},{x:248,y:430}];
        const pucks = (pts.length === N_SIDE ? pts : safe).map(p => ({x:p.x,y:p.y}));
        const ai = {
            delayMin: +Math.max(0.45, 0.75 - (n - 101) * 0.003).toFixed(2),
            delayMax: +Math.max(0.8, 1.2 - (n - 101) * 0.004).toFixed(2),
            aimError: +Math.max(0.012, 0.03 - (n - 101) * 0.0002).toFixed(3),
            powerMin: 500,
            powerMax: 700,
        };
        return {
            id: n,
            name: "Endless " + (n - 100),
            gap: { c: gapC, w: Math.round(gapW) },
            bumpers,
            pucks,
            ai,
            objective: { type: "clear", parTime: 20, parShots: 6 },
            levelNum: n,
            endless: true,
            seed,
        };
    }

    function mulberry32(a) {
        return function () {
            a |= 0; a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function segDist(x1, y1, x2, y2, cx, cy) {
        const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
        const t = l2 ? clamp(((cx - x1) * dx + (cy - y1) * dy) / l2, 0, 1) : 0;
        return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy));
    }
    function lineClear(x1, y1, x2, y2, bumpers, cr) {
        for (const b of bumpers) if (segDist(x1, y1, x2, y2, b.x, b.y) <= b.r + cr) return false;
        return true;
    }
    const losTargets = (gap) => [
        { x: gap[0] + 18, y: MID },
        { x: (gap[0] + gap[1]) / 2, y: MID },
        { x: gap[1] - 18, y: MID },
    ];
    const mkPuck = (x, y, o) => ({ x, y, vx: 0, vy: 0, r: R_PUCK, o });

    let progress = loadProgress();
    let best = progress.bestTime;

    let seenHelp = true;
    try { seenHelp = localStorage.getItem("slingPuckHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    const firstHelp = !seenHelp;
    if (firstHelp) { try { localStorage.setItem("slingPuckHelpSeen", "1"); } catch (_) { /* storage blocked */ } }

    /* Pause: geser anchor waktu saat resume agar tidak ada lompatan timer/bot. */
    let clockShift = 0, perfShift = 0;
    let pauseWallAt = 0, pausePerfAt = 0;
    const clockNow = () => Date.now() - clockShift;
    const perfNow = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) - perfShift;

    /* ================= level builder =================
    function levelDefFor(levelNum){ return getLevelDef(levelNum); }

    /* ================= fisika (dari kode lama + bumper & celah dinamis) ================= */
    function launch(dx, dy) {
        let vx = -dx * PULL_K, vy = -dy * PULL_K;
        const s = Math.hypot(vx, vy);
        if (s > SPEED_CAP) { vx = (vx / s) * SPEED_CAP; vy = (vy / s) * SPEED_CAP; }
        return { vx, vy };
    }
    function stepWorld(pucks, gap, bumpers) {
        for (let sub = 0; sub < 2; sub++) {
            for (const b of pucks) if (b.vx || b.vy) { b.x += (b.vx * DT) / 2; b.y += (b.vy * DT) / 2; }
            for (const b of pucks) {
                const lo = RX1 + b.r, hx = RX2 - b.r, ty = RY1 + b.r, hy = RY2 - b.r;
                if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * REST_WALL; }
                else if (b.x > hx) { b.x = hx; b.vx = -Math.abs(b.vx) * REST_WALL; }
                if (b.y < ty) { b.y = ty; b.vy = Math.abs(b.vy) * REST_WALL; }
                else if (b.y > hy) { b.y = hy; b.vy = -Math.abs(b.vy) * REST_WALL; }
                if (!(b.y + b.r <= WALL_Y1 || b.y - b.r >= WALL_Y2)) {
                    const seg = b.x < gap[0] ? [RX1, gap[0]] : b.x > gap[1] ? [gap[1], RX2] : null;
                    if (seg) {
                        const cx = clamp(b.x, seg[0], seg[1]), cy = clamp(b.y, WALL_Y1, WALL_Y2);
                        const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
                        let nx = null, ny = 0;
                        if (d === 0) { nx = 0; ny = b.y < MID ? -1 : 1; b.y = ny < 0 ? WALL_Y1 - b.r - 0.1 : WALL_Y2 + b.r + 0.1; }
                        else if (d < b.r) { nx = dx / d; ny = dy / d; b.x = cx + nx * (b.r + 0.1); b.y = cy + ny * (b.r + 0.1); }
                        if (nx !== null) {
                            const vn = b.vx * nx + b.vy * ny;
                            if (vn < 0) { b.vx -= (1 + REST_WALL) * vn * nx; b.vy -= (1 + REST_WALL) * vn * ny; }
                        }
                    }
                }
                for (const o of bumpers) {
                    const dx = b.x - o.x, dy = b.y - o.y, rr = b.r + o.r, d2 = dx * dx + dy * dy;
                    if (d2 >= rr * rr || d2 === 0) continue;
                    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
                    b.x = o.x + nx * (rr + 0.1); b.y = o.y + ny * (rr + 0.1);
                    const vn = b.vx * nx + b.vy * ny;
                    if (vn < 0) { b.vx -= (1 + REST_BUMP) * vn * nx; b.vy -= (1 + REST_BUMP) * vn * ny; }
                }
            }
            for (let i = 0; i < pucks.length; i++) {
                const a = pucks[i];
                for (let j = i + 1; j < pucks.length; j++) {
                    const c = pucks[j];
                    const dx = c.x - a.x, dy = c.y - a.y, rr = a.r + c.r, d2 = dx * dx + dy * dy;
                    if (d2 >= rr * rr || d2 === 0) continue;
                    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (rr - d) / 2;
                    a.x -= nx * ov; a.y -= ny * ov; c.x += nx * ov; c.y += ny * ov;
                    const rv = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
                    if (rv > 0) {
                        const jimp = ((1 + REST_HIT) * rv) / 2;
                        a.vx -= jimp * nx; a.vy -= jimp * ny; c.vx += jimp * nx; c.vy += jimp * ny;
                    }
                }
            }
        }
        for (const b of pucks) {
            if (b.vx || b.vy) {
                b.vx *= FRICTION; b.vy *= FRICTION;
                if (b.vx * b.vx + b.vy * b.vy < STOP_V * STOP_V) { b.vx = 0; b.vy = 0; }
            }
        }
    }
    const allStopped = (pucks) => pucks.every((b) => b.vx === 0 && b.vy === 0);
    const halfCounts = (pucks) => { const c = [0, 0]; for (const b of pucks) c[sideOf(b.y)]++; return c; };

    /* ================= DOM (minimalis, border tegas, arena lebih besar) ================= */
    /* ================= shell (UI kit) ================= */
    const ui = createGameShell(root, {
      prefix: "sp-game",
      dataKey: "sp",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip sp-chip sp-you">Kamu <b data-hud="you">5</b></span>' },
        { raw: '<span class="gui-chip sp-chip sp-foe"><span data-hud="foeLabel">AI</span> <b data-hud="foe">5</b></span>' },
        { raw: '<span class="gui-chip sp-chip">LV <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip sp-chip">LONTAR <b data-hud="shots">0</b></span>' },
        { raw: '<span class="gui-chip sp-chip">WAKTU <b data-hud="time">0:00</b></span>' },
        { raw: '<span class="gui-chip sp-chip" data-hud="bestWrap">TERBAIK <b data-hud="best">–</b></span>' },
        { raw: '<span class="gui-chip sp-chip sp-status"><span data-status>Siap</span></span>' },
      ],
      controls: [
        { label: "Pad", icon: "gamepad2", attrs: ' data-ui="pad" aria-label="Toggle control pad" title="Control pad (B)"' },
        { label: "New", icon: "spark", attrs: ' data-ui="new" aria-label="Level baru / acak ulang endless" title="Level baru (L) — acak ulang untuk Endless 101+"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "sp-board", viewBox: "0 0 400 560", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Papan Sling Puck" }, board);
          for (const ref of ["board", "pucks", "aim"]) mk("g", { "data-g": ref }, svg);
          mk("div", { class: "sp-msg", "data-msg": "" }, board);
          return { svg };
        },
      },
      overlays: {
        start: {
          title: "Sling Puck",
          paragraphs: [
            "Tekan puck di areamu, tarik ke belakang untuk merentangkan karet, lalu lepas untuk melontar melewati celah tengah. Area pertama yang kosong menang — puck lawan yang mendarat di areamu boleh dilontarkan balik!",
            "Setiap ronde: level acak dan undian jalan duluan. Di room online, posisi pemain juga diundi. Tampilanmu selalu di bawah.",
          ],
          actions: [
            { label: "Mulai", attrs: ' data-act="start"' },
            { label: "Cara main", variant: "ghost", attrs: ' data-help' },
          ],
        },
        over: {
          title: '<span data-el="ovTitle">Selesai</span>',
          body: '<p data-el="ovReason"></p>',
          actions: [
            { label: "Main lagi", attrs: ' data-act="retry"' },
            { label: "Level berikutnya", variant: "ghost", attrs: ' data-act="next"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "Cara main",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", items: ["Kosongkan areamu (bawah) dengan melontarkan semua puck lewat celah tengah. Puck lawan yang masuk ke areamu harus dilontarkan balik. Area pertama yang kosong menang."] },
            { title: "Sentuh & mouse", items: [
              "Tekan puck di areamu, tarik ke belakang, lepas. Arah lontaran berlawanan dengan tarikan; makin jauh tarikan, makin kencang.",
              "Ketuk singkat = pilih puck untuk pad/keyboard. Roda mouse mengatur tenaga saat membidik. Klik kanan / Esc membatalkan tarikan.",
            ] },
            { title: "Keyboard", items: [
              '<span class="gui-kbd">←</span><span class="gui-kbd">→</span> / <span class="gui-kbd">A</span><span class="gui-kbd">D</span> putar bidikan · <span class="gui-kbd">↑</span><span class="gui-kbd">↓</span> / <span class="gui-kbd">W</span><span class="gui-kbd">S</span> tenaga',
              '<span class="gui-kbd">Q</span><span class="gui-kbd">E</span> ganti puck · <span class="gui-kbd">Spasi</span>/<span class="gui-kbd">Enter</span> tembak / mulai',
              '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulangi · <span class="gui-kbd">L</span> level acak · <span class="gui-kbd">B</span> pad · <span class="gui-kbd">Esc</span> tutup/batal',
            ] },
            { title: "Pad virtual", items: ["Muncul otomatis di perangkat sentuh (atau tekan B / tombol Pad di HUD). Tahan tombol untuk mengulang."] },
            { title: "Level & giliran", items: [
              "Level 1-100 adalah setup campaign terkurasi (celah, bumper, susunan puck, AI). Level 101+ masuk mode Endless dengan generator setup deterministik. Level naik = celah menyempit + bumper/AI makin sulit.",
              "Jalan duluan diundi; pihak yang kalah undian terkunci 1,5 detik. Di room online posisi pemain juga diundi. Saat online, permainan tetap berjalan ketika panel ini terbuka.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat",
          closeLabel: "Close", closeAction: "close",
          note: "Hanya mode AI",
          toggles: [
            { key: "cheat-toggle", value: "slow", label: "Gerak lambat" },
            { key: "cheat-toggle", value: "freeze", label: "Bekukan AI" },
            { key: "cheat-toggle", value: "aim", label: "Bidik sempurna" },
          ],
          cardActions: [
            { key: "cheat", value: "sling1", label: "Lontarkan 1 puck" },
            { key: "cheat", value: "clear", label: "Kosongkan areamu" },
          ],
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "sp-pad", "data-pad-root": "" }, padEl);
          const mkArrow = (parent, act, aria, d) => {
            const g = mk("div", { class: "sp-pad-group" }, parent);
            mk("span", { text: aria }, g);
            const row = mk("div", { class: "sp-pad-row" }, g);
            const b = mk("button", { type: "button", "data-pad": act, "aria-label": aria }, row);
            b.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>');
          };
          mkArrow(pad, "prev", "Puck sebelumnya", "M15 6l-6 6 6 6");
          mkArrow(pad, "next", "Puck berikutnya", "M9 6l6 6-6 6");
          mkArrow(pad, "rotl", "Putar bidikan ke kiri", "M15 6l-6 6 6 6");
          mkArrow(pad, "rotr", "Putar bidikan ke kanan", "M9 6l6 6-6 6");
          const power = mk("div", { class: "sp-pad-group" }, pad);
          const label = mk("span", {}, power);
          label.append(document.createTextNode("Tenaga "));
          mk("b", { "data-pad-power": "", text: "65%" }, label);
          const prow = mk("div", { class: "sp-pad-row" }, power);
          mk("button", { type: "button", "data-pad": "pwdn", "aria-label": "Kurangi tenaga", text: "-" }, prow);
          mk("button", { type: "button", "data-pad": "pwup", "aria-label": "Tambah tenaga", text: "+" }, prow);
          mk("button", { type: "button", class: "sp-fire", "data-pad": "fire", "aria-label": "Tembak", text: "TEMBAK" }, pad);
        },
      },
    });

    /* ================= refs & state lokal ================= */
    const $ = (s, r) => (r || root).querySelector(s);
    const boardG = $('[data-g="board"]'), pucksG = $('[data-g="pucks"]'), aimG = $('[data-g="aim"]');
    const svgEl = $(".sp-board"), msgEl = $("[data-msg]"), statusEl = $("[data-status]");
    const hud = {
        you: $('[data-hud="you"]'), foe: $('[data-hud="foe"]'), foeLabel: $('[data-hud="foeLabel"]'),
        level: $('[data-hud="level"]'), shots: $('[data-hud="shots"]'), time: $('[data-hud="time"]'),
        best: $('[data-hud="best"]'), bestWrap: $('[data-hud="bestWrap"]'),
    };
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]');
    const ovHelp = $('[data-ov="help"]'), ovCheats = $('[data-ov="cheats"]'), ovPause = $('[data-ov="pause"]');
    const ovTitle = $('[data-el="ovTitle"]'), ovReason = $('[data-el="ovReason"]');
    const padEl = $(".sp-pad"), padPower = $("[data-pad-power]");
    const cheatBtn = $('[data-cheats]'), pauseBtn = $('[data-pause]'), padBtn = $('[data-ui="pad"]');

    let drag = null;        // {i, ox, oy, id, cx, cy}
    let aimMode = null;     // {i, angle, power} untuk keyboard/pad
    let acc = 0, lastT = 0, raf = null, snapAt = 0, lastPub = 0, staticKey = "";
    let helpOpen = firstHelp, cheatsOpen = false, padOn = false, paused = false;
    const cheats = { slow: false, freeze: false, aim: false };
    let cheated = false;
    const cheatUsed = () => cheated || cheats.slow || cheats.freeze || cheats.aim;

    function oppName() {
        if (!online) return "AI";
        try {
            const ps = roomData && roomData.players;
            if (ps) {
                const arr = Array.isArray(ps) ? ps : Object.values(ps);
                const o = arr.find((p) => p && p.name && p.name !== playerName);
                if (o) return String(o.name);
            }
        } catch { }
        return "Lawan";
    }
    // Sisi kanonik pemain lokal. Online: diundi host (hostSide), tampilan selalu di bawah.
    const localSide = () => (online ? (room.isHost ? state?.hostSide ?? 0 : 1 - (state?.hostSide ?? 0)) : 0);
    const flip = () => localSide() === 1; // rotasi 180 derajat untuk pemain sisi atas
    const VX = (x) => (flip() ? W - x : x);
    const VY = (y) => (flip() ? H - y : y);
    const toWorld = (p) => (flip() ? { x: W - p.x, y: H - p.y } : p);
    const msg = (t) => { msgEl.textContent = t; };
    const angleToGap = (b) => Math.atan2(MID - b.y, (state.gap[0] + state.gap[1]) / 2 - b.x);

    function grabbable(side) {
        const out = [];
        if (!state || state.phase !== "playing") return out;
        state.pucks.forEach((b, i) => {
            if (sideOf(b.y) === side && b.vx * b.vx + b.vy * b.vy < 625 && state.elapsed >= state.lock[side]) out.push(i);
        });
        return out;
    }
    const canGrabLocal = (i) => grabbable(localSide()).includes(i);

    /* ================= render ================= */
    function buildStatic(foeLabel) {
        const g = state ? state.gap : [150, 250];
        const gap = flip() ? [W - g[1], W - g[0]] : g;
        const bumps = state ? state.bumpers : [];
        let s = `<rect x="4" y="4" width="392" height="552" rx="20" fill="#eef2f7" stroke="#0f172a" stroke-width="3"/>`;
        s += `<rect x="14" y="14" width="372" height="532" rx="12" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>`;
        s += `<text x="200" y="36" text-anchor="middle" font-size="10" letter-spacing="3" fill="#cbd5e1" font-weight="700" style="font-family:inherit">${foeLabel.toUpperCase()}</text>`;
        s += `<text x="200" y="534" text-anchor="middle" font-size="10" letter-spacing="3" fill="#cbd5e1" font-weight="700" style="font-family:inherit">KAMU</text>`;
        s += `<path d="M30 60h340" stroke="#e2e8f0" stroke-width="2" stroke-dasharray="10 10"/>`;
        s += `<path d="M30 500h340" stroke="#e2e8f0" stroke-width="2" stroke-dasharray="10 10"/>`;
        s += `<rect x="${RX1}" y="${WALL_Y1}" width="${gap[0] - RX1}" height="12" fill="#0f172a"/>`;
        s += `<rect x="${gap[1]}" y="${WALL_Y1}" width="${RX2 - gap[1]}" height="12" fill="#0f172a"/>`;
        s += `<circle cx="${gap[0]}" cy="${MID}" r="6" fill="#0f172a"/><circle cx="${gap[1]}" cy="${MID}" r="6" fill="#0f172a"/>`;
        s += `<circle cx="${gap[0]}" cy="${MID}" r="2.2" fill="#ffffff"/><circle cx="${gap[1]}" cy="${MID}" r="2.2" fill="#ffffff"/>`;
        for (const b of bumps) s += `<circle cx="${VX(b.x)}" cy="${VY(b.y)}" r="${b.r}" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>`;
        boardG.innerHTML = s;
    }

    // Guest: ekstrapolasi posisi dari snapshot terakhir (dead reckoning ringan).
    function dispPuck(b) {
        if (online && !room.isHost && state.phase === "playing") {
            const dt = Math.min(0.2, (perfNow() - snapAt) / 1000);
            let x = clamp(b.x + b.vx * dt, RX1 + b.r, RX2 - b.r);
            let y = clamp(b.y + b.vy * dt, RY1 + b.r, RY2 - b.r);
            const inGap = x > state.gap[0] + b.r && x < state.gap[1] - b.r;
            if (!inGap) {
                if (b.y <= WALL_Y1 - b.r + 1 && y > WALL_Y1 - b.r) y = WALL_Y1 - b.r;
                if (b.y >= WALL_Y2 + b.r - 1 && y < WALL_Y2 + b.r) y = WALL_Y2 + b.r;
            }
            return { x, y };
        }
        return b;
    }

    function renderPucks() {
        const local = localSide();
        let s = "";
        state.pucks.forEach((b, i) => {
            const p = dispPuck(b);
            const mine = b.o === local;
            const fill = mine ? "#2563eb" : "#ef4444", ring = mine ? "#1e40af" : "#b91c1c";
            const locked = state.phase === "playing" && state.elapsed < state.lock[sideOf(b.y)];
            const sel = (drag && drag.i === i) || (aimMode && aimMode.i === i);
            const x = VX(p.x).toFixed(1), y = VY(p.y).toFixed(1);
            if (sel) s += `<circle cx="${x}" cy="${y}" r="${b.r + 5}" fill="none" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 4"/>`;
            s += `<circle cx="${x}" cy="${y}" r="${b.r}" fill="${fill}" stroke="${ring}" stroke-width="2"${locked ? ' opacity=".45"' : ""}/>`;
            s += `<circle cx="${x}" cy="${y}" r="3.2" fill="#ffffff"${locked ? ' opacity=".45"' : ""}/>`;
        });
        pucksG.innerHTML = s;
    }

    const colFor = (sp) => (sp > 570 ? "#ef4444" : sp > 340 ? "#f59e0b" : "#10b981");
    const vline = (x1, y1, x2, y2, col, w, dash) =>
        `<line x1="${VX(x1)}" y1="${VY(y1)}" x2="${VX(x2)}" y2="${VY(y2)}" stroke="${col}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
    function varrow(x, y, ux, uy, len, col) {
        const ex = x + ux * len, ey = y + uy * len;
        return vline(x, y, ex, ey, col, 4, "10 7") + `<circle cx="${VX(ex)}" cy="${VY(ey)}" r="6.5" fill="${col}"/>`;
    }
    function renderAim() {
        if (!state || state.phase !== "playing") { aimG.innerHTML = ""; return; }
        let s = "";
        if (drag) {
            const b = state.pucks[drag.i];
            const dx = b.x - drag.ox, dy = b.y - drag.oy;
            if (Math.hypot(dx, dy) >= 8) {
                const v = launch(dx, dy), sp = Math.hypot(v.vx, v.vy) || 1;
                let ux = v.vx / sp, uy = v.vy / sp;
                if (cheats.aim) { const a = angleToGap(b); ux = Math.cos(a); uy = Math.sin(a); }
                s += vline(drag.ox, drag.oy, b.x, b.y, "#94a3b8", 2.5, "5 6");
                s += varrow(b.x, b.y, ux, uy, 40 + (sp / SPEED_CAP) * 110, colFor(sp));
            }
        } else if (aimMode && state.pucks[aimMode.i]) {
            const b = state.pucks[aimMode.i];
            if (cheats.aim) aimMode.angle = angleToGap(b);
            const sp = SPEED_CAP * aimMode.power;
            s += varrow(b.x, b.y, Math.cos(aimMode.angle), Math.sin(aimMode.angle), 40 + aimMode.power * 110, colFor(sp));
            if (cheats.aim) s += vline(b.x, b.y, (state.gap[0] + state.gap[1]) / 2, MID, "#2563eb", 1.5, "3 5");
        }
        aimG.innerHTML = s;
    }

    function render() {
        const local = localSide(), foeLabel = oppName();
        const key = `${state ? state.seed : "x"}|${state ? state.level : 0}|${flip()}|${foeLabel}`;
        if (key !== staticKey) { staticKey = key; buildStatic(foeLabel); }
        const modal = helpOpen || cheatsOpen || paused;
        hud.foeLabel.textContent = foeLabel;
        hud.bestWrap.hidden = online;
        cheatBtn.hidden = online;
        pauseBtn.hidden = online;
        padBtn.classList.toggle("on", padOn);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        pauseBtn.setAttribute("title", (paused ? "Resume" : "Pause") + " (P)");
        cheatBtn.classList.toggle("on", cheated || cheats.slow || cheats.freeze || cheats.aim);
        root.querySelectorAll("[data-cheat-toggle]").forEach((b) => {
            const on = Boolean(cheats[b.dataset.cheatToggle]);
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
        ovHelp.hidden = !helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        if (!state) {
            pucksG.innerHTML = ""; aimG.innerHTML = "";
            statusEl.textContent = "Menunggu host…";
            ovStart.hidden = modal; ovOver.hidden = true;
            return;
        }
        renderPucks(); renderAim();
        const c = halfCounts(state.pucks);
        hud.you.textContent = c[local]; hud.foe.textContent = c[1 - local];
        const lvlLabel = state.endless ? (state.levelNum + "+") : (state.levelNum + "/" + CAMPAIGN_LEVELS);
        hud.level.textContent = lvlLabel; hud.shots.textContent = state.shots[local];
        let el = state.elapsed;
        if (online && !room.isHost && state.phase === "playing") el += Math.min(0.25, (perfNow() - snapAt) / 1000);
        hud.time.textContent = fmt(el);
        hud.best.textContent = best == null ? "-" : fmt(best);
        const levelName = state.name ? " - " + state.name : "";
        if (state.phase === "ready") statusEl.textContent = "Siap" + (playerName ? ", " + playerName : "") + " - Level " + lvlLabel + levelName + ". Tekan Mulai";
        else if (state.phase === "over") statusEl.textContent = state.winner === local ? ("Kamu menang! Level " + lvlLabel + levelName) : (foeLabel + " menang - Level " + lvlLabel + levelName);
        else {
            const rem = state.lock[local] - el;
            if (rem > 0) {
                const firstTxt = state.first === local ? "kamu duluan" : foeLabel + " duluan";
                statusEl.textContent = "Undian: " + firstTxt + " - giliranmu " + rem.toFixed(1) + " dtk";
            } else statusEl.textContent = state.msg || ("Lontarkan puckmu! (Lv " + lvlLabel + levelName + ")");
        }
        statusEl.title = statusEl.textContent;
        ovStart.hidden = state.phase !== "ready" || modal;
        ovOver.hidden = state.phase !== "over" || modal;
        if (state.phase === "over") {
            const win = state.winner === local;
            ovTitle.textContent = win ? "Kamu menang!" : foeLabel + " menang";
            ovTitle.className = win ? "sp-win" : "sp-lose";
            const clearedCampaign = win && !state.endless && state.levelNum >= CAMPAIGN_LEVELS;
            const nextBtn = ovOver.querySelector('[data-act="next"]');
            if (nextBtn) nextBtn.textContent = clearedCampaign ? "Mulai Endless 101" : "Level berikutnya";
            ovReason.textContent = win
                ? ("Level " + lvlLabel + levelName + " selesai dalam " + fmt(state.winTime) + " dengan " + state.shots[local] + " lontaran." + (cheatUsed() ? " (cheat aktif - waktu tidak dicatat)" : "") + (clearedCampaign ? " 100 level campaign selesai! Mode Endless 101+ terbuka." : ""))
                : ("Area lawan kosong lebih dulu di level " + lvlLabel + levelName + ". Coba pantulan dinding dan lontaran yang lebih kencang.");
        }
        padPower.textContent = Math.round((aimMode ? aimMode.power : 0.65) * 100) + "%";
    }

    /* ================= alur permainan & jaringan ================= */
    function makeRound(levelNum, phase, seedOverride) {
        const def = levelDefFor(levelNum);
        const useDef = (def.endless && seedOverride != null) ? { ...def, seed: seedOverride >>> 0 } : def;
        let g;
        if (useDef.endless && seedOverride != null) {
            const n = Math.max(101, levelNum | 0);
            const rnd = mulberry32(seedOverride >>> 0);
            const gapW = clamp(96 - Math.min(18, (n - 101) * 0.25), 78, 96) + rnd() * 6;
            const cMin = RX1 + 46 + gapW / 2, cMax = RX2 - 46 - gapW / 2;
            const gapC = Math.round(cMin + rnd() * (cMax - cMin));
            const bumpers = [];
            const bcount = Math.min(5, 3 + Math.floor((n - 101) / 25));
            for (let i = 0; i < bcount; i++) {
                let placed = false;
                for (let t = 0; t < 60 && !placed; t++) {
                    const r = 10 + rnd() * 5;
                    const x = RX1 + 34 + rnd() * (RX2 - RX1 - 68);
                    const y = WALL_Y2 + 56 + rnd() * (RY2 - 40 - (WALL_Y2 + 56));
                    if (x < RX1 + r + 26 || x > RX2 - r - 26) continue;
                    if (y > RY2 - r - 30) continue;
                    if (bumpers.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + r + 48)) continue;
                    bumpers.push({ x: Math.round(x), y: Math.round(y), r: Math.round(r) });
                    placed = true;
                }
            }
            const pts = [];
            const ts = [
                { x: gapC - gapW / 2 + 18, y: MID },
                { x: gapC, y: MID },
                { x: gapC + gapW / 2 - 18, y: MID },
            ];
            const testBumpers = [];
            for (const b of bumpers) { testBumpers.push({x:b.x,y:b.y,r:b.r}); testBumpers.push({x:W-b.x,y:H-b.y,r:b.r}); }
            let fails = 0;
            while (pts.length < N_SIDE && fails < 500) {
                fails++;
                const x = RX1 + 30 + rnd() * (RX2 - RX1 - 60);
                const y = WALL_Y2 + 70 + rnd() * (RY2 - 46 - (WALL_Y2 + 70));
                if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < R_PUCK * 2.8)) continue;
                if (testBumpers.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + R_PUCK + 10)) continue;
                if (!ts.some((t) => lineClear(x, y, t.x, t.y, testBumpers, R_PUCK + 2))) continue;
                pts.push({ x: Math.round(x), y: Math.round(y) });
            }
            const safe = [{x:104,y:388},{x:200,y:388},{x:296,y:388},{x:152,y:430},{x:248,y:430}];
            const pucksSrc = (pts.length === N_SIDE ? pts : safe);
            const finalBumpers = [];
            for (const b of bumpers) { finalBumpers.push({x:b.x,y:b.y,r:b.r}); finalBumpers.push({x:W-b.x,y:H-b.y,r:b.r}); }
            const pucks = [];
            for (const p of pucksSrc) { pucks.push(mkPuck(p.x, p.y, 0)); pucks.push(mkPuck(W - p.x, H - p.y, 1)); }
            g = { gap: [gapC - gapW / 2, gapC + gapW / 2], bumpers: finalBumpers, pucks };
        } else {
            g = buildRoundFromDef(useDef);
        }
        return {
            v: 2, phase, level: useDef.levelNum, levelNum: useDef.levelNum, seed: useDef.seed,
            name: useDef.name, endless: !!useDef.endless, objective: useDef.objective || { type: "clear" },
            ai: useDef.ai || { delayMin: 1.2, delayMax: 2.0, aimError: 0.12, powerMin: 430, powerMax: 700 },
            gap: g.gap, bumpers: g.bumpers, pucks: g.pucks,
            hostSide: 0, first: 0, lock: [0, 0], elapsed: 0, aiAt: 1.2,
            winner: null, winTime: 0, shots: [0, 0], msg: "",
        };
    }
    function startRound(levelNum, seedOverride) {
        state = makeRound(levelNum, "playing", seedOverride);
        state.hostSide = Math.random() < 0.5 ? 0 : 1;       // undian posisi (online)
        state.first = Math.random() < 0.5 ? 0 : 1;          // undian jalan duluan
        state.lock = [state.first === 0 ? 0 : OPEN_LOCK, state.first === 1 ? 0 : OPEN_LOCK];
        const ai0 = state.ai || { delayMin: 1.2, delayMax: 2.0 };
        state.aiAt = state.first === 1 ? (0.4 + Math.random() * 0.4) : (OPEN_LOCK + ai0.delayMin + Math.random() * Math.max(0.2, (ai0.delayMax - ai0.delayMin)));
        state.msg = "Lontarkan semua puck melewati celah tengah!";
        drag = null; aimMode = null; acc = 0; cheated = false;
        msg(state.first === localSide() ? "Undian: kamu jalan duluan!" : "Undian: " + oppName() + " duluan — tunggu sebentar");
        publish();
    }

    function checkWin() {
        if (!state || state.phase !== "playing" || drag) return;
        const c = halfCounts(state.pucks);
        const winner = c[0] === 0 ? 0 : c[1] === 0 ? 1 : null;
        if (winner == null) return;
        state.phase = "over"; state.winner = winner; state.winTime = state.elapsed;
        drag = null; aimMode = null;
        if (!online && winner === 0 && !cheatUsed()) {
            // campaign progress: unlock next level
            const next = (state.levelNum || 1) + 1;
            if (next > progress.unlocked) progress.unlocked = next;
            if (best == null || state.winTime < best) {
                best = state.winTime;
                progress.bestTime = best;
            }
            saveProgress(progress);
        } else if (!online && winner === 0 && cheatUsed()) {
            // still unlock progression but do not record best time
            const next = (state.levelNum || 1) + 1;
            if (next > progress.unlocked) { progress.unlocked = next; saveProgress(progress); }
        }
        publish();
    }
    function aiTick() {
        const st = state;
        if (st.phase !== "playing") return;
        if (cheats.freeze) { st.aiAt = st.elapsed + 0.5; return; }
        if (st.elapsed < st.aiAt) return;
        if (st.elapsed < st.lock[1]) { st.aiAt = st.lock[1] + 0.3; return; }
        const cands = [];
        st.pucks.forEach((b, i) => { if (sideOf(b.y) === 1 && b.vx * b.vx + b.vy * b.vy < 400) cands.push(i); });
        if (!cands.length) { st.aiAt = st.elapsed + 0.4; return; }
        const ts = losTargets(st.gap);
        const clear = cands.filter((i) => { const b = st.pucks[i]; return ts.some((t) => lineClear(b.x, b.y, t.x, t.y, st.bumpers, R_PUCK + 2)); });
        const pool = clear.length ? clear : cands;
        const i = pool[Math.floor(Math.random() * pool.length)], b = st.pucks[i];
        const good = ts.filter((t) => lineClear(b.x, b.y, t.x, t.y, st.bumpers, R_PUCK + 2));
        const tp = (good.length ? good : ts)[Math.floor(Math.random() * (good.length || ts.length))];
        const ai = st.ai || { delayMin: 1.2, delayMax: 2.0, aimError: 0.12, powerMin: 430, powerMax: 700 };
        const err = Math.max(0.01, ai.aimError);
        const ang = Math.atan2(tp.y - b.y, tp.x - b.x) + (Math.random() * 2 - 1) * err;
        const sp = Math.min(SPEED_CAP, ai.powerMin + Math.random() * Math.max(0, ai.powerMax - ai.powerMin));
        b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp; st.shots[1]++;
        st.aiAt = st.elapsed + Math.max(0.5, ai.delayMin) + Math.random() * Math.max(0.2, ai.delayMax - ai.delayMin);
    }
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (!state || !action) return;
        const side = online ? (actor === 0 ? state.hostSide : 1 - state.hostSide) : 0;
        switch (action.type) {
            case "start": if (state.phase !== "playing") startRound(state.levelNum || 1); return;
            case "retry": startRound(state.levelNum || 1); return;
            case "next": startRound((state.levelNum || 1) + 1); return;
            case "new": {
                const ln = state.levelNum || 1;
                if (ln > CAMPAIGN_LEVELS) startRound(ln, randSeed()); // reroll endless layout
                else startRound(ln); // handcrafted: reload same level
                return;
            }
            case "sling": {
                if (state.phase !== "playing") return;
                const b = state.pucks[action.i];
                if (!b || sideOf(b.y) !== side) return;
                if (b.vx * b.vx + b.vy * b.vy > 625) return;
                if (state.elapsed < state.lock[side]) return;
                let vx = +action.vx, vy = +action.vy;
                if (!isFinite(vx) || !isFinite(vy)) return;
                const spd = Math.hypot(vx, vy);
                if (spd < 40) return;
                if (spd > SPEED_CAP) { vx *= SPEED_CAP / spd; vy *= SPEED_CAP / spd; }
                b.vx = vx; b.vy = vy; state.shots[side]++;
                break;
            }
            default: return;
        }
        publish();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ================= cheat (hanya mode AI) ================= */
    function cheatSling() {
        if (online || !state || state.phase !== "playing") return;
        cheated = true;
        const ts = losTargets(state.gap), list = grabbable(0);
        if (!list.length) { msg("Tidak ada puck siap"); return; }
        let pick = list[0], tgt = ts[1];
        outer: for (const i of list) {
            const b = state.pucks[i];
            for (const t of ts) if (lineClear(b.x, b.y, t.x, t.y, state.bumpers, R_PUCK + 2)) { pick = i; tgt = t; break outer; }
        }
        const b = state.pucks[pick], d = Math.hypot(tgt.x - b.x, tgt.y - b.y) || 1;
        submitAction({ type: "sling", i: pick, vx: ((tgt.x - b.x) / d) * 600, vy: ((tgt.y - b.y) / d) * 600 });
        msg("Cheat: lontaran otomatis!");
    }
    function cheatClear() {
        if (online || !state || state.phase !== "playing") return;
        cheated = true;
        const mine = state.pucks.filter((b) => sideOf(b.y) === 0);
        for (const b of mine) { b.y = H - b.y; b.vx = 0; b.vy = 0; }
        for (let k = 0; k < 10; k++) {
            for (const b of mine) {
                b.x = clamp(b.x, RX1 + b.r, RX2 - b.r); b.y = clamp(b.y, RY1 + b.r, WALL_Y1 - b.r);
                for (const o of state.bumpers) {
                    const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy), m = b.r + o.r + 1;
                    if (d < m && d > 0) { b.x = o.x + (dx / d) * m; b.y = o.y + (dy / d) * m; }
                }
                for (const p of state.pucks) {
                    if (p === b) continue;
                    const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), m = b.r + p.r + 1;
                    if (d < m && d > 0) { b.x = p.x + (dx / d) * m; b.y = p.y + (dy / d) * m; }
                }
            }
        }
        publish(); checkWin();
    }

    /* ================= input: pointer (mouse + sentuh) ================= */
    function toBoard(e) {
        const r = svgEl.getBoundingClientRect();
        return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
    }
    function onDown(e) {
        if (!state || state.phase !== "playing" || paused || helpOpen || cheatsOpen) return;
        if (e.button === 2) { cancelDrag(); return; }
        const p = toWorld(toBoard(e));
        let bi = -1, bd = GRAB_R;
        state.pucks.forEach((b, i) => {
            if (!canGrabLocal(i)) return;
            const d = Math.hypot(b.x - p.x, b.y - p.y);
            if (d < bd) { bd = d; bi = i; }
        });
        if (bi < 0) return;
        e.preventDefault();
        const b = state.pucks[bi];
        drag = { i: bi, ox: b.x, oy: b.y, id: e.pointerId, cx: b.x, cy: b.y };
        b.vx = 0; b.vy = 0; aimMode = null;
        try { svgEl.setPointerCapture(e.pointerId); } catch { }
        svgEl.style.cursor = "grabbing";
        msg("Tarik ke belakang, lepas untuk melontar");
        render();
    }
    function onMove(e) {
        if (drag && e.pointerId === drag.id) {
            const p = toWorld(toBoard(e)), b = state.pucks[drag.i], local = localSide();
            b.x = clamp(p.x, RX1 + b.r, RX2 - b.r);
            b.y = local === 0 ? clamp(p.y, WALL_Y2 + b.r, RY2 - b.r) : clamp(p.y, RY1 + b.r, WALL_Y1 - b.r);
            for (const o of state.bumpers) {
                const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy), m = b.r + o.r;
                if (d < m && d > 0) { b.x = o.x + (dx / d) * m; b.y = o.y + (dy / d) * m; }
            }
            b.x = clamp(b.x, RX1 + b.r, RX2 - b.r);
            b.y = local === 0 ? clamp(b.y, WALL_Y2 + b.r, RY2 - b.r) : clamp(b.y, RY1 + b.r, WALL_Y1 - b.r);
            drag.cx = b.x; drag.cy = b.y;
            render();
        } else if (!drag && state && state.phase === "playing") {
            const p = toWorld(toBoard(e));
            let hov = false;
            state.pucks.forEach((b, i) => { if (canGrabLocal(i) && Math.hypot(b.x - p.x, b.y - p.y) < GRAB_R) hov = true; });
            svgEl.style.cursor = hov ? "grab" : "default";
        }
    }
    function onUp(e) { if (drag && e.pointerId === drag.id) release(); }
    function release() {
        const i = drag.i, b = state.pucks[i];
        const dx = b.x - drag.ox, dy = b.y - drag.oy;
        drag = null; svgEl.style.cursor = "default";
        if (Math.hypot(dx, dy) < 14) {
            aimMode = { i, angle: angleToGap(b), power: 0.65 };
            msg("Puck dipilih — tembak dengan SPASI / TEMBAK");
            render(); return;
        }
        const v = launch(dx, dy);
        let vx = v.vx, vy = v.vy;
        if (cheats.aim) { cheated = true; const sp = Math.hypot(vx, vy), a = angleToGap(b); vx = Math.cos(a) * sp; vy = Math.sin(a) * sp; }
        submitAction({ type: "sling", i, vx, vy });
        msg("Lontar!"); render();
    }
    function cancelDrag() {
        if (!drag) return;
        const b = state.pucks[drag.i];
        b.x = drag.ox; b.y = drag.oy;
        drag = null; svgEl.style.cursor = "default"; render();
    }
    function onWheel(e) {
        if (!aimMode || !state || state.phase !== "playing" || paused || helpOpen || cheatsOpen) return;
        e.preventDefault();
        powerAim(e.deltaY < 0 ? 1 : -1);
    }

    /* ================= input: keyboard & pad virtual ================= */
    function ensureAim() {
        if (aimMode && canGrabLocal(aimMode.i)) return true;
        const list = grabbable(localSide());
        if (!list.length) { msg("Belum ada puck siap di areamu"); aimMode = null; return false; }
        const i = list[0];
        aimMode = { i, angle: angleToGap(state.pucks[i]), power: 0.65 };
        return true;
    }
    function rotateAim(dir) { if (paused || !ensureAim()) return; aimMode.angle += dir * 0.06 * (flip() ? -1 : 1); render(); }
    function powerAim(dir) { if (paused || !ensureAim()) return; aimMode.power = clamp(aimMode.power + dir * 0.05, 0.15, 1); render(); }
    function cyclePuck(dir) {
        if (paused) return;
        const list = grabbable(localSide());
        if (!list.length) { msg("Belum ada puck siap di areamu"); return; }
        let idx = aimMode ? list.indexOf(aimMode.i) : -1;
        idx = idx < 0 ? (dir > 0 ? -1 : 0) : idx;
        idx = (idx + dir + list.length) % list.length;
        const i = list[idx];
        aimMode = { i, angle: angleToGap(state.pucks[i]), power: aimMode ? aimMode.power : 0.65 };
        render();
    }
    function fire() {
        if (paused || !state || state.phase !== "playing" || !ensureAim()) return;
        const b = state.pucks[aimMode.i];
        if (cheats.aim) { cheated = true; aimMode.angle = angleToGap(b); }
        const sp = SPEED_CAP * aimMode.power;
        submitAction({ type: "sling", i: aimMode.i, vx: Math.cos(aimMode.angle) * sp, vy: Math.sin(aimMode.angle) * sp });
        aimMode = null; msg("Lontar!"); render();
    }
    /* Prioritas keyboard: help → cheats → pause/Escape → aksi permainan. */
    function onKey(e) {
        const t = e.target, k = e.code;
        if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
        if (k === "KeyH") { e.preventDefault(); toggleHelp(); return; }
        if (k === "KeyC") { if (!online && !helpOpen) { e.preventDefault(); toggleCheats(); } return; }
        if (k === "KeyP") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPause(!paused);
            return;
        }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) { toggleHelp(false); return; }
            if (cheatsOpen) { toggleCheats(false); return; }
            if (paused) { setPause(false); return; }
            if (drag) { cancelDrag(); return; }
            if (aimMode) { aimMode = null; render(); }
            return;
        }
        if (k === "KeyR") {
            e.preventDefault();
            if (paused) setPause(false);
            else if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            submitAction({ type: "retry" });
            return;
        }
        if (k === "KeyL") { if (helpOpen || cheatsOpen || paused) return; e.preventDefault(); submitAction({ type: "new" }); return; }
        if (k === "KeyB") { e.preventDefault(); togglePad(); return; }
        if (k === "Space" || k === "Enter") {
            if (t && t.closest && t.closest("button")) return; // biarkan tombol overlay menangani
            e.preventDefault();
            if (helpOpen) { toggleHelp(false); return; }
            if (cheatsOpen) { toggleCheats(false); return; }
            if (paused) { setPause(false); return; }
            if (!state) return;
            if (state.phase === "ready") submitAction({ type: "start" });
            else if (state.phase === "over") submitAction({ type: "retry" });
            else fire();
            return;
        }
        if (helpOpen || cheatsOpen || paused || !state || state.phase !== "playing") return;
        switch (k) {
            case "ArrowLeft": case "KeyA": e.preventDefault(); rotateAim(-1); break;
            case "ArrowRight": case "KeyD": e.preventDefault(); rotateAim(1); break;
            case "ArrowUp": case "KeyW": e.preventDefault(); powerAim(1); break;
            case "ArrowDown": case "KeyS": e.preventDefault(); powerAim(-1); break;
            case "KeyQ": e.preventDefault(); cyclePuck(-1); break;
            case "KeyE": e.preventDefault(); cyclePuck(1); break;
        }
    }
    const holdStops = [];
    function bindHold(btn, fn) {
        let to = null, iv = null;
        const start = (e) => {
            e.preventDefault(); fn();
            to = setTimeout(() => { iv = setInterval(fn, 90); }, 280);
            try { btn.setPointerCapture(e.pointerId); } catch { }
        };
        const stop = () => { clearTimeout(to); clearInterval(iv); to = iv = null; };
        btn.addEventListener("pointerdown", start);
        ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => btn.addEventListener(ev, stop));
        holdStops.push(stop);
    }
    const padActs = {
        prev: () => cyclePuck(-1), next: () => cyclePuck(1),
        rotl: () => rotateAim(-1), rotr: () => rotateAim(1),
        pwdn: () => powerAim(-1), pwup: () => powerAim(1),
    };
    padEl.querySelectorAll("[data-pad]").forEach((btn) => {
        const a = btn.dataset.pad;
        if (a === "fire") btn.addEventListener("click", () => { fire(); btn.blur(); });
        else if (padActs[a]) bindHold(btn, padActs[a]);
    });

    /* ================= panel & klik ================= */
    function setPause(on) {
        on = Boolean(on) && !online;
        if (paused === on) return;
        paused = on;
        if (paused) {
            helpOpen = false; cheatsOpen = false;
            if (drag) cancelDrag(); else aimMode = null;
            pauseWallAt = Date.now(); pausePerfAt = perfNow();
        } else {
            const wallHeld = Math.max(0, Date.now() - pauseWallAt);
            const perfHeld = Math.max(0, perfNow() - pausePerfAt);
            clockShift += wallHeld;   // geser anchor Date.now()
            perfShift += perfHeld;    // geser anchor performance.now()
            pauseWallAt = pausePerfAt = 0;
            lastT = performance.now();
            acc = 0;
        }
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; if (paused) setPause(false); }
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; if (paused) setPause(false); }
        render();
    }
    function togglePad() { padOn = !padOn; padEl.classList.toggle("on", padOn); if (padBtn) padBtn.classList.toggle("on", padOn); }
    function closePanels() {
        helpOpen = false; cheatsOpen = false;
        if (paused) setPause(false); else render();
    }

    function handleClick(event) {
        const el = event.target.closest("[data-exit],[data-act],[data-ui],[data-cheat],[data-cheat-toggle],[data-help],[data-help-close],[data-cheats],[data-pause],[data-resume],[data-restart],[data-close]");
        if (!el) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { setPause(!paused); return; }
        if (el.hasAttribute("data-resume")) { setPause(false); return; }
        if (el.hasAttribute("data-restart")) {
            if (paused) setPause(false);
            else if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            submitAction({ type: "retry" }); el.blur(); return;
        }
        if (el.hasAttribute("data-close")) { closePanels(); return; }
        if (el.hasAttribute("data-cheat-toggle")) {
            if (online) return;
            const k = el.dataset.cheatToggle;
            cheats[k] = !cheats[k];
            if (cheats[k]) cheated = true;
            render();
            return;
        }
        if (el.dataset.act) {
            if (paused && (el.dataset.act === "retry" || el.dataset.act === "next")) setPause(false);
            submitAction({ type: el.dataset.act }); el.blur(); return;
        }
        if (el.dataset.ui) {
            const u = el.dataset.ui;
            if (u === "help") toggleHelp();
            else if (u === "cheats") toggleCheats();
            else if (u === "pad") togglePad();
            else if (u === "new") { if (paused) setPause(false); submitAction({ type: "new" }); }
            else if (u === "close") closePanels();
            return;
        }
        if (el.dataset.cheat) {
            if (el.dataset.cheat === "sling1") cheatSling();
            else if (el.dataset.cheat === "clear") cheatClear();
        }
    }
    function handleChange(e) {
        const inp = e.target.closest("[data-cheat-toggle]");
        if (!inp || online) return;
        cheats[inp.dataset.cheatToggle] = inp.checked;
        if (inp.checked) cheated = true;
    }

    /* ================= loop utama ================= */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        const dtReal = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
        lastT = t;
        if (state && (!online || room.isHost) && state.phase === "playing" && !paused) {
            const scale = !online && cheats.slow ? 0.45 : 1;
            state.elapsed += dtReal * scale;
            acc += dtReal * scale;
            let g = 0;
            while (acc >= DT && g < 6) { stepWorld(state.pucks, state.gap, state.bumpers); acc -= DT; g++; }
            if (g >= 6) acc = 0;
            if (!online) aiTick();
            if (!drag && allStopped(state.pucks)) checkWin();
            if (online && clockNow() - lastPub >= PUB_MS) { lastPub = clockNow(); room.publishState(state).catch(console.warn); }
        }
        render();
    }

    /* ================= init & wiring ================= */
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    svgEl.addEventListener("pointerdown", onDown);
    svgEl.addEventListener("pointermove", onMove);
    svgEl.addEventListener("pointerup", onUp);
    svgEl.addEventListener("pointercancel", onUp);
    svgEl.addEventListener("contextmenu", (e) => e.preventDefault());
    svgEl.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("keydown", onKey);
    padOn = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    padEl.classList.toggle("on", padOn);
    msg("Tekan Mulai untuk bermain (Campaign 100 level + Endless 101+)");

    const subs = [];
    const keep = (u) => { if (typeof u === "function") subs.push(u); };
    if (online) {
        keep(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = makeRound(1, "ready");
            publish();
            keep(room.onAction((action) => applyAction(action, 1)));
        } else {
            keep(room.onState((nextState) => {
                const prev = state?.phase;
                state = nextState;
                snapAt = perfNow();
                if (state && drag && state.pucks[drag.i]) {
                    const b = state.pucks[drag.i];
                    b.x = drag.cx; b.y = drag.cy; b.vx = 0; b.vy = 0;
                }
                if (state && state.phase !== "playing") { drag = null; aimMode = null; }
                if (state && prev !== "playing" && state.phase === "playing") {
                    msg(state.first === localSide() ? "Undian: kamu jalan duluan!" : "Undian: " + oppName() + " duluan — tunggu sebentar");
                }
                render();
            }));
        }
    } else {
        state = makeRound(progress.unlocked || 1, "ready");
    }
    render();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            document.removeEventListener("keydown", onKey);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            svgEl.removeEventListener("wheel", onWheel);
            holdStops.forEach((fn) => fn());
            subs.forEach((fn) => { try { fn(); } catch { } });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
