/*
  Piano Tiles — format template baru (META + mount).
  1. META.id harus sama dengan nama file tanpa .js  → "piano-tiles"
  2. Logika game ada di mount().
  3. Setelah menyimpan file, jalankan: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
[data-pt]{--me:#111827;--op:#0f766e;--accent:#8b5cf6;--ink:#1f2937;--mut:#6b7280;--line:#e5e7eb;--bg:#fbfbfd;color:var(--ink)}
[data-pt] .pt-board{--pt-top:52px;position:relative;width:min(100%,360px);min-height:420px;margin:0 auto;padding:var(--pt-top) 0 0;overflow:hidden;border:1px solid var(--line);border-radius:12px;background:var(--bg);user-select:none;box-sizing:border-box}
[data-pt] .pt-prog{position:absolute;top:var(--pt-top);left:0;right:0;height:4px;z-index:2;background:var(--line);overflow:hidden}
[data-pt] .pt-prog i{display:block;height:100%;width:0;background:var(--accent);transition:width .18s}
[data-pt] .pt-svg{width:100%;height:100%;display:block;touch-action:manipulation}
[data-pt] .pt-lane{fill:#ffffff;stroke:#eef0f3;stroke-width:1;cursor:pointer}
[data-pt] .pt-lane:active{fill:#f5f3ff}
[data-pt] .pt-zone{fill:#8b5cf60d;stroke:#8b5cf633;stroke-dasharray:5 5}
[data-pt] .pt-line{stroke:var(--accent);stroke-width:2}
[data-pt] .pt-tile{stroke:none}
[data-pt] .pt-tile.mine{stroke:var(--accent);stroke-width:2}
[data-pt] .pt-tile.hit{fill:#86efac;opacity:.5;stroke:none}
[data-pt] .pt-judge,[data-pt] .pt-toast{font-family:inherit;font-weight:800;text-anchor:middle;opacity:0}
[data-pt] .pt-judge{font-size:26px}
[data-pt] .pt-toast{font-size:17px;fill:var(--ink)}
[data-pt] .pt-judge.show{animation:ptJudge .55s ease-out}
[data-pt] .pt-toast.show{animation:ptToast 1.6s ease-out}
@keyframes ptJudge{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-24px)}}
@keyframes ptToast{0%{opacity:0}12%{opacity:1}75%{opacity:1}100%{opacity:0}}
[data-pt] .pt-pad{flex:none;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:min(100%,360px);margin:0 auto}
[data-pt] .pt-key{min-height:56px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:inherit;font-weight:700;font-size:15px;color:var(--ink);touch-action:manipulation;transition:transform .15s,background .15s,border-color .15s}
[data-pt] .pt-key i{width:22px;height:4px;border-radius:2px;background:var(--me)}
[data-pt] .pt-key:active{transform:scale(.97);background:#f5f3ff;border-color:var(--accent)}
@media (hover:hover) and (pointer:fine){[data-pt] .pt-key{min-height:44px}}
[data-pt] .pt-legend{display:inline-flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:11px;color:var(--mut)}
[data-pt] .pt-legend i{width:10px;height:10px;border-radius:3px;display:inline-block;margin-right:5px;vertical-align:-1px}
[data-pt] .pt-legend [data-el="swMe"]{background:var(--me)}
[data-pt] .pt-legend [data-el="swOp"]{background:var(--op)}
[data-pt] .game-status-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);display:inline-block;flex:none}
[data-pt] .pt-stats-table{width:100%;border-collapse:collapse;font-size:12px}
[data-pt] .pt-stats-table td,[data-pt] .pt-stats-table th{padding:4px 6px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}
[data-pt] .pt-stats-table td:first-child,[data-pt] .pt-stats-table th:first-child{text-align:left;color:var(--mut);font-weight:400}
[data-pt] [data-el="ovBadge"]{margin:0;font-size:11px;color:#b45309;background:#fef3c7;border-radius:8px;padding:6px 12px}
[data-pt] [data-board] .gui-board-top{z-index:3}
[data-pt] [data-board] .gui-ov{z-index:4}
@media (max-width:640px){
  [data-pt] .pt-board{--pt-top:60px}
  [data-pt] .pt-key{min-height:60px}
  [data-pt] .pt-legend{gap:8px;font-size:10px}
}
@media (prefers-reduced-motion:reduce){
  [data-pt] .pt-prog i,[data-pt] .pt-key{transition:none}
  [data-pt] .pt-judge.show,[data-pt] .pt-toast.show{animation:none;opacity:0}
}
`;

export const META = {
    id: "piano-tiles",
    name: "Piano Tiles",
    category: "music",
    catLabel: "Music",
    desc: "Ketuk balok piano tepat di garis nada. PERFECT = poin besar, 3 miss lagu berakhir. Solo, lawan bot, atau duet online.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="12" height="40" rx="2"/><rect x="18" y="4" width="12" height="40" rx="2"/><rect x="32" y="4" width="12" height="40" rx="2"/><path d="M24 30v10m0-10l-4 4m4-4l4 4"/></svg>',
    bg: ["#e9d5ff", "#a855f7"],
    bestKey: "pianoTilesCampaign_v1",
};

/* ================= aturan murni (deterministik) ================= */
const LANES = 4, LANE_W = 80, BOARD_W = 320, BOARD_H = 480;
const TILE_H = 80, ZONE_TOP = 360, ZONE_CENTER = 415, ZONE_BOT = 478;
const PERFECT = 24, GOOD = 60, STRIKES = 3, WIN_ACC = 0.7;
const MIN_INTERVAL = 0.30; // detik minimum antar-balok pada kecepatan maksimum
const LANE_FREQ = [262, 330, 392, 494];
const KEYS = { d: 0, f: 1, j: 2, k: 3 };
const COLORS = ["#111827", "#0f766e"]; // P1 hitam, P2 teal

const CAMPAIGN_MAX = 100;
const PROGRESS_KEY = "pianoTilesCampaign_v1";
const LEGACY_PROGRESS_KEYS = ["pianoTilesBest"];

function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (raw && raw.schemaVersion === 1) {
            return {
                schemaVersion: 1,
                unlocked: Math.max(1, Math.min(CAMPAIGN_MAX + 9999, Number(raw.unlocked) || 1)),
                bestLevel: Math.max(0, Number(raw.bestLevel) || 0),
                bestScore: Math.max(0, Number(raw.bestScore) || 0),
            };
        }
    } catch (_) {}
    // reset/version: ignore legacy random/best-only progress
    return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (_) {}
}
function clearLegacyProgress() {
    try { for (const k of LEGACY_PROGRESS_KEYS) localStorage.removeItem(k); } catch (_) {}
}

/* 100 handcrafted predefined levels (music campaign).
   Shape per level: sequence not, BPM, window timing, target skor.
   Engine params (gap/speed0/rate/speedMax) are stored statically for deterministic play. */
const LEVELS = [
  {id:1,sequence:[0,1,2,3,0,1,2,3,0,1,2,3],bpm:72,window:{perfect:26,good:64},targetScore:1020,gap:220,speed0:170,rate:3,speedMax:260},
  {id:2,sequence:[3,2,1,0,3,2,1,0,3,2,1,0],bpm:73,window:{perfect:26,good:64},targetScore:1110,gap:219,speed0:172,rate:3.09,speedMax:263},
  {id:3,sequence:[0,1,0,1,2,3,2,3,2,1,2,1],bpm:74,window:{perfect:26,good:64},targetScore:1114,gap:219,speed0:173,rate:3.18,speedMax:265},
  {id:4,sequence:[0,1,0,1,2,3,2,3,1,2,1,2],bpm:75,window:{perfect:26,good:63},targetScore:1205,gap:218,speed0:175,rate:3.27,speedMax:268},
  {id:5,sequence:[1,2,3,2,1,0,1,2,3,2,1,0],bpm:76,window:{perfect:26,good:63},targetScore:1210,gap:217,speed0:177,rate:3.36,speedMax:271},
  {id:6,sequence:[0,2,1,3,0,2,1,3,0,2,1,3],bpm:77,window:{perfect:26,good:63},targetScore:1302,gap:216,speed0:179,rate:3.45,speedMax:273},
  {id:7,sequence:[3,1,2,0,3,1,2,0,3,1,2,0],bpm:79,window:{perfect:26,good:63},targetScore:1307,gap:216,speed0:180,rate:3.55,speedMax:276},
  {id:8,sequence:[0,1,2,1,0,1,2,3,2,1,2,3],bpm:80,window:{perfect:25,good:63},targetScore:1400,gap:215,speed0:182,rate:3.64,speedMax:278},
  {id:9,sequence:[2,1,0,1,2,3,2,1,0,1,2,3],bpm:81,window:{perfect:25,good:63},targetScore:1405,gap:214,speed0:184,rate:3.73,speedMax:281},
  {id:10,sequence:[0,3,1,2,0,3,2,1,0,3,1,2],bpm:82,window:{perfect:25,good:62},targetScore:1425,gap:214,speed0:185,rate:3.82,speedMax:284},
  {id:11,sequence:[0,1,2,3,2,1,0,1,2,3,2,1,0,1,2,3,2],bpm:83,window:{perfect:25,good:62},targetScore:1505,gap:213,speed0:187,rate:3.91,speedMax:286},
  {id:12,sequence:[3,2,1,0,1,2,3,2,1,0,1,2,3,2,1,0,1,2],bpm:84,window:{perfect:25,good:62},targetScore:1600,gap:212,speed0:189,rate:4,speedMax:289},
  {id:13,sequence:[0,2,1,3,2,0,1,2,1,3,2,0,1,2,1,3,2,0],bpm:85,window:{perfect:25,good:62},targetScore:1606,gap:212,speed0:191,rate:4.09,speedMax:292},
  {id:14,sequence:[1,0,2,3,1,2,1,0,2,3,1,2,1,0,2,3,1,2,1],bpm:86,window:{perfect:25,good:62},targetScore:1702,gap:211,speed0:192,rate:4.18,speedMax:294},
  {id:15,sequence:[0,1,3,2,0,1,0,1,3,2,0,1,0,1,3,2,0,1,0],bpm:87,window:{perfect:25,good:61},targetScore:1709,gap:210,speed0:194,rate:4.27,speedMax:297},
  {id:16,sequence:[2,3,1,0,2,3,2,3,1,0,2,3,2,3,1,0,2,3,2,3],bpm:88,window:{perfect:25,good:61},targetScore:1806,gap:209,speed0:196,rate:4.36,speedMax:299},
  {id:17,sequence:[1,3,0,2,1,3,1,3,0,2,1,3,1,3,0,2,1,3,1,3],bpm:89,window:{perfect:25,good:61},targetScore:1813,gap:209,speed0:197,rate:4.45,speedMax:302},
  {id:18,sequence:[0,2,3,1,0,2,0,2,3,1,0,2,0,2,3,1,0,2,0,2,3],bpm:91,window:{perfect:25,good:61},targetScore:1911,gap:208,speed0:199,rate:4.55,speedMax:305},
  {id:19,sequence:[3,1,0,2,3,1,3,1,0,2,3,1,3,1,0,2,3,1,3,1,0],bpm:92,window:{perfect:25,good:61},targetScore:1919,gap:207,speed0:201,rate:4.64,speedMax:307},
  {id:20,sequence:[2,0,3,1,2,0,2,0,3,1,2,0,2,0,3,1,2,0,2,0,3,1],bpm:93,window:{perfect:24,good:61},targetScore:2018,gap:207,speed0:203,rate:4.73,speedMax:310},
  {id:21,sequence:[1,2,0,3,1,2,1,2,0,3,1,2,1,2,0,3,1,2,1,2,0,3,1],bpm:94,window:{perfect:24,good:60},targetScore:2118,gap:206,speed0:204,rate:4.82,speedMax:313},
  {id:22,sequence:[0,3,2,1,0,3,0,1,2,1,0,3,0,1,2,1,0,3,0,1,2,1,0],bpm:95,window:{perfect:24,good:60},targetScore:2126,gap:205,speed0:206,rate:4.91,speedMax:315},
  {id:23,sequence:[3,0,1,2,3,0,3,1,2,3,0,1,3,0,1,2,3,0,3,1,2,3,0,1],bpm:96,window:{perfect:24,good:60},targetScore:2227,gap:204,speed0:208,rate:5,speedMax:318},
  {id:24,sequence:[2,1,3,0,2,1,2,1,3,0,2,1,2,1,3,0,2,1,2,1,3,0,2,1],bpm:97,window:{perfect:24,good:60},targetScore:2235,gap:204,speed0:209,rate:5.09,speedMax:320},
  {id:25,sequence:[1,0,3,2,1,0,1,0,3,2,1,0,1,0,3,2,1,0,1,0,3,2,1,0,1],bpm:98,window:{perfect:24,good:60},targetScore:2337,gap:203,speed0:211,rate:5.18,speedMax:323},
  {id:26,sequence:[0,2,1,3,0,2,3,0,1,2,1,3,0,2,3,0,1,2,1,3,0,2,3,0,1],bpm:99,window:{perfect:24,good:59},targetScore:2346,gap:202,speed0:213,rate:5.27,speedMax:326},
  {id:27,sequence:[1,3,2,0,1,3,0,1,2,3,2,0,1,3,0,1,2,3,2,0,1,3,0,1,2,3],bpm:100,window:{perfect:24,good:59},targetScore:2449,gap:202,speed0:215,rate:5.36,speedMax:328},
  {id:28,sequence:[0,1,3,2,1,0,2,1,0,1,3,2,1,0,2,1,0,1,3,2,1,0,2,1,0,1],bpm:101,window:{perfect:24,good:59},targetScore:2458,gap:201,speed0:216,rate:5.45,speedMax:331},
  {id:29,sequence:[2,0,3,1,2,0,1,2,3,0,3,1,2,0,1,2,3,0,3,1,2,0,1,2,3,0,3],bpm:103,window:{perfect:24,good:59},targetScore:2562,gap:200,speed0:218,rate:5.55,speedMax:334},
  {id:30,sequence:[3,1,2,0,3,2,1,2,3,1,2,0,3,2,1,2,3,1,2,0,3,2,1,2,3,1,2],bpm:104,window:{perfect:24,good:59},targetScore:2572,gap:199,speed0:220,rate:5.64,speedMax:336},
  {id:31,sequence:[0,3,1,2,3,0,2,3,0,3,1,2,3,0,2,3,0,3,1,2,3,0,2,3,0,3,1,2],bpm:105,window:{perfect:24,good:59},targetScore:2677,gap:199,speed0:222,rate:5.73,speedMax:339},
  {id:32,sequence:[1,2,0,3,2,1,3,2,1,2,0,3,2,1,3,2,1,2,0,3,2,1,3,2,1,2,0,3],bpm:106,window:{perfect:23,good:58},targetScore:2687,gap:198,speed0:223,rate:5.82,speedMax:341},
  {id:33,sequence:[2,3,0,1,3,2,1,2,3,0,1,2,3,2,1,2,3,0,1,2,3,2,1,2,3,0,1,2,3],bpm:107,window:{perfect:23,good:58},targetScore:2793,gap:197,speed0:225,rate:5.91,speedMax:344},
  {id:34,sequence:[0,2,3,1,0,3,2,3,0,2,3,1,0,3,2,3,0,2,3,1,0,3,2,3,0,2,3,1,0],bpm:108,window:{perfect:23,good:58},targetScore:2803,gap:197,speed0:227,rate:6,speedMax:347},
  {id:35,sequence:[1,0,3,2,0,1,2,1,2,0,3,2,0,1,2,1,2,0,3,2,0,1,2,1,2,0,3,2,0,1],bpm:109,window:{perfect:23,good:58},targetScore:2911,gap:196,speed0:228,rate:6.09,speedMax:349},
  {id:36,sequence:[3,2,0,1,2,3,1,2,3,2,0,1,2,3,1,2,3,2,0,1,2,3,1,2,3,2,0,1,2,3],bpm:110,window:{perfect:23,good:58},targetScore:2921,gap:195,speed0:230,rate:6.18,speedMax:352},
  {id:37,sequence:[2,1,0,3,1,2,3,2,3,1,0,3,1,2,3,2,3,1,0,3,1,2,3,2,3,1,0,3,1,2,3],bpm:111,window:{perfect:23,good:57},targetScore:3030,gap:195,speed0:232,rate:6.27,speedMax:355},
  {id:38,sequence:[0,1,2,3,1,0,3,0,1,2,3,0,1,0,3,0,1,2,3,0,1,0,3,0,1,2,3,0,1,0,3],bpm:112,window:{perfect:23,good:57},targetScore:3041,gap:194,speed0:234,rate:6.36,speedMax:357},
  {id:39,sequence:[3,0,2,1,0,3,1,0,3,0,2,1,0,3,1,0,3,0,2,1,0,3,1,0,3,0,2,1,0,3,1,0],bpm:113,window:{perfect:23,good:57},targetScore:3150,gap:193,speed0:235,rate:6.45,speedMax:360},
  {id:40,sequence:[1,3,0,2,3,1,2,3,1,3,0,2,3,1,2,3,1,3,0,2,3,1,2,3,1,3,0,2,3,1,2,3],bpm:115,window:{perfect:23,good:57},targetScore:3161,gap:192,speed0:237,rate:6.55,speedMax:362},
  {id:41,sequence:[2,0,1,3,0,2,3,0,2,0,1,3,0,2,3,0,2,0,1,3,0,2,3,0,2,0,1,3,0,2,3,0,2],bpm:116,window:{perfect:23,good:57},targetScore:3272,gap:192,speed0:239,rate:6.64,speedMax:365},
  {id:42,sequence:[0,3,2,0,1,3,2,3,0,3,2,0,1,3,2,3,0,3,2,0,1,3,2,3,0,3,2,0,1,3,2,3,0,3],bpm:117,window:{perfect:23,good:57},targetScore:3383,gap:191,speed0:240,rate:6.73,speedMax:368},
  {id:43,sequence:[1,2,3,0,2,1,0,1,2,3,0,1,2,1,0,1,2,3,0,1,2,1,0,1,2,3,0,1,2,1,0,1,2,3],bpm:118,window:{perfect:23,good:56},targetScore:3395,gap:190,speed0:242,rate:6.82,speedMax:370},
  {id:44,sequence:[3,1,0,2,1,3,2,3,0,1,0,2,1,3,2,3,0,1,0,2,1,3,2,3,0,1,0,2,1,3,2,3,0,1,0],bpm:119,window:{perfect:23,good:56},targetScore:3507,gap:190,speed0:244,rate:6.91,speedMax:373},
  {id:45,sequence:[2,3,1,0,3,2,0,3,2,3,1,0,3,2,0,3,2,3,1,0,3,2,0,3,2,3,1,0,3,2,0,3,2,3,1],bpm:120,window:{perfect:22,good:56},targetScore:3519,gap:189,speed0:246,rate:7,speedMax:376},
  {id:46,sequence:[0,3,1,2,0,1,2,1,0,2,0,3,0,2,0,3,2,1,0,1,0,3,1,2,0,3,0,1,0,2,0,3,1,0,1,3],bpm:121,window:{perfect:22,good:56},targetScore:3633,gap:188,speed0:247,rate:7.09,speedMax:378},
  {id:47,sequence:[1,2,0,3,1,2,3,2,1,3,1,2,3,0,1,0,3,2,1,2,1,2,0,3,1,0,1,2,1,3,1,2,0,1,2,0],bpm:122,window:{perfect:22,good:56},targetScore:3645,gap:187,speed0:249,rate:7.18,speedMax:381},
  {id:48,sequence:[2,1,3,0,2,1,0,1,2,0,2,1,2,0,2,3,0,1,2,3,2,1,3,0,2,3,2,1,2,0,2,1,3,2,3,0,1],bpm:123,window:{perfect:22,good:55},targetScore:3760,gap:187,speed0:251,rate:7.27,speedMax:383},
  {id:49,sequence:[3,0,2,1,3,2,1,2,3,1,3,0,1,2,3,0,1,2,3,0,3,1,2,1,3,0,3,2,3,1,3,0,2,3,0,1,2],bpm:124,window:{perfect:22,good:55},targetScore:3773,gap:186,speed0:252,rate:7.36,speedMax:386},
  {id:50,sequence:[0,2,3,0,1,2,3,0,1,3,0,2,1,0,1,3,2,0,1,2,0,2,3,0,1,3,0,1,2,3,0,2,3,2,1,3,2,0],bpm:125,window:{perfect:22,good:55},targetScore:3888,gap:185,speed0:254,rate:7.45,speedMax:389},
  {id:51,sequence:[1,3,2,0,3,0,1,2,3,0,1,3,0,1,3,1,0,2,3,2,1,3,2,0,3,1,2,3,0,1,2,3,2,3,0,1,0,2],bpm:127,window:{perfect:22,good:55},targetScore:3902,gap:185,speed0:256,rate:7.55,speedMax:391},
  {id:52,sequence:[2,0,1,3,0,1,2,3,0,2,3,0,3,1,0,2,1,3,0,1,2,0,1,3,0,2,3,0,1,2,3,0,1,2,0,2,1,3,0],bpm:128,window:{perfect:22,good:55},targetScore:4018,gap:184,speed0:258,rate:7.64,speedMax:394},
  {id:53,sequence:[3,1,0,2,1,2,0,2,1,0,3,1,2,3,1,3,0,2,1,2,3,1,0,2,1,3,2,3,1,0,3,1,0,1,2,3,0,2,1],bpm:129,window:{perfect:22,good:55},targetScore:4032,gap:183,speed0:259,rate:7.73,speedMax:397},
  {id:54,sequence:[0,1,3,0,2,1,2,0,2,3,0,1,2,0,2,3,1,0,2,1,0,1,3,0,2,3,0,1,2,3,0,1,3,2,3,0,1,0,2,3],bpm:130,window:{perfect:22,good:54},targetScore:4149,gap:183,speed0:261,rate:7.82,speedMax:399},
  {id:55,sequence:[1,0,2,3,0,3,1,2,0,3,1,0,1,3,0,1,3,2,0,1,2,0,2,3,0,1,2,3,0,3,1,0,2,1,0,1,3,2,0,3],bpm:131,window:{perfect:22,good:54},targetScore:4164,gap:182,speed0:263,rate:7.91,speedMax:402},
  {id:56,sequence:[2,3,1,0,3,0,1,2,3,0,2,3,0,1,3,2,0,1,3,2,3,0,1,0,3,2,3,1,3,0,2,3,1,2,3,2,0,1,3,0,1],bpm:132,window:{perfect:22,good:54},targetScore:4282,gap:181,speed0:264,rate:8,speedMax:404},
  {id:57,sequence:[3,2,0,1,2,1,2,0,2,1,3,2,3,1,2,3,1,0,2,3,0,2,0,1,2,3,0,1,2,1,3,2,0,3,2,3,1,0,2,1,2],bpm:133,window:{perfect:21,good:54},targetScore:4297,gap:180,speed0:266,rate:8.09,speedMax:407},
  {id:58,sequence:[0,3,2,1,0,1,3,1,0,3,0,1,0,1,0,2,3,1,0,1,0,3,2,1,0,2,1,2,0,3,0,1,2,3,0,2,3,1,0,3,2,3],bpm:134,window:{perfect:21,good:54},targetScore:4416,gap:180,speed0:268,rate:8.18,speedMax:410},
  {id:59,sequence:[1,2,3,0,1,2,3,0,1,2,1,2,1,0,1,3,2,0,1,0,1,2,3,0,1,3,0,1,2,3,1,2,3,2,1,3,2,0,1,2,3,2],bpm:135,window:{perfect:21,good:53},targetScore:4431,gap:179,speed0:270,rate:8.27,speedMax:412},
  {id:60,sequence:[2,1,0,3,2,3,1,3,2,1,2,1,2,3,2,0,1,3,2,3,2,1,0,3,2,0,3,0,2,1,2,1,0,1,2,0,1,3,2,1,0,1,0],bpm:136,window:{perfect:21,good:53},targetScore:4552,gap:178,speed0:271,rate:8.36,speedMax:415},
  {id:61,sequence:[3,0,1,2,3,0,1,2,3,0,3,1,3,2,3,1,0,2,3,2,3,0,1,2,3,1,2,3,0,1,3,0,1,0,3,1,0,2,3,0,1,0,1,2],bpm:137,window:{perfect:21,good:53},targetScore:4673,gap:178,speed0:273,rate:8.45,speedMax:418},
  {id:62,sequence:[0,2,1,3,2,3,0,1,2,0,1,2,3,0,2,0,3,1,2,3,0,2,1,3,2,0,1,2,3,0,1,2,1,2,3,0,3,1,2,0,2,3,1,3],bpm:139,window:{perfect:21,good:53},targetScore:4689,gap:177,speed0:275,rate:8.55,speedMax:420},
  {id:63,sequence:[1,3,0,2,3,0,2,0,3,1,2,3,2,3,0,1,2,0,3,0,1,3,0,2,3,1,0,1,3,1,2,3,0,1,3,1,2,0,3,1,3,0,1,2,3],bpm:140,window:{perfect:21,good:53},targetScore:4811,gap:176,speed0:276,rate:8.64,speedMax:423},
  {id:64,sequence:[2,0,3,1,0,1,2,3,0,2,3,0,1,2,0,2,1,3,0,1,2,0,3,1,0,2,3,0,1,2,3,0,3,1,0,2,1,3,0,2,0,1,3,1,0],bpm:141,window:{perfect:21,good:53},targetScore:4827,gap:175,speed0:278,rate:8.73,speedMax:425},
  {id:65,sequence:[3,1,2,0,1,2,0,2,1,3,0,1,0,1,2,3,0,2,1,2,3,1,2,0,1,3,2,3,1,3,0,1,2,3,1,3,0,2,1,3,1,2,3,0,1,3],bpm:142,window:{perfect:21,good:52},targetScore:4951,gap:175,speed0:280,rate:8.82,speedMax:428},
  {id:66,sequence:[0,3,1,0,2,1,2,3,0,3,1,3,0,1,2,3,1,2,0,1,0,3,1,0,2,3,0,2,0,3,0,1,2,3,2,3,1,2,0,3,2,3,1,0,2,3],bpm:143,window:{perfect:21,good:52},targetScore:4967,gap:174,speed0:282,rate:8.91,speedMax:431},
  {id:67,sequence:[1,0,3,2,1,2,3,0,1,0,1,0,1,2,1,0,2,3,1,2,1,0,3,2,1,0,1,3,1,0,1,0,3,0,1,0,2,3,1,0,3,0,1,2,1,0,2],bpm:144,window:{perfect:21,good:52},targetScore:5092,gap:173,speed0:283,rate:9,speedMax:433},
  {id:68,sequence:[2,3,0,1,2,1,2,0,2,3,2,3,2,1,2,3,1,0,2,1,2,3,0,1,2,3,0,1,2,3,2,3,0,3,2,3,1,0,2,3,0,3,1,2,3,0,1],bpm:145,window:{perfect:21,good:52},targetScore:5108,gap:173,speed0:285,rate:9.09,speedMax:436},
  {id:69,sequence:[3,2,1,0,3,0,2,0,3,2,3,2,3,0,3,1,2,0,3,0,1,2,1,0,3,1,0,1,3,2,3,2,1,2,3,1,2,0,3,2,1,2,1,0,3,1,2,3],bpm:146,window:{perfect:21,good:52},targetScore:5234,gap:172,speed0:287,rate:9.18,speedMax:439},
  {id:70,sequence:[0,1,2,0,3,0,1,3,0,1,0,1,0,1,3,2,1,3,0,3,1,2,3,0,3,2,3,0,1,2,0,1,2,3,0,2,1,3,0,1,2,1,2,0,3,2,1,2],bpm:147,window:{perfect:20,good:51},targetScore:5251,gap:171,speed0:288,rate:9.27,speedMax:441},
  {id:71,sequence:[0,2,1,3,2,1,2,3,0,2,3,0,1,2,1,3,2,1,2,3,0,2,3,0,1,2,1,3,2,1,2,3,0,2,3,0,1,2,1,3,2,1,2,3,0,2,3,0,1],bpm:148,window:{perfect:20,good:51},targetScore:5378,gap:171,speed0:290,rate:9.36,speedMax:444},
  {id:72,sequence:[3,1,2,0,1,2,1,0,3,1,0,1,3,1,2,0,1,2,1,0,3,1,0,1,3,1,2,0,1,2,1,0,3,1,0,1,3,1,2,0,1,2,1,0,3,1,0,1,3],bpm:149,window:{perfect:20,good:51},targetScore:5395,gap:170,speed0:292,rate:9.45,speedMax:446},
  {id:73,sequence:[1,3,0,2,3,0,3,2,1,3,2,3,1,3,0,2,3,0,3,2,1,3,2,3,1,3,0,2,3,0,3,2,1,3,2,3,1,3,0,2,3,0,3,2,1,3,2,3,1,3],bpm:151,window:{perfect:20,good:51},targetScore:5523,gap:169,speed0:294,rate:9.55,speedMax:449},
  {id:74,sequence:[2,0,3,1,0,3,0,1,2,0,1,2,3,0,3,1,0,3,0,1,2,0,1,2,3,0,3,1,0,3,0,1,2,0,1,2,3,0,3,1,0,3,0,1,2,0,1,2,3,0],bpm:152,window:{perfect:20,good:51},targetScore:5540,gap:168,speed0:295,rate:9.64,speedMax:452},
  {id:75,sequence:[0,3,2,0,3,2,3,1,0,3,0,1,0,3,2,0,3,2,3,1,0,3,0,1,0,3,2,0,3,2,3,1,0,3,0,1,0,3,2,0,3,2,3,1,0,3,0,1,0,3,2],bpm:153,window:{perfect:20,good:51},targetScore:5669,gap:168,speed0:297,rate:9.73,speedMax:454},
  {id:76,sequence:[1,2,0,3,0,1,0,3,1,2,0,3,1,2,0,3,0,1,0,3,1,2,0,3,1,2,0,3,0,1,0,3,1,2,0,3,1,2,0,3,0,1,0,3,1,2,0,3,1,2,0],bpm:154,window:{perfect:20,good:50},targetScore:5687,gap:167,speed0:299,rate:9.82,speedMax:457},
  {id:77,sequence:[2,1,3,0,3,2,3,0,2,1,3,0,2,1,3,0,3,2,3,0,2,1,3,0,2,1,3,0,3,2,3,0,2,1,3,0,2,1,3,0,3,2,3,0,2,1,3,0,2,1,3,0],bpm:155,window:{perfect:20,good:50},targetScore:5817,gap:166,speed0:301,rate:9.91,speedMax:460},
  {id:78,sequence:[3,0,1,3,0,1,2,3,0,1,3,2,3,0,1,3,0,1,2,3,0,1,3,2,3,0,1,3,0,1,2,3,0,1,3,2,3,0,1,3,0,1,2,3,0,1,3,2,3,0,1,3],bpm:156,window:{perfect:20,good:50},targetScore:5836,gap:166,speed0:302,rate:10,speedMax:462},
  {id:79,sequence:[0,1,3,2,0,3,1,2,0,1,3,2,0,1,3,2,0,3,1,2,0,1,3,2,0,1,3,2,0,3,1,2,0,1,3,2,0,1,3,2,0,3,1,2,0,1,3,2,0,1,3,2,0],bpm:157,window:{perfect:20,good:50},targetScore:5967,gap:165,speed0:304,rate:10.09,speedMax:465},
  {id:80,sequence:[1,0,2,3,1,2,0,3,1,0,2,3,1,0,2,3,1,2,0,3,1,0,2,3,1,0,2,3,1,2,0,3,1,0,2,3,1,0,2,3,1,2,0,3,1,0,2,3,1,0,2,3,1],bpm:158,window:{perfect:20,good:50},targetScore:5985,gap:164,speed0:306,rate:10.18,speedMax:467},
  {id:81,sequence:[2,3,1,0,2,1,3,0,2,3,1,0,2,3,1,0,2,1,3,0,2,3,1,0,2,3,1,0,2,1,3,0,2,3,1,0,2,3,1,0,2,1,3,0,2,3,1,0,2,3,1,0,2,1],bpm:159,window:{perfect:20,good:49},targetScore:6117,gap:163,speed0:307,rate:10.27,speedMax:470},
  {id:82,sequence:[3,2,0,1,3,0,2,1,3,2,0,1,3,2,0,1,3,0,2,1,3,2,0,1,3,2,0,1,3,0,2,1,3,2,0,1,3,2,0,1,3,0,2,1,3,2,0,1,3,2,0,1,3,0,2],bpm:160,window:{perfect:19,good:49},targetScore:6250,gap:163,speed0:309,rate:10.36,speedMax:473},
  {id:83,sequence:[0,2,3,1,0,1,2,3,0,2,1,2,0,2,3,1,0,1,2,3,0,2,1,2,0,2,3,1,0,1,2,3,0,2,1,2,0,2,3,1,0,1,2,3,0,2,1,2,0,2,3,1,0,1,2],bpm:161,window:{perfect:19,good:49},targetScore:6269,gap:162,speed0:311,rate:10.45,speedMax:475},
  {id:84,sequence:[1,3,2,0,1,2,0,2,1,3,0,1,2,3,2,0,1,2,0,2,1,3,0,1,2,3,2,0,1,2,0,2,1,3,0,1,2,3,2,0,1,2,0,2,1,3,0,1,2,3,2,0,1,2,0,2],bpm:163,window:{perfect:19,good:49},targetScore:6403,gap:161,speed0:313,rate:10.55,speedMax:478},
  {id:85,sequence:[2,0,1,3,2,3,0,1,2,0,3,0,2,0,1,3,2,3,0,1,2,0,3,0,2,0,1,3,2,3,0,1,2,0,3,0,2,0,1,3,2,3,0,1,2,0,3,0,2,0,1,3,2,3,0,1],bpm:164,window:{perfect:19,good:49},targetScore:6423,gap:161,speed0:314,rate:10.64,speedMax:481},
  {id:86,sequence:[3,1,0,2,3,0,2,0,3,1,2,3,0,1,0,2,3,0,2,0,3,1,2,3,0,1,0,2,3,0,2,0,3,1,2,3,0,1,0,2,3,0,2,0,3,1,2,3,0,1,0,2,3,0,2,0,3],bpm:165,window:{perfect:19,good:49},targetScore:6558,gap:160,speed0:316,rate:10.73,speedMax:483},
  {id:87,sequence:[0,3,1,2,1,0,2,1,0,3,1,2,0,3,1,2,1,0,2,1,0,3,1,2,0,3,1,2,1,0,2,1,0,3,1,2,0,3,1,2,1,0,2,1,0,3,1,2,0,3,1,2,1,0,2,1,0],bpm:166,window:{perfect:19,good:48},targetScore:6578,gap:159,speed0:318,rate:10.82,speedMax:486},
  {id:88,sequence:[1,2,3,0,2,1,0,3,1,2,1,0,1,2,3,0,2,1,0,3,1,2,1,0,1,2,3,0,2,1,0,3,1,2,1,0,1,2,3,0,2,1,0,3,1,2,1,0,1,2,3,0,2,1,0,3,1,2],bpm:167,window:{perfect:19,good:48},targetScore:6714,gap:158,speed0:319,rate:10.91,speedMax:488},
  {id:89,sequence:[2,1,0,3,1,2,3,0,2,1,2,3,2,1,0,3,1,2,3,0,2,1,2,3,2,1,0,3,1,2,3,0,2,1,2,3,2,1,0,3,1,2,3,0,2,1,2,3,2,1,0,3,1,2,3,0,2,1],bpm:168,window:{perfect:19,good:48},targetScore:6734,gap:158,speed0:321,rate:11,speedMax:491},
  {id:90,sequence:[3,0,2,1,2,3,1,2,3,0,2,1,3,0,2,1,2,3,1,2,3,0,2,1,3,0,2,1,2,3,1,2,3,0,2,1,3,0,2,1,2,3,1,2,3,0,2,1,3,0,2,1,2,3,1,2,3,0,2],bpm:169,window:{perfect:19,good:48},targetScore:6871,gap:157,speed0:323,rate:11.09,speedMax:494},
  {id:91,sequence:[0,1,2,0,1,2,1,3,1,2,3,2,0,3,0,1,0,1,3,0,1,2,1,0,1,2,3,2,1,2,3,1,0,2,3,0,1,2,3,0,1,2,3,0,1,2,3,1,2,1,2,3,0,3,1,3,0,1,0],bpm:170,window:{perfect:19,good:48},targetScore:6892,gap:156,speed0:325,rate:11.18,speedMax:496},
  {id:92,sequence:[3,2,1,2,3,1,2,0,1,2,0,1,3,0,1,2,3,2,3,0,3,1,2,3,0,2,0,1,2,1,0,2,3,0,1,0,3,1,0,1,3,2,0,3,0,1,0,2,1,2,1,0,3,0,2,0,3,2,3,1],bpm:171,window:{perfect:19,good:47},targetScore:7030,gap:156,speed0:326,rate:11.27,speedMax:499},
  {id:93,sequence:[0,2,1,0,2,0,3,1,2,3,2,1,3,1,2,3,0,2,3,0,2,0,3,2,0,3,2,1,0,1,2,3,0,3,1,3,2,0,1,2,0,3,2,3,0,1,2,3,1,2,1,3,2,1,3,1,0,3,0,1],bpm:172,window:{perfect:19,good:47},targetScore:7052,gap:155,speed0:328,rate:11.36,speedMax:502},
  {id:94,sequence:[1,3,0,1,3,1,2,0,3,2,3,0,2,3,0,3,1,3,2,3,0,1,2,3,1,2,3,0,1,2,0,3,1,2,0,2,3,1,0,1,2,3,0,2,3,1,0,3,0,1,0,2,3,0,2,0,1,2,1,0,2],bpm:173,window:{perfect:18,good:47},targetScore:7191,gap:154,speed0:330,rate:11.45,speedMax:504},
  {id:95,sequence:[2,0,3,2,0,2,1,3,0,1,0,3,1,3,0,1,2,0,1,2,0,2,1,0,2,1,0,3,2,3,0,1,2,1,3,1,0,2,3,0,2,1,0,1,2,3,0,1,3,0,3,1,0,3,1,3,2,1,2,3,1],bpm:175,window:{perfect:18,good:47},targetScore:7212,gap:154,speed0:331,rate:11.55,speedMax:507},
  {id:96,sequence:[3,1,2,3,1,3,0,2,1,0,1,2,0,1,2,1,3,1,0,1,2,3,0,1,3,0,1,2,3,0,2,1,3,0,2,0,1,3,2,3,0,1,2,0,1,3,2,1,2,1,2,0,1,2,0,2,3,0,3,2,0,3],bpm:176,window:{perfect:18,good:47},targetScore:7352,gap:153,speed0:333,rate:11.64,speedMax:509},
  {id:97,sequence:[0,3,1,3,0,1,3,2,3,0,2,3,0,3,1,3,0,3,2,3,0,1,3,0,1,0,2,3,1,2,1,3,0,1,2,3,0,1,0,2,1,0,2,0,1,2,1,3,1,3,1,2,0,2,3,2,1,0,3,0,1,2],bpm:177,window:{perfect:18,good:47},targetScore:7374,gap:152,speed0:335,rate:11.73,speedMax:512},
  {id:98,sequence:[1,0,2,1,2,3,0,2,3,1,3,2,1,0,1,3,1,0,1,3,1,3,0,1,0,1,3,2,3,2,0,3,1,2,3,0,1,3,2,3,0,1,3,0,1,2,0,3,0,1,2,3,1,2,0,2,0,1,2,3,1,2,0],bpm:178,window:{perfect:18,good:46},targetScore:7515,gap:151,speed0:337,rate:11.82,speedMax:515},
  {id:99,sequence:[2,3,0,2,3,0,3,1,0,2,1,0,2,3,0,1,2,3,1,2,3,0,3,2,3,2,1,0,3,1,3,0,2,0,1,2,3,0,1,2,3,2,1,2,3,1,3,0,3,1,0,1,2,1,3,1,3,2,3,0,2,1,3],bpm:179,window:{perfect:18,good:46},targetScore:7538,gap:151,speed0:338,rate:11.91,speedMax:517},
  {id:100,sequence:[0,2,3,0,1,3,2,1,0,1,2,3,2,3,0,3,1,2,1,2,0,3,2,3,2,0,1,3,0,1,0,3,0,1,3,1,0,3,0,1,2,0,1,2,3,1,0,3,2,3,0,1,0,1,2,1,2,0,3,0,2,1,0,1],bpm:180,window:{perfect:18,good:46},targetScore:7680,gap:150,speed0:340,rate:12,speedMax:520}
];

/* PRNG ber-seed → chart sama di semua klien multiplayer (cukup kirim seed) */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function sanitizeSequence(seq) {
    const out = seq.slice();
    let wide = 0;
    for (let j = 0; j < out.length; j++) {
        out[j] = ((out[j] % 4) + 4) % 4;
        if (j === 0) continue;
        if (out[j] === out[j - 1]) {
            for (const cand of [(out[j] + 1) % 4, (out[j] + 2) % 4, (out[j] + 3) % 4]) {
                if (cand !== out[j - 1]) { out[j] = cand; break; }
            }
        }
        let d = Math.abs(out[j] - out[j - 1]);
        if (d === 3) {
            wide++;
            if (wide > 2) {
                for (const cand of [1, 2, 0, 3]) {
                    if (cand !== out[j - 1] && Math.abs(cand - out[j - 1]) !== 3) { out[j] = cand; d = Math.abs(cand - out[j - 1]); break; }
                }
                wide = d === 3 ? 1 : 0;
            }
        } else wide = 0;
    }
    return out;
}

function makeChart(seed, n) {
    const rnd = mulberry32(seed);
    const out = [];
    let prev = -1, wide = 0;
    for (let i = 0; i < n; i++) {
        const cand = [];
        for (let l = 0; l < LANES; l++) {
            if (l === prev) continue;
            if (wide >= 2 && prev >= 0 && Math.abs(l - prev) === 3) continue;
            cand.push(l);
        }
        const l = cand[Math.floor(rnd() * cand.length)];
        out.push(l);
        wide = (prev >= 0 && Math.abs(l - prev) === 3) ? wide + 1 : 0;
        prev = l;
    }
    return out;
}

function isSolvableChart(chart, c) {
    if (!chart || chart.length < 1) return false;
    if (c.gap / c.speedMax < MIN_INTERVAL) return false;
    if (((c.window?.good || GOOD) * 2) / c.speedMax < 0.18) return false;
    let wide = 0;
    for (let i = 0; i < chart.length; i++) {
        const l = chart[i];
        if (l < 0 || l >= LANES) return false;
        if (i > 0) {
            const d = Math.abs(l - chart[i - 1]);
            if (d === 0) return false;
            if (d === 3) { wide++; if (wide > 2) return false; }
            else wide = 0;
        }
    }
    return true;
}

function normalizeLevel(raw, levelNum) {
    const sequence = sanitizeSequence(Array.isArray(raw.sequence) ? raw.sequence : []);
    const window = {
        perfect: Math.max(10, Math.min(40, Number(raw.window?.perfect) || PERFECT)),
        good: Math.max(20, Math.min(90, Number(raw.window?.good) || GOOD)),
    };
    if (window.good <= window.perfect) window.good = window.perfect + 20;
    const lvl = {
        id: Number(raw.id) || levelNum,
        levelNum,
        sequence,
        song: sequence.length,
        bpm: Math.max(60, Number(raw.bpm) || 120),
        window,
        targetScore: Math.max(100, Number(raw.targetScore) || sequence.length * 80),
        gap: Math.max(120, Number(raw.gap) || 180),
        speed0: Math.max(120, Number(raw.speed0) || 220),
        rate: Math.max(1, Number(raw.rate) || 6),
        speedMax: Math.max(180, Number(raw.speedMax) || 360),
        endless: !!raw.endless,
    };
    lvl.speedMax = Math.max(lvl.speedMax, lvl.speed0 + 40);
    return lvl;
}

function botMissForLevel(levelNum) {
    const t = Math.max(0, Math.min(1, (levelNum - 1) / 140));
    return 0.16 - t * 0.11; // ~0.16 early, ~0.05 late/endless
}

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_MAX + 1, levelNum | 0);
    const extra = n - CAMPAIGN_MAX;
    const t = Math.min(1, extra / 120);
    const bpm = Math.round(180 + Math.min(60, extra * 0.6));
    const gap = Math.max(132, Math.round(150 - t * 18));
    const speed0 = Math.round(340 + Math.min(120, extra * 1.2));
    const speedMax = Math.round(520 + Math.min(180, extra * 1.8));
    const rate = Math.round((12 + Math.min(6, extra * 0.05)) * 100) / 100;
    const perfect = Math.max(14, 18 - Math.floor(t * 2));
    const good = Math.max(38, 46 - Math.floor(t * 6));
    const song = Math.min(96, 64 + Math.floor(extra / 8));
    const seed = ((n * 1103515245 + 12345) >>> 0);
    let sequence = makeChart(seed, song);
    if (!isSolvableChart(sequence, { gap, speedMax, window: { good } })) sequence = makeChart((seed ^ 0x9e3779b9) >>> 0, song);
    sequence = sanitizeSequence(sequence);
    let maxScore = 0, combo = 0;
    for (let i = 0; i < sequence.length; i++) { combo++; maxScore += 100 + Math.min(40, combo * 4); }
    const targetScore = Math.max(Math.floor(maxScore * 0.55), Math.floor(maxScore * (0.62 + Math.min(0.18, extra * 0.001))));
    return normalizeLevel({ id: n, sequence, bpm, window: { perfect, good }, targetScore, gap, speed0, rate, speedMax, endless: true }, n);
}

function getLevel(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_MAX) return normalizeLevel(LEVELS[n - 1], n);
    return generateEndlessLevel(n);
}

function isLevelSolvable(level) {
    return isSolvableChart(level.sequence, level) && level.targetScore <= level.sequence.length * 140;
}

/* Posisi = fungsi murni dari waktu (kecepatan naik linear lalu capped).
   Deterministik → tidak ada drift integrasi frame, sinkron antar klien. */
function distAt(t, c) {
    if (t <= 0) return 0;
    const tc = (c.speedMax - c.speed0) / c.rate;
    if (t < tc) return c.speed0 * t + 0.5 * c.rate * t * t;
    const dc = c.speed0 * tc + 0.5 * c.rate * tc * tc;
    return dc + c.speedMax * (t - tc);
}

function judge(dist, mult, win) {
    const m = mult || 1, d = Math.abs(dist);
    const w = win || { perfect: PERFECT, good: GOOD };
    if (d <= w.perfect * m) return "perfect";
    if (d <= w.good * m) return "good";
    return "miss";
}

/* ============================ mount ============================ */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* ---- runtime lokal (tidak diserialisasi ke Firebase) ---- */
    let chart = [], tiles = [], currentKey = "";
    let simT = 0, lastT = 0, roundLocalStart = 0, pauseAt = 0, rafId = 0;
    let paused = false, muted = false, newBest = false;
    let helpOpen = false, cheatsOpen = false;
    const cheats = { auto: false, slow: false, wide: false, shield: false, nerf: false };
    clearLegacyProgress();
    let progress = loadProgress();
    saveProgress(progress);
    let best = progress.bestScore || 0;
    let campaignLevelNum = Math.max(1, progress.unlocked || 1);
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("pianoTilesHelpSeen") === "1"; } catch (e) { }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("pianoTilesHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    /* ---- audio synth kecil (tanpa aset) ---- */
    let AC = null;
    function actx() {
        if (!AC) {
            try { AC = new (window.AudioContext || window.webkitAudioContext)(); }
            catch (e) { AC = null; }
        }
        if (AC && AC.state === "suspended") AC.resume();
        return AC;
    }
    function tone(freq, dur, type, vol) {
        const c = actx();
        if (!c || muted) return;
        try {
            const t = c.currentTime;
            const o = c.createOscillator(), g = c.createGain();
            o.type = type || "sine";
            o.frequency.value = freq;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol || 0.22, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g); g.connect(c.destination);
            o.start(t); o.stop(t + dur + 0.05);
        } catch (e) { }
    }

    /* ---- shell (UI kit) ---- */
    createGameShell(root, {
      prefix: "pt-app",
      dataKey: "pt",
      boardClass: "pt-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["step"],
        values: { mode: "VS Bot", score: 0, best: 0 },
        labels: { help: "Bantuan", cheats: "Cheat", pause: "Jeda", restart: "Ulangi", exit: "Keluar" },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="game-status-dot"></i><span data-hud="status">Siap</span></span>' },
        { raw: '<span class="gui-chip" data-hud="combo">COMBO <b data-hud="comboVal">0</b></span>' },
        { raw: '<span class="gui-chip">BALOK <b data-hud="tiles">0</b>/<b data-hud="song">0</b></span>' },
        { raw: '<span class="gui-chip" data-el="oppChip" hidden><span data-el="oppName">Bot</span> <b data-hud="oscore">0</b> &middot; <b data-hud="ostrikes">0</b> miss</span>' },
        { raw: '<span class="gui-chip pt-legend" data-el="legend" hidden><span><i data-el="swMe"></i>Kamu</span><span><i data-el="swOp"></i><span data-el="opName">Bot</span></span></span>' },
      ],
      controls: [
        { label: "Suara", icon: "volume1", attrs: ' data-mute aria-label="Suara" title="Suara (M)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const prog = mk("div", { class: "pt-prog" }, board);
          mk("i", { "data-el": "prog" }, prog);
          const svg = mk("svg", { class: "pt-svg", viewBox: "0 0 320 480", preserveAspectRatio: "xMidYMid meet", "data-el": "svg", "aria-label": "Lajur Piano Tiles" }, board);
          mk("g", { "data-el": "lanes" }, svg);
          mk("rect", { class: "pt-zone", x: 0, y: 360, width: 320, height: 118, "pointer-events": "none" }, svg);
          mk("line", { class: "pt-line", x1: 0, y1: 415, x2: 320, y2: 415, "pointer-events": "none" }, svg);
          mk("g", { "data-el": "tiles", "pointer-events": "none" }, svg);
          mk("g", { "data-el": "strikes", transform: "translate(16,18)", "pointer-events": "none" }, svg);
          mk("text", { class: "pt-judge", "data-el": "judge", x: 160, y: 252, "pointer-events": "none" }, svg);
          mk("text", { class: "pt-toast", "data-el": "toast", x: 160, y: 150, "pointer-events": "none" }, svg);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Piano Tiles",
          body: '<div data-el="startLocal"><p>Ketuk balok tepat di garis nada. Selesaikan 100 level campaign handcrafted, lalu lanjut endless dari level 101+.</p>'
            + '<label data-el="rowMode">Mode<select data-el="selMode"><option value="bot" selected>VS Bot</option><option value="solo">Solo</option></select></label>'
            + '<div class="gui-row" style="gap:8px;align-items:center;justify-content:space-between"><button type="button" class="gui-btn" data-act="lvl-prev" aria-label="Level sebelumnya">◀</button><div style="text-align:center;flex:1"><div style="font-weight:700" data-el="lvlLabel">Level 1</div><div style="font-size:12px;opacity:.75" data-el="lvlInfo">Target 0 • 0 not</div></div><button type="button" class="gui-btn" data-act="lvl-next" aria-label="Level berikutnya">▶</button></div></div>'
            + '<p data-el="startWait" hidden>Menunggu host memulai permainan…</p>',
          primary: "Mulai", primaryAction: "start",
          actions: [{ label: "Bantuan", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-el="ovTitle"></span>',
          body: '<p data-el="ovReason"></p><div data-el="ovStats"></div><p data-el="ovBadge" hidden>Cheat aktif — rekor tidak disimpan.</p><p data-el="ovBest"></p><p data-el="ovWait" hidden>Host dapat memulai ulang.</p>',
          primary: "Main lagi", primaryAction: "restart", primaryAttrs: ' data-el="btnAgain"',
          actions: [{ label: "Menu", attrs: ' data-act="menu" data-el="btnMenu"' }],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "auto", label: "Auto-play (balokmu diketuk sempurna)" },
            { key: "cheat", value: "slow", label: "Slow-motion (0,6x)" },
            { key: "cheat", value: "wide", label: "Zona penilaian lebar (1,8x)" },
            { key: "cheat", value: "shield", label: "Anti-miss (miss tidak menambah strike)" },
            { key: "cheat", value: "nerf", label: "Bot kacau (50% gagal)", attrs: ' data-el="nerfRow"' },
          ],
          cardActions: [
            { key: "act", value: "forcewin", label: "Menang instan", attrs: ' data-el="btnWin"' },
          ],
        },
        help: {
          title: "Cara bermain",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Tujuan", paragraphs: ["Ketuk balok milikmu saat pusatnya melewati garis ungu. Solo: selesaikan lagu dengan akurasi minimal 70%. Tiga miss mengakhiri lagu."] },
            { title: "Kontrol", paragraphs: ["Keyboard D F J K, klik lajur, atau tombol di bawah papan. Spasi mulai/jeda, P jeda, R ulang, M suara, C cheat, H bantuan."] },
            { title: "Penilaian", paragraphs: ["PERFECT (maksimal 24px dari garis): 100 + bonus combo. GOOD (maksimal 60px): 60 + bonus combo. Di luar itu atau lajur kosong: MISS."] },
            { title: "Mode", paragraphs: ["Solo: semua balok milikmu. VS Bot dan Online: balok bergantian milik dua pemain; koin menentukan siapa mendapat balok pertama dan posisi P1/P2 diacak tiap ronde. Hanya ketuk balok bergaris ungu."] },
            { title: "Cheat", paragraphs: ["Hanya mode lokal. Saat cheat aktif, rekor tidak disimpan."] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "pt-pad" }, padEl);
          ["D", "F", "J", "K"].forEach((key, i) => {
            const btn = mk("button", { type: "button", class: "pt-key", "data-lane": i, "aria-label": "Lajur " + (i + 1) + " (" + key + ")" }, pad);
            mk("b", { text: key }, btn);
            mk("i", {}, btn);
          });
        },
      },
    });

    /* Alias kit: tombol standar memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    /* ---- refs ---- */
    const $ = (s) => root.querySelector(s);
    const lanesG = $('[data-el="lanes"]'), tilesG = $('[data-el="tiles"]'), strikesG = $('[data-el="strikes"]');
    const judgeEl = $('[data-el="judge"]'), toastEl = $('[data-el="toast"]'), progEl = $('[data-el="prog"]');
    const statusEl = $('[data-hud="status"]'), modeChip = $('[data-hud="mode"]');
    const hud = {
        score: $('[data-hud="score"]'), combo: $('[data-hud="comboVal"]'), tiles: $('[data-hud="tiles"]'),
        song: $('[data-hud="song"]'), best: $('[data-hud="best"]'),
        oscore: $('[data-hud="oscore"]'), ostrikes: $('[data-hud="ostrikes"]'),
    };
    const ovs = {
        start: $('[data-ov="start"]'), over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]'),
    };
    const selMode = $('[data-el="selMode"]');
    const lvlLabel = $('[data-el="lvlLabel"]'), lvlInfo = $('[data-el="lvlInfo"]');
    const btnRestart = $('[data-restart]'), btnPause = $('[data-pause]'), btnCheat = $('[data-cheats]');
    const btnMute = $('[data-mute]');
    let pauseIconState = "pause", muteIconState = "volume1";
    const oppChip = $('[data-el="oppChip"]'), oppName = $('[data-el="oppName"]'), legend = $('[data-el="legend"]');
    const opName = $('[data-el="opName"]'), nerfRow = $('[data-el="nerfRow"]'), btnWin = $('[data-el="btnWin"]');
    const startLocal = $('[data-el="startLocal"]'), startWait = $('[data-el="startWait"]'), rowMode = $('[data-el="rowMode"]');
    const ovTitle = $('[data-el="ovTitle"]'), ovReason = $('[data-el="ovReason"]'), ovStats = $('[data-el="ovStats"]'),
        ovBadge = $('[data-el="ovBadge"]'), ovBest = $('[data-el="ovBest"]'),
        btnAgain = $('[data-el="btnAgain"]'), btnMenu = $('[data-el="btnMenu"]'), ovWait = $('[data-el="ovWait"]');

    /* ---- helper state ---- */
    const mkPlayer = (name) => ({ name, score: 0, combo: 0, maxCombo: 0, hits: 0, perfect: 0, good: 0, misses: 0, strikes: 0 });
    const anyCheat = () => !online && Object.values(cheats).some(Boolean);
    const cfg = () => ({ song: state.song, gap: state.gap, speed0: state.speed0, rate: state.rate, speedMax: state.speedMax });
    const mySlot = () => (online && state ? (room.isHost ? state.hostSlot : 1 - state.hostSlot) : 0);
    const ownerOf = (i) => (state.modeKey === "solo" ? 0 : (state.first + i) % 2);
    const colorOf = (slot) => COLORS[slot];

    function idleState() {
        const lvl = getLevel(campaignLevelNum);
        return {
            roundId: "idle", status: "idle", modeKey: online ? "duet" : "bot",
            levelNum: campaignLevelNum, difficulty: "campaign",
            seed: 0, song: lvl.song, gap: lvl.gap, speed0: lvl.speed0, rate: lvl.rate, speedMax: lvl.speedMax,
            bpm: lvl.bpm, window: lvl.window, targetScore: lvl.targetScore, endless: lvl.endless,
            first: 0, hostSlot: 0, startAt: 0, resolved: 0, results: {},
            winner: null, striker: -1, endReason: null, cheated: false,
            players: [mkPlayer(""), mkPlayer("")],
        };
    }
    function namePlayers(s) {
        const me = online ? (room.isHost ? s.hostSlot : 1 - s.hostSlot) : 0;
        s.players[me].name = playerName || "Kamu";
        s.players[1 - me].name = online ? "Lawan" : (s.modeKey === "bot" ? "Bot" : "—");
    }
    function ownedCount(slot) {
        if (state.modeKey === "solo") return slot === 0 ? state.song : 0;
        let n = 0;
        for (let i = 0; i < state.song; i++) if (ownerOf(i) === slot) n++;
        return n;
    }

    /* ---- rendering ---- */
    function renderLanes() {
        let h = "";
        for (let l = 0; l < LANES; l++)
            h += `<rect class="pt-lane" data-lane="${l}" x="${l * LANE_W}" y="0" width="${LANE_W}" height="${BOARD_H}"/>`;
        lanesG.innerHTML = h;
    }
    function renderTiles() {
        if (!state) { tilesG.innerHTML = ""; return; }
        let h = "";
        const me = mySlot();
        for (const t of tiles) {
            if (t.done === "gone") continue;
            const x = t.lane * LANE_W + 6, w = LANE_W - 12, ht = TILE_H - 6, y = t.y.toFixed(1);
            if (t.done === "hit") {
                if (t.y > BOARD_H + 10) continue;
                h += `<rect class="pt-tile hit" x="${x}" y="${y}" width="${w}" height="${ht}" rx="10"/>`;
            } else {
                h += `<rect class="pt-tile${t.owner === me ? " mine" : ""}" x="${x}" y="${y}" width="${w}" height="${ht}" rx="10" fill="${colorOf(t.owner)}"/>`;
            }
        }
        tilesG.innerHTML = h;
    }
    function renderStrikes() {
        const s = state ? state.players[mySlot()].strikes : 0;
        let h = "";
        for (let i = 0; i < STRIKES; i++)
            h += `<circle cx="${i * 20}" cy="0" r="6" fill="${i < s ? "#ef4444" : "#e5e7eb"}"/>`;
        strikesG.innerHTML = h;
    }
    function flashJudge(txt, color) {
        judgeEl.textContent = txt;
        judgeEl.setAttribute("fill", color);
        judgeEl.classList.remove("show");
        void judgeEl.getBoundingClientRect();
        judgeEl.classList.add("show");
    }
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.remove("show");
        void toastEl.getBoundingClientRect();
        toastEl.classList.add("show");
    }
    function missFx() { flashJudge("MISS", "#ef4444"); tone(110, 0.16, "sawtooth", 0.12); }

    function renderHud() {
        const me = mySlot();
        const p = state ? state.players[me] : null;
        const o = state ? state.players[1 - me] : null;
        hud.score.textContent = String(p ? p.score : 0);
        hud.combo.textContent = String(p ? p.combo : 0);
        hud.tiles.textContent = String(state ? state.resolved : 0);
        hud.song.textContent = String(state ? state.song : 0);
        hud.best.textContent = String(best);
        hud.oscore.textContent = String(o ? o.score : 0);
        hud.ostrikes.textContent = String(o ? o.strikes : 0);
        progEl.style.width = state && state.song ? ((state.resolved / state.song) * 100).toFixed(1) + "%" : "0";
        const mk = state ? state.modeKey : "bot";
        const lvlText = state && state.levelNum ? (state.levelNum > CAMPAIGN_MAX ? `Endless ${state.levelNum}` : `L${state.levelNum}`) : `L${campaignLevelNum}`;
        modeChip.textContent = (mk === "solo" ? "Solo" : mk === "bot" ? "VS Bot" : `Online · P${me + 1}`) + " • " + lvlText;
        statusEl.textContent = !state || state.status === "idle"
            ? (online && !room.isHost ? "Menunggu" : "Siap")
            : state.status === "playing" ? (paused ? "Jeda" : "Bermain") : "Selesai";
        const duel = mk !== "solo";
        oppChip.hidden = !duel; legend.hidden = !duel;
        if (duel && o) { oppName.textContent = o.name; opName.textContent = o.name; }
        root.style.setProperty("--me", colorOf(me));
        root.style.setProperty("--op", colorOf(1 - me));
    }

    function renderStartLevel() {
        if (!lvlLabel || !lvlInfo) return;
        const n = Math.max(1, campaignLevelNum || 1);
        const lvl = getLevel(n);
        const endless = n > CAMPAIGN_MAX;
        lvlLabel.textContent = endless ? `Endless ${n}` : `Level ${n} / ${CAMPAIGN_MAX}`;
        lvlInfo.textContent = `Target ${lvl.targetScore} • ${lvl.song} not • ${lvl.bpm} BPM`;
    }

    function renderOverlays() {
        let name = null;
        if (!state || state.status === "idle") name = "start";
        else if (state.status === "finished") name = "over";
        else if (paused && !online) name = "pause";
        for (const k of ["start", "over", "pause"]) ovs[k].hidden = k !== name || cheatsOpen || helpOpen;
        ovs.cheat.hidden = !cheatsOpen || helpOpen;
        ovs.help.hidden = !helpOpen;
    }

    function renderOverContent() {
        if (!state || state.status !== "finished") return;
        const mk = state.modeKey, me = mySlot(), w = state.winner;
        const lvlN = state.levelNum || 1;
        const cleared = (mk === "solo" && w === 0) || (mk !== "solo" && w === me);
        ovTitle.textContent = mk === "solo"
            ? (w === 0 ? `Level ${lvlN} selesai! 🎉` : `Level ${lvlN} gagal`)
            : w === -1 ? "Seri 🤝" : w === me ? `Kamu menang! 🎉` : `${state.players[w].name} menang`;
        const target = state.targetScore || 0;
        const p0 = state.players[0];
        ovReason.textContent = state.endReason === "strikes"
            ? `${state.players[state.striker].name} kehabisan nyawa (3 miss). Target ${target}.`
            : state.endReason === "cheat" ? "Cheat: menang instan."
                : mk === "solo"
                    ? `Skor ${p0.score}/${target} • Akurasi ${Math.round((p0.hits / state.song) * 100)}%.`
                    : `Semua balok selesai — skor tertinggi menang. Target ${target}.`;
        const slots = mk === "solo" ? [0] : [0, 1];
        let h = `<table class="pt-stats-table"><tr><th></th>${slots.map((s) => `<th>${state.players[s].name}</th>`).join("")}</tr>`;
        const rows = [
            ["Skor", (p) => p.score], ["Target", () => target], ["Perfect", (p) => p.perfect], ["Good", (p) => p.good],
            ["Miss", (p) => p.misses], ["Combo maks", (p) => p.maxCombo],
            ["Akurasi", (p, s) => { const n = ownedCount(s); return n ? Math.round((p.hits / n) * 100) + "%" : "—"; }],
        ];
        for (const [label, fn] of rows)
            h += `<tr><td>${label}</td>${slots.map((s) => `<td>${fn(state.players[s], s)}</td>`).join("")}</tr>`;
        ovStats.innerHTML = h + "</table>";
        ovBadge.hidden = !state.cheated;
        const lvlStatus = lvlN > CAMPAIGN_MAX ? `Endless ${lvlN}` : `Level ${lvlN}/${CAMPAIGN_MAX}`;
        ovBest.textContent = online ? lvlStatus : `${lvlStatus} • Rekor: ${best}${newBest ? " (baru! 🎉)" : ""}`;
        if (btnAgain) { const lbl = btnAgain.querySelector(".gui-btn-label"); (lbl || btnAgain).textContent = cleared ? "Level Berikutnya" : "Coba Lagi"; }
    }

    function renderControls() {
        const guest = online && !room.isHost;
        btnRestart.hidden = guest; btnPause.hidden = online; btnCheat.hidden = online;
        const pauseLabel = btnPause.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = paused ? "Lanjut" : "Jeda";
        btnPause.setAttribute("aria-label", paused ? "Lanjutkan" : "Jeda");
        btnPause.setAttribute("title", paused ? "Lanjutkan (P)" : "Jeda (P)");
        const pauseIcon = paused ? "play" : "pause";
        if (pauseIcon !== pauseIconState) {
            pauseIconState = pauseIcon;
            const svg = btnPause.querySelector("svg");
            if (svg) svg.replaceWith(iconSVG(pauseIcon, { size: 14 }));
        }
        const muteLabel = btnMute.querySelector(".gui-btn-label");
        if (muteLabel) muteLabel.textContent = muted ? "Bisu" : "Suara";
        btnMute.setAttribute("aria-label", muted ? "Nyalakan suara" : "Matikan suara");
        const muteIcon = muted ? "volumeX" : "volume1";
        if (muteIcon !== muteIconState) {
            muteIconState = muteIcon;
            const svg = btnMute.querySelector("svg");
            if (svg) svg.replaceWith(iconSVG(muteIcon, { size: 14 }));
        }
        rowMode.hidden = online;
        startLocal.hidden = guest; startWait.hidden = !guest;
        btnAgain.hidden = guest; btnMenu.hidden = online; ovWait.hidden = !guest;
        nerfRow.hidden = !state || state.modeKey !== "bot";
        btnWin.disabled = online || !state || state.status !== "playing";
        for (const c of root.querySelectorAll("[data-cheat]")) {
            const on = Boolean(cheats[c.dataset.cheat]);
            c.classList.toggle("on", on);
            const em = c.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }

    function render() {
        if (destroyed) return;
        syncRound();
        if (state) for (const k in state.results) {
            const t = tiles[k];
            if (t) t.done = state.results[k].j === "miss" ? "gone" : "hit";
        }
        renderHud(); renderStrikes(); renderTiles(); renderOverlays(); renderOverContent(); renderStartLevel(); renderControls();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---- sinkronisasi ronde (chart dibangun dari seed, bukan dikirim) ---- */
    function syncRound() {
        if (!state || state.status !== "playing" || state.roundId === currentKey) return;
        currentKey = state.roundId;
        const lvl = getLevel(state.levelNum || 1);
        chart = Array.isArray(state.sequence) && state.sequence.length ? state.sequence.slice() : lvl.sequence.slice();
        const bc = botMissForLevel(state.levelNum || 1);
        tiles = chart.map((lane, i) => ({
            i, lane, owner: ownerOf(i), y: -state.gap * (i + 1), done: null,
            botOffset: Math.random() * 46 - 20,
            botSkip: Math.random() < (cheats.nerf ? 0.5 : bc),
            botTried: false, autoTried: false,
        }));
        roundLocalStart = Date.now(); simT = 0; lastT = 0; pauseAt = 0; paused = false; newBest = false;
        const lvlLabel = state.levelNum > CAMPAIGN_MAX ? `Endless ${state.levelNum}` : `Level ${state.levelNum}`;
        toast(state.modeKey === "solo" ? `🎵 ${lvlLabel}` : state.first === mySlot() ? `🪙 Kamu duluan! ${lvlLabel}` : `🪙 ${state.players[state.first].name} duluan! ${lvlLabel}`);
        kick();
    }

    /* ---- alur permainan ---- */
    function startRound(levelNum, mk) {
        const n = Math.max(1, Number(levelNum) || campaignLevelNum || 1);
        if (online) mk = "duet";
        if (mk !== "solo" && mk !== "bot") mk = online ? "duet" : "bot";
        const lvl = getLevel(n);
        campaignLevelNum = n;
        state = {
            roundId: lvl.id + "-" + Date.now(), status: "playing", modeKey: mk, difficulty: "campaign",
            levelNum: n, endless: n > CAMPAIGN_MAX,
            seed: ((n * 1103515245 + 12345) >>> 0),
            sequence: lvl.sequence.slice(),
            song: lvl.song, gap: lvl.gap, speed0: lvl.speed0, rate: lvl.rate, speedMax: lvl.speedMax,
            bpm: lvl.bpm, window: { ...lvl.window }, targetScore: lvl.targetScore,
            first: Math.random() < 0.5 ? 0 : 1,                    // 🪙 koin: siapa dapat balok pertama
            hostSlot: online ? (Math.random() < 0.5 ? 0 : 1) : 0,  // 🎲 posisi P1/P2 diacak tiap ronde
            startAt: Date.now(), resolved: 0, results: {},
            winner: null, striker: -1, endReason: null, cheated: anyCheat(),
            players: [mkPlayer(""), mkPlayer("")],
        };
        namePlayers(state);
        paused = false; pauseAt = 0; cheatsOpen = false;
        publish();
    }

    function saveCampaignResult() {
        if (online || !state || state.cheated) return;
        const me = mySlot();
        const s = state.players[me].score;
        if (s > best) { best = s; newBest = true; }
        if (s > (progress.bestScore || 0)) progress.bestScore = s;
        const wonSolo = state.modeKey === "solo" && state.winner === 0;
        const wonDuel = state.modeKey !== "solo" && state.winner === me;
        const cleared = wonSolo || wonDuel;
        if (cleared && state.levelNum >= (progress.bestLevel || 0)) progress.bestLevel = state.levelNum;
        if (cleared && state.levelNum >= (progress.unlocked || 1)) progress.unlocked = Math.min(CAMPAIGN_MAX + 9999, state.levelNum + 1);
        if (cleared) campaignLevelNum = Math.max(campaignLevelNum, Math.min(CAMPAIGN_MAX + 9999, state.levelNum + 1));
        saveProgress(progress);
    }

    function computeFinish(reason, striker) {
        state.status = "finished";
        state.endReason = reason; state.striker = striker;
        if (reason === "cheat") state.winner = mySlot();
        else if (state.modeKey === "solo") {
            const p = state.players[0];
            const acc = state.song ? p.hits / state.song : 0;
            const reached = p.score >= (state.targetScore || 0);
            state.winner = reason === "complete" && (reached || acc >= WIN_ACC) ? 0 : -1;
        } else if (reason === "strikes") state.winner = 1 - striker;
        else {
            const a = state.players[0].score, b = state.players[1].score;
            state.winner = a === b ? -1 : a > b ? 0 : 1;
        }
        saveCampaignResult();
    }

    /* ---- aksi kanonik (host = wasit) ---- */
    function applyAction(a, actor) {
        if (destroyed || !state || !a) return;
        if (a.t === "res") {
            if (state.status !== "playing") return;
            const idx = a.idx | 0;
            if (idx < 0 || idx >= state.song) return;
            if (ownerOf(idx) !== actor) return;          // hanya boleh ketuk balok sendiri
            if (state.results[idx]) return;              // tidak boleh resolve dua kali
            if (a.j !== "perfect" && a.j !== "good" && a.j !== "miss") return;
            const pl = state.players[actor];
            state.results[idx] = { p: actor, j: a.j };
            state.resolved++;
            const shield = cheats.shield && !online && actor === mySlot();
            if (a.j === "miss") {
                pl.misses++; pl.combo = 0;
                if (!shield) pl.strikes++;
            } else {
                pl.hits++; pl.combo++; pl.maxCombo = Math.max(pl.maxCombo, pl.combo);
                if (a.j === "perfect") { pl.perfect++; pl.score += 100 + Math.min(40, pl.combo * 4); }
                else { pl.good++; pl.score += 60 + Math.min(20, pl.combo * 2); }
            }
            if (pl.strikes >= STRIKES) { computeFinish("strikes", actor); publish(); return; }
            if (state.resolved >= state.song) { computeFinish("complete", -1); publish(); return; }
            publish();
        } else if (a.t === "bad") {
            if (state.status !== "playing") return;
            const pl = state.players[actor];
            if (!pl) return;
            pl.combo = 0;
            if (!(cheats.shield && !online && actor === mySlot())) pl.strikes++;
            if (pl.strikes >= STRIKES) computeFinish("strikes", actor);
            publish();
        } else if (a.t === "restart") {
            if (online && !room.isHost) return;
            const n = Math.max(1, Number(a.levelNum) || campaignLevelNum || 1);
            startRound(n, a.mk);
        } else if (a.t === "forcewin") {
            if (online || state.status !== "playing") return;
            state.cheated = true;
            computeFinish("cheat", -1);
            publish();
        } else if (a.t === "menu") {
            if (online) return;
            state = idleState(); namePlayers(state);
            currentKey = ""; tiles = []; chart = []; paused = false; pauseAt = 0; cheatsOpen = false;
            render();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySlot());
    }
    function routeAs(action, actor) {
        if (online) submitAction(action);
        else applyAction(action, actor);
    }

    /* ---- input pemain & bot ---- */
    function performTap(lane, actor) {
        if (!state || state.status !== "playing") return;
        if (!online && paused) return;
        let bestT = null;
        for (const t of tiles) {
            if (t.done || t.lane !== lane || t.owner !== actor) continue;
            const c = t.y + TILE_H / 2;
            if (c >= ZONE_TOP - 20 && c <= ZONE_BOT + 6) {
                if (!bestT || t.y > bestT.y) bestT = t; // balok paling dekat garis (fix bug pemilihan lama)
            }
        }
        if (!bestT) { wrongTap(actor); return; }
        const wide = cheats.wide && !online && actor === mySlot() ? 1.8 : 1;
        const res = judge(bestT.y + TILE_H / 2 - ZONE_CENTER, wide, state.window);
        if (res === "miss") { wrongTap(actor); return; }
        bestT.done = "hit";
        if (actor === mySlot()) {
            flashJudge(res === "perfect" ? "PERFECT" : "GOOD", res === "perfect" ? "#7c3aed" : "#0d9488");
            tone(LANE_FREQ[lane], 0.22, "triangle", 0.22);
            if (res === "perfect") tone(LANE_FREQ[lane] * 2, 0.18, "sine", 0.1);
        } else {
            tone(LANE_FREQ[lane], 0.18, "triangle", 0.08);
        }
        routeAs({ t: "res", idx: bestT.i, j: res }, actor);
    }
    function wrongTap(actor) {
        if (actor === mySlot()) missFx();
        routeAs({ t: "bad" }, actor);
    }

    /* ---- loop (satu RAF, posisi murni dari waktu) ---- */
    function kick() {
        if (!rafId && state && state.status === "playing") rafId = requestAnimationFrame(loop);
    }
    function loop(now) {
        rafId = 0;
        if (destroyed || !state || state.status !== "playing") return;
        if (!lastT) lastT = now;
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;
        if (online) simT = (Date.now() - roundLocalStart) / 1000;
        else if (!paused) simT += dt * (cheats.slow ? 0.6 : 1);
        const c = cfg();
        for (const t of tiles) t.y = -state.gap * (t.i + 1) + distAt(simT, c);

        if (!paused || online) {
            const me = mySlot();
            const botOn = !online && state.modeKey === "bot";
            for (const t of tiles) {
                if (t.done) continue;
                const center = t.y + TILE_H / 2;
                if (cheats.auto && !online && t.owner === me && !t.autoTried && center >= ZONE_CENTER - 4) {
                    t.autoTried = true; performTap(t.lane, me);
                }
                if (botOn && t.owner === 1 && !t.botTried && center >= ZONE_CENTER + t.botOffset) {
                    t.botTried = true;
                    if (!t.botSkip) performTap(t.lane, 1);
                }
            }
            const missLine = ZONE_CENTER + ((state.window && state.window.good) || GOOD) + 8;
            for (const t of tiles) {
                if (t.done) continue;
                const center = t.y + TILE_H / 2;
                if (center <= missLine) continue;
                if (!online) {
                    t.done = "gone";
                    if (t.owner === me) missFx();
                    applyAction({ t: "res", idx: t.i, j: "miss" }, t.owner);
                } else if (t.owner === me) {
                    t.done = "gone"; missFx();
                    submitAction({ t: "res", idx: t.i, j: "miss" });
                } else if (room.isHost && center > missLine + 90) {
                    // fallback host: lawan telat/disconnect → tetap miss agar lagu tidak macet
                    t.done = "gone";
                    applyAction({ t: "res", idx: t.i, j: "miss" }, t.owner);
                }
                if (state.status !== "playing") break;
            }
        }
        renderTiles();
        if (state.status === "playing") rafId = requestAnimationFrame(loop);
    }

    function setPaused(on) {
        if (online || !state || state.status !== "playing") return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            pauseAt = Date.now();
            paused = true;
        } else {
            if (pauseAt) {
                const moved = Date.now() - pauseAt;
                roundLocalStart += moved;      // geser anchor waktu agar tidak loncat saat resume
                state.startAt += moved;
                pauseAt = 0;
            }
            paused = false;
        }
        lastT = 0;
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function toggleMute() { muted = !muted; render(); }
    function restartRound() {
        if (online && !room.isHost) return;
        helpOpen = false; cheatsOpen = false;
        let n = state && state.levelNum ? state.levelNum : campaignLevelNum;
        if (state && state.status === "finished") {
            const me = mySlot();
            const cleared = (state.modeKey === "solo" && state.winner === 0) || (state.modeKey !== "solo" && state.winner === me);
            if (cleared) n = Math.min(CAMPAIGN_MAX + 9999, n + 1);
        }
        campaignLevelNum = n;
        startRound(n, state ? state.modeKey : online ? "duet" : "bot");
    }

    /* ---- events ---- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused();
            return;
        }
        if (t.closest("[data-restart]")) { restartRound(); return; }
        if (t.closest("[data-mute]")) { toggleMute(); return; }
        actx();
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { setCheat(cheatBtn.dataset.cheat, !cheats[cheatBtn.dataset.cheat]); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "start") {
            if (online && !room.isHost) return;
            startRound(campaignLevelNum, online ? "duet" : selMode.value);
        } else if (a === "lvl-prev") {
            campaignLevelNum = Math.max(1, (campaignLevelNum || 1) - 1);
            renderStartLevel();
        } else if (a === "lvl-next") {
            const maxNext = Math.max(1, progress.unlocked || 1);
            campaignLevelNum = Math.min(maxNext, (campaignLevelNum || 1) + 1);
            renderStartLevel();
        } else if (a === "restart") restartRound();
        else if (a === "menu") applyAction({ t: "menu" }, mySlot());
        else if (a === "resume") setPaused(false);
        else if (a === "help") toggleHelp(true);
        else if (a === "forcewin") {
            applyAction({ t: "forcewin" }, mySlot());
            cheatsOpen = false; render();
        }
    }

    function handlePointer(event) {
        actx();
        const el = event.target.closest ? event.target.closest("[data-lane]") : null;
        if (!el) return;
        event.preventDefault();
        performTap(Number(el.dataset.lane), mySlot());
    }

    function setCheat(key, value) {
        cheats[key] = Boolean(value);
        if (anyCheat() && state) state.cheated = true;
        if (key === "nerf" && state && state.status === "playing") {
            const bc = botMissForLevel(state.levelNum || 1);
            for (const t of tiles)
                if (t.owner === 1 && !t.botTried) t.botSkip = Math.random() < (cheats.nerf ? 0.5 : bc);
        }
        render();
    }
    function handleChange(event) {
        const c = event.target.closest ? event.target.closest("[data-cheat]") : null;
        if (c) setCheat(c.dataset.cheat, c.checked);
    }

    function handleKey(e) {
        if (destroyed) return;
        const tag = ((e.target && e.target.tagName) || "").toLowerCase();
        if (tag === "input" || tag === "select" || tag === "textarea") return;
        const k = (e.key || "").toLowerCase();
        const c = e.code || (k.length === 1 ? "Key" + k.toUpperCase() : "");
        // prioritas: help → cheats → pause/Escape → aksi game
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (c === "Escape" || c === "KeyP" || c === "Enter") toggleHelp(false);
            e.preventDefault(); return;
        }
        if (c === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (c === "Escape" || c === "KeyP" || c === "Enter") toggleCheats(false);
            e.preventDefault(); return;
        }
        if (c === "KeyP" || c === "Escape") { setPaused(); e.preventDefault(); return; }
        if (c === "KeyR") { restartRound(); e.preventDefault(); return; }
        if (c === "KeyM") { toggleMute(); e.preventDefault(); return; }
        if (k in KEYS) {
            if (e.repeat) return;
            e.preventDefault(); actx();
            performTap(KEYS[k], mySlot());
            return;
        }
        if (c === "Space" || k === " ") {
            e.preventDefault(); actx();
            const guest = online && !room.isHost;
            if (!state || state.status === "idle") {
                if (!guest) startRound(campaignLevelNum, online ? "duet" : selMode.value);
            } else if (state.status === "finished") {
                if (!guest) startRound(state.difficulty, state.modeKey);
            } else setPaused();
            return;
        }
        if (c === "Enter") {
            const guest = online && !room.isHost;
            if (!state || state.status === "idle") {
                if (!guest) startRound(campaignLevelNum, online ? "duet" : selMode.value);
            } else if (state.status === "finished") {
                if (!guest) startRound(state.difficulty, state.modeKey);
            } else if (paused) setPaused(false);
            e.preventDefault();
        }
    }

    function handleVis() {
        if (document.hidden && !online && state && state.status === "playing" && !paused) {
            setPaused(true); // auto-jeda saat tab ditinggal (mode lokal)
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", handlePointer);
    root.addEventListener("change", handleChange);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("visibilitychange", handleVis);

    /* ---- wiring online / lokal (sesuai kontrak template) ---- */
    const subs = [];
    const keep = (u) => { if (typeof u === "function") subs.push(u); };
    if (online) {
        keep(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = idleState(); namePlayers(state);
            publish();
            // slot guest = kebalikan slot host (posisi diacak tiap ronde)
            keep(room.onAction((action) => applyAction(action, state ? 1 - state.hostSlot : 1)));
        } else {
            keep(room.onState((nextState) => { if (!nextState) return; state = nextState; render(); }));
        }
    } else {
        state = idleState(); namePlayers(state);
    }

    renderLanes();
    render();

    return {
        destroy() {
            destroyed = true;
            if (rafId) cancelAnimationFrame(rafId);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", handlePointer);
            root.removeEventListener("change", handleChange);
            document.removeEventListener("keydown", handleKey);
            document.removeEventListener("visibilitychange", handleVis);
            for (const u of subs) { try { u(); } catch (e) { } }
            if (AC) { try { AC.close(); } catch (e) { } AC = null; }
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}