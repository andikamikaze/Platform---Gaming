/* ==== GAME: stack-tower.js ==== */
/*
  Stack Tower — versi template baru (META + mount).
  - Mode AI  : vs Bot, siapa jalan duluan diacak (coin toss).
  - Mode Room: multiplayer turn-based, seat (P1/P2) & giliran pertama diacak host.
  - Level dibangkitkan dari seed + disimulasikan dulu agar pasti bisa diselesaikan.
  - Cheat overlay hanya aktif di mode AI (fair play online).
  Jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- stack-tower (.st-) — recovered gameplay CSS + layout fixes ---- */
.st.game-fill { gap: 10px; min-width: 0; }
.st.game-fill > .st-board[data-board] {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: min(100%, 460px);
  margin: 0 auto;
  padding: 48px 8px 8px;
  overflow: hidden;
  border: 1px solid var(--gui-line);
  border-radius: 12px;
  background: var(--gui-surface-soft);
  display: flex;
  align-items: stretch;
  justify-content: center;
}
.st.game-fill > .st-board[data-board]:has(.gui-ov:not([hidden])) {
  flex: 0 0 auto;
  min-height: min(70dvh, 620px);
}
.st-board.mine { cursor: pointer; }

/* Board-top overlay (z-3) and modals (z-4) are handled by game-ui.css.
   Keep board-top compact so it doesn't cover the tower play area. */
.st .gui-board-top { gap: 4px; }
.st .gui-board-top .gui-info { gap: 4px; }
.st .gui-board-top .gui-info .gui-chip { font-size: 10px; padding: 3px 7px; }

.st-svg {
  display: block;
  width: 100%;
  height: 100%;
  max-height: 100%;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}
.st-target { fill: rgba(99, 102, 241, .08); stroke: rgba(99, 102, 241, .35); stroke-width: 1; stroke-dasharray: 4 3; }
.st-guide { fill: rgba(34, 197, 94, .18); stroke: rgba(34, 197, 94, .55); stroke-width: 1; }
.st-cut { fill: rgba(239, 68, 68, .72); stroke: rgba(239, 68, 68, .9); stroke-width: 1; animation: st-fall .72s ease-in forwards; transform-origin: center; }
.st-flash { fill: rgba(250, 204, 21, .28); stroke: #eab308; stroke-width: 1.5; animation: st-flash .45s ease-out forwards; }
@keyframes st-fall {
  0% { opacity: .9; transform: translateY(0) rotate(0deg); }
  100% { opacity: 0; transform: translateY(48px) rotate(8deg); }
}
@keyframes st-flash {
  0% { opacity: .9; }
  100% { opacity: 0; }
}

.st .game-status .game-status-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--gui-accent);
  vertical-align: middle;
  margin-right: 2px;
}

/* Pad / drop controls — sibling after board, always visible for this game. */
.st .gui-pad { display: flex; margin-top: 0; padding: 0; }
.st-controls { display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(100%, 460px); margin: 0 auto; }
.st-drop {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 52px;
  padding: 12px 16px;
  border: 1px solid var(--gui-accent);
  border-radius: 12px;
  background: var(--gui-accent);
  color: var(--gui-on-primary, #fff);
  font: 700 13px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform .08s ease, opacity .15s ease, filter .15s ease;
  touch-action: manipulation;
}
.st-drop:hover:not(:disabled) { filter: brightness(1.04); }
.st-drop:active:not(:disabled) { transform: translateY(1px); }
.st-drop:disabled { opacity: .45; cursor: not-allowed; filter: grayscale(.2); }
.st-hint { margin: 0; color: var(--gui-muted); font: 600 11px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: center; }

@media (max-width: 640px) {
  .st.game-fill > .st-board[data-board] { width: 100%; padding: 42px 6px 6px; }
  .st.game-fill > .st-board[data-board]:has(.gui-ov:not([hidden])) { aspect-ratio: auto; min-height: min(70dvh, 620px); }
  .st-controls { width: 100%; }
  .st-drop { min-height: 48px; font-size: 12px; }
  .st-hint { font-size: 10px; }
}
`;

export const META = {
    id: "stack-tower", // harus sama dengan nama file (tanpa .js)
    name: "Stack Tower",
    category: "casual",
    catLabel: "Casual",
    desc: "Jatuhkan blok yang bergerak tepat di atas tumpukan. Bagian menggantung terpotong — meleset total, menara runtuh.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="10" y="34" width="28" height="8" rx="2"/><rect x="13" y="26" width="22" height="8" rx="2"/><rect x="17" y="18" width="15" height="8" rx="2"/><rect x="20" y="10" width="9" height="8" rx="2"/><path d="M40 14v-6h-6"/></svg>',
    bg: ["#c7d2fe", "#6366f1"],
    bestKey: "stackTowerBest",
};

/* ================= konstanta & aturan murni ================= */
const W = 340, H = 480, BH = 24, PAD = 6, VIEW_N = 12, CX = W / 2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= campaign: 100 handcrafted predefined + 101+ endless ================= */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "stackTowerCampaign_v1";
const OLD_KEYS = ["stackTowerBest"];

function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestScore: 0 };
        const p = JSON.parse(raw);
        if (!p || p.schemaVersion !== 1) return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestScore: 0 };
        return {
            schemaVersion: 1,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(p.unlocked, 10) || 1)),
            bestLevel: Math.max(0, parseInt(p.bestLevel, 10) || 0),
            bestScore: Math.max(0, parseInt(p.bestScore, 10) || 0),
        };
    } catch (_) {
        return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestScore: 0 };
    }
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ schemaVersion: 1, unlocked: Math.max(1, p.unlocked | 0), bestLevel: Math.max(0, p.bestLevel | 0), bestScore: Math.max(0, p.bestScore | 0) })); } catch (_) {}
}
function clearOldProgress() {
    try { for (const k of OLD_KEYS) localStorage.removeItem(k); } catch (_) {}
}

function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function gauss(rng) {
    let u = 0, v = 0;
    while (!u) u = rng();
    while (!v) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function speedAt(lv, drops) {
    return Math.min(lv.speedMax, lv.speed0 + drops * lv.speedInc);
}
/* Hasil drop: perfect / terpotong / null (meleset total) */
function resolveDrop(lv, prev, x, w) {
    if (Math.abs(prev.x - x) <= lv.tol &&
        Math.abs(prev.x + prev.w - (x + w)) <= Math.max(lv.tol * 2, 10)) {
        return { x: prev.x, w: prev.w, perfect: true };
    }
    const l = Math.max(x, prev.x), r = Math.min(x + w, prev.x + prev.w);
    if (r - l < lv.minW) return null;
    return { x: l, w: r - l, perfect: false };
}

const LEVELS = [
  {id:1,target:6,baseW:210,speed0:75,speedInc:5.5,speedMax:170,tol:7.8,minW:10,regen:14,botSkill:0.42,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:2,target:6,baseW:209,speed0:76,speedInc:5.6,speedMax:172,tol:7.8,minW:10,regen:14,botSkill:0.42,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:3,target:6,baseW:209,speed0:77,speedInc:5.7,speedMax:174,tol:7.7,minW:10,regen:14,botSkill:0.43,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:4,target:6,baseW:208,speed0:78,speedInc:5.8,speedMax:176,tol:7.7,minW:10,regen:14,botSkill:0.43,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:5,target:7,baseW:207,speed0:79,speedInc:5.9,speedMax:178,tol:7.6,minW:10,regen:14,botSkill:0.44,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:6,target:7,baseW:206,speed0:80,speedInc:6,speedMax:180,tol:7.6,minW:10,regen:14,botSkill:0.44,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:7,target:7,baseW:206,speed0:81,speedInc:6.8,speedMax:182,tol:7.6,minW:10,regen:14,botSkill:0.45,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:8,target:7,baseW:205,speed0:82,speedInc:6.2,speedMax:183,tol:7.5,minW:10,regen:14,botSkill:0.45,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:9,target:7,baseW:204,speed0:89,speedInc:6.3,speedMax:185,tol:7.5,minW:10,regen:14,botSkill:0.46,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:10,target:9,baseW:203,speed0:84,speedInc:6.5,speedMax:187,tol:7.5,minW:10,regen:14,botSkill:0.48,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:11,target:7,baseW:203,speed0:85,speedInc:6.6,speedMax:201,tol:7.4,minW:10,regen:14,botSkill:0.47,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:12,target:8,baseW:202,speed0:86,speedInc:6.7,speedMax:191,tol:7.4,minW:10,regen:14,botSkill:0.47,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:13,target:8,baseW:196,speed0:87,speedInc:6.8,speedMax:193,tol:7.3,minW:10,regen:14,botSkill:0.48,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:14,target:8,baseW:201,speed0:87,speedInc:7.6,speedMax:195,tol:7.3,minW:10,regen:14,botSkill:0.48,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:15,target:8,baseW:200,speed0:88,speedInc:7,speedMax:197,tol:7.3,minW:10,regen:14,botSkill:0.49,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:16,target:8,baseW:199,speed0:89,speedInc:7.1,speedMax:199,tol:7.2,minW:10,regen:12,botSkill:0.49,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:17,target:8,baseW:198,speed0:90,speedInc:7.2,speedMax:201,tol:7.2,minW:10,regen:12,botSkill:0.5,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:18,target:8,baseW:198,speed0:97,speedInc:7.3,speedMax:203,tol:7.1,minW:10,regen:12,botSkill:0.5,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:19,target:9,baseW:197,speed0:92,speedInc:7.4,speedMax:205,tol:7.1,minW:10,regen:12,botSkill:0.51,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:20,target:11,baseW:196,speed0:93,speedInc:7.5,speedMax:206,tol:6.9,minW:10,regen:12,botSkill:0.53,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:21,target:9,baseW:195,speed0:94,speedInc:8.3,speedMax:208,tol:7,minW:10,regen:12,botSkill:0.52,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:22,target:9,baseW:195,speed0:95,speedInc:7.7,speedMax:222,tol:7,minW:10,regen:12,botSkill:0.52,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:23,target:9,baseW:194,speed0:96,speedInc:7.8,speedMax:212,tol:7,minW:10,regen:12,botSkill:0.53,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:24,target:9,baseW:193,speed0:97,speedInc:7.9,speedMax:214,tol:6.9,minW:10,regen:12,botSkill:0.53,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:25,target:9,baseW:193,speed0:98,speedInc:8,speedMax:216,tol:6.9,minW:8,regen:12,botSkill:0.54,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:26,target:10,baseW:187,speed0:99,speedInc:8.2,speedMax:218,tol:6.8,minW:8,regen:12,botSkill:0.54,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:27,target:10,baseW:191,speed0:106,speedInc:8.3,speedMax:220,tol:6.8,minW:8,regen:12,botSkill:0.55,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:28,target:10,baseW:190,speed0:101,speedInc:9.1,speedMax:222,tol:6.8,minW:8,regen:12,botSkill:0.55,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:29,target:10,baseW:190,speed0:102,speedInc:8.5,speedMax:224,tol:6.7,minW:8,regen:12,botSkill:0.56,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:30,target:12,baseW:189,speed0:103,speedInc:8.6,speedMax:226,tol:6.7,minW:8,regen:12,botSkill:0.58,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:31,target:10,baseW:188,speed0:104,speedInc:8.7,speedMax:228,tol:6.6,minW:8,regen:12,botSkill:0.57,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:32,target:10,baseW:187,speed0:105,speedInc:8.8,speedMax:229,tol:6.6,minW:8,regen:12,botSkill:0.57,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:33,target:11,baseW:187,speed0:106,speedInc:8.9,speedMax:243,tol:6.6,minW:8,regen:12,botSkill:0.58,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:34,target:11,baseW:186,speed0:107,speedInc:9,speedMax:233,tol:6.5,minW:8,regen:12,botSkill:0.58,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:35,target:11,baseW:185,speed0:108,speedInc:9.8,speedMax:235,tol:6.5,minW:8,regen:12,botSkill:0.58,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:36,target:11,baseW:185,speed0:115,speedInc:9.2,speedMax:237,tol:6.5,minW:8,regen:10,botSkill:0.59,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:37,target:11,baseW:184,speed0:110,speedInc:9.3,speedMax:239,tol:6.4,minW:8,regen:10,botSkill:0.59,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:38,target:11,baseW:183,speed0:111,speedInc:9.4,speedMax:241,tol:6.4,minW:8,regen:10,botSkill:0.6,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:39,target:11,baseW:177,speed0:111,speedInc:9.5,speedMax:243,tol:6.3,minW:8,regen:10,botSkill:0.6,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:40,target:14,baseW:182,speed0:112,speedInc:9.6,speedMax:245,tol:6.1,minW:8,regen:10,botSkill:0.63,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:41,target:12,baseW:181,speed0:113,speedInc:9.7,speedMax:247,tol:6.3,minW:8,regen:10,botSkill:0.61,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:42,target:12,baseW:180,speed0:114,speedInc:10.5,speedMax:249,tol:6.2,minW:8,regen:10,botSkill:0.62,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:43,target:12,baseW:179,speed0:115,speedInc:10,speedMax:251,tol:6.2,minW:8,regen:10,botSkill:0.62,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:44,target:12,baseW:179,speed0:116,speedInc:10.1,speedMax:265,tol:6.1,minW:8,regen:10,botSkill:0.63,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:45,target:12,baseW:178,speed0:123,speedInc:10.2,speedMax:254,tol:6.1,minW:8,regen:10,botSkill:0.63,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:46,target:12,baseW:177,speed0:118,speedInc:10.3,speedMax:256,tol:6.1,minW:8,regen:10,botSkill:0.64,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:47,target:13,baseW:177,speed0:119,speedInc:10.4,speedMax:258,tol:6,minW:8,regen:10,botSkill:0.64,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:48,target:13,baseW:176,speed0:120,speedInc:10.5,speedMax:260,tol:6,minW:8,regen:10,botSkill:0.65,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:49,target:13,baseW:175,speed0:121,speedInc:11.3,speedMax:262,tol:6,minW:8,regen:10,botSkill:0.65,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:50,target:15,baseW:174,speed0:122,speedInc:10.7,speedMax:264,tol:5.9,minW:8,regen:10,botSkill:0.68,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:51,target:13,baseW:174,speed0:123,speedInc:10.8,speedMax:266,tol:5.9,minW:8,regen:10,botSkill:0.66,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:52,target:13,baseW:168,speed0:124,speedInc:10.9,speedMax:268,tol:5.8,minW:8,regen:10,botSkill:0.67,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:53,target:13,baseW:172,speed0:125,speedInc:11,speedMax:270,tol:5.8,minW:8,regen:10,botSkill:0.67,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:54,target:13,baseW:171,speed0:132,speedInc:11.1,speedMax:272,tol:5.8,minW:8,regen:10,botSkill:0.68,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:55,target:14,baseW:171,speed0:127,speedInc:11.2,speedMax:286,tol:5.7,minW:8,regen:10,botSkill:0.68,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:56,target:14,baseW:170,speed0:128,speedInc:12,speedMax:276,tol:5.7,minW:8,regen:10,botSkill:0.69,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:57,target:14,baseW:169,speed0:129,speedInc:11.4,speedMax:277,tol:5.7,minW:8,regen:10,botSkill:0.69,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:58,target:14,baseW:169,speed0:130,speedInc:11.5,speedMax:279,tol:5.6,minW:8,regen:10,botSkill:0.7,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:59,target:14,baseW:168,speed0:131,speedInc:11.7,speedMax:281,tol:5.6,minW:8,regen:10,botSkill:0.7,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:60,target:16,baseW:167,speed0:132,speedInc:11.8,speedMax:283,tol:5.3,minW:7,regen:10,botSkill:0.73,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:61,target:14,baseW:166,speed0:133,speedInc:11.9,speedMax:285,tol:5.5,minW:7,regen:8,botSkill:0.71,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:62,target:15,baseW:166,speed0:134,speedInc:12,speedMax:287,tol:5.5,minW:7,regen:8,botSkill:0.72,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:63,target:15,baseW:165,speed0:140,speedInc:12.8,speedMax:289,tol:5.4,minW:7,regen:8,botSkill:0.72,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:64,target:15,baseW:164,speed0:135,speedInc:12.2,speedMax:291,tol:5.4,minW:7,regen:8,botSkill:0.73,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:65,target:15,baseW:158,speed0:136,speedInc:12.3,speedMax:293,tol:5.3,minW:7,regen:8,botSkill:0.73,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:66,target:15,baseW:163,speed0:137,speedInc:12.4,speedMax:307,tol:5.3,minW:7,regen:8,botSkill:0.74,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:67,target:15,baseW:162,speed0:138,speedInc:12.5,speedMax:297,tol:5.3,minW:7,regen:8,botSkill:0.74,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:68,target:15,baseW:161,speed0:139,speedInc:12.6,speedMax:299,tol:5.2,minW:7,regen:8,botSkill:0.74,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:69,target:16,baseW:161,speed0:140,speedInc:12.7,speedMax:301,tol:5.2,minW:7,regen:8,botSkill:0.75,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:70,target:18,baseW:160,speed0:141,speedInc:13.5,speedMax:302,tol:5.2,minW:7,regen:8,botSkill:0.77,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:71,target:16,baseW:159,speed0:142,speedInc:12.9,speedMax:304,tol:5.1,minW:7,regen:8,botSkill:0.76,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:72,target:16,baseW:158,speed0:149,speedInc:13,speedMax:306,tol:5.1,minW:7,regen:8,botSkill:0.76,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:73,target:16,baseW:158,speed0:144,speedInc:13.1,speedMax:308,tol:5,minW:7,regen:8,botSkill:0.77,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:74,target:16,baseW:157,speed0:145,speedInc:13.2,speedMax:310,tol:5,minW:7,regen:8,botSkill:0.77,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:75,target:16,baseW:156,speed0:146,speedInc:13.3,speedMax:312,tol:5,minW:7,regen:8,botSkill:0.78,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:76,target:17,baseW:155,speed0:147,speedInc:13.5,speedMax:314,tol:4.9,minW:7,regen:8,botSkill:0.78,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:77,target:17,baseW:155,speed0:148,speedInc:14.3,speedMax:328,tol:4.9,minW:7,regen:8,botSkill:0.79,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:78,target:17,baseW:149,speed0:149,speedInc:13.7,speedMax:318,tol:4.8,minW:7,regen:8,botSkill:0.79,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:79,target:17,baseW:153,speed0:150,speedInc:13.8,speedMax:320,tol:4.8,minW:7,regen:8,botSkill:0.8,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:80,target:19,baseW:153,speed0:151,speedInc:13.9,speedMax:322,tol:4.6,minW:7,regen:8,botSkill:0.82,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:81,target:17,baseW:152,speed0:158,speedInc:14,speedMax:324,tol:4.7,minW:7,regen:8,botSkill:0.81,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:82,target:17,baseW:151,speed0:153,speedInc:14.1,speedMax:325,tol:4.7,minW:7,regen:8,botSkill:0.81,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:83,target:18,baseW:150,speed0:154,speedInc:14.2,speedMax:327,tol:4.7,minW:7,regen:8,botSkill:0.82,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:84,target:18,baseW:150,speed0:155,speedInc:15,speedMax:329,tol:4.6,minW:7,regen:8,botSkill:0.82,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:85,target:18,baseW:149,speed0:156,speedInc:14.4,speedMax:331,tol:4.6,minW:7,regen:8,botSkill:0.83,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:86,target:18,baseW:148,speed0:157,speedInc:14.5,speedMax:333,tol:4.5,minW:7,regen:6,botSkill:0.83,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:87,target:18,baseW:147,speed0:158,speedInc:14.6,speedMax:335,tol:4.5,minW:7,regen:6,botSkill:0.84,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:88,target:18,baseW:147,speed0:158,speedInc:14.7,speedMax:349,tol:4.5,minW:7,regen:6,botSkill:0.84,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:89,target:18,baseW:146,speed0:159,speedInc:14.8,speedMax:339,tol:4.4,minW:7,regen:6,botSkill:0.85,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:90,target:21,baseW:145,speed0:166,speedInc:14.9,speedMax:341,tol:4.4,minW:6,regen:6,botSkill:0.87,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:91,target:19,baseW:140,speed0:161,speedInc:15.7,speedMax:343,tol:4.3,minW:6,regen:6,botSkill:0.86,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:92,target:19,baseW:144,speed0:162,speedInc:15.2,speedMax:345,tol:4.3,minW:6,regen:6,botSkill:0.86,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:93,target:19,baseW:143,speed0:163,speedInc:15.3,speedMax:347,tol:4.3,minW:6,regen:6,botSkill:0.87,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:94,target:19,baseW:142,speed0:164,speedInc:15.4,speedMax:348,tol:4.2,minW:6,regen:6,botSkill:0.87,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:95,target:19,baseW:142,speed0:165,speedInc:15.5,speedMax:350,tol:4.2,minW:6,regen:6,botSkill:0.88,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:96,target:19,baseW:141,speed0:166,speedInc:15.6,speedMax:352,tol:4.2,minW:6,regen:6,botSkill:0.88,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:97,target:20,baseW:140,speed0:167,speedInc:15.7,speedMax:354,tol:4.1,minW:6,regen:6,botSkill:0.89,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:98,target:20,baseW:139,speed0:168,speedInc:16.5,speedMax:356,tol:4.1,minW:6,regen:6,botSkill:0.89,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:99,target:20,baseW:139,speed0:175,speedInc:15.9,speedMax:370,tol:4,minW:6,regen:6,botSkill:0.9,moveLimit:null,timeLimit:null,layout:"tower"},
  {id:100,target:24,baseW:138,speed0:170,speedInc:16,speedMax:360,tol:3.8,minW:6,regen:6,botSkill:0.92,moveLimit:null,timeLimit:null,layout:"tower"}
];

function levelById(n) {
    if (n <= CAMPAIGN_LEVELS) {
        const base = LEVELS[n - 1];
        return { ...base, seed: ((n * 1103515245 + 12345) >>> 0), rate: base.rate || 0.95, endless: false };
    }
    return generateEndlessLevel(n);
}

/* ---- Endless generator 101+: deterministic by level number, fair/playable ----
   Scales difficulty gradually beyond level 100 and reuses win-rate simulation. */
function simulateWinRate(lv) {
    const rng = mulberry32(((lv.seed ^ 0x9e3779b9) >>> 0));
    const N = 90;
    let wins = 0;
    for (let s = 0; s < N; s++) {
        let prev = { x: CX - lv.baseW / 2, w: lv.baseW };
        let streak = 0, done = 0;
        for (let d = 0; d < lv.target; d++) {
            const sp = speedAt(lv, d);
            const x = prev.x + gauss(rng) * (sp * 0.05 + 1.5);
            const landed = resolveDrop(lv, prev, x, prev.w);
            if (!landed) break;
            if (landed.perfect) {
                streak++;
                if (lv.regen && streak % 3 === 0 && landed.w < lv.baseW) {
                    const grow = Math.min(lv.regen, lv.baseW - landed.w);
                    landed.x = clamp(landed.x - grow / 2, PAD, W - PAD - landed.w - grow);
                    landed.w += grow;
                }
            } else streak = 0;
            prev = landed; done++;
        }
        if (done >= lv.target) wins++;
    }
    return wins / N;
}
function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
    const seed = ((n * 1103515245 + 12345) >>> 0);
    const rng = mulberry32(seed);
    const extra = Math.min(40, n - CAMPAIGN_LEVELS);
    let lv = null;
    for (let i = 0; i < 28; i++) {
        const t = Math.min(1, extra / 40);
        lv = {
            id: n,
            seed,
            target: Math.min(34, 20 + Math.floor(extra * 0.35) + Math.floor(rng() * 3)),
            baseW: Math.max(110, Math.round(145 - t * 20 - rng() * 10)),
            speed0: Math.round(150 + t * 40 + rng() * 20),
            speedInc: +(14 + t * 4 + rng() * 3).toFixed(1),
            speedMax: Math.round(320 + t * 70 + rng() * 30),
            tol: +(4.2 - t * 0.8 - rng() * 0.4).toFixed(1),
            minW: 6,
            regen: extra % 15 === 0 ? 8 : 6,
            botSkill: +(0.82 + Math.min(0.16, t * 0.16)).toFixed(2),
            moveLimit: null,
            timeLimit: null,
            layout: "tower",
            endless: true,
        };
        if (i > 8) { lv.speedMax = Math.round(lv.speedMax * 0.96); lv.baseW = Math.min(160, lv.baseW + 4); lv.tol = +(lv.tol + 0.15).toFixed(1); }
        lv.rate = simulateWinRate(lv);
        if (lv.rate >= 0.22) break;
    }
    lv.rate = simulateWinRate(lv);
    return lv;
}

/* Legacy/random level for room compatibility (seeded, not campaign progression). */
function generateLevel(seed) {
    const rng = mulberry32(seed);
    let lv = null;
    for (let i = 0; i < 24; i++) {
        lv = {
            id: 0,
            seed,
            target: 8 + Math.floor(rng() * 7),
            baseW: 150 + Math.floor(rng() * 46),
            speed0: Math.round(105 + rng() * 45),
            speedInc: +(8 + rng() * 7).toFixed(1),
            speedMax: Math.round(230 + rng() * 110),
            tol: +(4 + rng() * 2.5).toFixed(1),
            minW: 8,
            regen: rng() < 0.5 ? 10 : 0,
            botSkill: +(0.55 + rng() * 0.35).toFixed(2),
            moveLimit: null,
            timeLimit: null,
            layout: "tower",
            endless: true,
        };
        if (i > 7) { lv.speedMax = Math.round(lv.speedMax * 0.92); lv.baseW = Math.min(210, lv.baseW + 6); }
        lv.rate = simulateWinRate(lv);
        if (lv.rate >= 0.25) break;
    }
    return lv;
}

/* ---- gerak blok deterministik (triangle wave, berbasis waktu) ----
   Semua klien menghitung posisi dari data state yang sama → tidak perlu
   menulis posisi ke Firebase tiap frame. */
function movingX(st, now, factor = 1) {
    const w = st.spawn.w;
    const minX = PAD, maxX = W - PAD - w;
    const range = Math.max(1, maxX - minX);
    const t = Math.max(0, (now - st.turnStartedAt) / 1000) * st.spawn.speed * factor;
    const m = t % (2 * range);
    const off = m <= range ? m : 2 * range - m;
    return st.spawn.side === "L" ? minX + off : maxX - off;
}
function spawnFor(st, now) {
    const prev = st.blocks[st.blocks.length - 1];
    st.spawn = {
        side: st.blocks.length % 2 === 1 ? "L" : "R",
        w: prev.w,
        speed: speedAt(st.level, st.drops),
    };
    st.turnStartedAt = now;
}
const rollSeats = () => (Math.random() < 0.5 ? { host: 0, guest: 1 } : { host: 1, guest: 0 });
const rollFirst = () => (Math.random() < 0.5 ? 0 : 1);
const newSeed = () => ((Math.random() * 0x7fffffff) | 0) ^ (Date.now() & 0xffff);

function freshState(levelNum, seats, first, opts = {}) {
    const level = opts.seeded ? generateLevel(opts.seeded) : levelById(levelNum);
    const seed = level.seed || (((levelNum || 1) * 1103515245 + 12345) >>> 0);
    return {
        v: 2, seed, levelNum: opts.seeded ? 0 : (levelNum | 0), level, seats, first,
        campaign: !opts.seeded,
        turn: first,
        phase: "ready",                               // ready | playing | ended
        blocks: [{ x: CX - level.baseW / 2, w: level.baseW, by: -1, perfect: false }],
        spawn: null, turnStartedAt: 0,
        scores: [0, 0], perfects: [0, 0], streak: [0, 0],
        drops: 0, lastEvent: null, result: null,
    };
}

/* ============================ MOUNT ============================ */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ---- lokal (tidak dipublish) ---- */
    const unsubs = [];
    let raf = 0, destroyed = false;
    let paused = false, pauseAt = 0;
    let uiOverlay = null;            // null | "help" | "cheat"
    let firstRunHelp = false;        // modal help sekali saat game pertama dibuka
    let freezeAt = 0;                // penanda waktu saat overlay mengunci board
    let dismissedEnd = false;
    let botPlan = null;
    let pendingDrop = false;         // guest: tunggu state balik dari host
    let clockOffset = 0;             // guest: kompensasi jam host di depan
    let fxKey = 0;
    const fxTimers = new Set();
    const cheats = { slow: false, freeze: false, auto: false, wide: false, guide: false };
    let frozenAt = 0, cheated = false;
    clearOldProgress();
    let campaignProgress = loadProgress();
    saveProgress(campaignProgress);
    let campaignLevelNum = Math.max(1, campaignProgress.unlocked | 0);
    let best = campaignProgress.bestScore | 0;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("stackTowerHelpSeen") === "1"; } catch (_) { }
    if (!seenHelp) {
        uiOverlay = "help";
        firstRunHelp = true;
        try { localStorage.setItem("stackTowerHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    const mySeat = () => (online ? (room.isHost ? state.seats.host : state.seats.guest) : 0);
    const botSeat = 1;
    const canManage = () => !online || room.isHost;
    const seatName = (s) => (online ? (s === mySeat() ? "Kamu" : "Lawan") : s === 0 ? "Kamu" : "Bot");
    const slowF = () => (!online && cheats.slow ? 0.5 : 1);
    const effNow = () => (paused ? pauseAt
        : (uiOverlay && freezeAt ? freezeAt
            : (!online && cheats.freeze && frozenAt ? frozenAt : Date.now() + clockOffset)));

    /* ---------------- UI: HUD bar + board penuh + overlay ---------------- */
    const ui = createGameShell(root, {
      prefix: "st",
      category: context.category || META.category,
      hud: {
        keys: { level: "lvl", score: "me", left: "target" },
        values: { lvl: "-", me: "0", best: "0", target: "0" },
      },
      info: [
        { raw: '<span class="gui-chip">TINGGI <b data-hud="height">0</b></span>' },
        { raw: '<span class="gui-chip"><span data-el="opplabel">BOT</span> <b data-hud="opp">0</b></span>' },
        { raw: '<span class="gui-chip">PERFECT <b data-hud="perfect">0</b></span>' },
        { raw: '<span class="gui-chip game-status"><i class="game-status-dot"></i><span data-status aria-live="polite">Menghubungkan…</span></span>' },
        { raw: '<span class="gui-chip gui-badge" data-el="cheatbadge" hidden>CHEAT</span>' },
      ],
      controls: [
        { label: "Drop", icon: "arrowDown", attrs: ' data-act="drop" data-el="drop"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "st-svg", viewBox: `0 0 ${W} ${H}`,
            "data-el": "svg", role: "img", "aria-label": "Papan Stack Tower",
          }, board);
          mk("g", { "data-el": "blocks" }, svg);
          mk("g", { "data-el": "fx" }, svg);
          return { svg };
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Cara bermain", items: [
              "Blok bergerak kiri–kanan. Klik papan, tombol Drop, atau <span class=\"gui-kbd\">Space</span> untuk menjatuhkan.",
              "Bagian yang menggantung terpotong — blok berikutnya makin sempit.",
              "Mendarat dalam toleransi = <b>PERFECT</b> (+50, lebar utuh); tiap 3 perfect beruntun bisa memulihkan lebar.",
              "Tanpa overlap = menara runtuh dan kalah. Capai tinggi target untuk menang.",
              "100 level campaign handcrafted: level 1-100 terkurasi, level 101+ endless generator.",
              "Giliran bergantian — blok ungu = P1, kuning = P2.",
            ] },
            { title: "Kontrol", items: [
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> / <span class="gui-kbd">↓</span> jatuh · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> level baru · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">Esc</span> tutup.',
              '<span class="gui-kbd">H</span> membuka / menutup panduan ini.',
            ] },
          ],
          note: "Tekan H untuk membuka panduan ini lagi",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Cheat hanya aktif di mode offline. Skor best tidak disimpan saat cheat dipakai."],
          toggles: [
            { key: "cheat", value: "slow", label: "Slow motion ×0.5" },
            { key: "cheat", value: "freeze", label: "Bekukan blok" },
            { key: "cheat", value: "auto", label: "Auto perfect" },
            { key: "cheat", value: "wide", label: "Lebar minimum 60px" },
            { key: "cheat", value: "guide", label: "Garis panduan" },
          ],
          cardActions: [
            { key: "act", value: "cheatwin", label: "Menang instan" },
          ],
        },
        connect: {
          title: "Stack Tower",
          tag: "ROOM",
          body: '<p data-el="connectBody">Menghubungkan ke sesi…</p>',
        },
        ready: {
          title: "Stack Tower",
          tag: "READY",
          body: '<div data-el="readyBody"></div>',
          actions: [
            { label: "Mulai game", variant: "gui-primary", attrs: ' data-act="start" data-el="startbtn"' },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        end: {
          title: '<span data-el="endTitle">Hasil</span>',
          body: '<div data-el="endBody"></div>',
          actions: [
            { label: "Level berikutnya", variant: "gui-primary", attrs: ' data-act="nextlevel" data-el="endnext" hidden' },
            { label: "Coba lagi", variant: "gui-primary", attrs: ' data-act="restart" data-el="endrestart"' },
            { label: "Lihat papan", attrs: ' data-act="closeov"' },
          ],
        },
      },
      pad: {
        build(padEl, { mk }) {
          const box = mk("div", { class: "st-controls" }, padEl);
          const drop = mk("button", {
            class: "st-drop", type: "button", "data-act": "drop", "data-el": "dropbig",
            "aria-label": "Drop block", title: "Drop block (Space)",
          }, box);
          mk("span", { "data-el": "droplabelbig", text: "JATUHKAN BLOK" }, drop);
          mk("p", { class: "st-hint", text: "Klik papan / tombol, atau Space · P jeda · R level baru · H panduan · C cheat" }, box);
        },
      },
    });
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });

    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-el="svg"]'), blocksG = $('[data-el="blocks"]'), fxG = $('[data-el="fx"]');
    const boardEl = $('[data-board]');
    const dropBtn = $('[data-el="drop"]'), dropBigBtn = $('[data-el="dropbig"]');
    const dropLabelBig = $('[data-el="droplabelbig"]');
    const pauseBtn = $('[data-ui-action="pause"]');
    const cheatBtn = $('[data-ui-action="cheats"]');
    const restartBtn = $('[data-ui-action="restart"]');
    const bestChip = $('[data-chip="best"]');
    const ov = {
        help: $('[data-ov="help"]'), cheat: $('[data-ov="cheat"]'),
        connect: $('[data-ov="connect"]'), ready: $('[data-ov="ready"]'),
        pause: $('[data-ov="pause"]'), end: $('[data-ov="end"]'),
    };
    const readyBody = $('[data-el="readyBody"]'), startBtn = $('[data-el="startbtn"]');
    const endTitle = $('[data-el="endTitle"]'), endBody = $('[data-el="endBody"]');
    const endRestart = $('[data-el="endrestart"]');
    const endNext = $('[data-el="endnext"]');
    const statusEl = $('[data-status]');
    const hud = {
        height: $('[data-hud="height"]'), target: $('[data-hud="target"]'),
        me: $('[data-hud="me"]'), opp: $('[data-hud="opp"]'),
        perfect: $('[data-hud="perfect"]'), best: $('[data-hud="best"]'), lvl: $('[data-hud="lvl"]'),
    };

    /* ---------------- render papan (per frame) ---------------- */
    const PAL = [
        ["#6366f1", "#818cf8", "#4f46e5", "#a5b4fc"], // P1 indigo
        ["#f59e0b", "#fbbf24", "#d97706", "#fcd34d"], // P2 amber
    ];
    const scrollN = () => Math.max(0, state.blocks.length + 1 - VIEW_N);
    const blockY = (i) => H - 26 - (i - scrollN() + 1) * BH;

    function renderBoard() {
        if (!state) { blocksG.innerHTML = ""; return; }
        const sc = scrollN();
        let html = `<rect x="0" y="${H - 22}" width="${W}" height="3" rx="1.5" fill="#e2e8f0"/>`;
        const goalY = H - 26 - (1 + state.level.target - sc) * BH;
        if (goalY > 8) {
            html += `<line x1="10" y1="${goalY}" x2="${W - 10}" y2="${goalY}" stroke="#cbd5e1" stroke-dasharray="5 5"/>` +
                `<text x="${W - 12}" y="${goalY - 5}" text-anchor="end" font-size="9" fill="#94a3b8">TARGET</text>`;
        }
        for (let i = sc; i < state.blocks.length; i++) {
            const b = state.blocks[i];
            const fill = b.by < 0 ? "#94a3b8" : PAL[b.by][i % 4];
            const stroke = b.perfect ? "#eab308" : "rgba(15,23,42,.10)";
            html += `<rect x="${b.x}" y="${blockY(i)}" width="${b.w}" height="${BH - 2}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${b.perfect ? 1.6 : 1}"/>`;
        }
        if (state.spawn && state.phase === "playing") {
            const y = blockY(state.blocks.length);
            const prev = state.blocks[state.blocks.length - 1];
            const x = movingX(state, effNow(), slowF());
            html += `<rect class="st-target" x="${prev.x}" y="${y}" width="${prev.w}" height="${BH - 2}" rx="4"/>`;
            if (!online && cheats.guide && state.turn === mySeat()) {
                html += `<rect class="st-guide" x="${prev.x - state.level.tol}" y="${y}" width="${state.level.tol * 2}" height="${BH - 2}" rx="3"/>`;
            }
            html += `<rect x="${x}" y="${y}" width="${state.spawn.w}" height="${BH - 2}" rx="4" fill="${PAL[state.turn][state.blocks.length % 4]}" stroke="#334155" stroke-width="1.2"/>`;
        }
        blocksG.innerHTML = html;
        renderFx();
    }

    function renderFx() {
        const ev = state.lastEvent;
        if (!ev || ev.at === fxKey) return;
        fxKey = ev.at;
        const y = blockY(ev.row);
        let html = "";
        if (ev.type === "miss") {
            html = `<rect class="st-cut" x="${ev.x}" y="${y}" width="${ev.w}" height="${BH - 2}" rx="3"/>`;
        } else if (ev.type === "cut") {
            if (ev.x < ev.kept.x) html += `<rect class="st-cut" x="${ev.x}" y="${y}" width="${ev.kept.x - ev.x}" height="${BH - 2}" rx="3"/>`;
            const kr = ev.kept.x + ev.kept.w;
            if (ev.x + ev.w > kr) html += `<rect class="st-cut" x="${kr}" y="${y}" width="${ev.x + ev.w - kr}" height="${BH - 2}" rx="3"/>`;
        } else if (ev.type === "perfect") {
            html = `<rect class="st-flash" x="${ev.kept.x}" y="${y}" width="${ev.kept.w}" height="${BH - 2}" rx="4"/>`;
        }
        fxG.innerHTML = html;
        const t = setTimeout(() => { fxG.innerHTML = ""; fxTimers.delete(t); }, 750);
        fxTimers.add(t);
    }

    /* ---------------- overlay helpers ---------------- */
    function activeOverlay() {
        if (uiOverlay) return uiOverlay;
        if (!state) return "connect";
        if (paused && !online) return "pause";
        if (state.phase === "ready") return "ready";
        if (state.phase === "ended" && !dismissedEnd) return "end";
        return null;
    }
    function syncCheatToggles() {
        root.querySelectorAll("[data-cheat]").forEach((btn) => {
            const on = Boolean(cheats[btn.dataset.cheat]);
            btn.classList.toggle("on", on);
            btn.setAttribute("aria-pressed", String(on));
            const em = btn.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    /* ---------------- render UI (saat state berubah) ---------------- */
    function renderUi() {
        syncCheatToggles();
        if (!state) {
            statusEl.textContent = "Menghubungkan…";
            dropBtn.disabled = true; dropBigBtn.disabled = true;
            renderOverlay();
            return;
        }
        const me = mySeat(), opp = 1 - me, lv = state.level;
        hud.height.textContent = state.drops;
        hud.target.textContent = lv.target;
        hud.me.textContent = state.scores[me];
        hud.opp.textContent = state.scores[opp];
        hud.perfect.textContent = state.perfects[me];
        hud.best.textContent = best;
        const lvlNum = state.levelNum || lv.id || 0;
        hud.lvl.textContent = lvlNum > 0 ? (lvlNum > CAMPAIGN_LEVELS ? `${lvlNum}` : `${lvlNum}`) : "-";
        $('[data-el="opplabel"]').textContent = online ? "LAWAN" : "BOT";
        bestChip.hidden = online;
        cheatBtn.hidden = online;
        pauseBtn.hidden = online;
        restartBtn.hidden = !canManage();
        $('[data-el="cheatbadge"]').hidden = !cheated;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";

        const mine = state.phase === "playing" && state.turn === me;
        const canDrop = mine && !paused && !activeOverlay() && !pendingDrop;
        boardEl.classList.toggle("mine", mine && !paused && !uiOverlay);
        dropBtn.disabled = !canDrop; dropBigBtn.disabled = !canDrop;
        const dropText = mine ? "JATUHKAN BLOK" : state.phase === "playing" ? `Menunggu ${seatName(state.turn)}…` : "JATUHKAN BLOK";
        dropLabelBig.textContent = dropText;

        if (state.phase === "ready") statusEl.textContent = online && !room.isHost ? "Menunggu host…" : "Siap — tekan Mulai";
        else if (state.phase === "ended") statusEl.textContent = state.result.winner === me ? "Kamu menang!" : `${seatName(state.result.winner)} menang`;
        else if (paused) statusEl.textContent = "Dijeda";
        else if (uiOverlay) statusEl.textContent = uiOverlay === "help" ? "Panduan" : "Cheat";
        else statusEl.textContent = mine ? "Giliranmu — jatuhkan!" : `Giliran ${seatName(state.turn)}…`;

        renderOverlay();
    }

    function tossText() {
        const f = state.first;
        return online
            ? `Undian: kamu pemain <b>P${mySeat() + 1}</b>, ${f === mySeat() ? "kamu" : "lawan"} jalan duluan.`
            : `Undian koin: <b>${f === 0 ? "kamu" : "Bot"}</b> jalan duluan.`;
    }
    function howToHtml() {
        const tol = state?.level?.tol ?? "±4–6";
        const target = state?.level?.target ?? "8–14";
        const regen = state?.level?.regen ? `, dan tiap 3 perfect beruntun lebar +${state.level.regen}px` : "";
        return `<ul>
      <li>Blok bergerak kiri–kanan. <b>Klik papan</b>, tombol Drop, atau <kbd>Space</kbd> untuk menjatuhkan.</li>
      <li>Bagian yang menggantung <b>terpotong</b> — blok berikutnya makin sempit.</li>
      <li>Mendarat dalam <b>±${tol}px</b> = <b>PERFECT</b> (+50, lebar utuh)${regen}.</li>
      <li>Tidak ada overlap = <b>runtuh</b> dan kalah. Capai tinggi <b>${target}</b> untuk menang.</li>
      <li>Giliran bergantian — blok berwarna <b>ungu = P1</b>, <b>kuning = P2</b>.</li>
    </ul>`;
    }
    function renderOverlay() {
        const active = activeOverlay();
        for (const name of ["help", "cheat", "connect", "ready", "pause", "end"]) {
            ov[name].hidden = active !== name;
        }
        if (active === "ready") {
            const lvlNum = state?.levelNum || state?.level?.id || 0;
            const isEndless = lvlNum > CAMPAIGN_LEVELS;
            const lvlLabel = !online && lvlNum > 0
                ? (isEndless ? `Level ${lvlNum} (Endless 101+)` : `Level ${lvlNum} / ${CAMPAIGN_LEVELS}`)
                : (lvlNum > 0 ? `Level ${lvlNum}` : "Level");
            const rate = state?.level ? `<p><b>${lvlLabel}</b> ? target <b>${state.level.target}</b> blok. ${state.campaign ? "Level terkurasi statis" : "Level terverifikasi"} (simulasi menang ${Math.round((state.level.rate || 0) * 100)}%).</p>` : "";
            const camp = !online ? `<p>Progres campaign: terbuka sampai level <b>${Math.min(campaignProgress.unlocked, CAMPAIGN_LEVELS + 999)}</b>. Level 100 selesai ? 101+ endless generator.</p>` : "";
            readyBody.innerHTML = howToHtml() + `<p>${tossText()}</p>` + rate + camp;
            startBtn.hidden = !canManage();
        }
        if (active === "end") {
            const me = mySeat(), r = state.result, win = r.winner === me;
            const lvlNum = state.levelNum || state.level?.id || 0;
            const clearedCampaign = win && !online && state.campaign && lvlNum === CAMPAIGN_LEVELS;
            const reason = r.reason === "miss"
                ? `Blok ${seatName(1 - r.winner)} meleset ? menara runtuh di tinggi ${state.drops}.`
                : r.reason === "cheat" ? "Menang lewat cheat" : `Target ${state.level.target} tingkat tercapai!`;
            endTitle.textContent = win ? "Kamu menang!" : `${seatName(r.winner)} menang`;
            const nextNum = win && state.campaign ? lvlNum + 1 : lvlNum;
            const nextLabel = nextNum > CAMPAIGN_LEVELS ? `Level ${nextNum} (Endless)` : `Level ${nextNum}`;
            const campaignLine = !online && state.campaign && lvlNum > 0
                ? `<p>Campaign: <b>${lvlNum > CAMPAIGN_LEVELS ? `Level ${lvlNum} (Endless)` : `Level ${lvlNum} / ${CAMPAIGN_LEVELS}`}</b>${clearedCampaign ? " ? 100 level handcrafted selesai! Endless 101+ terbuka." : ""}</p>`
                : "";
            endBody.innerHTML =
                `<p>${reason}</p>` +
                campaignLine +
                `<p>Skor ? Kamu: <b>${state.scores[me]}</b> (${state.perfects[me]} perfect) ? ${seatName(1 - me)}: <b>${state.scores[1 - me]}</b> (${state.perfects[1 - me]} perfect).</p>` +
                (!online ? `<p>Best skor: <b>${best}</b>${cheated ? " (cheat aktif ? skor tidak dicatat)" : ""}</p>` : "") +
                (win && !online && state.campaign && !cheated ? `<p>Lanjut: <b>${nextLabel}</b></p>` : "");
            const showNext = !!(win && !online && state.campaign && !cheated && canManage());
            endNext.hidden = !showNext;
            endRestart.hidden = !canManage();
            endRestart.textContent = win ? "Ulangi level" : "Coba lagi";
            if (showNext) endNext.textContent = clearedCampaign ? "Mulai Endless 101" : "Level berikutnya";
        }
    }
    function render() { renderUi(); renderBoard(); }

    /* ---------------- state & aksi (host otoritatif) ---------------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function saveBest() {
        if (online || cheated || !state) return;
        const me = mySeat();
        if (state.scores[me] > best) best = state.scores[me];
        let changed = false;
        const won = !!(state.result && state.result.winner === me && state.result.reason === "target");
        if (won && state.campaign && state.levelNum > 0) {
            const next = state.levelNum + 1;
            if (next > campaignProgress.unlocked) { campaignProgress.unlocked = next; changed = true; }
            if (state.levelNum > campaignProgress.bestLevel) { campaignProgress.bestLevel = state.levelNum; changed = true; }
        }
        if (best > (campaignProgress.bestScore | 0)) { campaignProgress.bestScore = best; changed = true; }
        if (changed) saveProgress(campaignProgress);
    }
    function resetLocalRound() {
        paused = false; pauseAt = 0; freezeAt = 0; botPlan = null;
        uiOverlay = firstRunHelp ? "help" : null;
        firstRunHelp = false;
        dismissedEnd = false; pendingDrop = false; fxKey = 0;
        Object.keys(cheats).forEach((k) => (cheats[k] = false));
        frozenAt = 0; cheated = false;
        fxTimers.forEach(clearTimeout); fxTimers.clear(); fxG.innerHTML = "";
    }
    function newRound(autoStart, levelNum) {
        if (!online) {
            if (typeof levelNum === "number") campaignLevelNum = Math.max(1, levelNum | 0);
            campaignLevelNum = Math.max(1, campaignLevelNum | 0);
            state = freshState(campaignLevelNum, { host: 0, guest: 1 }, rollFirst());
        } else {
            // Room: keep seeded random per round (no local campaign progression).
            state = freshState(0, rollSeats(), rollFirst(), { seeded: newSeed() });
        }
        resetLocalRound();
        if (autoStart) { state.phase = "playing"; spawnFor(state, Date.now()); }
        publish();
    }

    function applyAction(action, actorSeat) {
        if (!state || !action || typeof action !== "object") return;
        if (action.seed !== undefined && action.seed !== state.seed) return; // aksi basi lintas ronde
        const now = Date.now();

        if (action.type === "start") {
            if (!canManage() || state.phase !== "ready") return;
            state.phase = "playing";
            spawnFor(state, now);
        } else if (action.type === "restart") {
            if (!canManage()) return;
            newRound(true);
            return; // newRound sudah publish
        } else if (action.type === "nextlevel") {
            if (!canManage()) return;
            if (!online && state.campaign && state.levelNum > 0) {
                const next = Math.max(1, (state.levelNum | 0) + 1);
                campaignLevelNum = next;
                if (next > campaignProgress.unlocked) { campaignProgress.unlocked = next; saveProgress(campaignProgress); }
                newRound(true, next);
            } else {
                newRound(true);
            }
            return;
        } else if (action.type === "drop") {
            if (state.phase !== "playing" || !state.spawn || actorSeat !== state.turn) return;
            if (typeof action.x !== "number" || !isFinite(action.x)) return;
            const minX = PAD, maxX = W - PAD - state.spawn.w;
            const x = clamp(action.x, minX, maxX);
            const w = state.spawn.w;
            const prev = state.blocks[state.blocks.length - 1];
            const lv = !online && cheats.wide ? { ...state.level, minW: 2 } : state.level;
            let landed = resolveDrop(lv, prev, x, w);

            if (!landed) {
                state.lastEvent = { type: "miss", x, w, row: state.blocks.length, by: actorSeat, at: now };
                state.phase = "ended";
                state.result = { winner: 1 - actorSeat, reason: "miss" };
                state.spawn = null;
                saveBest();
            } else {
                if (landed.perfect) {
                    state.perfects[actorSeat]++; state.streak[actorSeat]++; state.scores[actorSeat] += 50;
                    if (state.level.regen && state.streak[actorSeat] % 3 === 0 && landed.w < state.level.baseW) {
                        const grow = Math.min(state.level.regen, state.level.baseW - landed.w);
                        landed.x = clamp(landed.x - grow / 2, PAD, W - PAD - landed.w - grow);
                        landed.w += grow;
                    }
                } else state.streak[actorSeat] = 0;
                if (!online && cheats.wide && landed.w < 60) {
                    const c = landed.x + landed.w / 2;
                    landed.w = 60; landed.x = clamp(c - 30, PAD, W - PAD - 60);
                }
                state.scores[actorSeat] += 10 + Math.round(landed.w / 10);
                state.blocks.push({ x: landed.x, w: landed.w, perfect: landed.perfect, by: actorSeat });
                state.drops++;
                state.lastEvent = {
                    type: landed.perfect ? "perfect" : "cut",
                    x, w, kept: { x: landed.x, w: landed.w },
                    row: state.blocks.length - 1, by: actorSeat, at: now,
                };
                if (state.drops >= state.level.target) {
                    state.phase = "ended";
                    state.result = { winner: actorSeat, reason: "target" };
                    state.spawn = null;
                    saveBest();
                } else {
                    state.turn = 1 - state.turn;
                    spawnFor(state, now);
                }
            }
        } else return;
        publish();
    }

    function submitAction(action) {
        action.seed = state.seed;
        if (online && !room.isHost) {
            pendingDrop = action.type === "drop";
            renderUi();
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, online ? state.seats.host : 0);
    }

    function attemptDrop() {
        if (!state || state.phase !== "playing" || paused || activeOverlay() || pendingDrop) return;
        if (state.turn !== mySeat()) return;
        let x = movingX(state, effNow(), slowF());
        if (!online && cheats.auto) x = state.blocks[state.blocks.length - 1].x;
        submitAction({ type: "drop", x });
    }

    /* ---------------- Bot (mode AI) ---------------- */
    function planBot() {
        const prev = state.blocks[state.blocks.length - 1];
        const skill = state.level.botSkill;
        const sigma = (1 - skill) * prev.w * 0.5 + state.spawn.speed * 0.03;
        const target = clamp(prev.x + gauss(Math.random) * sigma, PAD, W - PAD - state.spawn.w);
        botPlan = { target, readyAt: effNow() + 350 + Math.random() * 550, prevX: null };
    }
    function botMaybeDrop(x, now) {
        if (!botPlan) planBot();
        if (now >= botPlan.readyAt && botPlan.prevX !== null &&
            (botPlan.prevX - botPlan.target) * (x - botPlan.target) <= 0) {
            const bx = x; botPlan = null;
            applyAction({ type: "drop", x: bx, seed: state.seed }, botSeat);
            return;
        }
        botPlan.prevX = x;
    }

    /* ---------------- cheat & jeda (offline) ---------------- */
    function shiftTime(d) {
        if (state?.spawn) state.turnStartedAt += d;
        if (botPlan) botPlan.readyAt += d;
        if (frozenAt) frozenAt += d;
    }
    function toggleCheat(key, on) {
        if (online || !(key in cheats)) return;
        const now = Date.now();
        if (key === "slow") {
            const oldF = slowF(), newF = on ? 0.5 : 1;
            if (state?.spawn) state.turnStartedAt = Math.round(now - (now - state.turnStartedAt) * oldF / newF);
            cheats.slow = on;
        } else if (key === "freeze") {
            if (on) { cheats.freeze = true; frozenAt = now; }
            else { cheats.freeze = false; shiftTime(now - frozenAt); frozenAt = 0; }
        } else cheats[key] = on;
        if (on) cheated = true;
        renderUi();
    }
    function cheatWin() {
        if (online || !state || state.phase !== "playing") return;
        cheated = true;
        while (state.drops < state.level.target) {
            const p = state.blocks[state.blocks.length - 1];
            state.blocks.push({ x: p.x, w: p.w, perfect: true, by: 0 });
            state.drops++;
        }
        state.phase = "ended";
        state.result = { winner: 0, reason: "cheat" };
        state.spawn = null;
        setOverlay(null);
        publish();
    }

    /* Overlays saling menekan + kunci waktu while open */
    function setOverlay(next) {
        const prev = uiOverlay;
        uiOverlay = next;
        const now = Date.now();
        if (!prev && next && state && state.phase === "playing" && !paused) freezeAt = now;
        else if (prev && !next && freezeAt) { shiftTime(now - freezeAt); freezeAt = 0; }
        renderUi();
    }
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? (on ? "help" : null) : (uiOverlay === "help" ? null : "help");
        setOverlay(next);
    }
    function toggleCheats(on) {
        if (online) return;
        const next = typeof on === "boolean" ? (on ? "cheat" : null) : (uiOverlay === "cheat" ? null : "cheat");
        setOverlay(next);
    }
    function togglePause(on) {
        if (online || !state || state.phase !== "playing") return;
        if (typeof on === "boolean" && on === paused) return;
        if (!paused) { paused = true; pauseAt = Date.now(); }
        else { shiftTime(Date.now() - pauseAt); paused = false; pauseAt = 0; }
        renderUi();
    }
    function dismissEnd() {
        if (state?.phase === "ended") { dismissedEnd = true; renderUi(); }
    }
    function restart() {
        if (!canManage()) return;
        if (paused) { shiftTime(Date.now() - pauseAt); paused = false; pauseAt = 0; }
        submitAction({ type: "restart" });
    }
    function nextLevel() {
        if (!canManage()) return;
        if (paused) { shiftTime(Date.now() - pauseAt); paused = false; pauseAt = 0; }
        submitAction({ type: "nextlevel" });
    }

    /* ---------------- events: mouse / touch / keyboard ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { restart(); return; }
        const toggle = t.closest("[data-cheat]");
        if (toggle) { toggleCheat(toggle.dataset.cheat, !cheats[toggle.dataset.cheat]); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const a = btn.dataset.act;
            if (a === "drop") attemptDrop();
            else if (a === "start") submitAction({ type: "start" });
            else if (a === "resume") togglePause(false);
            else if (a === "help-close") toggleHelp(false);
            else if (a === "cheat-close") toggleCheats(false);
            else if (a === "cheatwin") cheatWin();
            else if (a === "nextlevel") nextLevel();
            else if (a === "closeov") { if (uiOverlay) setOverlay(null); else dismissEnd(); }
            return;
        }
        if (t.matches && t.matches("[data-ov]") && uiOverlay) { setOverlay(null); return; }
        if (activeOverlay() === "end") dismissEnd();
    }
    function handlePointer(event) {
        event.preventDefault();
        attemptDrop();
    }
    function handleKey(e) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target.closest && e.target.closest("button,input,textarea") && (e.key === " " || e.key === "Enter")) return;
        switch (e.code) {
            case "KeyH": e.preventDefault(); toggleHelp(); return;
            case "KeyC": e.preventDefault(); if (!online && uiOverlay !== "help") toggleCheats(); return;
            case "KeyP":
                e.preventDefault();
                if (uiOverlay === "help") { toggleHelp(false); return; }
                if (uiOverlay === "cheat") { toggleCheats(false); return; }
                if (paused) { togglePause(false); return; }
                togglePause(true); return;
            case "Escape":
                e.preventDefault();
                if (uiOverlay === "help") { toggleHelp(false); return; }
                if (uiOverlay === "cheat") { toggleCheats(false); return; }
                if (paused) { togglePause(false); return; }
                dismissEnd(); return;
            case "KeyR": e.preventDefault(); restart(); return;
            case "Space": case "Enter": case "ArrowDown":
                e.preventDefault();
                if (uiOverlay === "help") { toggleHelp(false); return; }
                if (uiOverlay === "cheat") { toggleCheats(false); return; }
                if (paused) { togglePause(false); return; }
                if (!state) return;
                if (state.phase === "ready") { if (canManage()) submitAction({ type: "start" }); return; }
                if (state.phase === "ended") {
                    const me = mySeat();
                    const won = !!(state.result && state.result.winner === me && state.result.reason === "target");
                    if (won && !online && state.campaign && !cheated && canManage()) { nextLevel(); return; }
                    dismissEnd(); return;
                }
                attemptDrop(); return;
        }
    }
    function handleVis() {
        if (document.hidden && !online && state?.phase === "playing" && !paused) togglePause(true);
    }

    root.addEventListener("click", handleClick);
    svgEl.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    document.addEventListener("visibilitychange", handleVis);

    /* ---------------- loop animasi ---------------- */
    function frame() {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!state) return;
        if (state.phase === "playing" && state.spawn) {
            if (!online && state.turn === botSeat && !paused && !activeOverlay()) {
                botMaybeDrop(movingX(state, effNow(), slowF()), effNow());
            } else if (state.turn !== botSeat) botPlan = null;
        }
        renderBoard();
    }

    /* ---------------- inisialisasi mode ---------------- */
    const sub = (u) => { if (typeof u === "function") unsubs.push(u); };
    if (online) {
        sub(room.onRoom((next) => { roomData = next; renderUi(); }));
        if (room.isHost) {
            newRound(false); // host: buat ronde (seat & giliran pertama acak) lalu publish
            sub(room.onAction((action) => applyAction(action, state ? state.seats.guest : 1)));
        } else {
            sub(room.onState((next) => {
                if (!next) return;
                state = next;
                pendingDrop = false; botPlan = null;
                const d = state.turnStartedAt - Date.now();
                clockOffset = d > 0 ? d : Math.max(0, clockOffset - 50);
                render();
            }));
        }
    } else {
        newRound(false); // offline: coin toss kamu vs Bot
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            removeGameStyle(META.id);
            destroyed = true;
            cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            svgEl.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            document.removeEventListener("visibilitychange", handleVis);
            fxTimers.forEach(clearTimeout); fxTimers.clear();
            unsubs.forEach((u) => { try { u(); } catch (_) { } });
            root.replaceChildren();
        },
    };
}
