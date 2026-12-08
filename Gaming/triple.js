/*
 * Triple — SET-style card puzzle.
 * - ES module: export META + mount(root, context), return { destroy }.
 * - Deck of 81 unique cards (shape/color/number/shading), 12 cards on the table.
 * - Tap 3 cards: every feature must be all the same or all different.
 * - Campaign: 100 handcrafted predefined levels stored in this file, then
 *   endless generated levels from 101+. Progress lives in tripleCampaignV1.
 * - Jalan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- triple (.tpl-) ---- */
.tpl{--tpl-red:#dc2626;--tpl-green:#16a34a;--tpl-purple:#7c3aed;--tpl-line:#e5e7eb;--tpl-ink:#111827;--tpl-muted:#6b7280}
.tpl [data-board] .gui-board-top{z-index:3}
.tpl [data-board] .gui-ov{z-index:4}
.tpl.game-fill>.tpl-board{position:relative;flex:0 1 auto;width:min(100%,660px);margin-inline:auto;aspect-ratio:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:320px;padding:56px 8px 8px;border:1px solid var(--tpl-line);border-radius:14px;background:#fff;overflow:hidden}
.tpl.game-fill>.tpl-board:has(.gui-ov:not([hidden])){flex:0 0 auto;width:min(100%,760px);min-height:min(70dvh,620px);height:min(70dvh,620px)}
.tpl-wrap{position:relative;width:100%;display:flex;flex-direction:column;align-items:center;gap:8px}
.tpl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(62px,1fr));gap:8px;width:100%;max-width:640px;padding:2px}
.tpl-card{position:relative;aspect-ratio:3/4;padding:5px;border:1px solid var(--tpl-line);border-radius:10px;background:#fff;cursor:pointer;display:grid;place-items:center;font:inherit;transition:border-color .15s,box-shadow .15s,transform .15s}
.tpl-card:hover:not(:disabled){border-color:#c7cbd4;transform:translateY(-1px)}
.tpl-card.sel{border-color:#4f46e5;box-shadow:0 0 0 2px #4f46e5}
.tpl-card.hint{border-color:#f59e0b;box-shadow:0 0 0 2px #f59e0b}
.tpl-card.bad{animation:tplShake .4s ease;border-color:#ef4444}
.tpl-card:disabled{cursor:default}
.tpl-card svg{display:block;width:100%;height:100%;pointer-events:none}
@keyframes tplShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
.tpl-toast{position:absolute;left:50%;top:2px;transform:translateX(-50%);background:#111827;color:#fff;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;padding:6px 14px;border-radius:999px;white-space:nowrap;pointer-events:none;z-index:5;opacity:0;transition:opacity .2s}
.tpl-toast.on{opacity:1}
.tpl-result{margin:0;color:var(--gui-muted);font:600 11px/1.7 ui-monospace,monospace}
:root[data-theme="dark"] .tpl.game-fill>.tpl-board{background:#111620;border-color:var(--gui-line)}
:root[data-theme="dark"] .tpl-card{background:var(--gui-surface);border-color:var(--gui-line)}
:root[data-theme="dark"] .tpl-card:hover:not(:disabled){border-color:var(--gui-accent)}
@media (max-width:640px){
.tpl.game-fill>.tpl-board{min-height:280px;padding-top:88px}
.tpl-grid{grid-template-columns:repeat(auto-fit,minmax(54px,1fr));gap:6px}
.tpl-card{padding:3px;border-radius:8px}
}
`;

export const META = {
    id: "triple",
    name: "Triple",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Spot Sets of three cards: every feature all the same or all different. Clear 100 handcrafted campaign levels, then keep going in endless mode from level 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="5" y="10" width="16" height="22" rx="3"/>' +
        '<rect x="16" y="16" width="16" height="22" rx="3" fill="currentColor" fill-opacity=".18"/>' +
        '<rect x="27" y="10" width="16" height="22" rx="3"/>' +
        '<path d="M9 21h8M20 27h8M31 21h8"/>' +
        "</svg>",
    bg: ["#fce7f3", "#fbcfe8"],
    bestKey: "tripleCampaignV1",
};

/* ================= campaign levels + endless generator =================
 * 100 handcrafted predefined levels (static literals, in this file).
 * Level 101+ uses a deterministic endless generator (solver validated).
 * Progress is versioned so old/random progress never leaks into the campaign. */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "tripleCampaignV1";
const PROGRESS_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["tripleBest", "tripleProgress", "tripleCampaign", "tripleCampaignV0"];

// Shape: { id, name, seed, goalSets, timeLimitSec, strikes, tableSize, hints, mods }
// - seed: deterministic shuffle of the 81-card deck.
// - goalSets: valid sets to clear before the timer/strikes run out.
// - timeLimitSec: countdown for the level (0 = untimed).
// - strikes: allowed mistakes (invalid triple / wrong no-set call).
// - tableSize: starting face-up cards.
// - hints: paid hints available (-5 points each).
// - mods: optional rule tweaks ({ speedBonusSec }).
const LEVELS = [
  { id: 1, name: "First Triple", seed: 1001, goalSets: 3, timeLimitSec: 120, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 2, name: "Seeing Shapes", seed: 1002, goalSets: 3, timeLimitSec: 120, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 3, name: "Color Calls", seed: 1003, goalSets: 3, timeLimitSec: 125, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 4, name: "Count on It", seed: 1004, goalSets: 4, timeLimitSec: 125, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 5, name: "Shade Finder", seed: 1005, goalSets: 4, timeLimitSec: 130, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 6, name: "Quick Pair", seed: 1006, goalSets: 4, timeLimitSec: 130, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 7, name: "Set Starter", seed: 1007, goalSets: 5, timeLimitSec: 135, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 8, name: "Three in Mind", seed: 1008, goalSets: 5, timeLimitSec: 135, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 9, name: "Pattern Eyes", seed: 1009, goalSets: 5, timeLimitSec: 140, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 10, name: "Warm Table", seed: 1010, goalSets: 5, timeLimitSec: 145, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 11, name: "Shape Shift", seed: 1011, goalSets: 5, timeLimitSec: 145, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 12, name: "Color Code", seed: 1012, goalSets: 6, timeLimitSec: 150, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 13, name: "Number Crunch", seed: 1013, goalSets: 6, timeLimitSec: 150, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 14, name: "Shading Plot", seed: 1014, goalSets: 6, timeLimitSec: 155, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 15, name: "Fast Hands", seed: 1015, goalSets: 6, timeLimitSec: 155, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 16, name: "Set Sense", seed: 1016, goalSets: 6, timeLimitSec: 160, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 17, name: "Mixed Features", seed: 1017, goalSets: 7, timeLimitSec: 160, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 18, name: "Triple Threat", seed: 1018, goalSets: 7, timeLimitSec: 165, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 19, name: "Table Reader", seed: 1019, goalSets: 7, timeLimitSec: 165, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 20, name: "Clean Sweep", seed: 1020, goalSets: 7, timeLimitSec: 170, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 21, name: "Diamond Eye", seed: 1021, goalSets: 7, timeLimitSec: 170, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 22, name: "Oval Office", seed: 1022, goalSets: 8, timeLimitSec: 175, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 23, name: "Squiggle Line", seed: 1023, goalSets: 8, timeLimitSec: 175, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 24, name: "Red Alert", seed: 1024, goalSets: 8, timeLimitSec: 180, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 25, name: "Green Light", seed: 1025, goalSets: 8, timeLimitSec: 180, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 26, name: "Purple Haze", seed: 1026, goalSets: 8, timeLimitSec: 185, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 27, name: "One of Each", seed: 1027, goalSets: 9, timeLimitSec: 185, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 28, name: "All Alike", seed: 1028, goalSets: 9, timeLimitSec: 190, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 29, name: "Modulo Mind", seed: 1029, goalSets: 9, timeLimitSec: 190, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 30, name: "Third Degree", seed: 1030, goalSets: 9, timeLimitSec: 195, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 31, name: "Set Mining", seed: 1031, goalSets: 9, timeLimitSec: 195, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 32, name: "Feature Focus", seed: 1032, goalSets: 10, timeLimitSec: 200, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 33, name: "Speed Read", seed: 1033, goalSets: 10, timeLimitSec: 200, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 34, name: "Deal Me In", seed: 1034, goalSets: 10, timeLimitSec: 205, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 35, name: "Table Pressure", seed: 1035, goalSets: 10, timeLimitSec: 205, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 36, name: "Strike Zone", seed: 1036, goalSets: 10, timeLimitSec: 210, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 37, name: "Three Cards Down", seed: 1037, goalSets: 11, timeLimitSec: 210, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 38, name: "Pattern Lock", seed: 1038, goalSets: 11, timeLimitSec: 215, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 39, name: "Quick Scan", seed: 1039, goalSets: 11, timeLimitSec: 215, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 40, name: "Set Streak", seed: 1040, goalSets: 11, timeLimitSec: 220, strikes: 3, tableSize: 12, hints: 3, mods: {} },
  { id: 41, name: "Halfway House", seed: 1041, goalSets: 11, timeLimitSec: 220, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 42, name: "Deep Table", seed: 1042, goalSets: 12, timeLimitSec: 225, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 43, name: "Hint Budget", seed: 1043, goalSets: 12, timeLimitSec: 225, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 44, name: "Clock Watcher", seed: 1044, goalSets: 12, timeLimitSec: 230, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 45, name: "Sharp Eyes", seed: 1045, goalSets: 12, timeLimitSec: 230, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 46, name: "Shape Sorter", seed: 1046, goalSets: 12, timeLimitSec: 235, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 47, name: "Number Line", seed: 1047, goalSets: 13, timeLimitSec: 235, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 48, name: "Shade Shift", seed: 1048, goalSets: 13, timeLimitSec: 240, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 49, name: "Set Detective", seed: 1049, goalSets: 13, timeLimitSec: 240, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 50, name: "Fast Lane", seed: 1050, goalSets: 13, timeLimitSec: 245, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 51, name: "Triple Ace", seed: 1051, goalSets: 13, timeLimitSec: 245, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 52, name: "Deck Pressure", seed: 1052, goalSets: 14, timeLimitSec: 250, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 53, name: "No Set Call", seed: 1054, goalSets: 14, timeLimitSec: 250, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 54, name: "Lucky Draw", seed: 1055, goalSets: 14, timeLimitSec: 255, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 55, name: "Feature Storm", seed: 1057, goalSets: 14, timeLimitSec: 255, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 56, name: "Set Chain", seed: 1058, goalSets: 14, timeLimitSec: 260, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 57, name: "Card Sense", seed: 1059, goalSets: 15, timeLimitSec: 260, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 58, name: "Table Turner", seed: 1060, goalSets: 15, timeLimitSec: 265, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 59, name: "Speed Set", seed: 1061, goalSets: 15, timeLimitSec: 265, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 60, name: "Hard Deal", seed: 1062, goalSets: 15, timeLimitSec: 270, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 61, name: "Pattern Surge", seed: 1063, goalSets: 15, timeLimitSec: 270, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 62, name: "Third Strike", seed: 1064, goalSets: 16, timeLimitSec: 275, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 63, name: "Clockwork", seed: 1065, goalSets: 16, timeLimitSec: 275, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 64, name: "Set Reactor", seed: 1066, goalSets: 16, timeLimitSec: 280, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 65, name: "Deep Focus", seed: 1067, goalSets: 16, timeLimitSec: 280, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 66, name: "Triple Lock", seed: 1068, goalSets: 16, timeLimitSec: 285, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 67, name: "Feature Grid", seed: 1069, goalSets: 16, timeLimitSec: 285, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 68, name: "Mind the Gap", seed: 1070, goalSets: 16, timeLimitSec: 290, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 69, name: "Endgame Eyes", seed: 1071, goalSets: 16, timeLimitSec: 290, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 70, name: "Pressure Cooker", seed: 1072, goalSets: 16, timeLimitSec: 295, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 71, name: "Deck Drain", seed: 1073, goalSets: 16, timeLimitSec: 295, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 72, name: "Fast Hands II", seed: 1074, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 73, name: "Set Storm", seed: 1075, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 74, name: "No Mercy", seed: 1076, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 75, name: "Triple Crown", seed: 1077, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 2, mods: {} },
  { id: 76, name: "Sharp Shooter", seed: 1078, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 77, name: "Card Shark", seed: 1079, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 78, name: "Velocity", seed: 1080, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 79, name: "Overdrive", seed: 1081, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 80, name: "Clock Pressure", seed: 1082, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 81, name: "Set Machine", seed: 1083, goalSets: 17, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 82, name: "Feature Frenzy", seed: 1084, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 83, name: "Strike Out", seed: 1086, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 84, name: "Deep Water", seed: 1087, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 85, name: "Final Stretch", seed: 1088, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 86, name: "Iron Eyes", seed: 1089, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 87, name: "Last Cards", seed: 1090, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 88, name: "Ace Reader", seed: 1091, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 89, name: "Master Table", seed: 1092, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 90, name: "Set Legend", seed: 1093, goalSets: 18, timeLimitSec: 300, strikes: 3, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 91, name: "One Minute Mind", seed: 1094, goalSets: 18, timeLimitSec: 295, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 92, name: "Final Deal", seed: 1096, goalSets: 18, timeLimitSec: 295, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 93, name: "Triple Master", seed: 1097, goalSets: 18, timeLimitSec: 290, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 94, name: "Iron Focus", seed: 1098, goalSets: 18, timeLimitSec: 290, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 95, name: "Campaign Crown", seed: 1099, goalSets: 18, timeLimitSec: 285, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 96, name: "Perfect Read", seed: 1100, goalSets: 18, timeLimitSec: 285, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 97, name: "Last Triple", seed: 1101, goalSets: 18, timeLimitSec: 280, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 98, name: "Grand Finale", seed: 1102, goalSets: 18, timeLimitSec: 280, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 99, name: "Edge of Endless", seed: 1103, goalSets: 18, timeLimitSec: 275, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
  { id: 100, name: "Endless Gate", seed: 1104, goalSets: 18, timeLimitSec: 270, strikes: 2, tableSize: 12, hints: 1, mods: { speedBonusSec: 8 } },
];

const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
const ENDLESS_CACHE = new Map();

/* ================= deterministic RNG + deck ================= */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const DECK_SIZE = 81;
const FEATURE_DIV = [27, 9, 3, 1]; // shape, color, number, shading

function feature(card, f) {
    return Math.floor(card / FEATURE_DIV[f]) % 3;
}

function thirdCard(a, b) {
    let c = 0;
    for (let f = 0; f < 4; f++) {
        const v = (3 - ((feature(a, f) + feature(b, f)) % 3)) % 3;
        c += v * FEATURE_DIV[f];
    }
    return c;
}

function isSet(a, b, c) {
    for (let f = 0; f < 4; f++) {
        if ((feature(a, f) + feature(b, f) + feature(c, f)) % 3 !== 0) return false;
    }
    return true;
}

function shuffledDeck(seed) {
    const deck = Array.from({ length: DECK_SIZE }, (_, i) => i);
    const rand = mulberry32(seed >>> 0);
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
    }
    return deck;
}

/* All sets in a table, as index triples. O(n^2) via the unique third card. */
function findSets(table) {
    const out = [];
    const at = new Map();
    for (let i = 0; i < table.length; i++) if (!at.has(table[i])) at.set(table[i], i);
    for (let i = 0; i < table.length; i++) {
        for (let j = i + 1; j < table.length; j++) {
            const k = at.get(thirdCard(table[i], table[j]));
            if (k !== undefined && k > j) out.push([i, j, k]);
        }
    }
    return out;
}

function hasSet(table) {
    for (let i = 0; i < table.length; i++) {
        for (let j = i + 1; j < table.length; j++) {
            const k = table.indexOf(thirdCard(table[i], table[j]));
            if (k > j) return true;
        }
    }
    return false;
}

/* ================= solvability =================
 * Plays the seeded deal like a real game: clear a set, draw 3 replacements;
 * if no set is visible, add 3 cards (max 21, where a set is guaranteed).
 * The smart strategy picks the set that leaves the most sets on the table.
 * A level is accepted when a good line reaches its goal. */
function playout(deck, tableSize, goal, rand, smart) {
    let ptr = tableSize;
    let table = deck.slice(0, tableSize);
    let cleared = 0;
    let guard = 0;
    while (cleared < goal && guard++ < 600) {
        const sets = findSets(table);
        if (!sets.length) {
            if (ptr + 3 <= deck.length && table.length < 21) {
                table.push(deck[ptr], deck[ptr + 1], deck[ptr + 2]);
                ptr += 3;
                continue;
            }
            break;
        }
        let chosen;
        if (!smart) {
            chosen = sets[Math.floor(rand() * sets.length)];
        } else {
            let best = -1;
            let pool = [];
            for (const s of sets) {
                const next = [];
                for (let i = 0; i < table.length; i++) if (!s.includes(i)) next.push(table[i]);
                for (let d = 0; d < 3 && ptr + d < deck.length; d++) next.push(deck[ptr + d]);
                const score = findSets(next).length;
                if (score > best) { best = score; pool = [s]; }
                else if (score === best) pool.push(s);
            }
            chosen = pool[Math.floor(rand() * pool.length)];
        }
        const drop = new Set(chosen);
        const next = [];
        for (let i = 0; i < table.length; i++) if (!drop.has(i)) next.push(table[i]);
        for (let d = 0; d < 3 && ptr < deck.length; d++) next.push(deck[ptr++]);
        table = next;
        cleared++;
    }
    return cleared;
}

/* Max sets clearable on a seed (stops early once `goal` is reached). */
function solveSeed(seed, tableSize, goal, trials = 16) {
    const deck = shuffledDeck(seed);
    if (!findSets(deck.slice(0, tableSize)).length) return 0;
    const rand = mulberry32((seed ^ 0x5bd1e995) >>> 0);
    let best = 0;
    for (let t = 0; t < trials; t++) {
        const got = playout(deck, tableSize, goal, rand, t % 2 === 0);
        if (got > best) best = got;
        if (best >= goal) break;
    }
    return best;
}

function dealSolvable(seed, tableSize, goal) {
    if (goal <= 0) return true;
    return solveSeed(seed, tableSize, goal, 8) >= goal;
}

/* ================= level loading ================= */
function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(n) || CAMPAIGN_LEVELS + 1));
    const tier = num - CAMPAIGN_LEVELS;
    const goalBase = Math.min(20, 18 + Math.floor((tier - 1) / 12));
    const timeLimitSec = Math.min(360, 300 + Math.floor((tier - 1) / 8) * 5);
    const strikes = tier >= 24 ? 2 : 3;
    const hints = tier >= 48 ? 1 : (tier >= 12 ? 2 : 3);
    const tableSize = 12;
    const mods = tier >= 16 ? { speedBonusSec: 8 } : {};
    const levelRand = mulberry32((num * 2654435761) >>> 0);
    let seed = Math.floor(levelRand() * 4294967296) >>> 0;
    if (!seed) seed = 1;
    let goalSets = goalBase;
    // Deterministic seed search: the same level number always lands on the
    // same seed/goal. Lower the goal if a long search cannot validate it.
    for (let attempt = 0; attempt < 120; attempt++) {
        if (dealSolvable(seed, tableSize, goalSets)) {
            return { id: num, name: `Endless ${tier}`, seed, goalSets, timeLimitSec, strikes, tableSize, hints, mods, endless: true };
        }
        seed = (seed + 0x9e3779b9) >>> 0;
        if (attempt > 0 && attempt % 40 === 0 && goalSets > 8) goalSets--;
    }
    return { id: num, name: `Endless ${tier}`, seed, goalSets: 8, timeLimitSec, strikes, tableSize, hints, mods, endless: true };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(Number(n) || 1));
    if (num <= CAMPAIGN_LEVELS) return LEVEL_BY_ID[num] || LEVELS[0];
    if (!ENDLESS_CACHE.has(num)) ENDLESS_CACHE.set(num, generateEndlessLevel(num));
    return ENDLESS_CACHE.get(num);
}

/* ================= progress (versioned) ================= */
function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

function loadProgress() {
    for (const key of LEGACY_PROGRESS_KEYS) { try { localStorage.removeItem(key); } catch (_) { /* ignore */ } }
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
        if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.min(100000, Math.floor(Number(raw.unlocked) || 1))),
            bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
            seenHelp: !!raw.seenHelp,
        };
    } catch (_) {
        return freshProgress();
    }
}

function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA, unlocked: p.unlocked, bestScore: p.bestScore, seenHelp: p.seenHelp,
        }));
    } catch (_) { /* ignore */ }
}

/* ================= card rendering ================= */
const COLORS = ["#dc2626", "#16a34a", "#7c3aed"];
const SHAPE_NAMES = ["diamond", "oval", "squiggle"];
const COLOR_NAMES = ["red", "green", "purple"];
const SHADE_NAMES = ["solid", "striped", "outline"];
const SQUIGGLE_PATH =
    "M 7 4 C 15 0 21 4 19 10 C 17 16 7 18 5 24 C 3 30 7 36 15 36 " +
    "C 8 40 2 36 4 29 C 6 22 16 20 18 14 C 20 7 13 2 7 4 Z";

function shapeMarkup(shape, cx, cy, s, fill, stroke) {
    if (shape === 0) {
        const w = s * 0.66;
        return `<polygon points="${cx},${cy - s} ${cx + w},${cy} ${cx},${cy + s} ${cx - w},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`;
    }
    if (shape === 1) {
        return `<ellipse cx="${cx}" cy="${cy}" rx="${(s * 0.72).toFixed(2)}" ry="${s}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`;
    }
    const sc = s / 20;
    return `<g transform="translate(${(cx - 12 * sc).toFixed(2)} ${(cy - 20 * sc).toFixed(2)}) scale(${sc.toFixed(3)})">` +
        `<path d="${SQUIGGLE_PATH}" fill="${fill}" stroke="${stroke}" stroke-width="${(2.4 / sc).toFixed(2)}"/></g>`;
}

function cardSVG(card) {
    const shape = feature(card, 0);
    const color = COLORS[feature(card, 1)];
    const count = feature(card, 2) + 1;
    const shade = feature(card, 3);
    let defs = "";
    let fill = color;
    if (shade === 1) {
        const id = `tplStripe${card}`;
        defs = `<defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
            `<line x1="0" y1="0" x2="0" y2="5" stroke="${color}" stroke-width="2.2"/></pattern></defs>`;
        fill = `url(#${id})`;
    } else if (shade === 2) {
        fill = "none";
    }
    const slots = count === 1 ? [36] : count === 2 ? [23, 49] : [15, 36, 57];
    const size = count === 1 ? 27 : count === 2 ? 19 : 14;
    const shapes = slots.map((cx) => shapeMarkup(shape, cx, 48, size, fill, color)).join("");
    return `<svg viewBox="0 0 72 96" aria-hidden="true">${defs}${shapes}</svg>`;
}

function cardLabel(card) {
    const n = feature(card, 2) + 1;
    return `${n} ${SHADE_NAMES[feature(card, 3)]} ${COLOR_NAMES[feature(card, 1)]} ${SHAPE_NAMES[feature(card, 0)]}${n > 1 ? "s" : ""}`;
}

function formatTime(ms) {
    if (!Number.isFinite(ms)) return "\u221E";
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    return `${m}:${String(total % 60).padStart(2, "0")}`;
}

/* ================= mount ================= */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;

    let destroyed = false;
    let state = null;
    let helpOpen = false;
    let cheatsOpen = false;
    let paused = false;
    let resultDismissed = false;
    let tickHandle = null;
    let lastTick = 0;
    let toastTimer = null;
    let hintTimer = null;
    let shakeTimer = null;

    let progress = loadProgress();
    let levelNum = Math.max(1, Math.min(100000, progress.unlocked || 1));

    function blocked() {
        return paused || helpOpen || cheatsOpen;
    }

    function newGame(level) {
        const deck = shuffledDeck(level.seed);
        const tableSize = Math.max(9, Math.min(21, level.tableSize || 12));
        levelNum = level.id;
        return {
            gameId: (state?.gameId || 0) + 1,
            levelNum: level.id,
            level,
            deck,
            deckPtr: tableSize,
            table: deck.slice(0, tableSize),
            selected: [],
            score: 0,
            sets: 0,
            strikes: 0,
            hintsLeft: level.hints,
            playMs: 0,
            timeLeftMs: level.timeLimitSec > 0 ? level.timeLimitSec * 1000 : Infinity,
            lastSetMs: 0,
            phase: "playing",
            reason: "",
            hintCards: [],
            shakeCards: [],
        };
    }

    state = newGame(getLevel(levelNum));

    createGameShell(root, {
        prefix: "tpl",
        boardClass: "tpl-board",
        category: context.category || META.category,
        hud: {
            chips: [
                { key: "level", label: "LEVEL" },
                { key: "score", label: "SCORE" },
                { key: "strikes", label: "STRIKES" },
                { key: "time", label: "TIME" },
                { key: "sets", label: "SETS" },
            ],
            values: {
                level: state.levelNum,
                score: 0,
                strikes: "♥".repeat(state.level.strikes),
                time: formatTime(state.timeLeftMs),
                sets: `0/${state.level.goalSets}`,
            },
        },
        info: [
            { raw: `<span class="gui-chip">HINTS <b data-hud="hints">${state.hintsLeft}</b></span>` },
            { raw: `<span class="gui-chip">DECK <b data-hud="deck">${state.deck.length - state.deckPtr}</b></span>` },
            { raw: '<span class="gui-chip"><b data-hud="status">Find a set</b></span>' },
        ],
        controls: [
            { label: "No Set · Add 3", attrs: { "data-act": "noset" } },
            { label: "Hint", attrs: { "data-act": "hint" } },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const wrap = mk("div", { class: "tpl-wrap" }, board);
                mk("div", { class: "tpl-grid", "data-grid": "" }, wrap);
                mk("div", { class: "tpl-toast", "data-toast": "" }, wrap);
                return {};
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Goal", items: [
                        "Tap 3 cards that form a Set.",
                        "A Set needs every feature (shape, color, number, shading) to be all the same or all different across the 3 cards.",
                        "Clear the level's set goal before the timer or your strikes run out.",
                    ] },
                    { title: "Controls", items: [
                        "Tap a card to select it; tap it again to deselect.",
                        "No Set · Add 3: call it when no set is visible. Correct call: +5 points and 3 extra cards. Wrong call: a strike.",
                        "Hint: highlights a set for -5 points (limited per level).",
                        '<span class="gui-kbd">N</span> no set · <span class="gui-kbd">I</span> hint · <span class="gui-kbd">H</span> help · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
                    ] },
                    { title: "Strikes", items: [
                        "An invalid triple shakes the table and costs a strike.",
                        "Lose all strikes and the level ends - retry it from the result screen.",
                        "100 handcrafted campaign levels, then endless generated levels from 101+.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                cardActions: [
                    { key: "cheat", value: "time", label: "+30 seconds" },
                    { key: "cheat", value: "strike", label: "Clear a strike" },
                    { key: "cheat", value: "reveal", label: "Reveal a set" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            over: {
                title: '<span data-res-title>Level failed</span>',
                body: '<p class="tpl-result" data-res-sub></p><p class="tpl-result" data-res-goal></p>',
                closeLabel: "Close", closeAction: "close",
                note: "Press R to retry · N for next level",
                primary: "Next level", primaryAction: "next",
                actions: [
                    { label: "Retry", attrs: ' data-act="restart"' },
                ],
            },
        },
    });

    const $ = (sel) => root.querySelector(sel);
    const gridEl = $("[data-grid]");
    const toastEl = $("[data-toast]");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const resTitle = $("[data-res-title]");
    const resSub = $("[data-res-sub]");
    const resGoal = $("[data-res-goal]");
    const nextBtn = ov.over.querySelector('[data-ui-action="next"], [data-next]');
    const hud = {
        level: $('[data-hud="level"]'),
        score: $('[data-hud="score"]'),
        strikes: $('[data-hud="strikes"]'),
        time: $('[data-hud="time"]'),
        sets: $('[data-hud="sets"]'),
        hints: $('[data-hud="hints"]'),
        deck: $('[data-hud="deck"]'),
        status: $('[data-hud="status"]'),
    };

    if (!progress.seenHelp) {
        helpOpen = true;
        progress.seenHelp = true;
        saveProgress(progress);
    }

    /* ---------- toasts ---------- */
    function toast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add("on");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toastEl.classList.remove("on"); }, 1700);
    }

    /* ---------- rendering ---------- */
    function renderGrid() {
        if (!gridEl || !state) return;
        const playing = state.phase === "playing";
        gridEl.innerHTML = "";
        state.table.forEach((card, i) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tpl-card"
                + (state.selected.includes(i) ? " sel" : "")
                + (state.hintCards.includes(card) ? " hint" : "")
                + (state.shakeCards.includes(card) ? " bad" : "");
            btn.dataset.idx = String(i);
            btn.dataset.card = String(card);
            btn.disabled = !playing || blocked();
            btn.setAttribute("aria-label", cardLabel(card));
            btn.innerHTML = cardSVG(card);
            gridEl.appendChild(btn);
        });
    }

    function updateTime() {
        if (hud.time && state) hud.time.textContent = formatTime(state.timeLeftMs);
    }

    function hearts(used, allowed) {
        const total = Math.max(0, allowed);
        const lost = Math.min(total, used);
        return "♥".repeat(total - lost) + "♡".repeat(lost);
    }

    function renderHud() {
        if (!state) return;
        if (hud.level) hud.level.textContent = String(state.levelNum);
        if (hud.score) hud.score.textContent = String(state.score);
        if (hud.strikes) hud.strikes.textContent = hearts(state.strikes, state.level.strikes);
        if (hud.sets) hud.sets.textContent = `${state.sets}/${state.level.goalSets}`;
        if (hud.hints) hud.hints.textContent = String(state.hintsLeft);
        if (hud.deck) hud.deck.textContent = String(Math.max(0, state.deck.length - state.deckPtr));
        if (hud.status) {
            hud.status.textContent = state.phase !== "playing"
                ? (state.phase === "won" ? "Level clear" : "Level failed")
                : state.selected.length
                    ? `Select ${3 - state.selected.length} more`
                    : "Find a set";
        }
        updateTime();
    }

    function renderResult() {
        if (!state || state.phase === "playing") return;
        const won = state.phase === "won";
        const lvl = state.level;
        if (resTitle) resTitle.textContent = won
            ? (state.levelNum === CAMPAIGN_LEVELS ? "Campaign complete!" : `Level ${state.levelNum} clear!`)
            : "Level failed";
        if (resSub) resSub.textContent = `Score ${state.score} · ${state.sets}/${lvl.goalSets} sets · ${state.strikes}/${lvl.strikes} strikes`;
        if (resGoal) resGoal.textContent = won
            ? (state.levelNum === CAMPAIGN_LEVELS
                ? "All 100 handcrafted levels cleared. Endless mode continues from level 101+."
                : (state.levelNum >= CAMPAIGN_LEVELS ? `Endless level cleared. Next: ${state.levelNum + 1}.` : `Goal reached. Next level unlocked.`))
            : (state.reason || "Try again.");
        if (nextBtn) {
            nextBtn.hidden = !won;
            nextBtn.textContent = state.levelNum === CAMPAIGN_LEVELS ? "Start Endless" : "Next level";
        }
    }

    function syncOverlays() {
        const resultOpen = Boolean(state && state.phase !== "playing") && !resultDismissed;
        if (ov.over) ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        if (ov.pause) ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        if (ov.cheat) ov.cheat.hidden = !cheatsOpen || helpOpen;
        if (ov.help) ov.help.hidden = !helpOpen;
        const pauseBtn = root.querySelector("[data-pause]");
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        }
    }

    function render() {
        if (destroyed || !state) return;
        renderGrid();
        renderHud();
        renderResult();
        syncOverlays();
    }

    /* ---------- level flow ---------- */
    function startLevel(id) {
        clearTimeout(toastTimer); toastTimer = null;
        clearTimeout(hintTimer); hintTimer = null;
        clearTimeout(shakeTimer); shakeTimer = null;
        paused = false;
        helpOpen = false;
        cheatsOpen = false;
        resultDismissed = false;
        state = newGame(getLevel(id));
        lastTick = performance.now();
        render();
        try { root.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }

    function endLevel(phase, reason) {
        if (!state || state.phase !== "playing") return;
        state.phase = phase;
        state.reason = reason;
        state.selected = [];
        state.hintCards = [];
        progress.bestScore = Math.max(progress.bestScore, state.score);
        if (phase === "won") progress.unlocked = Math.max(progress.unlocked, state.levelNum + 1);
        saveProgress(progress);
        resultDismissed = false;
        render();
    }

    function checkEnd() {
        if (!state || state.phase !== "playing") return;
        if (state.sets >= state.level.goalSets) { endLevel("won", "Goal reached!"); return; }
        if (state.strikes >= state.level.strikes) { endLevel("over", "All strikes used."); return; }
        if (state.deckPtr >= state.deck.length && !hasSet(state.table)) {
            endLevel("over", "The deck is empty and no sets are left.");
        }
    }

    /* ---------- gameplay ---------- */
    function selectCard(idx) {
        if (!state || state.phase !== "playing" || blocked()) return;
        if (idx < 0 || idx >= state.table.length) return;
        const pos = state.selected.indexOf(idx);
        if (pos >= 0) {
            state.selected.splice(pos, 1);
            renderGrid();
            renderHud();
            return;
        }
        state.hintCards = [];
        if (state.selected.length >= 3) state.selected = [];
        state.selected.push(idx);
        if (state.selected.length === 3) {
            const [a, b, c] = state.selected.map((i) => state.table[i]);
            if (isSet(a, b, c)) resolveSet(); else rejectSet();
        } else {
            renderGrid();
            renderHud();
        }
    }

    function resolveSet() {
        const drop = new Set(state.selected);
        state.selected = [];
        const windowSec = state.level.mods && state.level.mods.speedBonusSec !== undefined ? state.level.mods.speedBonusSec : 10;
        const bonus = state.playMs - state.lastSetMs <= windowSec * 1000 ? 5 : 0;
        state.lastSetMs = state.playMs;
        state.score += 10 + bonus;
        state.sets++;
        state.table = state.table.filter((_, i) => !drop.has(i));
        for (let d = 0; d < 3 && state.deckPtr < state.deck.length; d++) {
            state.table.push(state.deck[state.deckPtr++]);
        }
        toast(bonus ? `Set! +${10 + bonus} (speed)` : "Set! +10");
        checkEnd();
        render();
    }

    function rejectSet() {
        const bad = state.selected.map((i) => state.table[i]);
        state.selected = [];
        state.strikes++;
        state.shakeCards = bad;
        clearTimeout(shakeTimer);
        shakeTimer = setTimeout(() => {
            if (destroyed || !state) return;
            state.shakeCards = [];
            renderGrid();
        }, 450);
        toast("Not a set - strike!");
        checkEnd();
        render();
    }

    function callNoSet() {
        if (!state || state.phase !== "playing" || blocked()) return;
        if (hasSet(state.table)) {
            state.strikes++;
            toast("There is a set - strike!");
            checkEnd();
            render();
            return;
        }
        state.score += 5;
        if (state.deckPtr < state.deck.length && state.table.length < 21) {
            for (let d = 0; d < 3 && state.deckPtr < state.deck.length; d++) {
                state.table.push(state.deck[state.deckPtr++]);
            }
            toast("No set - 3 cards added (+5)");
        } else {
            toast("No set - deck empty (+5)");
        }
        checkEnd();
        render();
    }

    function useHint() {
        if (!state || state.phase !== "playing" || blocked()) return;
        if (state.hintsLeft <= 0) { toast("No hints left"); return; }
        const sets = findSets(state.table);
        if (!sets.length) { toast("No set here - use Add 3"); return; }
        state.hintsLeft--;
        state.score = Math.max(0, state.score - 5);
        state.hintCards = sets[0].map((i) => state.table[i]);
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => {
            if (destroyed || !state) return;
            state.hintCards = [];
            renderGrid();
        }, 3000);
        toast("Hint: -5 points");
        render();
    }

    function applyCheat(kind) {
        if (!state || state.phase !== "playing") return;
        if (kind === "time") {
            if (Number.isFinite(state.timeLeftMs)) state.timeLeftMs = Math.min(999000, state.timeLeftMs + 30000);
            toast("+30 seconds");
        } else if (kind === "strike") {
            state.strikes = Math.max(0, state.strikes - 1);
            toast("Strike cleared");
        } else if (kind === "reveal") {
            const sets = findSets(state.table);
            if (!sets.length) { toast("No set here"); }
            else { state.hintCards = sets[0].map((i) => state.table[i]); toast("Set revealed"); }
        }
        render();
    }

    function applyAction(action) {
        if (destroyed || !action) return;
        if (action.type === "restart") { startLevel(state ? state.levelNum : levelNum); return; }
        if (action.type === "next") {
            if (state && state.phase === "won") {
                const next = state.levelNum + 1;
                progress.unlocked = Math.max(progress.unlocked, next);
                saveProgress(progress);
                startLevel(next);
            }
            return;
        }
        if (action.type === "noset") { callNoSet(); return; }
        if (action.type === "hint") { useHint(); return; }
        if (action.type === "select") { selectCard(Number(action.index)); return; }
        if (action.type === "cheat") { applyCheat(action.kind); return; }
    }

    /* ---------- timer ---------- */
    function tick() {
        if (destroyed || !state || state.phase !== "playing") return;
        const now = performance.now();
        let dt = now - lastTick;
        lastTick = now;
        if (!Number.isFinite(dt) || dt < 0) dt = 0;
        if (dt > 500) dt = 500;
        if (!blocked()) {
            state.playMs += dt;
            if (Number.isFinite(state.timeLeftMs)) {
                state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);
                if (state.timeLeftMs <= 0) {
                    endLevel("over", "Time's up!");
                    return;
                }
            }
        }
        updateTime();
    }

    /* ---------- overlays ---------- */
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        if (next === helpOpen) return;
        helpOpen = next;
        if (helpOpen) { paused = false; cheatsOpen = false; }
        lastTick = performance.now();
        render();
    }

    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !cheatsOpen;
        if (next === cheatsOpen) return;
        cheatsOpen = next;
        if (cheatsOpen) { paused = false; helpOpen = false; }
        lastTick = performance.now();
        render();
    }

    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) { cheatsOpen = false; helpOpen = false; }
        lastTick = performance.now();
        render();
    }

    /* ---------- input ---------- */
    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { applyAction({ type: "restart" }); return; }
        if (t.closest("[data-next]")) { applyAction({ type: "next" }); return; }
        if (t.closest("[data-close]")) { resultDismissed = true; render(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "restart") applyAction({ type: "restart" });
            else if (a === "next") applyAction({ type: "next" });
            else if (a === "noset") applyAction({ type: "noset" });
            else if (a === "hint") applyAction({ type: "hint" });
            return;
        }
        const cheat = t.closest("[data-cheat]");
        if (cheat && !cheat.disabled && !paused && !helpOpen) {
            applyAction({ type: "cheat", kind: cheat.dataset.cheat });
            return;
        }
        const card = t.closest("[data-idx]");
        if (card && !card.disabled) selectCard(Number(card.dataset.idx));
    }

    function handleKey(e) {
        if (destroyed || e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = e.code;
        if (k === "KeyH" || e.key === "?") {
            e.preventDefault();
            if (!e.repeat) toggleHelp();
            return;
        }
        if (k === "KeyC") {
            e.preventDefault();
            if (!e.repeat && !helpOpen) toggleCheats();
            return;
        }
        if (k === "KeyP") {
            e.preventDefault();
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            return;
        }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (state && state.selected.length) { state.selected = []; renderGrid(); renderHud(); }
            return;
        }
        if (k === "KeyR") {
            e.preventDefault();
            if (!e.repeat && !helpOpen && !cheatsOpen) applyAction({ type: "restart" });
            return;
        }
        if (k === "KeyN") {
            e.preventDefault();
            if (e.repeat) return;
            if (state && state.phase === "won") applyAction({ type: "next" });
            else if (state && state.phase === "playing" && !blocked()) applyAction({ type: "noset" });
            return;
        }
        if (k === "KeyI") {
            e.preventDefault();
            if (!e.repeat && state && state.phase === "playing" && !blocked()) applyAction({ type: "hint" });
            return;
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", handleKey);
    tickHandle = setInterval(tick, 250);
    lastTick = performance.now();
    render();
    try { root.focus({ preventScroll: true }); } catch (_) { /* ignore */ }

    return {
        destroy() {
            removeGameStyle(META.id);
            destroyed = true;
            if (tickHandle) clearInterval(tickHandle);
            tickHandle = null;
            clearTimeout(toastTimer); toastTimer = null;
            clearTimeout(hintTimer); hintTimer = null;
            clearTimeout(shakeTimer); shakeTimer = null;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}

/* Test surface for the Node validation harness (not used by the UI). */
export const _test = {
    LEVELS, LEVEL_BY_ID, CAMPAIGN_LEVELS, PROGRESS_KEY, PROGRESS_SCHEMA,
    mulberry32, shuffledDeck, feature, thirdCard, isSet, findSets, hasSet,
    solveSeed, dealSolvable, generateEndlessLevel, getLevel,
};
