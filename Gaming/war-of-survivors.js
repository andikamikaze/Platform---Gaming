/*
  war-of-survivors.js
  - Hasil konversi ke template baru (export META + mount).
  - id META harus sama dengan nama file tanpa .js.
  - Setelah edit: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- war-of-survivors (.wos-) ---- */
.wos{--ok:var(--gui-green);--warn:var(--gui-amber);--bad:var(--gui-red);--acc:var(--gui-accent);--line:var(--gui-line);--soft:var(--gui-surface-soft);--ink:var(--gui-ink);--mut:var(--gui-muted)}
.wos-board[data-board]{position:relative;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.wos.game-fill>.wos-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.wos-board .gui-ov{align-items:start;padding-top:clamp(12px,3vh,28px)}
.wos-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.wos-sec{padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--gui-surface)}
.wos-step{margin-bottom:10px;font:700 9px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}
.wos-hud-note{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.wos-card{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--soft);cursor:pointer;min-width:0}
.wos-card:hover{border-color:var(--acc)}
.wos-card.sel{border-color:var(--acc);background:var(--gui-accent-soft)}
.wos-card.dead{opacity:.55;cursor:default}
.wos-cname{display:flex;align-items:center;justify-content:space-between;gap:6px;font:700 12px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink)}
.wos-cname b{font-weight:700}
.wos-trait{font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);text-transform:uppercase;letter-spacing:.06em}
.wos-tags{display:flex;flex-wrap:wrap;gap:4px}
.wos-tag{display:inline-flex;align-items:center;padding:2px 6px;border:1px solid var(--line);border-radius:999px;font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);background:var(--gui-surface)}
.wos-tag.bad{color:var(--bad);border-color:color-mix(in srgb,var(--bad) 45%,var(--line))}
.wos-tag.warn{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 45%,var(--line))}
.wos-g{display:grid;grid-template-columns:32px 1fr 28px;align-items:center;gap:6px;font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-g .lbl{letter-spacing:.04em}
.wos-g .val{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink)}
.wos-track{height:5px;border-radius:3px;background:color-mix(in srgb,var(--line) 70%,transparent);overflow:hidden}
.wos-track i{display:block;height:100%;border-radius:3px}
.wos-act-pill{margin-top:2px;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--gui-surface);font:700 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);text-align:center}
.wos-scene{margin-bottom:10px;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#141a26}
.wos-scene svg{display:block;width:100%;height:auto}
.wos-fore,.wos-turn{padding:10px 12px;border:1px solid var(--line);border-radius:10px;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);margin-bottom:10px;background:var(--soft)}
.wos-fore.ok{border-color:color-mix(in srgb,var(--ok) 40%,var(--line));color:var(--ok)}
.wos-fore.bad{border-color:color-mix(in srgb,var(--bad) 40%,var(--line));color:var(--bad)}
.wos-turn b{color:var(--ink)}
.wos-acts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:8px}
.wos-act,.wos-zone,.wos-go{border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink);font:700 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer}
.wos-act{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:52px;padding:8px 4px;text-align:center}
.wos-act small,.wos-zone small{display:block;font:600 9px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut);font-weight:600}
.wos-act:hover:not(:disabled),.wos-zone:hover:not(:disabled),.wos-go:hover:not(:disabled){border-color:var(--acc)}
.wos-act.on,.wos-zone.on{border-color:var(--acc);background:var(--gui-accent-soft);color:var(--acc)}
.wos-act.on small,.wos-zone.on small{color:var(--acc)}
.wos-act:disabled,.wos-zone:disabled,.wos-go:disabled{opacity:.45;cursor:not-allowed}
.wos-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:10px}
.wos-zone{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:8px 10px;text-align:left}
.wos-zone span{display:block}
.wos-go{width:100%;min-height:44px;padding:10px 14px;background:var(--acc);border-color:var(--acc);color:var(--gui-on-primary);font-size:11px;letter-spacing:.04em}
.wos-go:hover:not(:disabled){opacity:.92;color:var(--gui-on-primary)}
.wos-report{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:4px}
.wos-report li{padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);font:600 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-check{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.wos-check li{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);font:600 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--mut)}
.wos-check li.done{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 30%,var(--line))}
.wos-check .mk{flex:none;width:16px;font-weight:700}
.wos-status{gap:8px}
.wos-status-dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 18%,transparent);flex:none}
.wos-seed{display:flex;gap:8px;align-items:center;width:100%}
.wos-seed input{flex:1;min-width:0;min-height:38px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--gui-surface);color:var(--ink);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
.wos-vpad{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:8px 0 0;width:100%}
.wos-vpad button{min-height:44px;border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink);font:700 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation}
.wos-vpad button:hover:not(:disabled){border-color:var(--acc)}
.wos-vpad button:disabled{opacity:.45;cursor:not-allowed}
.wos-vpad .end{background:var(--acc);border-color:var(--acc);color:var(--gui-on-primary)}
@media(max-width:860px){.wos-cards{grid-template-columns:1fr}.wos-acts{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){.wos-board .gui-ov{padding-top:8px}.wos-scroll{padding:10px;gap:8px}.wos-sec{padding:10px}.wos-acts{grid-template-columns:repeat(2,minmax(0,1fr))}.wos-zones{grid-template-columns:1fr}.wos-seed{flex-direction:column;align-items:stretch}}
`;


export const META = {
    id: "war-of-survivors",
    name: "War of Survivors",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Give each survivor one simple action per day, then end the day. 100 handcrafted campaign scenarios, then endless raids from 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 24l8-8 7 6 6-11 9 10 6-4"/><path d="M10 24v18h28V24"/><path d="M24 42v-9h6v9"/><path d="M16 42v-6"/><path d="M16 30c-2 2.6-2 4.8 0 6.3 2-1.5 2-3.7 0-6.3z"/></svg>',
    bg: ["#94a3b8", "#334155"],
    bestKey: "warOfSurvivorsBest",
};

/* ================= pure rules layer (seeded, testable) ================= */

const CAP = 30;
const BOARD_COST = 4;      // wood per board
const BOARD_DEF = 12;      // defense per board
const MAX_BOARDS = 3;
const HUNGER_DAY = 34;     // hunger gained each dawn
const EAT_AT = 35;         // auto-eat threshold at dawn
const EAT_BASE = 45;       // hunger removed by one food
const EAT_CHEF = 60;       // Marko gets more from a meal
const EXH = 80;            // exhausted threshold
const EXH_DRAIN = 8;       // hp lost per dawn while exhausted
const HEAL_AMT = 35;
const FAT = { rest: -55, scavenge: 35, guard: 25, board: 20, heal: 10 };
const ACTS = ["rest", "scavenge", "guard", "board", "heal"];
const ACT_META = {
    rest: { label: "Rest", icon: "😴", hint: "fatigue -55" },
    scavenge: { label: "Scavenge", icon: "🎒", hint: "loot, some risk" },
    guard: { label: "Guard", icon: "🛡", hint: "defend tonight" },
    board: { label: "Board Up", icon: "🔨", hint: "4 wood, +12 def" },
    heal: { label: "Heal", icon: "💊", hint: "1 med, +35 hp" },
};
const ZONES = {
    ruins: { label: "Ruins", risk: 0.10, hint: "wood + a little food", loot: [{ res: "wood", min: 2, max: 4, w: 1 }, { res: "food", min: 0, max: 1, w: 0.7 }] },
    market: { label: "Market", risk: 0.30, hint: "food + some meds", loot: [{ res: "food", min: 2, max: 4, w: 1 }, { res: "meds", min: 0, max: 1, w: 0.5 }] },
    clinic: { label: "Clinic", risk: 0.50, hint: "meds + scraps", loot: [{ res: "meds", min: 1, max: 2, w: 1 }, { res: "food", min: 0, max: 1, w: 0.7 }, { res: "wood", min: 0, max: 1, w: 0.4 }] },
};
const ZONE_ORDER = ["ruins", "market", "clinic"];
const AREAS = ["Grey District", "Old Town", "Riverside", "Northgate", "Cinder Row"];
const SURVIVORS = [
    { id: "marko", name: "Marko", trait: "Chef", traitText: "meals restore +15 more hunger" },
    { id: "katia", name: "Katia", trait: "Careful", traitText: "+50% loot, -10% risk" },
    { id: "boris", name: "Boris", trait: "Tough", traitText: "-30% injuries, strong guard" },
];

/* ================= campaign: 100 handcrafted levels + 101+ endless ================= */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "warOfSurvivorsCampaign_v1";
const PROGRESS_SCHEMA = 1;
const LEGACY_KEYS = ["warOfSurvivorsBest", "warOfSurvivorsProgress", "war-of-survivors-progress"];

/*
 * LEVELS shape (simulation campaign, per GAME_LEVEL_AUDIT.md):
 * { id, name, seed, days, start:{food,wood,meds}, raids:{[day]:strength}, boost, target:{survive,minAlive,score} }
 * - kondisi awal: start supplies
 * - event script: raids schedule + boosted zone
 * - target KPI: survive to ceasefire, keep minAlive survivors, reach score
 * - batas waktu/hari: days
 * Deterministic: seed drives party stats + loot rolls. Static data in this file (no external files).
 */
const LEVELS = [
  { id: 1, name: "Grey District", seed: 2667021919, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { 6: 25 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 17 } },
  { id: 2, name: "Old Town", seed: 1018039436, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { 6: 26 }, boost: "market", target: { survive: true, minAlive: 1, score: 19 } },
  { id: 3, name: "Riverside", seed: 3664155389, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { 6: 27 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 21 } },
  { id: 4, name: "Northgate", seed: 2015172906, days: 6, start: { food: 10, wood: 12, meds: 3 }, raids: { 6: 28 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 23 } },
  { id: 5, name: "Cinder Row", seed: 399875995, days: 7, start: { food: 10, wood: 11, meds: 3 }, raids: { 7: 29 }, boost: "market", target: { survive: true, minAlive: 1, score: 25 } },
  { id: 6, name: "Ash Market", seed: 3045860808, days: 7, start: { food: 9, wood: 11, meds: 3 }, raids: { 4: 21, 7: 34 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 27 } },
  { id: 7, name: "Harbor Yard", seed: 1397009465, days: 7, start: { food: 9, wood: 11, meds: 2 }, raids: { 4: 23, 7: 35 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 29 } },
  { id: 8, name: "Mill Block", seed: 4051382886, days: 7, start: { food: 9, wood: 11, meds: 2 }, raids: { 4: 25, 7: 36 }, boost: "market", target: { survive: true, minAlive: 1, score: 31 } },
  { id: 9, name: "Chapel Hill", seed: 2402531543, days: 8, start: { food: 9, wood: 10, meds: 2 }, raids: { 5: 27, 8: 37 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 33 } },
  { id: 10, name: "Iron Bridge", seed: 787103492, days: 8, start: { food: 9, wood: 10, meds: 2 }, raids: { 5: 24, 8: 39 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 35 } },
  { id: 11, name: "Grey District", seed: 3433219445, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { 4: 30, 7: 44 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 52 } },
  { id: 12, name: "Old Town", seed: 1784236962, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { 4: 32, 7: 45 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 54 } },
  { id: 13, name: "Riverside", seed: 135385619, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { 4: 34, 7: 46 }, boost: "market", target: { survive: true, minAlive: 1, score: 56 } },
  { id: 14, name: "Northgate", seed: 2814924864, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { 4: 36, 7: 47 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 58 } },
  { id: 15, name: "Cinder Row", seed: 1166073521, days: 7, start: { food: 9, wood: 10, meds: 2 }, raids: { 4: 33, 7: 48 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 60 } },
  { id: 16, name: "Ash Market", seed: 3820446974, days: 8, start: { food: 9, wood: 9, meds: 2 }, raids: { 5: 35, 8: 49 }, boost: "market", target: { survive: true, minAlive: 1, score: 62 } },
  { id: 17, name: "Harbor Yard", seed: 2171595567, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 37, 8: 50 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 64 } },
  { id: 18, name: "Mill Block", seed: 522613148, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 39, 8: 51 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 66 } },
  { id: 19, name: "Chapel Hill", seed: 3202283469, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 4: 41, 6: 45, 8: 56 }, boost: "market", target: { survive: true, minAlive: 2, score: 68 } },
  { id: 20, name: "Iron Bridge", seed: 1553301050, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 4: 38, 6: 42, 8: 58 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 70 } },
  { id: 21, name: "Grey District", seed: 4199285867, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { 5: 40, 7: 44, 9: 59 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 72 } },
  { id: 22, name: "Old Town", seed: 2550434520, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { 5: 42, 7: 46, 9: 60 }, boost: "market", target: { survive: true, minAlive: 2, score: 74 } },
  { id: 23, name: "Riverside", seed: 909840649, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 44, 7: 48, 9: 61 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 76 } },
  { id: 24, name: "Northgate", seed: 3589511030, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 46, 7: 50, 9: 62 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 78 } },
  { id: 25, name: "Cinder Row", seed: 1940528551, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 43, 7: 47, 9: 63 }, boost: "market", target: { survive: true, minAlive: 2, score: 80 } },
  { id: 26, name: "Ash Market", seed: 291677204, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 45, 8: 60 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 76 } },
  { id: 27, name: "Harbor Yard", seed: 2937662021, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 47, 8: 61 }, boost: "market", target: { survive: true, minAlive: 1, score: 77 } },
  { id: 28, name: "Mill Block", seed: 1322365106, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 49, 8: 62 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 78 } },
  { id: 29, name: "Chapel Hill", seed: 3968349923, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 51, 8: 63 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 79 } },
  { id: 30, name: "Iron Bridge", seed: 2319498576, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 48, 8: 65 }, boost: "market", target: { survive: true, minAlive: 1, score: 80 } },
  { id: 31, name: "Grey District", seed: 678904705, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 49, 8: 65 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 81 } },
  { id: 32, name: "Old Town", seed: 3325020622, days: 8, start: { food: 8, wood: 9, meds: 2 }, raids: { 4: 51, 6: 55, 8: 70 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 82 } },
  { id: 33, name: "Riverside", seed: 1709592639, days: 9, start: { food: 8, wood: 9, meds: 2 }, raids: { 5: 53, 7: 57, 9: 71 }, boost: "market", target: { survive: true, minAlive: 1, score: 83 } },
  { id: 34, name: "Northgate", seed: 60741228, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { 5: 55, 7: 59, 9: 72 }, boost: "clinic", target: { survive: true, minAlive: 1, score: 84 } },
  { id: 35, name: "Cinder Row", seed: 2706726109, days: 9, start: { food: 8, wood: 8, meds: 2 }, raids: { 5: 52, 7: 56, 9: 73 }, boost: "ruins", target: { survive: true, minAlive: 1, score: 85 } },
  { id: 36, name: "Ash Market", seed: 1057874698, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 53, 7: 57, 9: 73 }, boost: "market", target: { survive: true, minAlive: 2, score: 86 } },
  { id: 37, name: "Harbor Yard", seed: 3737414011, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 55, 7: 59, 9: 74 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 87 } },
  { id: 38, name: "Mill Block", seed: 2096951208, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 3: 57, 5: 61, 7: 65, 9: 79 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 88 } },
  { id: 39, name: "Chapel Hill", seed: 447968793, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 3: 59, 5: 63, 7: 67, 9: 80 }, boost: "market", target: { survive: true, minAlive: 2, score: 89 } },
  { id: 40, name: "Iron Bridge", seed: 3094084678, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { 4: 56, 6: 60, 8: 64, 10: 82 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 90 } },
  { id: 41, name: "Grey District", seed: 1445102263, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { 4: 57, 6: 61, 8: 65, 10: 82 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 91 } },
  { id: 42, name: "Old Town", seed: 4124641508, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { 4: 59, 6: 63, 8: 67, 10: 83 }, boost: "market", target: { survive: true, minAlive: 2, score: 92 } },
  { id: 43, name: "Riverside", seed: 2475790165, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { 4: 61, 6: 65, 8: 69, 10: 84 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 93 } },
  { id: 44, name: "Northgate", seed: 826807682, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { 2: 63, 4: 67, 6: 71, 8: 75, 10: 89 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 94 } },
  { id: 45, name: "Cinder Row", seed: 3472923635, days: 10, start: { food: 7, wood: 7, meds: 2 }, raids: { 2: 60, 4: 64, 6: 68, 8: 72, 10: 90 }, boost: "market", target: { survive: true, minAlive: 2, score: 95 } },
  { id: 46, name: "Ash Market", seed: 1832329760, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 2: 61, 4: 65, 6: 69, 8: 73, 10: 90 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 96 } },
  { id: 47, name: "Harbor Yard", seed: 217032849, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 3: 63, 5: 67, 7: 71, 9: 75, 11: 91 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 97 } },
  { id: 48, name: "Mill Block", seed: 2863017694, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 3: 65, 5: 69, 7: 73, 9: 77, 11: 92 }, boost: "market", target: { survive: true, minAlive: 2, score: 98 } },
  { id: 49, name: "Chapel Hill", seed: 1214166287, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 3: 67, 5: 71, 7: 75, 9: 79, 11: 93 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 99 } },
  { id: 50, name: "Iron Bridge", seed: 3860151164, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { 2: 64, 4: 68, 6: 72, 8: 76, 10: 80, 11: 99 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 100 } },
  { id: 51, name: "Grey District", seed: 2244854189, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 41, 7: 45, 9: 63 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 130 } },
  { id: 52, name: "Old Town", seed: 595871770, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { 5: 43, 7: 47, 9: 64 }, boost: "market", target: { survive: true, minAlive: 2, score: 131 } },
  { id: 53, name: "Riverside", seed: 3250376267, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { 5: 45, 7: 49, 9: 65 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 132 } },
  { id: 54, name: "Northgate", seed: 1601393848, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 46, 7: 50, 9: 65 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 133 } },
  { id: 55, name: "Cinder Row", seed: 4247509737, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { 5: 43, 7: 47, 9: 66 }, boost: "market", target: { survive: true, minAlive: 2, score: 134 } },
  { id: 56, name: "Ash Market", seed: 2632081750, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { 5: 45, 7: 49, 9: 67 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 134 } },
  { id: 57, name: "Harbor Yard", seed: 983230343, days: 9, start: { food: 7, wood: 8, meds: 2 }, raids: { 5: 46, 7: 50, 9: 67 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 135 } },
  { id: 58, name: "Mill Block", seed: 3629215220, days: 9, start: { food: 7, wood: 8, meds: 1 }, raids: { 5: 48, 7: 52, 9: 68 }, boost: "market", target: { survive: true, minAlive: 2, score: 136 } },
  { id: 59, name: "Chapel Hill", seed: 1980363813, days: 10, start: { food: 7, wood: 8, meds: 1 }, raids: { 4: 50, 7: 54, 10: 69 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 137 } },
  { id: 60, name: "Iron Bridge", seed: 364935826, days: 10, start: { food: 7, wood: 8, meds: 2 }, raids: { 4: 47, 7: 51, 10: 71 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 138 } },
  { id: 61, name: "Grey District", seed: 3019309251, days: 10, start: { food: 7, wood: 7, meds: 1 }, raids: { 4: 48, 6: 52, 8: 56, 10: 75 }, boost: "market", target: { survive: true, minAlive: 2, score: 138 } },
  { id: 62, name: "Old Town", seed: 1370457904, days: 10, start: { food: 7, wood: 7, meds: 1 }, raids: { 4: 50, 6: 54, 8: 58, 10: 76 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 139 } },
  { id: 63, name: "Riverside", seed: 4016442721, days: 10, start: { food: 6, wood: 7, meds: 2 }, raids: { 4: 52, 6: 56, 8: 60, 10: 77 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 140 } },
  { id: 64, name: "Northgate", seed: 2367591342, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 53, 6: 57, 8: 61, 10: 77 }, boost: "market", target: { survive: true, minAlive: 2, score: 141 } },
  { id: 65, name: "Cinder Row", seed: 752163359, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 50, 6: 54, 8: 58, 10: 78 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 142 } },
  { id: 66, name: "Ash Market", seed: 3398279244, days: 10, start: { food: 6, wood: 7, meds: 2 }, raids: { 4: 52, 6: 56, 8: 60, 10: 79 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 142 } },
  { id: 67, name: "Harbor Yard", seed: 1749296829, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 5: 53, 7: 57, 9: 61, 11: 79 }, boost: "market", target: { survive: true, minAlive: 2, score: 143 } },
  { id: 68, name: "Mill Block", seed: 108834026, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 5: 55, 7: 59, 9: 63, 11: 80 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 144 } },
  { id: 69, name: "Chapel Hill", seed: 2754818907, days: 11, start: { food: 6, wood: 7, meds: 2 }, raids: { 5: 57, 7: 61, 9: 65, 11: 81 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 145 } },
  { id: 70, name: "Iron Bridge", seed: 1139521928, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 5: 54, 7: 58, 9: 62, 11: 83 }, boost: "market", target: { survive: true, minAlive: 2, score: 146 } },
  { id: 71, name: "Grey District", seed: 3785506809, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { 3: 55, 5: 59, 7: 63, 9: 67, 11: 87 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 146 } },
  { id: 72, name: "Old Town", seed: 2136655398, days: 11, start: { food: 6, wood: 6, meds: 2 }, raids: { 3: 57, 5: 61, 7: 65, 9: 69, 11: 88 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 147 } },
  { id: 73, name: "Riverside", seed: 487672983, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { 3: 59, 5: 63, 7: 67, 9: 71, 11: 89 }, boost: "market", target: { survive: true, minAlive: 2, score: 148 } },
  { id: 74, name: "Northgate", seed: 3167343300, days: 11, start: { food: 6, wood: 6, meds: 1 }, raids: { 3: 60, 5: 64, 7: 68, 9: 72, 11: 89 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 149 } },
  { id: 75, name: "Cinder Row", seed: 1518360885, days: 12, start: { food: 5, wood: 6, meds: 2 }, raids: { 4: 57, 6: 61, 8: 65, 10: 69, 12: 90 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 150 } },
  { id: 76, name: "Ash Market", seed: 4172865378, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 56, 7: 60, 10: 80 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 121 } },
  { id: 77, name: "Harbor Yard", seed: 2523882963, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 58, 7: 62, 10: 81 }, boost: "market", target: { survive: true, minAlive: 2, score: 122 } },
  { id: 78, name: "Mill Block", seed: 875031552, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 60, 7: 64, 10: 82 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 123 } },
  { id: 79, name: "Chapel Hill", seed: 3554570865, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 62, 7: 66, 10: 83 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 124 } },
  { id: 80, name: "Iron Bridge", seed: 1905719486, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 59, 7: 63, 10: 85 }, boost: "market", target: { survive: true, minAlive: 2, score: 126 } },
  { id: 81, name: "Grey District", seed: 256737007, days: 10, start: { food: 6, wood: 7, meds: 1 }, raids: { 4: 60, 7: 64, 10: 85 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 127 } },
  { id: 82, name: "Old Town", seed: 2902721884, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 5: 62, 7: 66, 9: 70, 11: 90 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 128 } },
  { id: 83, name: "Riverside", seed: 1262259085, days: 11, start: { food: 6, wood: 7, meds: 1 }, raids: { 5: 64, 7: 68, 9: 72, 11: 91 }, boost: "market", target: { survive: true, minAlive: 2, score: 129 } },
  { id: 84, name: "Northgate", seed: 3941798394, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 66, 7: 70, 9: 74, 11: 92 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 130 } },
  { id: 85, name: "Cinder Row", seed: 2292946987, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 63, 7: 67, 9: 71, 11: 93 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 132 } },
  { id: 86, name: "Ash Market", seed: 643964568, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 64, 7: 68, 9: 72, 11: 93 }, boost: "market", target: { survive: true, minAlive: 3, score: 133 } },
  { id: 87, name: "Harbor Yard", seed: 3290080457, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 66, 7: 70, 9: 74, 11: 94 }, boost: "clinic", target: { survive: true, minAlive: 3, score: 134 } },
  { id: 88, name: "Mill Block", seed: 1674652470, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 4: 68, 6: 72, 8: 76, 10: 80, 12: 99 }, boost: "ruins", target: { survive: true, minAlive: 3, score: 135 } },
  { id: 89, name: "Chapel Hill", seed: 25801063, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 4: 70, 6: 74, 8: 78, 10: 82, 12: 100 }, boost: "market", target: { survive: true, minAlive: 3, score: 136 } },
  { id: 90, name: "Iron Bridge", seed: 2671785940, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 4: 67, 6: 71, 8: 75, 10: 79, 12: 102 }, boost: "clinic", target: { survive: true, minAlive: 3, score: 138 } },
  { id: 91, name: "Grey District", seed: 1031323141, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 70, 7: 74, 9: 78, 11: 100 }, boost: "market", target: { survive: true, minAlive: 2, score: 152 } },
  { id: 92, name: "Old Town", seed: 3677308018, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 72, 7: 76, 9: 80, 11: 101 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 154 } },
  { id: 93, name: "Riverside", seed: 2062011043, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 74, 7: 78, 9: 82, 11: 102 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 156 } },
  { id: 94, name: "Northgate", seed: 413028624, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 76, 7: 80, 9: 84, 11: 103 }, boost: "market", target: { survive: true, minAlive: 2, score: 158 } },
  { id: 95, name: "Cinder Row", seed: 3059144513, days: 11, start: { food: 5, wood: 6, meds: 1 }, raids: { 5: 74, 7: 78, 9: 82, 11: 105 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 160 } },
  { id: 96, name: "Ash Market", seed: 1410162062, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 6: 76, 8: 80, 10: 84, 12: 106 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 162 } },
  { id: 97, name: "Harbor Yard", seed: 4089832447, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 6: 78, 8: 82, 10: 86, 12: 107 }, boost: "market", target: { survive: true, minAlive: 2, score: 164 } },
  { id: 98, name: "Mill Block", seed: 2449238572, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 6: 80, 8: 84, 10: 88, 12: 108 }, boost: "clinic", target: { survive: true, minAlive: 2, score: 166 } },
  { id: 99, name: "Chapel Hill", seed: 800387229, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 6: 82, 8: 86, 10: 90, 12: 109 }, boost: "ruins", target: { survive: true, minAlive: 2, score: 168 } },
  { id: 100, name: "Iron Bridge", seed: 3446372042, days: 12, start: { food: 5, wood: 6, meds: 1 }, raids: { 6: 80, 8: 84, 10: 88, 12: 112 }, boost: "market", target: { survive: true, minAlive: 3, score: 170 } },
];
const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

function cloneLevel(l) { return JSON.parse(JSON.stringify(l)); }

function generateEndlessLevel(n) {
    const id = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
    const tier = id - CAMPAIGN_LEVELS;
    const seed = ((id * 2654435761) ^ 0xA11CE) >>> 0;
    const r = rng(seed);
    const days = Math.min(14, 9 + Math.floor(r() * 4) + Math.floor(Math.min(2, tier / 30))); // 9-14
    const start = {
        food: Math.max(4, 7 - Math.floor(tier / 40) + Math.floor(r() * 3)),
        wood: Math.max(5, 8 - Math.floor(tier / 35) + Math.floor(r() * 3)),
        meds: Math.max(1, 2 - Math.floor(tier / 60) + Math.floor(r() * 2)),
    };
    const raids = {};
    const nRaids = Math.max(2, Math.floor(days / 3) + (tier > 20 ? 1 : 0));
    let d = 2 + Math.floor(r() * 2);
    for (let i = 0; i < nRaids; i++) {
        if (d > days) break;
        raids[d] = 22 + Math.round(d * 3.8) + Math.floor(r() * 8) + Math.floor(tier * 0.6);
        d += 2 + Math.floor(r() * 2);
    }
    const finale = Math.max(raids[days] || 0, 30 + Math.round(days * 4) + Math.floor(tier * 0.8));
    raids[days] = finale;
    const boost = ZONE_ORDER[Math.floor(r() * 3)];
    const name = AREAS[Math.floor(r() * AREAS.length)];
    return {
        id, name, seed, days, start, raids, boost,
        target: { survive: true, minAlive: tier > 40 ? 2 : 1, score: 90 + tier * 2 },
        endless: true,
    };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return cloneLevel(LEVEL_BY_ID[num] || LEVELS[0]);
    return generateEndlessLevel(num);
}

function levelLabel(n) {
    const num = Math.max(1, Math.floor(n));
    return num > CAMPAIGN_LEVELS ? `Endless ${num - CAMPAIGN_LEVELS} (Lv ${num})` : `${num}/${CAMPAIGN_LEVELS}`;
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function loadProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) {}
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
            bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
            bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        };
    } catch (_) {
        return freshProgress();
    }
}
function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(Number(p.unlocked) || 1)),
            bestLevel: Math.max(0, Math.floor(Number(p.bestLevel) || 0)),
            bestScore: Math.max(0, Math.floor(Number(p.bestScore) || 0)),
        }));
    } catch (_) {}
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Deterministic mulberry32 generator. */
function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const h32 = (s, d, k) => (Math.imul(s, 2654435761) ^ Math.imul(d, 97) ^ k) >>> 0;

/* Random level: campaign length, start supplies, raid schedule, loot boost.
 * Kept as endless generator base (101+). For predefined 1-100 use LEVELS. */
function genLevel(seed) {
    const r = rng(seed);
    const days = 9 + Math.floor(r() * 4); // 9-12 days
    const start = {
        food: 5 + Math.floor(r() * 4),
        wood: 7 + Math.floor(r() * 5),
        meds: 1 + Math.floor(r() * 2),
    };
    const raids = {};
    const n = Math.max(2, Math.floor(days / 3));
    let d = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
        if (d > days) break;
        raids[d] = 18 + Math.round(d * 3.5) + Math.floor(r() * 7);
        d += 2 + Math.floor(r() * 2);
    }
    raids[days] = Math.max(raids[days] || 0, 22 + Math.round(days * 3.5)); // finale raid
    const boost = ZONE_ORDER[Math.floor(r() * 3)];
    const name = AREAS[Math.floor(r() * AREAS.length)];
    return { seed, days, start, raids, boost, name };
}

function makeParty(seed) {
    const r = rng(h32(seed, 0, 0xbeef));
    return SURVIVORS.map((s) => ({
        id: s.id, name: s.name, trait: s.trait, traitText: s.traitText,
        hp: 90 + Math.floor(r() * 11),
        hunger: 20 + Math.floor(r() * 16),
        fatigue: 15 + Math.floor(r() * 21),
        alive: true, deathDay: 0,
        action: { type: "rest", zone: null },
    }));
}

const raidOn = (level, day) => level.raids[day] || 0;
const guardPower = (p) => (p.trait === "Tough" ? 40 : 26) * (p.fatigue >= EXH ? 0.5 : 1);
const turnToken = (st) => st.seats[(st.day - 1) % st.seats.length];

function estimateDefense(st) {
    let def = st.security * BOARD_DEF;
    for (const p of st.party)
        if (p.alive && p.action.type === "guard") def += guardPower(p);
    return def;
}

function lootSalt(zone, pid) {
    return 10 + ZONE_ORDER.indexOf(zone) * 16 + pid.charCodeAt(0);
}
function rollLoot(st, p, r) {
    const zone = p.action.zone || "market";
    const z = ZONES[zone];
    const out = {};
    z.loot.forEach((e, i) => {
        if (r() >= e.w) return;
        const mx = e.max + (st.level.boost === zone && i === 0 ? 1 : 0);
        out[e.res] = (out[e.res] || 0) + e.min + Math.floor(r() * (mx - e.min + 1));
    });
    if (p.trait === "Careful") for (const k of Object.keys(out)) out[k] = Math.ceil(out[k] * 1.5);
    if (p.fatigue >= EXH) for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 0.5);
    return out;
}
function hurt(p, amt, day, god) {
    p.hp = clamp(p.hp - amt, god ? 1 : 0, 100);
    if (p.hp <= 0 && !god) { p.alive = false; p.deathDay = day; return true; }
    return false;
}

/* Resolve one full day. Pure: clones state, returns { next, report, gain }. */
function resolveDay(st, opts) {
    const god = !!(opts && opts.god);
    const next = JSON.parse(JSON.stringify(st));
    const day = next.day, seed = next.seed;
    const cmd = turnToken(next);
    const rep = [];
    let gain = 0;
    const scav = new Set();

    /* 1) day actions, in party order */
    for (const p of next.party) {
        if (!p.alive) continue;
        const t = p.action.type;
        if (t === "board") {
            if (next.security < MAX_BOARDS && next.inv.wood >= BOARD_COST) {
                next.inv.wood -= BOARD_COST; next.security++; gain += 6;
                rep.push("🔨 " + p.name + " boarded a window (+" + BOARD_DEF + " def).");
            } else {
                p.action = { type: "rest", zone: null };
                rep.push("😐 " + p.name + " could not board up and rested instead.");
            }
        } else if (t === "heal") {
            if (next.inv.meds >= 1) {
                next.inv.meds--; p.hp = clamp(p.hp + HEAL_AMT, 0, 100); gain += 7;
                rep.push("💊 " + p.name + " patched up (+" + HEAL_AMT + " hp).");
            } else {
                p.action = { type: "rest", zone: null };
                rep.push("😐 " + p.name + " had no meds and rested instead.");
            }
        } else if (t === "scavenge") {
            const zone = p.action.zone || "market";
            const rL = rng(h32(seed, day, lootSalt(zone, p.id)));
            let loot = rollLoot(next, p, rL);
            scav.add(p.id);
            const risk = Math.max(0, ZONES[zone].risk - (p.trait === "Careful" ? 0.1 : 0));
            if (rL() < risk) {
                let inj = 14 + Math.floor(rL() * 17);
                if (p.trait === "Tough") inj = Math.round(inj * 0.7);
                for (const k of Object.keys(loot)) loot[k] = Math.round(loot[k] * 0.5);
                const died = hurt(p, inj, day, god);
                rep.push("🩸 " + p.name + " was hurt at the " + ZONES[zone].label + " (-" + inj + " hp, half loot).");
                if (died) { rep.push("💀 " + p.name + " did not make it home."); loot = {}; }
            }
            const stored = [];
            for (const k of Object.keys(loot)) {
                if (loot[k] <= 0) continue;
                const before = next.inv[k];
                next.inv[k] = Math.min(CAP, before + loot[k]);
                const got = next.inv[k] - before;
                if (got > 0) { stored.push(got + " " + k); gain += got * 2; }
            }
            rep.push("🎒 " + p.name + " → " + ZONES[zone].label + ": " + (stored.join(", ") || "empty-handed") + ".");
        }
    }

    /* 2) raid tonight */
    const raid = raidOn(next.level, day);
    if (raid) {
        const guards = next.party.filter((p) => p.alive && !scav.has(p.id) && p.action.type === "guard");
        const defense = next.security * BOARD_DEF + guards.reduce((s, g) => s + guardPower(g), 0);
        const rR = rng(h32(seed, day, 77));
        if (defense >= raid) {
            gain += 15;
            rep.push("🛡 Raiders hit the house and were repelled (" + defense + " vs " + raid + ").");
        } else {
            const home = next.party.filter((p) => p.alive && !scav.has(p.id));
            const pct = home.length ? 25 + Math.floor(rR() * 16) : 40 + Math.floor(rR() * 16);
            for (const k of Object.keys(next.inv)) next.inv[k] -= Math.round((next.inv[k] * pct) / 100);
            next.security = Math.max(0, next.security - 1);
            let extra = "";
            if (home.length) {
                const v = home[Math.floor(rR() * home.length)];
                let inj = 12 + Math.floor(rR() * 11);
                if (v.trait === "Tough") inj = Math.round(inj * 0.7);
                const died = hurt(v, inj, day, god);
                extra = " " + v.name + " was hurt (-" + inj + " hp)." + (died ? " 💀 " + v.name + " died defending the house." : "");
            }
            rep.push("🔥 Raiders broke in (" + defense + " vs " + raid + "): -" + pct + "% supplies, boards torn." + extra);
        }
    } else {
        rep.push("🌙 A quiet night passed.");
    }

    /* 3) dawn: fatigue, hunger, auto-eat, attrition */
    let alive = next.party.filter((p) => p.alive);
    for (const p of alive) {
        p.fatigue = clamp(p.fatigue + (FAT[p.action.type] != null ? FAT[p.action.type] : -55), 0, 100);
        p.hunger = clamp(p.hunger + HUNGER_DAY, 0, 100);
    }
    let ate = 0;
    const eaters = alive.slice().sort((a, b) => b.hunger - a.hunger);
    for (const p of eaters) {
        if (p.hunger >= EAT_AT && next.inv.food > 0) {
            next.inv.food--; ate++;
            p.hunger = clamp(p.hunger - (p.trait === "Chef" ? EAT_CHEF : EAT_BASE), 0, 100);
        }
    }
    if (ate) rep.push("🍽 The team ate " + ate + " food at dawn.");
    for (const p of alive) {
        if (p.hunger >= 100) { if (hurt(p, 20, day, god)) rep.push("💀 " + p.name + " starved."); else rep.push("⚠ " + p.name + " is starving (-20 hp)."); }
        else if (p.hunger >= 80) { if (hurt(p, 10, day, god)) rep.push("💀 " + p.name + " starved."); else rep.push("⚠ " + p.name + " is going hungry (-10 hp)."); }
        if (p.alive && p.fatigue >= EXH) {
            if (hurt(p, EXH_DRAIN, day, god)) rep.push("💀 " + p.name + " collapsed from exhaustion.");
            else rep.push("⚠ " + p.name + " is exhausted (-" + EXH_DRAIN + " hp).");
        }
    }
    alive = next.party.filter((p) => p.alive);
    next.day++;
    if (!alive.length) next.phase = "lost";
    else if (next.day > next.level.days) next.phase = "won";
    next.scores[cmd] = (next.scores[cmd] || 0) + gain;
    next.report = rep;
    return { next, report: rep, gain };
}

/* Reference policy — also used by the bot and by the solvability check. */
function planFor(st, r) {
    const plan = {};
    const alive = st.party.filter((p) => p.alive);
    const raid = raidOn(st.level, st.day);
    const soon = raidOn(st.level, st.day) || raidOn(st.level, st.day + 1) ? 1 : 0;
    let meds = st.inv.meds, wood = st.inv.wood, boards = st.security;
    const guards = [];
    const wounded = alive.some((p) => p.hp < 60);
    const pickZone = () => {
        if (st.inv.food < alive.length * 2) return "market";
        if (wounded && st.inv.meds < 1) return "clinic";
        if (st.inv.wood < BOARD_COST) return "ruins";
        const v = r();
        return v < 0.5 ? "market" : v < 0.8 ? "ruins" : "clinic";
    };
    alive.forEach((p, i) => {
        let a;
        if (p.hp <= 40 && meds > 0) { meds--; a = { type: "heal", zone: null }; }
        else if (p.fatigue >= 72) a = { type: "rest", zone: null };
        else if (soon && boards < MAX_BOARDS && wood >= BOARD_COST + 2 && p.trait !== "Tough") { wood -= BOARD_COST; boards++; a = { type: "board", zone: null }; }
        else if (raid && !guards.length && (p.trait === "Tough" || alive.length <= 2 || i === alive.length - 1)) { guards.push(p); a = { type: "guard", zone: null }; }
        else if (p.fatigue >= 55) a = { type: "rest", zone: null };
        else a = { type: "scavenge", zone: pickZone() };
        plan[p.id] = a;
    });
    const defense = () => boards * BOARD_DEF + guards.reduce((s, g) => s + guardPower(g), 0);
    if (raid && defense() < raid) {
        const c = alive.filter((p) => plan[p.id].type === "scavenge" || plan[p.id].type === "rest").sort((a, b) => guardPower(b) - guardPower(a));
        if (c.length) { plan[c[0].id] = { type: "guard", zone: null }; guards.push(c[0]); }
    }
    if (raid && defense() < raid && boards < MAX_BOARDS && st.inv.wood >= BOARD_COST) {
        const c = alive.find((p) => plan[p.id].type === "scavenge");
        if (c) { plan[c.id] = { type: "board", zone: null }; boards++; }
    }
    if (st.inv.food < alive.length * 1.5 && !Object.values(plan).some((a) => a.type === "scavenge")) {
        const c = alive.filter((p) => plan[p.id].type !== "heal").sort((a, b) => a.fatigue - b.fatigue);
        if (c.length) plan[c[0].id] = { type: "scavenge", zone: "market" };
    }
    return plan;
}

function stateFor(level, seats, levelNum) {
    const scores = {};
    seats.forEach((s) => (scores[s] = 0));
    return {
        v: 2, seed: level.seed, level, levelNum: Math.max(1, Math.floor(levelNum || level.id || 1)),
        day: 1, phase: "play",
        party: makeParty(level.seed),
        inv: { food: level.start.food, wood: level.start.wood, meds: level.start.meds },
        security: 0, seats: seats.slice(), scores,
        cheats: { god: false, used: false },
        report: [], log: [],
    };
}
function applyPlan(st, plan) {
    for (const p of st.party)
        if (p.alive && plan[p.id]) p.action = { type: plan[p.id].type, zone: plan[p.id].zone || null };
    return st;
}
function simPolicy(level, attempt) {
    let st = stateFor(level, ["human"], level.id || 1);
    const r = rng(h32(level.seed, attempt, 13));
    while (st.phase === "play") {
        st = applyPlan(st, planFor(st, r));
        st = resolveDay(st).next;
    }
    return st;
}
/* A level is accepted only if the reference policy can beat it. */
function verifyLevel(level) {
    for (let a = 0; a < 6; a++) if (simPolicy(level, a).phase === "won") return true;
    return false;
}
function newGame(levelNum, seats) {
    const num = Math.max(1, Math.floor(levelNum || 1));
    const level = getLevel(num);
    // Safety bump on a clone (predefined LEVELS remain static/deterministic).
    let bumps = 0;
    while (!verifyLevel(level) && bumps < 4) {
        bumps++;
        level.start.food += 2; level.start.wood += 2; level.start.meds += 1;
        if (level.raids[level.days]) level.raids[level.days] -= 3;
    }
    level.verified = true;
    return stateFor(level, seats, num);
}

/* ================= mount: UI + modes + input ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"war-of-survivors"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    let destroyed = false;
    let selected = "marko";
    let lastZone = "market";
    let progress = loadProgress();
    const ui = { help: true, cheat: false, vpad: false, paused: false };

    const myTurn = () => !!state && state.phase === "play";
    const living = () => (state ? state.party.filter((p) => p.alive) : []);
    const blocked = () => ui.paused || ui.help || ui.cheat;
    const currentLevelNum = () => (state ? state.levelNum : (progress.unlocked || 1));

    /* ---------- skeleton ---------- */
    createGameShell(root, {
      prefix: "wos",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best", "target"] },
      info: [
        { raw: '<span class="gui-chip wos-status"><i class="wos-status-dot"></i><span data-hud="status">Ready</span></span>' },
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1/100</b></span>' },
        { raw: '<span class="gui-chip">SUP <b data-hud="supplies">Food 0 · Wood 0 · Meds 0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="defchip">DEF <b data-hud="def">0</b> (<span data-hud="boards">0/3</span>)</span>' },
        { raw: '<span class="gui-chip">ALIVE <b data-hud="alive">3/3</b></span>' },
        { raw: '<span class="gui-chip" data-hud="scoreschip">SCORE <b data-hud="scores">0</b></span>' },
        { raw: '<span class="gui-chip">TARGET <b data-hud="target">-</b></span>' },
        { raw: '<span class="gui-chip" data-hud="bestchip">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="seedchip">AREA <b data-hud="area">—</b></span>' },
        { raw: '<span class="gui-chip cheat" data-hud="cheatflag" hidden>CHEATS</span>' },
      ],
      controls: [
        { label: "Pad", attrs: ' data-ui="vpad" data-vpadbtn aria-label="Toggle touch pad" title="Toggle touch pad"' },
        { label: "Restart", attrs: ' data-act="restart" data-new aria-label="Restart level" title="Restart level (R)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "wos-scroll", "data-scroll": "" }, board);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play", closeLabel: "Close", closeAction: "help-close",
          wide: true,
          sections: [
            { title: "Goal", paragraphs: [
              "Campaign mode: clear 100 handcrafted scenarios, then continue into endless generated scenarios from level 101+. Survive until the ceasefire at dawn after the last day. Each day is one turn: give every survivor one action, then press End Day. Everything resolves at once — scavenging, the night raid, and dawn (everyone automatically eats 1 food if hungry).",
            ] },
            { title: "Actions", items: [
              "<b>Rest</b>: fatigue -55. Exhausted survivors (80+) work at half effect and lose 8 hp each dawn.",
              "<b>Scavenge</b>: pick a zone: Ruins (safe, wood), Market (food), Clinic (meds, risky). Injuries cost hp and half the loot.",
              "<b>Guard</b>: adds 26 defense tonight (Boris 40). Raids are forecast — match their strength.",
              "<b>Board Up</b>: spends 4 wood for +12 permanent defense (max 3 boards). Breaches tear one board off.",
              "<b>Heal</b>: spends 1 med, +35 hp to self.",
            ] },
            { title: "Traits & losing", paragraphs: [
              "Marko's meals restore more hunger · Katia hauls +50% loot with -10% risk · Boris takes -30% injury and guards best.",
              "Hunger 80+ or exhaustion drains hp every dawn. At 0 hp a survivor falls. If everyone falls, the run ends.",
            ] },
            { title: "Tips", paragraphs: [
              "Watch the raid forecast and keep enough defense. Exhausted or starving survivors lose hp at dawn, so rest and keep food stocked.",
            ] },
            { title: "Keys", items: [
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">5</span> Rest / Scavenge / Guard / Board / Heal',
              '<span class="gui-kbd">Z</span> <span class="gui-kbd">X</span> <span class="gui-kbd">V</span> Ruins / Market / Clinic',
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> cycle survivor · right-click a card cycles its action',
              '<span class="gui-kbd">Enter</span> End Day',
              '<span class="gui-kbd">H</span> <span class="gui-kbd">C</span> <span class="gui-kbd">P</span> <span class="gui-kbd">R</span> <span class="gui-kbd">Esc</span> help · cheats · pause · restart · close overlays',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats", closeLabel: "Close", closeAction: "close-cheats",
          paragraphs: ["Using any cheat marks the run — best scores are not saved."],
          toggles: [
            { key: "cheat", value: "god", label: "God mode (no deaths)" },
          ],
          cardActions: [
            ["supply", "Max supplies (30 each)"], ["heal", "Full heal team"], ["feed", "Feed team (hunger 0)"],
            ["rest", "Rested team (fatigue 0)"], ["boards", "Max boards"], ["win", "Skip to ceasefire"],
          ].map(([value, label]) => ({ key: "cheat", value, label })),
          footHTML: '<div class="gui-foot"><label class="wos-seed"><input type="number" placeholder="Jump to level #..." data-seedinp><button class="gui-btn" type="button" data-cheat="seed">Load level</button></label></div>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        end: {
          title: '<span data-end-title></span>',
          body: '<p data-end-body></p><p data-end-verdict></p><p data-end-note></p>',
          actions: [
            { label: "Next level", attrs: ' data-act="next"' },
            { label: "Retry level", attrs: ' data-act="restart"' },
            { label: "Exit", attrs: " data-exit" },
          ],
        },
      },
      pad: { build() {} },
    });

    const appEl = root.querySelector(".game-app");
    const padHostEl = root.querySelector(".gui-pad");
    if (padHostEl) padHostEl.dataset.vpad = "";
    const pauseIconWrap = document.createElement("span");
    pauseIconWrap.dataset.pauseIcon = "";
    const pauseSvg = root.querySelector('[data-ui-action="pause"] svg');
    if (pauseSvg) { pauseSvg.before(pauseIconWrap); pauseIconWrap.append(pauseSvg); }
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-resume]").forEach((b) => { b.dataset.ui = "resume"; });
    root.querySelectorAll("[data-close-cheats]").forEach((b) => { b.dataset.ui = "closecheat"; });

    const board = root.querySelector("[data-scroll]");
    const vpadEl = root.querySelector("[data-vpad]");
    const hudRefs = {};
    root.querySelectorAll("[data-hud]").forEach((el) => { hudRefs[el.dataset.hud] = el; });

    /* ---------- small render helpers ---------- */
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    function gauge(lbl, v, color) {
        return `<span class="wos-g"><span class="lbl">${lbl}</span><span class="wos-track"><i style="width:${Math.round(v)}%;background:${color}"></i></span><span class="val">${Math.round(v)}</span></span>`;
    }
    function tagsOf(p) {
        if (!p.alive) return '<span class="wos-tag bad">Fallen</span>';
        const t = [];
        if (p.hp <= 40) t.push(["Wounded", "bad"]);
        if (p.hunger >= 80) t.push(["Starving", "bad"]);
        else if (p.hunger >= 55) t.push(["Hungry", "warn"]);
        if (p.fatigue >= EXH) t.push(["Exhausted", "bad"]);
        else if (p.fatigue >= 55) t.push(["Tired", "warn"]);
        if (!t.length) t.push(["Steady", ""]);
        return t.map(([x, c]) => `<span class="wos-tag ${c}">${x}</span>`).join("");
    }
    function actionText(p) {
        if (!p.alive) return "Fallen on day " + p.deathDay;
        const a = p.action;
        if (a.type === "scavenge") return "🎒 " + ZONES[a.zone || "market"].label;
        return ACT_META[a.type].icon + " " + ACT_META[a.type].label;
    }
    function sceneSVG(st) {
        const raid = raidOn(st.level, st.day);
        const sky = raid ? "#10141d" : "#141a26";
        const guards = living().filter((p) => p.action.type === "guard");
        const scavs = living().filter((p) => p.action.type === "scavenge");
        let s = `<svg viewBox="0 0 320 110" role="img" aria-label="Shelter at night">`;
        s += `<rect width="320" height="110" fill="${sky}"/>`;
        s += `<circle cx="290" cy="18" r="7" fill="#e8eaee"/><circle cx="287" cy="15" r="6" fill="${sky}"/>`;
        s += `<circle cx="40" cy="16" r="1" fill="#cbd5e1" opacity=".5"/><circle cx="120" cy="10" r="1" fill="#cbd5e1" opacity=".4"/><circle cx="210" cy="14" r="1" fill="#cbd5e1" opacity=".5"/>`;
        s += `<rect y="88" width="320" height="22" fill="#1b2230"/>`;
        s += `<rect x="70" y="46" width="180" height="42" fill="#232c3d" stroke="#3a465c" stroke-width="1.5"/>`;
        s += `<polyline points="62,50 110,26 160,40 205,22 258,50" fill="none" stroke="#4a5a74" stroke-width="3" stroke-linejoin="round"/>`;
        s += `<rect x="150" y="64" width="18" height="24" fill="#0d1118" stroke="#3a465c"/>`;
        for (const wx of [88, 214]) {
            s += `<rect x="${wx}" y="56" width="26" height="16" fill="${raid ? "#f59e0b" : "#7fb0ff"}" fill-opacity=".12" stroke="#3a465c"/>`;
            for (let i = 0; i < st.security; i++) s += `<rect x="${wx - 1}" y="${58 + i * 5}" width="28" height="3" rx="1" fill="#8a5a2b"/>`;
        }
        if (guards.length) s += `<circle cx="143" cy="84" r="3.5" fill="#7fb0ff"/><text x="143" y="79" font-size="7" text-anchor="middle" fill="#7fb0ff">guard</text>`;
        scavs.forEach((p, i) => {
            s += `<circle cx="${272 + i * 15}" cy="84" r="3.5" fill="#e8b45a"/><text x="${272 + i * 15}" y="79" font-size="7" text-anchor="middle" fill="#e8b45a">${(p.action.zone || "market")[0].toUpperCase()}</text>`;
        });
        if (raid) s += `<circle cx="18" cy="84" r="3.5" fill="#e46a6a"/><circle cx="30" cy="84" r="3.5" fill="#e46a6a"/><circle cx="42" cy="84" r="3.5" fill="#e46a6a"/><text x="30" y="79" font-size="7" text-anchor="middle" fill="#e46a6a">raid</text>`;
        return s + "</svg>";
    }
    function checklist(st) {
        const alive = living();
        const raid = raidOn(st.level, st.day);
        const def = estimateDefense(st);
        const items = [];
        if (raid) items.push({ done: def >= raid, text: `Tonight's raid ~${raid} vs your defense ${def}. ${def >= raid ? "You can hold." : "Add a Guard or Board Up!"}` });
        else items.push({ done: true, text: "Quiet night - a good time to scavenge." });
        const eaters = alive.filter((p) => p.hunger + HUNGER_DAY >= EAT_AT).length;
        items.push({ done: st.inv.food >= eaters, text: `Morning meals: ${st.inv.food} food for ${eaters} eaters.` });
        const tired = alive.filter((p) => p.fatigue >= EXH);
        if (tired.length) items.push({ done: tired.every((p) => p.action.type === "rest"), text: `Exhausted: ${tired.map((p) => p.name).join(", ")} - let them Rest.` });
        const hurtL = alive.filter((p) => p.hp <= 40);
        if (hurtL.length && st.inv.meds > 0) items.push({ done: hurtL.every((p) => p.action.type === "heal"), text: `Wounded: ${hurtL.map((p) => p.name).join(", ")} - Heal (1 med).` });
        if (!alive.some((p) => p.action.type === "scavenge") && st.inv.food < 8) items.push({ done: false, text: "Nobody is scavenging - supplies will run low." });
        return items.slice(0, 4);
    }

    /* ---------- board render ---------- */
    function buildBoard() {
        let h = "";
        if (!state) {
            h += `<div class="wos-sec"><div class="wos-step">Preparing</div><p class="wos-hud-note">Setting up the shelter...</p></div>`;
        } else {
            const st = state;
            const mine = myTurn();
            const raid = raidOn(st.level, st.day);
            const def = estimateDefense(st);
            let sel = st.party.find((p) => p.id === selected && p.alive) || living()[0] || null;
            if (sel) selected = sel.id;

            /* 01 — survivors */
            h += `<div class="wos-sec"><div class="wos-step">01 · Survivors — tap to select, right-click to cycle action</div><div class="wos-cards">`;
            for (const p of st.party) {
                h += `<div class="wos-card${p.alive ? "" : " dead"}${sel && p.id === sel.id ? " sel" : ""}" data-surv="${p.id}" title="${esc(p.traitText)}">
          <div class="wos-cname"><b>${p.name}</b><span class="wos-trait">${p.trait}</span></div>
          <div class="wos-tags">${tagsOf(p)}</div>
          ${gauge("HP", p.hp, "var(--ok)")}
          ${gauge("HUN", p.hunger, "var(--bad)")}
          ${gauge("FAT", p.fatigue, "var(--warn)")}
          <div class="wos-act-pill">${actionText(p)}</div>
        </div>`;
            }
            h += `</div></div>`;

            /* 02 — gameplay */
            h += `<div class="wos-sec"><div class="wos-step">02 · Today — one action per survivor, then end the day</div>`;
            h += `<div class="wos-scene">${sceneSVG(st)}</div>`;
            h += raid
                ? `<div class="wos-fore ${def >= raid ? "ok" : "bad"}">🌙 Raid expected tonight (~${raid}) · your defense ${def} ${def >= raid ? "— you can hold the line." : "— too weak! Guard or Board Up."}</div>`
                : `<div class="wos-fore ok">🌙 Quiet night forecast — safe to send everyone out.</div>`;
            if (st.phase === "play") {
                h += `<div class="wos-turn"><b>Your command.</b> Assigning <b>${sel ? sel.name : ""}</b> — pick an action below.</div>`;
            }
            if (sel) {
                h += `<div class="wos-acts">`;
                ACTS.forEach((a, i) => {
                    const m = ACT_META[a];
                    h += `<button type="button" class="wos-act${sel.action.type === a ? " on" : ""}" data-act="${a}" ${mine && !blocked() ? "" : "disabled"} title="Key ${i + 1}">${m.icon} ${m.label}<small>${i + 1} · ${m.hint}</small></button>`;
                });
                h += `</div><div class="wos-zones">`;
                for (const z of ZONE_ORDER) {
                    const zo = ZONES[z];
                    const on = sel.action.type === "scavenge" && (sel.action.zone || "market") === z;
                    h += `<button type="button" class="wos-zone${on ? " on" : ""}" data-zone="${z}" ${mine && !blocked() ? "" : "disabled"}><span>${zo.label}<small>${zo.hint}${st.level.boost === z ? " · boosted" : ""}</small></span><span style="color:${zo.risk <= 0.1 ? "var(--ok)" : zo.risk <= 0.3 ? "var(--warn)" : "var(--bad)"}">${Math.round(zo.risk * 100)}%</span></button>`;
                }
                h += `</div>`;
            }
            h += `<button type="button" class="wos-go" data-act="end" ${mine && !blocked() ? "" : "disabled"}>End Day ${st.day} ⏎</button>`;
            if (st.report.length) {
                h += `<ul class="wos-report">` + st.report.map((l) => `<li>${esc(l)}</li>`).join("") + `</ul>`;
            }
            h += `</div>`;

            /* 03 — checklist */
            h += `<div class="wos-sec"><div class="wos-step">03 · Checklist — the house keeps score of your plan</div><ul class="wos-check">`;
            for (const it of checklist(st)) h += `<li class="${it.done ? "done" : ""}"><span class="mk">${it.done ? "✓" : "○"}</span><span>${esc(it.text)}</span></li>`;
            h += `</ul></div>`;
        }

        /* overlays are kit-generated and toggled from syncUI() */
        return h;
    }

    function buildVpad() {
        if (!ui.vpad) return "";
        const mine = myTurn() && !blocked();
        return `<div class="wos-vpad">
        <button type="button" data-ui="prev" ${mine ? "" : "disabled"}>◀</button>
        <button type="button" data-act="rest" ${mine ? "" : "disabled"}>😴</button>
        <button type="button" data-act="scavenge" ${mine ? "" : "disabled"}>🎒</button>
        <button type="button" data-act="guard" ${mine ? "" : "disabled"}>🛡</button>
        <button type="button" data-act="board" ${mine ? "" : "disabled"}>🔨</button>
        <button type="button" data-act="heal" ${mine ? "" : "disabled"}>💊</button>
        <button type="button" data-ui="next" ${mine ? "" : "disabled"}>▶</button>
        <button type="button" class="end" data-act="end" ${mine ? "" : "disabled"}>⏎</button>
        <button type="button" data-zone="ruins" ${mine ? "" : "disabled"}>R</button>
        <button type="button" data-zone="market" ${mine ? "" : "disabled"}>M</button>
        <button type="button" data-zone="clinic" ${mine ? "" : "disabled"}>V</button>
        <button type="button" data-help>?</button>
      </div>`;
    }

        function updateEndContent(st) {
        const won = st.phase === "won";
        const alive = living();
        const my = st.scores.human || 0;
        const n = st.levelNum || 1;
        const tgt = (st.level && st.level.target) || { minAlive: 1, score: 0 };
        const metAlive = alive.length >= (tgt.minAlive || 1);
        const metScore = my >= (tgt.score || 0);
        const titleEl = root.querySelector("[data-end-title]");
        if (!titleEl) return;
        titleEl.textContent = won ? "Ceasefire" : "The house fell silent";
        root.querySelector("[data-end-body]").textContent = won
            ? `Level ${levelLabel(n)} cleared. Dawn after day ${st.level.days}. ${alive.length}/3 made it: ${alive.map((p) => p.name).join(", ") || "no one"}.`
            : `Level ${levelLabel(n)} failed on day ${Math.min(st.day, st.level.days)}. ${st.level.name}.`;
        root.querySelector("[data-end-verdict]").textContent = won
            ? `Score ${my} (target ${tgt.score}) ? Alive ${alive.length}/${tgt.minAlive}+ ${metAlive && metScore ? "? Targets met" : "? Survived"}.`
            : "The war outlasted you. Adjust the plan and retry.";
        root.querySelector("[data-end-note]").textContent = st.cheats.used
            ? "Cheat-assisted run ? progress/best score not saved."
            : (won ? `Unlocked up to level ${Math.max(progress.unlocked || 1, n + 1)}. Best score: ${progress.bestScore || 0}.` : `Best score: ${progress.bestScore || 0}. Tip: guard before raids and keep food stocked.`);
        const nextBtn = root.querySelector('[data-ov="end"] [data-act="next"]');
        if (nextBtn) {
            nextBtn.style.display = won ? "" : "none";
            nextBtn.textContent = n >= CAMPAIGN_LEVELS ? "Next endless" : "Next level";
        }
    }
    function syncUI() {
        const st = state;
        const txt = (key, v) => { const el = hudRefs[key]; if (el) el.textContent = v; };
        if (!st) {
            txt("status", "Ready");
            txt("level", levelLabel(progress.unlocked || 1));
            txt("supplies", "Food 0 · Wood 0 · Meds 0");
            txt("scores", "0");
            txt("target", "-");
            txt("area", "—");
            const cf = hudRefs.cheatflag;
            if (cf) cf.hidden = true;
        } else {
            txt("status",
                st.phase === "won" ? "Ceasefire" :
                    st.phase === "lost" ? "Fallen" :
                        ui.paused ? "Paused" : `Day ${st.day}/${st.level.days}`);
            txt("level", levelLabel(st.levelNum));
            txt("supplies", `Food ${st.inv.food} · Wood ${st.inv.wood} · Meds ${st.inv.meds}`);
            txt("def", estimateDefense(st));
            txt("boards", `${st.security}/${MAX_BOARDS}`);
            txt("alive", `${living().length}/3`);
            txt("scores", String(st.scores.human || 0));
            const tgt = st.level && st.level.target ? st.level.target : null;
            txt("target", tgt ? `Survive · ${tgt.minAlive}+ alive · ${tgt.score} pts` : "Survive");
            txt("area", st.level.name);
            const cf = hudRefs.cheatflag;
            if (cf) cf.hidden = !st.cheats.used;
        }
        txt("best", String(progress.bestScore || 0));

        const vp = root.querySelector("[data-vpadbtn]");
        if (vp) vp.classList.toggle("on", ui.vpad);

        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ui.paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", ui.paused ? "Resume" : "Pause");
            pbtn.disabled = !st || st.phase !== "play";
            const ic = root.querySelector("[data-pause-icon]");
            if (ic) ic.innerHTML = iconSVG(ui.paused ? "play" : "pause", { size: 14 });
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) {
            cbtn.classList.toggle("on", ui.cheat || !!(st && st.cheats.used));
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = ui.cheat ? "Close" : "Cheats";
        }
        const hbtn = root.querySelector("[data-help]");
        if (hbtn) hbtn.classList.toggle("on", ui.help);
        if (appEl) appEl.classList.toggle("touch", ui.vpad);

        /* kit overlays — one at a time, priority: help → cheats → pause → result */
        const setOv = (name, on) => {
            const node = root.querySelector(`[data-ov="${name}"]`);
            if (node) node.hidden = !on;
        };
        setOv("help", ui.help);
        setOv("cheats", ui.cheat && !ui.help);
        setOv("pause", ui.paused && !ui.help && !ui.cheat);
        const showEnd = !!st && st.phase !== "play" && !ui.help && !ui.cheat && !ui.paused;
        setOv("end", showEnd);
        if (showEnd) updateEndContent(st);
        const godToggle = root.querySelector('[data-ov="cheats"] [data-cheat="god"]');
        if (godToggle) {
            const on = !!(st && st.cheats.god);
            godToggle.classList.toggle("on", on);
            const em = godToggle.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }

    function render() {
        if (destroyed) return;
        board.innerHTML = buildBoard();
        if (vpadEl) vpadEl.innerHTML = buildVpad();
        syncUI();
    }

    function publish() {
        render();
    }

    /* ---------- game flow ---------- */
    function startLevel(levelNum) {
        ui.paused = false;
        const n = Math.max(1, Math.floor(levelNum || progress.unlocked || 1));
        state = newGame(n, ["human"]);
        selected = (living()[0] || {}).id || "marko";
        ui.cheat = false;
        publish();
    }
    function startFresh() { startLevel(progress.unlocked || 1); }
    function restartLevel() { startLevel(currentLevelNum()); }
    function nextLevel() {
        const n = currentLevelNum();
        if (!state || state.phase !== "won") { startLevel(n); return; }
        startLevel(n + 1);
    }
    function togglePause(on) {
        if (!state || state.phase !== "play") return;
        const next = typeof on === "boolean" ? on : !ui.paused;
        if (next === ui.paused) return;
        ui.paused = next;
        render();
    }
    function saveBest() {
        if (!state || state.phase !== "won" || state.cheats.used) return;
        const my = state.scores.human || 0;
        const n = state.levelNum || 1;
        if (my > (progress.bestScore || 0)) progress.bestScore = my;
        if (n > (progress.bestLevel || 0)) progress.bestLevel = n;
        const nextUnlock = n + 1;
        if (nextUnlock > (progress.unlocked || 1)) progress.unlocked = nextUnlock;
        saveProgress(progress);
    }
    function doEnd() {
        const res = resolveDay(state, { god: state.cheats.god });
        state = res.next;
        for (const line of res.report) state.log.push({ d: state.day - 1, t: line });
        if (state.log.length > 12) state.log.splice(0, state.log.length - 12);
        if (state.phase === "won") saveBest();
        publish();
    }
    function applyCheat(op, value) {
        if (op === "seed") {
            const v = parseInt(value, 10);
            if (Number.isFinite(v) && v >= 1) startLevel(Math.min(9999, Math.floor(v)));
            return false;
        }
        state.cheats.used = true;
        if (op === "god") state.cheats.god = !state.cheats.god;
        else if (op === "supply") state.inv = { food: CAP, wood: CAP, meds: CAP };
        else if (op === "heal") living().forEach((p) => (p.hp = 100));
        else if (op === "feed") living().forEach((p) => (p.hunger = 0));
        else if (op === "rest") living().forEach((p) => (p.fatigue = 0));
        else if (op === "boards") state.security = MAX_BOARDS;
        else if (op === "win") { state.phase = "won"; state.report = ["🕊 Cheat: the ceasefire was called early."]; }
        return true;
    }
    const sanitize = (a) => {
        const type = ACTS.indexOf(a && a.type) >= 0 ? a.type : "rest";
        const zone = type === "scavenge" ? (ZONES[a.zone] ? a.zone : "market") : null;
        return { type, zone };
    };

    function applyAction(action) {
        if (!state || destroyed || !action) return;
        if (action.t === "assign") {
            if (state.phase !== "play") return;
            const p = state.party.find((x) => x.id === action.pid);
            if (!p || !p.alive) return;
            p.action = sanitize(action.act);
        } else if (action.t === "end") {
            if (state.phase !== "play") return;
            doEnd();
            return;
        } else if (action.t === "new") {
            startFresh();
            return;
        } else if (action.t === "restart") {
            restartLevel();
            return;
        } else if (action.t === "next") {
            nextLevel();
            return;
        } else if (action.t === "replay") {
            restartLevel();
            return;
        } else if (action.t === "cheat") {
            if (applyCheat(action.op, action.value) === false) return;
        } else return;
        publish();
    }
    function submitAction(action) {
        applyAction(action);
    }

    /* ---------- input: mouse / touch / keyboard ---------- */
    function cycleSelection(dir) {
        if (blocked()) return;
        const l = living();
        if (!l.length) return;
        let i = l.findIndex((p) => p.id === selected);
        i = (i + dir + l.length) % l.length;
        selected = l[i].id;
        render();
    }
    function assignSelected(act) {
        if (!myTurn() || blocked()) return;
        const a = sanitize(act);
        if (a.type === "scavenge") lastZone = a.zone;
        submitAction({ t: "assign", pid: selected, act: a });
        const l = living();
        const i = l.findIndex((p) => p.id === selected);
        if (l.length > 1) selected = l[(i + 1) % l.length].id;
        render();
    }
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) ui.cheat = false;
        render();
    }
    function toggleCheats(on) {
        ui.cheat = typeof on === "boolean" ? on : !ui.cheat;
        if (ui.cheat) ui.help = false;
        render();
    }
    function handleUi(op) {
        if (op === "help") { toggleHelp(); return; }
        if (op === "closehelp") {
            ui.help = false;
            render();
            return;
        }
        if (op === "cheat") { toggleCheats(); return; }
        if (op === "closecheat") { ui.cheat = false; render(); return; }
        if (op === "resume") { togglePause(false); return; }
        if (op === "vpad") { ui.vpad = !ui.vpad; render(); return; }
        if (op === "prev") cycleSelection(-1);
        else if (op === "next") cycleSelection(1);
    }
    function handleAct(act) {
        if (act === "end") { if (myTurn() && !blocked()) submitAction({ t: "end" }); return; }
        if (act === "new") { submitAction({ t: "new" }); return; }
        if (act === "restart") { submitAction({ t: "restart" }); return; }
        if (act === "next") { submitAction({ t: "next" }); return; }
        if (act === "replay") { submitAction({ t: "replay" }); return; }
        if (ACTS.indexOf(act) >= 0) assignSelected({ type: act, zone: act === "scavenge" ? lastZone : null });
    }
    function handleClick(event) {
        const t = event.target;
        const closest = (sel) => (t && t.closest ? t.closest(sel) : null);
        if (closest("[data-exit]")) { onExit(); return; }
        if (closest("[data-pause]")) { togglePause(); return; }
        if (closest("[data-restart]")) { submitAction({ t: "restart" }); return; }
        if (closest("[data-cheats]")) { toggleCheats(); return; }
        const ub = closest("[data-ui]");
        if (ub) { handleUi(ub.dataset.ui); return; }
        if (closest("[data-help-close]")) { handleUi("closehelp"); return; }
        if (closest("[data-help]")) { toggleHelp(); return; }
        const cb = closest("[data-cheat]");
        if (cb) {
            const op = cb.dataset.cheat;
            if (op === "seed") {
                const inp = root.querySelector("[data-seedinp]");
                submitAction({ t: "cheat", op: "seed", value: inp ? inp.value : 0 });
            } else submitAction({ t: "cheat", op });
            return;
        }
        const ab = closest("[data-act]");
        if (ab) { handleAct(ab.dataset.act); return; }
        if (blocked()) return;
        const zb = closest("[data-zone]");
        if (zb) { lastZone = zb.dataset.zone; assignSelected({ type: "scavenge", zone: lastZone }); return; }
        const sb = closest("[data-surv]");
        if (sb) {
            const p = state && state.party.find((x) => x.id === sb.dataset.surv);
            if (p && p.alive) { selected = p.id; render(); }
        }
    }
    function handleCtx(event) {
        const t = event.target;
        const card = t && t.closest ? t.closest("[data-surv]") : null;
        if (!card) return;
        event.preventDefault();
        if (blocked() || !myTurn()) return;
        const p = state.party.find((x) => x.id === card.dataset.surv);
        if (!p || !p.alive) return;
        selected = p.id;
        const next = ACTS[(ACTS.indexOf(p.action.type) + 1) % ACTS.length];
        assignSelected({ type: next, zone: next === "scavenge" ? lastZone : null });
    }
    function handleKey(event) {
        if (destroyed) return;
        const tag = ((event.target && event.target.tagName) || "").toLowerCase();
        if (tag === "input" || tag === "textarea") return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const k = event.key;
        /* priority: help → cheats → pause → Escape → game actions */
        if (k === "h" || k === "H" || k === "?") { toggleHelp(); event.preventDefault(); return; }
        if (k === "c" || k === "C" || k === "`") {
            if (!ui.help) toggleCheats();
            event.preventDefault(); return;
        }
        if (k === "p" || k === "P") {
            if (!ui.help && !ui.cheat) togglePause();
            event.preventDefault(); return;
        }
        if (k === "Escape") {
            if (ui.help) toggleHelp(false);
            else if (ui.cheat) toggleCheats(false);
            else togglePause();
            event.preventDefault(); return;
        }
        if (k === "r" || k === "R") {
            if (!ui.help && !ui.cheat) { submitAction({ t: "restart" }); event.preventDefault(); }
            return;
        }
        if (k === "n" || k === "N") {
            if (!ui.help && !ui.cheat) { submitAction({ t: "next" }); event.preventDefault(); }
            return;
        }
        if (!state || blocked() || state.phase !== "play" || !myTurn()) return;
        if (k === "Enter" || k === " ") { submitAction({ t: "end" }); event.preventDefault(); return; }
        if (k === "ArrowLeft") { cycleSelection(-1); event.preventDefault(); return; }
        if (k === "ArrowRight") { cycleSelection(1); event.preventDefault(); return; }
        if (k >= "1" && k <= "5") { const a = ACTS[+k - 1]; assignSelected({ type: a, zone: a === "scavenge" ? lastZone : null }); return; }
        if (k === "z" || k === "Z") { lastZone = "ruins"; assignSelected({ type: "scavenge", zone: "ruins" }); }
        else if (k === "x" || k === "X") { lastZone = "market"; assignSelected({ type: "scavenge", zone: "market" }); }
        else if (k === "v" || k === "V") { lastZone = "clinic"; assignSelected({ type: "scavenge", zone: "clinic" }); }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleCtx);
    if (typeof document !== "undefined") document.addEventListener("keydown", handleKey);

    /* Auto-show the virtual pad on touch devices. */
    let mq = null, mqHandler = null;
    if (typeof window !== "undefined" && window.matchMedia) {
        mq = window.matchMedia("(pointer: coarse)");
        ui.vpad = mq.matches || (window.innerWidth || 1024) < 720;
        mqHandler = (e) => { ui.vpad = e.matches; render(); };
        if (mq.addEventListener) mq.addEventListener("change", mqHandler);
        else if (mq.addListener) mq.addListener(mqHandler);
    }

    /* ---------- boot ---------- */
    
        startLevel(progress.unlocked || 1);
    

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"war-of-survivors"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleCtx);
            if (typeof document !== "undefined") document.removeEventListener("keydown", handleKey);
            if (mq && mqHandler) {
                if (mq.removeEventListener) mq.removeEventListener("change", mqHandler);
                else if (mq.removeListener) mq.removeListener(mqHandler);
            }
            root.replaceChildren();
        },
    };
}

/* Extra export for unit tests — tidak memengaruhi build manifest. */
export const _test = {
    CAP, BOARD_COST, BOARD_DEF, MAX_BOARDS, HUNGER_DAY, EAT_AT, EXH, FAT, ACTS, ZONES, ZONE_ORDER,
    rng, h32, genLevel, makeParty, raidOn, guardPower, turnToken, estimateDefense,
    rollLoot, resolveDay, planFor, stateFor, applyPlan, simPolicy, verifyLevel, newGame,
};
