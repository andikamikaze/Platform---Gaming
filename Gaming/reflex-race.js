/* ==== GAME: reflex-race.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- reflex-race (.rr-) ---- */
.rr{--rr-bg:#fafafa;--rr-card:#fff;--rr-ink:#18181b;--rr-mut:#71717a;--rr-line:#e4e4e7;--rr-acc:#2563eb;--rr-good:#059669;--rr-bad:#dc2626;--rr-warn:#d97706}
.rr :where(svg,canvas,img){max-width:100%;height:auto}
.rr.game-fill{display:flex;flex-direction:column;gap:10px;width:100%}
.rr.game-fill > .game-panel[data-board]{position:relative;width:100%;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:0;border:1px solid var(--rr-line);border-radius:14px;background:var(--rr-bg);overflow:hidden;display:flex;flex-direction:column}
.rr .gui-board-top{gap:6px}
.rr-vs{font-style:normal;color:var(--rr-mut);padding:0 3px}
.rr-round-chip b{letter-spacing:.02em}
.rr-round-chip.match b{color:var(--rr-good)}
.rr-round-chip.nomatch b{color:var(--rr-warn)}
.rr-stage{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:10px;padding:10px;overflow:hidden}
.rr-topline{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;flex:none}
.rr-card{display:flex;align-items:center;gap:10px;padding:7px 14px 7px 9px;border:2px solid var(--rr-ink);border-radius:16px;background:var(--rr-card);box-shadow:0 2px 0 rgba(24,24,27,.12);min-width:0}
.rr-card-shape{display:flex;width:52px;height:52px;flex:none}
.rr-card-shape svg{width:100%;height:100%}
.rr-card-meta{display:flex;flex-direction:column;gap:1px;min-width:0}
.rr-card-kicker{font:700 10px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--rr-mut)}
.rr-card-meta b{font:800 15px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--rr-ink);white-space:nowrap}
.rr-roundtag{flex:none;font:800 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.08em;padding:7px 10px;border-radius:999px;border:1px solid var(--rr-line);background:#fff;color:var(--rr-mut)}
.rr-roundtag.match{color:var(--rr-good);border-color:rgba(5,150,105,.35);background:rgba(5,150,105,.08)}
.rr-roundtag.nomatch{color:var(--rr-warn);border-color:rgba(217,119,6,.35);background:rgba(217,119,6,.08)}
.rr-grid{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(56px,1fr);gap:9px;align-content:center;padding:2px}
.rr-obj{position:relative;display:flex;align-items:center;justify-content:center;min-height:56px;min-width:0;padding:7px;border:1px solid var(--rr-line);border-radius:13px;background:var(--rr-card);cursor:pointer;touch-action:manipulation;transition:transform .1s ease,box-shadow .12s ease,border-color .12s ease,opacity .15s ease;-webkit-tap-highlight-color:transparent}
.rr-obj:hover{border-color:#c4c4cc;box-shadow:0 2px 8px rgba(24,24,27,.06)}
.rr-obj:active{transform:scale(.97)}
.rr-obj:focus-visible{outline:2px solid var(--rr-acc);outline-offset:2px}
.rr-obj svg.rr-shape{width:min(58px,86%);height:auto;max-height:100%;display:block}
.rr-key{position:absolute;right:6px;bottom:5px;font:700 10px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#a1a1aa;pointer-events:none}
.rr-obj.good{border-color:var(--rr-good);box-shadow:0 0 0 3px rgba(5,150,105,.22)}
.rr-obj.bad{border-color:var(--rr-bad);box-shadow:0 0 0 3px rgba(220,38,38,.22)}
.rr-obj.shake{animation:rr-shake .3s ease}
.rr.locked .rr-grid{opacity:.55;pointer-events:none}
.rr-timer{flex:none;height:9px;border-radius:999px;background:#e4e4e7;overflow:hidden}
.rr-timer > i{display:block;height:100%;width:100%;border-radius:inherit;background:var(--rr-good);transition:width .08s linear,background .2s}
.rr-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
@keyframes rr-rise{0%{opacity:0;transform:translate(-50%,-20%) scale(.8)}18%{opacity:1;transform:translate(-50%,-55%) scale(1.05)}100%{opacity:0;transform:translate(-50%,-170%) scale(1)}}
.rr-float{position:absolute;left:50%;top:42%;font:900 22px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--rr-good);text-shadow:0 1px 0 #fff,0 0 8px rgba(255,255,255,.8);animation:rr-rise .8s ease forwards}
.rr-float.bad{color:var(--rr-bad)}
@keyframes rr-shake{20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
.rr-tut{border:1px solid var(--rr-line);border-radius:12px;padding:10px;margin:0 0 9px;background:#fff}
.rr-tut:last-child{margin-bottom:0}
.rr-tut-head{display:flex;align-items:center;gap:7px;margin-bottom:2px}
.rr-tut-no{flex:none;width:20px;height:20px;border-radius:6px;background:var(--rr-ink);color:#fff;font:700 11px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;align-items:center;justify-content:center}
.rr-tut-head b{font:700 13px/1.3 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--rr-ink)}
.rr-tut-sub{margin:0 0 8px;color:var(--rr-mut);font:500 12px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.rr-tut-row{display:flex;align-items:center;gap:8px;min-width:0}
.rr-tut-card{flex:none;display:flex;width:36px;height:36px;padding:3px;border:2px solid var(--rr-ink);border-radius:9px;background:#fff}
.rr-tut-card svg{width:100%;height:100%}
.rr-tut-arrow{flex:none;color:var(--rr-mut);font-weight:700}
.rr-tut-objs{display:flex;gap:5px;flex-wrap:wrap;min-width:0}
.rr-tut-obj{display:flex;width:32px;height:32px;padding:2px;border:1px solid var(--rr-line);border-radius:8px;background:#fff}
.rr-tut-obj.ans{border-color:var(--rr-good);box-shadow:0 0 0 2px rgba(5,150,105,.25)}
.rr-tut-obj svg{width:100%;height:100%}
.rr-over{margin:0 0 12px}
.rr-over-score{font:800 16px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--rr-ink);margin:0 0 4px}
.rr-over-note{margin:0;color:var(--rr-mut);font:500 12.5px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.rr-over-actions{display:flex;gap:8px;flex-wrap:wrap}
.rr .gui-btn.off{opacity:.55}
@media (max-width:480px){
  .rr-stage{gap:7px;padding:7px}
  .rr-grid{gap:6px}
  .rr-card{padding:5px 10px 5px 7px;gap:7px}
  .rr-card-shape{width:42px;height:42px}
  .rr-card-meta b{font-size:13px}
  .rr-obj{border-radius:11px;padding:5px}
}
`;

export const META = {
    id: "reflex-race", // harus sama dengan nama file (tanpa .js)
    name: "Reflex Race",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Tap the object that matches the card before the bot does. 100 handcrafted campaign levels, then endless 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><circle cx="16" cy="17" r="8" fill="currentColor"/><rect x="27" y="10" width="14" height="14" rx="3" fill="currentColor" opacity=".55"/><path d="M17 30l7 11H10z" fill="currentColor" opacity=".55"/><path d="M33 28l3 5 6 .8-4.4 4.2 1.1 6-5.7-3-5.7 3 1.1-6L24 33.8l6-.8z" fill="currentColor"/></svg>',
    bg: ["#e0f2fe", "#38bdf8"],
    bestKey: "reflexRaceBest",
};

/* =====================================================================
   Reflex Race - solo duel vs bot (campaign: 100 predefined + endless 101+)

   Level shape (stored as static literals below):
     { id, name, bot: { reactionMs, missRate, jitter }, targetPoints,
       boardSize, attrSet: { shapes, colors },
       mods: { lockoutMs, penalty, matchBias }, timeLimitSec }

   - boardSize        objects on the board for every round.
   - attrSet          how many distinct shapes / colors the level draws from.
   - bot.reactionMs   bot's mean tap delay for a round.
   - bot.missRate     chance the bot taps a wrong object (retries after lockout).
   - bot.jitter       +/- variation applied to reactionMs (0.2 = +/-20%).
   - targetPoints     first to this many points wins the match.
   - timeLimitSec     per-round timeout.
   - mods.matchBias   share of MATCH rounds (rest are NO-MATCH rounds).
   ===================================================================== */

/* ================= pure rules (tanpa DOM) ================= */

const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_SCHEMA = 1;
const PROGRESS_KEY = "reflexRaceCampaignV1";
const SETTINGS_KEY = "reflexRaceSettingsV1";
const HELP_KEY = "reflexRaceHelpSeenV1";
const LEGACY_KEYS = ["reflexRaceCampaign", "reflexRaceProgress", "reflexRaceLevel", "reflexRaceUnlocked"];

const SHAPES = ["circle", "square", "triangle", "diamond", "star"];
const SHAPE_NAMES = ["Circle", "Square", "Triangle", "Diamond", "Star"];
/* Okabe-Ito color-blind-safe palette. Shape outlines are also distinct. */
const COLORS = [
    { id: "blue", name: "Blue", hex: "#0072B2" },
    { id: "orange", name: "Orange", hex: "#E69F00" },
    { id: "green", name: "Green", hex: "#009E73" },
    { id: "pink", name: "Pink", hex: "#CC79A7" },
    { id: "red", name: "Red", hex: "#D55E00" },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r3 = (v) => Math.round(v * 1000) / 1000;

/* mulberry32 - deterministic RNG (same seed -> same round / endless level). */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function roundSeed(levelId, roundNo) {
    return (Math.imul(levelId, 2654435761) ^ Math.imul(roundNo, 2246822519)) >>> 0;
}

const LEVELS = [
  {"id":1,"name":"First Tap 1","bot":{"reactionMs":2600,"missRate":0.22,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":2,"name":"First Tap 2","bot":{"reactionMs":2550,"missRate":0.216,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":3,"name":"First Tap 3","bot":{"reactionMs":2500,"missRate":0.211,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":4,"name":"First Tap 4","bot":{"reactionMs":2450,"missRate":0.207,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":5,"name":"First Tap 5","bot":{"reactionMs":2400,"missRate":0.202,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":6,"name":"First Tap 6","bot":{"reactionMs":2350,"missRate":0.198,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":7,"name":"First Tap 7","bot":{"reactionMs":2300,"missRate":0.193,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":8,"name":"First Tap 8","bot":{"reactionMs":2250,"missRate":0.189,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":9,"name":"First Tap 9","bot":{"reactionMs":2200,"missRate":0.184,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":10,"name":"First Tap 10","bot":{"reactionMs":2150,"missRate":0.18,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":11,"name":"Quick Hands 1","bot":{"reactionMs":2050,"missRate":0.17,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":12,"name":"Quick Hands 2","bot":{"reactionMs":2014,"missRate":0.166,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":13,"name":"Quick Hands 3","bot":{"reactionMs":1979,"missRate":0.163,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":14,"name":"Quick Hands 4","bot":{"reactionMs":1943,"missRate":0.159,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":15,"name":"Quick Hands 5","bot":{"reactionMs":1907,"missRate":0.156,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":16,"name":"Quick Hands 6","bot":{"reactionMs":1871,"missRate":0.152,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":17,"name":"Quick Hands 7","bot":{"reactionMs":1836,"missRate":0.149,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":18,"name":"Quick Hands 8","bot":{"reactionMs":1800,"missRate":0.145,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":19,"name":"Quick Hands 9","bot":{"reactionMs":1764,"missRate":0.141,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":20,"name":"Quick Hands 10","bot":{"reactionMs":1729,"missRate":0.138,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":21,"name":"Quick Hands 11","bot":{"reactionMs":1693,"missRate":0.134,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":22,"name":"Quick Hands 12","bot":{"reactionMs":1657,"missRate":0.131,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":23,"name":"Quick Hands 13","bot":{"reactionMs":1621,"missRate":0.127,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":24,"name":"Quick Hands 14","bot":{"reactionMs":1586,"missRate":0.124,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":25,"name":"Quick Hands 15","bot":{"reactionMs":1550,"missRate":0.12,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":26,"name":"Sharp Eyes 1","bot":{"reactionMs":1500,"missRate":0.11,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":27,"name":"Sharp Eyes 2","bot":{"reactionMs":1479,"missRate":0.108,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":28,"name":"Sharp Eyes 3","bot":{"reactionMs":1458,"missRate":0.107,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":29,"name":"Sharp Eyes 4","bot":{"reactionMs":1437,"missRate":0.105,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":30,"name":"Sharp Eyes 5","bot":{"reactionMs":1416,"missRate":0.104,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":31,"name":"Sharp Eyes 6","bot":{"reactionMs":1395,"missRate":0.102,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":32,"name":"Sharp Eyes 7","bot":{"reactionMs":1374,"missRate":0.101,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":33,"name":"Sharp Eyes 8","bot":{"reactionMs":1353,"missRate":0.099,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":34,"name":"Sharp Eyes 9","bot":{"reactionMs":1332,"missRate":0.097,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":35,"name":"Sharp Eyes 10","bot":{"reactionMs":1311,"missRate":0.096,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":36,"name":"Sharp Eyes 11","bot":{"reactionMs":1289,"missRate":0.094,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":37,"name":"Sharp Eyes 12","bot":{"reactionMs":1268,"missRate":0.093,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":38,"name":"Sharp Eyes 13","bot":{"reactionMs":1247,"missRate":0.091,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":39,"name":"Sharp Eyes 14","bot":{"reactionMs":1226,"missRate":0.089,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":40,"name":"Sharp Eyes 15","bot":{"reactionMs":1205,"missRate":0.088,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":41,"name":"Sharp Eyes 16","bot":{"reactionMs":1184,"missRate":0.086,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":42,"name":"Sharp Eyes 17","bot":{"reactionMs":1163,"missRate":0.085,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":43,"name":"Sharp Eyes 18","bot":{"reactionMs":1142,"missRate":0.083,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":44,"name":"Sharp Eyes 19","bot":{"reactionMs":1121,"missRate":0.082,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":45,"name":"Sharp Eyes 20","bot":{"reactionMs":1100,"missRate":0.08,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":46,"name":"Fast Lane 1","bot":{"reactionMs":1050,"missRate":0.07,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":47,"name":"Fast Lane 2","bot":{"reactionMs":1039,"missRate":0.069,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":48,"name":"Fast Lane 3","bot":{"reactionMs":1029,"missRate":0.068,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":49,"name":"Fast Lane 4","bot":{"reactionMs":1018,"missRate":0.068,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":50,"name":"Fast Lane 5","bot":{"reactionMs":1008,"missRate":0.067,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":51,"name":"Fast Lane 6","bot":{"reactionMs":997,"missRate":0.066,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":52,"name":"Fast Lane 7","bot":{"reactionMs":987,"missRate":0.065,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":53,"name":"Fast Lane 8","bot":{"reactionMs":976,"missRate":0.064,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":54,"name":"Fast Lane 9","bot":{"reactionMs":966,"missRate":0.064,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":55,"name":"Fast Lane 10","bot":{"reactionMs":955,"missRate":0.063,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":56,"name":"Fast Lane 11","bot":{"reactionMs":945,"missRate":0.062,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":57,"name":"Fast Lane 12","bot":{"reactionMs":934,"missRate":0.061,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":58,"name":"Fast Lane 13","bot":{"reactionMs":924,"missRate":0.061,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":59,"name":"Fast Lane 14","bot":{"reactionMs":913,"missRate":0.06,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":60,"name":"Fast Lane 15","bot":{"reactionMs":903,"missRate":0.059,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":61,"name":"Fast Lane 16","bot":{"reactionMs":892,"missRate":0.058,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":62,"name":"Fast Lane 17","bot":{"reactionMs":882,"missRate":0.057,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":63,"name":"Fast Lane 18","bot":{"reactionMs":871,"missRate":0.057,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":64,"name":"Fast Lane 19","bot":{"reactionMs":861,"missRate":0.056,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":65,"name":"Fast Lane 20","bot":{"reactionMs":850,"missRate":0.055,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":66,"name":"Overdrive 1","bot":{"reactionMs":820,"missRate":0.05,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":67,"name":"Overdrive 2","bot":{"reactionMs":813,"missRate":0.049,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":68,"name":"Overdrive 3","bot":{"reactionMs":806,"missRate":0.049,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":69,"name":"Overdrive 4","bot":{"reactionMs":799,"missRate":0.048,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":70,"name":"Overdrive 5","bot":{"reactionMs":793,"missRate":0.048,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":71,"name":"Overdrive 6","bot":{"reactionMs":786,"missRate":0.047,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":72,"name":"Overdrive 7","bot":{"reactionMs":779,"missRate":0.047,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":73,"name":"Overdrive 8","bot":{"reactionMs":772,"missRate":0.046,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":74,"name":"Overdrive 9","bot":{"reactionMs":765,"missRate":0.046,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":75,"name":"Overdrive 10","bot":{"reactionMs":758,"missRate":0.045,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":76,"name":"Overdrive 11","bot":{"reactionMs":752,"missRate":0.045,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":77,"name":"Overdrive 12","bot":{"reactionMs":745,"missRate":0.044,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":78,"name":"Overdrive 13","bot":{"reactionMs":738,"missRate":0.044,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":79,"name":"Overdrive 14","bot":{"reactionMs":731,"missRate":0.043,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":80,"name":"Overdrive 15","bot":{"reactionMs":724,"missRate":0.043,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":81,"name":"Overdrive 16","bot":{"reactionMs":717,"missRate":0.042,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":82,"name":"Overdrive 17","bot":{"reactionMs":711,"missRate":0.042,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":83,"name":"Overdrive 18","bot":{"reactionMs":704,"missRate":0.041,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":84,"name":"Overdrive 19","bot":{"reactionMs":697,"missRate":0.041,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":85,"name":"Overdrive 20","bot":{"reactionMs":690,"missRate":0.04,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":86,"name":"Reflex Master 1","bot":{"reactionMs":680,"missRate":0.04,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":87,"name":"Reflex Master 2","bot":{"reactionMs":667,"missRate":0.04,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":88,"name":"Reflex Master 3","bot":{"reactionMs":654,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":89,"name":"Reflex Master 4","bot":{"reactionMs":641,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":90,"name":"Reflex Master 5","bot":{"reactionMs":629,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":91,"name":"Reflex Master 6","bot":{"reactionMs":616,"missRate":0.038,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":92,"name":"Reflex Master 7","bot":{"reactionMs":603,"missRate":0.038,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":93,"name":"Reflex Master 8","bot":{"reactionMs":590,"missRate":0.038,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":94,"name":"Reflex Master 9","bot":{"reactionMs":577,"missRate":0.037,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":95,"name":"Reflex Master 10","bot":{"reactionMs":564,"missRate":0.037,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":96,"name":"Reflex Master 11","bot":{"reactionMs":551,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":97,"name":"Reflex Master 12","bot":{"reactionMs":539,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":98,"name":"Reflex Master 13","bot":{"reactionMs":526,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":99,"name":"Reflex Master 14","bot":{"reactionMs":513,"missRate":0.035,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":100,"name":"Reflex Master 15","bot":{"reactionMs":500,"missRate":0.035,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
];

/* Endless 101+ - deterministic from the level number, clamped to fairness caps:
   bot never faster than 495ms, never fewer than 6s per round, target <= 8. */
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_LEVELS + 1, n | 0);
    const k = num - CAMPAIGN_LEVELS;
    const rng = mulberry32((num * 2654435761) >>> 0);
    const tier = Math.min(k, 500);
    const reactionMs = clamp(Math.round(505 - tier * 0.02), 495, 505);
    const missRate = clamp(r3(0.045 - tier * 0.00003), 0.03, 0.045);
    const targetPoints = clamp(6 + Math.floor(tier / 30), 6, 8);
    const boardSize = clamp(8 + Math.floor(tier / 50), 8, 9);
    const timeLimitSec = Math.max(6, 7 - Math.floor(tier / 150));
    return {
        id: num,
        name: "Endless " + k,
        endless: true,
        bot: {
            reactionMs: clamp(reactionMs + Math.round(rng() * 8), 495, 520),
            missRate: clamp(r3(missRate + rng() * 0.003), 0.03, 0.05),
            jitter: r3(0.18 + rng() * 0.02),
        },
        targetPoints,
        boardSize,
        attrSet: { shapes: 5, colors: 5 },
        mods: { lockoutMs: 1500, penalty: 1, matchBias: 0.5 },
        timeLimitSec,
    };
}

function levelFor(n) {
    const num = Math.max(1, Math.floor(Number(n) || 1));
    if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
    return generateEndlessLevel(num);
}

function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
}

/* Round generator. `forceMatch` (true/false) is used by the tutorial and by tests.
   Invariant: MATCH round -> exactly one object shares BOTH attributes and every
   other object shares exactly one; NO-MATCH round -> no object shares both,
   exactly one shares neither, every other object shares exactly one. */
function generateRound(def, seed, forceMatch) {
    const rng = mulberry32(seed >>> 0);
    const shapes = def.attrSet.shapes;
    const colors = def.attrSet.colors;
    const size = def.boardSize;
    const roll = rng();
    const isMatch = typeof forceMatch === "boolean" ? forceMatch : roll < (def.mods.matchBias ?? 0.5);
    const card = { shape: (rng() * shapes) | 0, color: (rng() * colors) | 0 };
    const objects = [];
    const push = (s, c) => { objects.push({ shape: s, color: c }); };

    if (isMatch) {
        push(card.shape, card.color);
        const pool = [];
        for (let c = 0; c < colors; c++) if (c !== card.color) pool.push({ shape: card.shape, color: c, kind: "s" });
        for (let s = 0; s < shapes; s++) if (s !== card.shape) pool.push({ shape: s, color: card.color, kind: "c" });
        shuffle(pool, rng);
        const sameShape = pool.filter((o) => o.kind === "s");
        const sameColor = pool.filter((o) => o.kind === "c");
        let flip = rng() < 0.5;
        while (objects.length < size) {
            let pick = flip ? sameShape.pop() : sameColor.pop();
            if (!pick) pick = flip ? sameColor.pop() : sameShape.pop();
            flip = !flip;
            if (pick) push(pick.shape, pick.color);
            else {
                const src = objects[1 + ((rng() * (objects.length - 1)) | 0)];
                objects.push({ shape: src.shape, color: src.color });
            }
        }
    } else {
        const neither = [];
        for (let s = 0; s < shapes; s++) {
            if (s === card.shape) continue;
            for (let c = 0; c < colors; c++) if (c !== card.color) neither.push({ shape: s, color: c });
        }
        const odd = neither[(rng() * neither.length) | 0];
        push(odd.shape, odd.color);
        const pool = [];
        for (let c = 0; c < colors; c++) if (c !== card.color) pool.push({ shape: card.shape, color: c, kind: "s" });
        for (let s = 0; s < shapes; s++) if (s !== card.shape) pool.push({ shape: s, color: card.color, kind: "c" });
        shuffle(pool, rng);
        const sameShape = pool.filter((o) => o.kind === "s");
        const sameColor = pool.filter((o) => o.kind === "c");
        let flip = rng() < 0.5;
        while (objects.length < size) {
            let pick = flip ? sameShape.pop() : sameColor.pop();
            if (!pick) pick = flip ? sameColor.pop() : sameShape.pop();
            flip = !flip;
            if (pick) push(pick.shape, pick.color);
            else {
                const src = objects[1 + ((rng() * (objects.length - 1)) | 0)];
                objects.push({ shape: src.shape, color: src.color });
            }
        }
    }
    shuffle(objects, rng);
    const answerIndex = objects.findIndex((o) => (isMatch
        ? o.shape === card.shape && o.color === card.color
        : o.shape !== card.shape && o.color !== card.color));
    return { card, objects, answerIndex, isMatch };
}

/* Returns an error string when the round breaks the exactly-one-answer invariant. */
function validateRound(round, def) {
    if (!round) return "missing round";
    if (!(round.card.shape >= 0 && round.card.shape < def.attrSet.shapes)) return "card shape";
    if (!(round.card.color >= 0 && round.card.color < def.attrSet.colors)) return "card color";
    if (round.objects.length !== def.boardSize) return "board size";
    let both = 0, one = 0, neither = 0;
    for (const o of round.objects) {
        if (!(o.shape >= 0 && o.shape < def.attrSet.shapes)) return "object shape";
        if (!(o.color >= 0 && o.color < def.attrSet.colors)) return "object color";
        const sm = o.shape === round.card.shape;
        const cm = o.color === round.card.color;
        if (sm && cm) both++;
        else if (sm || cm) one++;
        else neither++;
    }
    if (round.isMatch) {
        if (both !== 1) return "match both=" + both;
        if (neither !== 0) return "match neither=" + neither;
        if (one !== def.boardSize - 1) return "match one=" + one;
        const a = round.objects[round.answerIndex];
        if (!a || a.shape !== round.card.shape || a.color !== round.card.color) return "match answer";
    } else {
        if (both !== 0) return "nomatch both=" + both;
        if (neither !== 1) return "nomatch neither=" + neither;
        if (one !== def.boardSize - 1) return "nomatch one=" + one;
        const a = round.objects[round.answerIndex];
        if (!a || a.shape === round.card.shape || a.color === round.card.color) return "nomatch answer";
    }
    return null;
}

/* Reference duel simulation for fairness checks.
   "Perfect-ish player": 340ms base + visual search cost that grows with board
   size and attribute count, +/-15% variation. The bot uses the level's
   reactionMs/jitter/missRate and the real lockout + penalty rules. */
function playerRoundMs(def, rng) {
    const search = (def.boardSize - 6) * 22 + ((def.attrSet.shapes + def.attrSet.colors) - 7) * 25;
    return (340 + search) * (0.85 + rng() * 0.3);
}

function simulateDuel(def, seed) {
    const rng = mulberry32(seed >>> 0);
    const scores = [0, 0];
    const target = def.targetPoints;
    const maxRounds = target * 4;
    let sudden = false;
    for (let round = 1; round < 500; round++) {
        const pTime = playerRoundMs(def, rng);
        let botTime = 0, botDone = false, attempts = 0;
        while (attempts < 3) {
            botTime += def.bot.reactionMs * (1 + def.bot.jitter * (rng() * 2 - 1));
            if (botTime > def.timeLimitSec * 1000) break;
            if (rng() < def.bot.missRate) {
                botTime += def.mods.lockoutMs;
                scores[1] = Math.max(0, scores[1] - def.mods.penalty);
                attempts++;
                continue;
            }
            botDone = true;
            break;
        }
        const playerInTime = pTime <= def.timeLimitSec * 1000;
        let winner = -1;
        if (botDone && botTime < pTime) winner = 1;
        else if (playerInTime) winner = 0;
        else if (botDone) winner = 1;
        if (winner >= 0) scores[winner]++;
        if (sudden) {
            if (winner === 0) return "player";
            if (winner === 1) return "bot";
            continue;
        }
        if (scores[0] >= target) return "player";
        if (scores[1] >= target) return "bot";
        if (round >= maxRounds) {
            if (scores[0] === scores[1]) sudden = true;
            else return scores[0] > scores[1] ? "player" : "bot";
        }
    }
    return "draw";
}

/* ---------- campaign progress ---------- */
function freshProgress() {
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 1, wins: 0 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
        if (!raw || raw.schema !== CAMPAIGN_SCHEMA) return freshProgress();
        return {
            schema: CAMPAIGN_SCHEMA,
            unlocked: clamp(Math.floor(Number(raw.unlocked) || 1), 1, 99999),
            bestLevel: clamp(Math.floor(Number(raw.bestLevel) || 1), 1, 99999),
            wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
        };
    } catch (e) { return freshProgress(); }
}
function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: CAMPAIGN_SCHEMA,
            unlocked: clamp(p.unlocked | 0 || 1, 1, 99999),
            bestLevel: clamp(p.bestLevel | 0 || 1, 1, 99999),
            wins: Math.max(0, p.wins | 0),
        }));
    } catch (e) { /* storage unavailable */ }
}
function clearLegacyProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (e) { /* storage unavailable */ }
}

/* ---------- shape art ---------- */
const SHAPE_PATHS = [
    '<circle cx="50" cy="50" r="34"/>',
    '<rect x="17" y="17" width="66" height="66" rx="10"/>',
    '<path d="M50 13 87 84H13Z"/>',
    '<path d="M50 10 90 50 50 90 10 50Z"/>',
    '<path d="M50 8 61.8 38.4 94 40.2 69 60.6 77.4 92 50 73.8 22.6 92 31 60.6 6 40.2 38.2 38.4Z"/>',
];
function shapeSVG(shape, color, cls) {
    const i = clamp(shape | 0, 0, SHAPES.length - 1);
    return '<svg class="rr-shape ' + (cls || "") + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
        '<g fill="' + color + '" stroke="#27272a" stroke-width="4" stroke-linejoin="round">' + SHAPE_PATHS[i] + "</g></svg>";
}
const colorOf = (i) => COLORS[clamp(i | 0, 0, COLORS.length - 1)];
const objectLabel = (o) => colorOf(o.color).name + " " + SHAPE_NAMES[clamp(o.shape | 0, 0, SHAPE_NAMES.length - 1)].toLowerCase();

/* ================= mount ================= */

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    clearLegacyProgress();
    const { onExit = () => { } } = context;

    let progress = loadProgress();
    let settings = loadSettings();
    let state = null;
    let campaignLevel = progress.unlocked;
    let helpOpen = false;
    let paused = false;
    let disposed = false;
    let intervalId = 0;
    let lastTick = Date.now();
    const fxTimers = new Set();

    function loadSettings() {
        try {
            const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
            return { sound: raw.sound !== false, vibration: raw.vibration !== false };
        } catch (e) { return { sound: true, vibration: true }; }
    }
    function saveSettings() {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* storage unavailable */ }
    }
    function helpSeen() {
        try { return localStorage.getItem(HELP_KEY) === "1"; } catch (e) { return true; }
    }
    function markHelpSeen() {
        try { localStorage.setItem(HELP_KEY, "1"); } catch (e) { /* storage unavailable */ }
    }

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
        prefix: "rr",
        boardClass: "rr-panel",
        category: META.category,
        hud: { hiddenChips: ["level", "score", "best", "wave", "hp"] },
        info: [
            { raw: '<span class="gui-chip" aria-live="polite"><i class="game-status-dot" data-status-dot></i><span data-status>Ready</span></span>' },
            { raw: '<span class="gui-chip">LEVEL <b data-level>1</b></span>' },
            { raw: '<span class="gui-chip">YOU <b data-score0>0</b><i class="rr-vs">:</i><b data-score1>0</b> BOT</span>' },
            { raw: '<span class="gui-chip">TARGET <b data-target>5</b></span>' },
            { raw: '<span class="gui-chip rr-round-chip" data-roundchip>ROUND <b data-roundtype>-</b></span>' },
            { raw: '<span class="gui-chip">BEST LV <b data-best>1</b></span>' },
        ],
        controls: [
            { label: "Sound", icon: "volume", attrs: 'data-sound aria-pressed="true"' },
            { label: "Vibrate", icon: "bell", attrs: 'data-vibe aria-pressed="true"' },
        ],
        board: {
            type: "builder",
            build(board) {
                board.insertAdjacentHTML("beforeend",
                    '<div class="rr-stage">' +
                    '<div class="rr-topline">' +
                    '<div class="rr-card" data-card>' +
                    '<span class="rr-card-shape" data-card-shape></span>' +
                    '<span class="rr-card-meta"><span class="rr-card-kicker" data-card-kicker>MATCH BOTH</span><b data-card-label>-</b></span>' +
                    "</div>" +
                    '<span class="rr-roundtag" data-roundtag>MATCH</span>' +
                    "</div>" +
                    '<div class="rr-grid" data-grid role="group" aria-label="Pilih objek yang cocok"></div>' +
                    '<div class="rr-timer" aria-hidden="true"><i data-timerbar></i></div>' +
                    '<div class="rr-fx" data-fx></div>' +
                    "</div>");
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Tutorial",
                        items: [
                            '<div class="rr-tut" data-tut="0"></div>',
                            '<div class="rr-tut" data-tut="1"></div>',
                            '<div class="rr-tut" data-tut="2"></div>',
                        ],
                    },
                    {
                        title: "Rules",
                        items: [
                            "Each round shows a <b>card</b> (one shape + one color) and a board of objects.",
                            "<b>MATCH</b> round: exactly one object matches the card in <b>both</b> shape and color. Every other object shares exactly one attribute.",
                            "<b>NO MATCH</b> round: no object matches both. Tap the only object that matches <b>neither</b> attribute.",
                            "First correct tap scores <b>1 point</b>. Wrong tap: <b>-1 point</b> (never below 0) and a <b>1.5s lockout</b>.",
                            "First to the target score wins. Round timeout gives no point. A tie at the safety cap goes to <b>sudden death</b>.",
                            "Keyboard: <b>1-9</b> tap an object, <b>H</b> help, <b>P</b>/Esc pause, <b>R</b> restart.",
                        ],
                    },
                ],
                note: "Progress is saved automatically when you win a level.",
                primary: "Start", primaryAction: "help-start",
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            over: {
                title: '<span data-over="title">Match over</span>',
                body: '<div class="rr-over"><p class="rr-over-score" data-over="score"></p><p class="rr-over-note" data-over="note"></p></div>' +
                    '<div class="rr-over-actions">' +
                    '<button class="gui-btn gui-primary" type="button" data-next>Next level</button>' +
                    '<button class="gui-btn gui-primary" type="button" data-retry>Retry</button>' +
                    '<button class="gui-btn" type="button" data-exit>Exit</button>' +
                    "</div>",
            },
        },
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const gridEl = $("[data-grid]");
    const cardShapeEl = $("[data-card-shape]");
    const cardLabelEl = $("[data-card-label]");
    const cardKickerEl = $("[data-card-kicker]");
    const roundTagEl = $("[data-roundtag]");
    const timerBarEl = $("[data-timerbar]");
    const fxEl = $("[data-fx]");
    const roundChipEl = $("[data-roundchip]");
    const hud = {
        level: $("[data-level]"),
        score0: $("[data-score0]"),
        score1: $("[data-score1]"),
        target: $("[data-target]"),
        roundtype: $("[data-roundtype]"),
        best: $("[data-best]"),
        status: $("[data-status]"),
        dot: $("[data-status-dot]"),
    };
    const ov = {
        help: $('[data-ov="help"]'),
        pause: $('[data-ov="pause"]'),
        over: $('[data-ov="over"]'),
    };
    const overTitle = $('[data-over="title"]');
    const overScore = $('[data-over="score"]');
    const overNote = $('[data-over="note"]');
    const nextBtn = $("[data-next]");
    const retryBtn = $("[data-retry]");
    const soundBtn = $("[data-sound]");
    const vibeBtn = $("[data-vibe]");
    const helpStartBtn = $("[data-help-start]");

    /* ---------- audio / haptics ---------- */
    let audio = null;
    function tone(freq, dur, type, gain, delay) {
        if (!settings.sound) return;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            audio = audio || new AC();
            if (audio.state === "suspended") audio.resume();
            const t0 = audio.currentTime + (delay || 0);
            const osc = audio.createOscillator();
            const g = audio.createGain();
            osc.type = type || "sine";
            osc.frequency.setValueAtTime(freq, t0);
            g.gain.setValueAtTime(gain || 0.035, t0);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(g).connect(audio.destination);
            osc.start(t0);
            osc.stop(t0 + dur + 0.02);
        } catch (e) { /* audio unavailable */ }
    }
    function buzz(pattern) {
        if (!settings.vibration) return;
        try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* haptics unavailable */ }
    }
    const sfx = {
        good() { tone(660, 0.08, "triangle", 0.04); tone(990, 0.1, "triangle", 0.035, 0.07); buzz(25); },
        bad() { tone(150, 0.16, "sawtooth", 0.045); buzz([40, 40, 40]); },
        bot() { tone(300, 0.12, "sine", 0.03); },
        win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, "triangle", 0.04, i * 0.1)); buzz([30, 50, 30]); },
        lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.16, "sine", 0.035, i * 0.12)); },
        tick() { tone(880, 0.05, "square", 0.02); },
    };

    /* ---------- helpers ---------- */
    function frozen() {
        return paused || helpOpen || !state || state.phase !== "playing";
    }
    function flashFloat(text, bad) {
        const el = document.createElement("div");
        el.className = "rr-float" + (bad ? " bad" : "");
        el.textContent = text;
        fxEl.appendChild(el);
        const t = setTimeout(() => {
            fxTimers.delete(t);
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 820);
        fxTimers.add(t);
    }
    function levelLabel(n) {
        return String(n) + (n > CAMPAIGN_LEVELS ? "+" : "");
    }

    /* ---------- match / round state ---------- */
    function createMatch(levelNum) {
        const def = levelFor(levelNum);
        return {
            level: def.id,
            def,
            target: def.targetPoints,
            maxRounds: Math.max(8, def.targetPoints * 4),
            scores: [0, 0],
            roundNo: 0,
            roundActive: false,
            suddenDeath: false,
            phase: "playing",
            winner: null,
            card: null,
            objects: [],
            answerIndex: -1,
            isMatch: true,
            roundLeft: 0,
            elapsed: 0,
            gapLeft: 0,
            lockout: [0, 0],
            botNext: 0,
            botAttempts: 0,
            botRng: null,
            lastResult: null,
        };
    }

    function startLevel(levelNum) {
        campaignLevel = Math.max(1, Math.floor(Number(levelNum) || 1));
        state = createMatch(campaignLevel);
        helpOpen = false;
        paused = false;
        startRound();
        render();
    }

    function startRound() {
        const def = state.def;
        state.roundNo++;
        const seed = roundSeed(def.id, state.roundNo);
        const round = generateRound(def, seed);
        state.card = round.card;
        state.objects = round.objects;
        state.answerIndex = round.answerIndex;
        state.isMatch = round.isMatch;
        state.roundLeft = def.timeLimitSec * 1000;
        state.elapsed = 0;
        state.lockout[0] = 0;
        state.lockout[1] = 0;
        state.botAttempts = 0;
        state.botRng = mulberry32((seed ^ 0xa5a5a5a5) >>> 0);
        state.botNext = def.bot.reactionMs * (1 - def.bot.jitter + state.botRng() * def.bot.jitter * 2);
        state.roundActive = true;
        state.lastResult = null;
        renderRound();
        renderHud();
        renderOverlayState();
    }

    function penalize(seat) {
        state.scores[seat] = Math.max(0, state.scores[seat] - state.def.mods.penalty);
        state.lockout[seat] = state.def.mods.lockoutMs;
        if (seat === 0) {
            sfx.bad();
            flashFloat("-" + state.def.mods.penalty, true);
            root.querySelector(".rr-app, .rr")?.classList.add("locked");
        }
    }

    function scorePoint(seat) {
        state.scores[seat] += 1;
        if (seat === 0) { sfx.good(); flashFloat("+1", false); }
        else { sfx.bot(); flashFloat("BOT +1", true); }
        endRound(seat, "tap");
    }

    function endRound(seat, reason) {
        if (!state.roundActive) return;
        state.roundActive = false;
        state.lastResult = { seat, reason };
        state.gapLeft = seat >= 0 ? 850 : 650;
        root.querySelector(".rr")?.classList.remove("locked");
        renderHud();
        checkMatchEnd(seat);
        renderOverlayState();
    }

    function checkMatchEnd(seat) {
        if (state.phase !== "playing") return;
        if (state.suddenDeath) {
            if (seat >= 0) endMatch(seat);
            return;
        }
        if (seat >= 0 && state.scores[seat] >= state.target) { endMatch(seat); return; }
        if (state.roundNo >= state.maxRounds) {
            if (state.scores[0] === state.scores[1]) state.suddenDeath = true;
            else { endMatch(state.scores[0] > state.scores[1] ? 0 : 1); return; }
        }
        if (state.roundNo >= state.maxRounds + 12) endMatch(-1);
    }

    function recordWin(level) {
        const next = level + 1;
        if (next > progress.unlocked) progress.unlocked = next;
        progress.bestLevel = Math.max(progress.bestLevel, level);
        progress.wins += 1;
        saveProgress(progress);
        try { localStorage.setItem(META.bestKey, String(progress.bestLevel)); } catch (e) { /* storage unavailable */ }
    }

    function endMatch(winner) {
        state.phase = "over";
        state.winner = winner;
        state.roundActive = false;
        if (winner === 0) { recordWin(state.level); sfx.win(); }
        else if (winner === 1) sfx.lose();
        render();
    }

    function tapObject(index) {
        if (frozen() || !state.roundActive) return;
        if (state.lockout[0] > 0) return;
        const btn = gridEl.querySelector('[data-obj="' + index + '"]');
        if (index === state.answerIndex) {
            if (btn) btn.classList.add("good");
            scorePoint(0);
        } else {
            if (btn) {
                btn.classList.add("bad", "shake");
                const t = setTimeout(() => {
                    fxTimers.delete(t);
                    btn.classList.remove("bad", "shake");
                }, 450);
                fxTimers.add(t);
            }
            penalize(0);
            renderHud();
        }
    }

    function botAct() {
        const def = state.def;
        if (state.botAttempts >= 3) return;
        state.botAttempts++;
        const miss = state.botRng() < def.bot.missRate;
        if (miss) {
            const wrong = [];
            for (let i = 0; i < state.objects.length; i++) if (i !== state.answerIndex) wrong.push(i);
            const idx = wrong[(state.botRng() * wrong.length) | 0];
            const btn = gridEl.querySelector('[data-obj="' + idx + '"]');
            if (btn) {
                btn.classList.add("bad");
                const t = setTimeout(() => {
                    fxTimers.delete(t);
                    btn.classList.remove("bad");
                }, 450);
                fxTimers.add(t);
            }
            penalize(1);
            state.botNext = state.elapsed + def.mods.lockoutMs + def.bot.reactionMs * (1 - def.bot.jitter + state.botRng() * def.bot.jitter * 2);
            renderHud();
        } else {
            scorePoint(1);
        }
    }

    /* ---------- tick loop ---------- */
    function tick() {
        const now = Date.now();
        const dt = Math.min(250, Math.max(0, now - lastTick));
        lastTick = now;
        if (disposed || frozen()) { renderTick(); return; }
        state.elapsed += dt;
        state.roundLeft = Math.max(0, state.roundLeft - dt);
        for (let i = 0; i < 2; i++) state.lockout[i] = Math.max(0, state.lockout[i] - dt);
        if (state.roundActive) {
            if (state.lockout[1] <= 0 && state.elapsed >= state.botNext) botAct();
            if (state.roundActive && state.roundLeft <= 0) endRound(-1, "timeout");
        } else if (state.phase === "playing") {
            state.gapLeft -= dt;
            if (state.gapLeft <= 0) startRound();
        }
        renderTick();
    }

    /* ---------- render ---------- */
    function renderRound() {
        const card = state.card;
        cardShapeEl.innerHTML = shapeSVG(card.shape, colorOf(card.color).hex);
        cardLabelEl.textContent = objectLabel(card);
        cardKickerEl.textContent = state.isMatch ? "MATCH BOTH" : "AVOID BOTH";
        roundTagEl.textContent = state.isMatch ? "MATCH" : "NO MATCH";
        roundTagEl.className = "rr-roundtag " + (state.isMatch ? "match" : "nomatch");
        gridEl.innerHTML = state.objects.map((o, i) =>
            '<button class="rr-obj" type="button" data-obj="' + i + '" aria-label="' + (i + 1) + ': ' + objectLabel(o) + '">' +
            shapeSVG(o.shape, colorOf(o.color).hex) +
            '<span class="rr-key" aria-hidden="true">' + (i + 1) + "</span></button>"
        ).join("");
        timerBarEl.style.width = "100%";
        timerBarEl.style.background = "var(--rr-good)";
    }

    function renderHud() {
        hud.level.textContent = state ? levelLabel(state.level) : levelLabel(progress.unlocked);
        hud.score0.textContent = state ? state.scores[0] : 0;
        hud.score1.textContent = state ? state.scores[1] : 0;
        hud.target.textContent = state ? state.target : "-";
        hud.roundtype.textContent = state && state.card ? (state.isMatch ? "MATCH" : "NO MATCH") : "-";
        hud.best.textContent = levelLabel(progress.unlocked);
        if (roundChipEl) roundChipEl.className = "gui-chip rr-round-chip " + (state && state.isMatch ? "match" : state ? "nomatch" : "");
    }

    function statusInfo() {
        if (!state) return { text: "Ready", dot: "#a1a1aa" };
        if (state.phase === "over") {
            if (state.winner === 0) return { text: "You win!", dot: "#059669" };
            if (state.winner === 1) return { text: "Bot wins", dot: "#dc2626" };
            return { text: "Draw", dot: "#a1a1aa" };
        }
        if (helpOpen) return { text: "Guide", dot: "#2563eb" };
        if (paused) return { text: "Paused", dot: "#d97706" };
        if (!state.roundActive) {
            const res = state.lastResult;
            if (res) {
                if (res.seat === 0) return { text: "Point for you!", dot: "#059669" };
                if (res.seat === 1) return { text: "Point for bot", dot: "#dc2626" };
                return { text: "Too slow - no point", dot: "#a1a1aa" };
            }
            return { text: "Get ready", dot: "#a1a1aa" };
        }
        if (state.lockout[0] > 0) return { text: "Locked " + (state.lockout[0] / 1000).toFixed(1) + "s", dot: "#dc2626" };
        if (state.suddenDeath) return { text: "Sudden death!", dot: "#d97706" };
        return { text: state.isMatch ? "Find the exact match" : "Find the mismatch", dot: "#059669" };
    }

    function renderTick() {
        if (!state) return;
        const pct = state.roundLeft / (state.def.timeLimitSec * 1000);
        timerBarEl.style.width = clamp(pct * 100, 0, 100) + "%";
        timerBarEl.style.background = pct < 0.28 ? "var(--rr-bad)" : pct < 0.55 ? "var(--rr-warn)" : "var(--rr-good)";
        const info = statusInfo();
        hud.status.textContent = info.text;
        if (hud.dot) hud.dot.style.background = info.dot;
        hud.score0.textContent = state.scores[0];
        hud.score1.textContent = state.scores[1];
        const locked = state.roundActive && state.lockout[0] > 0;
        root.querySelector(".rr")?.classList.toggle("locked", locked);
    }

    function renderOverlayState() {
        const over = !!state && state.phase === "over";
        ov.help.hidden = !helpOpen;
        ov.pause.hidden = !paused || helpOpen || over;
        ov.over.hidden = !over || paused || helpOpen;
        if (over) {
            const w = state.winner;
            overTitle.textContent = w === 0 ? "You win!" : w === 1 ? "Bot wins" : "Draw";
            overTitle.style.color = w === 0 ? "var(--rr-good)" : w === 1 ? "var(--rr-bad)" : "";
            overScore.textContent = "You " + state.scores[0] + " : " + state.scores[1] + " Bot - Level " + levelLabel(state.level);
            overNote.textContent = w === 0
                ? (state.level >= CAMPAIGN_LEVELS ? "Campaign 100 cleared - endless 101+ unlocked!" : "Level " + (state.level + 1) + " unlocked.")
                : w === 1 ? "The bot took it. Retry the level - progress is safe." : "No winner. Retry to keep going.";
            nextBtn.hidden = w !== 0;
            retryBtn.hidden = w === 0;
        }
        if (helpStartBtn) helpStartBtn.textContent = state ? "Resume" : "Start";
        soundBtn.classList.toggle("off", !settings.sound);
        soundBtn.setAttribute("aria-pressed", settings.sound ? "true" : "false");
        vibeBtn.classList.toggle("off", !settings.vibration);
        vibeBtn.setAttribute("aria-pressed", settings.vibration ? "true" : "false");
    }

    function render() {
        if (disposed) return;
        renderHud();
        renderTick();
        renderOverlayState();
    }

    /* ---------- overlays / controls ---------- */
    function openHelp() {
        helpOpen = true;
        render();
    }
    function closeHelp() {
        helpOpen = false;
        markHelpSeen();
        if (!state) startLevel(campaignLevel);
        else render();
    }
    function togglePause(force) {
        if (!state || state.phase === "over") return;
        paused = typeof force === "boolean" ? force : !paused;
        render();
    }
    function restartLevel() {
        startLevel(state ? state.level : campaignLevel);
    }

    /* ---------- tutorial cards ---------- */
    function tutorialHTML(def, round, title, sub, no) {
        const objs = round.objects.map((o, i) =>
            '<span class="rr-tut-obj' + (i === round.answerIndex ? " ans" : "") + '">' + shapeSVG(o.shape, colorOf(o.color).hex) + "</span>"
        ).join("");
        return '<div class="rr-tut-head"><span class="rr-tut-no">' + no + "</span><b>" + title + "</b></div>" +
            '<p class="rr-tut-sub">' + sub + "</p>" +
            '<div class="rr-tut-row">' +
            '<span class="rr-tut-card">' + shapeSVG(round.card.shape, colorOf(round.card.color).hex) + "</span>" +
            '<span class="rr-tut-arrow">-&gt;</span>' +
            '<span class="rr-tut-objs">' + objs + "</span>" +
            "</div>";
    }
    (function fillTutorial() {
        const def = levelFor(1);
        const examples = [
            { round: generateRound(def, 0x1234567, true), title: "MATCH round", sub: "Exactly one object matches BOTH shape and color. Tap it fast." },
            { round: generateRound(def, 0x7654321, false), title: "NO MATCH round", sub: "No object matches both. Tap the only one matching NEITHER." },
            { round: generateRound(def, 0x2468ace, true), title: "Race the bot", sub: "First correct tap scores 1. Wrong tap: -1 point and a 1.5s lockout." },
        ];
        examples.forEach((ex, i) => {
            const host = $('[data-tut="' + i + '"]');
            if (host) host.innerHTML = tutorialHTML(def, ex.round, ex.title, ex.sub, i + 1);
        });
    })();

    /* ---------- input ---------- */
    function onClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { closeHelp(); return; }
        if (t.closest("[data-help-start]")) { closeHelp(); return; }
        if (t.closest("[data-help]")) { openHelp(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartLevel(); return; }
        if (t.closest("[data-next]")) { startLevel((state ? state.level : campaignLevel) + 1); return; }
        if (t.closest("[data-retry]")) { restartLevel(); return; }
        if (t.closest("[data-sound]")) { settings.sound = !settings.sound; saveSettings(); renderOverlayState(); if (settings.sound) sfx.tick(); return; }
        if (t.closest("[data-vibe]")) { settings.vibration = !settings.vibration; saveSettings(); renderOverlayState(); if (settings.vibration) buzz(30); return; }
        const obj = t.closest("[data-obj]");
        if (obj) { tapObject(Number(obj.dataset.obj)); return; }
    }

    function onKey(event) {
        if (disposed) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const k = event.key || "";
        const c = event.code || "";
        if (c === "KeyH") { if (helpOpen) closeHelp(); else openHelp(); event.preventDefault(); return; }
        if (c === "KeyP" || k === "Escape") {
            if (helpOpen) closeHelp();
            else if (ov.over && !ov.over.hidden) { /* result screen: no pause */ }
            else togglePause();
            event.preventDefault();
            return;
        }
        if (c === "KeyR") { restartLevel(); event.preventDefault(); return; }
        if (/^[1-9]$/.test(k) && !helpOpen && !paused) { tapObject(Number(k) - 1); event.preventDefault(); }
    }

    root.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    intervalId = setInterval(tick, 80);

    /* ---------- init ---------- */
    helpOpen = !helpSeen();
    render();
    if (!helpOpen) startLevel(campaignLevel);

    return {
        destroy() {
            removeGameStyle(META.id);
            disposed = true;
            clearInterval(intervalId);
            for (const t of fxTimers) clearTimeout(t);
            fxTimers.clear();
            root.removeEventListener("click", onClick);
            document.removeEventListener("keydown", onKey);
            root.replaceChildren();
        },
    };
}

/* Pure internals exposed for the Node verification harness. */
export const __test = {
    LEVELS, CAMPAIGN_LEVELS, PROGRESS_KEY, SHAPES, COLORS,
    mulberry32, roundSeed, generateRound, validateRound,
    generateEndlessLevel, levelFor, simulateDuel, playerRoundMs,
};
