/* ==== traffic-control.js ==== */
/*
  Traffic Control — module format (META + mount).
  1. File name must match META.id ("traffic-control").
  2. Regenerate manifest: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "traffic-control",
    name: "Traffic Control",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Switch the lights, time the yellow, and keep four-way traffic flowing — solo, vs bot, or an online duel.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="19" width="40" height="10" rx="2"/><rect x="19" y="4" width="10" height="40" rx="2"/><circle cx="24" cy="24" r="3.4"/><path d="M14 24h4M30 24h4M24 14v4M24 30v4"/></svg>',
    bg: ["#bfdbfe", "#3b82f6"],
    bestKey: "trafficControlBest",
};

const GAME_CSS = `
/* ---- traffic-control (.tc-) ---- */
.game-app[data-tc] > .game-panel[data-board]{
  position:relative;display:flex;flex-direction:column;min-height:0;
  padding:10px;overflow:hidden;
  border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface-soft);
}
.game-app[data-tc] > .game-panel[data-board]:has(.gui-board-top){
  padding-top:56px;
}
.game-app[data-tc] > .game-panel[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.game-app[data-tc] [data-svg]{
  display:block;width:100%;height:100%;flex:1 1 0;min-height:0;
  border-radius:8px;
}
/* HUD/info chips */
.tc-dot{
  width:8px;height:8px;border-radius:50%;background:var(--gui-muted);
  display:inline-block;flex:none;vertical-align:middle;
}
.tc-turnbar{
  display:inline-flex;align-items:center;width:42px;height:6px;margin-left:4px;
  border-radius:999px;background:color-mix(in srgb,var(--gui-ink) 12%,transparent);overflow:hidden;vertical-align:middle;
}
.tc-turnbar > i{
  display:block;height:100%;width:100%;border-radius:999px;
  background:var(--gui-accent);transition:width .12s linear;
}
.tc-cheatbadge{
  font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
  letter-spacing:.06em;color:var(--gui-amber,#d97706);
  border-color:color-mix(in srgb,var(--gui-amber,#d97706) 45%,var(--gui-line)) !important;
  background:color-mix(in srgb,var(--gui-amber,#d97706) 10%,var(--gui-surface));
}
[data-tc] [data-chip-turn]{
  gap:6px;
}
[data-tc] [data-chip-turn] [data-turn-name]{font-weight:700}
[data-tc] [data-chip-turn] [data-turn-time]{
  font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-variant-numeric:tabular-nums;
}
[data-tc] [data-chip-queue].warn{color:var(--gui-red,#dc2626);border-color:color-mix(in srgb,var(--gui-red,#dc2626) 35%,var(--gui-line))}
/* Intro / overlay info */
.tc-mapinfo{
  display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 12px;
}
.tc-chip{
  display:inline-flex;align-items:center;gap:4px;padding:4px 8px;
  border:1px solid var(--gui-line);border-radius:999px;
  background:var(--gui-surface-soft);color:var(--gui-muted);
  font:600 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;
}
.tc-chip b{color:var(--gui-ink);font-weight:700}
.tc-seg{
  display:inline-flex;gap:4px;padding:4px;border:1px solid var(--gui-line);
  border-radius:10px;background:var(--gui-surface-soft);margin:4px 0 10px;
}
.tc-seg button{
  appearance:none;border:1px solid transparent;border-radius:7px;
  padding:8px 12px;background:transparent;color:var(--gui-muted);
  font:700 12px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  cursor:pointer;transition:background .15s,color .15s,border-color .15s;
}
.tc-seg button:hover{color:var(--gui-ink)}
.tc-seg button.on{
  background:var(--gui-surface);color:var(--gui-ink);
  border-color:var(--gui-line);box-shadow:0 1px 2px rgba(0,0,0,.04);
}
/* Pad / switch button */
.tc-switch{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
  width:min(100%,320px);min-height:64px;padding:12px 16px;
  border:1px solid var(--gui-accent);border-radius:14px;
  background:color-mix(in srgb,var(--gui-accent) 10%,var(--gui-surface));
  color:var(--gui-ink);font:700 14px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  cursor:pointer;touch-action:manipulation;
  transition:transform .08s,background .15s,border-color .15s,opacity .15s;
}
.tc-switch > span{display:inline-flex;align-items:center;gap:8px}
.tc-switch small{
  font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-variant-numeric:tabular-nums;
}
.tc-switch:hover:not(:disabled){background:color-mix(in srgb,var(--gui-accent) 16%,var(--gui-surface))}
.tc-switch:active:not(:disabled){transform:scale(.98)}
.tc-switch:disabled{opacity:.55;cursor:default;border-color:var(--gui-line);background:var(--gui-surface-soft)}
.game-app[data-tc] .gui-pad.custom-pad{justify-content:center;padding:8px 0 0}
.game-app[data-tc].touch .gui-pad.custom-pad{display:flex}
@media (max-width:640px){
  .game-app[data-tc] > .game-panel[data-board]{padding:8px}
  .game-app[data-tc] > .game-panel[data-board]:has(.gui-board-top){padding-top:64px}
  .tc-turnbar{width:34px}
  .tc-switch{min-height:58px;font-size:13px}
}
@media (prefers-reduced-motion:reduce){
  .tc-turnbar > i,.tc-switch,.tc-seg button{transition:none !important}
}
`;

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const authority = !online || room.isHost; /* only host/local runs the simulation */
    let roomData = room?.room || null;
    let state = null;
    ensureGameStyle(META.id, GAME_CSS);

    /* ---------------- constants ---------------- */
    const VIEW_W = 960, VIEW_H = 820;
    const CAR_LEN = 34, CAR_W = 18, GAP = 42;
    const ACCEL = 3.5, BRAKE = 10;          /* brakes stronger than engine -> no queue overshoot */
    const APPROACH_K = 2.4, FOLLOW_K = 3.0;
    const RUNNER_WINDOW = 60, RUNNER_MIN_V = 50;
    const SHIFT_MS = 12000;                 /* duel/online: control alternates every 12 s */
    const LANE_KEYS = ["sb", "nb", "wb", "eb"];
    const LANE_NAME = { sb: "north", nb: "south", wb: "east", eb: "west" };
    const CAR_COLORS = { sb: "#ef4444", nb: "#3b82f6", wb: "#f59e0b", eb: "#10b981" };
    const THEMES = [
        { name: "Paper", ground: "#f3f5f7", block: "#e7ecf1", road: "#5b6472", line: "#f8fafc", build: "#d3dbe3", tree: "#9ec9a8" },
        { name: "Mint", ground: "#eef4ef", block: "#e0ebe2", road: "#5f6b63", line: "#f7faf7", build: "#cddcd2", tree: "#8fc49a" },
        { name: "Sand", ground: "#f6f1e7", block: "#ece4d4", road: "#6b6257", line: "#fbf7ee", build: "#ddd2bd", tree: "#a9c98f" },
        { name: "Slate", ground: "#e9edf3", block: "#dde3ec", road: "#4b5563", line: "#f1f5f9", build: "#c6cfdb", tree: "#93b7a0" },
    ];
    const NAME_A = ["Maple", "Harbor", "Cedar", "Union", "King", "Elm", "Bay", "North", "Willow", "Granite"];
    const NAME_B = ["Junction", "Crossing", "Square", "Gate", "Yard", "Corners"];
    const PROGRESS_KEY = "trafficControlCampaign_v1";
    const BEST_KEY = META.bestKey + "_v2"; // reset old best/progress (campaign migration)
    const MAX_PREDEFINED = 100;

    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (raw && raw.v === 1 && Number.isFinite(raw.maxLevel)) {
                return { v: 1, maxLevel: Math.max(1, Math.min(MAX_PREDEFINED + 9999, Math.floor(raw.maxLevel))) };
            }
        } catch (e) { /* ignore */ }
        return { v: 1, maxLevel: 1 };
    }
    function saveProgress(p) { try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }

    /* ---------------- campaign levels (100 handcrafted, static) ---------------- */
    /* Simulation mechanic: each level = traffic-day scenario with KPI target (cars passed)
       + survivability (no crash/gridlock). Conditions: map/road/spawn/event script. 101+ endless generator. */
    const LEVELS = [
    {
        "id": 1,
        "name": "Maple Junction",
        "theme": 0,
        "seed": 2654435761,
        "roadW": 136,
        "pad": 17,
        "cx": 507,
        "cy": 404,
        "cruise": 59.6,
        "yellow": 1035,
        "gridlock": 7,
        "target": 10,
        "bases": {
            "sb": 8894,
            "nb": 9280,
            "wb": 11066,
            "eb": 11936
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 2,
        "name": "Union Square",
        "theme": 1,
        "seed": 1013904226,
        "roadW": 136,
        "pad": 13,
        "cx": 501,
        "cy": 422,
        "cruise": 61.1,
        "yellow": 1048,
        "gridlock": 7,
        "target": 10,
        "bases": {
            "sb": 9488,
            "nb": 8590,
            "wb": 11672,
            "eb": 10769
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 3,
        "name": "Bay Yard",
        "theme": 2,
        "seed": 3668339987,
        "roadW": 136,
        "pad": 20,
        "cx": 495,
        "cy": 389,
        "cruise": 62.6,
        "yellow": 1061,
        "gridlock": 7,
        "target": 10,
        "bases": {
            "sb": 10169,
            "nb": 10101,
            "wb": 9232,
            "eb": 9370
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 4,
        "name": "Granite Circle",
        "theme": 3,
        "seed": 2027808452,
        "roadW": 136,
        "pad": 16,
        "cx": 489,
        "cy": 407,
        "cruise": 64,
        "yellow": 1073,
        "gridlock": 7,
        "target": 13,
        "bases": {
            "sb": 8461,
            "nb": 10704,
            "wb": 9985,
            "eb": 9965
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 5,
        "name": "River Plaza",
        "theme": 0,
        "seed": 387276917,
        "roadW": 136,
        "pad": 12,
        "cx": 483,
        "cy": 425,
        "cruise": 65.5,
        "yellow": 1011,
        "gridlock": 7,
        "target": 11,
        "bases": {
            "sb": 9617,
            "nb": 8164,
            "wb": 9584,
            "eb": 11575
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 6,
        "name": "Park Junction",
        "theme": 1,
        "seed": 3041712678,
        "roadW": 136,
        "pad": 19,
        "cx": 477,
        "cy": 392,
        "cruise": 67,
        "yellow": 1024,
        "gridlock": 7,
        "target": 11,
        "bases": {
            "sb": 7562,
            "nb": 9656,
            "wb": 10811,
            "eb": 9794
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 7,
        "name": "Mill Square",
        "theme": 2,
        "seed": 1401181143,
        "roadW": 136,
        "pad": 15,
        "cx": 471,
        "cy": 410,
        "cruise": 60.1,
        "yellow": 1037,
        "gridlock": 7,
        "target": 12,
        "bases": {
            "sb": 9959,
            "nb": 7939,
            "wb": 9909,
            "eb": 10874
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 8,
        "name": "Garden Yard",
        "theme": 3,
        "seed": 4055616904,
        "roadW": 136,
        "pad": 11,
        "cx": 465,
        "cy": 428,
        "cruise": 61.6,
        "yellow": 1049,
        "gridlock": 7,
        "target": 14,
        "bases": {
            "sb": 9174,
            "nb": 9094,
            "wb": 8185,
            "eb": 10974
        },
        "burstChance": 0,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 9,
        "name": "Summit Circle",
        "theme": 0,
        "seed": 2415085369,
        "roadW": 136,
        "pad": 18,
        "cx": 459,
        "cy": 395,
        "cruise": 63.1,
        "yellow": 1062,
        "gridlock": 7,
        "target": 12,
        "bases": {
            "sb": 8494,
            "nb": 9221,
            "wb": 10716,
            "eb": 11572
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 10,
        "name": "Crystal Plaza",
        "theme": 1,
        "seed": 774553834,
        "roadW": 136,
        "pad": 14,
        "cx": 453,
        "cy": 413,
        "cruise": 64.5,
        "yellow": 1000,
        "gridlock": 7,
        "target": 13,
        "bases": {
            "sb": 9069,
            "nb": 8532,
            "wb": 11308,
            "eb": 10779
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 11,
        "name": "Iron Junction",
        "theme": 2,
        "seed": 3428989595,
        "roadW": 136,
        "pad": 10,
        "cx": 510,
        "cy": 431,
        "cruise": 66,
        "yellow": 1013,
        "gridlock": 7,
        "target": 13,
        "bases": {
            "sb": 10109,
            "nb": 9645,
            "wb": 8940,
            "eb": 9063
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 12,
        "name": "Hawk Square",
        "theme": 3,
        "seed": 1788458060,
        "roadW": 120,
        "pad": 17,
        "cx": 504,
        "cy": 398,
        "cruise": 67.5,
        "yellow": 1026,
        "gridlock": 7,
        "target": 15,
        "bases": {
            "sb": 8080,
            "nb": 10229,
            "wb": 9663,
            "eb": 9643
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 13,
        "name": "Ash Yard",
        "theme": 0,
        "seed": 147926525,
        "roadW": 136,
        "pad": 13,
        "cx": 498,
        "cy": 416,
        "cruise": 69,
        "yellow": 1038,
        "gridlock": 7,
        "target": 14,
        "bases": {
            "sb": 9539,
            "nb": 8107,
            "wb": 9276,
            "eb": 11211
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 14,
        "name": "Coral Circle",
        "theme": 1,
        "seed": 2802362286,
        "roadW": 136,
        "pad": 20,
        "cx": 492,
        "cy": 434,
        "cruise": 62.1,
        "yellow": 1051,
        "gridlock": 7,
        "target": 14,
        "bases": {
            "sb": 7507,
            "nb": 9219,
            "wb": 10823,
            "eb": 9473
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 15,
        "name": "Ruby Plaza",
        "theme": 2,
        "seed": 1161830751,
        "roadW": 120,
        "pad": 16,
        "cx": 486,
        "cy": 401,
        "cruise": 63.6,
        "yellow": 989,
        "gridlock": 7,
        "target": 14,
        "bases": {
            "sb": 9502,
            "nb": 7577,
            "wb": 9587,
            "eb": 10524
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 16,
        "name": "Cobalt Junction",
        "theme": 3,
        "seed": 3816266512,
        "roadW": 136,
        "pad": 12,
        "cx": 480,
        "cy": 419,
        "cruise": 65,
        "yellow": 1002,
        "gridlock": 6,
        "target": 17,
        "bases": {
            "sb": 8755,
            "nb": 9035,
            "wb": 7906,
            "eb": 10625
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 17,
        "name": "Slate Square",
        "theme": 0,
        "seed": 2175734977,
        "roadW": 136,
        "pad": 19,
        "cx": 474,
        "cy": 386,
        "cruise": 66.5,
        "yellow": 1014,
        "gridlock": 6,
        "target": 15,
        "bases": {
            "sb": 8437,
            "nb": 8803,
            "wb": 10368,
            "eb": 11210
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 18,
        "name": "Harbor Yard",
        "theme": 1,
        "seed": 535203442,
        "roadW": 120,
        "pad": 15,
        "cx": 468,
        "cy": 404,
        "cruise": 68,
        "yellow": 1027,
        "gridlock": 7,
        "target": 15,
        "bases": {
            "sb": 8651,
            "nb": 8492,
            "wb": 10946,
            "eb": 10430
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 19,
        "name": "King Circle",
        "theme": 2,
        "seed": 3189639203,
        "roadW": 136,
        "pad": 11,
        "cx": 462,
        "cy": 422,
        "cruise": 69.5,
        "yellow": 1040,
        "gridlock": 6,
        "target": 16,
        "bases": {
            "sb": 9652,
            "nb": 9584,
            "wb": 8647,
            "eb": 9116
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 20,
        "name": "North Plaza",
        "theme": 3,
        "seed": 1549107668,
        "roadW": 136,
        "pad": 18,
        "cx": 456,
        "cy": 389,
        "cruise": 71,
        "yellow": 978,
        "gridlock": 6,
        "target": 18,
        "bases": {
            "sb": 8023,
            "nb": 9754,
            "wb": 9342,
            "eb": 9322
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 21,
        "name": "Pine Junction",
        "theme": 0,
        "seed": 4203543429,
        "roadW": 120,
        "pad": 14,
        "cx": 450,
        "cy": 407,
        "cruise": 64.1,
        "yellow": 991,
        "gridlock": 7,
        "target": 16,
        "bases": {
            "sb": 9102,
            "nb": 7727,
            "wb": 8969,
            "eb": 10848
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 22,
        "name": "Hill Square",
        "theme": 1,
        "seed": 2563011894,
        "roadW": 136,
        "pad": 10,
        "cx": 507,
        "cy": 425,
        "cruise": 65.5,
        "yellow": 1003,
        "gridlock": 6,
        "target": 17,
        "bases": {
            "sb": 7505,
            "nb": 9159,
            "wb": 10473,
            "eb": 9152
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 23,
        "name": "Market Yard",
        "theme": 2,
        "seed": 922480359,
        "roadW": 136,
        "pad": 17,
        "cx": 501,
        "cy": 392,
        "cruise": 67,
        "yellow": 1016,
        "gridlock": 6,
        "target": 17,
        "bases": {
            "sb": 9442,
            "nb": 7216,
            "wb": 9627,
            "eb": 10175
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 24,
        "name": "Bridge Circle",
        "theme": 3,
        "seed": 3576916120,
        "roadW": 120,
        "pad": 13,
        "cx": 495,
        "cy": 410,
        "cruise": 68.5,
        "yellow": 1029,
        "gridlock": 7,
        "target": 19,
        "bases": {
            "sb": 8337,
            "nb": 8617,
            "wb": 7628,
            "eb": 10276
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 25,
        "name": "Valley Plaza",
        "theme": 0,
        "seed": 1936384585,
        "roadW": 136,
        "pad": 20,
        "cx": 489,
        "cy": 428,
        "cruise": 70,
        "yellow": 967,
        "gridlock": 6,
        "target": 18,
        "bases": {
            "sb": 8037,
            "nb": 8744,
            "wb": 10018,
            "eb": 10846
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 26,
        "name": "Sunset Junction",
        "theme": 1,
        "seed": 295853050,
        "roadW": 120,
        "pad": 16,
        "cx": 483,
        "cy": 395,
        "cruise": 71.5,
        "yellow": 979,
        "gridlock": 6,
        "target": 18,
        "bases": {
            "sb": 8592,
            "nb": 8092,
            "wb": 10582,
            "eb": 10080
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 27,
        "name": "Silver Square",
        "theme": 2,
        "seed": 2950288811,
        "roadW": 120,
        "pad": 12,
        "cx": 477,
        "cy": 413,
        "cruise": 73,
        "yellow": 992,
        "gridlock": 7,
        "target": 18,
        "bases": {
            "sb": 9196,
            "nb": 9488,
            "wb": 8354,
            "eb": 8809
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 28,
        "name": "Stone Yard",
        "theme": 3,
        "seed": 1309757276,
        "roadW": 136,
        "pad": 19,
        "cx": 471,
        "cy": 431,
        "cruise": 66,
        "yellow": 1005,
        "gridlock": 6,
        "target": 20,
        "bases": {
            "sb": 7642,
            "nb": 9692,
            "wb": 9021,
            "eb": 9361
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.9,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 29,
        "name": "Raven Circle",
        "theme": 0,
        "seed": 3964193037,
        "roadW": 120,
        "pad": 15,
        "cx": 465,
        "cy": 398,
        "cruise": 67.5,
        "yellow": 1018,
        "gridlock": 6,
        "target": 19,
        "bases": {
            "sb": 9042,
            "nb": 7346,
            "wb": 8662,
            "eb": 10484
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 30,
        "name": "Spruce Plaza",
        "theme": 1,
        "seed": 2323661502,
        "roadW": 120,
        "pad": 11,
        "cx": 459,
        "cy": 416,
        "cruise": 69,
        "yellow": 956,
        "gridlock": 7,
        "target": 19,
        "bases": {
            "sb": 7144,
            "nb": 8722,
            "wb": 10124,
            "eb": 8831
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 31,
        "name": "Amber Junction",
        "theme": 2,
        "seed": 683129967,
        "roadW": 120,
        "pad": 18,
        "cx": 453,
        "cy": 434,
        "cruise": 70.5,
        "yellow": 968,
        "gridlock": 6,
        "target": 19,
        "bases": {
            "sb": 9345,
            "nb": 7160,
            "wb": 9305,
            "eb": 9826
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 32,
        "name": "Onyx Square",
        "theme": 3,
        "seed": 3337565728,
        "roadW": 136,
        "pad": 14,
        "cx": 510,
        "cy": 401,
        "cruise": 72,
        "yellow": 981,
        "gridlock": 6,
        "target": 22,
        "bases": {
            "sb": 8278,
            "nb": 8198,
            "wb": 7708,
            "eb": 9926
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 33,
        "name": "Copper Yard",
        "theme": 0,
        "seed": 1697034193,
        "roadW": 120,
        "pad": 10,
        "cx": 504,
        "cy": 419,
        "cruise": 73.5,
        "yellow": 994,
        "gridlock": 7,
        "target": 20,
        "bases": {
            "sb": 7638,
            "nb": 8326,
            "wb": 9669,
            "eb": 10483
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 34,
        "name": "Quartz Circle",
        "theme": 1,
        "seed": 56502658,
        "roadW": 120,
        "pad": 17,
        "cx": 498,
        "cy": 386,
        "cruise": 74.9,
        "yellow": 1007,
        "gridlock": 6,
        "target": 20,
        "bases": {
            "sb": 8173,
            "nb": 8034,
            "wb": 10218,
            "eb": 9731
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 35,
        "name": "Cedar Plaza",
        "theme": 2,
        "seed": 2710938419,
        "roadW": 120,
        "pad": 13,
        "cx": 492,
        "cy": 404,
        "cruise": 68,
        "yellow": 944,
        "gridlock": 6,
        "target": 21,
        "bases": {
            "sb": 9135,
            "nb": 9031,
            "wb": 8060,
            "eb": 8502
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 36,
        "name": "Elm Junction",
        "theme": 3,
        "seed": 1070406884,
        "roadW": 136,
        "pad": 20,
        "cx": 486,
        "cy": 422,
        "cruise": 69.5,
        "yellow": 957,
        "gridlock": 7,
        "target": 23,
        "bases": {
            "sb": 7262,
            "nb": 9577,
            "wb": 8700,
            "eb": 9040
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 37,
        "name": "Willow Square",
        "theme": 0,
        "seed": 3724842645,
        "roadW": 120,
        "pad": 16,
        "cx": 480,
        "cy": 389,
        "cruise": 71,
        "yellow": 970,
        "gridlock": 6,
        "target": 21,
        "bases": {
            "sb": 8604,
            "nb": 7288,
            "wb": 8354,
            "eb": 10480
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 38,
        "name": "Oak Yard",
        "theme": 1,
        "seed": 2084311110,
        "roadW": 120,
        "pad": 12,
        "cx": 474,
        "cy": 407,
        "cruise": 72.5,
        "yellow": 983,
        "gridlock": 6,
        "target": 22,
        "bases": {
            "sb": 7087,
            "nb": 8284,
            "wb": 9774,
            "eb": 8509
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 39,
        "name": "Lake Circle",
        "theme": 2,
        "seed": 443779575,
        "roadW": 120,
        "pad": 19,
        "cx": 468,
        "cy": 425,
        "cruise": 73.9,
        "yellow": 996,
        "gridlock": 7,
        "target": 22,
        "bases": {
            "sb": 8889,
            "nb": 6798,
            "wb": 8985,
            "eb": 9477
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 40,
        "name": "School Plaza",
        "theme": 3,
        "seed": 3098215336,
        "roadW": 136,
        "pad": 15,
        "cx": 462,
        "cy": 392,
        "cruise": 75.4,
        "yellow": 933,
        "gridlock": 6,
        "target": 24,
        "bases": {
            "sb": 8219,
            "nb": 8139,
            "wb": 7429,
            "eb": 9577
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 41,
        "name": "Station Junction",
        "theme": 0,
        "seed": 1457683801,
        "roadW": 120,
        "pad": 11,
        "cx": 456,
        "cy": 410,
        "cruise": 76.9,
        "yellow": 946,
        "gridlock": 5,
        "target": 23,
        "bases": {
            "sb": 7580,
            "nb": 7907,
            "wb": 9679,
            "eb": 10119
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 42,
        "name": "Forest Square",
        "theme": 1,
        "seed": 4112119562,
        "roadW": 120,
        "pad": 18,
        "cx": 450,
        "cy": 428,
        "cruise": 70,
        "yellow": 959,
        "gridlock": 6,
        "target": 23,
        "bases": {
            "sb": 7755,
            "nb": 7635,
            "wb": 9856,
            "eb": 9382
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 43,
        "name": "Dawn Yard",
        "theme": 2,
        "seed": 2471588027,
        "roadW": 120,
        "pad": 14,
        "cx": 507,
        "cy": 395,
        "cruise": 71.5,
        "yellow": 972,
        "gridlock": 5,
        "target": 23,
        "bases": {
            "sb": 8678,
            "nb": 8970,
            "wb": 7767,
            "eb": 8194
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 44,
        "name": "Golden Circle",
        "theme": 3,
        "seed": 831056492,
        "roadW": 136,
        "pad": 10,
        "cx": 501,
        "cy": 413,
        "cruise": 73,
        "yellow": 984,
        "gridlock": 6,
        "target": 26,
        "bases": {
            "sb": 7205,
            "nb": 9102,
            "wb": 8379,
            "eb": 8719
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 45,
        "name": "Fox Plaza",
        "theme": 0,
        "seed": 3485492253,
        "roadW": 120,
        "pad": 17,
        "cx": 495,
        "cy": 431,
        "cruise": 74.4,
        "yellow": 922,
        "gridlock": 5,
        "target": 24,
        "bases": {
            "sb": 8167,
            "nb": 7268,
            "wb": 8048,
            "eb": 10117
        },
        "burstChance": 0.1,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 46,
        "name": "Birch Junction",
        "theme": 1,
        "seed": 1844960718,
        "roadW": 120,
        "pad": 13,
        "cx": 489,
        "cy": 398,
        "cruise": 75.9,
        "yellow": 935,
        "gridlock": 6,
        "target": 24,
        "bases": {
            "sb": 6725,
            "nb": 8224,
            "wb": 9424,
            "eb": 8548
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 47,
        "name": "Pearl Square",
        "theme": 2,
        "seed": 204429183,
        "roadW": 120,
        "pad": 20,
        "cx": 483,
        "cy": 416,
        "cruise": 77.4,
        "yellow": 948,
        "gridlock": 5,
        "target": 25,
        "bases": {
            "sb": 8828,
            "nb": 6436,
            "wb": 8663,
            "eb": 9127
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 48,
        "name": "Jade Yard",
        "theme": 3,
        "seed": 2858864944,
        "roadW": 136,
        "pad": 16,
        "cx": 477,
        "cy": 434,
        "cruise": 78.9,
        "yellow": 961,
        "gridlock": 6,
        "target": 27,
        "bases": {
            "sb": 7801,
            "nb": 7721,
            "wb": 7150,
            "eb": 9228
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 49,
        "name": "Ivory Circle",
        "theme": 0,
        "seed": 1218333409,
        "roadW": 120,
        "pad": 12,
        "cx": 471,
        "cy": 401,
        "cruise": 72,
        "yellow": 973,
        "gridlock": 5,
        "target": 25,
        "bases": {
            "sb": 7540,
            "nb": 7848,
            "wb": 9329,
            "eb": 9755
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 50,
        "name": "Zinc Plaza",
        "theme": 1,
        "seed": 3872769170,
        "roadW": 120,
        "pad": 19,
        "cx": 465,
        "cy": 419,
        "cruise": 73.5,
        "yellow": 911,
        "gridlock": 6,
        "target": 26,
        "bases": {
            "sb": 7696,
            "nb": 7235,
            "wb": 9852,
            "eb": 9032
        },
        "burstChance": 0.1,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 51,
        "name": "Maple Junction",
        "theme": 2,
        "seed": 2232237635,
        "roadW": 104,
        "pad": 15,
        "cx": 459,
        "cy": 386,
        "cruise": 74.9,
        "yellow": 924,
        "gridlock": 5,
        "target": 26,
        "bases": {
            "sb": 8222,
            "nb": 8514,
            "wb": 7474,
            "eb": 7887
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 52,
        "name": "Union Square",
        "theme": 3,
        "seed": 591706100,
        "roadW": 120,
        "pad": 11,
        "cx": 453,
        "cy": 404,
        "cruise": 76.4,
        "yellow": 937,
        "gridlock": 6,
        "target": 28,
        "bases": {
            "sb": 6825,
            "nb": 9041,
            "wb": 8058,
            "eb": 8398
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 53,
        "name": "Bay Yard",
        "theme": 0,
        "seed": 3246141861,
        "roadW": 120,
        "pad": 18,
        "cx": 510,
        "cy": 422,
        "cruise": 77.9,
        "yellow": 949,
        "gridlock": 5,
        "target": 26,
        "bases": {
            "sb": 8107,
            "nb": 6887,
            "wb": 7740,
            "eb": 9754
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 54,
        "name": "Granite Circle",
        "theme": 1,
        "seed": 1605610326,
        "roadW": 104,
        "pad": 14,
        "cx": 504,
        "cy": 389,
        "cruise": 79.4,
        "yellow": 962,
        "gridlock": 6,
        "target": 27,
        "bases": {
            "sb": 6364,
            "nb": 8147,
            "wb": 9076,
            "eb": 8227
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 55,
        "name": "River Plaza",
        "theme": 2,
        "seed": 4260046087,
        "roadW": 120,
        "pad": 10,
        "cx": 498,
        "cy": 407,
        "cruise": 80.9,
        "yellow": 900,
        "gridlock": 5,
        "target": 27,
        "bases": {
            "sb": 8373,
            "nb": 6381,
            "wb": 8342,
            "eb": 9139
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 56,
        "name": "Park Junction",
        "theme": 3,
        "seed": 2619514552,
        "roadW": 120,
        "pad": 17,
        "cx": 492,
        "cy": 425,
        "cruise": 74,
        "yellow": 913,
        "gridlock": 6,
        "target": 29,
        "bases": {
            "sb": 7742,
            "nb": 7302,
            "wb": 6871,
            "eb": 8878
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.8,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 57,
        "name": "Mill Square",
        "theme": 0,
        "seed": 978983017,
        "roadW": 104,
        "pad": 13,
        "cx": 486,
        "cy": 392,
        "cruise": 75.4,
        "yellow": 926,
        "gridlock": 5,
        "target": 28,
        "bases": {
            "sb": 7141,
            "nb": 7430,
            "wb": 8981,
            "eb": 9392
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 58,
        "name": "Garden Yard",
        "theme": 1,
        "seed": 3633418778,
        "roadW": 120,
        "pad": 20,
        "cx": 480,
        "cy": 410,
        "cruise": 76.9,
        "yellow": 938,
        "gridlock": 6,
        "target": 28,
        "bases": {
            "sb": 7638,
            "nb": 7178,
            "wb": 9489,
            "eb": 8683
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 59,
        "name": "Summit Circle",
        "theme": 2,
        "seed": 1992887243,
        "roadW": 120,
        "pad": 16,
        "cx": 474,
        "cy": 428,
        "cruise": 78.4,
        "yellow": 951,
        "gridlock": 5,
        "target": 28,
        "bases": {
            "sb": 8162,
            "nb": 8058,
            "wb": 7541,
            "eb": 7580
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 60,
        "name": "Crystal Plaza",
        "theme": 3,
        "seed": 352355708,
        "roadW": 104,
        "pad": 12,
        "cx": 468,
        "cy": 395,
        "cruise": 79.9,
        "yellow": 889,
        "gridlock": 6,
        "target": 31,
        "bases": {
            "sb": 6444,
            "nb": 8565,
            "wb": 7736,
            "eb": 8076
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 61,
        "name": "Iron Junction",
        "theme": 0,
        "seed": 3006791469,
        "roadW": 120,
        "pad": 19,
        "cx": 462,
        "cy": 413,
        "cruise": 81.4,
        "yellow": 902,
        "gridlock": 5,
        "target": 29,
        "bases": {
            "sb": 7670,
            "nb": 6831,
            "wb": 7434,
            "eb": 9391
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 62,
        "name": "Hawk Square",
        "theme": 1,
        "seed": 1366259934,
        "roadW": 120,
        "pad": 15,
        "cx": 456,
        "cy": 431,
        "cruise": 82.9,
        "yellow": 914,
        "gridlock": 6,
        "target": 29,
        "bases": {
            "sb": 6308,
            "nb": 7709,
            "wb": 8726,
            "eb": 7905
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 63,
        "name": "Ash Yard",
        "theme": 2,
        "seed": 4020695695,
        "roadW": 104,
        "pad": 11,
        "cx": 450,
        "cy": 398,
        "cruise": 75.9,
        "yellow": 927,
        "gridlock": 5,
        "target": 30,
        "bases": {
            "sb": 7916,
            "nb": 6379,
            "wb": 8021,
            "eb": 8789
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 64,
        "name": "Coral Circle",
        "theme": 3,
        "seed": 2380164160,
        "roadW": 120,
        "pad": 18,
        "cx": 507,
        "cy": 416,
        "cruise": 77.4,
        "yellow": 940,
        "gridlock": 6,
        "target": 32,
        "bases": {
            "sb": 7324,
            "nb": 7244,
            "wb": 6592,
            "eb": 8889
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 65,
        "name": "Ruby Plaza",
        "theme": 0,
        "seed": 739632625,
        "roadW": 120,
        "pad": 14,
        "cx": 501,
        "cy": 434,
        "cruise": 78.9,
        "yellow": 878,
        "gridlock": 5,
        "target": 30,
        "bases": {
            "sb": 7082,
            "nb": 7011,
            "wb": 8631,
            "eb": 9029
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 66,
        "name": "Cobalt Junction",
        "theme": 1,
        "seed": 3394068386,
        "roadW": 104,
        "pad": 10,
        "cx": 495,
        "cy": 401,
        "cruise": 80.4,
        "yellow": 891,
        "gridlock": 6,
        "target": 31,
        "bases": {
            "sb": 7219,
            "nb": 6778,
            "wb": 9125,
            "eb": 8334
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 67,
        "name": "Slate Square",
        "theme": 2,
        "seed": 1753536851,
        "roadW": 120,
        "pad": 17,
        "cx": 489,
        "cy": 419,
        "cruise": 81.9,
        "yellow": 903,
        "gridlock": 5,
        "target": 31,
        "bases": {
            "sb": 8066,
            "nb": 7998,
            "wb": 7248,
            "eb": 7273
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 68,
        "name": "Harbor Yard",
        "theme": 3,
        "seed": 113005316,
        "roadW": 120,
        "pad": 13,
        "cx": 483,
        "cy": 386,
        "cruise": 83.3,
        "yellow": 916,
        "gridlock": 6,
        "target": 33,
        "bases": {
            "sb": 6387,
            "nb": 8089,
            "wb": 7775,
            "eb": 7755
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 69,
        "name": "King Circle",
        "theme": 0,
        "seed": 2767441077,
        "roadW": 104,
        "pad": 20,
        "cx": 477,
        "cy": 404,
        "cruise": 84.8,
        "yellow": 929,
        "gridlock": 5,
        "target": 32,
        "bases": {
            "sb": 7232,
            "nb": 6450,
            "wb": 7126,
            "eb": 9027
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 70,
        "name": "North Plaza",
        "theme": 1,
        "seed": 1126909542,
        "roadW": 120,
        "pad": 16,
        "cx": 471,
        "cy": 422,
        "cruise": 77.9,
        "yellow": 867,
        "gridlock": 6,
        "target": 32,
        "bases": {
            "sb": 5947,
            "nb": 7651,
            "wb": 8377,
            "eb": 7585
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 71,
        "name": "Pine Junction",
        "theme": 2,
        "seed": 3781345303,
        "roadW": 120,
        "pad": 12,
        "cx": 465,
        "cy": 389,
        "cruise": 79.4,
        "yellow": 879,
        "gridlock": 5,
        "target": 32,
        "bases": {
            "sb": 7855,
            "nb": 6016,
            "wb": 7699,
            "eb": 8439
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 72,
        "name": "Hill Square",
        "theme": 3,
        "seed": 2140813768,
        "roadW": 104,
        "pad": 19,
        "cx": 459,
        "cy": 407,
        "cruise": 80.9,
        "yellow": 892,
        "gridlock": 6,
        "target": 35,
        "bases": {
            "sb": 6905,
            "nb": 7185,
            "wb": 6313,
            "eb": 8540
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 73,
        "name": "Market Yard",
        "theme": 0,
        "seed": 500282233,
        "roadW": 120,
        "pad": 15,
        "cx": 453,
        "cy": 425,
        "cruise": 82.4,
        "yellow": 905,
        "gridlock": 5,
        "target": 33,
        "bases": {
            "sb": 6683,
            "nb": 6953,
            "wb": 8282,
            "eb": 9026
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 74,
        "name": "Bridge Circle",
        "theme": 1,
        "seed": 3154717994,
        "roadW": 120,
        "pad": 11,
        "cx": 510,
        "cy": 392,
        "cruise": 83.8,
        "yellow": 918,
        "gridlock": 6,
        "target": 33,
        "bases": {
            "sb": 7160,
            "nb": 6378,
            "wb": 8761,
            "eb": 7984
        },
        "burstChance": 0.2,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 75,
        "name": "Valley Plaza",
        "theme": 2,
        "seed": 1514186459,
        "roadW": 104,
        "pad": 18,
        "cx": 504,
        "cy": 410,
        "cruise": 85.3,
        "yellow": 856,
        "gridlock": 5,
        "target": 34,
        "bases": {
            "sb": 7609,
            "nb": 7541,
            "wb": 6955,
            "eb": 6966
        },
        "burstChance": 0.2,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 76,
        "name": "Sunset Junction",
        "theme": 3,
        "seed": 4168622220,
        "roadW": 104,
        "pad": 14,
        "cx": 498,
        "cy": 428,
        "cruise": 86.8,
        "yellow": 868,
        "gridlock": 6,
        "target": 36,
        "bases": {
            "sb": 6366,
            "nb": 8028,
            "wb": 7454,
            "eb": 7434
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 77,
        "name": "Silver Square",
        "theme": 0,
        "seed": 2528090685,
        "roadW": 104,
        "pad": 10,
        "cx": 492,
        "cy": 395,
        "cruise": 79.9,
        "yellow": 881,
        "gridlock": 5,
        "target": 34,
        "bases": {
            "sb": 7172,
            "nb": 6069,
            "wb": 7179,
            "eb": 8663
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 78,
        "name": "Stone Yard",
        "theme": 1,
        "seed": 887559150,
        "roadW": 104,
        "pad": 17,
        "cx": 486,
        "cy": 413,
        "cruise": 81.4,
        "yellow": 894,
        "gridlock": 6,
        "target": 34,
        "bases": {
            "sb": 5584,
            "nb": 7213,
            "wb": 8028,
            "eb": 7263
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 79,
        "name": "Raven Circle",
        "theme": 2,
        "seed": 3541994911,
        "roadW": 104,
        "pad": 13,
        "cx": 480,
        "cy": 431,
        "cruise": 82.9,
        "yellow": 907,
        "gridlock": 5,
        "target": 35,
        "bases": {
            "sb": 7399,
            "nb": 5961,
            "wb": 7379,
            "eb": 8090
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 80,
        "name": "Spruce Plaza",
        "theme": 3,
        "seed": 1901463376,
        "roadW": 120,
        "pad": 20,
        "cx": 474,
        "cy": 398,
        "cruise": 84.3,
        "yellow": 844,
        "gridlock": 6,
        "target": 37,
        "bases": {
            "sb": 6846,
            "nb": 6766,
            "wb": 6034,
            "eb": 8190
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 81,
        "name": "Amber Junction",
        "theme": 0,
        "seed": 260931841,
        "roadW": 104,
        "pad": 16,
        "cx": 468,
        "cy": 416,
        "cruise": 85.8,
        "yellow": 857,
        "gridlock": 5,
        "target": 35,
        "bases": {
            "sb": 6283,
            "nb": 6894,
            "wb": 7933,
            "eb": 8662
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 82,
        "name": "Onyx Square",
        "theme": 1,
        "seed": 2915367602,
        "roadW": 104,
        "pad": 12,
        "cx": 462,
        "cy": 434,
        "cruise": 87.3,
        "yellow": 870,
        "gridlock": 6,
        "target": 36,
        "bases": {
            "sb": 6742,
            "nb": 6321,
            "wb": 8398,
            "eb": 7995
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 83,
        "name": "Copper Yard",
        "theme": 2,
        "seed": 1274836067,
        "roadW": 104,
        "pad": 19,
        "cx": 456,
        "cy": 401,
        "cruise": 88.8,
        "yellow": 883,
        "gridlock": 5,
        "target": 36,
        "bases": {
            "sb": 7548,
            "nb": 7084,
            "wb": 6661,
            "eb": 6658
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 84,
        "name": "Quartz Circle",
        "theme": 3,
        "seed": 3929271828,
        "roadW": 104,
        "pad": 15,
        "cx": 450,
        "cy": 419,
        "cruise": 81.9,
        "yellow": 896,
        "gridlock": 6,
        "target": 38,
        "bases": {
            "sb": 5985,
            "nb": 7553,
            "wb": 7132,
            "eb": 7112
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.7,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 85,
        "name": "Cedar Plaza",
        "theme": 0,
        "seed": 2288740293,
        "roadW": 120,
        "pad": 11,
        "cx": 507,
        "cy": 386,
        "cruise": 83.4,
        "yellow": 833,
        "gridlock": 5,
        "target": 37,
        "bases": {
            "sb": 7095,
            "nb": 6013,
            "wb": 6872,
            "eb": 8300
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 86,
        "name": "Elm Junction",
        "theme": 1,
        "seed": 648208758,
        "roadW": 104,
        "pad": 18,
        "cx": 501,
        "cy": 404,
        "cruise": 84.8,
        "yellow": 846,
        "gridlock": 6,
        "target": 37,
        "bases": {
            "sb": 5529,
            "nb": 6776,
            "wb": 8039,
            "eb": 6943
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 87,
        "name": "Willow Square",
        "theme": 2,
        "seed": 3302644519,
        "roadW": 104,
        "pad": 14,
        "cx": 495,
        "cy": 422,
        "cruise": 86.3,
        "yellow": 859,
        "gridlock": 5,
        "target": 37,
        "bases": {
            "sb": 6942,
            "nb": 5599,
            "wb": 7057,
            "eb": 7740
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 88,
        "name": "Oak Yard",
        "theme": 3,
        "seed": 1662112984,
        "roadW": 104,
        "pad": 10,
        "cx": 489,
        "cy": 389,
        "cruise": 87.8,
        "yellow": 872,
        "gridlock": 6,
        "target": 40,
        "bases": {
            "sb": 6428,
            "nb": 6708,
            "wb": 5755,
            "eb": 7841
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 89,
        "name": "Lake Circle",
        "theme": 0,
        "seed": 21581449,
        "roadW": 104,
        "pad": 17,
        "cx": 483,
        "cy": 407,
        "cruise": 89.3,
        "yellow": 884,
        "gridlock": 5,
        "target": 38,
        "bases": {
            "sb": 6226,
            "nb": 6476,
            "wb": 7584,
            "eb": 8299
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 90,
        "name": "School Plaza",
        "theme": 1,
        "seed": 2676017210,
        "roadW": 120,
        "pad": 13,
        "cx": 477,
        "cy": 425,
        "cruise": 90.8,
        "yellow": 822,
        "gridlock": 6,
        "target": 38,
        "bases": {
            "sb": 6323,
            "nb": 6281,
            "wb": 8035,
            "eb": 7645
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "rush-hour"
    },
    {
        "id": 91,
        "name": "Station Junction",
        "theme": 2,
        "seed": 1035485675,
        "roadW": 104,
        "pad": 20,
        "cx": 471,
        "cy": 392,
        "cruise": 83.9,
        "yellow": 835,
        "gridlock": 5,
        "target": 39,
        "bases": {
            "sb": 7092,
            "nb": 7024,
            "wb": 6369,
            "eb": 6712
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 92,
        "name": "Forest Square",
        "theme": 3,
        "seed": 3689921436,
        "roadW": 104,
        "pad": 16,
        "cx": 465,
        "cy": 410,
        "cruise": 85.3,
        "yellow": 848,
        "gridlock": 6,
        "target": 41,
        "bases": {
            "sb": 5929,
            "nb": 7078,
            "wb": 6812,
            "eb": 6792
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 93,
        "name": "Dawn Yard",
        "theme": 0,
        "seed": 2049389901,
        "roadW": 104,
        "pad": 12,
        "cx": 459,
        "cy": 428,
        "cruise": 86.8,
        "yellow": 861,
        "gridlock": 5,
        "target": 39,
        "bases": {
            "sb": 6657,
            "nb": 5631,
            "wb": 6565,
            "eb": 7937
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 94,
        "name": "Golden Circle",
        "theme": 1,
        "seed": 408858366,
        "roadW": 104,
        "pad": 19,
        "cx": 453,
        "cy": 395,
        "cruise": 88.3,
        "yellow": 873,
        "gridlock": 6,
        "target": 40,
        "bases": {
            "sb": 5527,
            "nb": 6716,
            "wb": 7689,
            "eb": 6621
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 95,
        "name": "Fox Plaza",
        "theme": 2,
        "seed": 3063294127,
        "roadW": 120,
        "pad": 15,
        "cx": 510,
        "cy": 413,
        "cruise": 89.8,
        "yellow": 811,
        "gridlock": 5,
        "target": 40,
        "bases": {
            "sb": 6882,
            "nb": 5238,
            "wb": 7096,
            "eb": 7392
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "cross-surge"
    },
    {
        "id": 96,
        "name": "Birch Junction",
        "theme": 3,
        "seed": 1422762592,
        "roadW": 104,
        "pad": 11,
        "cx": 504,
        "cy": 431,
        "cruise": 91.3,
        "yellow": 824,
        "gridlock": 6,
        "target": 42,
        "bases": {
            "sb": 6009,
            "nb": 6289,
            "wb": 5476,
            "eb": 7491
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "staggered"
    },
    {
        "id": 97,
        "name": "Pearl Square",
        "theme": 0,
        "seed": 4077198353,
        "roadW": 104,
        "pad": 18,
        "cx": 498,
        "cy": 398,
        "cruise": 92.8,
        "yellow": 837,
        "gridlock": 5,
        "target": 41,
        "bases": {
            "sb": 5826,
            "nb": 6417,
            "wb": 7234,
            "eb": 7935
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 98,
        "name": "Jade Yard",
        "theme": 1,
        "seed": 2436666818,
        "roadW": 104,
        "pad": 14,
        "cx": 492,
        "cy": 416,
        "cruise": 85.8,
        "yellow": 849,
        "gridlock": 6,
        "target": 41,
        "bases": {
            "sb": 6265,
            "nb": 5882,
            "wb": 7672,
            "eb": 7297
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "platoon"
    },
    {
        "id": 99,
        "name": "Ivory Circle",
        "theme": 2,
        "seed": 796135283,
        "roadW": 104,
        "pad": 10,
        "cx": 486,
        "cy": 434,
        "cruise": 87.3,
        "yellow": 862,
        "gridlock": 5,
        "target": 41,
        "bases": {
            "sb": 6635,
            "nb": 6927,
            "wb": 6075,
            "eb": 6404
        },
        "burstChance": 0.3,
        "burstMax": 2,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "steady"
    },
    {
        "id": 100,
        "name": "Zinc Plaza",
        "theme": 3,
        "seed": 3450571044,
        "roadW": 120,
        "pad": 17,
        "cx": 480,
        "cy": 401,
        "cruise": 88.8,
        "yellow": 800,
        "gridlock": 6,
        "target": 44,
        "bases": {
            "sb": 5548,
            "nb": 7016,
            "wb": 6490,
            "eb": 6830
        },
        "burstChance": 0.3,
        "burstMax": 3,
        "rampMin": 0.6,
        "timeLimitMs": 0,
        "event": "rush-hour"
    }
];


    /* ---------------- seeded rng ---------------- */
    function mulberry32(a) {
        return function () {
            a |= 0; a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* ---------------- geometry (derived from map) ---------------- */
    const laneCache = new Map();
    function lanesFor(m) {
        if (laneCache.has(m.seed)) return laneCache.get(m.seed);
        const off = m.roadW / 4, e = m.roadW / 2;
        const L = {
            sb: { axis: "v", x: m.cx - off, dir: 1, stop: m.cy - e - m.pad, spawn: -70 },
            nb: { axis: "v", x: m.cx + off, dir: -1, stop: m.cy + e + m.pad, spawn: m.h + 70 },
            wb: { axis: "h", y: m.cy - off, dir: -1, stop: m.cx + e + m.pad, spawn: m.w + 70 },
            eb: { axis: "h", y: m.cy + off, dir: 1, stop: m.cx - e - m.pad, spawn: -70 },
        };
        laneCache.set(m.seed, L);
        return L;
    }
    function toLine(c, L) { return L.dir === 1 ? L.stop - c.p : c.p - L.stop; }
    function carRect(c, L) {
        if (L.axis === "v")
            return { x: L.x - CAR_W / 2, y: L.dir === 1 ? c.p - CAR_LEN : c.p, w: CAR_W, h: CAR_LEN };
        return { x: L.dir === 1 ? c.p - CAR_LEN : c.p, y: L.y - CAR_W / 2, w: CAR_LEN, h: CAR_W };
    }
    function overlaps(a, b, tol) {
        return a.x < b.x + b.w - tol && b.x < a.x + a.w - tol &&
            a.y < b.y + b.h - tol && b.y < a.y + a.h - tol;
    }

    /* ---------------- map builders (predefined 1-100, endless generator 101+) ---------------- */
    function mapFromDef(def, level) {
        return {
            seed: def.seed >>> 0, level,
            name: def.name,
            theme: def.theme % THEMES.length,
            w: VIEW_W, h: VIEW_H,
            roadW: def.roadW,
            pad: def.pad,
            cx: def.cx, cy: def.cy,
            cruise: def.cruise,
            yellow: def.yellow,
            gridlock: def.gridlock,
            target: def.target,
            burstChance: def.burstChance,
            burstMax: def.burstMax,
            rampMin: def.rampMin,
            bases: { sb: def.bases.sb, nb: def.bases.nb, wb: def.bases.wb, eb: def.bases.eb },
            event: def.event || "steady",
            timeLimitMs: def.timeLimitMs || 0,
            tries: 0,
            predefined: level <= MAX_PREDEFINED,
        };
    }

    function genEndlessMap(level) {
        /* Endless 101+: deterministic seed from level, escalating scenario generator. */
        const seed = ((level * 1103515245 + 12345) >>> 0);
        const rng = mulberry32(seed);
        const t = Math.min(1, (level - 101) / 120);
        const roadW = [104, 120][Math.floor(rng() * 2)];
        const m = {
            seed, level,
            name: NAME_A[Math.floor(rng() * NAME_A.length)] + " " + NAME_B[Math.floor(rng() * NAME_B.length)],
            theme: Math.floor(rng() * THEMES.length),
            w: VIEW_W, h: VIEW_H,
            roadW,
            pad: Math.round((10 + rng() * 8) * 10) / 10,
            cx: Math.round((480 + (rng() - 0.5) * 120) * 10) / 10,
            cy: Math.round((410 + (rng() - 0.5) * 90) * 10) / 10,
            cruise: Math.round((84 + rng() * 10 + t * 8) * 10) / 10,
            yellow: Math.round(860 - t * 60 - rng() * 40),
            gridlock: rng() < 0.35 ? 5 : 6,
            target: Math.min(70, 42 + Math.floor((level - 101) * 0.6) + Math.floor(rng() * 6)),
            burstChance: Math.min(0.38, 0.24 + t * 0.1 + rng() * 0.04),
            burstMax: rng() < 0.4 ? 3 : 2,
            rampMin: Math.max(0.5, 0.68 - t * 0.1),
            bases: {}, tries: 0,
            event: ["rush-hour", "platoon", "cross-surge", "staggered"][Math.floor(rng() * 4)],
            timeLimitMs: 0,
            predefined: false,
        };
        const bias = 0.72 + rng() * 0.7;
        const hot = LANE_KEYS[Math.floor(rng() * 4)];
        const baseMin = Math.round(6200 - t * 900);
        LANE_KEYS.forEach((k) => {
            let b = baseMin + rng() * 1800;
            if (k === "sb" || k === "nb") b *= bias;
            if (k === hot) b *= 0.78;
            m.bases[k] = Math.max(3800, Math.round(b));
        });
        return m;
    }

    /* Headless proof: a competent controller must be able to win this map. */
    function validateMap(m) {
        const rng = mulberry32((m.seed ^ 0x9e3779b9) >>> 0);
        const lanes = lanesFor(m);
        const st = makeState(m, { mode: "solo", phase: "running", level: m.level });
        let cd = 0;
        while (st.time < 300000) {
            stepSpawns(st, m, lanes, 60, rng);
            stepSim(st, m, lanes, 60);
            cd -= 60;
            if (cd <= 0) { decideSwitch(st, m, lanes, 1, rng); cd = 300; }
            if (st.crash || st.gridlock) return false;
            if (st.passed >= m.target) return true;
        }
        return false;
    }

    function buildMapForLevel(level) {
        if (level <= MAX_PREDEFINED) {
            const def = LEVELS[level - 1];
            return mapFromDef(def, level);
        }
        // Endless 101+: validated generated scenario
        let m = genEndlessMap(level);
        for (let i = 0; i < 12; i++) {
            if (validateMap(m)) { m.tries = i; return m; }
            LANE_KEYS.forEach((k) => { m.bases[k] = Math.round(m.bases[k] * 1.12); });
            m.burstChance *= 0.8;
            m.cruise = Math.max(70, m.cruise - 2);
        }
        // fallback: relax to guaranteed-safe
        m.bases = { sb: 8600, nb: 8600, wb: 8600, eb: 8600 };
        m.burstChance = 0; m.burstMax = 2; m.gridlock = Math.max(m.gridlock, 6); m.tries = 12;
        return m;
    }

    /* ---------------- state ---------------- */
    function makeState(map, opts = {}) {
        const md = opts.mode || "solo";
        const duel = md !== "solo";
        const first = duel ? (Math.random() < 0.5 ? 0 : 1) : 0; /* random first controller */
        return {
            v: 1, phase: opts.phase || "intro", mode: md, level: opts.level || 1, map,
            green: "ns", yellow: 0, greenFor: 0, time: 0,
            cars: [], nextId: 1,
            spawnIn: { sb: 1200, nb: 2600, wb: 4000, eb: 5400 }, pending: [],
            passed: 0, scores: [0, 0],
            controller: first, first, shiftLeft: SHIFT_MS,
            seatSwap: md === "online" ? Math.random() < 0.5 : false, /* random seat assignment */
            botIn: 900, autoIn: 300,
            crash: false, gridlock: false, crashPos: null, jamLane: null, over: null,
            cheated: false,
            cheats: { ghost: false, noJam: false, freeze: false, slow: false, auto: false },
        };
    }

    /* ---------------- pure simulation ---------------- */
    function mayEnter(st, c, L) {
        if (c.runner) return true;
        return ((L.axis === "v") === (st.green === "ns")) && st.yellow <= 0;
    }
    function spawnSpace(st, k, L, m) {
        const cars = st.cars.filter((c) => c.lane === k);
        if (cars.length >= m.gridlock + 1) return false;
        if (!cars.length) return true;
        let tail = cars[0];
        cars.forEach((c) => { if (c.p * L.dir < tail.p * L.dir) tail = c; });
        return (tail.p - L.spawn) * L.dir >= CAR_LEN + GAP + 10;
    }
    function pushCar(st, k, L, m) {
        st.cars.push({ id: st.nextId++, lane: k, p: L.spawn, v: m.cruise, runner: false });
    }
    function stepSpawns(st, m, lanes, dt, rnd) {
        LANE_KEYS.forEach((k) => {
            st.spawnIn[k] -= dt;
            if (st.spawnIn[k] <= 0) {
                const L = lanes[k];
                if (spawnSpace(st, k, L, m)) {
                    pushCar(st, k, L, m);
                    if (rnd() < m.burstChance) { /* occasional platoon */
                        const n = 2 + Math.floor(rnd() * (m.burstMax - 1));
                        const gapMs = ((CAR_LEN + GAP + 16) / m.cruise) * 1000;
                        for (let i = 1; i < n; i++) st.pending.push({ lane: k, t: gapMs * i });
                    }
                    const t = Math.min(1, st.passed / m.target);
                    st.spawnIn[k] = m.bases[k] * (0.6 + rnd() * 0.8) * (1 - (1 - m.rampMin) * t);
                } else st.spawnIn[k] = 500; /* road full: car waits to enter */
            }
        });
        st.pending = st.pending.filter((p) => {
            p.t -= dt;
            if (p.t > 0) return true;
            const L = lanes[p.lane];
            if (spawnSpace(st, p.lane, L, m)) { pushCar(st, p.lane, L, m); return false; }
            p.t = 300;
            return true;
        });
    }
    function stepSim(st, m, lanes, dtMs) {
        const dt = Math.min(dtMs, 120) / 1000;
        st.time += dtMs;
        if (st.yellow > 0) {
            st.yellow -= dtMs;
            if (st.yellow <= 0) {
                st.yellow = 0;
                st.green = st.green === "ns" ? "ew" : "ns";
                st.greenFor = 0;
            }
        } else st.greenFor += dtMs;

        const byLane = {};
        st.cars.forEach((c) => { (byLane[c.lane] = byLane[c.lane] || []).push(c); });
        Object.keys(byLane).forEach((k) => {
            byLane[k].sort((a, b) => (b.p - a.p) * lanes[k].dir);
        });

        st.cars.forEach((c) => {
            const L = lanes[c.lane];
            const tl = toLine(c, L);
            const committed = tl < -4;
            let target = m.cruise;
            if (!committed && !mayEnter(st, c, L))
                target = tl <= 2 ? 0 : Math.min(m.cruise, Math.max(0, (tl - 2) * APPROACH_K));
            const q = byLane[c.lane], idx = q.indexOf(c);
            if (idx > 0) {
                const gap = (q[idx - 1].p - c.p) * L.dir - CAR_LEN;
                if (gap < GAP)
                    target = Math.min(target, gap <= 2 ? 0 : Math.max(0, (gap - 2) * FOLLOW_K));
            }
            const rate = target < c.v ? BRAKE : ACCEL;
            c.v += (target - c.v) * Math.min(1, rate * dt);
            if (c.v < 1 && target === 0) c.v = 0;
            c.p += c.v * dt * L.dir;
        });

        if (!st.crash && !st.cheats.ghost) {
            for (let i = 0; i < st.cars.length && !st.crash; i++) {
                for (let j = i + 1; j < st.cars.length && !st.crash; j++) {
                    const a = st.cars[i], b = st.cars[j];
                    const La = lanes[a.lane], Lb = lanes[b.lane];
                    if (La.axis === Lb.axis) continue;
                    const ra = carRect(a, La), rb = carRect(b, Lb);
                    if (overlaps(ra, rb, 2)) {
                        st.crash = true;
                        st.crashPos = {
                            x: (ra.x + ra.w / 2 + rb.x + rb.w / 2) / 2,
                            y: (ra.y + ra.h / 2 + rb.y + rb.h / 2) / 2,
                        };
                    }
                }
            }
        }

        if (!st.gridlock && !st.cheats.noJam) {
            LANE_KEYS.forEach((k) => {
                const waiting = st.cars.filter((c) => c.lane === k && toLine(c, lanes[k]) > -2).length;
                if (waiting >= m.gridlock) { st.gridlock = true; st.jamLane = k; }
            });
        }

        st.cars = st.cars.filter((c) => {
            const L = lanes[c.lane];
            const end = L.axis === "v" ? m.h : m.w;
            const gone = L.dir === 1 ? c.p - CAR_LEN > end + 70 : c.p + CAR_LEN < -70;
            if (gone) { st.passed++; st.scores[st.controller]++; }
            return !gone;
        });
    }
    function switchLights(st, m, lanes) {
        if (st.yellow > 0) return false;
        st.yellow = m.yellow;
        LANE_KEYS.forEach((k) => {
            const L = lanes[k];
            if ((L.axis === "v") !== (st.green === "ns")) return;
            const cands = st.cars
                .filter((c) => c.lane === k && c.v > RUNNER_MIN_V && toLine(c, L) < RUNNER_WINDOW && toLine(c, L) > -4)
                .sort((a, b) => toLine(a, L) - toLine(b, L));
            if (cands.length) cands[0].runner = true;
        });
        return true;
    }
    /* Shared brain: map validator (skill 1), duel bot (.95), autopilot cheat (1). */
    function decideSwitch(st, m, lanes, skill, rnd) {
        if (st.yellow > 0) return false;
        const span = m.roadW + 2 * m.pad + CAR_LEN + 10;
        const gk = st.green === "ns" ? ["sb", "nb"] : ["wb", "eb"];
        const rk = st.green === "ns" ? ["wb", "eb"] : ["sb", "nb"];
        for (const c of st.cars) {
            if (!gk.includes(c.lane)) continue;
            const past = -toLine(c, lanes[c.lane]);
            if ((past > 4 && past < span) || (past > -100 && past <= 4 && c.v > RUNNER_MIN_V)) return false;
        }
        const demand = (keys) => st.cars.filter((c) => keys.includes(c.lane) && toLine(c, lanes[c.lane]) > -2).length;
        const gD = demand(gk), rD = demand(rk);
        let rMax = 0;
        rk.forEach((k) => {
            const n = st.cars.filter((c) => c.lane === k && toLine(c, lanes[k]) > -2).length;
            if (n > rMax) rMax = n;
        });
        const want = (gD === 0 && rD > 0) || rD >= gD + 2 ||
            (st.greenFor > 7000 && rD >= 2) || (rMax >= m.gridlock - 2 && rD > gD);
        if (want && rnd() < skill) return switchLights(st, m, lanes);
        return false;
    }

    /* ---------------- progress / best (versioned; old progress reset) ---------------- */
    let best = 0;
    try { best = parseInt(localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) { /* ignore */ }
    function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
    let progress = loadProgress();
    function unlockLevel(level) {
        const next = Math.max(1, Math.floor(level));
        if (next > progress.maxLevel) { progress = { v: 1, maxLevel: next }; saveProgress(progress); }
    }

    function evaluateEnd(st) {
        if (st.phase !== "running") return;
        const m = st.map, duel = st.mode !== "solo";
        let over = null;
        if (st.crash) over = { kind: "crash", fault: st.controller, winner: duel ? 1 - st.controller : null };
        else if (st.gridlock) over = { kind: "jam", fault: st.controller, winner: duel ? 1 - st.controller : null };
        else if (st.passed >= m.target)
            over = { kind: "win", winner: duel ? (st.scores[0] === st.scores[1] ? -1 : (st.scores[0] > st.scores[1] ? 0 : 1)) : null };
        if (!over) return;
        st.over = over;
        st.phase = "over";
        if (st.mode === "solo") {
            if (!st.cheated && st.passed > best) { best = st.passed; saveBest(); }
            if (over.kind === "win") unlockLevel(st.level + 1);
        }
    }

    /* ---------------- authority step ---------------- */
    function stepGame(st, dtMs) {
        const m = st.map, lanes = lanesFor(m);
        if (!st.cheats.freeze) stepSpawns(st, m, lanes, dtMs, Math.random);
        stepSim(st, m, lanes, dtMs);
        if (st.mode !== "solo") {
            st.shiftLeft -= dtMs;
            if (st.shiftLeft <= 0) { st.controller = 1 - st.controller; st.shiftLeft += SHIFT_MS; }
        }
        if (st.mode === "duel" && st.controller === 1) {
            st.botIn -= dtMs;
            if (st.botIn <= 0) { decideSwitch(st, m, lanes, 0.95, Math.random); st.botIn = 520 + Math.random() * 420; }
        }
        if (st.cheats.auto && (st.mode === "solo" || st.controller === 0)) {
            st.autoIn -= dtMs;
            if (st.autoIn <= 0) { decideSwitch(st, m, lanes, 1, Math.random); st.autoIn = 300; }
        }
        evaluateEnd(st);
    }

    /* ---------------- HTML skeleton (HUD + board + pad) ---------------- */
    const ui = createGameShell(root, {
      prefix: "tc",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best", "target"] },
      info: [
        { raw: '<span class="gui-chip"><i class="tc-dot" data-dot></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip">Passed <b data-hud-passed>0</b>/<b data-hud-target>–</b></span>' },
        { raw: '<span class="gui-chip" data-chip-queue>Queue <b data-hud-queue>0</b>/<b data-hud-qlimit>–</b></span>' },
        { raw: '<span class="gui-chip"><i class="tc-dot" data-green-dot></i><b data-hud-green>N–S</b></span>' },
        { raw: '<span class="gui-chip" data-chip-turn hidden><b data-turn-name>You</b><span data-turn-time>12s</span><span class="tc-turnbar"><i data-turn-bar></i></span></span>' },
        { raw: '<span class="gui-chip" data-chip-map>–</span>' },
        { raw: '<span class="gui-chip" data-chip-best hidden>Best <b data-hud-best>0</b></span>' },
        { raw: '<span class="gui-chip tc-cheatbadge" data-chip-cheat hidden>CHEATS</span>' },
      ],
      controls: [
        { label: "Switch lights", icon: "toggleRight", attrs: ' data-hud-switch title="Switch lights (Space)" aria-label="Switch lights"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("svg", { "data-svg": "", viewBox: "0 0 960 820", "aria-hidden": "true" }, board);
          return {};
        },
      },
      overlays: {
        wait: {
          title: "Waiting for host…",
          paragraphs: ['Hi <b data-player></b> — the host is setting up the junction. The game will appear here automatically.'],
        },
        intro: {
          title: "Traffic Control",
          body: `<p>Green serves one axis. Switch with the big button, <b>Space</b>, or a click on the junction. A fast car near the stop line <b>runs the yellow</b> — switch only on a clear crossing, and never let a road fill up.</p><div class="tc-mapinfo" data-intro-info></div><div class="tc-seg" data-mode-row><button type="button" data-act="mode" data-mode="solo">Solo</button><button type="button" data-act="mode" data-mode="duel">Vs Bot</button></div><p data-first-note></p><p data-guest-note hidden>Only the host can start. You'll be assigned a random seat.</p>`,
          actions: [
            { label: "Start game", attrs: ' data-act="start" data-btn-start' },
            { label: "New map", variant: "ghost", attrs: ' data-act="reroll" data-btn-reroll' },
            { label: "How to play", variant: "ghost", attrs: " data-help" },
          ],
        },
        over: {
          title: '<span data-over-title>Game over</span>',
          body: '<p data-over-reason></p><p data-over-scores></p>',
          actions: [
            { label: "Play again", attrs: ' data-act="restart"' },
            { label: "Next level", variant: "ghost", attrs: ' data-act="next" data-btn-next hidden' },
            { label: "New map", variant: "ghost", attrs: ' data-act="reroll" data-btn-reroll2' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Steps", items: [
              "<b>One green at a time.</b> North–South or East–West flows; the rest queue at the stop line.",
              "<b>Switch:</b> big button, <b>Space</b>, or click/tap the junction. A short yellow plays before the other axis goes green.",
              "<b>Yellow runners:</b> a car at speed near the line will not stop (amber outline). Switch while one is crossing and it gets hit — crash = game over.",
              "<b>Gridlock:</b> if one approach fills up, the city jams. Watch the Queue chip and give the busy road green in time.",
              "<b>Duel (bot / online):</b> control alternates every 12 s. Cars that exit during your shift score for you; a crash or jam on your shift loses the duel. First controller and seats are random.",
            ] },
            { title: "Keys", items: [
              '<span class="gui-kbd">Space</span> switch · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> close',
            ] },
          ],
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats", closeLabel: "Close", closeAction: "cheats-close",
          paragraphs: ["Local mode only. Using any cheat disables best-score saving."],
          toggles: [
            ["ghost", "Ghost mode"], ["noJam", "No gridlock"], ["freeze", "Freeze spawns"],
            ["slow", "Slow motion"], ["auto", "Autopilot"],
          ].map(([key, label]) => ({ key: "act", value: "cheat-toggle", label, attrs: ` data-key="${key}"` })),
          cardActions: [
            ["pass5", "+5 passed"], ["clear", "Clear traffic"], ["skip", "Skip yellow"],
          ].map(([key, label]) => ({ key: "act", value: "cheat-btn", label, attrs: ` data-key="${key}"` })),
        },
      },
      pad: {
        build(padEl, { mk }) {
          const b = mk("button", { class: "tc-switch", type: "button", "data-act": "switch" }, padEl);
          const head = mk("span", {}, b);
          head.innerHTML = iconSVG("toggleRight", { size: 16 }) + " <b>Switch lights</b>";
          mk("small", { "data-switch-sub": "", text: "Green: N–S" }, b);
        },
      },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-resume]").forEach((b) => { b.dataset.act = "pause"; });
    const pauseIconWrap = document.createElement("span");
    pauseIconWrap.dataset.pauseIcon = "";
    const pauseSvg = root.querySelector('[data-ui-action="pause"] svg');
    if (pauseSvg) { pauseSvg.before(pauseIconWrap); pauseIconWrap.append(pauseSvg); }
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ui.app.classList.add("touch");

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-svg]'), boardEl = $('[data-board]');
    const hudPassed = $('[data-hud-passed]'), hudQueue = $('[data-hud-queue]');
    const hudTarget = $('[data-hud-target]'), hudQLimit = $('[data-hud-qlimit]');
    const chipQueue = $('[data-chip-queue]'), greenDot = $('[data-green-dot]'), hudGreen = $('[data-hud-green]');
    const chipTurn = $('[data-chip-turn]'), turnName = $('[data-turn-name]'), turnTime = $('[data-turn-time]'), turnBar = $('[data-turn-bar]');
    const chipMap = $('[data-chip-map]'), chipBest = $('[data-chip-best]'), hudBest = $('[data-hud-best]'), chipCheat = $('[data-chip-cheat]');
    const statusEl = $('[data-status]'), dotEl = $('[data-dot]');
    const ovWait = $('[data-ov="wait"]'), ovIntro = $('[data-ov="intro"]'), ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]'), ovHelp = $('[data-ov="help"]'), ovCheats = $('[data-ov="cheats"]');
    const introInfo = $('[data-intro-info]'), modeRow = $('[data-mode-row]'), firstNote = $('[data-first-note]');
    const btnStart = $('[data-btn-start]'), btnReroll = $('[data-btn-reroll]'), btnReroll2 = $('[data-btn-reroll2]');
    const guestNote = $('[data-guest-note]'), btnNext = $('[data-btn-next]');
    const overTitle = $('[data-over-title]'), overReason = $('[data-over-reason]'), overScores = $('[data-over-scores]');
    const switchBtn = $('[data-act="switch"]'), switchSub = $('[data-switch-sub]');
    const hudSwitch = $('[data-hud-switch]');
    const btnPause = $('[data-pause]'), pauseIcon = $('[data-pause-icon]'), pauseLabel = btnPause.querySelector(".gui-btn-label");
    const btnCheats = $('[data-cheats]'), btnRestart = $('[data-restart]');
    $('[data-player]').textContent = playerName;

    /* ---------------- rendering ---------------- */
    let builtSeed = null, carLayer = null, fxLayer = null, sigEls = [], barEls = [];
    const carEls = new Map();
    let helpOpen = false, cheatsOpen = false, structKey = "", lastPauseIcon = "";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("trafficControlHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("trafficControlHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        ensureStruct();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        ensureStruct();
    }

    function buildScene(m) {
        const t = THEMES[m.theme], rng = mulberry32((m.seed ^ 0x51ab3c) >>> 0);
        const e = m.roadW / 2, off = m.roadW / 2;
        const rx0 = m.cx - e, rx1 = m.cx + e, ry0 = m.cy - e, ry1 = m.cy + e;
        const L = lanesFor(m);
        const s = [];
        s.push(`<rect width="${m.w}" height="${m.h}" fill="${t.ground}"/>`);
        const blocks = [
            { x: 8, y: 8, w: rx0 - 18, h: ry0 - 18 },
            { x: rx1 + 10, y: 8, w: m.w - rx1 - 18, h: ry0 - 18 },
            { x: 8, y: ry1 + 10, w: rx0 - 18, h: m.h - ry1 - 18 },
            { x: rx1 + 10, y: ry1 + 10, w: m.w - rx1 - 18, h: m.h - ry1 - 18 },
        ];
        blocks.forEach((b) => {
            s.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="16" fill="${t.block}"/>`);
            const n = 2 + Math.floor(rng() * 3);
            for (let i = 0; i < n; i++) {
                const bw = 34 + rng() * 46, bh = 26 + rng() * 40;
                const bx = b.x + 18 + rng() * Math.max(1, b.w - bw - 36);
                const by = b.y + 18 + rng() * Math.max(1, b.h - bh - 36);
                s.push(`<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${t.build}"/>`);
            }
            const nt = 1 + Math.floor(rng() * 2);
            for (let i = 0; i < nt; i++) {
                const tx = b.x + 24 + rng() * (b.w - 48), ty = b.y + 24 + rng() * (b.h - 48);
                s.push(`<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(6 + rng() * 5).toFixed(1)}" fill="${t.tree}"/>`);
            }
        });
        s.push(`<rect x="${rx0}" y="0" width="${m.roadW}" height="${m.h}" fill="${t.road}"/>`);
        s.push(`<rect x="0" y="${ry0}" width="${m.w}" height="${m.roadW}" fill="${t.road}"/>`);
        const dash = (x1, y1, x2, y2) =>
            s.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${t.line}" stroke-width="2" stroke-dasharray="14 12" opacity=".5"/>`);
        dash(m.cx, 0, m.cx, L.sb.stop - 10);
        dash(m.cx, L.nb.stop + 10, m.cx, m.h);
        dash(0, m.cy, L.eb.stop - 10, m.cy);
        dash(L.wb.stop + 10, m.cy, m.w, m.cy);
        s.push(`<circle cx="${m.cx}" cy="${m.cy}" r="3" fill="${t.line}" opacity=".3"/>`);
        const bar = (x, y, w, h, axis) =>
            s.push(`<rect data-bar data-axis="${axis}" x="${x}" y="${y}" width="${w}" height="${h}" fill="${t.line}" opacity=".9"/>`);
        bar(rx0 + 3, L.sb.stop, off - 6, 4, "v");
        bar(m.cx + 3, L.nb.stop - 4, off - 6, 4, "v");
        bar(L.wb.stop, ry0 + 3, 4, off - 6, "h");
        bar(L.eb.stop - 4, m.cy + 3, 4, off - 6, "h");
        s.push('<g data-cars></g><g data-fx></g>');
        const heads = [
            { x: rx0 - 16, y: ry0 - 16, axis: "v" }, { x: rx1 + 16, y: ry1 + 16, axis: "v" },
            { x: rx1 + 16, y: ry0 - 16, axis: "h" }, { x: rx0 - 16, y: ry1 + 16, axis: "h" },
        ];
        heads.forEach((h) =>
            s.push(`<circle data-sig data-axis="${h.axis}" cx="${h.x}" cy="${h.y}" r="9" fill="#ef4444" stroke="#ffffff" stroke-width="2.5"/>`));
        svgEl.innerHTML = s.join("");
        carLayer = svgEl.querySelector('[data-cars]');
        fxLayer = svgEl.querySelector('[data-fx]');
        sigEls = Array.from(svgEl.querySelectorAll('[data-sig]'));
        barEls = Array.from(svgEl.querySelectorAll('[data-bar]'));
        carEls.forEach((g) => g.remove());
        carEls.clear();
        builtSeed = m.seed;
    }

    function carSvg(c) {
        const col = CAR_COLORS[c.lane], L = lanesFor(state.map)[c.lane];
        const hw = CAR_W - 6;
        if (L.axis === "v") {
            const y = L.dir === 1 ? -CAR_LEN : 0, wy = L.dir === 1 ? -13 : 7;
            return `<rect x="${-CAR_W / 2}" y="${y}" width="${CAR_W}" height="${CAR_LEN}" rx="5" fill="${col}" stroke="none" stroke-width="2.5"/><rect x="${-hw / 2}" y="${wy}" width="${hw}" height="6" rx="2" fill="#0f172a" opacity=".35"/>`;
        }
        const x = L.dir === 1 ? -CAR_LEN : 0, wx = L.dir === 1 ? -13 : 7;
        return `<rect x="${x}" y="${-CAR_W / 2}" width="${CAR_LEN}" height="${CAR_W}" rx="5" fill="${col}" stroke="none" stroke-width="2.5"/><rect x="${wx}" y="${-hw / 2}" width="6" height="${hw}" rx="2" fill="#0f172a" opacity=".35"/>`;
    }

    function seatOf(p) { return state && state.seatSwap ? 1 - p : p; }
    function mySeat() { return online ? seatOf(playerIndex) : 0; }
    function isMyTurn() {
        return !!state && state.phase === "running" &&
            (state.mode === "solo" || state.controller === mySeat());
    }
    function nameOf(s) {
        if (!state || state.mode === "solo") return "You";
        if (state.mode === "duel") return s === 0 ? "You" : "Bot";
        return (s === mySeat() ? "You" : "Rival") + " (P" + (s + 1) + ")";
    }
    function uiHalt() { return !online && (helpOpen || cheatsOpen); }

    function demandStars(m) {
        let util = 0;
        LANE_KEYS.forEach((k) => { util += (1000 / m.bases[k]) * (1.5 * (CAR_LEN + GAP) / m.cruise); });
        const n = util < 0.32 ? 1 : util < 0.45 ? 2 : 3;
        return "●".repeat(n) + "○".repeat(3 - n);
    }

    function render() {
        const guest = online && !room.isHost;
        const halt = helpOpen || cheatsOpen;
        ovWait.toggleAttribute("hidden", !!state || halt);
        ovIntro.toggleAttribute("hidden", !state || state.phase !== "intro" || halt);
        ovOver.toggleAttribute("hidden", !state || state.phase !== "over" || halt);
        ovPause.toggleAttribute("hidden", !state || state.phase !== "paused" || halt);
        ovHelp.toggleAttribute("hidden", !helpOpen);
        ovCheats.toggleAttribute("hidden", !cheatsOpen || online);
        btnCheats.hidden = online;
        btnPause.hidden = online;
        btnRestart.disabled = !state || state.phase === "intro";
        if (!state) { statusEl.textContent = "Waiting for host…"; return; }

        const m = state.map;
        if (builtSeed !== m.seed) buildScene(m);

        /* fx layer: crash marker / jammed approach */
        let fx = "";
        if (state.crash && state.crashPos) {
            const p = state.crashPos;
            fx = `<circle cx="${p.x}" cy="${p.y}" r="17" fill="none" stroke="#dc2626" stroke-width="3"/><path d="M${p.x - 8} ${p.y - 8}L${p.x + 8} ${p.y + 8}M${p.x + 8} ${p.y - 8}L${p.x - 8} ${p.y + 8}" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>`;
        }
        if (state.gridlock && state.jamLane) {
            const L = lanesFor(m)[state.jamLane], e = m.roadW / 2;
            let r;
            if (state.jamLane === "sb") r = { x: m.cx - e, y: 0, w: e, h: L.stop };
            else if (state.jamLane === "nb") r = { x: m.cx, y: L.stop, w: e, h: m.h - L.stop };
            else if (state.jamLane === "wb") r = { x: L.stop, y: m.cy - e, w: m.w - L.stop, h: e };
            else r = { x: 0, y: m.cy, w: L.stop, h: e };
            fx += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#dc2626" opacity=".12"/>`;
        }
        fxLayer.innerHTML = fx;

        hudTarget.textContent = String(m.target);
        hudQLimit.textContent = String(m.gridlock - 1);
        chipMap.textContent = (state.level <= MAX_PREDEFINED ? "Lv " + state.level + "/100" : "Endless " + state.level) + " · " + m.name;
        chipBest.hidden = state.mode !== "solo" || best <= 0;
        hudBest.textContent = String(best);
        chipTurn.hidden = state.mode === "solo";
        chipCheat.hidden = online || !(state.cheated || Object.values(state.cheats).some(Boolean));

        /* intro */
        const levelLabel = state.level <= MAX_PREDEFINED ? ("Level " + state.level + " / " + MAX_PREDEFINED) : ("Endless " + state.level);
        const eventLabel = m.event ? String(m.event).replace(/-/g, " ") : "steady";
        introInfo.innerHTML =
            `<span class="tc-chip"><b>${levelLabel}</b></span>` +
            `<span class="tc-chip"><b>${m.name}</b></span>` +
            `<span class="tc-chip">${THEMES[m.theme].name} · ${eventLabel}</span>` +
            `<span class="tc-chip">Target <b>${m.target}</b> cars</span>` +
            `<span class="tc-chip">Jam at <b>${m.gridlock}</b></span>` +
            `<span class="tc-chip">Demand <b>${demandStars(m)}</b></span>` +
            `<span class="tc-chip">${state.level <= MAX_PREDEFINED ? "✓ handcrafted scenario" : "✓ endless scenario"}</span>`;
        modeRow.hidden = online;
        modeRow.querySelectorAll("[data-mode]").forEach((b) =>
            b.classList.toggle("on", b.dataset.mode === state.mode));
        if (state.mode === "solo")
            firstNote.innerHTML = "Green starts <b>N–S</b>. You have the wheel, " + escapeName(playerName) + ".";
        else if (state.mode === "duel")
            firstNote.innerHTML = "🪙 Coin flip: <b>" + (state.first === 0 ? "you" : "the bot") +
                "</b> take the first 12-second shift. Cars exiting on your shift score for you.";
        else
            firstNote.innerHTML = "🎲 You are <b>P" + (mySeat() + 1) + "</b>. <b>P" + (seatOf(state.first) + 1) +
                "</b> takes the first 12-second shift. Only the controller can switch.";
        btnStart.hidden = guest;
        btnReroll.hidden = guest;
        btnReroll.textContent = state.level > MAX_PREDEFINED ? "New map" : "Restart level";
        guestNote.hidden = !guest;

        /* over */
        if (state.phase === "over" && state.over) {
            const o = state.over, duel = state.mode !== "solo";
            const iWin = duel ? o.winner === mySeat() : o.kind === "win";
            if (o.kind === "win") {
                overTitle.textContent = !duel ? "Traffic flowing!" :
                    o.winner === -1 ? "Dead heat!" : (iWin ? "You win the duel!" : nameOf(o.winner) + " wins the duel");
                overReason.textContent = !duel
                    ? "You guided " + m.target + " cars through " + m.name + " without a scratch." +
                    (state.cheated ? " (cheats were on — best score not saved)" : "")
                    : "Target reached. Every car that exited on a shift scored for its controller.";
            } else if (o.kind === "crash") {
                overTitle.textContent = duel ? nameOf(o.fault) + " caused a crash" : "Crash!";
                overReason.textContent = "Two cars met inside the junction — a fast car ran the yellow. Wait for the crossing to clear before you switch." +
                    (duel ? " The other seat wins the duel." : "");
            } else {
                overTitle.textContent = duel ? nameOf(o.fault) + " let it jam" : "Gridlock!";
                overReason.textContent = "The " + LANE_NAME[state.jamLane || "sb"] + " approach filled up (" +
                    m.gridlock + " cars). Give the busy road green more often." +
                    (duel ? " The other seat wins the duel." : "");
            }
            overTitle.style.color = iWin ? "#16a34a" : (duel && o.winner === -1 ? "#d97706" : "#dc2626");
            overScores.textContent = duel
                ? nameOf(0) + " " + state.scores[0] + " — " + state.scores[1] + " " + nameOf(1)
                : (state.level <= MAX_PREDEFINED ? "Level " + state.level + " / 100" : "Endless " + state.level) + " · " + state.passed + " passed";
            btnNext.hidden = !(o.kind === "win" && state.mode === "solo" && authority);
            btnNext.textContent = state.level >= MAX_PREDEFINED ? (state.level === MAX_PREDEFINED ? "Start Endless (101+)" : "Next Endless") : "Next level";
            btnReroll2.hidden = guest;
            btnReroll2.textContent = state.level > MAX_PREDEFINED ? "New map" : "Retry level";
        }

        /* cheats panel */
        if (!online) {
            ovCheats.querySelectorAll("[data-key]").forEach((b) => {
                if (b.dataset.act !== "cheat-toggle") return;
                const on = !!state.cheats[b.dataset.key];
                b.classList.toggle("on", on);
                const em = b.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
            });
        }
    }
    function escapeName(s) { const d = document.createElement("i"); d.textContent = s; return d.innerHTML; }

    function ensureStruct() {
        const key = !state ? "wait" :
            [state.phase, state.map.seed, state.mode, state.level, state.cheated,
            state.over ? state.over.kind + state.over.winner : "", state.seatSwap,
                helpOpen, cheatsOpen, best].join("|");
        if (key !== structKey) { structKey = key; render(); }
    }

    function renderDynamic(now) {
        if (!state) return;
        const m = state.map, lanes = lanesFor(m);
        const ex = (online && !room.isHost && state.phase === "running")
            ? Math.min(0.45, (now - recvT) / 1000) : 0; /* guest dead-reckoning */

        state.cars.forEach((c) => {
            let g = carEls.get(c.id);
            if (!g) {
                g = document.createElementNS("http://www.w3.org/2000/svg", "g");
                g.innerHTML = carSvg(c);
                carLayer.appendChild(g);
                carEls.set(c.id, g);
            }
            const L = lanes[c.lane];
            const p = c.p + c.v * L.dir * ex;
            const x = L.axis === "v" ? L.x : p, y = L.axis === "v" ? p : L.y;
            g.setAttribute("transform", "translate(" + x.toFixed(1) + "," + y.toFixed(1) + ")");
            g.firstElementChild.setAttribute("stroke", c.runner ? "#f59e0b" : "none");
        });
        Array.from(carEls.keys()).forEach((id) => {
            if (!state.cars.some((c) => c.id === id)) { carEls.get(id).remove(); carEls.delete(id); }
        });

        const nsG = state.green === "ns", yel = state.yellow > 0;
        const fillFor = (axis) => ((axis === "v") === nsG) ? (yel ? "#f59e0b" : "#22c55e") : "#ef4444";
        sigEls.forEach((el) => el.setAttribute("fill", fillFor(el.dataset.axis)));
        barEls.forEach((el) => el.setAttribute("fill", fillFor(el.dataset.axis)));
        greenDot.style.background = yel ? "#d97706" : "#16a34a";
        hudGreen.textContent = (nsG ? "N–S" : "E–W") + (yel ? " · yellow" : "");

        let longest = 0;
        LANE_KEYS.forEach((k) => {
            const n = state.cars.filter((c) => c.lane === k && toLine(c, lanes[k]) > -2).length;
            if (n > longest) longest = n;
        });
        hudPassed.textContent = String(state.passed);
        hudQueue.textContent = String(longest);
        chipQueue.classList.toggle("warn", longest >= m.gridlock - 2);

        if (state.mode !== "solo") {
            const left = Math.max(0, state.shiftLeft - ex * 1000);
            turnName.textContent = nameOf(state.controller);
            turnTime.textContent = Math.ceil(left / 1000) + "s";
            turnBar.style.width = Math.round((left / SHIFT_MS) * 100) + "%";
        }

        const mine = isMyTurn();
        switchBtn.disabled = !(mine && state.yellow <= 0 && !uiHalt());
        hudSwitch.disabled = switchBtn.disabled;
        switchSub.textContent = state.phase !== "running" ? "Green: " + (nsG ? "N–S" : "E–W")
            : yel ? "Yellow…" : !mine && state.mode !== "solo" ? nameOf(state.controller) + " is driving"
                : "Green: " + (nsG ? "N–S" : "E–W");
        boardEl.dataset.live = mine && !helpOpen && !cheatsOpen ? "1" : "0";
        btnPause.disabled = online || !(state.phase === "running" || state.phase === "paused");
        const pausedNow = state.phase === "paused";
        const pauseText = pausedNow ? "Resume" : "Pause";
        if (pauseLabel.textContent !== pauseText) {
            pauseLabel.textContent = pauseText;
            btnPause.setAttribute("aria-label", pauseText);
            btnPause.title = pauseText + " (P)";
        }
        const iconName = pausedNow ? "play" : "pause";
        if (iconName !== lastPauseIcon) {
            lastPauseIcon = iconName;
            pauseIcon.innerHTML = iconSVG(iconName, { size: 14 });
        }

        let txt, col;
        if (state.phase === "intro") { txt = "Ready"; col = "#94a3b8"; }
        else if (state.phase === "paused") { txt = "Paused"; col = "#94a3b8"; }
        else if (state.phase === "over") {
            const o = state.over, duel = state.mode !== "solo";
            const iWin = duel ? o.winner === mySeat() : o.kind === "win";
            txt = iWin ? "You win!" : (duel && o.winner === -1 ? "Draw" : "Game over");
            col = iWin ? "#16a34a" : (duel && o.winner === -1 ? "#d97706" : "#dc2626");
        } else if (state.mode === "solo" || mine) { txt = "Your turn"; col = "#16a34a"; }
        else { txt = nameOf(state.controller) + " is driving"; col = "#d97706"; }
        statusEl.textContent = txt;
        dotEl.style.background = col;
    }

    /* ---------------- networking / actions ---------------- */
    let destroyed = false, raf = 0, lastT = 0, lastPub = 0, recvT = 0, pausedAt = 0;

    function pushIfHost() {
        if (online && room.isHost) {
            lastPub = performance.now();
            room.publishState(state).catch(console.warn);
        }
    }
    function newGame(level, md, phase) {
        const lv = Math.max(1, Math.floor(level || 1));
        state = makeState(buildMapForLevel(lv), { mode: md, phase: phase || "intro", level: lv });
        pausedAt = 0;
        lastT = performance.now();
        recvT = lastT;
    }
    function newGameRandomEndless(level, md, phase) {
        const lv = Math.max(MAX_PREDEFINED + 1, Math.floor(level || MAX_PREDEFINED + 1));
        // random-seeded endless variant (reroll)
        const seed = (Math.random() * 0x7fffffff) >>> 0;
        const rng = mulberry32(seed);
        const t = Math.min(1, (lv - 101) / 120);
        const roadW = [104, 120][Math.floor(rng() * 2)];
        const m = {
            seed, level: lv,
            name: NAME_A[Math.floor(rng() * NAME_A.length)] + " " + NAME_B[Math.floor(rng() * NAME_B.length)],
            theme: Math.floor(rng() * THEMES.length),
            w: VIEW_W, h: VIEW_H, roadW,
            pad: Math.round((10 + rng() * 8) * 10) / 10,
            cx: Math.round((480 + (rng() - 0.5) * 120) * 10) / 10,
            cy: Math.round((410 + (rng() - 0.5) * 90) * 10) / 10,
            cruise: Math.round((84 + rng() * 10 + t * 8) * 10) / 10,
            yellow: Math.round(860 - t * 60 - rng() * 40),
            gridlock: rng() < 0.35 ? 5 : 6,
            target: Math.min(70, 42 + Math.floor((lv - 101) * 0.6) + Math.floor(rng() * 6)),
            burstChance: Math.min(0.38, 0.24 + t * 0.1 + rng() * 0.04),
            burstMax: rng() < 0.4 ? 3 : 2,
            rampMin: Math.max(0.5, 0.68 - t * 0.1),
            bases: {}, tries: 0,
            event: ["rush-hour", "platoon", "cross-surge", "staggered"][Math.floor(rng() * 4)],
            timeLimitMs: 0, predefined: false,
        };
        const bias = 0.72 + rng() * 0.7;
        const hot = LANE_KEYS[Math.floor(rng() * 4)];
        const baseMin = Math.round(6200 - t * 900);
        LANE_KEYS.forEach((k) => { let b = baseMin + rng() * 1800; if (k === "sb" || k === "nb") b *= bias; if (k === hot) b *= 0.78; m.bases[k] = Math.max(3800, Math.round(b)); });
        for (let i = 0; i < 12; i++) { if (validateMap(m)) { m.tries = i; break; } LANE_KEYS.forEach((k) => { m.bases[k] = Math.round(m.bases[k] * 1.12); }); m.burstChance *= 0.8; m.cruise = Math.max(70, m.cruise - 2); if (i === 11) { m.bases = { sb: 8600, nb: 8600, wb: 8600, eb: 8600 }; m.burstChance = 0; m.burstMax = 2; m.gridlock = Math.max(m.gridlock, 6); m.tries = 12; } }
        state = makeState(m, { mode: md, phase: phase || "intro", level: lv });
        pausedAt = 0; lastT = performance.now(); recvT = lastT;
    }
    function applyAction(action, actorSeat) {
        if (!state || !action) return;
        const st = state;
        switch (action.type) {
            case "switch":
                if (st.phase === "running" && actorSeat === st.controller && !uiHalt())
                    switchLights(st, st.map, lanesFor(st.map));
                break;
            case "start":
                if (st.phase === "intro" && authority) st.phase = "running";
                break;
            case "restart":
                newGame(st.level, st.mode, "running");
                break;
            case "reroll":
                if (authority && (st.phase === "intro" || st.phase === "over")) {
                    if (st.level > MAX_PREDEFINED) newGameRandomEndless(st.level, st.mode, "intro");
                    else newGame(st.level, st.mode, "intro"); // predefined reloads same handcrafted level
                }
                break;
            case "next":
                if (authority && st.phase === "over" && st.over && st.over.kind === "win" && st.mode === "solo")
                    newGame(st.level + 1, st.mode, "running");
                break;
            case "mode":
                if (!online && st.phase === "intro" && (action.value === "solo" || action.value === "duel")) {
                    st.mode = action.value;
                    st.controller = st.first = action.value === "duel" ? (Math.random() < 0.5 ? 0 : 1) : 0;
                    st.scores = [0, 0];
                    st.shiftLeft = SHIFT_MS;
                }
                break;
            case "pause":
                if (!online) {
                    if (st.phase === "running") {
                        st.phase = "paused";
                        pausedAt = performance.now();
                    } else if (st.phase === "paused") {
                        st.phase = "running";
                        /* shift time anchors so the pause gap never becomes a simulation jump */
                        const delta = Math.max(0, performance.now() - pausedAt);
                        lastT += delta; recvT += delta; lastPub += delta; pausedAt = 0;
                    }
                }
                break;
            case "cheat": {
                if (online) break;
                st.cheated = true;
                const key = action.key;
                if (action.op === "toggle" && key in st.cheats) st.cheats[key] = !st.cheats[key];
                else if (key === "pass5" && st.phase === "running") {
                    st.passed += 5; st.scores[st.controller] += 5; evaluateEnd(st);
                } else if (key === "clear") { st.cars = []; st.pending = []; }
                else if (key === "skip" && st.yellow > 0) {
                    st.yellow = 0; st.green = st.green === "ns" ? "ew" : "ns"; st.greenFor = 0;
                }
                break;
            }
        }
        ensureStruct();
        renderDynamic(performance.now());
        pushIfHost();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }
    function trySwitch() {
        if (state && state.phase === "running" && isMyTurn() && state.yellow <= 0 && !helpOpen && !cheatsOpen)
            submitAction({ type: "switch" });
    }

    /* ---------------- main loop ---------------- */
    function frame(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(120, now - (lastT || now));
        lastT = now;
        if (state && authority && state.phase === "running" && !uiHalt()) {
            stepGame(state, dt * (state.cheats.slow ? 0.55 : 1));
            if (state.phase !== "running") { ensureStruct(); pushIfHost(); }
            else if (online && room.isHost && now - lastPub > 250) pushIfHost();
        }
        if (state) { ensureStruct(); renderDynamic(now); }
    }

    /* ---------------- events ---------------- */
    function handleClick(e) {
        if (destroyed) return;
        const t = e.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-hud-switch]")) { trySwitch(); return; }
        const btn = t.closest("[data-act]");
        if (btn) {
            const act = btn.dataset.act;
            if (act === "switch") trySwitch();
            else if (act === "restart") { if (state && state.phase !== "intro") submitAction({ type: "restart" }); }
            else if (act === "start" || act === "reroll" || act === "next" || act === "pause")
                submitAction({ type: act });
            else if (act === "mode") submitAction({ type: "mode", value: btn.dataset.mode });
            else if (act === "cheat-toggle") submitAction({ type: "cheat", op: "toggle", key: btn.dataset.key });
            else if (act === "cheat-btn") submitAction({ type: "cheat", op: btn.dataset.key, key: btn.dataset.key });
            return;
        }
        if (t.closest("[data-board]") && !t.closest(".gui-ov") && !t.closest("button")) trySwitch();
    }
    function handleKey(e) {
        if (destroyed || !state) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const k = e.key;
        /* priority: help -> cheats -> pause -> Escape -> game actions */
        if (k === "h" || k === "H") { e.preventDefault(); toggleHelp(); return; }
        if (k === "c" || k === "C") { e.preventDefault(); toggleCheats(); return; }
        if (k === "p" || k === "P") {
            e.preventDefault();
            if (!online && !helpOpen && !cheatsOpen && (state.phase === "running" || state.phase === "paused"))
                submitAction({ type: "pause" });
            return;
        }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (!online && state.phase === "paused") submitAction({ type: "pause" });
            return;
        }
        if (helpOpen || cheatsOpen || tag === "BUTTON") return;
        if (k === " " || e.code === "Space") {
            e.preventDefault();
            if (e.repeat) return;
            if (state.phase === "intro") { if (authority) submitAction({ type: "start" }); }
            else if (state.phase === "over") submitAction({ type: "restart" });
            else if (state.phase === "paused") submitAction({ type: "pause" });
            else trySwitch();
        } else if (k === "r" || k === "R") {
            if (state.phase !== "intro") submitAction({ type: "restart" });
        }
    }
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------------- boot ---------------- */
    if (online) {
        room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; ensureStruct(); });
        if (room.isHost) {
            newGame(1, "online", "intro");
            pushIfHost();
            room.onAction((action) => { if (!destroyed) applyAction(action, seatOf(1)); });
        } else {
            room.onState((nextState) => {
                if (destroyed || !nextState) return;
                state = nextState;
                recvT = performance.now();
                ensureStruct();
                renderDynamic(recvT);
            });
        }
    } else {
        const startLevel = Math.max(1, Math.min(progress.maxLevel || 1, MAX_PREDEFINED + 9999));
        newGame(startLevel, "solo", "intro");
    }
    ensureStruct();
    renderDynamic(performance.now());
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            destroyed = true;
            cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            carEls.clear();
            laneCache.clear();
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}