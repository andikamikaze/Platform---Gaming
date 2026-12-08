/*
 * airport-manager.js ΓÇö permainan singleplayer (improved).
 * Pemain mengatur seluruh lalu lintas bandara tanpa lawan bot atau giliran.
 * 8 layout bandara ┬╖ tema cuaca/siang-malam ┬╖ efek visual & suara ┬╖ jenis penerbangan.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- airport-manager ΓÇö gameplay ---- */
.am-app [data-board]{position:relative;padding-top:56px;min-height:360px;box-sizing:border-box}
.am-app [data-board] .gui-board-top{z-index:3}
.am-app [data-board] .gui-ov{z-index:4}
.am-app .am-svg{border-radius:16px;box-shadow:0 14px 34px rgba(2,6,23,.3),0 0 0 1px rgba(148,163,184,.25);display:block;width:100%;height:auto;aspect-ratio:880/520;max-height:100%;margin:0 auto;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.am-app .am-lbl{font:700 10px ui-monospace,monospace;fill:#334155;paint-order:stroke;stroke:#f8fafc;stroke-width:2.4}
.am-app .am-callsign{font:700 9px ui-monospace,monospace;fill:#0f172a;paint-order:stroke;stroke:#f8fafc;stroke-width:2.6}
.am-app .am-plane{cursor:pointer}
.am-app .am-plane .am-pbody{transition:transform .12s linear}
.am-app .am-runway,.am-app .am-gate{cursor:pointer}
.am-app .am-hl{opacity:0;transition:opacity .15s}
.am-app .am-free .am-hl{opacity:.55;stroke:#22c55e}
.am-app .am-picked .am-hl{opacity:1;stroke:#6366f1}
.am-app .am-free:hover .am-hl{opacity:.9}
.am-app .am-nav{animation:am-blink 1.1s steps(2) infinite}
.am-app .am-beacon{animation:am-blink 1.6s steps(2) infinite}
.am-app .am-edgelight{animation:am-glow 2.2s ease-in-out infinite}
.am-app .am-emergency .am-callsign{fill:#dc2626}
.am-app .am-emergency .am-pbody{animation:am-empulse 0.9s ease-in-out infinite}
.am-app .am-critical [data-ring]{animation:am-empulse .7s ease-in-out infinite}
.am-app .am-divert .am-pbody{opacity:.85}
.am-app .am-wave{stroke-dasharray:10 14;animation:am-wave 3s linear infinite}
.am-app .am-rain line{animation:am-rain .7s linear infinite}
.am-app .am-cloud{opacity:.85}
.am-app .am-fx-puff{animation:am-puff .6s ease-out forwards}
.am-app .am-fx-pop{animation:am-pop 1s ease-out forwards;font:800 12px ui-monospace,monospace;paint-order:stroke;stroke:#f8fafc;stroke-width:3}
.am-app .am-prog{position:relative;overflow:hidden;min-width:70px}
.am-app .am-prog i{position:absolute;left:0;top:0;bottom:0;background:rgba(34,197,94,.35);width:0%}
.am-app .am-pips b{letter-spacing:2px}
.am-app .am-group{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.am-app .am-selinfo{font:600 11px ui-monospace,monospace;color:#475569;min-width:120px}
.am-app .am-win{color:#16a34a}
.am-app .am-lose{color:#dc2626}
@keyframes am-blink{0%,49%{opacity:1}50%,100%{opacity:.15}}
@keyframes am-glow{0%,100%{opacity:.5}50%{opacity:1}}
@keyframes am-empulse{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes am-wave{to{stroke-dashoffset:-48}}
@keyframes am-rain{from{transform:translateY(-14px)}to{transform:translateY(14px)}}
@keyframes am-puff{from{opacity:.7;transform:scale(.4)}to{opacity:0;transform:scale(2.4)}}
@keyframes am-pop{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-26px)}}
@media (max-width:560px){.am-app [data-board]{padding-top:72px;min-height:300px}}
`;


export const META = {
    id: "airport-manager",
    name: "Airport Manager",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Clear planes to land across 8 airport layouts, day/night & weather, emergencies and cargo.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 4v40M24 10l-9 7M24 10l9 7M24 30l-7 6M24 30l7 6M6 24h36"/></svg>`,
    bg: ["#7dd3fc", "#4338ca"],
};

/* ============================ ENGINE (murni) ============================ */

const MAX_DELAYS = 3;
const MAX_HOLDING = 5;
const APPROACH_SPEED = 190;
const TAXI_SPEED = 80;
const TAKEOFF_SPEED = 240;
const ROLL_EXIT_X = 910;

/* ---- Desain bandara + tema cuaca. Tiap level memilih satu layout acak. ---- */
const LAYOUTS = [
    {
        id: "hub", name: "Central Hub", seed: 101, wind: 240,
        theme: { sky: ["#bae6fd", "#e0f2fe"], grass: "#79b57e", night: 0, rain: 0, label: "DAY ┬╖ WIND 240/8" },
        runways: [{ id: 0, x0: 60, x1: 840, y: 396 }, { id: 1, x0: 60, x1: 840, y: 454 }],
        gates: [{ id: 0, x: 180, y: 296 }, { id: 1, x: 440, y: 296 }, { id: 2, x: 700, y: 296 }],
        hold: { cx: 440, cy: 108, r0: { x: 112, y: 56 }, r1: { x: 190, y: 96 }, speed: 0.55 },
        terminal: { x0: 130, y0: 242, x1: 750, y1: 278, h: 26 },
        tower: { x: 100, y: 336, w: 40, h: 56 },
        taxiY: 454, road: 500,
        extras: [{ x0: 70, y0: 186, x1: 150, y1: 218, h: 14, c: ["#bfdbfe", "#7dd3fc", "#38bdf8"] }],
    },
    {
        id: "regional", name: "Regional Field", seed: 202, wind: 190,
        theme: { sky: ["#fbcfe8", "#fed7aa"], grass: "#8faf7e", night: 0, rain: 0, label: "SUNSET ┬╖ WIND 190/6" },
        runways: [{ id: 0, x0: 80, x1: 800, y: 424 }],
        gates: [{ id: 0, x: 220, y: 288 }, { id: 1, x: 420, y: 288 }, { id: 2, x: 620, y: 288 }],
        hold: { cx: 420, cy: 98, r0: { x: 100, y: 52 }, r1: { x: 168, y: 88 }, speed: 0.58 },
        terminal: { x0: 170, y0: 236, x1: 670, y1: 266, h: 22 },
        tower: { x: 110, y: 344, w: 36, h: 48 },
        taxiY: 424,
        extras: [
            { x0: 60, y0: 180, x1: 160, y1: 214, h: 16, c: ["#dbeafe", "#93c5fd", "#60a5fa"] },
            { x0: 730, y0: 184, x1: 830, y1: 216, h: 14, c: ["#dbeafe", "#93c5fd", "#60a5fa"] },
        ],
    },
    {
        id: "crosswind", name: "Crosswind Port", seed: 303, wind: 300,
        theme: { sky: ["#a5f3fc", "#e0f2fe"], grass: "#79b57e", night: 0, rain: 0, label: "DAY ┬╖ XWIND 300/12" },
        runways: [{ id: 0, x0: 50, x1: 830, y: 384 }, { id: 1, x0: 180, x1: 850, y: 462 }],
        gates: [{ id: 0, x: 140, y: 292 }, { id: 1, x: 320, y: 292 }, { id: 2, x: 500, y: 292 }, { id: 3, x: 680, y: 292 }],
        hold: { cx: 430, cy: 96, r0: { x: 120, y: 54 }, r1: { x: 198, y: 90 }, speed: 0.52 },
        terminal: { x0: 100, y0: 238, x1: 760, y1: 270, h: 24 },
        tower: { x: 82, y: 342, w: 38, h: 54 },
        taxiY: 462,
        extras: [{ x0: 730, y0: 180, x1: 840, y1: 214, h: 16, c: ["#bfdbfe", "#7dd3fc", "#38bdf8"] }],
    },
    {
        id: "cargo", name: "Cargo Complex", seed: 404, wind: 270,
        theme: { sky: ["#0f172a", "#334155"], grass: "#3f6b4a", night: 1, rain: 0, label: "NIGHT ┬╖ WIND 270/5" },
        runways: [{ id: 0, x0: 70, x1: 850, y: 398 }, { id: 1, x0: 70, x1: 850, y: 456 }],
        gates: [{ id: 0, x: 130, y: 294 }, { id: 1, x: 290, y: 294 }, { id: 2, x: 440, y: 294 }, { id: 3, x: 590, y: 294 }, { id: 4, x: 750, y: 294 }],
        hold: { cx: 440, cy: 94, r0: { x: 132, y: 50 }, r1: { x: 214, y: 86 }, speed: 0.5 },
        terminal: { x0: 90, y0: 240, x1: 800, y1: 270, h: 24 },
        tower: { x: 60, y: 338, w: 36, h: 50 },
        taxiY: 456, fuel: 1, parked: [[200, 340], [500, 340]],
        extras: [
            { x0: 50, y0: 178, x1: 170, y1: 212, h: 18, c: ["#fde68a", "#fbbf24", "#d97706"] },
            { x0: 730, y0: 178, x1: 850, y1: 212, h: 18, c: ["#fde68a", "#fbbf24", "#d97706"] },
        ],
    },
    {
        id: "island", name: "Island Hop", seed: 505, wind: 90,
        theme: { sky: ["#67e8f9", "#cffafe"], grass: "#86c98a", night: 0, rain: 0, label: "DAY ┬╖ SEA BREEZE 090/10" },
        runways: [{ id: 0, x0: 120, x1: 760, y: 420 }],
        gates: [{ id: 0, x: 260, y: 292 }, { id: 1, x: 460, y: 292 }, { id: 2, x: 640, y: 292 }],
        hold: { cx: 430, cy: 96, r0: { x: 110, y: 52 }, r1: { x: 180, y: 88 }, speed: 0.56 },
        terminal: { x0: 210, y0: 238, x1: 690, y1: 268, h: 22 },
        tower: { x: 150, y: 340, w: 34, h: 46 },
        taxiY: 420, water: [[0, 470], [880, 470], [880, 520], [0, 520]],
        extras: [{ x0: 700, y0: 180, x1: 800, y1: 212, h: 14, c: ["#bae6fd", "#7dd3fc", "#38bdf8"] }],
    },
    {
        id: "coastal", name: "Coastal Sunset", seed: 606, wind: 210,
        theme: { sky: ["#f97316", "#fde68a"], grass: "#9ab87a", night: 0, rain: 0, label: "SUNSET ┬╖ WIND 210/7" },
        runways: [{ id: 0, x0: 70, x1: 820, y: 400 }, { id: 1, x0: 140, x1: 860, y: 458 }],
        gates: [{ id: 0, x: 180, y: 292 }, { id: 1, x: 380, y: 292 }, { id: 2, x: 580, y: 292 }, { id: 3, x: 760, y: 292 }],
        hold: { cx: 440, cy: 96, r0: { x: 120, y: 52 }, r1: { x: 196, y: 88 }, speed: 0.54 },
        terminal: { x0: 130, y0: 238, x1: 800, y1: 268, h: 24 },
        tower: { x: 80, y: 340, w: 36, h: 50 },
        taxiY: 458, water: [[0, 0], [880, 0], [880, 40], [0, 40]],
        extras: [{ x0: 60, y0: 180, x1: 150, y1: 212, h: 14, c: ["#fed7aa", "#fdba74", "#fb923c"] }],
    },
    {
        id: "metro", name: "Metro International", seed: 707, wind: 250,
        theme: { sky: ["#93c5fd", "#dbeafe"], grass: "#79b57e", night: 0, rain: 0, label: "DAY ┬╖ WIND 250/9" },
        runways: [{ id: 0, x0: 50, x1: 840, y: 372 }, { id: 1, x0: 50, x1: 840, y: 424 }, { id: 2, x0: 120, x1: 860, y: 476 }],
        gates: [{ id: 0, x: 120, y: 288 }, { id: 1, x: 260, y: 288 }, { id: 2, x: 400, y: 288 }, { id: 3, x: 540, y: 288 }, { id: 4, x: 680, y: 288 }, { id: 5, x: 800, y: 288 }],
        hold: { cx: 440, cy: 92, r0: { x: 140, y: 48 }, r1: { x: 220, y: 84 }, speed: 0.5 },
        terminal: { x0: 80, y0: 234, x1: 840, y1: 264, h: 26 },
        tower: { x: 40, y: 330, w: 36, h: 52 },
        taxiY: 476, road: 505, radar: 1, parked: [[300, 330], [620, 330]],
        extras: [{ x0: 760, y0: 176, x1: 860, y1: 210, h: 16, c: ["#bfdbfe", "#7dd3fc", "#38bdf8"] }],
    },
    {
        id: "highland", name: "Highland Storm", seed: 808, wind: 320,
        theme: { sky: ["#475569", "#94a3b8"], grass: "#5f8f6a", night: 0, rain: 1, label: "RAIN ┬╖ WIND 320/14" },
        runways: [{ id: 0, x0: 90, x1: 810, y: 410 }, { id: 1, x0: 160, x1: 850, y: 464 }],
        gates: [{ id: 0, x: 200, y: 292 }, { id: 1, x: 400, y: 292 }, { id: 2, x: 600, y: 292 }, { id: 3, x: 760, y: 292 }],
        hold: { cx: 430, cy: 96, r0: { x: 118, y: 52 }, r1: { x: 192, y: 88 }, speed: 0.52 },
        terminal: { x0: 150, y0: 238, x1: 800, y1: 268, h: 24 },
        tower: { x: 100, y: 340, w: 36, h: 50 },
        taxiY: 464, hangar: 1,
        extras: [{ x0: 60, y0: 178, x1: 140, y1: 212, h: 16, c: ["#e2e8f0", "#cbd5e1", "#94a3b8"] }],
    },
];

let L = LAYOUTS[0];
let RUNWAYS = L.runways;
let GATES = L.gates;
let HOLD = L.hold;
const CALLSIGNS = ["TZ", "GA", "JT", "QZ", "ID", "SJ"];
const LIVERIES = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
/* ---- Campaign: 100 handcrafted levels, 101+ endless generator ---- */
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "airportManagerCampaignV1";
const LEGACY_BEST_KEY = "airportManagerBest";
const MAX_PREDEFINED = 100;

const LEVELS = [
  { id:1, name:"First Day", layout:"hub", maxDelays:3, targetHandled:4, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":80000,"unloadMs":3800,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":80000,"unloadMs":3800,"gap":9000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":80000,"unloadMs":3800,"gap":9000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":80000,"unloadMs":3800,"gap":9000,"size":1.08,"bonus":0}
    ] },
  { id:2, name:"Morning Breeze", layout:"regional", maxDelays:3, targetHandled:5, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":78000,"unloadMs":3800,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":78000,"unloadMs":3800,"gap":8800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":78000,"unloadMs":3800,"gap":8800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":78000,"unloadMs":3800,"gap":8800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":78000,"unloadMs":3800,"gap":8800,"size":1.14,"bonus":0}
    ] },
  { id:3, name:"Island Welcome", layout:"island", maxDelays:3, targetHandled:5, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":76000,"unloadMs":3800,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":76000,"unloadMs":3800,"gap":8500,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":76000,"unloadMs":3800,"gap":8500,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":76000,"unloadMs":3800,"gap":8500,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":76000,"unloadMs":3800,"gap":8500,"size":1.14,"bonus":0}
    ] },
  { id:4, name:"Sunset Shift", layout:"coastal", maxDelays:3, targetHandled:6, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":76000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":76000,"unloadMs":4000,"gap":8500,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":76000,"unloadMs":4000,"gap":8500,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":76000,"unloadMs":4000,"gap":8500,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":76000,"unloadMs":4000,"gap":8500,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":76000,"unloadMs":4000,"gap":8500,"size":0.9,"bonus":0}
    ] },
  { id:5, name:"Twin Runways", layout:"hub", maxDelays:3, targetHandled:6, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":74000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":74000,"unloadMs":4000,"gap":8200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":74000,"unloadMs":4000,"gap":8200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":74000,"unloadMs":4000,"gap":8200,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":74000,"unloadMs":4000,"gap":8200,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":74000,"unloadMs":4000,"gap":8200,"size":0.9,"bonus":0}
    ] },
  { id:6, name:"Regional Rush", layout:"regional", maxDelays:3, targetHandled:6, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":72000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":0.9,"bonus":0}
    ] },
  { id:7, name:"Sea Breeze", layout:"island", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":72000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":72000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0}
    ] },
  { id:8, name:"Golden Hour", layout:"coastal", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":70000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0}
    ] },
  { id:9, name:"Steady Traffic", layout:"hub", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0}
    ] },
  { id:10, name:"On Time", layout:"regional", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":70000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0}
    ] },
  { id:11, name:"First Cargo", layout:"cargo", maxDelays:3, targetHandled:6, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":72000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":88000,"unloadMs":7000,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":72000,"unloadMs":4000,"gap":8000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":88000,"unloadMs":7000,"gap":8500,"size":1.18,"bonus":1}
    ] },
  { id:12, name:"Freight Morning", layout:"hub", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":86000,"unloadMs":6800,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4000,"gap":8000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4000,"gap":8000,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":86000,"unloadMs":6800,"gap":8500,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4000,"gap":8000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4000,"gap":8000,"size":1.14,"bonus":0}
    ] },
  { id:13, name:"Heavy Load", layout:"cargo", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":86000,"unloadMs":7000,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4000,"gap":8200,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4000,"gap":8200,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":86000,"unloadMs":7000,"gap":8600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4000,"gap":8200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4000,"gap":8200,"size":1.08,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":86000,"unloadMs":7000,"gap":8600,"size":1.18,"bonus":1}
    ] },
  { id:14, name:"Mixed Manifest", layout:"coastal", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":85000,"unloadMs":6800,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":85000,"unloadMs":6800,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.14,"bonus":0}
    ] },
  { id:15, name:"Cargo Bay", layout:"cargo", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"CG-302","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":1.08,"bonus":0}
    ] },
  { id:16, name:"Supply Run", layout:"island", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":6800,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4000,"gap":8000,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4000,"gap":8000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4000,"gap":8000,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":84000,"unloadMs":6800,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4000,"gap":8000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":68000,"unloadMs":4000,"gap":8000,"size":1.14,"bonus":0}
    ] },
  { id:17, name:"Dock Schedule", layout:"hub", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":68000,"unloadMs":4200,"gap":7600,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":84000,"unloadMs":7000,"gap":8400,"size":1.18,"bonus":1}
    ] },
  { id:18, name:"Night Freight", layout:"cargo", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4200,"gap":8000,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":84000,"unloadMs":7200,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":84000,"unloadMs":7200,"gap":8400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":68000,"unloadMs":4200,"gap":7800,"size":1.14,"bonus":0}
    ] },
  { id:19, name:"Heavy Rotation", layout:"regional", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":7000,"gap":7800,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":0.9,"bonus":0}
    ] },
  { id:20, name:"Warehouse Day", layout:"hub", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":7000,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":0.9,"bonus":0}
    ] },
  { id:21, name:"Emergency Call", layout:"hub", maxDelays:3, targetHandled:6, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":70000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":70000,"unloadMs":4000,"gap":8000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":45000,"unloadMs":3200,"gap":8200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":70000,"unloadMs":4000,"gap":7800,"size":1.14,"bonus":0}
    ] },
  { id:22, name:"Medevac Dawn", layout:"regional", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":44000,"unloadMs":3200,"gap":7800,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":6800,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":1.14,"bonus":0}
    ] },
  { id:23, name:"Priority Landing", layout:"crosswind", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":68000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":68000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":43000,"unloadMs":3000,"gap":8000,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":68000,"unloadMs":4000,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":84000,"unloadMs":6800,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":68000,"unloadMs":4000,"gap":7600,"size":1.14,"bonus":0}
    ] },
  { id:24, name:"Storm Medic", layout:"highland", maxDelays:3, targetHandled:7, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":42000,"unloadMs":3000,"gap":8000,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8200,"size":1.18,"bonus":1}
    ] },
  { id:25, name:"Coastal Rescue", layout:"coastal", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"MED-401","kind":"emergency","patience":43000,"unloadMs":3000,"gap":1500,"size":0.92,"bonus":2},
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4000,"gap":7800,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4000,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4000,"gap":7800,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":6800,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":0.9,"bonus":0}
    ] },
  { id:26, name:"Night Emergency", layout:"cargo", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4200,"gap":7800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":42000,"unloadMs":3000,"gap":7800,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":82000,"unloadMs":7000,"gap":8200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":66000,"unloadMs":4200,"gap":7600,"size":1.14,"bonus":0}
    ] },
  { id:27, name:"Double Alert", layout:"hub", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":66000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":42000,"unloadMs":3000,"gap":7800,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":82000,"unloadMs":6800,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":42000,"unloadMs":3000,"gap":8200,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":66000,"unloadMs":4000,"gap":7600,"size":1.14,"bonus":0}
    ] },
  { id:28, name:"Rush Hour", layout:"crosswind", maxDelays:3, targetHandled:8, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7800,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":42000,"unloadMs":3000,"gap":7800,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":6800,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.14,"bonus":0}
    ] },
  { id:29, name:"Island Med", layout:"island", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7600,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.08,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":40000,"unloadMs":3000,"gap":8000,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":0.9,"bonus":0}
    ] },
  { id:30, name:"Critical Mix", layout:"hub", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":7600,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7600,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":6800,"gap":8000,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7400,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7800,"size":0.92,"bonus":2}
    ] },
  { id:31, name:"Crosswind Ops", layout:"crosswind", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1}
    ] },
  { id:32, name:"Coastal Traffic", layout:"coastal", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":64000,"unloadMs":4000,"gap":7000,"size":0.9,"bonus":0}
    ] },
  { id:33, name:"Highland Pass", layout:"highland", maxDelays:3, targetHandled:9, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":7000,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4200,"gap":7400,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4200,"gap":7400,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4200,"gap":7200,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":7000,"gap":7800,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4200,"gap":7200,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4200,"gap":7200,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":64000,"unloadMs":4200,"gap":7200,"size":0.9,"bonus":0}
    ] },
  { id:34, name:"Hub Crunch", layout:"hub", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0}
    ] },
  { id:35, name:"Sunset Rush", layout:"coastal", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1}
    ] },
  { id:36, name:"Storm Front", layout:"highland", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":7000,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":7000,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":0.9,"bonus":0}
    ] },
  { id:37, name:"Cargo Surge", layout:"cargo", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4200,"gap":7200,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":7200,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":78000,"unloadMs":7200,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4200,"gap":7000,"size":0.9,"bonus":0}
    ] },
  { id:38, name:"Crosswind Peak", layout:"crosswind", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4000,"gap":6800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4000,"gap":6800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4000,"gap":6800,"size":0.9,"bonus":0}
    ] },
  { id:39, name:"Island Festival", layout:"island", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":62000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":39000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":62000,"unloadMs":4000,"gap":7000,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":78000,"unloadMs":6800,"gap":7400,"size":1.18,"bonus":1}
    ] },
  { id:40, name:"Metro Preview", layout:"metro", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":64000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":1.14,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":40000,"unloadMs":3000,"gap":7400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":64000,"unloadMs":4000,"gap":7200,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":80000,"unloadMs":6800,"gap":7600,"size":1.18,"bonus":1}
    ] },
  { id:41, name:"Morning Crunch", layout:"hub", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2}
    ] },
  { id:42, name:"Rain Check", layout:"highland", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":7000,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4200,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":7000,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":0.9,"bonus":0}
    ] },
  { id:43, name:"Cargo Line", layout:"cargo", maxDelays:3, targetHandled:10, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":7200,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4200,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":76000,"unloadMs":7200,"gap":7400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4200,"gap":6800,"size":0.9,"bonus":0}
    ] },
  { id:44, name:"Coastal Crunch", layout:"coastal", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0}
    ] },
  { id:45, name:"Split Decision", layout:"crosswind", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0}
    ] },
  { id:46, name:"Regional Peak", layout:"regional", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1}
    ] },
  { id:47, name:"Metro Morning", layout:"metro", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0}
    ] },
  { id:48, name:"Island Storm", layout:"island", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":60000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":60000,"unloadMs":4000,"gap":6800,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":60000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":76000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1}
    ] },
  { id:49, name:"Hub Overload", layout:"hub", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":6800,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":6800,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0}
    ] },
  { id:50, name:"Sunset Crunch", layout:"coastal", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":38000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":6800,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":38000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":58000,"unloadMs":4000,"gap":6600,"size":1.02,"bonus":0}
    ] },
  { id:51, name:"Night Shift", layout:"cargo", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":7000,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":37000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":7000,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":37000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0}
    ] },
  { id:52, name:"Rainy Night", layout:"highland", maxDelays:3, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4200,"gap":7000,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":37000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":37000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1}
    ] },
  { id:53, name:"Midnight Cargo", layout:"cargo", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4200,"gap":6800,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":37000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":37000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0}
    ] },
  { id:54, name:"Thunder Run", layout:"highland", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":37000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":37000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":74000,"unloadMs":7200,"gap":7200,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0}
    ] },
  { id:55, name:"Wet Runway", layout:"highland", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:56, name:"Night Express", layout:"cargo", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:57, name:"Storm Cycle", layout:"highland", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:58, name:"Red Eye", layout:"cargo", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7000,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7000,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7000,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:59, name:"Monsoon", layout:"highland", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":1500,"size":0.92,"bonus":2},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:60, name:"Dark Cargo", layout:"cargo", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":36000,"unloadMs":3000,"gap":7000,"size":0.92,"bonus":2}
    ] },
  { id:61, name:"Metro Rush", layout:"metro", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":6800,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2}
    ] },
  { id:62, name:"International Day", layout:"metro", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":58000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":74000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":74000,"unloadMs":6800,"gap":7000,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6800,"size":0.92,"bonus":2},
      {"callsign":"GA-208","kind":"pax","patience":58000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:63, name:"Triple Runway", layout:"metro", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.08,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"JT-209","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.08,"bonus":0}
    ] },
  { id:64, name:"Gate Puzzle", layout:"metro", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.08,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1}
    ] },
  { id:65, name:"Peak Hour", layout:"metro", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0}
    ] },
  { id:66, name:"Capital Connect", layout:"metro", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-209","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0}
    ] },
  { id:67, name:"Runway Ballet", layout:"metro", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:68, name:"Metro Storm", layout:"metro", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:69, name:"Evening Bank", layout:"metro", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"JT-209","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1}
    ] },
  { id:70, name:"Metro Marathon", layout:"metro", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-209","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0}
    ] },
  { id:71, name:"Crosswind Gauntlet", layout:"crosswind", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1}
    ] },
  { id:72, name:"Coastal Pressure", layout:"coastal", maxDelays:3, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:73, name:"Sunset Squeeze", layout:"coastal", maxDelays:2, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:74, name:"Crosswind Cascade", layout:"crosswind", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:75, name:"Harbor Wind", layout:"coastal", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1}
    ] },
  { id:76, name:"Gust Lock", layout:"crosswind", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:77, name:"Coastal Marathon", layout:"coastal", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"JT-209","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0}
    ] },
  { id:78, name:"Crosswind Crunch", layout:"crosswind", maxDelays:3, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0}
    ] },
  { id:79, name:"Dusk Deluge", layout:"coastal", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1}
    ] },
  { id:80, name:"Last Light", layout:"coastal", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-209","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0}
    ] },
  { id:81, name:"Red Alert", layout:"hub", maxDelays:2, targetHandled:11, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":36000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:82, name:"Storm Surge", layout:"highland", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:83, name:"Night Mayday", layout:"cargo", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:84, name:"Metro Mayhem", layout:"metro", maxDelays:3, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":52000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"JT-209","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0}
    ] },
  { id:85, name:"Blackout Shift", layout:"cargo", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":6600,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2}
    ] },
  { id:86, name:"Tempest", layout:"highland", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6600,"size":0.92,"bonus":2},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":7200,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4200,"gap":6400,"size":0.96,"bonus":0}
    ] },
  { id:87, name:"Crosswind Crisis", layout:"crosswind", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1}
    ] },
  { id:88, name:"Metro Lockdown", layout:"metro", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6200,"size":1.02,"bonus":0}
    ] },
  { id:89, name:"Island Emergency", layout:"island", maxDelays:2, targetHandled:12, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":1500,"size":0.92,"bonus":2},
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:90, name:"Final Approach", layout:"hub", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":56000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"MED-402","kind":"emergency","patience":35000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":72000,"unloadMs":6800,"gap":6800,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":56000,"unloadMs":4000,"gap":6400,"size":1.02,"bonus":0}
    ] },
  { id:91, name:"Pressure Test", layout:"crosswind", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:92, name:"Storm Master", layout:"highland", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4200,"gap":6400,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4200,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.96,"bonus":0}
    ] },
  { id:93, name:"Night Controller", layout:"cargo", maxDelays:2, targetHandled:13, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4200,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4200,"gap":6200,"size":0.96,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:94, name:"Metro Inferno", layout:"metro", maxDelays:2, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6400,"size":0.92,"bonus":2}
    ] },
  { id:95, name:"Coastal Siege", layout:"coastal", maxDelays:2, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":1500,"size":0.92,"bonus":2},
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6600,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0}
    ] },
  { id:96, name:"Hub Meltdown", layout:"hub", maxDelays:2, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2}
    ] },
  { id:97, name:"Island Fury", layout:"island", maxDelays:2, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4000,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"GA-208","kind":"pax","patience":54000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0}
    ] },
  { id:98, name:"The Long Night", layout:"cargo", maxDelays:2, targetHandled:14, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":7200,"gap":1500,"size":1.18,"bonus":1},
      {"callsign":"TZ-201","kind":"pax","patience":54000,"unloadMs":4200,"gap":6200,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.02,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"QZ-204","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.08,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":1.14,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.9,"bonus":0},
      {"callsign":"TZ-207","kind":"pax","patience":54000,"unloadMs":4200,"gap":6000,"size":0.96,"bonus":0},
      {"callsign":"CG-304","kind":"cargo","patience":70000,"unloadMs":7200,"gap":6600,"size":1.18,"bonus":1}
    ] },
  { id:99, name:"Grand Central", layout:"metro", maxDelays:2, targetHandled:15, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":52000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"GA-202","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"JT-203","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"SJ-206","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"TZ-207","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6200,"size":0.92,"bonus":2},
      {"callsign":"JT-209","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0}
    ] },
  { id:100, name:"Airspace Master", layout:"metro", maxDelays:2, targetHandled:15, targetScore:0, timeLimitMs:0,
    flights:[
      {"callsign":"TZ-201","kind":"pax","patience":52000,"unloadMs":4000,"gap":1500,"size":0.9,"bonus":0},
      {"callsign":"MED-401","kind":"emergency","patience":34000,"unloadMs":3000,"gap":5800,"size":0.92,"bonus":2},
      {"callsign":"GA-202","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"CG-301","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6200,"size":1.18,"bonus":1},
      {"callsign":"JT-203","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"QZ-204","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.08,"bonus":0},
      {"callsign":"MED-402","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"CG-302","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"ID-205","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.14,"bonus":0},
      {"callsign":"SJ-206","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.9,"bonus":0},
      {"callsign":"CG-303","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1},
      {"callsign":"MED-403","kind":"emergency","patience":34000,"unloadMs":3000,"gap":6000,"size":0.92,"bonus":2},
      {"callsign":"TZ-207","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":0.96,"bonus":0},
      {"callsign":"GA-208","kind":"pax","patience":52000,"unloadMs":4000,"gap":5800,"size":1.02,"bonus":0},
      {"callsign":"CG-304","kind":"cargo","patience":70000,"unloadMs":6800,"gap":6400,"size":1.18,"bonus":1}
    ] }
];



function getLayoutById(id) {
    return LAYOUTS.find((l) => l.id === id) || LAYOUTS[0];
}
function cloneFlights(flights) {
    return flights.map((f) => ({ ...f }));
}
function normalizeLevelDef(def, levelNum) {
    const layout = getLayoutById(def.layout || def.layoutId || "hub");
    const flights = cloneFlights(def.flights || []);
    const total = flights.length;
    return {
        levelNum,
        name: def.name || ("Shift " + levelNum),
        layoutId: layout.id,
        layoutName: layout.name,
        maxDelays: Number.isFinite(def.maxDelays) ? def.maxDelays : MAX_DELAYS,
        targetHandled: Number.isFinite(def.targetHandled) ? def.targetHandled : total,
        targetScore: Number.isFinite(def.targetScore) ? def.targetScore : 0,
        timeLimitMs: Number.isFinite(def.timeLimitMs) ? def.timeLimitMs : 0,
        total,
        flights,
        seed: ((levelNum * 1103515245 + 12345) >>> 0),
        code: String(levelNum).padStart(3, "0"),
    };
}

const ISO = { s: 0.66, ox: 321, oy: 29 };
function isoXY(x, y) { return { x: ISO.ox + (x - y) * ISO.s, y: ISO.oy + (x + y) * ISO.s * 0.5 }; }
function isoPt(x, y) { const p = isoXY(x, y); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }
function isoUp(x, y, h) { const p = isoXY(x, y); return `${p.x.toFixed(1)},${(p.y - h).toFixed(1)}`; }
function isoPoly(points) { return points.map(([x, y]) => isoPt(x, y)).join(" "); }
function isoPolyUp(points, h) { return points.map(([x, y]) => isoUp(x, y, h)).join(" "); }
function isoLine(x0, y0, x1, y1, attrs) {
    const a = isoXY(x0, y0), b = isoXY(x1, y1);
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" ${attrs}/>`;
}
function isoBox(x0, y0, x1, y1, h, top, left, right, base = 0) {
    const bottom = (x, y) => { const p = isoXY(x, y); return `${p.x.toFixed(1)},${(p.y - base).toFixed(1)}`; };
    const upper = (x, y) => isoUp(x, y, base + h);
    return `<polygon points="${bottom(x0, y1)} ${bottom(x1, y1)} ${upper(x1, y1)} ${upper(x0, y1)}" fill="${left}"/>` +
        `<polygon points="${bottom(x1, y0)} ${bottom(x1, y1)} ${upper(x1, y1)} ${upper(x1, y0)}" fill="${right}"/>` +
        `<polygon points="${upper(x0, y0)} ${upper(x1, y0)} ${upper(x1, y1)} ${upper(x0, y1)}" fill="${top}"/>`;
}
function isoRing(cx, cy, ring, stroke, dash) {
    const pts = [];
    for (let i = 0; i < 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(isoPt(cx + ring.x * Math.cos(a), cy + ring.y * Math.sin(a)));
    }
    return `<polygon points="${pts.join(" ")}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="${dash}" opacity=".85"/>`;
}
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function makeFlight(state, spec) {
    const used = new Set(state.planes.filter((p) => p.phase === "holding").map((p) => p.slot));
    let slot = 0;
    while (used.has(slot) && slot < MAX_HOLDING - 1) slot++;
    const id = state.nextId++;
    const ang = slot * 1.256 + (id % 7) * 0.13;
    const ring = slot < 3 ? HOLD.r0 : HOLD.r1;
    const kind = spec.kind || "pax";
    return {
        id, callsign: spec.callsign, kind,
        livery: LIVERIES[hashStr(spec.callsign) % LIVERIES.length],
        size: spec.size || 1, bonus: spec.bonus || 0,
        phase: "holding", slot, ang, alt: 1,
        x: HOLD.cx + ring.x * Math.cos(ang),
        y: HOLD.cy + ring.y * Math.sin(ang),
        patience: spec.patience, patienceMax: spec.patience,
        unloadMs: spec.unloadMs, runway: -1, gate: -1,
        unloadT: 0, taxi: null, speed: 0,
    };
}

function makeState(level) {
    return {
        v: 2, seed: level.seed, code: level.code,
        levelNum: level.levelNum || 1,
        name: level.name || "Shift",
        layoutId: level.layoutId, layoutName: level.layoutName,
        maxDelays: Number.isFinite(level.maxDelays) ? level.maxDelays : MAX_DELAYS,
        targetHandled: Number.isFinite(level.targetHandled) ? level.targetHandled : level.total,
        targetScore: Number.isFinite(level.targetScore) ? level.targetScore : 0,
        timeLimitMs: Number.isFinite(level.timeLimitMs) ? level.timeLimitMs : 0,
        total: level.total, queue: level.flights.map((f) => ({ ...f })),
        spawned: 0, planes: [], nextId: 1, time: 0,
        spawnT: level.flights.length ? level.flights[0].gap : 1200,
        handled: 0, diverted: 0, delays: 0, score: 0,
        events: [],
        cheats: { freeze: false, fast: false, slow: false },
        result: null,
    };
}

function runwayBusy(state, rid, excludeId = -1) {
    return state.planes.some((p) => p.id !== excludeId && p.runway === rid &&
        (p.phase === "cleared" || p.phase === "approach" || p.phase === "roll" || p.phase === "takeoff" || p.phase === "climb"));
}
function gateBusy(state, gid, excludeId = -1) {
    return state.planes.some((p) => p.id !== excludeId && p.gate === gid &&
        (p.phase === "cleared" || p.phase === "approach" || p.phase === "roll" || p.phase === "taxi" || p.phase === "unload" || p.phase === "ready"));
}
function canClearLanding(state, planeId, runwayId) {
    const p = state.planes.find((q) => q.id === planeId);
    if (!p || p.phase !== "holding") return false;
    if (runwayId < 0 || runwayId >= RUNWAYS.length) return false;
    return !runwayBusy(state, runwayId, planeId);
}
function canAssignGate(state, planeId, gateId) {
    const p = state.planes.find((q) => q.id === planeId);
    if (!p || p.phase !== "holding") return false;
    if (gateId < 0 || gateId >= GATES.length) return false;
    return !gateBusy(state, gateId, planeId);
}
function tryClear(state, planeId, runwayId, gateId) {
    if (!canClearLanding(state, planeId, runwayId)) return false;
    if (!canAssignGate(state, planeId, gateId)) return false;
    const p = state.planes.find((q) => q.id === planeId);
    p.runway = runwayId; p.gate = gateId; p.phase = "cleared";
    return true;
}
function startTakeoff(p) {
    const g = GATES[p.gate], r = RUNWAYS[p.runway];
    p.phase = "takeoff";
    p.taxi = [{ x: g.x, y: r.y }, { x: ROLL_EXIT_X, y: r.y }];
    p.speed = TAXI_SPEED;
}
function forceDepart(state, planeId) {
    const p = state.planes.find((q) => q.id === planeId);
    if (!p || (p.phase !== "unload" && p.phase !== "ready")) return "no";
    if (runwayBusy(state, p.runway, p.id)) { state.result = { reason: "collision" }; return "collision"; }
    startTakeoff(p);
    return "ok";
}

function stepWorld(state, dtMs) {
    if (state.result) return;
    let dt = Math.min(dtMs, 120);
    if (state.cheats.slow) dt *= 0.5;
    const s = dt / 1000;
    state.time += dt;

    if (state.timeLimitMs > 0 && state.time >= state.timeLimitMs && !state.result) {
        const metHandled = state.handled >= state.targetHandled;
        const metScore = state.score >= (state.targetScore || 0);
        state.result = { reason: (metHandled && metScore) ? "done" : "time" };
        return;
    }

    state.spawnT -= dt;
    if (state.spawnT <= 0 && state.queue.length) {
        const holding = state.planes.filter((p) => p.phase === "holding").length;
        if (holding < MAX_HOLDING) {
            const spec = state.queue.shift();
            const f = makeFlight(state, spec);
            state.planes.push(f);
            state.spawned++;
            if (f.kind === "emergency") state.events.push({ t: "alert", x: f.x, y: f.y, txt: "EMERGENCY" });
            state.spawnT += state.queue.length ? state.queue[0].gap : 0;
        } else state.spawnT = 600;
    }

    state.planes.forEach((p) => {
        if (p.phase === "holding") {
            p.ang += HOLD.speed * s;
            const ring = p.slot < 3 ? HOLD.r0 : HOLD.r1;
            p.x = HOLD.cx + ring.x * Math.cos(p.ang);
            p.y = HOLD.cy + ring.y * Math.sin(p.ang);
            p.alt = 1;
            if (!state.cheats.freeze) {
                p.patience -= dt;
                if (p.patience <= 0) {
                    p.phase = "divert"; state.delays++; state.diverted++;
                    state.events.push({ t: "delay", x: p.x, y: p.y, txt: "DELAY" });
                }
            }
        } else if (p.phase === "cleared") {
            p.phase = "approach"; p.speed = APPROACH_SPEED;
        } else if (p.phase === "approach") {
            const r = RUNWAYS[p.runway];
            const tx = r.x0 - 10, ty = r.y;
            const dx = tx - p.x, dy = ty - p.y;
            const d = Math.hypot(dx, dy);
            p.alt = Math.max(0, Math.min(1, d / 420));
            const step = p.speed * s;
            if (d <= step || d < 1) {
                p.x = tx; p.y = ty; p.alt = 0;
                p.phase = "roll"; p.speed = APPROACH_SPEED;
                state.events.push({ t: "touch", x: p.x, y: p.y });
            } else { p.x += (dx / d) * step; p.y += (dy / d) * step; }
        } else if (p.phase === "roll") {
            const r = RUNWAYS[p.runway];
            p.alt = 0;
            p.x += p.speed * s;
            p.speed = Math.max(TAXI_SPEED, p.speed - 90 * s);
            const exitX = Math.max(r.x0 + 110, Math.min(r.x1 - 20, GATES[p.gate].x + 40));
            if (p.x >= exitX) {
                const g = GATES[p.gate];
                p.phase = "taxi";
                p.taxi = [{ x: g.x, y: r.y }, { x: g.x, y: g.y + 8 }];
                p.speed = TAXI_SPEED;
            }
        } else if (p.phase === "taxi" || p.phase === "takeoff") {
            p.alt = 0;
            const wp = p.taxi && p.taxi[0];
            if (wp) {
                const dx = wp.x - p.x, dy = wp.y - p.y;
                const d = Math.hypot(dx, dy);
                const step = p.speed * s;
                if (d <= step || d < 1) {
                    p.x = wp.x; p.y = wp.y; p.taxi.shift();
                    if (p.phase === "takeoff") p.speed = Math.min(TAKEOFF_SPEED, p.speed + 300 * s);
                    if (!p.taxi.length) {
                        if (p.phase === "taxi") { p.phase = "unload"; p.unloadT = 0; }
                        else { p.phase = "climb"; p.alt = 0; state.events.push({ t: "takeoff", x: p.x, y: p.y }); }
                    }
                } else {
                    p.x += (dx / d) * step; p.y += (dy / d) * step;
                    if (p.phase === "takeoff") p.speed = Math.min(TAKEOFF_SPEED, p.speed + 300 * s);
                }
            }
        } else if (p.phase === "climb") {
            p.x += p.speed * s; p.y -= 40 * s; p.alt = Math.min(1.3, p.alt + 0.55 * s);
            if (p.x > 940 || p.alt >= 1.3) {
                p.phase = "gone"; state.handled++;
                const gain = 1 + p.bonus;
                state.score += gain;
                state.events.push({ t: "score", x: p.x - 60, y: p.y, txt: "+" + gain });
            }
        } else if (p.phase === "unload") {
            p.alt = 0; p.unloadT += dt;
            if (p.unloadT >= (state.cheats.fast ? 600 : p.unloadMs)) p.phase = "ready";
        } else if (p.phase === "ready") {
            p.alt = 0;
            if (!runwayBusy(state, p.runway)) startTakeoff(p);
        } else if (p.phase === "divert") {
            p.x += 190 * s; p.y -= 130 * s; p.alt = Math.min(1.3, p.alt + 0.4 * s);
            if (p.x > 940 || p.y < -60) p.phase = "gone";
        }
    });

    state.planes = state.planes.filter((p) => p.phase !== "gone");
    const maxDelays = Number.isFinite(state.maxDelays) ? state.maxDelays : MAX_DELAYS;
    if (state.delays >= maxDelays) state.result = { reason: "delays" };
    else if (state.spawned >= state.total && !state.queue.length && !state.planes.length) {
        const metHandled = state.handled >= (state.targetHandled || state.total);
        const metScore = state.score >= (state.targetScore || 0);
        state.result = { reason: (metHandled && metScore) ? "done" : "target" };
    }
}

function greedySolvable(level) {
    const st = makeState(level);
    for (let t = 0; t < 300000; t += 100) {
        const holding = st.planes.filter((p) => p.phase === "holding").sort((a, b) => a.patience - b.patience);
        for (const p of holding) {
            const r = RUNWAYS.find((r) => !runwayBusy(st, r.id, p.id));
            const g = GATES.find((g) => !gateBusy(st, g.id, p.id));
            if (r && g) tryClear(st, p.id, r.id, g.id);
        }
        stepWorld(st, 100);
        if (st.result) return st.result.reason === "done";
    }
    return false;
}
function generateEndlessLevel(levelNum) {
    const seed = ((levelNum * 2654435761) ^ 0x9e3779b9) >>> 0;
    const pick = mulberry32(seed);
    L = LAYOUTS[Math.floor(pick() * LAYOUTS.length)];
    RUNWAYS = L.runways; GATES = L.gates; HOLD = L.hold;
    const difficulty = Math.max(0, levelNum - MAX_PREDEFINED);
    for (let att = 0; att < 24; att++) {
        const s = (seed + att * 7919) >>> 0;
        const rng = mulberry32(s);
        const total = Math.min(16, 9 + Math.floor(rng() * 5) + Math.floor(difficulty / 8));
        const base = Math.max(5600, 7000 - difficulty * 18 + rng() * 1600);
        const flights = [];
        for (let i = 0; i < total; i++) {
            const kr = rng();
            const emerChance = Math.min(0.22, 0.12 + difficulty * 0.002);
            const cargoChance = Math.min(0.32, 0.22 + difficulty * 0.0015);
            const kind = kr < emerChance ? "emergency" : kr < emerChance + cargoChance ? "cargo" : "pax";
            const cs = (kind === "emergency" ? "MED" : kind === "cargo" ? "CG" : CALLSIGNS[Math.floor(rng() * CALLSIGNS.length)]) + "-" + (200 + Math.floor(rng() * 700));
            const patBase = Math.max(36000, 56000 - difficulty * 120 + rng() * 18000);
            const pat = patBase * (kind === "emergency" ? 0.62 : kind === "cargo" ? 1.12 : 1);
            flights.push({
                callsign: cs, kind,
                size: kind === "cargo" ? 1.18 : kind === "emergency" ? 0.92 : 0.88 + rng() * 0.3,
                bonus: kind === "emergency" ? 2 : kind === "cargo" ? 1 : 0,
                patience: pat,
                unloadMs: Math.max(2600, (3400 + rng() * 2000) * (kind === "cargo" ? 1.55 : kind === "emergency" ? 0.82 : 1) - difficulty * 8),
                gap: i === 0 ? 1200 : Math.max(4800, base - i * 120 + (rng() * 1400 - 700)),
            });
        }
        const maxDelays = difficulty >= 25 ? 2 : 3;
        const level = { levelNum, seed: s, code: "E" + String(levelNum), layoutId: L.id, layoutName: L.name, name: "Endless Shift " + levelNum, total, flights, maxDelays, targetHandled: total, targetScore: 0, timeLimitMs: 0 };
        if (greedySolvable(level)) return level;
    }
    const flights = [];
    for (let i = 0; i < 10; i++) flights.push({ callsign: "TZ-" + (200 + i), kind: "pax", size: 1, bonus: 0, patience: 65000, unloadMs: 3800, gap: i === 0 ? 1200 : 7600 });
    return { levelNum, seed, code: "SAFE", layoutId: L.id, layoutName: L.name, name: "Endless Shift " + levelNum, total: 10, flights, maxDelays: 3, targetHandled: 10, targetScore: 0, timeLimitMs: 0 };
}

function getCampaignLevel(levelNum) {
    const n = Math.max(1, Math.floor(levelNum));
    if (n <= MAX_PREDEFINED) {
        const def = LEVELS[n - 1];
        const level = normalizeLevelDef(def, n);
        L = getLayoutById(level.layoutId);
        RUNWAYS = L.runways; GATES = L.gates; HOLD = L.hold;
        return level;
    }
    return generateEndlessLevel(n);
}

// Backward-compatible alias used by _test
function generateLevel(seedOrLevelNum) {
    const n = Number(seedOrLevelNum);
    if (Number.isFinite(n) && n > 1000) {
        // legacy seed-style call: map to endless-ish deterministic level around 101+
        const levelNum = MAX_PREDEFINED + 1 + (Math.abs(Math.floor(n)) % 999);
        return getCampaignLevel(levelNum);
    }
    return getCampaignLevel(Number.isFinite(n) ? n : MAX_PREDEFINED + 1);
}

function pickAutoClear(state) {
    const holding = state.planes.filter((p) => p.phase === "holding").sort((a, b) => a.patience - b.patience);
    for (const p of holding) {
        const r = RUNWAYS.find((r) => !runwayBusy(state, r.id, p.id));
        const g = GATES.find((g) => !gateBusy(state, g.id, p.id));
        if (r && g) return { planeId: p.id, runway: r.id, gate: g.id };
    }
    return null;
}

function loadCampaignProgress() {
    try {
        const raw = localStorage.getItem(CAMPAIGN_KEY);
        if (!raw) return { version: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
        const data = JSON.parse(raw);
        if (!data || data.version !== CAMPAIGN_SCHEMA) return { version: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
        return {
            version: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, Math.min(MAX_PREDEFINED + 999, Math.floor(Number(data.unlocked) || 1))),
            bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)),
        };
    } catch (err) {
        return { version: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0 };
    }
}
function saveCampaignProgress(progress) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
        version: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, Math.floor(progress.unlocked || 1)),
        bestScore: Math.max(0, Math.floor(progress.bestScore || 0)),
    })); } catch (err) { /* ignore */ }
}

/* ============================ MOUNT / UI ============================ */

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let sel = { plane: -1, runway: -1, gate: -1 };
    let cheatsOpen = false, helpOpen = false, paused = false;
    let progress = loadCampaignProgress();
    let best = progress.bestScore || 0;
    let levelNum = Math.max(1, progress.unlocked || 1);
    let soundOn = true;
    try { soundOn = localStorage.getItem("airportManagerSound") !== "0"; } catch (err) { soundOn = true; }
    let tickId = null, lastT = 0;
    const planeEls = new Map(), serviceEls = new Map();
    const NS = "http://www.w3.org/2000/svg";

    /* ---- suara ---- */
    let actx = null;
    function tone(f, d, type = "sine", g = 0.05, slide = 0) {
        if (!soundOn) return;
        try {
            actx = actx || new (window.AudioContext || window.webkitAudioContext)();
            if (actx.state === "suspended") actx.resume();
            const o = actx.createOscillator(), v = actx.createGain();
            o.type = type; o.frequency.value = f;
            if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), actx.currentTime + d);
            const now = actx.currentTime;
            v.gain.setValueAtTime(g, now);
            v.gain.exponentialRampToValueAtTime(0.0001, now + d);
            o.connect(v).connect(actx.destination);
            o.start(now); o.stop(now + d + 0.02);
        } catch (err) { /* audio unavailable */ }
    }
    const sfx = {
        touch: () => tone(90, 0.14, "sine", 0.07, -40),
        takeoff: () => tone(180, 0.5, "sawtooth", 0.03, 260),
        delay: () => { tone(160, 0.2, "sawtooth", 0.05); tone(120, 0.25, "sawtooth", 0.05, 0); },
        score: () => { tone(880, 0.09, "sine", 0.04); tone(1320, 0.12, "sine", 0.03, 0); },
        alert: () => { tone(660, 0.12, "square", 0.04); tone(660, 0.12, "square", 0.04, 0); },
        click: () => tone(700, 0.04, "square", 0.02),
    };

    root.classList.add("am-app");

    const ui = createGameShell(root, {
        prefix: "am",
        category: context.category || META.category,
        hud: {
            chips: [
                { key: "level", label: "LEVEL" },
                { key: "score", label: "SCORE" },
                { key: "best", label: "BEST" },
            ],
            values: { level: 1, score: 0, best: 0 },
        },
        info: [
            { raw: '<span class="gui-chip am-prog"><i data-hud="prog"></i>Handled <b data-hud="handled">0</b>/<b data-hud="total">0</b></span>' },
            { raw: `<span class="gui-chip am-pips">Delays <b data-hud="pips">ΓùïΓùïΓùï</b></span>` },
            { raw: '<span class="gui-chip" data-hud="metar">ΓÇö</span>' },
            { raw: '<span class="gui-chip" data-hud="shift">Shift ΓÇö</span>' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const svg = mk("svg", { class: "am-svg", viewBox: "0 0 880 520", "data-svg": "", "data-airport-iso": "", "aria-hidden": "true" }, board);
                return { svg };
            },
        },
        overlays: {
            result: {
                title: '<span data-ov-title>—</span>',
                body: '<p data-ov-sub></p><p data-ov-sub2 style="margin-top:6px;opacity:.85"></p>',
                primary: "Next Shift", primaryAction: "next",
                secondary: "Retry", secondaryAction: "restart",
            },
            cheats: {
                title: "Cheats", closeLabel: "Close", closeAction: "cheat-close",
                cardActions: [
                    ["freeze", "Frozen patience"], ["fast", "Fast unload"], ["slow", "Slow motion"],
                    ["reset", "Reset delays"], ["auto", "Auto-clear best"], ["win", "Instant win"],
                ].map(([key, label]) => ({ key: "act", value: "cheat-key", label, attrs: ` data-key="${key}"` })),
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            help: {
                title: "How to play", closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        '<span class="gui-kbd">Tab</span> / <span class="gui-kbd">ΓåÉ</span><span class="gui-kbd">ΓåÆ</span> ΓÇö select a plane',
                        '<span class="gui-kbd">1</span> <span class="gui-kbd">2</span> <span class="gui-kbd">3</span> ΓÇö runway R1/R2/R3',
                        '<span class="gui-kbd">Q W E T Y U</span> ΓÇö gates G1..G6 (sesuai layout)',
                        '<span class="gui-kbd">Enter</span> ΓÇö depart ┬╖ <span class="gui-kbd">M</span> ΓÇö sound',
                        '<span class="gui-kbd">C</span> cheats ┬╖ <span class="gui-kbd">P</span> pause ┬╖ <span class="gui-kbd">H</span> help ┬╖ <span class="gui-kbd">R</span> restart',
                    ] },
                    { title: "Mobile", items: [
                        "Tap a plane, then choose a free runway and gate",
                        "Use the Depart button below the board once the plane is parked",
                    ] },
                    { title: "Rules", items: [
                        `Clear all flights without exceeding ${MAX_DELAYS} delays.`,
                        "A runway and a gate must both be free before a landing is cleared.",
                        "EMERGENCY (red, Γ£Ü) has short patience but +2 bonus; CARGO (Γûú) unloads slower but +1 bonus.",
                        "Night/rain layouts light up runway & taxiway edges; watch threshold lights (red = busy).",
                        "Each completed flight adds 1 + bonus to your score; best score is saved.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
        pad: {
            build(padEl, { mk }) {
                const group = () => mk("div", { class: "am-group" }, padEl);
                const padBtn = (parent, attrs, label) => {
                    const b = mk("button", { class: "gui-btn gui-btn-small", type: "button", ...attrs }, parent);
                    if (label) mk("span", { class: "gui-btn-label", text: label }, b);
                    return b;
                };
                let g = group();
                padBtn(g, { "data-act": "prev", "aria-label": "Previous plane" }, "ΓùÇ");
                mk("span", { class: "am-selinfo", "data-selinfo": "ΓÇö" }, g);
                padBtn(g, { "data-act": "next", "aria-label": "Next plane" }, "Γû╢");
                g = group();
                for (const id of [0, 1, 2]) padBtn(g, { "data-act": "runway", "data-id": String(id), "aria-label": "Runway " + (id + 1) }, "R" + (id + 1));
                g = group();
                for (const id of [0, 1, 2, 3, 4, 5]) padBtn(g, { "data-act": "gate", "data-id": String(id), "aria-label": "Gate " + (id + 1) }, "G" + (id + 1));
                g = group();
                padBtn(g, { "data-act": "depart" }, "Depart");
                padBtn(g, { "data-act": "sound", "aria-label": "Toggle sound" }, "≡ƒöè");
            },
        },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const hudCheatBtn = root.querySelector("[data-cheats]");
    if (hudCheatBtn) hudCheatBtn.dataset.cheatbtn = "";
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ui.app.classList.add("touch");

    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-svg]');
    const elHandled = $('[data-hud="handled"]'), elTotal = $('[data-hud="total"]');
    const elProg = $('[data-hud="prog"]'), elPips = $('[data-hud="pips"]'), elMetar = $('[data-hud="metar"]');
    const elLevel = $('[data-hud="level"]'), elBestScore = $('[data-hud="best"]');
    const elScoreHud = $('[data-chip="score"] [data-hud="score"]') || $('[data-hud="score"]');
    const elShift = $('[data-hud="shift"]');
    const elOvTitle = $('[data-ov-title]'), elOvSub = $('[data-ov-sub]'), elOvSub2 = $('[data-ov-sub2]');
    const elCheats = $('[data-ov="cheats"]');
    const elSelInfo = $('[data-selinfo]');
    const ov = { result: $('[data-ov="result"]'), cheats: elCheats, pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]') };

    function toggleHelp(on) { helpOpen = typeof on === "boolean" ? on : !helpOpen; if (helpOpen) cheatsOpen = false; render(); }
    function togglePause(on) { paused = typeof on === "boolean" ? on : !paused; if (paused) { cheatsOpen = false; helpOpen = false; } render(); }

    /* ---- scenery ---- */
    function buildScenery() {
        const th = L.theme;
        let s = '<defs>' +
            '<linearGradient id="amFuse" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafc"/><stop offset=".52" stop-color="#cbd5e1"/><stop offset="1" stop-color="#94a3b8"/></linearGradient>' +
            '<linearGradient id="amWing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#94a3b8"/></linearGradient>' +
            '<linearGradient id="amWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#0369a1"/></linearGradient>' +
            '</defs>';
        const ground = [[0, 0], [880, 0], [880, 520], [0, 520]];
        s += `<polygon points="${ground.map(([x, y]) => { const p = isoXY(x, y); return `${p.x.toFixed(1)},${(p.y + 16).toFixed(1)}`; }).join(" ")}" fill="#2f5f3a"/>`;
        s += `<polygon points="${isoPoly(ground)}" fill="${th.grass}"/>`;
        s += `<polygon points="${isoPoly(ground)}" fill="none" stroke="#4f8a55" stroke-width="2"/>`;
        if (L.water) {
            s += `<polygon points="${isoPoly(L.water)}" fill="url(#amWater)"/>`;
            for (let i = 0; i < 6; i++) {
                const y = L.water[0][1] + 8 + i * 8;
                s += isoLine(20, y, 860, y, 'class="am-wave" stroke="#e0f2fe" stroke-width="1.4" opacity=".5"');
            }
        }
        if (L.road) {
            s += isoLine(0, L.road, 880, L.road, 'stroke="#475569" stroke-width="16"');
            s += isoLine(0, L.road, 880, L.road, 'stroke="#fde047" stroke-width="1.4" stroke-dasharray="10 12"');
            s += '<g data-cars>' + [0, 1, 2].map((i) => `<rect data-car="${i}" x="-6" y="-3" width="12" height="6" rx="2" fill="${["#ef4444", "#f8fafc", "#3b82f6"][i]}"/>`).join("") + '</g>';
        }
        const tree = (x, y, k = 1) => {
            const p = isoXY(x, y);
            return `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${k})"><ellipse cx="0" cy="1" rx="10" ry="4.5" fill="#2f6b3c" opacity=".45"/><rect x="-1.6" y="-9" width="3.2" height="9" fill="#8b5e3c"/><circle cx="0" cy="-13" r="9.5" fill="#2f7d4f"/><circle cx="-2.6" cy="-15.5" r="6" fill="#4aaa6c"/><circle cx="2.5" cy="-12" r="5" fill="#256b43"/></g>`;
        };
        const blocked = (x, y) => {
            const t = L.terminal;
            if (x > t.x0 - 18 && x < t.x1 + 18 && y > t.y0 - 18 && y < t.y1 + 26) return true;
            for (const r of RUNWAYS) if (x > r.x0 - 22 && x < r.x1 + 22 && Math.abs(y - r.y) < 30) return true;
            for (const g of GATES) if (Math.hypot(x - g.x, y - g.y) < 34) return true;
            for (const e of L.extras) if (x > e.x0 - 12 && x < e.x1 + 12 && y > e.y0 - 12 && y < e.y1 + 18) return true;
            const dx = (x - HOLD.cx) / (HOLD.r1.x + 16), dy = (y - HOLD.cy) / (HOLD.r1.y + 16);
            if (dx * dx + dy * dy < 1) return true;
            if (L.water && y > L.water[0][1] - 10) return true;
            if (L.road && Math.abs(y - L.road) < 20) return true;
            return Math.hypot(x - L.tower.x, y - L.tower.y) < 46;
        };
        const treeRng = mulberry32(L.seed);
        const trees = [];
        for (let gx = 36; gx <= 844; gx += 54) for (let gy = 34; gy <= 486; gy += 50) {
            const x = gx + (treeRng() - 0.5) * 22, y = gy + (treeRng() - 0.5) * 20;
            if (!blocked(x, y)) trees.push([x, y, 0.72 + treeRng() * 0.42]);
        }
        s += trees.map(([x, y, k]) => tree(x, y, k)).join("");
        s += isoRing(HOLD.cx, HOLD.cy, HOLD.r1, "#8fb9a0", "7 10");
        s += isoRing(HOLD.cx, HOLD.cy, HOLD.r0, "#a7c9b4", "6 9");
        const holdAt = isoXY(HOLD.cx, HOLD.cy);
        s += `<text class="am-lbl" x="${holdAt.x.toFixed(1)}" y="${holdAt.y.toFixed(1)}" text-anchor="middle" opacity=".4">HOLD</text>`;
        const term = L.terminal;
        s += isoBox(term.x0, term.y0, term.x1, term.y1, term.h, "#7dd3fc", "#38bdf8", "#0284c7");
        for (let i = 1; i < 10; i++) {
            const a = isoXY(term.x0 + (i * (term.x1 - term.x0)) / 10, term.y1);
            s += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${a.x.toFixed(1)}" y2="${(a.y - term.h).toFixed(1)}" stroke="#0c4a6e" stroke-width="1.4" opacity=".5"/>`;
        }
        for (let i = 0; i < 3; i++) {
            const x = term.x0 + 30 + (i * (term.x1 - term.x0 - 130)) / 2;
            s += `<polygon points="${isoPoly([[x, term.y0 + 4], [x + 70, term.y0 + 4], [x + 70, term.y0 + 16], [x, term.y0 + 16]])}" fill="#e0f2fe" opacity=".85"/>`;
        }
        s += isoBox(term.x0 + 30, term.y0 - 12, term.x0 + 100, term.y0 - 2, 34, "#bae6fd", "#7dd3fc", "#38bdf8");
        L.extras.forEach((e) => { s += isoBox(e.x0, e.y0, e.x1, e.y1, e.h, e.c[0], e.c[1], e.c[2]); });
        if (L.hangar) s += isoBox(60, 150, 200, 210, 30, "#e2e8f0", "#94a3b8", "#64748b");
        if (L.fuel) { for (let i = 0; i < 3; i++) { const p = isoXY(700 + i * 40, 180); s += `<circle cx="${p.x}" cy="${p.y - 10}" r="12" fill="#fbbf24" stroke="#d97706"/>`; } }
        if (L.radar) { const p = isoXY(820, 150); s += `<circle cx="${p.x}" cy="${p.y - 14}" r="12" fill="#e2e8f0" stroke="#94a3b8"/><line data-radar x1="${p.x}" y1="${p.y - 14}" x2="${p.x + 12}" y2="${p.y - 14}" stroke="#0ea5e9" stroke-width="2"/>`; }
        if (L.parked) for (const [px, py] of L.parked) { const p = isoXY(px, py); s += `<g transform="translate(${p.x} ${p.y}) scale(.6)" opacity=".7"><path d="M-17 0 L15 0 M0 0 L-8 -12 M0 0 L-8 12" stroke="#94a3b8" stroke-width="4" fill="none"/></g>`; }
        GATES.forEach((g) => {
            s += isoLine(g.x, g.y + 16, g.x, L.taxiY, 'stroke="#64748b" stroke-width="14" stroke-linecap="round" opacity=".9"');
            s += isoLine(g.x, g.y + 16, g.x, L.taxiY, 'stroke="#e2e8f0" stroke-width="1.8" stroke-dasharray="7 9" opacity=".95"');
            for (let y = g.y + 24; y < L.taxiY; y += 26) { const p = isoXY(g.x, y); s += `<circle class="am-taxilight" cx="${p.x}" cy="${p.y}" r="1.6" fill="#22c55e" opacity="${th.night ? .9 : .35}"/>`; }
            s += isoLine(g.x, term.y1, g.x, g.y - 16, 'stroke="#94a3b8" stroke-width="5" data-bridge="' + g.id + '"');
        });
        RUNWAYS.forEach((r) => {
            const surface = isoPoly([[r.x0, r.y - 14], [r.x1, r.y - 14], [r.x1, r.y + 14], [r.x0, r.y + 14]]);
            let detail = "";
            for (let x = r.x0 + 30; x < r.x1 - 36; x += 54) detail += isoLine(x, r.y, Math.min(x + 26, r.x1 - 20), r.y, 'stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round" opacity=".9"');
            for (const x of [r.x0 + 10, r.x1 - 14]) for (const dy of [-9, 0, 9]) detail += isoLine(x, r.y + dy, x + 5, r.y + dy, 'stroke="#f8fafc" stroke-width="2" opacity=".55"');
            detail += isoLine(r.x0, r.y - 12, r.x1, r.y - 12, 'stroke="#94a3b8" stroke-width="1" opacity=".7"');
            detail += isoLine(r.x0, r.y + 12, r.x1, r.y + 12, 'stroke="#94a3b8" stroke-width="1" opacity=".7"');
            if (th.night || th.rain) for (let x = r.x0; x <= r.x1; x += 40) for (const dy of [-13, 13]) { const p = isoXY(x, r.y + dy); detail += `<circle class="am-edgelight" cx="${p.x}" cy="${p.y}" r="1.6" fill="#fde047"/>`; }
            if (th.rain) detail += `<polygon points="${surface}" fill="#e0f2fe" opacity=".12"/>`;
            const p = isoXY(r.x0 - 46, r.y - 6);
            const lt = isoXY(r.x0 - 8, r.y - 20);
            s += `<g class="am-runway" data-runway="${r.id}"><polygon points="${surface}" fill="#334155" stroke="#1e293b" stroke-width="1.2"/>${detail}<circle data-rwlight="${r.id}" cx="${lt.x}" cy="${lt.y}" r="3.4" fill="#22c55e"/><polygon class="am-hl" points="${surface}" fill="none" stroke="#6366f1" stroke-width="3.5" stroke-dasharray="12 8"/><text class="am-lbl" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}">R${r.id + 1}</text></g>`;
        });
        GATES.forEach((g) => {
            const capWorld = [[g.x - 16, g.y - 10], [g.x + 16, g.y - 10], [g.x + 16, g.y + 10], [g.x - 16, g.y + 10]];
            const p = isoXY(g.x, g.y);
            s += `<g class="am-gate" data-gate="${g.id}">${isoBox(g.x - 22, g.y - 16, g.x + 22, g.y + 16, 12, "#ffffff", "#cbd5e1", "#94a3b8")}<polygon points="${isoPolyUp(capWorld, 12)}" fill="none" stroke="#94a3b8" stroke-width="1"/><circle data-gtlight="${g.id}" cx="${p.x.toFixed(1)}" cy="${(p.y - 12).toFixed(1)}" r="3" fill="#22c55e"/><polygon class="am-hl" points="${isoPolyUp(capWorld, 12)}" fill="none" stroke="#6366f1" stroke-width="3"/><text class="am-lbl" x="${p.x.toFixed(1)}" y="${(p.y - 30).toFixed(1)}" text-anchor="middle">G${g.id + 1}</text></g>`;
        });
        const tw = L.tower;
        s += isoBox(tw.x, tw.y, tw.x + tw.w, tw.y + tw.w, tw.h, "#94a3b8", "#64748b", "#475569");
        s += isoBox(tw.x - 8, tw.y - 8, tw.x + tw.w + 8, tw.y + tw.w + 8, 16, "#e2e8f0", "#94a3b8", "#64748b", tw.h);
        const cab = isoXY(tw.x + tw.w / 2, tw.y + tw.w / 2);
        s += `<circle class="am-beacon" cx="${cab.x.toFixed(1)}" cy="${(cab.y - tw.h - 20).toFixed(1)}" r="3" fill="#ef4444"/>`;
        const sock = isoXY(L.tower.x + 60, L.tower.y - 20);
        s += `<g data-sock transform="translate(${sock.x} ${sock.y})"><line x1="0" y1="0" x2="0" y2="-22" stroke="#64748b" stroke-width="2"/><g data-sockcone><path d="M0 -22 L16 -19 L16 -15 L0 -12 Z" fill="#f97316"/></g></g>`;
        return s;
    }
    let planeLayer = null, fxLayer = null, serviceLayer = null, cloudLayer = null;
    let carEls = [], sockCone = null, radarEl = null;
    function rebuildScenery() {
        const th = L.theme;
        svgEl.style.background = `linear-gradient(180deg, ${th.sky[0]}, ${th.sky[1]})`;
        let extra = '<g data-service></g><g data-planes></g><g data-fx></g>';
        if (th.night) extra += `<polygon points="${isoPoly([[0, 0], [880, 0], [880, 520], [0, 520]])}" fill="#0b1220" opacity=".28" pointer-events="none"/>`;
        extra += '<g data-clouds>' + [0, 1, 2].map((i) => `<g class="am-cloud" data-cloud="${i}"><ellipse cx="0" cy="0" rx="34" ry="12" fill="#ffffff" opacity=".8"/><ellipse cx="20" cy="4" rx="22" ry="9" fill="#ffffff" opacity=".7"/><ellipse data-cshadow cx="0" cy="120" rx="30" ry="10" fill="#0f172a" opacity=".1"/></g>`).join("") + '</g>';
        if (th.rain) extra += '<g class="am-rain" pointer-events="none">' + Array.from({ length: 40 }, (_, i) => `<line x1="${(i * 53) % 880}" y1="${(i * 37) % 520}" x2="${(i * 53) % 880 - 4}" y2="${(i * 37) % 520 + 12}" stroke="#e2e8f0" stroke-width="1" opacity=".5"/>`).join("") + '</g>';
        svgEl.innerHTML = buildScenery() + extra;
        planeLayer = $('[data-planes]');
        fxLayer = $('[data-fx]');
        serviceLayer = $('[data-service]');
        cloudLayer = $('[data-clouds]');
        carEls = Array.from(svgEl.querySelectorAll('[data-car]'));
        sockCone = svgEl.querySelector('[data-sockcone]');
        radarEl = svgEl.querySelector('[data-radar]');
    }

    const canAct = () => !!state && !state.result && !helpOpen && !cheatsOpen && !paused;
    const selPlane = () => (state ? state.planes.find((p) => p.id === sel.plane) || null : null);
    const selectable = (p) => p.phase === "holding" || p.phase === "unload" || p.phase === "ready";
    const selectables = () => (state ? state.planes.filter(selectable).sort((a, b) => a.id - b.id) : []);
    const resetSel = () => { sel = { plane: -1, runway: -1, gate: -1 }; };

    function planeNode(p) {
        const g = document.createElementNS(NS, "g");
        g.setAttribute("class", "am-plane");
        g.dataset.plane = String(p.id);
        const wings = '<path d="M5 -2.5 L-1 -17 L-6 -17 L-3 -2.5 Z"/><path d="M5 2.5 L-1 17 L-6 17 L-3 2.5 Z"/>';
        const tail = '<path d="M-11 -1.5 L-14 -8 L-17 -8 L-15 -1.5 Z"/><path d="M-11 1.5 L-14 8 L-17 8 L-15 1.5 Z"/>';
        g.innerHTML =
            '<ellipse data-shadow cx="1" cy="5" rx="18" ry="8" fill="#0f172a" opacity=".2"/>' +
            '<circle data-ring r="26" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="164" transform="scale(1,0.58) rotate(-90)" opacity="0"/>' +
            '<g class="am-pbody" data-body>' +
            `<g transform="translate(0 1.8)" fill="#475569" opacity=".85">${wings}${tail}</g>` +
            `<g fill="url(#amWing)" stroke="#64748b" stroke-width=".6">${wings}${tail}</g>` +
            `<path d="M-11 -1.5 L-14 -8 L-17 -8 L-15 -1.5 Z" fill="${p.livery}"/><path d="M-11 1.5 L-14 8 L-17 8 L-15 1.5 Z" fill="${p.livery}"/>` +
            '<path d="M-10 0 L-18 -1.5 L-18 1.5 Z" fill="#64748b"/>' +
            '<path d="M-17 0 L-14 -2.6 L-3 -3.1 L6 -3.4 L12 -2.8 L17 -1.2 L19 0 L17 1.2 L12 2.8 L6 3.4 L-3 3.1 L-14 2.6 Z" fill="url(#amFuse)" stroke="#64748b" stroke-width=".8"/>' +
            `<path d="M-14 -1.4 L14 -1.4" stroke="${p.livery}" stroke-width="1.2" opacity=".8"/>` +
            '<path d="M-13 0 L15 0" stroke="#ffffff" stroke-width=".9" opacity=".55"/>' +
            '<ellipse cx="0" cy="-9" rx="3.6" ry="2.2" fill="#475569"/><ellipse cx="0" cy="9" rx="3.6" ry="2.2" fill="#475569"/>' +
            '<path d="M11 -1.9 L14 -1.3 L15.5 0 L14 1.3 L11 1.9 Z" fill="#0f172a" opacity=".8"/>' +
            '<circle class="am-nav" cx="-2" cy="-16" r="1.4" fill="#ef4444"/><circle class="am-nav" cx="-2" cy="16" r="1.4" fill="#22c55e"/>' +
            '<path data-llight d="M19 0 L46 -7 L46 7 Z" fill="#fde047" opacity="0"/>' +
            '</g>' +
            `<text class="am-callsign" x="0" y="-30" text-anchor="middle">${p.kind === "emergency" ? "Γ£Ü " : p.kind === "cargo" ? "Γûú " : ""}${p.callsign}</text>`;
        g._head = null;
        return g;
    }
    function rawHeading(p) {
        if (p.phase === "approach") { const r = RUNWAYS[p.runway]; return (Math.atan2(r.y - p.y, r.x0 - 10 - p.x) * 180) / Math.PI; }
        if (p.phase === "roll") return 0;
        if (p.phase === "climb") return -22;
        if (p.phase === "taxi" || p.phase === "takeoff") { const wp = p.taxi && p.taxi[0]; return wp ? (Math.atan2(wp.y - p.y, wp.x - p.x) * 180) / Math.PI : 0; }
        if (p.phase === "unload" || p.phase === "ready") return -90;
        if (p.phase === "divert") return -34;
        return (p.ang * 180) / Math.PI + 90;
    }
    function screenHeading(p) {
        const rad = (rawHeading(p) * Math.PI) / 180;
        const a = isoXY(p.x, p.y);
        const b = isoXY(p.x + Math.cos(rad) * 14, p.y + Math.sin(rad) * 14);
        return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    }
    function smoothHead(n, target) {
        if (n._head == null) { n._head = target; return target; }
        const prevMod = ((n._head % 360) + 360) % 360;
        const d = ((((target - prevMod + 540) % 360) + 360) % 360) - 180;
        n._head += d;
        return n._head;
    }
    function syncPlanes() {
        const night = L.theme.night;
        state.planes.forEach((p) => {
            let n = planeEls.get(p.id);
            if (!n) { n = planeNode(p); planeLayer.appendChild(n); planeEls.set(p.id, n); }
            const at = isoXY(p.x, p.y);
            const lift = (p.alt || 0) * 46;
            n.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - lift).toFixed(1)}px)`;
            const shadow = n.querySelector('[data-shadow]');
            shadow.setAttribute("transform", `translate(0 ${lift.toFixed(1)}) scale(${(1 - (p.alt || 0) * 0.25).toFixed(2)})`);
            shadow.setAttribute("opacity", String(0.22 * (1 - (p.alt || 0) * 0.5)));
            n.querySelector('[data-body]').style.transform = `scale(${(p.size * (1 + (p.alt || 0) * 0.12)).toFixed(2)}) scaleY(0.62) rotate(${smoothHead(n, screenHeading(p)).toFixed(1)}deg)`;
            n.classList.toggle('am-divert', p.phase === 'divert');
            n.classList.toggle('am-emergency', p.kind === 'emergency');
            n.classList.toggle('am-critical', p.phase === 'holding' && p.patience < 12000);
            n.querySelector('[data-llight]').setAttribute("opacity", night && (p.phase === "approach" || p.phase === "roll" || p.phase === "takeoff" || p.phase === "climb") ? "0.35" : "0");
            const ring = n.querySelector('[data-ring]');
            const isSel = p.id === sel.plane;
            if (p.phase === "holding") {
                const frac = Math.max(0, p.patience / p.patienceMax);
                ring.setAttribute('opacity', '1');
                ring.setAttribute('stroke', isSel ? '#6366f1' : p.patience < 12000 ? '#ef4444' : p.kind === 'emergency' ? '#f97316' : '#f59e0b');
                ring.setAttribute('stroke-width', isSel ? '3' : '2.5');
                ring.setAttribute('stroke-dashoffset', String(164 * (1 - frac)));
            } else if (isSel) { ring.setAttribute('opacity', '1'); ring.setAttribute('stroke', '#6366f1'); ring.setAttribute('stroke-width', '3'); ring.setAttribute('stroke-dashoffset', '0'); }
            else ring.setAttribute('opacity', '0');
        });
        Array.from(planeEls.keys()).forEach((id) => {
            if (!state.planes.some((p) => p.id === id)) { planeEls.get(id).remove(); planeEls.delete(id); }
        });
    }
    function syncService() {
        const term = L.terminal;
        const cx = (term.x0 + term.x1) / 2, cy = term.y1;
        state.planes.forEach((p) => {
            if (p.phase !== "unload" && p.phase !== "ready") return;
            let n = serviceEls.get(p.id);
            if (!n) {
                n = document.createElementNS(NS, "g");
                n.innerHTML = '<rect x="-7" y="-4" width="14" height="8" rx="2" fill="#f59e0b" stroke="#b45309"/><rect x="-3" y="-6" width="6" height="3" fill="#fde047"/>';
                serviceLayer.appendChild(n);
                serviceEls.set(p.id, n);
            }
            const g = GATES[p.gate];
            const k = Math.min(1, p.unloadT / 1200);
            const x = cx + (g.x - cx) * k, y = cy + (g.y + 14 - cy) * k;
            const at = isoXY(x, y);
            n.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
        });
        Array.from(serviceEls.keys()).forEach((id) => {
            if (!state.planes.some((p) => p.id === id && (p.phase === "unload" || p.phase === "ready"))) { serviceEls.get(id).remove(); serviceEls.delete(id); }
        });
    }
    function syncDecor() {
        const t = state.time / 1000;
        carEls.forEach((c, i) => {
            const dir = i % 2 ? 1 : -1;
            const x = ((i * 260 + t * 60 * dir) % 880 + 880) % 880;
            const at = isoXY(x, L.road + (dir > 0 ? 4 : -4));
            c.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
        });
        if (sockCone) sockCone.setAttribute("transform", `rotate(${(L.wind - 90) + Math.sin(t * 2) * 6})`);
        if (radarEl) { const p = isoXY(820, 150); radarEl.setAttribute("transform", `rotate(${(t * 90) % 360} ${p.x} ${p.y - 14})`); }
        if (cloudLayer) Array.from(cloudLayer.children).forEach((c, i) => {
            const x = ((i * 300 + t * 18) % 1000) - 60;
            const y = 40 + i * 30;
            c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        });
    }
    function drainFx() {
        const evs = state.events.splice(0, state.events.length);
        for (const e of evs) {
            const at = isoXY(e.x, e.y);
            if (e.t === "touch") {
                sfx.touch();
                for (let i = 0; i < 2; i++) {
                    const c = document.createElementNS(NS, "circle");
                    c.setAttribute("class", "am-fx-puff");
                    c.setAttribute("cx", at.x + (i ? 8 : -8)); c.setAttribute("cy", at.y);
                    c.setAttribute("r", "6"); c.setAttribute("fill", "#e2e8f0");
                    fxLayer.appendChild(c);
                    setTimeout(() => c.remove(), 650);
                }
            } else if (e.t === "takeoff") { sfx.takeoff(); }
            else if (e.t === "delay") { sfx.delay(); popText(at, "#dc2626", e.txt); }
            else if (e.t === "score") { sfx.score(); popText(at, "#16a34a", e.txt); }
            else if (e.t === "alert") { sfx.alert(); popText(at, "#dc2626", e.txt); }
        }
    }
    function popText(at, col, txt) {
        const t = document.createElementNS(NS, "text");
        t.setAttribute("class", "am-fx-pop");
        t.setAttribute("x", at.x); t.setAttribute("y", at.y - 20);
        t.setAttribute("text-anchor", "middle"); t.setAttribute("fill", col);
        t.textContent = txt;
        fxLayer.appendChild(t);
        setTimeout(() => t.remove(), 1050);
    }
    function syncTargets() {
        const mine = canAct(), sp = selPlane();
        const holdSel = !!(mine && sp && sp.phase === 'holding');
        svgEl.querySelectorAll('[data-runway]').forEach((el) => {
            const rid = Number(el.dataset.runway);
            el.classList.toggle('am-free', holdSel && sel.runway !== rid && canClearLanding(state, sp.id, rid));
            el.classList.toggle('am-picked', holdSel && sel.runway === rid);
        });
        svgEl.querySelectorAll('[data-gate]').forEach((el) => {
            const gid = Number(el.dataset.gate);
            el.classList.toggle('am-free', holdSel && sel.gate !== gid && canAssignGate(state, sp.id, gid));
            el.classList.toggle('am-picked', holdSel && sel.gate === gid);
        });
        svgEl.querySelectorAll('[data-rwlight]').forEach((el) => {
            el.setAttribute("fill", runwayBusy(state, Number(el.dataset.rwlight)) ? "#ef4444" : "#22c55e");
        });
        svgEl.querySelectorAll('[data-gtlight]').forEach((el) => {
            el.setAttribute("fill", gateBusy(state, Number(el.dataset.gtlight)) ? "#ef4444" : "#22c55e");
        });
        svgEl.querySelectorAll('[data-bridge]').forEach((el) => {
            el.setAttribute("stroke", gateBusy(state, Number(el.dataset.bridge)) ? "#6366f1" : "#94a3b8");
        });
    }

    function render() {
        const panelOpen = helpOpen || cheatsOpen || paused;
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !cheatsOpen;
        ov.pause.hidden = !paused;
        const pauseBtn = $('[data-pause]');
        if (pauseBtn) {
            const label = pauseBtn.querySelector('.gui-btn-label');
            if (label) label.textContent = paused ? 'Resume' : 'Pause';
            pauseBtn.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
        }
        const sndBtn = root.querySelector('[data-act="sound"]');
        if (sndBtn) { const lb = sndBtn.querySelector('.gui-btn-label'); if (lb) lb.textContent = soundOn ? "≡ƒöè" : "≡ƒöç"; }
        if (!state) { ov.result.hidden = true; root.querySelectorAll('.gui-btn').forEach((b) => { b.disabled = true; }); return; }
        const sp = selPlane();
        if (sel.plane >= 0 && (!sp || !selectable(sp) || !canAct())) resetSel();
        const score = state.score;
        if (score > best) { best = score; try { localStorage.setItem(BEST_KEY, String(best)); } catch (err) { } }
        elLevel.textContent = "1";
        elScoreHud.textContent = String(score);
        elBestScore.textContent = String(best);
        elShift.textContent = `Shift #${state.code} ┬╖ ${state.layoutName || 'Airport'}`;
        elMetar.textContent = L.theme.label;
        elHandled.textContent = String(state.handled);
        elTotal.textContent = String(state.total);
        if (elProg) elProg.style.width = Math.round((state.handled / Math.max(1, state.total)) * 100) + "%";
        if (elPips) elPips.textContent = "ΓùÅ".repeat(state.delays) + "Γùï".repeat(Math.max(0, MAX_DELAYS - state.delays));
        syncPlanes();
        syncService();
        syncDecor();
        syncTargets();
        drainFx();
        const locked = panelOpen || !!state.result;
        const active = canAct() && !locked;
        const s2 = selPlane();
        const holdingSel = !!(active && s2 && s2.phase === 'holding');
        const parkedSel = !!(active && s2 && (s2.phase === 'unload' || s2.phase === 'ready'));
        root.querySelectorAll('[data-act="prev"],[data-act="next"]').forEach((b) => { b.disabled = !active || selectables().length === 0; });
        root.querySelectorAll('[data-act="runway"]').forEach((b) => {
            const id = Number(b.dataset.id);
            b.hidden = id >= L.runways.length;
            b.disabled = b.hidden || !holdingSel || !canClearLanding(state, s2.id, id);
            b.classList.toggle('on', holdingSel && sel.runway === id);
        });
        root.querySelectorAll('[data-act="gate"]').forEach((b) => {
            const id = Number(b.dataset.id);
            b.hidden = id >= L.gates.length;
            b.disabled = b.hidden || !holdingSel || !canAssignGate(state, s2.id, id);
            b.classList.toggle('on', holdingSel && sel.gate === id);
        });
        root.querySelector('[data-act="depart"]').disabled = !parkedSel;
        elSelInfo.textContent = s2
            ? s2.phase === 'holding'
                ? `${s2.callsign} ┬╖ R${sel.runway >= 0 ? sel.runway + 1 : 'ΓÇô'} ┬╖ G${sel.gate >= 0 ? sel.gate + 1 : 'ΓÇô'}`
                : `${s2.callsign} ┬╖ ${s2.phase === 'ready' ? 'ready' : 'unloading'}`
            : 'ΓÇö';
        elCheats.querySelectorAll('[data-key]').forEach((b) => { b.classList.toggle('on', !!state.cheats[b.dataset.key]); });
        if (state.result) {
            const titles = { done: 'Shift complete!', delays: 'Too many delays', collision: 'Runway collision', cheat: 'Cheat used' };
            elOvTitle.textContent = titles[state.result.reason] || 'Game over';
            elOvTitle.className = state.result.reason === 'done' ? 'am-win' : 'am-lose';
            elOvSub.textContent = `Score ${score} ┬╖ Best ${best} ┬╖ ${state.layoutName}.`;
            ov.result.hidden = panelOpen;
        } else ov.result.hidden = true;
    }

    function newGame() {
        const seed = (Math.random() * 0x7fffffff) | 0;
        const level = generateLevel(seed);
        state = makeState(level);
        rebuildScenery();
        resetSel();
        cheatsOpen = false; helpOpen = false; paused = false;
        planeEls.forEach((n) => n.remove()); planeEls.clear();
        serviceEls.forEach((n) => n.remove()); serviceEls.clear();
    }
    function applyCheat(key) {
        const c = state.cheats;
        if (key === 'freeze') c.freeze = !c.freeze;
        else if (key === 'fast') c.fast = !c.fast;
        else if (key === 'slow') c.slow = !c.slow;
        else if (key === 'reset') state.delays = 0;
        else if (key === 'auto') { const a = pickAutoClear(state); if (a) tryClear(state, a.planeId, a.runway, a.gate); }
        else if (key === 'win') state.result = { reason: 'cheat' };
    }
    function applyAction(action) {
        if (!state || !action || typeof action.type !== 'string') return;
        if (action.type === 'restart') { newGame(); render(); return; }
        if (state.result) return;
        if (action.type === 'cheat') { applyCheat(String(action.key)); render(); return; }
        if (action.type === 'clear') {
            const pid = Number(action.planeId), rid = Number(action.runway), gid = Number(action.gate);
            if (Number.isFinite(pid) && tryClear(state, pid, rid, gid)) render();
        } else if (action.type === 'depart') {
            if (forceDepart(state, Number(action.planeId)) !== 'no') render();
        }
    }
    function submitAction(action) { applyAction(action); }
    function tick() {
        if (!state) return;
        const now = Date.now();
        const dt = Math.min(120, now - lastT);
        lastT = now;
        if (paused || helpOpen || cheatsOpen) return;
        stepWorld(state, dt);
        render();
    }

    function selectPlane(id) { sel = { plane: id, runway: -1, gate: -1 }; sfx.click(); render(); }
    function cycle(dir) {
        const list = selectables();
        if (!list.length || !canAct()) return;
        const idx = list.findIndex((p) => p.id === sel.plane);
        const next = idx === -1 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
        selectPlane(list[next].id);
    }
    function tryCommit() {
        const sp = selPlane();
        if (canAct() && sp && sp.phase === 'holding' && sel.runway >= 0 && sel.gate >= 0 &&
            canClearLanding(state, sp.id, sel.runway) && canAssignGate(state, sp.id, sel.gate)) {
            submitAction({ type: 'clear', planeId: sp.id, runway: sel.runway, gate: sel.gate });
            resetSel();
        }
    }
    function pickRunway(rid) {
        const sp = selPlane();
        if (canAct() && sp && sp.phase === 'holding' && canClearLanding(state, sp.id, rid)) { sel.runway = rid; tryCommit(); render(); }
    }
    function pickGate(gid) {
        const sp = selPlane();
        if (canAct() && sp && sp.phase === 'holding' && canAssignGate(state, sp.id, gid)) { sel.gate = gid; tryCommit(); render(); }
    }
    function doDepart() {
        const sp = selPlane();
        if (canAct() && sp && (sp.phase === 'unload' || sp.phase === 'ready')) { submitAction({ type: 'depart', planeId: sp.id }); resetSel(); render(); }
    }
    function toggleSound() {
        soundOn = !soundOn;
        try { localStorage.setItem("airportManagerSound", soundOn ? "1" : "0"); } catch (err) { }
        if (soundOn) sfx.click();
        render();
    }

    function handleClick(event) {
        if (event.target.closest('[data-help]')) { toggleHelp(); return; }
        if (event.target.closest('[data-help-close]')) { toggleHelp(false); return; }
        if (event.target.closest('[data-pause]')) { togglePause(); return; }
        if (event.target.closest('[data-resume]')) { togglePause(false); return; }
        if (event.target.closest('[data-restart]')) { submitAction({ type: 'restart' }); return; }
        if (event.target.closest('[data-cheatbtn]')) { if (!helpOpen && !paused) { cheatsOpen = !cheatsOpen; render(); } return; }
        if (event.target.closest('[data-exit]')) { onExit(); return; }
        const btn = event.target.closest('[data-act]');
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        if (act === 'restart') { submitAction({ type: 'restart' }); return; }
        if (act === 'sound') { toggleSound(); return; }
        if (act === 'cheat') { cheatsOpen = !cheatsOpen; render(); return; }
        if (act === 'cheat-close') { cheatsOpen = false; render(); return; }
        if (act === 'cheat-key') { submitAction({ type: 'cheat', key: btn.dataset.key }); return; }
        if (!state || state.result) return;
        if (act === 'prev') cycle(-1);
        else if (act === 'next') cycle(1);
        else if (act === 'runway') pickRunway(Number(btn.dataset.id));
        else if (act === 'gate') pickGate(Number(btn.dataset.id));
        else if (act === 'depart') doDepart();
    }
    function onSvg(e) {
        if (!state || state.result || paused || helpOpen || cheatsOpen) return;
        const planeEl = e.target.closest ? e.target.closest('[data-plane]') : null;
        if (planeEl) {
            const p = state.planes.find((q) => q.id === Number(planeEl.dataset.plane));
            if (p && selectable(p) && canAct()) selectPlane(p.id);
            return;
        }
        const rw = e.target.closest ? e.target.closest('[data-runway]') : null;
        const gt = e.target.closest ? e.target.closest('[data-gate]') : null;
        if (rw) pickRunway(Number(rw.dataset.runway));
        else if (gt) pickGate(Number(gt.dataset.gate));
        else { resetSel(); render(); }
    }
    function onKey(e) {
        if (!root.isConnected || e.metaKey || e.ctrlKey || e.altKey) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
        const k = e.key;
        const over = !!state && !!state.result;
        let handled = true;
        if (k === 'h' || k === 'H') toggleHelp();
        else if (helpOpen) { if (k === 'Escape' || k === 'Enter' || k === ' ') toggleHelp(false); else handled = false; }
        else if (k === 'm' || k === 'M') toggleSound();
        else if (k === 'c' || k === 'C') { if (state && !over) { cheatsOpen = !cheatsOpen; render(); } }
        else if (cheatsOpen) { if (k === 'Escape' || k === 'Enter') { cheatsOpen = false; render(); } else handled = false; }
        else if (k === 'p' || k === 'P') togglePause();
        else if (paused) { if (k === 'Escape' || k === 'Enter' || k === ' ') togglePause(false); else handled = false; }
        else if (k === 'Tab') cycle(e.shiftKey ? -1 : 1);
        else if (k === 'ArrowRight') cycle(1);
        else if (k === 'ArrowLeft') cycle(-1);
        else if (k === '1' || k === '2' || k === '3') pickRunway(Number(k) - 1);
        else if (k === 'q' || k === 'Q') pickGate(0);
        else if (k === 'w' || k === 'W') pickGate(1);
        else if (k === 'e' || k === 'E') pickGate(2);
        else if (k === 't' || k === 'T') pickGate(3);
        else if (k === 'y' || k === 'Y') pickGate(4);
        else if (k === 'u' || k === 'U') pickGate(5);
        else if (k === 'Enter') { if (over) submitAction({ type: state && state.result && state.result.reason === 'done' ? 'next' : 'restart' }); else doDepart(); }
        else if (k === ' ') { if (over) submitAction({ type: state && state.result && state.result.reason === 'done' ? 'next' : 'restart' }); else handled = false; }
        else if (k === 'r' || k === 'R') { if (over) submitAction({ type: 'restart' }); else handled = false; }
        else if (k === 'n' || k === 'N') { if (over && state && state.result && state.result.reason === 'done') submitAction({ type: 'next' }); else handled = false; }
        else if (k === 'Escape') { resetSel(); render(); }
        else handled = false;
        if (handled) e.preventDefault();
    }

    root.addEventListener('click', handleClick);
    svgEl.addEventListener('pointerdown', onSvg);
    document.addEventListener('keydown', onKey);

    newGame();
    render();
    lastT = Date.now();
    tickId = setInterval(tick, 80);
    helpOpen = true;
    render();

    return {
        destroy() {
            removeGameStyle(META.id);
            if (tickId) { clearInterval(tickId); tickId = null; }
            root.removeEventListener('click', handleClick);
            svgEl.removeEventListener('pointerdown', onSvg);
            document.removeEventListener('keydown', onKey);
            planeEls.clear(); serviceEls.clear();
            root.classList.remove("am-app");
            try { actx && actx.close(); } catch (err) { }
            root.replaceChildren();
        },
    };
}

mount._test = {
    LAYOUTS, RUNWAYS, GATES, HOLD, MAX_DELAYS, MAX_HOLDING, MAX_PREDEFINED,
    LEVELS, CAMPAIGN_KEY, CAMPAIGN_SCHEMA,
    makeState, generateLevel, generateEndlessLevel, getCampaignLevel, normalizeLevelDef, greedySolvable, stepWorld,
    tryClear, forceDepart, canClearLanding, canAssignGate,
    runwayBusy, gateBusy, loadCampaignProgress, saveCampaignProgress,
};

