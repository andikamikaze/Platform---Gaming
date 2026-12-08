/* ==== GAME: periodic-quiz.js ==== */
/* =============================================================== */
/* Periodic Quiz - turn-based chemistry duel (new template).  */
/* - Full 118-element table (lanthanides / actinides included).     */
/* - Seeded random match generator: always solvable, 3 levels.      */
/* - vs Bot (mode "ai") or 2 players (mode "room", host = referee). */
/* - Coin toss for first turn + random seat shuffle in multiplayer. */
/* - Minimalist UI, how-to overlay, cheat overlay (offline only),   */
/*   D-pad virtual controls for touch, keyboard + mouse on desktop. */
/* After editing run: node tools/build-games-manifest.mjs           */
/* =============================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- periodic-quiz (.pq-) ---- */
.game-app.pq{--pq-accent:var(--gui-accent,#ec4899);--pq-good:var(--gui-green,#16a34a);--pq-bad:var(--gui-red,#dc2626);--pq-soft:var(--gui-surface-soft,#f8fafc);color:var(--gui-ink)}
.game-app.pq [data-board] .gui-board-top{z-index:3}
.game-app.pq [data-board] .gui-ov{z-index:4}
.game-app.pq>.game-panel.pq-panel{position:relative;display:flex;flex-direction:column;min-height:0;padding:52px 10px 10px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.game-app.pq.game-fill>.game-panel.pq-panel{flex:1 1 auto}
.game-app.pq.game-fill>.game-panel.pq-panel:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.pq-content{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1 1 auto;overflow:auto;scrollbar-width:none}
.pq-content::-webkit-scrollbar{display:none}
.pq-card{border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);padding:10px;min-width:0}
.pq-center{text-align:center}
.pq-prompt{display:flex;flex-direction:column;gap:4px}
.pq-kind{font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--gui-muted)}
.pq-q{font:700 clamp(14px,2.2vh,18px)/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);overflow-wrap:anywhere}
.pq-tablewrap{overflow:auto;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);padding:8px;scrollbar-width:thin}
.pq-table{display:grid;grid-template-columns:repeat(18,minmax(34px,1fr));gap:3px;min-width:680px;align-items:stretch}
.pq-cell{appearance:none;position:relative;display:flex;align-items:center;justify-content:center;min-height:40px;padding:10px 2px 2px;border:1px solid rgba(0,0,0,.08);border-radius:6px;color:#1f2937;font:700 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:default;transition:transform .12s,border-color .12s,box-shadow .12s;touch-action:manipulation}
.pq-table.live .pq-cell{cursor:pointer}
.pq-table.live .pq-cell:hover{transform:translateY(-1px);border-color:rgba(0,0,0,.28);box-shadow:0 2px 8px rgba(0,0,0,.08)}
.pq-cell.cur{outline:2px solid var(--pq-accent);outline-offset:1px;z-index:1}
.pq-cell.good{box-shadow:inset 0 0 0 2px var(--pq-good)}
.pq-cell.bad{box-shadow:inset 0 0 0 2px var(--pq-bad);opacity:.75}
.pq-cell.hint{box-shadow:inset 0 0 0 2px var(--pq-accent),0 0 0 2px color-mix(in srgb,var(--pq-accent) 20%,transparent)}
.pq-cell.scan{box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--gui-amber,#f59e0b) 60%,transparent)}
.pq-z{position:absolute;top:2px;left:3px;font:600 8px/1 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:.72}
.pq-ph{display:flex;align-items:center;justify-content:center;min-height:40px;border:1px dashed var(--gui-line);border-radius:6px;font:600 10px/1 ui-monospace,monospace;color:var(--gui-muted);background:var(--gui-surface-soft)}
.pq-spacer{height:8px}
.pq-legend{display:flex;flex-wrap:wrap;gap:6px 10px;padding:0 2px;font:600 11px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-legend span{display:inline-flex;align-items:center;gap:4px}
.pq-legend i{width:10px;height:10px;border-radius:3px;border:1px solid rgba(0,0,0,.08);display:inline-block}
.pq-strip{display:flex;align-items:center;gap:8px;padding:0 2px}
.pq-focus{font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-focus b{color:var(--gui-ink);margin-right:6px}
.pq-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pq-opt{display:flex;align-items:center;gap:8px;min-width:0;min-height:48px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:600 14px/1.35 ui-sans-serif,system-ui,sans-serif;text-align:left;cursor:pointer;transition:border-color .15s,background .15s,transform .15s}
.pq-opt kbd{flex:none;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:6px;background:var(--gui-surface-soft);border:1px solid var(--gui-line);font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted)}
.pq-opt:hover:not(:disabled){border-color:var(--pq-accent);background:var(--gui-surface-soft);transform:translateY(-1px)}
.pq-opt:disabled{cursor:default}
.pq-opt.good{border-color:var(--pq-good);background:color-mix(in srgb,var(--pq-good) 12%,var(--gui-surface))}
.pq-opt.bad{border-color:var(--pq-bad);background:color-mix(in srgb,var(--pq-bad) 10%,var(--gui-surface))}
.pq-opt.hint{border-color:var(--pq-accent);box-shadow:inset 0 0 0 1px var(--pq-accent)}
.pq-opt.gone{visibility:hidden;pointer-events:none}
.pq-fb{min-height:22px;padding:0 2px;font:700 13px/1.45 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-fb.good{color:var(--pq-good)}
.pq-fb.bad{color:var(--pq-bad)}
.pq-menu h3,.pq-over h3{margin:0 0 6px;font:800 20px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.pq-sub{margin:0 0 10px;font:600 13px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-levels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0}
.pq-level{display:flex;flex-direction:column;gap:4px;min-width:0;padding:10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.pq-level b{font:700 13px/1.2 ui-sans-serif,system-ui,sans-serif}
.pq-level span{font:600 11px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-level:hover{border-color:var(--pq-accent)}
.pq-level.sel{border-color:var(--pq-accent);background:color-mix(in srgb,var(--pq-accent) 10%,var(--gui-surface))}
.pq-facts{margin:10px 0;padding-left:18px;font:600 12px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-facts li+li{margin-top:4px}
.pq-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}
.pq-cta,.pq-mini{appearance:none;border:1px solid var(--gui-line);border-radius:10px;padding:10px 14px;font:700 13px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.pq-cta{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary,#fff)}
.pq-cta.alt,.pq-mini{background:var(--gui-surface);color:var(--gui-ink)}
.pq-cta:hover,.pq-mini:hover{filter:brightness(.98)}
.pq-best{margin:10px 0 0;font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-best b{color:var(--gui-ink)}
.pq-badge{display:inline-block;margin:6px 0;padding:4px 8px;border-radius:999px;background:color-mix(in srgb,var(--gui-amber,#f59e0b) 14%,var(--gui-surface));color:var(--gui-amber,#b45309);font:700 11px/1 ui-sans-serif,system-ui,sans-serif}
.pq-stats{display:grid;gap:8px;margin-top:10px}
.pq-stat{display:flex;flex-direction:column;gap:2px;padding:10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);text-align:left}
.pq-stat b{font:700 13px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.pq-stat span{font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted)}
.pq-clock{gap:6px}
.pq-bar{display:inline-block;width:54px;height:4px;border-radius:2px;background:var(--gui-line);overflow:hidden;vertical-align:middle}
.pq-bar i{display:block;height:100%;width:100%;background:var(--pq-good);transition:width .2s linear,background .2s}
.pq-bar i.low{background:var(--gui-amber,#f59e0b)}
.game-app.pq .gui-pad.custom-pad{display:none;padding:8px 0 0;background:transparent;border:0}
.gui.touch .game-app.pq .gui-pad.custom-pad,.game-app.pq.show-pad .gui-pad.custom-pad{display:flex;justify-content:center}
.pq-pad{display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,44px);gap:6px;justify-content:center}
.pq-pad button{appearance:none;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 16px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.pq-pad button:disabled{opacity:.45;cursor:default}
.pq-pad .pq-pick{font-size:13px}
@media (max-width:900px){
  .pq-levels{grid-template-columns:1fr}
}
@media (max-width:640px){
  .game-app.pq>.game-panel.pq-panel{padding:46px 8px 8px}
  .pq-table{min-width:640px}
  .pq-cell{min-height:36px;font-size:11px}
  .pq-opts{grid-template-columns:1fr}
  .pq-q{font-size:15px}
}
@media (prefers-reduced-motion:reduce){
  .pq-cell,.pq-opt,.pq-level,.pq-bar i{transition:none!important}
}
`;


export const META = {
    id: "periodic-quiz", // must match the file name (without .js)
    name: "Periodic Quiz",
    category: "educational",
    catLabel: "Educational",
    desc: "Campaign periodic-table quiz: 100 handcrafted element levels, then endless generated element packs from level 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="14" height="14" rx="3"/><rect x="24" y="6" width="14" height="14" rx="3"/><rect x="6" y="24" width="14" height="14" rx="3"/><rect x="24" y="24" width="14" height="14" rx="3"/><path d="M11 13h4M13 11v4M29 13h4M11 31h4m8 0h1m-9 8h1"/></svg>',
    bg: ["#fbcfe8", "#ec4899"],
    bestKey: "periodicQuizBest_v2",
};

/* ---------- element data: [symbol, name, number, col, row, family] ---------- */
/* rows 1-7 = main table, row 8 = spacer, rows 9-10 = f-block.                 */
const E = [
    ["H", "Hydrogen", 1, 1, 1, "nm"],
    ["He", "Helium", 2, 18, 1, "ng"],
    ["Li", "Lithium", 3, 1, 2, "al"],
    ["Be", "Beryllium", 4, 2, 2, "ae"],
    ["B", "Boron", 5, 13, 2, "ml"],
    ["C", "Carbon", 6, 14, 2, "nm"],
    ["N", "Nitrogen", 7, 15, 2, "nm"],
    ["O", "Oxygen", 8, 16, 2, "nm"],
    ["F", "Fluorine", 9, 17, 2, "hl"],
    ["Ne", "Neon", 10, 18, 2, "ng"],
    ["Na", "Sodium", 11, 1, 3, "al"],
    ["Mg", "Magnesium", 12, 2, 3, "ae"],
    ["Al", "Aluminium", 13, 13, 3, "pt"],
    ["Si", "Silicon", 14, 14, 3, "ml"],
    ["P", "Phosphorus", 15, 15, 3, "nm"],
    ["S", "Sulfur", 16, 16, 3, "nm"],
    ["Cl", "Chlorine", 17, 17, 3, "hl"],
    ["Ar", "Argon", 18, 18, 3, "ng"],
    ["K", "Potassium", 19, 1, 4, "al"],
    ["Ca", "Calcium", 20, 2, 4, "ae"],
    ["Sc", "Scandium", 21, 3, 4, "tm"],
    ["Ti", "Titanium", 22, 4, 4, "tm"],
    ["V", "Vanadium", 23, 5, 4, "tm"],
    ["Cr", "Chromium", 24, 6, 4, "tm"],
    ["Mn", "Manganese", 25, 7, 4, "tm"],
    ["Fe", "Iron", 26, 8, 4, "tm"],
    ["Co", "Cobalt", 27, 9, 4, "tm"],
    ["Ni", "Nickel", 28, 10, 4, "tm"],
    ["Cu", "Copper", 29, 11, 4, "tm"],
    ["Zn", "Zinc", 30, 12, 4, "tm"],
    ["Ga", "Gallium", 31, 13, 4, "pt"],
    ["Ge", "Germanium", 32, 14, 4, "ml"],
    ["As", "Arsenic", 33, 15, 4, "ml"],
    ["Se", "Selenium", 34, 16, 4, "nm"],
    ["Br", "Bromine", 35, 17, 4, "hl"],
    ["Kr", "Krypton", 36, 18, 4, "ng"],
    ["Rb", "Rubidium", 37, 1, 5, "al"],
    ["Sr", "Strontium", 38, 2, 5, "ae"],
    ["Y", "Yttrium", 39, 3, 5, "tm"],
    ["Zr", "Zirconium", 40, 4, 5, "tm"],
    ["Nb", "Niobium", 41, 5, 5, "tm"],
    ["Mo", "Molybdenum", 42, 6, 5, "tm"],
    ["Tc", "Technetium", 43, 7, 5, "tm"],
    ["Ru", "Ruthenium", 44, 8, 5, "tm"],
    ["Rh", "Rhodium", 45, 9, 5, "tm"],
    ["Pd", "Palladium", 46, 10, 5, "tm"],
    ["Ag", "Silver", 47, 11, 5, "tm"],
    ["Cd", "Cadmium", 48, 12, 5, "tm"],
    ["In", "Indium", 49, 13, 5, "pt"],
    ["Sn", "Tin", 50, 14, 5, "pt"],
    ["Sb", "Antimony", 51, 15, 5, "ml"],
    ["Te", "Tellurium", 52, 16, 5, "ml"],
    ["I", "Iodine", 53, 17, 5, "hl"],
    ["Xe", "Xenon", 54, 18, 5, "ng"],
    ["Cs", "Caesium", 55, 1, 6, "al"],
    ["Ba", "Barium", 56, 2, 6, "ae"],
    ["La", "Lanthanum", 57, 3, 9, "ln"],
    ["Ce", "Cerium", 58, 4, 9, "ln"],
    ["Pr", "Praseodymium", 59, 5, 9, "ln"],
    ["Nd", "Neodymium", 60, 6, 9, "ln"],
    ["Pm", "Promethium", 61, 7, 9, "ln"],
    ["Sm", "Samarium", 62, 8, 9, "ln"],
    ["Eu", "Europium", 63, 9, 9, "ln"],
    ["Gd", "Gadolinium", 64, 10, 9, "ln"],
    ["Tb", "Terbium", 65, 11, 9, "ln"],
    ["Dy", "Dysprosium", 66, 12, 9, "ln"],
    ["Ho", "Holmium", 67, 13, 9, "ln"],
    ["Er", "Erbium", 68, 14, 9, "ln"],
    ["Tm", "Thulium", 69, 15, 9, "ln"],
    ["Yb", "Ytterbium", 70, 16, 9, "ln"],
    ["Lu", "Lutetium", 71, 17, 9, "ln"],
    ["Hf", "Hafnium", 72, 4, 6, "tm"],
    ["Ta", "Tantalum", 73, 5, 6, "tm"],
    ["W", "Tungsten", 74, 6, 6, "tm"],
    ["Re", "Rhenium", 75, 7, 6, "tm"],
    ["Os", "Osmium", 76, 8, 6, "tm"],
    ["Ir", "Iridium", 77, 9, 6, "tm"],
    ["Pt", "Platinum", 78, 10, 6, "tm"],
    ["Au", "Gold", 79, 11, 6, "tm"],
    ["Hg", "Mercury", 80, 12, 6, "tm"],
    ["Tl", "Thallium", 81, 13, 6, "pt"],
    ["Pb", "Lead", 82, 14, 6, "pt"],
    ["Bi", "Bismuth", 83, 15, 6, "pt"],
    ["Po", "Polonium", 84, 16, 6, "pt"],
    ["At", "Astatine", 85, 17, 6, "hl"],
    ["Rn", "Radon", 86, 18, 6, "ng"],
    ["Fr", "Francium", 87, 1, 7, "al"],
    ["Ra", "Radium", 88, 2, 7, "ae"],
    ["Ac", "Actinium", 89, 3, 10, "ac"],
    ["Th", "Thorium", 90, 4, 10, "ac"],
    ["Pa", "Protactinium", 91, 5, 10, "ac"],
    ["U", "Uranium", 92, 6, 10, "ac"],
    ["Np", "Neptunium", 93, 7, 10, "ac"],
    ["Pu", "Plutonium", 94, 8, 10, "ac"],
    ["Am", "Americium", 95, 9, 10, "ac"],
    ["Cm", "Curium", 96, 10, 10, "ac"],
    ["Bk", "Berkelium", 97, 11, 10, "ac"],
    ["Cf", "Californium", 98, 12, 10, "ac"],
    ["Es", "Einsteinium", 99, 13, 10, "ac"],
    ["Fm", "Fermium", 100, 14, 10, "ac"],
    ["Md", "Mendelevium", 101, 15, 10, "ac"],
    ["No", "Nobelium", 102, 16, 10, "ac"],
    ["Lr", "Lawrencium", 103, 17, 10, "ac"],
    ["Rf", "Rutherfordium", 104, 4, 7, "tm"],
    ["Db", "Dubnium", 105, 5, 7, "tm"],
    ["Sg", "Seaborgium", 106, 6, 7, "tm"],
    ["Bh", "Bohrium", 107, 7, 7, "tm"],
    ["Hs", "Hassium", 108, 8, 7, "tm"],
    ["Mt", "Meitnerium", 109, 9, 7, "un"],
    ["Ds", "Darmstadtium", 110, 10, 7, "un"],
    ["Rg", "Roentgenium", 111, 11, 7, "un"],
    ["Cn", "Copernicium", 112, 12, 7, "tm"],
    ["Nh", "Nihonium", 113, 13, 7, "pt"],
    ["Fl", "Flerovium", 114, 14, 7, "pt"],
    ["Mc", "Moscovium", 115, 15, 7, "pt"],
    ["Lv", "Livermorium", 116, 16, 7, "pt"],
    ["Ts", "Tennessine", 117, 17, 7, "hl"],
    ["Og", "Oganesson", 118, 18, 7, "ng"],
];

const FAM = {
    al: ["#fca5a5", "Alkali metal"],
    ae: ["#fdba74", "Alkaline earth"],
    tm: ["#fde047", "Transition metal"],
    pt: ["#86efac", "Post-transition"],
    ml: ["#5eead4", "Metalloid"],
    nm: ["#93c5fd", "Nonmetal"],
    hl: ["#c4b5fd", "Halogen"],
    ng: ["#f0abfc", "Noble gas"],
    ln: ["#fbcfe8", "Lanthanide"],
    ac: ["#a5b4fc", "Actinide"],
    un: ["#e5e7eb", "Unknown"],
};

const SYMS = new Set(E.map((e) => e[0]));
const BY_SYM = {};
E.forEach((e) => (BY_SYM[e[0]] = e));
const ROWS = [...new Set(E.map((e) => e[4]))].sort((a, b) => a - b);

const LIVES = 3;          // lives per player
const MAX_LIVES = 5;      // cheat cap
const TURN_MS = 25000;    // per-question clock (generous => solvable)
const KINDS = ["find", "name", "symbol", "number"];
const KIND_LABEL = {
    find: "Find on table",
    name: "Name",
    symbol: "Symbol",
    number: "Atomic number",
};
const STORAGE_KEY = "periodicQuizCampaign_v2";
const LEGACY_KEYS = ["periodicQuizBest", "periodicQuizBest_v1", "periodicQuizCampaign_v1"];

function loadProgress() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { version: 2, unlocked: 1, bestLevel: 0, bestScore: 0 };
        const p = JSON.parse(raw);
        if (!p || p.version !== 2) return { version: 2, unlocked: 1, bestLevel: 0, bestScore: 0 };
        return {
            version: 2,
            unlocked: Math.max(1, Math.min(9999, Math.floor(Number(p.unlocked) || 1))),
            bestLevel: Math.max(0, Math.floor(Number(p.bestLevel) || 0)),
            bestScore: Math.max(0, Math.floor(Number(p.bestScore) || 0)),
        };
    } catch (e) {
        return { version: 2, unlocked: 1, bestLevel: 0, bestScore: 0 };
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
}
function clearLegacyProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (e) { /* ignore */ }
}

const LEVELS = [
  { id:1, name:"First Elements", items:[
    {kind:"name",sym:"H",name:"Hydrogen",z:1,prompt:"Which element has atomic number 1?",options:["Boron","Phosphorus","Antimony","Hydrogen"],answer:"Hydrogen",hint:"Atomic number 1 is a nonmetal.",explanation:"Hydrogen (H) is element #1."},
    {kind:"symbol",sym:"O",name:"Oxygen",z:8,prompt:"Which symbol belongs to Oxygen?",options:["O","He","F","Cf"],answer:"O",hint:"Oxygen is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"name",sym:"C",name:"Carbon",z:6,prompt:"Which element has atomic number 6?",options:["Oxygen","Barium","Carbon","Fluorine"],answer:"Carbon",hint:"Atomic number 6 is a nonmetal.",explanation:"Carbon (C) is element #6."},
    {kind:"symbol",sym:"He",name:"Helium",z:2,prompt:"Which symbol belongs to Helium?",options:["Po","Rh","He","Lv"],answer:"He",hint:"Helium is a noble gas.",explanation:"Helium (He) is element #2."},
    {kind:"name",sym:"N",name:"Nitrogen",z:7,prompt:"Which element has atomic number 7?",options:["Chromium","Nitrogen","Titanium","Calcium"],answer:"Nitrogen",hint:"Atomic number 7 is a nonmetal.",explanation:"Nitrogen (N) is element #7."},
    {kind:"symbol",sym:"H",name:"Hydrogen",z:1,prompt:"Which symbol belongs to Hydrogen?",options:["Lu","Sm","Ga","H"],answer:"H",hint:"Hydrogen is a nonmetal.",explanation:"Hydrogen (H) is element #1."},
    {kind:"name",sym:"O",name:"Oxygen",z:8,prompt:"Which element has atomic number 8?",options:["Oxygen","Nobelium","Moscovium","Nitrogen"],answer:"Oxygen",hint:"Atomic number 8 is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"symbol",sym:"C",name:"Carbon",z:6,prompt:"Which symbol belongs to Carbon?",options:["Xe","Pa","C","Mn"],answer:"C",hint:"Carbon is a nonmetal.",explanation:"Carbon (C) is element #6."},
    {kind:"name",sym:"He",name:"Helium",z:2,prompt:"Which element has atomic number 2?",options:["Bromine","Krypton","Helium","Zinc"],answer:"Helium",hint:"Atomic number 2 is a noble gas.",explanation:"Helium (He) is element #2."},
    {kind:"symbol",sym:"N",name:"Nitrogen",z:7,prompt:"Which symbol belongs to Nitrogen?",options:["Si","N","K","W"],answer:"N",hint:"Nitrogen is a nonmetal.",explanation:"Nitrogen (N) is element #7."},
  ]},
  { id:2, name:"Common Metals", items:[
    {kind:"name",sym:"Fe",name:"Iron",z:26,prompt:"Which element has atomic number 26?",options:["Yttrium","Manganese","Iron","Chromium"],answer:"Iron",hint:"Atomic number 26 is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["Rf","Au","B","Tl"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"name",sym:"Ag",name:"Silver",z:47,prompt:"Which element has atomic number 47?",options:["Scandium","Silver","Vanadium","Manganese"],answer:"Silver",hint:"Atomic number 47 is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Cu",name:"Copper",z:29,prompt:"Which symbol belongs to Copper?",options:["Sc","He","V","Cu"],answer:"Cu",hint:"Copper is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Na",name:"Sodium",z:11,prompt:"Which element has atomic number 11?",options:["Copper","Sodium","Nitrogen","Francium"],answer:"Sodium",hint:"Atomic number 11 is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"symbol",sym:"Fe",name:"Iron",z:26,prompt:"Which symbol belongs to Iron?",options:["Og","F","Fe","W"],answer:"Fe",hint:"Iron is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"name",sym:"Ca",name:"Calcium",z:20,prompt:"Which element has atomic number 20?",options:["Calcium","Cerium","Lead","Samarium"],answer:"Calcium",hint:"Atomic number 20 is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"symbol",sym:"Al",name:"Aluminium",z:13,prompt:"Which symbol belongs to Aluminium?",options:["Cs","Li","Rn","Al"],answer:"Al",hint:"Aluminium is a post-transition metal.",explanation:"Aluminium (Al) is element #13."},
    {kind:"name",sym:"K",name:"Potassium",z:19,prompt:"Which element has atomic number 19?",options:["Praseodymium","Potassium","Darmstadtium","Calcium"],answer:"Potassium",hint:"Atomic number 19 is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["Pm","Na","Ra","C"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
  ]},
  { id:3, name:"Air and Gases", items:[
    {kind:"name",sym:"O",name:"Oxygen",z:8,prompt:"Which element has atomic number 8?",options:["Oxygen","Sodium","Sulfur","Fluorine"],answer:"Oxygen",hint:"Atomic number 8 is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"symbol",sym:"Ne",name:"Neon",z:10,prompt:"Which symbol belongs to Neon?",options:["Mn","Ta","Ne","In"],answer:"Ne",hint:"Neon is a noble gas.",explanation:"Neon (Ne) is element #10."},
    {kind:"name",sym:"Cl",name:"Chlorine",z:17,prompt:"Which element has atomic number 17?",options:["Nitrogen","Astatine","Rutherfordium","Chlorine"],answer:"Chlorine",hint:"Atomic number 17 is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"symbol",sym:"Ar",name:"Argon",z:18,prompt:"Which symbol belongs to Argon?",options:["Gd","Ti","Ar","Ni"],answer:"Ar",hint:"Argon is a noble gas.",explanation:"Argon (Ar) is element #18."},
    {kind:"name",sym:"F",name:"Fluorine",z:9,prompt:"Which element has atomic number 9?",options:["Bromine","Bismuth","Scandium","Fluorine"],answer:"Fluorine",hint:"Atomic number 9 is a halogen.",explanation:"Fluorine (F) is element #9."},
    {kind:"symbol",sym:"Cl",name:"Chlorine",z:17,prompt:"Which symbol belongs to Chlorine?",options:["Ge","Lr","C","Cl"],answer:"Cl",hint:"Chlorine is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"name",sym:"Ne",name:"Neon",z:10,prompt:"Which element has atomic number 10?",options:["Niobium","Dubnium","Neon","Rubidium"],answer:"Neon",hint:"Atomic number 10 is a noble gas.",explanation:"Neon (Ne) is element #10."},
    {kind:"symbol",sym:"F",name:"Fluorine",z:9,prompt:"Which symbol belongs to Fluorine?",options:["Ru","Fe","Ir","F"],answer:"F",hint:"Fluorine is a halogen.",explanation:"Fluorine (F) is element #9."},
    {kind:"name",sym:"Ar",name:"Argon",z:18,prompt:"Which element has atomic number 18?",options:["Carbon","Boron","Argon","Aluminium"],answer:"Argon",hint:"Atomic number 18 is a noble gas.",explanation:"Argon (Ar) is element #18."},
    {kind:"symbol",sym:"He",name:"Helium",z:2,prompt:"Which symbol belongs to Helium?",options:["Yb","N","He","Ho"],answer:"He",hint:"Helium is a noble gas.",explanation:"Helium (He) is element #2."},
  ]},
  { id:4, name:"Everyday Nonmetals", items:[
    {kind:"symbol",sym:"S",name:"Sulfur",z:16,prompt:"Which symbol belongs to Sulfur?",options:["S","Na","Rn","Ni"],answer:"S",hint:"Sulfur is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"name",sym:"Si",name:"Silicon",z:14,prompt:"Which element has atomic number 14?",options:["Vanadium","Krypton","Silicon","Boron"],answer:"Silicon",hint:"Atomic number 14 is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"symbol",sym:"P",name:"Phosphorus",z:15,prompt:"Which symbol belongs to Phosphorus?",options:["Zr","P","Ds","Hs"],answer:"P",hint:"Phosphorus is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
    {kind:"name",sym:"Mg",name:"Magnesium",z:12,prompt:"Which element has atomic number 12?",options:["Magnesium","Uranium","Palladium","Barium"],answer:"Magnesium",hint:"Atomic number 12 is a alkaline earth metal.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"symbol",sym:"Ca",name:"Calcium",z:20,prompt:"Which symbol belongs to Calcium?",options:["Ca","Th","S","Ce"],answer:"Ca",hint:"Calcium is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"name",sym:"S",name:"Sulfur",z:16,prompt:"Which element has atomic number 16?",options:["Sulfur","Nitrogen","Erbium","Vanadium"],answer:"Sulfur",hint:"Atomic number 16 is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Cf","K","Ca","Tl"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"name",sym:"Al",name:"Aluminium",z:13,prompt:"Which element has atomic number 13?",options:["Palladium","Caesium","Nickel","Aluminium"],answer:"Aluminium",hint:"Atomic number 13 is a post-transition metal.",explanation:"Aluminium (Al) is element #13."},
    {kind:"symbol",sym:"Mg",name:"Magnesium",z:12,prompt:"Which symbol belongs to Magnesium?",options:["Mg","He","Sc","Rb"],answer:"Mg",hint:"Magnesium is a alkaline earth metal.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"name",sym:"P",name:"Phosphorus",z:15,prompt:"Which element has atomic number 15?",options:["Lutetium","Phosphorus","Thorium","Plutonium"],answer:"Phosphorus",hint:"Atomic number 15 is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
  ]},
  { id:5, name:"Numbers 1-10", items:[
    {kind:"number",sym:"H",name:"Hydrogen",z:1,prompt:"What is the atomic number of Hydrogen (H)?",options:["2","3","4","1"],answer:"1",hint:"This nonmetal is near #1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"number",sym:"He",name:"Helium",z:2,prompt:"What is the atomic number of Helium (He)?",options:["1","4","2","3"],answer:"2",hint:"This noble gas is near #2.",explanation:"Helium (He) is element #2."},
    {kind:"number",sym:"Li",name:"Lithium",z:3,prompt:"What is the atomic number of Lithium (Li)?",options:["5","3","4","2"],answer:"3",hint:"This alkali metal is near #3.",explanation:"Lithium (Li) is element #3."},
    {kind:"number",sym:"Be",name:"Beryllium",z:4,prompt:"What is the atomic number of Beryllium (Be)?",options:["4","5","3","6"],answer:"4",hint:"This alkaline earth metal is near #4.",explanation:"Beryllium (Be) is element #4."},
    {kind:"number",sym:"B",name:"Boron",z:5,prompt:"What is the atomic number of Boron (B)?",options:["6","4","7","5"],answer:"5",hint:"This metalloid is near #5.",explanation:"Boron (B) is element #5."},
    {kind:"number",sym:"C",name:"Carbon",z:6,prompt:"What is the atomic number of Carbon (C)?",options:["5","8","6","7"],answer:"6",hint:"This nonmetal is near #6.",explanation:"Carbon (C) is element #6."},
    {kind:"number",sym:"N",name:"Nitrogen",z:7,prompt:"What is the atomic number of Nitrogen (N)?",options:["9","7","8","6"],answer:"7",hint:"This nonmetal is near #7.",explanation:"Nitrogen (N) is element #7."},
    {kind:"number",sym:"O",name:"Oxygen",z:8,prompt:"What is the atomic number of Oxygen (O)?",options:["8","9","7","10"],answer:"8",hint:"This nonmetal is near #8.",explanation:"Oxygen (O) is element #8."},
    {kind:"number",sym:"F",name:"Fluorine",z:9,prompt:"What is the atomic number of Fluorine (F)?",options:["10","8","11","9"],answer:"9",hint:"This halogen is near #9.",explanation:"Fluorine (F) is element #9."},
    {kind:"number",sym:"Ne",name:"Neon",z:10,prompt:"What is the atomic number of Neon (Ne)?",options:["9","12","10","11"],answer:"10",hint:"This noble gas is near #10.",explanation:"Neon (Ne) is element #10."},
  ]},
  { id:6, name:"Numbers 11-20", items:[
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Mg",name:"Magnesium",z:12,prompt:"What is the atomic number of Magnesium (Mg)?",options:["12","13","11","14"],answer:"12",hint:"This alkaline earth metal is near #12.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"number",sym:"Al",name:"Aluminium",z:13,prompt:"What is the atomic number of Aluminium (Al)?",options:["14","12","15","13"],answer:"13",hint:"This post-transition metal is near #13.",explanation:"Aluminium (Al) is element #13."},
    {kind:"number",sym:"Si",name:"Silicon",z:14,prompt:"What is the atomic number of Silicon (Si)?",options:["13","16","14","15"],answer:"14",hint:"This metalloid is near #14.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"P",name:"Phosphorus",z:15,prompt:"What is the atomic number of Phosphorus (P)?",options:["17","15","16","14"],answer:"15",hint:"This nonmetal is near #15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"number",sym:"S",name:"Sulfur",z:16,prompt:"What is the atomic number of Sulfur (S)?",options:["16","17","15","18"],answer:"16",hint:"This nonmetal is near #16.",explanation:"Sulfur (S) is element #16."},
    {kind:"number",sym:"Cl",name:"Chlorine",z:17,prompt:"What is the atomic number of Chlorine (Cl)?",options:["18","16","19","17"],answer:"17",hint:"This halogen is near #17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"number",sym:"Ar",name:"Argon",z:18,prompt:"What is the atomic number of Argon (Ar)?",options:["17","20","18","19"],answer:"18",hint:"This noble gas is near #18.",explanation:"Argon (Ar) is element #18."},
    {kind:"number",sym:"K",name:"Potassium",z:19,prompt:"What is the atomic number of Potassium (K)?",options:["21","19","20","18"],answer:"19",hint:"This alkali metal is near #19.",explanation:"Potassium (K) is element #19."},
    {kind:"number",sym:"Ca",name:"Calcium",z:20,prompt:"What is the atomic number of Calcium (Ca)?",options:["20","21","19","22"],answer:"20",hint:"This alkaline earth metal is near #20.",explanation:"Calcium (Ca) is element #20."},
  ]},
  { id:7, name:"Find the Basics", items:[
    {kind:"find",sym:"H",name:"Hydrogen",z:1,prompt:"Tap Hydrogen (H) on the table.",options:null,answer:"H",hint:"Look around period 1, group 1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"find",sym:"He",name:"Helium",z:2,prompt:"Tap Helium (He) on the table.",options:null,answer:"He",hint:"Look around period 1, group 18.",explanation:"Helium (He) is element #2."},
    {kind:"find",sym:"O",name:"Oxygen",z:8,prompt:"Tap Oxygen (O) on the table.",options:null,answer:"O",hint:"Look around period 2, group 16.",explanation:"Oxygen (O) is element #8."},
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"Cl",name:"Chlorine",z:17,prompt:"Tap Chlorine (Cl) on the table.",options:null,answer:"Cl",hint:"Look around period 3, group 17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"find",sym:"C",name:"Carbon",z:6,prompt:"Tap Carbon (C) on the table.",options:null,answer:"C",hint:"Look around period 2, group 14.",explanation:"Carbon (C) is element #6."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Ca",name:"Calcium",z:20,prompt:"Tap Calcium (Ca) on the table.",options:null,answer:"Ca",hint:"Look around period 4, group 2.",explanation:"Calcium (Ca) is element #20."},
    {kind:"find",sym:"Ne",name:"Neon",z:10,prompt:"Tap Neon (Ne) on the table.",options:null,answer:"Ne",hint:"Look around period 2, group 18.",explanation:"Neon (Ne) is element #10."},
    {kind:"find",sym:"Al",name:"Aluminium",z:13,prompt:"Tap Aluminium (Al) on the table.",options:null,answer:"Al",hint:"Look around period 3, group 13.",explanation:"Aluminium (Al) is element #13."},
  ]},
  { id:8, name:"Halogens", items:[
    {kind:"name",sym:"F",name:"Fluorine",z:9,prompt:"Which element has atomic number 9?",options:["Lawrencium","Neptunium","Rhodium","Fluorine"],answer:"Fluorine",hint:"Atomic number 9 is a halogen.",explanation:"Fluorine (F) is element #9."},
    {kind:"name",sym:"Cl",name:"Chlorine",z:17,prompt:"Which element has atomic number 17?",options:["Bromine","Seaborgium","Francium","Chlorine"],answer:"Chlorine",hint:"Atomic number 17 is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"name",sym:"Br",name:"Bromine",z:35,prompt:"Which element has atomic number 35?",options:["Calcium","Bromine","Fluorine","Protactinium"],answer:"Bromine",hint:"Atomic number 35 is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"name",sym:"I",name:"Iodine",z:53,prompt:"Which element has atomic number 53?",options:["Beryllium","Cerium","Nobelium","Iodine"],answer:"Iodine",hint:"Atomic number 53 is a halogen.",explanation:"Iodine (I) is element #53."},
    {kind:"symbol",sym:"Br",name:"Bromine",z:35,prompt:"Which symbol belongs to Bromine?",options:["In","Br","Cu","Eu"],answer:"Br",hint:"Bromine is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"symbol",sym:"I",name:"Iodine",z:53,prompt:"Which symbol belongs to Iodine?",options:["Rb","Cd","As","I"],answer:"I",hint:"Iodine is a halogen.",explanation:"Iodine (I) is element #53."},
    {kind:"number",sym:"F",name:"Fluorine",z:9,prompt:"What is the atomic number of Fluorine (F)?",options:["10","8","11","9"],answer:"9",hint:"This halogen is near #9.",explanation:"Fluorine (F) is element #9."},
    {kind:"number",sym:"Cl",name:"Chlorine",z:17,prompt:"What is the atomic number of Chlorine (Cl)?",options:["18","16","19","17"],answer:"17",hint:"This halogen is near #17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"find",sym:"F",name:"Fluorine",z:9,prompt:"Tap Fluorine (F) on the table.",options:null,answer:"F",hint:"Look around period 2, group 17.",explanation:"Fluorine (F) is element #9."},
    {kind:"find",sym:"Cl",name:"Chlorine",z:17,prompt:"Tap Chlorine (Cl) on the table.",options:null,answer:"Cl",hint:"Look around period 3, group 17.",explanation:"Chlorine (Cl) is element #17."},
  ]},
  { id:9, name:"Alkali Metals", items:[
    {kind:"name",sym:"Li",name:"Lithium",z:3,prompt:"Which element has atomic number 3?",options:["Sodium","Lithium","Darmstadtium","Thulium"],answer:"Lithium",hint:"Atomic number 3 is a alkali metal.",explanation:"Lithium (Li) is element #3."},
    {kind:"name",sym:"Na",name:"Sodium",z:11,prompt:"Which element has atomic number 11?",options:["Cadmium","Sodium","Silicon","Californium"],answer:"Sodium",hint:"Atomic number 11 is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"name",sym:"K",name:"Potassium",z:19,prompt:"Which element has atomic number 19?",options:["Osmium","Potassium","Uranium","Helium"],answer:"Potassium",hint:"Atomic number 19 is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Li",name:"Lithium",z:3,prompt:"Which symbol belongs to Lithium?",options:["Br","Li","Ga","As"],answer:"Li",hint:"Lithium is a alkali metal.",explanation:"Lithium (Li) is element #3."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Bh","K","Ta","Si"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"number",sym:"Li",name:"Lithium",z:3,prompt:"What is the atomic number of Lithium (Li)?",options:["5","3","4","2"],answer:"3",hint:"This alkali metal is near #3.",explanation:"Lithium (Li) is element #3."},
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"K",name:"Potassium",z:19,prompt:"What is the atomic number of Potassium (K)?",options:["21","19","20","18"],answer:"19",hint:"This alkali metal is near #19.",explanation:"Potassium (K) is element #19."},
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"K",name:"Potassium",z:19,prompt:"Tap Potassium (K) on the table.",options:null,answer:"K",hint:"Look around period 4, group 1.",explanation:"Potassium (K) is element #19."},
  ]},
  { id:10, name:"Period 2 Review", items:[
    {kind:"find",sym:"Li",name:"Lithium",z:3,prompt:"Tap Lithium (Li) on the table.",options:null,answer:"Li",hint:"Look around period 2, group 1.",explanation:"Lithium (Li) is element #3."},
    {kind:"find",sym:"Be",name:"Beryllium",z:4,prompt:"Tap Beryllium (Be) on the table.",options:null,answer:"Be",hint:"Look around period 2, group 2.",explanation:"Beryllium (Be) is element #4."},
    {kind:"find",sym:"B",name:"Boron",z:5,prompt:"Tap Boron (B) on the table.",options:null,answer:"B",hint:"Look around period 2, group 13.",explanation:"Boron (B) is element #5."},
    {kind:"find",sym:"C",name:"Carbon",z:6,prompt:"Tap Carbon (C) on the table.",options:null,answer:"C",hint:"Look around period 2, group 14.",explanation:"Carbon (C) is element #6."},
    {kind:"find",sym:"N",name:"Nitrogen",z:7,prompt:"Tap Nitrogen (N) on the table.",options:null,answer:"N",hint:"Look around period 2, group 15.",explanation:"Nitrogen (N) is element #7."},
    {kind:"name",sym:"B",name:"Boron",z:5,prompt:"Which element has atomic number 5?",options:["Hafnium","Beryllium","Darmstadtium","Boron"],answer:"Boron",hint:"Atomic number 5 is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"name",sym:"Be",name:"Beryllium",z:4,prompt:"Which element has atomic number 4?",options:["Beryllium","Terbium","Aluminium","Palladium"],answer:"Beryllium",hint:"Atomic number 4 is a alkaline earth metal.",explanation:"Beryllium (Be) is element #4."},
    {kind:"symbol",sym:"B",name:"Boron",z:5,prompt:"Which symbol belongs to Boron?",options:["Be","Te","Ho","B"],answer:"B",hint:"Boron is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"symbol",sym:"Be",name:"Beryllium",z:4,prompt:"Which symbol belongs to Beryllium?",options:["Be","Pa","Au","Hf"],answer:"Be",hint:"Beryllium is a alkaline earth metal.",explanation:"Beryllium (Be) is element #4."},
    {kind:"number",sym:"Be",name:"Beryllium",z:4,prompt:"What is the atomic number of Beryllium (Be)?",options:["4","5","3","6"],answer:"4",hint:"This alkaline earth metal is near #4.",explanation:"Beryllium (Be) is element #4."},
  ]},
  { id:11, name:"Period 3 Review", items:[
    {kind:"find",sym:"Mg",name:"Magnesium",z:12,prompt:"Tap Magnesium (Mg) on the table.",options:null,answer:"Mg",hint:"Look around period 3, group 2.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"find",sym:"Si",name:"Silicon",z:14,prompt:"Tap Silicon (Si) on the table.",options:null,answer:"Si",hint:"Look around period 3, group 14.",explanation:"Silicon (Si) is element #14."},
    {kind:"find",sym:"P",name:"Phosphorus",z:15,prompt:"Tap Phosphorus (P) on the table.",options:null,answer:"P",hint:"Look around period 3, group 15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"find",sym:"S",name:"Sulfur",z:16,prompt:"Tap Sulfur (S) on the table.",options:null,answer:"S",hint:"Look around period 3, group 16.",explanation:"Sulfur (S) is element #16."},
    {kind:"name",sym:"Si",name:"Silicon",z:14,prompt:"Which element has atomic number 14?",options:["Tin","Flerovium","Silicon","Hafnium"],answer:"Silicon",hint:"Atomic number 14 is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"symbol",sym:"Si",name:"Silicon",z:14,prompt:"Which symbol belongs to Silicon?",options:["Na","Md","Si","Tc"],answer:"Si",hint:"Silicon is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"Si",name:"Silicon",z:14,prompt:"What is the atomic number of Silicon (Si)?",options:["13","16","14","15"],answer:"14",hint:"This metalloid is near #14.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"P",name:"Phosphorus",z:15,prompt:"What is the atomic number of Phosphorus (P)?",options:["17","15","16","14"],answer:"15",hint:"This nonmetal is near #15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"number",sym:"S",name:"Sulfur",z:16,prompt:"What is the atomic number of Sulfur (S)?",options:["16","17","15","18"],answer:"16",hint:"This nonmetal is near #16.",explanation:"Sulfur (S) is element #16."},
    {kind:"symbol",sym:"P",name:"Phosphorus",z:15,prompt:"Which symbol belongs to Phosphorus?",options:["Bh","P","Co","Ds"],answer:"P",hint:"Phosphorus is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
  ]},
  { id:12, name:"Famous Symbols", items:[
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["Hg","Au","Y","Rb"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Ar","Ag","Co","Cu"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Fe",name:"Iron",z:26,prompt:"Which symbol belongs to Iron?",options:["I","Li","Fe","Ho"],answer:"Fe",hint:"Iron is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Si","Fr","Pb","Se"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"Sn",name:"Tin",z:50,prompt:"Which symbol belongs to Tin?",options:["Mn","S","Sn","Pt"],answer:"Sn",hint:"Tin is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"symbol",sym:"Hg",name:"Mercury",z:80,prompt:"Which symbol belongs to Mercury?",options:["Hg","Y","Ho","Gd"],answer:"Hg",hint:"Mercury is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["Pt","Na","Cf","Kr"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Mg","K","B","Ce"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"name",sym:"W",name:"Tungsten",z:74,prompt:"Which element has atomic number 74?",options:["Chromium","Aluminium","Tungsten","Nickel"],answer:"Tungsten",hint:"Atomic number 74 is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"symbol",sym:"W",name:"Tungsten",z:74,prompt:"Which symbol belongs to Tungsten?",options:["Cs","Er","W","Yb"],answer:"W",hint:"Tungsten is a transition metal.",explanation:"Tungsten (W) is element #74."},
  ]},
  { id:13, name:"Transition Metals Intro", items:[
    {kind:"name",sym:"Fe",name:"Iron",z:26,prompt:"Which element has atomic number 26?",options:["Germanium","Sulfur","Iron","Calcium"],answer:"Iron",hint:"Atomic number 26 is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Curium","Nitrogen","Polonium","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Zn",name:"Zinc",z:30,prompt:"Which element has atomic number 30?",options:["Uranium","Cobalt","Zinc","Roentgenium"],answer:"Zinc",hint:"Atomic number 30 is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"name",sym:"Ni",name:"Nickel",z:28,prompt:"Which element has atomic number 28?",options:["Nickel","Nobelium","Niobium","Tungsten"],answer:"Nickel",hint:"Atomic number 28 is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"symbol",sym:"Zn",name:"Zinc",z:30,prompt:"Which symbol belongs to Zinc?",options:["La","Au","Zn","Ti"],answer:"Zn",hint:"Zinc is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"symbol",sym:"Ni",name:"Nickel",z:28,prompt:"Which symbol belongs to Nickel?",options:["Ni","Ca","Am","Mn"],answer:"Ni",hint:"Nickel is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Cu",name:"Copper",z:29,prompt:"What is the atomic number of Copper (Cu)?",options:["30","28","31","29"],answer:"29",hint:"This transition metal is near #29.",explanation:"Copper (Cu) is element #29."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Cu",name:"Copper",z:29,prompt:"Tap Copper (Cu) on the table.",options:null,answer:"Cu",hint:"Look around period 4, group 11.",explanation:"Copper (Cu) is element #29."},
  ]},
  { id:14, name:"Precious and Heavy", items:[
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"Pb",name:"Lead",z:82,prompt:"What is the atomic number of Lead (Pb)?",options:["81","84","82","83"],answer:"82",hint:"This post-transition metal is near #82.",explanation:"Lead (Pb) is element #82."},
    {kind:"number",sym:"Sn",name:"Tin",z:50,prompt:"What is the atomic number of Tin (Sn)?",options:["49","52","50","51"],answer:"50",hint:"This post-transition metal is near #50.",explanation:"Tin (Sn) is element #50."},
    {kind:"number",sym:"I",name:"Iodine",z:53,prompt:"What is the atomic number of Iodine (I)?",options:["54","52","55","53"],answer:"53",hint:"This halogen is near #53.",explanation:"Iodine (I) is element #53."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Dy","Si","Pb","Ne"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"Sn",name:"Tin",z:50,prompt:"Which symbol belongs to Tin?",options:["Pa","Zn","Sn","Be"],answer:"Sn",hint:"Tin is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"name",sym:"Hg",name:"Mercury",z:80,prompt:"Which element has atomic number 80?",options:["Mercury","Fermium","Hydrogen","Palladium"],answer:"Mercury",hint:"Atomic number 80 is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
  ]},
  { id:15, name:"Period 4 Start", items:[
    {kind:"name",sym:"K",name:"Potassium",z:19,prompt:"Which element has atomic number 19?",options:["Curium","Potassium","Beryllium","Sulfur"],answer:"Potassium",hint:"Atomic number 19 is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"name",sym:"Ca",name:"Calcium",z:20,prompt:"Which element has atomic number 20?",options:["Calcium","Selenium","Polonium","Gadolinium"],answer:"Calcium",hint:"Atomic number 20 is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"name",sym:"Sc",name:"Scandium",z:21,prompt:"Which element has atomic number 21?",options:["Vanadium","Arsenic","Lead","Scandium"],answer:"Scandium",hint:"Atomic number 21 is a transition metal.",explanation:"Scandium (Sc) is element #21."},
    {kind:"name",sym:"Ti",name:"Titanium",z:22,prompt:"Which element has atomic number 22?",options:["Holmium","Magnesium","Titanium","Plutonium"],answer:"Titanium",hint:"Atomic number 22 is a transition metal.",explanation:"Titanium (Ti) is element #22."},
    {kind:"symbol",sym:"Sc",name:"Scandium",z:21,prompt:"Which symbol belongs to Scandium?",options:["Y","Hg","B","Sc"],answer:"Sc",hint:"Scandium is a transition metal.",explanation:"Scandium (Sc) is element #21."},
    {kind:"symbol",sym:"Ti",name:"Titanium",z:22,prompt:"Which symbol belongs to Titanium?",options:["Mn","Yb","Ti","P"],answer:"Ti",hint:"Titanium is a transition metal.",explanation:"Titanium (Ti) is element #22."},
    {kind:"number",sym:"Ti",name:"Titanium",z:22,prompt:"What is the atomic number of Titanium (Ti)?",options:["21","24","22","23"],answer:"22",hint:"This transition metal is near #22.",explanation:"Titanium (Ti) is element #22."},
    {kind:"number",sym:"Sc",name:"Scandium",z:21,prompt:"What is the atomic number of Scandium (Sc)?",options:["22","20","23","21"],answer:"21",hint:"This transition metal is near #21.",explanation:"Scandium (Sc) is element #21."},
    {kind:"find",sym:"K",name:"Potassium",z:19,prompt:"Tap Potassium (K) on the table.",options:null,answer:"K",hint:"Look around period 4, group 1.",explanation:"Potassium (K) is element #19."},
    {kind:"find",sym:"Ti",name:"Titanium",z:22,prompt:"Tap Titanium (Ti) on the table.",options:null,answer:"Ti",hint:"Look around period 4, group 4.",explanation:"Titanium (Ti) is element #22."},
  ]},
  { id:16, name:"Period 4 Middle", items:[
    {kind:"name",sym:"V",name:"Vanadium",z:23,prompt:"Which element has atomic number 23?",options:["Rhenium","Vanadium","Scandium","Zinc"],answer:"Vanadium",hint:"Atomic number 23 is a transition metal.",explanation:"Vanadium (V) is element #23."},
    {kind:"name",sym:"Cr",name:"Chromium",z:24,prompt:"Which element has atomic number 24?",options:["Chromium","Germanium","Caesium","Indium"],answer:"Chromium",hint:"Atomic number 24 is a transition metal.",explanation:"Chromium (Cr) is element #24."},
    {kind:"name",sym:"Mn",name:"Manganese",z:25,prompt:"Which element has atomic number 25?",options:["Nickel","Arsenic","Gallium","Manganese"],answer:"Manganese",hint:"Atomic number 25 is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"name",sym:"Fe",name:"Iron",z:26,prompt:"Which element has atomic number 26?",options:["Antimony","Boron","Iron","Nickel"],answer:"Iron",hint:"Atomic number 26 is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"V",name:"Vanadium",z:23,prompt:"Which symbol belongs to Vanadium?",options:["K","V","P","As"],answer:"V",hint:"Vanadium is a transition metal.",explanation:"Vanadium (V) is element #23."},
    {kind:"symbol",sym:"Cr",name:"Chromium",z:24,prompt:"Which symbol belongs to Chromium?",options:["Cr","Li","W","Hg"],answer:"Cr",hint:"Chromium is a transition metal.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Cr",name:"Chromium",z:24,prompt:"What is the atomic number of Chromium (Cr)?",options:["24","25","23","26"],answer:"24",hint:"This transition metal is near #24.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Mn",name:"Manganese",z:25,prompt:"What is the atomic number of Manganese (Mn)?",options:["26","24","27","25"],answer:"25",hint:"This transition metal is near #25.",explanation:"Manganese (Mn) is element #25."},
    {kind:"find",sym:"Cr",name:"Chromium",z:24,prompt:"Tap Chromium (Cr) on the table.",options:null,answer:"Cr",hint:"Look around period 4, group 6.",explanation:"Chromium (Cr) is element #24."},
    {kind:"find",sym:"Mn",name:"Manganese",z:25,prompt:"Tap Manganese (Mn) on the table.",options:null,answer:"Mn",hint:"Look around period 4, group 7.",explanation:"Manganese (Mn) is element #25."},
    {kind:"symbol",sym:"Mn",name:"Manganese",z:25,prompt:"Which symbol belongs to Manganese?",options:["Lv","Ar","Ds","Mn"],answer:"Mn",hint:"Manganese is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"name",sym:"Co",name:"Cobalt",z:27,prompt:"Which element has atomic number 27?",options:["Thulium","Cobalt","Beryllium","Chromium"],answer:"Cobalt",hint:"Atomic number 27 is a transition metal.",explanation:"Cobalt (Co) is element #27."},
  ]},
  { id:17, name:"Period 4 End", items:[
    {kind:"name",sym:"Ni",name:"Nickel",z:28,prompt:"Which element has atomic number 28?",options:["Nickel","Palladium","Beryllium","Thulium"],answer:"Nickel",hint:"Atomic number 28 is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Aluminium","Nickel","Manganese","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Zn",name:"Zinc",z:30,prompt:"Which element has atomic number 30?",options:["Fermium","Rhenium","Zinc","Vanadium"],answer:"Zinc",hint:"Atomic number 30 is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"name",sym:"Ga",name:"Gallium",z:31,prompt:"Which element has atomic number 31?",options:["Yttrium","Gallium","Calcium","Manganese"],answer:"Gallium",hint:"Atomic number 31 is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Oganesson","Tungsten","Scandium"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"Ga",name:"Gallium",z:31,prompt:"Which symbol belongs to Gallium?",options:["V","Ga","Se","Ti"],answer:"Ga",hint:"Gallium is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"symbol",sym:"Ge",name:"Germanium",z:32,prompt:"Which symbol belongs to Germanium?",options:["Ge","No","Ni","Eu"],answer:"Ge",hint:"Germanium is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"number",sym:"Zn",name:"Zinc",z:30,prompt:"What is the atomic number of Zinc (Zn)?",options:["29","32","30","31"],answer:"30",hint:"This transition metal is near #30.",explanation:"Zinc (Zn) is element #30."},
    {kind:"number",sym:"Ga",name:"Gallium",z:31,prompt:"What is the atomic number of Gallium (Ga)?",options:["33","31","32","30"],answer:"31",hint:"This post-transition metal is near #31.",explanation:"Gallium (Ga) is element #31."},
    {kind:"find",sym:"Zn",name:"Zinc",z:30,prompt:"Tap Zinc (Zn) on the table.",options:null,answer:"Zn",hint:"Look around period 4, group 12.",explanation:"Zinc (Zn) is element #30."},
    {kind:"find",sym:"Ge",name:"Germanium",z:32,prompt:"Tap Germanium (Ge) on the table.",options:null,answer:"Ge",hint:"Look around period 4, group 14.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"As",name:"Arsenic",z:33,prompt:"Which symbol belongs to Arsenic?",options:["Sn","At","Cu","As"],answer:"As",hint:"Arsenic is a metalloid.",explanation:"Arsenic (As) is element #33."},
  ]},
  { id:18, name:"Period 4 Nonmetals", items:[
    {kind:"name",sym:"As",name:"Arsenic",z:33,prompt:"Which element has atomic number 33?",options:["Titanium","Nickel","Potassium","Arsenic"],answer:"Arsenic",hint:"Atomic number 33 is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"name",sym:"Se",name:"Selenium",z:34,prompt:"Which element has atomic number 34?",options:["Carbon","Fermium","Selenium","Uranium"],answer:"Selenium",hint:"Atomic number 34 is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"name",sym:"Br",name:"Bromine",z:35,prompt:"Which element has atomic number 35?",options:["Americium","Bromine","Hafnium","Francium"],answer:"Bromine",hint:"Atomic number 35 is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"name",sym:"Kr",name:"Krypton",z:36,prompt:"Which element has atomic number 36?",options:["Krypton","Beryllium","Zirconium","Argon"],answer:"Krypton",hint:"Atomic number 36 is a noble gas.",explanation:"Krypton (Kr) is element #36."},
    {kind:"symbol",sym:"Se",name:"Selenium",z:34,prompt:"Which symbol belongs to Selenium?",options:["Te","Ne","Se","Li"],answer:"Se",hint:"Selenium is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"symbol",sym:"Br",name:"Bromine",z:35,prompt:"Which symbol belongs to Bromine?",options:["Pa","Br","B","Yb"],answer:"Br",hint:"Bromine is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"symbol",sym:"Kr",name:"Krypton",z:36,prompt:"Which symbol belongs to Krypton?",options:["Kr","W","Au","Zn"],answer:"Kr",hint:"Krypton is a noble gas.",explanation:"Krypton (Kr) is element #36."},
    {kind:"number",sym:"Br",name:"Bromine",z:35,prompt:"What is the atomic number of Bromine (Br)?",options:["37","35","36","34"],answer:"35",hint:"This halogen is near #35.",explanation:"Bromine (Br) is element #35."},
    {kind:"number",sym:"Kr",name:"Krypton",z:36,prompt:"What is the atomic number of Krypton (Kr)?",options:["36","37","35","38"],answer:"36",hint:"This noble gas is near #36.",explanation:"Krypton (Kr) is element #36."},
    {kind:"find",sym:"Br",name:"Bromine",z:35,prompt:"Tap Bromine (Br) on the table.",options:null,answer:"Br",hint:"Look around period 4, group 17.",explanation:"Bromine (Br) is element #35."},
    {kind:"find",sym:"Kr",name:"Krypton",z:36,prompt:"Tap Krypton (Kr) on the table.",options:null,answer:"Kr",hint:"Look around period 4, group 18.",explanation:"Krypton (Kr) is element #36."},
    {kind:"number",sym:"Se",name:"Selenium",z:34,prompt:"What is the atomic number of Selenium (Se)?",options:["33","36","34","35"],answer:"34",hint:"This nonmetal is near #34.",explanation:"Selenium (Se) is element #34."},
  ]},
  { id:19, name:"Mixed Review 1-36", items:[
    {kind:"find",sym:"Ar",name:"Argon",z:18,prompt:"Tap Argon (Ar) on the table.",options:null,answer:"Ar",hint:"Look around period 3, group 18.",explanation:"Argon (Ar) is element #18."},
    {kind:"find",sym:"Ni",name:"Nickel",z:28,prompt:"Tap Nickel (Ni) on the table.",options:null,answer:"Ni",hint:"Look around period 4, group 10.",explanation:"Nickel (Ni) is element #28."},
    {kind:"find",sym:"Se",name:"Selenium",z:34,prompt:"Tap Selenium (Se) on the table.",options:null,answer:"Se",hint:"Look around period 4, group 16.",explanation:"Selenium (Se) is element #34."},
    {kind:"number",sym:"Ar",name:"Argon",z:18,prompt:"What is the atomic number of Argon (Ar)?",options:["17","20","18","19"],answer:"18",hint:"This noble gas is near #18.",explanation:"Argon (Ar) is element #18."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Ca",name:"Calcium",z:20,prompt:"What is the atomic number of Calcium (Ca)?",options:["20","21","19","22"],answer:"20",hint:"This alkaline earth metal is near #20.",explanation:"Calcium (Ca) is element #20."},
    {kind:"symbol",sym:"Ar",name:"Argon",z:18,prompt:"Which symbol belongs to Argon?",options:["Au","Rg","Ar","U"],answer:"Ar",hint:"Argon is a noble gas.",explanation:"Argon (Ar) is element #18."},
    {kind:"symbol",sym:"Ni",name:"Nickel",z:28,prompt:"Which symbol belongs to Nickel?",options:["Ni","Ne","Gd","Fe"],answer:"Ni",hint:"Nickel is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Polonium","Tellurium","Gallium"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"name",sym:"As",name:"Arsenic",z:33,prompt:"Which element has atomic number 33?",options:["Ruthenium","Gadolinium","Germanium","Arsenic"],answer:"Arsenic",hint:"Atomic number 33 is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"find",sym:"Co",name:"Cobalt",z:27,prompt:"Tap Cobalt (Co) on the table.",options:null,answer:"Co",hint:"Look around period 4, group 9.",explanation:"Cobalt (Co) is element #27."},
    {kind:"symbol",sym:"Co",name:"Cobalt",z:27,prompt:"Which symbol belongs to Cobalt?",options:["Hs","Co","Ag","Sg"],answer:"Co",hint:"Cobalt is a transition metal.",explanation:"Cobalt (Co) is element #27."},
  ]},
  { id:20, name:"Milestone 20", items:[
    {kind:"find",sym:"H",name:"Hydrogen",z:1,prompt:"Tap Hydrogen (H) on the table.",options:null,answer:"H",hint:"Look around period 1, group 1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Br",name:"Bromine",z:35,prompt:"Tap Bromine (Br) on the table.",options:null,answer:"Br",hint:"Look around period 4, group 17.",explanation:"Bromine (Br) is element #35."},
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Cl",name:"Chlorine",z:17,prompt:"What is the atomic number of Chlorine (Cl)?",options:["18","16","19","17"],answer:"17",hint:"This halogen is near #17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["Ac","Au","Cl","Re"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Eu","Ag","Dy","V"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Pm","K","Al","Ra"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Berkelium","Germanium","Copernicium","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Zn",name:"Zinc",z:30,prompt:"Which element has atomic number 30?",options:["Chromium","Thorium","Zinc","Niobium"],answer:"Zinc",hint:"Atomic number 30 is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"name",sym:"Kr",name:"Krypton",z:36,prompt:"Which element has atomic number 36?",options:["Krypton","Argon","Iron","Titanium"],answer:"Krypton",hint:"Atomic number 36 is a noble gas.",explanation:"Krypton (Kr) is element #36."},
  ]},
  { id:21, name:"Period 5 Start", items:[
    {kind:"name",sym:"Rb",name:"Rubidium",z:37,prompt:"Which element has atomic number 37?",options:["Potassium","Zirconium","Sodium","Rubidium"],answer:"Rubidium",hint:"Atomic number 37 is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"name",sym:"Sr",name:"Strontium",z:38,prompt:"Which element has atomic number 38?",options:["Vanadium","Chromium","Strontium","Molybdenum"],answer:"Strontium",hint:"Atomic number 38 is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"name",sym:"Y",name:"Yttrium",z:39,prompt:"Which element has atomic number 39?",options:["Thorium","Yttrium","Cadmium","Barium"],answer:"Yttrium",hint:"Atomic number 39 is a transition metal.",explanation:"Yttrium (Y) is element #39."},
    {kind:"name",sym:"Zr",name:"Zirconium",z:40,prompt:"Which element has atomic number 40?",options:["Zirconium","Rhodium","Nickel","Silver"],answer:"Zirconium",hint:"Atomic number 40 is a transition metal.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"symbol",sym:"Rb",name:"Rubidium",z:37,prompt:"Which symbol belongs to Rubidium?",options:["Ru","Mc","Br","Rb"],answer:"Rb",hint:"Rubidium is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"symbol",sym:"Sr",name:"Strontium",z:38,prompt:"Which symbol belongs to Strontium?",options:["Lu","I","Sr","Ge"],answer:"Sr",hint:"Strontium is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"symbol",sym:"Y",name:"Yttrium",z:39,prompt:"Which symbol belongs to Yttrium?",options:["Rh","Y","Am","Na"],answer:"Y",hint:"Yttrium is a transition metal.",explanation:"Yttrium (Y) is element #39."},
    {kind:"symbol",sym:"Zr",name:"Zirconium",z:40,prompt:"Which symbol belongs to Zirconium?",options:["Zr","F","Hs","Nb"],answer:"Zr",hint:"Zirconium is a transition metal.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"number",sym:"Rb",name:"Rubidium",z:37,prompt:"What is the atomic number of Rubidium (Rb)?",options:["38","36","39","37"],answer:"37",hint:"This alkali metal is near #37.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"number",sym:"Sr",name:"Strontium",z:38,prompt:"What is the atomic number of Strontium (Sr)?",options:["37","40","38","39"],answer:"38",hint:"This alkaline earth metal is near #38.",explanation:"Strontium (Sr) is element #38."},
    {kind:"find",sym:"Rb",name:"Rubidium",z:37,prompt:"Tap Rubidium (Rb) on the table.",options:null,answer:"Rb",hint:"Look around period 5, group 1.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"find",sym:"Sr",name:"Strontium",z:38,prompt:"Tap Strontium (Sr) on the table.",options:null,answer:"Sr",hint:"Look around period 5, group 2.",explanation:"Strontium (Sr) is element #38."},
  ]},
  { id:22, name:"Period 5 Middle", items:[
    {kind:"name",sym:"Nb",name:"Niobium",z:41,prompt:"Which element has atomic number 41?",options:["Praseodymium","Astatine","Oxygen","Niobium"],answer:"Niobium",hint:"Atomic number 41 is a transition metal.",explanation:"Niobium (Nb) is element #41."},
    {kind:"name",sym:"Mo",name:"Molybdenum",z:42,prompt:"Which element has atomic number 42?",options:["Rutherfordium","Vanadium","Molybdenum","Fermium"],answer:"Molybdenum",hint:"Atomic number 42 is a transition metal.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"name",sym:"Tc",name:"Technetium",z:43,prompt:"Which element has atomic number 43?",options:["Cobalt","Technetium","Praseodymium","Manganese"],answer:"Technetium",hint:"Atomic number 43 is a transition metal.",explanation:"Technetium (Tc) is element #43."},
    {kind:"name",sym:"Ru",name:"Ruthenium",z:44,prompt:"Which element has atomic number 44?",options:["Ruthenium","Carbon","Calcium","Technetium"],answer:"Ruthenium",hint:"Atomic number 44 is a transition metal.",explanation:"Ruthenium (Ru) is element #44."},
    {kind:"symbol",sym:"Nb",name:"Niobium",z:41,prompt:"Which symbol belongs to Niobium?",options:["N","Na","Au","Nb"],answer:"Nb",hint:"Niobium is a transition metal.",explanation:"Niobium (Nb) is element #41."},
    {kind:"symbol",sym:"Mo",name:"Molybdenum",z:42,prompt:"Which symbol belongs to Molybdenum?",options:["W","Es","Mo","Cr"],answer:"Mo",hint:"Molybdenum is a transition metal.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"symbol",sym:"Tc",name:"Technetium",z:43,prompt:"Which symbol belongs to Technetium?",options:["Ag","Tc","Ho","Lv"],answer:"Tc",hint:"Technetium is a transition metal.",explanation:"Technetium (Tc) is element #43."},
    {kind:"symbol",sym:"Ru",name:"Ruthenium",z:44,prompt:"Which symbol belongs to Ruthenium?",options:["Ru","Kr","Tm","Sr"],answer:"Ru",hint:"Ruthenium is a transition metal.",explanation:"Ruthenium (Ru) is element #44."},
    {kind:"number",sym:"Mo",name:"Molybdenum",z:42,prompt:"What is the atomic number of Molybdenum (Mo)?",options:["41","44","42","43"],answer:"42",hint:"This transition metal is near #42.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"number",sym:"Tc",name:"Technetium",z:43,prompt:"What is the atomic number of Technetium (Tc)?",options:["45","43","44","42"],answer:"43",hint:"This transition metal is near #43.",explanation:"Technetium (Tc) is element #43."},
    {kind:"find",sym:"Mo",name:"Molybdenum",z:42,prompt:"Tap Molybdenum (Mo) on the table.",options:null,answer:"Mo",hint:"Look around period 5, group 6.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"find",sym:"Ru",name:"Ruthenium",z:44,prompt:"Tap Ruthenium (Ru) on the table.",options:null,answer:"Ru",hint:"Look around period 5, group 8.",explanation:"Ruthenium (Ru) is element #44."},
  ]},
  { id:23, name:"Period 5 Metals", items:[
    {kind:"name",sym:"Rh",name:"Rhodium",z:45,prompt:"Which element has atomic number 45?",options:["Niobium","Technetium","Copper","Rhodium"],answer:"Rhodium",hint:"Atomic number 45 is a transition metal.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"name",sym:"Pd",name:"Palladium",z:46,prompt:"Which element has atomic number 46?",options:["Caesium","Fermium","Palladium","Titanium"],answer:"Palladium",hint:"Atomic number 46 is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"name",sym:"Ag",name:"Silver",z:47,prompt:"Which element has atomic number 47?",options:["Scandium","Silver","Erbium","Rubidium"],answer:"Silver",hint:"Atomic number 47 is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"name",sym:"Cd",name:"Cadmium",z:48,prompt:"Which element has atomic number 48?",options:["Cadmium","Bohrium","Gadolinium","Chromium"],answer:"Cadmium",hint:"Atomic number 48 is a transition metal.",explanation:"Cadmium (Cd) is element #48."},
    {kind:"symbol",sym:"Rh",name:"Rhodium",z:45,prompt:"Which symbol belongs to Rhodium?",options:["Mo","Lu","K","Rh"],answer:"Rh",hint:"Rhodium is a transition metal.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"symbol",sym:"Pd",name:"Palladium",z:46,prompt:"Which symbol belongs to Palladium?",options:["Pt","B","Pd","Nh"],answer:"Pd",hint:"Palladium is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Y","Ag","Li","Os"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Cd",name:"Cadmium",z:48,prompt:"Which symbol belongs to Cadmium?",options:["Cd","Se","Ti","B"],answer:"Cd",hint:"Cadmium is a transition metal.",explanation:"Cadmium (Cd) is element #48."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Pd",name:"Palladium",z:46,prompt:"What is the atomic number of Palladium (Pd)?",options:["45","48","46","47"],answer:"46",hint:"This transition metal is near #46.",explanation:"Palladium (Pd) is element #46."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"Pd",name:"Palladium",z:46,prompt:"Tap Palladium (Pd) on the table.",options:null,answer:"Pd",hint:"Look around period 5, group 10.",explanation:"Palladium (Pd) is element #46."},
  ]},
  { id:24, name:"Period 5 End", items:[
    {kind:"name",sym:"In",name:"Indium",z:49,prompt:"Which element has atomic number 49?",options:["Strontium","Lead","Seaborgium","Indium"],answer:"Indium",hint:"Atomic number 49 is a post-transition metal.",explanation:"Indium (In) is element #49."},
    {kind:"name",sym:"Sn",name:"Tin",z:50,prompt:"Which element has atomic number 50?",options:["Antimony","Iodine","Tin","Aluminium"],answer:"Tin",hint:"Atomic number 50 is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"name",sym:"Sb",name:"Antimony",z:51,prompt:"Which element has atomic number 51?",options:["Copernicium","Antimony","Erbium","Einsteinium"],answer:"Antimony",hint:"Atomic number 51 is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"name",sym:"Te",name:"Tellurium",z:52,prompt:"Which element has atomic number 52?",options:["Tellurium","Iodine","Carbon","Rhodium"],answer:"Tellurium",hint:"Atomic number 52 is a metalloid.",explanation:"Tellurium (Te) is element #52."},
    {kind:"name",sym:"I",name:"Iodine",z:53,prompt:"Which element has atomic number 53?",options:["Fluorine","Chromium","Dubnium","Iodine"],answer:"Iodine",hint:"Atomic number 53 is a halogen.",explanation:"Iodine (I) is element #53."},
    {kind:"name",sym:"Xe",name:"Xenon",z:54,prompt:"Which element has atomic number 54?",options:["Indium","Radon","Xenon","Cadmium"],answer:"Xenon",hint:"Atomic number 54 is a noble gas.",explanation:"Xenon (Xe) is element #54."},
    {kind:"symbol",sym:"In",name:"Indium",z:49,prompt:"Which symbol belongs to Indium?",options:["Co","Pb","Nb","In"],answer:"In",hint:"Indium is a post-transition metal.",explanation:"Indium (In) is element #49."},
    {kind:"symbol",sym:"Sb",name:"Antimony",z:51,prompt:"Which symbol belongs to Antimony?",options:["Pa","Sb","Po","Xe"],answer:"Sb",hint:"Antimony is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"symbol",sym:"Te",name:"Tellurium",z:52,prompt:"Which symbol belongs to Tellurium?",options:["Te","K","Nd","Na"],answer:"Te",hint:"Tellurium is a metalloid.",explanation:"Tellurium (Te) is element #52."},
    {kind:"number",sym:"Sn",name:"Tin",z:50,prompt:"What is the atomic number of Tin (Sn)?",options:["49","52","50","51"],answer:"50",hint:"This post-transition metal is near #50.",explanation:"Tin (Sn) is element #50."},
    {kind:"number",sym:"Xe",name:"Xenon",z:54,prompt:"What is the atomic number of Xenon (Xe)?",options:["53","56","54","55"],answer:"54",hint:"This noble gas is near #54.",explanation:"Xenon (Xe) is element #54."},
    {kind:"find",sym:"I",name:"Iodine",z:53,prompt:"Tap Iodine (I) on the table.",options:null,answer:"I",hint:"Look around period 5, group 17.",explanation:"Iodine (I) is element #53."},
  ]},
  { id:25, name:"Noble Gas Family", items:[
    {kind:"find",sym:"He",name:"Helium",z:2,prompt:"Tap Helium (He) on the table.",options:null,answer:"He",hint:"Look around period 1, group 18.",explanation:"Helium (He) is element #2."},
    {kind:"find",sym:"Ne",name:"Neon",z:10,prompt:"Tap Neon (Ne) on the table.",options:null,answer:"Ne",hint:"Look around period 2, group 18.",explanation:"Neon (Ne) is element #10."},
    {kind:"find",sym:"Ar",name:"Argon",z:18,prompt:"Tap Argon (Ar) on the table.",options:null,answer:"Ar",hint:"Look around period 3, group 18.",explanation:"Argon (Ar) is element #18."},
    {kind:"find",sym:"Kr",name:"Krypton",z:36,prompt:"Tap Krypton (Kr) on the table.",options:null,answer:"Kr",hint:"Look around period 4, group 18.",explanation:"Krypton (Kr) is element #36."},
    {kind:"find",sym:"Xe",name:"Xenon",z:54,prompt:"Tap Xenon (Xe) on the table.",options:null,answer:"Xe",hint:"Look around period 5, group 18.",explanation:"Xenon (Xe) is element #54."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Selenium","Curium","Radon","Darmstadtium"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"symbol",sym:"Xe",name:"Xenon",z:54,prompt:"Which symbol belongs to Xenon?",options:["V","Ni","Xe","Cd"],answer:"Xe",hint:"Xenon is a noble gas.",explanation:"Xenon (Xe) is element #54."},
    {kind:"symbol",sym:"Rn",name:"Radon",z:86,prompt:"Which symbol belongs to Radon?",options:["Pa","Nh","Rn","Tl"],answer:"Rn",hint:"Radon is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"He",name:"Helium",z:2,prompt:"What is the atomic number of Helium (He)?",options:["1","4","2","3"],answer:"2",hint:"This noble gas is near #2.",explanation:"Helium (He) is element #2."},
    {kind:"number",sym:"Ne",name:"Neon",z:10,prompt:"What is the atomic number of Neon (Ne)?",options:["9","12","10","11"],answer:"10",hint:"This noble gas is near #10.",explanation:"Neon (Ne) is element #10."},
    {kind:"number",sym:"Ar",name:"Argon",z:18,prompt:"What is the atomic number of Argon (Ar)?",options:["17","20","18","19"],answer:"18",hint:"This noble gas is near #18.",explanation:"Argon (Ar) is element #18."},
    {kind:"number",sym:"Kr",name:"Krypton",z:36,prompt:"What is the atomic number of Krypton (Kr)?",options:["36","37","35","38"],answer:"36",hint:"This noble gas is near #36.",explanation:"Krypton (Kr) is element #36."},
  ]},
  { id:26, name:"Halogen Family", items:[
    {kind:"find",sym:"F",name:"Fluorine",z:9,prompt:"Tap Fluorine (F) on the table.",options:null,answer:"F",hint:"Look around period 2, group 17.",explanation:"Fluorine (F) is element #9."},
    {kind:"find",sym:"Cl",name:"Chlorine",z:17,prompt:"Tap Chlorine (Cl) on the table.",options:null,answer:"Cl",hint:"Look around period 3, group 17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"find",sym:"Br",name:"Bromine",z:35,prompt:"Tap Bromine (Br) on the table.",options:null,answer:"Br",hint:"Look around period 4, group 17.",explanation:"Bromine (Br) is element #35."},
    {kind:"find",sym:"I",name:"Iodine",z:53,prompt:"Tap Iodine (I) on the table.",options:null,answer:"I",hint:"Look around period 5, group 17.",explanation:"Iodine (I) is element #53."},
    {kind:"name",sym:"At",name:"Astatine",z:85,prompt:"Which element has atomic number 85?",options:["Ytterbium","Iodine","Fluorine","Astatine"],answer:"Astatine",hint:"Atomic number 85 is a halogen.",explanation:"Astatine (At) is element #85."},
    {kind:"symbol",sym:"At",name:"Astatine",z:85,prompt:"Which symbol belongs to Astatine?",options:["Pm","Nh","La","At"],answer:"At",hint:"Astatine is a halogen.",explanation:"Astatine (At) is element #85."},
    {kind:"number",sym:"Br",name:"Bromine",z:35,prompt:"What is the atomic number of Bromine (Br)?",options:["37","35","36","34"],answer:"35",hint:"This halogen is near #35.",explanation:"Bromine (Br) is element #35."},
    {kind:"number",sym:"I",name:"Iodine",z:53,prompt:"What is the atomic number of Iodine (I)?",options:["54","52","55","53"],answer:"53",hint:"This halogen is near #53.",explanation:"Iodine (I) is element #53."},
    {kind:"number",sym:"At",name:"Astatine",z:85,prompt:"What is the atomic number of Astatine (At)?",options:["86","84","87","85"],answer:"85",hint:"This halogen is near #85.",explanation:"Astatine (At) is element #85."},
    {kind:"symbol",sym:"I",name:"Iodine",z:53,prompt:"Which symbol belongs to Iodine?",options:["Ra","Bh","Cl","I"],answer:"I",hint:"Iodine is a halogen.",explanation:"Iodine (I) is element #53."},
    {kind:"name",sym:"Br",name:"Bromine",z:35,prompt:"Which element has atomic number 35?",options:["Iron","Bromine","Rhodium","Tennessine"],answer:"Bromine",hint:"Atomic number 35 is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"symbol",sym:"Br",name:"Bromine",z:35,prompt:"Which symbol belongs to Bromine?",options:["Mg","Br","Bi","Ni"],answer:"Br",hint:"Bromine is a halogen.",explanation:"Bromine (Br) is element #35."},
  ]},
  { id:27, name:"Alkali & Alkaline Earth", items:[
    {kind:"find",sym:"Li",name:"Lithium",z:3,prompt:"Tap Lithium (Li) on the table.",options:null,answer:"Li",hint:"Look around period 2, group 1.",explanation:"Lithium (Li) is element #3."},
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"K",name:"Potassium",z:19,prompt:"Tap Potassium (K) on the table.",options:null,answer:"K",hint:"Look around period 4, group 1.",explanation:"Potassium (K) is element #19."},
    {kind:"find",sym:"Rb",name:"Rubidium",z:37,prompt:"Tap Rubidium (Rb) on the table.",options:null,answer:"Rb",hint:"Look around period 5, group 1.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"find",sym:"Be",name:"Beryllium",z:4,prompt:"Tap Beryllium (Be) on the table.",options:null,answer:"Be",hint:"Look around period 2, group 2.",explanation:"Beryllium (Be) is element #4."},
    {kind:"find",sym:"Mg",name:"Magnesium",z:12,prompt:"Tap Magnesium (Mg) on the table.",options:null,answer:"Mg",hint:"Look around period 3, group 2.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"find",sym:"Ca",name:"Calcium",z:20,prompt:"Tap Calcium (Ca) on the table.",options:null,answer:"Ca",hint:"Look around period 4, group 2.",explanation:"Calcium (Ca) is element #20."},
    {kind:"find",sym:"Sr",name:"Strontium",z:38,prompt:"Tap Strontium (Sr) on the table.",options:null,answer:"Sr",hint:"Look around period 5, group 2.",explanation:"Strontium (Sr) is element #38."},
    {kind:"name",sym:"Rb",name:"Rubidium",z:37,prompt:"Which element has atomic number 37?",options:["Caesium","Roentgenium","Copper","Rubidium"],answer:"Rubidium",hint:"Atomic number 37 is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"name",sym:"Sr",name:"Strontium",z:38,prompt:"Which element has atomic number 38?",options:["Barium","Gold","Strontium","Phosphorus"],answer:"Strontium",hint:"Atomic number 38 is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"symbol",sym:"Rb",name:"Rubidium",z:37,prompt:"Which symbol belongs to Rubidium?",options:["Fr","Ge","Zn","Rb"],answer:"Rb",hint:"Rubidium is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"symbol",sym:"Sr",name:"Strontium",z:38,prompt:"Which symbol belongs to Strontium?",options:["Pu","Se","Sr","Mc"],answer:"Sr",hint:"Strontium is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
  ]},
  { id:28, name:"Metalloids", items:[
    {kind:"name",sym:"B",name:"Boron",z:5,prompt:"Which element has atomic number 5?",options:["Argon","Fluorine","Osmium","Boron"],answer:"Boron",hint:"Atomic number 5 is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"name",sym:"Si",name:"Silicon",z:14,prompt:"Which element has atomic number 14?",options:["Ytterbium","Neodymium","Silicon","Boron"],answer:"Silicon",hint:"Atomic number 14 is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Carbon","Californium","Arsenic"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"name",sym:"As",name:"Arsenic",z:33,prompt:"Which element has atomic number 33?",options:["Caesium","Carbon","Antimony","Arsenic"],answer:"Arsenic",hint:"Atomic number 33 is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"name",sym:"Sb",name:"Antimony",z:51,prompt:"Which element has atomic number 51?",options:["Livermorium","Antimony","Neon","Cadmium"],answer:"Antimony",hint:"Atomic number 51 is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"name",sym:"Te",name:"Tellurium",z:52,prompt:"Which element has atomic number 52?",options:["Tellurium","Bromine","Nobelium","Copernicium"],answer:"Tellurium",hint:"Atomic number 52 is a metalloid.",explanation:"Tellurium (Te) is element #52."},
    {kind:"symbol",sym:"B",name:"Boron",z:5,prompt:"Which symbol belongs to Boron?",options:["Rn","Br","Ne","B"],answer:"B",hint:"Boron is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"symbol",sym:"Ge",name:"Germanium",z:32,prompt:"Which symbol belongs to Germanium?",options:["Ge","Pt","Se","Ni"],answer:"Ge",hint:"Germanium is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"Sb",name:"Antimony",z:51,prompt:"Which symbol belongs to Antimony?",options:["Sg","Sb","V","At"],answer:"Sb",hint:"Antimony is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"number",sym:"Si",name:"Silicon",z:14,prompt:"What is the atomic number of Silicon (Si)?",options:["13","16","14","15"],answer:"14",hint:"This metalloid is near #14.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"As",name:"Arsenic",z:33,prompt:"What is the atomic number of Arsenic (As)?",options:["34","32","35","33"],answer:"33",hint:"This metalloid is near #33.",explanation:"Arsenic (As) is element #33."},
    {kind:"find",sym:"Si",name:"Silicon",z:14,prompt:"Tap Silicon (Si) on the table.",options:null,answer:"Si",hint:"Look around period 3, group 14.",explanation:"Silicon (Si) is element #14."},
  ]},
  { id:29, name:"Mixed Periods 1-5", items:[
    {kind:"find",sym:"Y",name:"Yttrium",z:39,prompt:"Tap Yttrium (Y) on the table.",options:null,answer:"Y",hint:"Look around period 5, group 3.",explanation:"Yttrium (Y) is element #39."},
    {kind:"find",sym:"Zr",name:"Zirconium",z:40,prompt:"Tap Zirconium (Zr) on the table.",options:null,answer:"Zr",hint:"Look around period 5, group 4.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"find",sym:"Sn",name:"Tin",z:50,prompt:"Tap Tin (Sn) on the table.",options:null,answer:"Sn",hint:"Look around period 5, group 14.",explanation:"Tin (Sn) is element #50."},
    {kind:"find",sym:"Te",name:"Tellurium",z:52,prompt:"Tap Tellurium (Te) on the table.",options:null,answer:"Te",hint:"Look around period 5, group 16.",explanation:"Tellurium (Te) is element #52."},
    {kind:"number",sym:"Y",name:"Yttrium",z:39,prompt:"What is the atomic number of Yttrium (Y)?",options:["41","39","40","38"],answer:"39",hint:"This transition metal is near #39.",explanation:"Yttrium (Y) is element #39."},
    {kind:"number",sym:"Zr",name:"Zirconium",z:40,prompt:"What is the atomic number of Zirconium (Zr)?",options:["40","41","39","42"],answer:"40",hint:"This transition metal is near #40.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"symbol",sym:"Y",name:"Yttrium",z:39,prompt:"Which symbol belongs to Yttrium?",options:["Kr","Y","Mg","Ti"],answer:"Y",hint:"Yttrium is a transition metal.",explanation:"Yttrium (Y) is element #39."},
    {kind:"symbol",sym:"Zr",name:"Zirconium",z:40,prompt:"Which symbol belongs to Zirconium?",options:["Zr","Sg","Xe","Ge"],answer:"Zr",hint:"Zirconium is a transition metal.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"name",sym:"Mo",name:"Molybdenum",z:42,prompt:"Which element has atomic number 42?",options:["Copper","Scandium","Molybdenum","Meitnerium"],answer:"Molybdenum",hint:"Atomic number 42 is a transition metal.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"name",sym:"Cd",name:"Cadmium",z:48,prompt:"Which element has atomic number 48?",options:["Cadmium","Neptunium","Rhenium","Dubnium"],answer:"Cadmium",hint:"Atomic number 48 is a transition metal.",explanation:"Cadmium (Cd) is element #48."},
    {kind:"symbol",sym:"Mo",name:"Molybdenum",z:42,prompt:"Which symbol belongs to Molybdenum?",options:["Zr","Ac","Mo","Se"],answer:"Mo",hint:"Molybdenum is a transition metal.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"number",sym:"Cd",name:"Cadmium",z:48,prompt:"What is the atomic number of Cadmium (Cd)?",options:["48","49","47","50"],answer:"48",hint:"This transition metal is near #48.",explanation:"Cadmium (Cd) is element #48."},
  ]},
  { id:30, name:"Milestone 30", items:[
    {kind:"find",sym:"Rb",name:"Rubidium",z:37,prompt:"Tap Rubidium (Rb) on the table.",options:null,answer:"Rb",hint:"Look around period 5, group 1.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"Xe",name:"Xenon",z:54,prompt:"Tap Xenon (Xe) on the table.",options:null,answer:"Xe",hint:"Look around period 5, group 18.",explanation:"Xenon (Xe) is element #54."},
    {kind:"number",sym:"Rb",name:"Rubidium",z:37,prompt:"What is the atomic number of Rubidium (Rb)?",options:["38","36","39","37"],answer:"37",hint:"This alkali metal is near #37.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"I",name:"Iodine",z:53,prompt:"What is the atomic number of Iodine (I)?",options:["54","52","55","53"],answer:"53",hint:"This halogen is near #53.",explanation:"Iodine (I) is element #53."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Ru","Ag","Cn","Fl"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Xe",name:"Xenon",z:54,prompt:"Which symbol belongs to Xenon?",options:["Am","Cd","Xe","Pr"],answer:"Xe",hint:"Xenon is a noble gas.",explanation:"Xenon (Xe) is element #54."},
    {kind:"symbol",sym:"Sn",name:"Tin",z:50,prompt:"Which symbol belongs to Tin?",options:["Ba","Og","Sn","Sb"],answer:"Sn",hint:"Tin is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"name",sym:"Pd",name:"Palladium",z:46,prompt:"Which element has atomic number 46?",options:["Manganese","Zinc","Palladium","Sulfur"],answer:"Palladium",hint:"Atomic number 46 is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"name",sym:"Tc",name:"Technetium",z:43,prompt:"Which element has atomic number 43?",options:["Copper","Technetium","Manganese","Yttrium"],answer:"Technetium",hint:"Atomic number 43 is a transition metal.",explanation:"Technetium (Tc) is element #43."},
    {kind:"name",sym:"In",name:"Indium",z:49,prompt:"Which element has atomic number 49?",options:["Gadolinium","Zirconium","Manganese","Indium"],answer:"Indium",hint:"Atomic number 49 is a post-transition metal.",explanation:"Indium (In) is element #49."},
  ]},
  { id:31, name:"Period 6 Start", items:[
    {kind:"name",sym:"Cs",name:"Caesium",z:55,prompt:"Which element has atomic number 55?",options:["Technetium","Caesium","Hydrogen","Lutetium"],answer:"Caesium",hint:"Atomic number 55 is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
    {kind:"name",sym:"Ba",name:"Barium",z:56,prompt:"Which element has atomic number 56?",options:["Barium","Copernicium","Terbium","Antimony"],answer:"Barium",hint:"Atomic number 56 is a alkaline earth metal.",explanation:"Barium (Ba) is element #56."},
    {kind:"name",sym:"Hf",name:"Hafnium",z:72,prompt:"Which element has atomic number 72?",options:["Hafnium","Vanadium","Manganese","Scandium"],answer:"Hafnium",hint:"Atomic number 72 is a transition metal.",explanation:"Hafnium (Hf) is element #72."},
    {kind:"name",sym:"Ta",name:"Tantalum",z:73,prompt:"Which element has atomic number 73?",options:["Vanadium","Boron","Aluminium","Tantalum"],answer:"Tantalum",hint:"Atomic number 73 is a transition metal.",explanation:"Tantalum (Ta) is element #73."},
    {kind:"symbol",sym:"Cs",name:"Caesium",z:55,prompt:"Which symbol belongs to Caesium?",options:["Tc","Cs","Pb","Sb"],answer:"Cs",hint:"Caesium is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
    {kind:"symbol",sym:"Ba",name:"Barium",z:56,prompt:"Which symbol belongs to Barium?",options:["Ba","Rb","Lr","Y"],answer:"Ba",hint:"Barium is a alkaline earth metal.",explanation:"Barium (Ba) is element #56."},
    {kind:"symbol",sym:"Hf",name:"Hafnium",z:72,prompt:"Which symbol belongs to Hafnium?",options:["Hf","La","Ga","Yb"],answer:"Hf",hint:"Hafnium is a transition metal.",explanation:"Hafnium (Hf) is element #72."},
    {kind:"symbol",sym:"Ta",name:"Tantalum",z:73,prompt:"Which symbol belongs to Tantalum?",options:["Au","Db","Mc","Ta"],answer:"Ta",hint:"Tantalum is a transition metal.",explanation:"Tantalum (Ta) is element #73."},
    {kind:"number",sym:"Cs",name:"Caesium",z:55,prompt:"What is the atomic number of Caesium (Cs)?",options:["57","55","56","54"],answer:"55",hint:"This alkali metal is near #55.",explanation:"Caesium (Cs) is element #55."},
    {kind:"number",sym:"Ba",name:"Barium",z:56,prompt:"What is the atomic number of Barium (Ba)?",options:["56","57","55","58"],answer:"56",hint:"This alkaline earth metal is near #56.",explanation:"Barium (Ba) is element #56."},
    {kind:"find",sym:"Cs",name:"Caesium",z:55,prompt:"Tap Caesium (Cs) on the table.",options:null,answer:"Cs",hint:"Look around period 6, group 1.",explanation:"Caesium (Cs) is element #55."},
    {kind:"find",sym:"Ba",name:"Barium",z:56,prompt:"Tap Barium (Ba) on the table.",options:null,answer:"Ba",hint:"Look around period 6, group 2.",explanation:"Barium (Ba) is element #56."},
  ]},
  { id:32, name:"Heavy Transition Metals", items:[
    {kind:"name",sym:"W",name:"Tungsten",z:74,prompt:"Which element has atomic number 74?",options:["Dubnium","Lanthanum","Tungsten","Titanium"],answer:"Tungsten",hint:"Atomic number 74 is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"name",sym:"Re",name:"Rhenium",z:75,prompt:"Which element has atomic number 75?",options:["Manganese","Rhenium","Oganesson","Erbium"],answer:"Rhenium",hint:"Atomic number 75 is a transition metal.",explanation:"Rhenium (Re) is element #75."},
    {kind:"name",sym:"Os",name:"Osmium",z:76,prompt:"Which element has atomic number 76?",options:["Osmium","Tantalum","Promethium","Antimony"],answer:"Osmium",hint:"Atomic number 76 is a transition metal.",explanation:"Osmium (Os) is element #76."},
    {kind:"name",sym:"Ir",name:"Iridium",z:77,prompt:"Which element has atomic number 77?",options:["Lithium","Neodymium","Rhodium","Iridium"],answer:"Iridium",hint:"Atomic number 77 is a transition metal.",explanation:"Iridium (Ir) is element #77."},
    {kind:"symbol",sym:"W",name:"Tungsten",z:74,prompt:"Which symbol belongs to Tungsten?",options:["Ac","Os","W","In"],answer:"W",hint:"Tungsten is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"symbol",sym:"Re",name:"Rhenium",z:75,prompt:"Which symbol belongs to Rhenium?",options:["N","Re","Rn","Hg"],answer:"Re",hint:"Rhenium is a transition metal.",explanation:"Rhenium (Re) is element #75."},
    {kind:"symbol",sym:"Os",name:"Osmium",z:76,prompt:"Which symbol belongs to Osmium?",options:["Os","Er","Ce","Tl"],answer:"Os",hint:"Osmium is a transition metal.",explanation:"Osmium (Os) is element #76."},
    {kind:"symbol",sym:"Ir",name:"Iridium",z:77,prompt:"Which symbol belongs to Iridium?",options:["Ni","Se","Tm","Ir"],answer:"Ir",hint:"Iridium is a transition metal.",explanation:"Iridium (Ir) is element #77."},
    {kind:"number",sym:"W",name:"Tungsten",z:74,prompt:"What is the atomic number of Tungsten (W)?",options:["73","76","74","75"],answer:"74",hint:"This transition metal is near #74.",explanation:"Tungsten (W) is element #74."},
    {kind:"number",sym:"Os",name:"Osmium",z:76,prompt:"What is the atomic number of Osmium (Os)?",options:["76","77","75","78"],answer:"76",hint:"This transition metal is near #76.",explanation:"Osmium (Os) is element #76."},
    {kind:"find",sym:"W",name:"Tungsten",z:74,prompt:"Tap Tungsten (W) on the table.",options:null,answer:"W",hint:"Look around period 6, group 6.",explanation:"Tungsten (W) is element #74."},
    {kind:"find",sym:"Ir",name:"Iridium",z:77,prompt:"Tap Iridium (Ir) on the table.",options:null,answer:"Ir",hint:"Look around period 6, group 9.",explanation:"Iridium (Ir) is element #77."},
  ]},
  { id:33, name:"Platinum Group", items:[
    {kind:"name",sym:"Ru",name:"Ruthenium",z:44,prompt:"Which element has atomic number 44?",options:["Ruthenium","Tantalum","Magnesium","Rhenium"],answer:"Ruthenium",hint:"Atomic number 44 is a transition metal.",explanation:"Ruthenium (Ru) is element #44."},
    {kind:"name",sym:"Rh",name:"Rhodium",z:45,prompt:"Which element has atomic number 45?",options:["Hassium","Niobium","Calcium","Rhodium"],answer:"Rhodium",hint:"Atomic number 45 is a transition metal.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"name",sym:"Pd",name:"Palladium",z:46,prompt:"Which element has atomic number 46?",options:["Titanium","Silicon","Palladium","Hassium"],answer:"Palladium",hint:"Atomic number 46 is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"name",sym:"Os",name:"Osmium",z:76,prompt:"Which element has atomic number 76?",options:["Osmium","Titanium","Strontium","Scandium"],answer:"Osmium",hint:"Atomic number 76 is a transition metal.",explanation:"Osmium (Os) is element #76."},
    {kind:"name",sym:"Ir",name:"Iridium",z:77,prompt:"Which element has atomic number 77?",options:["Platinum","Yttrium","Chromium","Iridium"],answer:"Iridium",hint:"Atomic number 77 is a transition metal.",explanation:"Iridium (Ir) is element #77."},
    {kind:"name",sym:"Pt",name:"Platinum",z:78,prompt:"Which element has atomic number 78?",options:["Chromium","Gadolinium","Platinum","Mendelevium"],answer:"Platinum",hint:"Atomic number 78 is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"symbol",sym:"Pt",name:"Platinum",z:78,prompt:"Which symbol belongs to Platinum?",options:["Nb","At","Pt","Cl"],answer:"Pt",hint:"Platinum is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"symbol",sym:"Pd",name:"Palladium",z:46,prompt:"Which symbol belongs to Palladium?",options:["Zr","Th","Pd","O"],answer:"Pd",hint:"Palladium is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"number",sym:"Ir",name:"Iridium",z:77,prompt:"What is the atomic number of Iridium (Ir)?",options:["78","76","79","77"],answer:"77",hint:"This transition metal is near #77.",explanation:"Iridium (Ir) is element #77."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Pd",name:"Palladium",z:46,prompt:"Tap Palladium (Pd) on the table.",options:null,answer:"Pd",hint:"Look around period 5, group 10.",explanation:"Palladium (Pd) is element #46."},
  ]},
  { id:34, name:"Period 6 End", items:[
    {kind:"name",sym:"Pt",name:"Platinum",z:78,prompt:"Which element has atomic number 78?",options:["Dysprosium","Scandium","Platinum","Flerovium"],answer:"Platinum",hint:"Atomic number 78 is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"name",sym:"Au",name:"Gold",z:79,prompt:"Which element has atomic number 79?",options:["Flerovium","Gold","Iron","Plutonium"],answer:"Gold",hint:"Atomic number 79 is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"name",sym:"Hg",name:"Mercury",z:80,prompt:"Which element has atomic number 80?",options:["Mercury","Molybdenum","Chromium","Sodium"],answer:"Mercury",hint:"Atomic number 80 is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"name",sym:"Tl",name:"Thallium",z:81,prompt:"Which element has atomic number 81?",options:["Gallium","Fluorine","Moscovium","Thallium"],answer:"Thallium",hint:"Atomic number 81 is a post-transition metal.",explanation:"Thallium (Tl) is element #81."},
    {kind:"name",sym:"Pb",name:"Lead",z:82,prompt:"Which element has atomic number 82?",options:["Thulium","Thallium","Lead","Gallium"],answer:"Lead",hint:"Atomic number 82 is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"name",sym:"Bi",name:"Bismuth",z:83,prompt:"Which element has atomic number 83?",options:["Lutetium","Bismuth","Cerium","Tennessine"],answer:"Bismuth",hint:"Atomic number 83 is a post-transition metal.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"symbol",sym:"Tl",name:"Thallium",z:81,prompt:"Which symbol belongs to Thallium?",options:["Pt","Am","Ac","Tl"],answer:"Tl",hint:"Thallium is a post-transition metal.",explanation:"Thallium (Tl) is element #81."},
    {kind:"symbol",sym:"Bi",name:"Bismuth",z:83,prompt:"Which symbol belongs to Bismuth?",options:["Np","Bi","B","Cn"],answer:"Bi",hint:"Bismuth is a post-transition metal.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"number",sym:"Hg",name:"Mercury",z:80,prompt:"What is the atomic number of Mercury (Hg)?",options:["80","81","79","82"],answer:"80",hint:"This transition metal is near #80.",explanation:"Mercury (Hg) is element #80."},
    {kind:"number",sym:"Pb",name:"Lead",z:82,prompt:"What is the atomic number of Lead (Pb)?",options:["81","84","82","83"],answer:"82",hint:"This post-transition metal is near #82.",explanation:"Lead (Pb) is element #82."},
    {kind:"find",sym:"Hg",name:"Mercury",z:80,prompt:"Tap Mercury (Hg) on the table.",options:null,answer:"Hg",hint:"Look around period 6, group 12.",explanation:"Mercury (Hg) is element #80."},
    {kind:"find",sym:"Pb",name:"Lead",z:82,prompt:"Tap Lead (Pb) on the table.",options:null,answer:"Pb",hint:"Look around period 6, group 14.",explanation:"Lead (Pb) is element #82."},
  ]},
  { id:35, name:"Period 6 Finish", items:[
    {kind:"name",sym:"Po",name:"Polonium",z:84,prompt:"Which element has atomic number 84?",options:["Polonium","Europium","Hassium","Sulfur"],answer:"Polonium",hint:"Atomic number 84 is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"name",sym:"At",name:"Astatine",z:85,prompt:"Which element has atomic number 85?",options:["Aluminium","Nihonium","Bohrium","Astatine"],answer:"Astatine",hint:"Atomic number 85 is a halogen.",explanation:"Astatine (At) is element #85."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Americium","Neptunium","Radon","Xenon"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"symbol",sym:"Po",name:"Polonium",z:84,prompt:"Which symbol belongs to Polonium?",options:["Po","Bh","Ge","Cf"],answer:"Po",hint:"Polonium is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"symbol",sym:"At",name:"Astatine",z:85,prompt:"Which symbol belongs to Astatine?",options:["Ar","Pt","Hf","At"],answer:"At",hint:"Astatine is a halogen.",explanation:"Astatine (At) is element #85."},
    {kind:"symbol",sym:"Rn",name:"Radon",z:86,prompt:"Which symbol belongs to Radon?",options:["Am","Re","Rn","Cd"],answer:"Rn",hint:"Radon is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"Po",name:"Polonium",z:84,prompt:"What is the atomic number of Polonium (Po)?",options:["84","85","83","86"],answer:"84",hint:"This post-transition metal is near #84.",explanation:"Polonium (Po) is element #84."},
    {kind:"number",sym:"Rn",name:"Radon",z:86,prompt:"What is the atomic number of Radon (Rn)?",options:["85","88","86","87"],answer:"86",hint:"This noble gas is near #86.",explanation:"Radon (Rn) is element #86."},
    {kind:"find",sym:"Po",name:"Polonium",z:84,prompt:"Tap Polonium (Po) on the table.",options:null,answer:"Po",hint:"Look around period 6, group 16.",explanation:"Polonium (Po) is element #84."},
    {kind:"find",sym:"Rn",name:"Radon",z:86,prompt:"Tap Radon (Rn) on the table.",options:null,answer:"Rn",hint:"Look around period 6, group 18.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"Bi",name:"Bismuth",z:83,prompt:"What is the atomic number of Bismuth (Bi)?",options:["85","83","84","82"],answer:"83",hint:"This post-transition metal is near #83.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"name",sym:"Tl",name:"Thallium",z:81,prompt:"Which element has atomic number 81?",options:["Indium","Lithium","Livermorium","Thallium"],answer:"Thallium",hint:"Atomic number 81 is a post-transition metal.",explanation:"Thallium (Tl) is element #81."},
  ]},
  { id:36, name:"Common Compounds Elements", items:[
    {kind:"name",sym:"Na",name:"Sodium",z:11,prompt:"Which element has atomic number 11?",options:["Bromine","Sodium","Vanadium","Copernicium"],answer:"Sodium",hint:"Atomic number 11 is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"name",sym:"Cl",name:"Chlorine",z:17,prompt:"Which element has atomic number 17?",options:["Thulium","Iron","Zirconium","Chlorine"],answer:"Chlorine",hint:"Atomic number 17 is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"name",sym:"H",name:"Hydrogen",z:1,prompt:"Which element has atomic number 1?",options:["Ruthenium","Lithium","Potassium","Hydrogen"],answer:"Hydrogen",hint:"Atomic number 1 is a nonmetal.",explanation:"Hydrogen (H) is element #1."},
    {kind:"name",sym:"O",name:"Oxygen",z:8,prompt:"Which element has atomic number 8?",options:["Oxygen","Copper","Vanadium","Californium"],answer:"Oxygen",hint:"Atomic number 8 is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"name",sym:"C",name:"Carbon",z:6,prompt:"Which element has atomic number 6?",options:["Lithium","Selenium","Carbon","Lutetium"],answer:"Carbon",hint:"Atomic number 6 is a nonmetal.",explanation:"Carbon (C) is element #6."},
    {kind:"name",sym:"Ca",name:"Calcium",z:20,prompt:"Which element has atomic number 20?",options:["Calcium","Gallium","Lithium","Oxygen"],answer:"Calcium",hint:"Atomic number 20 is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"symbol",sym:"Cl",name:"Chlorine",z:17,prompt:"Which symbol belongs to Chlorine?",options:["Au","Ts","Cs","Cl"],answer:"Cl",hint:"Chlorine is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["Fm","Na","Be","Sb"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Cl",name:"Chlorine",z:17,prompt:"What is the atomic number of Chlorine (Cl)?",options:["18","16","19","17"],answer:"17",hint:"This halogen is near #17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"Cl",name:"Chlorine",z:17,prompt:"Tap Chlorine (Cl) on the table.",options:null,answer:"Cl",hint:"Look around period 3, group 17.",explanation:"Chlorine (Cl) is element #17."},
  ]},
  { id:37, name:"Tech Metals", items:[
    {kind:"name",sym:"Si",name:"Silicon",z:14,prompt:"Which element has atomic number 14?",options:["Carbon","Seaborgium","Silicon","Samarium"],answer:"Silicon",hint:"Atomic number 14 is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Chlorine","Chromium","Caesium","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Al",name:"Aluminium",z:13,prompt:"Which element has atomic number 13?",options:["Yttrium","Copernicium","Boron","Aluminium"],answer:"Aluminium",hint:"Atomic number 13 is a post-transition metal.",explanation:"Aluminium (Al) is element #13."},
    {kind:"name",sym:"Ga",name:"Gallium",z:31,prompt:"Which element has atomic number 31?",options:["Fermium","Gallium","Livermorium","Lead"],answer:"Gallium",hint:"Atomic number 31 is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Seaborgium","Dysprosium","Boron"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"Si",name:"Silicon",z:14,prompt:"Which symbol belongs to Silicon?",options:["Au","Ni","Si","N"],answer:"Si",hint:"Silicon is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"symbol",sym:"Ga",name:"Gallium",z:31,prompt:"Which symbol belongs to Gallium?",options:["Fe","Ga","Xe","Am"],answer:"Ga",hint:"Gallium is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"symbol",sym:"Ge",name:"Germanium",z:32,prompt:"Which symbol belongs to Germanium?",options:["Ge","Nb","Hf","Se"],answer:"Ge",hint:"Germanium is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"number",sym:"Si",name:"Silicon",z:14,prompt:"What is the atomic number of Silicon (Si)?",options:["13","16","14","15"],answer:"14",hint:"This metalloid is near #14.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"Ga",name:"Gallium",z:31,prompt:"What is the atomic number of Gallium (Ga)?",options:["33","31","32","30"],answer:"31",hint:"This post-transition metal is near #31.",explanation:"Gallium (Ga) is element #31."},
    {kind:"find",sym:"Si",name:"Silicon",z:14,prompt:"Tap Silicon (Si) on the table.",options:null,answer:"Si",hint:"Look around period 3, group 14.",explanation:"Silicon (Si) is element #14."},
    {kind:"find",sym:"Ga",name:"Gallium",z:31,prompt:"Tap Gallium (Ga) on the table.",options:null,answer:"Ga",hint:"Look around period 4, group 13.",explanation:"Gallium (Ga) is element #31."},
  ]},
  { id:38, name:"Biology Elements", items:[
    {kind:"name",sym:"C",name:"Carbon",z:6,prompt:"Which element has atomic number 6?",options:["Chlorine","Nitrogen","Carbon","Gold"],answer:"Carbon",hint:"Atomic number 6 is a nonmetal.",explanation:"Carbon (C) is element #6."},
    {kind:"name",sym:"H",name:"Hydrogen",z:1,prompt:"Which element has atomic number 1?",options:["Magnesium","Selenium","Nitrogen","Hydrogen"],answer:"Hydrogen",hint:"Atomic number 1 is a nonmetal.",explanation:"Hydrogen (H) is element #1."},
    {kind:"name",sym:"O",name:"Oxygen",z:8,prompt:"Which element has atomic number 8?",options:["Oxygen","Phosphorus","Zinc","Caesium"],answer:"Oxygen",hint:"Atomic number 8 is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"name",sym:"N",name:"Nitrogen",z:7,prompt:"Which element has atomic number 7?",options:["Phosphorus","Nitrogen","Carbon","Boron"],answer:"Nitrogen",hint:"Atomic number 7 is a nonmetal.",explanation:"Nitrogen (N) is element #7."},
    {kind:"name",sym:"P",name:"Phosphorus",z:15,prompt:"Which element has atomic number 15?",options:["Dysprosium","Phosphorus","Lithium","Palladium"],answer:"Phosphorus",hint:"Atomic number 15 is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
    {kind:"name",sym:"S",name:"Sulfur",z:16,prompt:"Which element has atomic number 16?",options:["Sulfur","Sodium","Helium","Polonium"],answer:"Sulfur",hint:"Atomic number 16 is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"name",sym:"Ca",name:"Calcium",z:20,prompt:"Which element has atomic number 20?",options:["Calcium","Magnesium","Sulfur","Germanium"],answer:"Calcium",hint:"Atomic number 20 is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"name",sym:"Fe",name:"Iron",z:26,prompt:"Which element has atomic number 26?",options:["Gold","Rutherfordium","Iron","Nickel"],answer:"Iron",hint:"Atomic number 26 is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"P",name:"Phosphorus",z:15,prompt:"Which symbol belongs to Phosphorus?",options:["F","P","Ag","Fm"],answer:"P",hint:"Phosphorus is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
    {kind:"symbol",sym:"S",name:"Sulfur",z:16,prompt:"Which symbol belongs to Sulfur?",options:["S","Sm","Tb","Mg"],answer:"S",hint:"Sulfur is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"number",sym:"P",name:"Phosphorus",z:15,prompt:"What is the atomic number of Phosphorus (P)?",options:["17","15","16","14"],answer:"15",hint:"This nonmetal is near #15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"number",sym:"S",name:"Sulfur",z:16,prompt:"What is the atomic number of Sulfur (S)?",options:["16","17","15","18"],answer:"16",hint:"This nonmetal is near #16.",explanation:"Sulfur (S) is element #16."},
  ]},
  { id:39, name:"Dangerous Elements", items:[
    {kind:"name",sym:"Hg",name:"Mercury",z:80,prompt:"Which element has atomic number 80?",options:["Mercury","Boron","Sodium","Vanadium"],answer:"Mercury",hint:"Atomic number 80 is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"name",sym:"Pb",name:"Lead",z:82,prompt:"Which element has atomic number 82?",options:["Livermorium","Silicon","Lead","Mercury"],answer:"Lead",hint:"Atomic number 82 is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"name",sym:"As",name:"Arsenic",z:33,prompt:"Which element has atomic number 33?",options:["Bromine","Potassium","Silicon","Arsenic"],answer:"Arsenic",hint:"Atomic number 33 is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Berkelium","Krypton","Radon","Rhenium"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"name",sym:"Po",name:"Polonium",z:84,prompt:"Which element has atomic number 84?",options:["Polonium","Hassium","Fluorine","Protactinium"],answer:"Polonium",hint:"Atomic number 84 is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"symbol",sym:"Hg",name:"Mercury",z:80,prompt:"Which symbol belongs to Mercury?",options:["Hg","Ac","W","Es"],answer:"Hg",hint:"Mercury is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Sc","P","Pb","Cf"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"As",name:"Arsenic",z:33,prompt:"Which symbol belongs to Arsenic?",options:["Pt","V","Cf","As"],answer:"As",hint:"Arsenic is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"number",sym:"Hg",name:"Mercury",z:80,prompt:"What is the atomic number of Mercury (Hg)?",options:["80","81","79","82"],answer:"80",hint:"This transition metal is near #80.",explanation:"Mercury (Hg) is element #80."},
    {kind:"number",sym:"Pb",name:"Lead",z:82,prompt:"What is the atomic number of Lead (Pb)?",options:["81","84","82","83"],answer:"82",hint:"This post-transition metal is near #82.",explanation:"Lead (Pb) is element #82."},
    {kind:"find",sym:"Hg",name:"Mercury",z:80,prompt:"Tap Mercury (Hg) on the table.",options:null,answer:"Hg",hint:"Look around period 6, group 12.",explanation:"Mercury (Hg) is element #80."},
    {kind:"find",sym:"As",name:"Arsenic",z:33,prompt:"Tap Arsenic (As) on the table.",options:null,answer:"As",hint:"Look around period 4, group 15.",explanation:"Arsenic (As) is element #33."},
  ]},
  { id:40, name:"Milestone 40", items:[
    {kind:"find",sym:"Cs",name:"Caesium",z:55,prompt:"Tap Caesium (Cs) on the table.",options:null,answer:"Cs",hint:"Look around period 6, group 1.",explanation:"Caesium (Cs) is element #55."},
    {kind:"find",sym:"W",name:"Tungsten",z:74,prompt:"Tap Tungsten (W) on the table.",options:null,answer:"W",hint:"Look around period 6, group 6.",explanation:"Tungsten (W) is element #74."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
    {kind:"find",sym:"Pb",name:"Lead",z:82,prompt:"Tap Lead (Pb) on the table.",options:null,answer:"Pb",hint:"Look around period 6, group 14.",explanation:"Lead (Pb) is element #82."},
    {kind:"number",sym:"Cs",name:"Caesium",z:55,prompt:"What is the atomic number of Caesium (Cs)?",options:["57","55","56","54"],answer:"55",hint:"This alkali metal is near #55.",explanation:"Caesium (Cs) is element #55."},
    {kind:"number",sym:"W",name:"Tungsten",z:74,prompt:"What is the atomic number of Tungsten (W)?",options:["73","76","74","75"],answer:"74",hint:"This transition metal is near #74.",explanation:"Tungsten (W) is element #74."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"symbol",sym:"W",name:"Tungsten",z:74,prompt:"Which symbol belongs to Tungsten?",options:["B","Pr","W","Lr"],answer:"W",hint:"Tungsten is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"symbol",sym:"Pt",name:"Platinum",z:78,prompt:"Which symbol belongs to Platinum?",options:["Pr","Ga","Pt","P"],answer:"Pt",hint:"Platinum is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"name",sym:"Bi",name:"Bismuth",z:83,prompt:"Which element has atomic number 83?",options:["Thallium","Bismuth","Niobium","Hafnium"],answer:"Bismuth",hint:"Atomic number 83 is a post-transition metal.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Roentgenium","Yttrium","Radon","Helium"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
  ]},
  { id:41, name:"Period 7 Start", items:[
    {kind:"name",sym:"Fr",name:"Francium",z:87,prompt:"Which element has atomic number 87?",options:["Oganesson","Francium","Neon","Nobelium"],answer:"Francium",hint:"Atomic number 87 is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"name",sym:"Ra",name:"Radium",z:88,prompt:"Which element has atomic number 88?",options:["Radium","Lead","Plutonium","Holmium"],answer:"Radium",hint:"Atomic number 88 is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"name",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which element has atomic number 104?",options:["Rutherfordium","Hafnium","Neodymium","Vanadium"],answer:"Rutherfordium",hint:"Atomic number 104 is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"name",sym:"Db",name:"Dubnium",z:105,prompt:"Which element has atomic number 105?",options:["Mercury","Bromine","Silver","Dubnium"],answer:"Dubnium",hint:"Atomic number 105 is a transition metal.",explanation:"Dubnium (Db) is element #105."},
    {kind:"symbol",sym:"Fr",name:"Francium",z:87,prompt:"Which symbol belongs to Francium?",options:["Am","Fr","Cr","Pb"],answer:"Fr",hint:"Francium is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"symbol",sym:"Ra",name:"Radium",z:88,prompt:"Which symbol belongs to Radium?",options:["Ra","Na","Tl","Sr"],answer:"Ra",hint:"Radium is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"symbol",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which symbol belongs to Rutherfordium?",options:["Rf","Cf","Se","Li"],answer:"Rf",hint:"Rutherfordium is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"symbol",sym:"Db",name:"Dubnium",z:105,prompt:"Which symbol belongs to Dubnium?",options:["Ni","Cd","B","Db"],answer:"Db",hint:"Dubnium is a transition metal.",explanation:"Dubnium (Db) is element #105."},
    {kind:"number",sym:"Fr",name:"Francium",z:87,prompt:"What is the atomic number of Francium (Fr)?",options:["89","87","88","86"],answer:"87",hint:"This alkali metal is near #87.",explanation:"Francium (Fr) is element #87."},
    {kind:"number",sym:"Ra",name:"Radium",z:88,prompt:"What is the atomic number of Radium (Ra)?",options:["88","89","87","90"],answer:"88",hint:"This alkaline earth metal is near #88.",explanation:"Radium (Ra) is element #88."},
    {kind:"find",sym:"Fr",name:"Francium",z:87,prompt:"Tap Francium (Fr) on the table.",options:null,answer:"Fr",hint:"Look around period 7, group 1.",explanation:"Francium (Fr) is element #87."},
    {kind:"find",sym:"Ra",name:"Radium",z:88,prompt:"Tap Radium (Ra) on the table.",options:null,answer:"Ra",hint:"Look around period 7, group 2.",explanation:"Radium (Ra) is element #88."},
  ]},
  { id:42, name:"Period 7 Middle", items:[
    {kind:"name",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which element has atomic number 106?",options:["Zirconium","Tellurium","Seaborgium","Mercury"],answer:"Seaborgium",hint:"Atomic number 106 is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"name",sym:"Bh",name:"Bohrium",z:107,prompt:"Which element has atomic number 107?",options:["Indium","Bohrium","Californium","Radium"],answer:"Bohrium",hint:"Atomic number 107 is a transition metal.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"name",sym:"Hs",name:"Hassium",z:108,prompt:"Which element has atomic number 108?",options:["Hassium","Cerium","Niobium","Argon"],answer:"Hassium",hint:"Atomic number 108 is a transition metal.",explanation:"Hassium (Hs) is element #108."},
    {kind:"name",sym:"Mt",name:"Meitnerium",z:109,prompt:"Which element has atomic number 109?",options:["Iodine","Tin","Moscovium","Meitnerium"],answer:"Meitnerium",hint:"Atomic number 109 is a unknown category.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"symbol",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which symbol belongs to Seaborgium?",options:["Co","Hs","Sg","Cn"],answer:"Sg",hint:"Seaborgium is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"symbol",sym:"Bh",name:"Bohrium",z:107,prompt:"Which symbol belongs to Bohrium?",options:["Ac","Bh","Ca","Sg"],answer:"Bh",hint:"Bohrium is a transition metal.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"symbol",sym:"Hs",name:"Hassium",z:108,prompt:"Which symbol belongs to Hassium?",options:["Hs","Hg","Cl","Ac"],answer:"Hs",hint:"Hassium is a transition metal.",explanation:"Hassium (Hs) is element #108."},
    {kind:"symbol",sym:"Mt",name:"Meitnerium",z:109,prompt:"Which symbol belongs to Meitnerium?",options:["Ga","Cs","Mn","Mt"],answer:"Mt",hint:"Meitnerium is a unknown category.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"number",sym:"Sg",name:"Seaborgium",z:106,prompt:"What is the atomic number of Seaborgium (Sg)?",options:["105","108","106","107"],answer:"106",hint:"This transition metal is near #106.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"number",sym:"Bh",name:"Bohrium",z:107,prompt:"What is the atomic number of Bohrium (Bh)?",options:["109","107","108","106"],answer:"107",hint:"This transition metal is near #107.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"find",sym:"Sg",name:"Seaborgium",z:106,prompt:"Tap Seaborgium (Sg) on the table.",options:null,answer:"Sg",hint:"Look around period 7, group 6.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"find",sym:"Hs",name:"Hassium",z:108,prompt:"Tap Hassium (Hs) on the table.",options:null,answer:"Hs",hint:"Look around period 7, group 8.",explanation:"Hassium (Hs) is element #108."},
  ]},
  { id:43, name:"Period 7 End", items:[
    {kind:"name",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Which element has atomic number 110?",options:["Bromine","Moscovium","Darmstadtium","Meitnerium"],answer:"Darmstadtium",hint:"Atomic number 110 is a unknown category.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"name",sym:"Rg",name:"Roentgenium",z:111,prompt:"Which element has atomic number 111?",options:["Tellurium","Roentgenium","Neon","Einsteinium"],answer:"Roentgenium",hint:"Atomic number 111 is a unknown category.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"name",sym:"Cn",name:"Copernicium",z:112,prompt:"Which element has atomic number 112?",options:["Copernicium","Thallium","Technetium","Bismuth"],answer:"Copernicium",hint:"Atomic number 112 is a transition metal.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"name",sym:"Nh",name:"Nihonium",z:113,prompt:"Which element has atomic number 113?",options:["Livermorium","Helium","Radium","Nihonium"],answer:"Nihonium",hint:"Atomic number 113 is a post-transition metal.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"symbol",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Which symbol belongs to Darmstadtium?",options:["Cr","Ni","Ds","Db"],answer:"Ds",hint:"Darmstadtium is a unknown category.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"symbol",sym:"Rg",name:"Roentgenium",z:111,prompt:"Which symbol belongs to Roentgenium?",options:["Zn","Rg","C","Be"],answer:"Rg",hint:"Roentgenium is a unknown category.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"symbol",sym:"Cn",name:"Copernicium",z:112,prompt:"Which symbol belongs to Copernicium?",options:["Cn","Ag","Y","Fr"],answer:"Cn",hint:"Copernicium is a transition metal.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"symbol",sym:"Nh",name:"Nihonium",z:113,prompt:"Which symbol belongs to Nihonium?",options:["Mt","Fe","Sn","Nh"],answer:"Nh",hint:"Nihonium is a post-transition metal.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"number",sym:"Ds",name:"Darmstadtium",z:110,prompt:"What is the atomic number of Darmstadtium (Ds)?",options:["109","112","110","111"],answer:"110",hint:"This unknown category is near #110.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"number",sym:"Cn",name:"Copernicium",z:112,prompt:"What is the atomic number of Copernicium (Cn)?",options:["112","113","111","114"],answer:"112",hint:"This transition metal is near #112.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"find",sym:"Cn",name:"Copernicium",z:112,prompt:"Tap Copernicium (Cn) on the table.",options:null,answer:"Cn",hint:"Look around period 7, group 12.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"find",sym:"Nh",name:"Nihonium",z:113,prompt:"Tap Nihonium (Nh) on the table.",options:null,answer:"Nh",hint:"Look around period 7, group 13.",explanation:"Nihonium (Nh) is element #113."},
  ]},
  { id:44, name:"Newest Elements", items:[
    {kind:"name",sym:"Fl",name:"Flerovium",z:114,prompt:"Which element has atomic number 114?",options:["Dysprosium","Sulfur","Flerovium","Rutherfordium"],answer:"Flerovium",hint:"Atomic number 114 is a post-transition metal.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"name",sym:"Mc",name:"Moscovium",z:115,prompt:"Which element has atomic number 115?",options:["Tennessine","Moscovium","Polonium","Tin"],answer:"Moscovium",hint:"Atomic number 115 is a post-transition metal.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"name",sym:"Lv",name:"Livermorium",z:116,prompt:"Which element has atomic number 116?",options:["Livermorium","Gallium","Titanium","Praseodymium"],answer:"Livermorium",hint:"Atomic number 116 is a post-transition metal.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"name",sym:"Ts",name:"Tennessine",z:117,prompt:"Which element has atomic number 117?",options:["Titanium","Helium","Tantalum","Tennessine"],answer:"Tennessine",hint:"Atomic number 117 is a halogen.",explanation:"Tennessine (Ts) is element #117."},
    {kind:"name",sym:"Og",name:"Oganesson",z:118,prompt:"Which element has atomic number 118?",options:["Osmium","Tellurium","Oganesson","Bromine"],answer:"Oganesson",hint:"Atomic number 118 is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"symbol",sym:"Fl",name:"Flerovium",z:114,prompt:"Which symbol belongs to Flerovium?",options:["Hs","H","Fl","Ds"],answer:"Fl",hint:"Flerovium is a post-transition metal.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"symbol",sym:"Mc",name:"Moscovium",z:115,prompt:"Which symbol belongs to Moscovium?",options:["I","Mc","Mo","Sr"],answer:"Mc",hint:"Moscovium is a post-transition metal.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"symbol",sym:"Lv",name:"Livermorium",z:116,prompt:"Which symbol belongs to Livermorium?",options:["Lv","Hs","Pr","Mg"],answer:"Lv",hint:"Livermorium is a post-transition metal.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"symbol",sym:"Ts",name:"Tennessine",z:117,prompt:"Which symbol belongs to Tennessine?",options:["Ge","Te","Mg","Ts"],answer:"Ts",hint:"Tennessine is a halogen.",explanation:"Tennessine (Ts) is element #117."},
    {kind:"symbol",sym:"Og",name:"Oganesson",z:118,prompt:"Which symbol belongs to Oganesson?",options:["Mg","Kr","Og","K"],answer:"Og",hint:"Oganesson is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
  ]},
  { id:45, name:"Superheavy Mix", items:[
    {kind:"find",sym:"Fr",name:"Francium",z:87,prompt:"Tap Francium (Fr) on the table.",options:null,answer:"Fr",hint:"Look around period 7, group 1.",explanation:"Francium (Fr) is element #87."},
    {kind:"find",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Tap Rutherfordium (Rf) on the table.",options:null,answer:"Rf",hint:"Look around period 7, group 4.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"Fr",name:"Francium",z:87,prompt:"What is the atomic number of Francium (Fr)?",options:["89","87","88","86"],answer:"87",hint:"This alkali metal is near #87.",explanation:"Francium (Fr) is element #87."},
    {kind:"number",sym:"Rf",name:"Rutherfordium",z:104,prompt:"What is the atomic number of Rutherfordium (Rf)?",options:["104","105","103","106"],answer:"104",hint:"This transition metal is near #104.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"number",sym:"Mc",name:"Moscovium",z:115,prompt:"What is the atomic number of Moscovium (Mc)?",options:["117","115","116","114"],answer:"115",hint:"This post-transition metal is near #115.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"symbol",sym:"Fr",name:"Francium",z:87,prompt:"Which symbol belongs to Francium?",options:["Lu","Fr","Hf","V"],answer:"Fr",hint:"Francium is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"symbol",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which symbol belongs to Rutherfordium?",options:["Rf","Og","Fl","Pt"],answer:"Rf",hint:"Rutherfordium is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"symbol",sym:"Og",name:"Oganesson",z:118,prompt:"Which symbol belongs to Oganesson?",options:["Mn","Re","Og","Cu"],answer:"Og",hint:"Oganesson is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"name",sym:"Ts",name:"Tennessine",z:117,prompt:"Which element has atomic number 117?",options:["Lithium","Samarium","Copper","Tennessine"],answer:"Tennessine",hint:"Atomic number 117 is a halogen.",explanation:"Tennessine (Ts) is element #117."},
    {kind:"name",sym:"Lv",name:"Livermorium",z:116,prompt:"Which element has atomic number 116?",options:["Livermorium","Bohrium","Holmium","Thallium"],answer:"Livermorium",hint:"Atomic number 116 is a post-transition metal.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"name",sym:"Nh",name:"Nihonium",z:113,prompt:"Which element has atomic number 113?",options:["Rutherfordium","Oganesson","Gallium","Nihonium"],answer:"Nihonium",hint:"Atomic number 113 is a post-transition metal.",explanation:"Nihonium (Nh) is element #113."},
  ]},
  { id:46, name:"Lanthanides Intro", items:[
    {kind:"name",sym:"La",name:"Lanthanum",z:57,prompt:"Which element has atomic number 57?",options:["Cerium","Technetium","Gadolinium","Lanthanum"],answer:"Lanthanum",hint:"Atomic number 57 is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"name",sym:"Ce",name:"Cerium",z:58,prompt:"Which element has atomic number 58?",options:["Darmstadtium","Selenium","Cerium","Lanthanum"],answer:"Cerium",hint:"Atomic number 58 is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"name",sym:"Pr",name:"Praseodymium",z:59,prompt:"Which element has atomic number 59?",options:["Indium","Praseodymium","Ytterbium","Samarium"],answer:"Praseodymium",hint:"Atomic number 59 is a lanthanide.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"name",sym:"Nd",name:"Neodymium",z:60,prompt:"Which element has atomic number 60?",options:["Neodymium","Tin","Thorium","Cobalt"],answer:"Neodymium",hint:"Atomic number 60 is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"symbol",sym:"La",name:"Lanthanum",z:57,prompt:"Which symbol belongs to Lanthanum?",options:["Li","Nd","Yb","La"],answer:"La",hint:"Lanthanum is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"symbol",sym:"Ce",name:"Cerium",z:58,prompt:"Which symbol belongs to Cerium?",options:["Co","Np","Ce","Ar"],answer:"Ce",hint:"Cerium is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"symbol",sym:"Pr",name:"Praseodymium",z:59,prompt:"Which symbol belongs to Praseodymium?",options:["P","Pr","Cf","C"],answer:"Pr",hint:"Praseodymium is a lanthanide.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"symbol",sym:"Nd",name:"Neodymium",z:60,prompt:"Which symbol belongs to Neodymium?",options:["Nd","Lu","Hs","Sb"],answer:"Nd",hint:"Neodymium is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"Ce",name:"Cerium",z:58,prompt:"What is the atomic number of Cerium (Ce)?",options:["57","60","58","59"],answer:"58",hint:"This lanthanide is near #58.",explanation:"Cerium (Ce) is element #58."},
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"Ce",name:"Cerium",z:58,prompt:"Tap Cerium (Ce) on the table.",options:null,answer:"Ce",hint:"Look around period 6 (lanthanide row), group 4.",explanation:"Cerium (Ce) is element #58."},
  ]},
  { id:47, name:"Lanthanides Middle", items:[
    {kind:"name",sym:"Pm",name:"Promethium",z:61,prompt:"Which element has atomic number 61?",options:["Francium","Thorium","Rhenium","Promethium"],answer:"Promethium",hint:"Atomic number 61 is a lanthanide.",explanation:"Promethium (Pm) is element #61."},
    {kind:"name",sym:"Sm",name:"Samarium",z:62,prompt:"Which element has atomic number 62?",options:["Antimony","Bohrium","Samarium","Chlorine"],answer:"Samarium",hint:"Atomic number 62 is a lanthanide.",explanation:"Samarium (Sm) is element #62."},
    {kind:"name",sym:"Eu",name:"Europium",z:63,prompt:"Which element has atomic number 63?",options:["Lanthanum","Europium","Copernicium","Nickel"],answer:"Europium",hint:"Atomic number 63 is a lanthanide.",explanation:"Europium (Eu) is element #63."},
    {kind:"name",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which element has atomic number 64?",options:["Gadolinium","Osmium","Holmium","Phosphorus"],answer:"Gadolinium",hint:"Atomic number 64 is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"symbol",sym:"Pm",name:"Promethium",z:61,prompt:"Which symbol belongs to Promethium?",options:["Sn","Y","Pd","Pm"],answer:"Pm",hint:"Promethium is a lanthanide.",explanation:"Promethium (Pm) is element #61."},
    {kind:"symbol",sym:"Sm",name:"Samarium",z:62,prompt:"Which symbol belongs to Samarium?",options:["Ts","Xe","Sm","Cs"],answer:"Sm",hint:"Samarium is a lanthanide.",explanation:"Samarium (Sm) is element #62."},
    {kind:"symbol",sym:"Eu",name:"Europium",z:63,prompt:"Which symbol belongs to Europium?",options:["Rb","Eu","W","Ge"],answer:"Eu",hint:"Europium is a lanthanide.",explanation:"Europium (Eu) is element #63."},
    {kind:"symbol",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which symbol belongs to Gadolinium?",options:["Gd","Ge","Pm","Re"],answer:"Gd",hint:"Gadolinium is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"number",sym:"Sm",name:"Samarium",z:62,prompt:"What is the atomic number of Samarium (Sm)?",options:["61","64","62","63"],answer:"62",hint:"This lanthanide is near #62.",explanation:"Samarium (Sm) is element #62."},
    {kind:"number",sym:"Eu",name:"Europium",z:63,prompt:"What is the atomic number of Europium (Eu)?",options:["65","63","64","62"],answer:"63",hint:"This lanthanide is near #63.",explanation:"Europium (Eu) is element #63."},
    {kind:"find",sym:"Sm",name:"Samarium",z:62,prompt:"Tap Samarium (Sm) on the table.",options:null,answer:"Sm",hint:"Look around period 6 (lanthanide row), group 8.",explanation:"Samarium (Sm) is element #62."},
    {kind:"find",sym:"Eu",name:"Europium",z:63,prompt:"Tap Europium (Eu) on the table.",options:null,answer:"Eu",hint:"Look around period 6 (lanthanide row), group 9.",explanation:"Europium (Eu) is element #63."},
  ]},
  { id:48, name:"Lanthanides End", items:[
    {kind:"name",sym:"Tb",name:"Terbium",z:65,prompt:"Which element has atomic number 65?",options:["Livermorium","Copper","Manganese","Terbium"],answer:"Terbium",hint:"Atomic number 65 is a lanthanide.",explanation:"Terbium (Tb) is element #65."},
    {kind:"name",sym:"Dy",name:"Dysprosium",z:66,prompt:"Which element has atomic number 66?",options:["Seaborgium","Terbium","Dysprosium","Lanthanum"],answer:"Dysprosium",hint:"Atomic number 66 is a lanthanide.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"name",sym:"Ho",name:"Holmium",z:67,prompt:"Which element has atomic number 67?",options:["Indium","Holmium","Lanthanum","Caesium"],answer:"Holmium",hint:"Atomic number 67 is a lanthanide.",explanation:"Holmium (Ho) is element #67."},
    {kind:"name",sym:"Er",name:"Erbium",z:68,prompt:"Which element has atomic number 68?",options:["Erbium","Yttrium","Praseodymium","Tin"],answer:"Erbium",hint:"Atomic number 68 is a lanthanide.",explanation:"Erbium (Er) is element #68."},
    {kind:"name",sym:"Tm",name:"Thulium",z:69,prompt:"Which element has atomic number 69?",options:["Holmium","Fluorine","Copper","Thulium"],answer:"Thulium",hint:"Atomic number 69 is a lanthanide.",explanation:"Thulium (Tm) is element #69."},
    {kind:"name",sym:"Yb",name:"Ytterbium",z:70,prompt:"Which element has atomic number 70?",options:["Praseodymium","Argon","Ytterbium","Lanthanum"],answer:"Ytterbium",hint:"Atomic number 70 is a lanthanide.",explanation:"Ytterbium (Yb) is element #70."},
    {kind:"name",sym:"Lu",name:"Lutetium",z:71,prompt:"Which element has atomic number 71?",options:["Seaborgium","Lutetium","Boron","Holmium"],answer:"Lutetium",hint:"Atomic number 71 is a lanthanide.",explanation:"Lutetium (Lu) is element #71."},
    {kind:"symbol",sym:"Tb",name:"Terbium",z:65,prompt:"Which symbol belongs to Terbium?",options:["Te","Fl","Hf","Tb"],answer:"Tb",hint:"Terbium is a lanthanide.",explanation:"Terbium (Tb) is element #65."},
    {kind:"symbol",sym:"Dy",name:"Dysprosium",z:66,prompt:"Which symbol belongs to Dysprosium?",options:["Ba","Pm","Dy","Cd"],answer:"Dy",hint:"Dysprosium is a lanthanide.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"number",sym:"Yb",name:"Ytterbium",z:70,prompt:"What is the atomic number of Ytterbium (Yb)?",options:["69","72","70","71"],answer:"70",hint:"This lanthanide is near #70.",explanation:"Ytterbium (Yb) is element #70."},
    {kind:"number",sym:"Lu",name:"Lutetium",z:71,prompt:"What is the atomic number of Lutetium (Lu)?",options:["73","71","72","70"],answer:"71",hint:"This lanthanide is near #71.",explanation:"Lutetium (Lu) is element #71."},
    {kind:"find",sym:"Lu",name:"Lutetium",z:71,prompt:"Tap Lutetium (Lu) on the table.",options:null,answer:"Lu",hint:"Look around period 6 (lanthanide row), group 17.",explanation:"Lutetium (Lu) is element #71."},
  ]},
  { id:49, name:"Actinides Intro", items:[
    {kind:"name",sym:"Ac",name:"Actinium",z:89,prompt:"Which element has atomic number 89?",options:["Cadmium","Astatine","Neptunium","Actinium"],answer:"Actinium",hint:"Atomic number 89 is a actinide.",explanation:"Actinium (Ac) is element #89."},
    {kind:"name",sym:"Th",name:"Thorium",z:90,prompt:"Which element has atomic number 90?",options:["Americium","Xenon","Thorium","Krypton"],answer:"Thorium",hint:"Atomic number 90 is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"name",sym:"Pa",name:"Protactinium",z:91,prompt:"Which element has atomic number 91?",options:["Nitrogen","Protactinium","Neon","Calcium"],answer:"Protactinium",hint:"Atomic number 91 is a actinide.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"name",sym:"U",name:"Uranium",z:92,prompt:"Which element has atomic number 92?",options:["Uranium","Lithium","Nickel","Tungsten"],answer:"Uranium",hint:"Atomic number 92 is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Ac",name:"Actinium",z:89,prompt:"Which symbol belongs to Actinium?",options:["Rn","Tl","Hf","Ac"],answer:"Ac",hint:"Actinium is a actinide.",explanation:"Actinium (Ac) is element #89."},
    {kind:"symbol",sym:"Th",name:"Thorium",z:90,prompt:"Which symbol belongs to Thorium?",options:["Co","Tb","Th","Sn"],answer:"Th",hint:"Thorium is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"Pa",name:"Protactinium",z:91,prompt:"Which symbol belongs to Protactinium?",options:["Am","Pa","Cd","Br"],answer:"Pa",hint:"Protactinium is a actinide.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Re","Kr","Cd"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Th",name:"Thorium",z:90,prompt:"What is the atomic number of Thorium (Th)?",options:["89","92","90","91"],answer:"90",hint:"This actinide is near #90.",explanation:"Thorium (Th) is element #90."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Th",name:"Thorium",z:90,prompt:"Tap Thorium (Th) on the table.",options:null,answer:"Th",hint:"Look around period 7 (actinide row), group 4.",explanation:"Thorium (Th) is element #90."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
  ]},
  { id:50, name:"Milestone 50", items:[
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Th",name:"Thorium",z:90,prompt:"What is the atomic number of Thorium (Th)?",options:["89","92","90","91"],answer:"90",hint:"This actinide is near #90.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Fr","B","V"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Th",name:"Thorium",z:90,prompt:"Which symbol belongs to Thorium?",options:["I","Ti","Th","U"],answer:"Th",hint:"Thorium is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"La",name:"Lanthanum",z:57,prompt:"Which symbol belongs to Lanthanum?",options:["Li","Ag","K","La"],answer:"La",hint:"Lanthanum is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"name",sym:"Ce",name:"Cerium",z:58,prompt:"Which element has atomic number 58?",options:["Barium","Osmium","Cerium","Oxygen"],answer:"Cerium",hint:"Atomic number 58 is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Xenon","Neon","Plutonium","Magnesium"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"name",sym:"Nd",name:"Neodymium",z:60,prompt:"Which element has atomic number 60?",options:["Neodymium","Livermorium","Arsenic","Manganese"],answer:"Neodymium",hint:"Atomic number 60 is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
  ]},
  { id:51, name:"Actinides Middle", items:[
    {kind:"name",sym:"Np",name:"Neptunium",z:93,prompt:"Which element has atomic number 93?",options:["Aluminium","Niobium","Samarium","Neptunium"],answer:"Neptunium",hint:"Atomic number 93 is a actinide.",explanation:"Neptunium (Np) is element #93."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Helium","Europium","Plutonium","Nickel"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"name",sym:"Am",name:"Americium",z:95,prompt:"Which element has atomic number 95?",options:["Thorium","Americium","Chromium","Plutonium"],answer:"Americium",hint:"Atomic number 95 is a actinide.",explanation:"Americium (Am) is element #95."},
    {kind:"name",sym:"Cm",name:"Curium",z:96,prompt:"Which element has atomic number 96?",options:["Curium","Berkelium","Samarium","Holmium"],answer:"Curium",hint:"Atomic number 96 is a actinide.",explanation:"Curium (Cm) is element #96."},
    {kind:"symbol",sym:"Np",name:"Neptunium",z:93,prompt:"Which symbol belongs to Neptunium?",options:["Mo","Li","Es","Np"],answer:"Np",hint:"Neptunium is a actinide.",explanation:"Neptunium (Np) is element #93."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["Hf","Pd","Pu","Dy"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Am",name:"Americium",z:95,prompt:"Which symbol belongs to Americium?",options:["Yb","Am","S","Xe"],answer:"Am",hint:"Americium is a actinide.",explanation:"Americium (Am) is element #95."},
    {kind:"symbol",sym:"Cm",name:"Curium",z:96,prompt:"Which symbol belongs to Curium?",options:["Cm","Hg","No","Gd"],answer:"Cm",hint:"Curium is a actinide.",explanation:"Curium (Cm) is element #96."},
    {kind:"number",sym:"Pu",name:"Plutonium",z:94,prompt:"What is the atomic number of Plutonium (Pu)?",options:["93","96","94","95"],answer:"94",hint:"This actinide is near #94.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"number",sym:"Am",name:"Americium",z:95,prompt:"What is the atomic number of Americium (Am)?",options:["97","95","96","94"],answer:"95",hint:"This actinide is near #95.",explanation:"Americium (Am) is element #95."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Am",name:"Americium",z:95,prompt:"Tap Americium (Am) on the table.",options:null,answer:"Am",hint:"Look around period 7 (actinide row), group 9.",explanation:"Americium (Am) is element #95."},
  ]},
  { id:52, name:"Actinides End", items:[
    {kind:"name",sym:"Bk",name:"Berkelium",z:97,prompt:"Which element has atomic number 97?",options:["Rutherfordium","Vanadium","Bismuth","Berkelium"],answer:"Berkelium",hint:"Atomic number 97 is a actinide.",explanation:"Berkelium (Bk) is element #97."},
    {kind:"name",sym:"Cf",name:"Californium",z:98,prompt:"Which element has atomic number 98?",options:["Bromine","Rhodium","Californium","Arsenic"],answer:"Californium",hint:"Atomic number 98 is a actinide.",explanation:"Californium (Cf) is element #98."},
    {kind:"name",sym:"Es",name:"Einsteinium",z:99,prompt:"Which element has atomic number 99?",options:["Americium","Einsteinium","Bromine","Europium"],answer:"Einsteinium",hint:"Atomic number 99 is a actinide.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"name",sym:"Fm",name:"Fermium",z:100,prompt:"Which element has atomic number 100?",options:["Fermium","Actinium","Phosphorus","Neptunium"],answer:"Fermium",hint:"Atomic number 100 is a actinide.",explanation:"Fermium (Fm) is element #100."},
    {kind:"name",sym:"Md",name:"Mendelevium",z:101,prompt:"Which element has atomic number 101?",options:["Bismuth","Praseodymium","Flerovium","Mendelevium"],answer:"Mendelevium",hint:"Atomic number 101 is a actinide.",explanation:"Mendelevium (Md) is element #101."},
    {kind:"name",sym:"No",name:"Nobelium",z:102,prompt:"Which element has atomic number 102?",options:["Neptunium","Protactinium","Nobelium","Rutherfordium"],answer:"Nobelium",hint:"Atomic number 102 is a actinide.",explanation:"Nobelium (No) is element #102."},
    {kind:"name",sym:"Lr",name:"Lawrencium",z:103,prompt:"Which element has atomic number 103?",options:["Protactinium","Lawrencium","Mendelevium","Iodine"],answer:"Lawrencium",hint:"Atomic number 103 is a actinide.",explanation:"Lawrencium (Lr) is element #103."},
    {kind:"symbol",sym:"Es",name:"Einsteinium",z:99,prompt:"Which symbol belongs to Einsteinium?",options:["Mt","Es","Cn","C"],answer:"Es",hint:"Einsteinium is a actinide.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"symbol",sym:"Fm",name:"Fermium",z:100,prompt:"Which symbol belongs to Fermium?",options:["Fm","Li","U","V"],answer:"Fm",hint:"Fermium is a actinide.",explanation:"Fermium (Fm) is element #100."},
    {kind:"number",sym:"Es",name:"Einsteinium",z:99,prompt:"What is the atomic number of Einsteinium (Es)?",options:["101","99","100","98"],answer:"99",hint:"This actinide is near #99.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"number",sym:"Fm",name:"Fermium",z:100,prompt:"What is the atomic number of Fermium (Fm)?",options:["100","101","99","102"],answer:"100",hint:"This actinide is near #100.",explanation:"Fermium (Fm) is element #100."},
    {kind:"find",sym:"Es",name:"Einsteinium",z:99,prompt:"Tap Einsteinium (Es) on the table.",options:null,answer:"Es",hint:"Look around period 7 (actinide row), group 13.",explanation:"Einsteinium (Es) is element #99."},
  ]},
  { id:53, name:"Radioactive Elements", items:[
    {kind:"name",sym:"U",name:"Uranium",z:92,prompt:"Which element has atomic number 92?",options:["Uranium","Protactinium","Plutonium","Actinium"],answer:"Uranium",hint:"Atomic number 92 is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"name",sym:"Th",name:"Thorium",z:90,prompt:"Which element has atomic number 90?",options:["Mercury","Radium","Thorium","Protactinium"],answer:"Thorium",hint:"Atomic number 90 is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"name",sym:"Ra",name:"Radium",z:88,prompt:"Which element has atomic number 88?",options:["Radium","Silicon","Rhenium","Gallium"],answer:"Radium",hint:"Atomic number 88 is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Silver","Actinium","Radon","Tennessine"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
    {kind:"name",sym:"Po",name:"Polonium",z:84,prompt:"Which element has atomic number 84?",options:["Polonium","Argon","Thallium","Actinium"],answer:"Polonium",hint:"Atomic number 84 is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Dysprosium","Krypton","Plutonium","Praseodymium"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Ra",name:"Radium",z:88,prompt:"Which symbol belongs to Radium?",options:["Ra","Pb","Rh","Cd"],answer:"Ra",hint:"Radium is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"symbol",sym:"Po",name:"Polonium",z:84,prompt:"Which symbol belongs to Polonium?",options:["Po","Ir","Cn","Yb"],answer:"Po",hint:"Polonium is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"number",sym:"Ra",name:"Radium",z:88,prompt:"What is the atomic number of Radium (Ra)?",options:["88","89","87","90"],answer:"88",hint:"This alkaline earth metal is near #88.",explanation:"Radium (Ra) is element #88."},
    {kind:"number",sym:"Rn",name:"Radon",z:86,prompt:"What is the atomic number of Radon (Rn)?",options:["85","88","86","87"],answer:"86",hint:"This noble gas is near #86.",explanation:"Radon (Rn) is element #86."},
    {kind:"find",sym:"Ra",name:"Radium",z:88,prompt:"Tap Radium (Ra) on the table.",options:null,answer:"Ra",hint:"Look around period 7, group 2.",explanation:"Radium (Ra) is element #88."},
    {kind:"find",sym:"Po",name:"Polonium",z:84,prompt:"Tap Polonium (Po) on the table.",options:null,answer:"Po",hint:"Look around period 6, group 16.",explanation:"Polonium (Po) is element #84."},
  ]},
  { id:54, name:"Rare Earth Mix", items:[
    {kind:"find",sym:"Ce",name:"Cerium",z:58,prompt:"Tap Cerium (Ce) on the table.",options:null,answer:"Ce",hint:"Look around period 6 (lanthanide row), group 4.",explanation:"Cerium (Ce) is element #58."},
    {kind:"find",sym:"Nd",name:"Neodymium",z:60,prompt:"Tap Neodymium (Nd) on the table.",options:null,answer:"Nd",hint:"Look around period 6 (lanthanide row), group 6.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"find",sym:"Eu",name:"Europium",z:63,prompt:"Tap Europium (Eu) on the table.",options:null,answer:"Eu",hint:"Look around period 6 (lanthanide row), group 9.",explanation:"Europium (Eu) is element #63."},
    {kind:"find",sym:"Gd",name:"Gadolinium",z:64,prompt:"Tap Gadolinium (Gd) on the table.",options:null,answer:"Gd",hint:"Look around period 6 (lanthanide row), group 10.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"name",sym:"Pr",name:"Praseodymium",z:59,prompt:"Which element has atomic number 59?",options:["Plutonium","Praseodymium","Thorium","Curium"],answer:"Praseodymium",hint:"Atomic number 59 is a lanthanide.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"name",sym:"Sm",name:"Samarium",z:62,prompt:"Which element has atomic number 62?",options:["Vanadium","Flerovium","Samarium","Dysprosium"],answer:"Samarium",hint:"Atomic number 62 is a lanthanide.",explanation:"Samarium (Sm) is element #62."},
    {kind:"symbol",sym:"Nd",name:"Neodymium",z:60,prompt:"Which symbol belongs to Neodymium?",options:["Nd","Rb","Pa","Ni"],answer:"Nd",hint:"Neodymium is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"symbol",sym:"Eu",name:"Europium",z:63,prompt:"Which symbol belongs to Europium?",options:["Re","Eu","Ar","Ne"],answer:"Eu",hint:"Europium is a lanthanide.",explanation:"Europium (Eu) is element #63."},
    {kind:"number",sym:"Ce",name:"Cerium",z:58,prompt:"What is the atomic number of Cerium (Ce)?",options:["57","60","58","59"],answer:"58",hint:"This lanthanide is near #58.",explanation:"Cerium (Ce) is element #58."},
    {kind:"number",sym:"Nd",name:"Neodymium",z:60,prompt:"What is the atomic number of Neodymium (Nd)?",options:["60","61","59","62"],answer:"60",hint:"This lanthanide is near #60.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"number",sym:"Eu",name:"Europium",z:63,prompt:"What is the atomic number of Europium (Eu)?",options:["65","63","64","62"],answer:"63",hint:"This lanthanide is near #63.",explanation:"Europium (Eu) is element #63."},
    {kind:"symbol",sym:"Pr",name:"Praseodymium",z:59,prompt:"Which symbol belongs to Praseodymium?",options:["V","Pr","Pb","Ac"],answer:"Pr",hint:"Praseodymium is a lanthanide.",explanation:"Praseodymium (Pr) is element #59."},
  ]},
  { id:55, name:"Noble Metals", items:[
    {kind:"name",sym:"Au",name:"Gold",z:79,prompt:"Which element has atomic number 79?",options:["Nickel","Gold","Ruthenium","Oxygen"],answer:"Gold",hint:"Atomic number 79 is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"name",sym:"Ag",name:"Silver",z:47,prompt:"Which element has atomic number 47?",options:["Niobium","Silver","Antimony","Argon"],answer:"Silver",hint:"Atomic number 47 is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"name",sym:"Pt",name:"Platinum",z:78,prompt:"Which element has atomic number 78?",options:["Gold","Cobalt","Platinum","Curium"],answer:"Platinum",hint:"Atomic number 78 is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"name",sym:"Pd",name:"Palladium",z:46,prompt:"Which element has atomic number 46?",options:["Gallium","Berkelium","Palladium","Titanium"],answer:"Palladium",hint:"Atomic number 46 is a transition metal.",explanation:"Palladium (Pd) is element #46."},
    {kind:"name",sym:"Rh",name:"Rhodium",z:45,prompt:"Which element has atomic number 45?",options:["Barium","Chromium","Iron","Rhodium"],answer:"Rhodium",hint:"Atomic number 45 is a transition metal.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"name",sym:"Ir",name:"Iridium",z:77,prompt:"Which element has atomic number 77?",options:["Plutonium","Fluorine","Terbium","Iridium"],answer:"Iridium",hint:"Atomic number 77 is a transition metal.",explanation:"Iridium (Ir) is element #77."},
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["Np","Au","Cd","Cl"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"symbol",sym:"Pt",name:"Platinum",z:78,prompt:"Which symbol belongs to Platinum?",options:["Te","Sb","Pt","Tl"],answer:"Pt",hint:"Platinum is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
  ]},
  { id:56, name:"Coinage and Wiring", items:[
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Manganese","Zirconium","Vanadium","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Ag",name:"Silver",z:47,prompt:"Which element has atomic number 47?",options:["Lawrencium","Silver","Tungsten","Neodymium"],answer:"Silver",hint:"Atomic number 47 is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"name",sym:"Au",name:"Gold",z:79,prompt:"Which element has atomic number 79?",options:["Lanthanum","Gold","Lutetium","Iridium"],answer:"Gold",hint:"Atomic number 79 is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"name",sym:"Ni",name:"Nickel",z:28,prompt:"Which element has atomic number 28?",options:["Nickel","Polonium","Germanium","Lanthanum"],answer:"Nickel",hint:"Atomic number 28 is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"name",sym:"Zn",name:"Zinc",z:30,prompt:"Which element has atomic number 30?",options:["Einsteinium","Titanium","Zinc","Polonium"],answer:"Zinc",hint:"Atomic number 30 is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"name",sym:"Al",name:"Aluminium",z:13,prompt:"Which element has atomic number 13?",options:["Beryllium","Moscovium","Thallium","Aluminium"],answer:"Aluminium",hint:"Atomic number 13 is a post-transition metal.",explanation:"Aluminium (Al) is element #13."},
    {kind:"symbol",sym:"Cu",name:"Copper",z:29,prompt:"Which symbol belongs to Copper?",options:["C","I","Ga","Cu"],answer:"Cu",hint:"Copper is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"symbol",sym:"Ni",name:"Nickel",z:28,prompt:"Which symbol belongs to Nickel?",options:["Ni","Hs","V","Sc"],answer:"Ni",hint:"Nickel is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Cu",name:"Copper",z:29,prompt:"What is the atomic number of Copper (Cu)?",options:["30","28","31","29"],answer:"29",hint:"This transition metal is near #29.",explanation:"Copper (Cu) is element #29."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
    {kind:"find",sym:"Cu",name:"Copper",z:29,prompt:"Tap Copper (Cu) on the table.",options:null,answer:"Cu",hint:"Look around period 4, group 11.",explanation:"Copper (Cu) is element #29."},
    {kind:"find",sym:"Ni",name:"Nickel",z:28,prompt:"Tap Nickel (Ni) on the table.",options:null,answer:"Ni",hint:"Look around period 4, group 10.",explanation:"Nickel (Ni) is element #28."},
  ]},
  { id:57, name:"Light Elements Review", items:[
    {kind:"find",sym:"H",name:"Hydrogen",z:1,prompt:"Tap Hydrogen (H) on the table.",options:null,answer:"H",hint:"Look around period 1, group 1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"find",sym:"Li",name:"Lithium",z:3,prompt:"Tap Lithium (Li) on the table.",options:null,answer:"Li",hint:"Look around period 2, group 1.",explanation:"Lithium (Li) is element #3."},
    {kind:"find",sym:"B",name:"Boron",z:5,prompt:"Tap Boron (B) on the table.",options:null,answer:"B",hint:"Look around period 2, group 13.",explanation:"Boron (B) is element #5."},
    {kind:"find",sym:"N",name:"Nitrogen",z:7,prompt:"Tap Nitrogen (N) on the table.",options:null,answer:"N",hint:"Look around period 2, group 15.",explanation:"Nitrogen (N) is element #7."},
    {kind:"find",sym:"F",name:"Fluorine",z:9,prompt:"Tap Fluorine (F) on the table.",options:null,answer:"F",hint:"Look around period 2, group 17.",explanation:"Fluorine (F) is element #9."},
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"Al",name:"Aluminium",z:13,prompt:"Tap Aluminium (Al) on the table.",options:null,answer:"Al",hint:"Look around period 3, group 13.",explanation:"Aluminium (Al) is element #13."},
    {kind:"find",sym:"P",name:"Phosphorus",z:15,prompt:"Tap Phosphorus (P) on the table.",options:null,answer:"P",hint:"Look around period 3, group 15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"number",sym:"B",name:"Boron",z:5,prompt:"What is the atomic number of Boron (B)?",options:["6","4","7","5"],answer:"5",hint:"This metalloid is near #5.",explanation:"Boron (B) is element #5."},
    {kind:"number",sym:"F",name:"Fluorine",z:9,prompt:"What is the atomic number of Fluorine (F)?",options:["10","8","11","9"],answer:"9",hint:"This halogen is near #9.",explanation:"Fluorine (F) is element #9."},
    {kind:"symbol",sym:"B",name:"Boron",z:5,prompt:"Which symbol belongs to Boron?",options:["Nb","Cn","U","B"],answer:"B",hint:"Boron is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"name",sym:"Be",name:"Beryllium",z:4,prompt:"Which element has atomic number 4?",options:["Beryllium","Dysprosium","Thulium","Hassium"],answer:"Beryllium",hint:"Atomic number 4 is a alkaline earth metal.",explanation:"Beryllium (Be) is element #4."},
  ]},
  { id:58, name:"Period 4 Challenge", items:[
    {kind:"number",sym:"Sc",name:"Scandium",z:21,prompt:"What is the atomic number of Scandium (Sc)?",options:["22","20","23","21"],answer:"21",hint:"This transition metal is near #21.",explanation:"Scandium (Sc) is element #21."},
    {kind:"number",sym:"Ti",name:"Titanium",z:22,prompt:"What is the atomic number of Titanium (Ti)?",options:["21","24","22","23"],answer:"22",hint:"This transition metal is near #22.",explanation:"Titanium (Ti) is element #22."},
    {kind:"number",sym:"V",name:"Vanadium",z:23,prompt:"What is the atomic number of Vanadium (V)?",options:["25","23","24","22"],answer:"23",hint:"This transition metal is near #23.",explanation:"Vanadium (V) is element #23."},
    {kind:"number",sym:"Cr",name:"Chromium",z:24,prompt:"What is the atomic number of Chromium (Cr)?",options:["24","25","23","26"],answer:"24",hint:"This transition metal is near #24.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Mn",name:"Manganese",z:25,prompt:"What is the atomic number of Manganese (Mn)?",options:["26","24","27","25"],answer:"25",hint:"This transition metal is near #25.",explanation:"Manganese (Mn) is element #25."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Co",name:"Cobalt",z:27,prompt:"What is the atomic number of Cobalt (Co)?",options:["29","27","28","26"],answer:"27",hint:"This transition metal is near #27.",explanation:"Cobalt (Co) is element #27."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Cu",name:"Copper",z:29,prompt:"What is the atomic number of Copper (Cu)?",options:["30","28","31","29"],answer:"29",hint:"This transition metal is near #29.",explanation:"Copper (Cu) is element #29."},
    {kind:"number",sym:"Zn",name:"Zinc",z:30,prompt:"What is the atomic number of Zinc (Zn)?",options:["29","32","30","31"],answer:"30",hint:"This transition metal is near #30.",explanation:"Zinc (Zn) is element #30."},
    {kind:"find",sym:"Sc",name:"Scandium",z:21,prompt:"Tap Scandium (Sc) on the table.",options:null,answer:"Sc",hint:"Look around period 4, group 3.",explanation:"Scandium (Sc) is element #21."},
    {kind:"find",sym:"V",name:"Vanadium",z:23,prompt:"Tap Vanadium (V) on the table.",options:null,answer:"V",hint:"Look around period 4, group 5.",explanation:"Vanadium (V) is element #23."},
  ]},
  { id:59, name:"Period 5 Challenge", items:[
    {kind:"number",sym:"Y",name:"Yttrium",z:39,prompt:"What is the atomic number of Yttrium (Y)?",options:["41","39","40","38"],answer:"39",hint:"This transition metal is near #39.",explanation:"Yttrium (Y) is element #39."},
    {kind:"number",sym:"Zr",name:"Zirconium",z:40,prompt:"What is the atomic number of Zirconium (Zr)?",options:["40","41","39","42"],answer:"40",hint:"This transition metal is near #40.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"number",sym:"Nb",name:"Niobium",z:41,prompt:"What is the atomic number of Niobium (Nb)?",options:["42","40","43","41"],answer:"41",hint:"This transition metal is near #41.",explanation:"Niobium (Nb) is element #41."},
    {kind:"number",sym:"Mo",name:"Molybdenum",z:42,prompt:"What is the atomic number of Molybdenum (Mo)?",options:["41","44","42","43"],answer:"42",hint:"This transition metal is near #42.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"number",sym:"Tc",name:"Technetium",z:43,prompt:"What is the atomic number of Technetium (Tc)?",options:["45","43","44","42"],answer:"43",hint:"This transition metal is near #43.",explanation:"Technetium (Tc) is element #43."},
    {kind:"number",sym:"Ru",name:"Ruthenium",z:44,prompt:"What is the atomic number of Ruthenium (Ru)?",options:["44","45","43","46"],answer:"44",hint:"This transition metal is near #44.",explanation:"Ruthenium (Ru) is element #44."},
    {kind:"number",sym:"Rh",name:"Rhodium",z:45,prompt:"What is the atomic number of Rhodium (Rh)?",options:["46","44","47","45"],answer:"45",hint:"This transition metal is near #45.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"number",sym:"Pd",name:"Palladium",z:46,prompt:"What is the atomic number of Palladium (Pd)?",options:["45","48","46","47"],answer:"46",hint:"This transition metal is near #46.",explanation:"Palladium (Pd) is element #46."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Cd",name:"Cadmium",z:48,prompt:"What is the atomic number of Cadmium (Cd)?",options:["48","49","47","50"],answer:"48",hint:"This transition metal is near #48.",explanation:"Cadmium (Cd) is element #48."},
    {kind:"find",sym:"Y",name:"Yttrium",z:39,prompt:"Tap Yttrium (Y) on the table.",options:null,answer:"Y",hint:"Look around period 5, group 3.",explanation:"Yttrium (Y) is element #39."},
    {kind:"find",sym:"Nb",name:"Niobium",z:41,prompt:"Tap Niobium (Nb) on the table.",options:null,answer:"Nb",hint:"Look around period 5, group 5.",explanation:"Niobium (Nb) is element #41."},
  ]},
  { id:60, name:"Milestone 60", items:[
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Rn",name:"Radon",z:86,prompt:"Tap Radon (Rn) on the table.",options:null,answer:"Rn",hint:"Look around period 6, group 18.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Pu",name:"Plutonium",z:94,prompt:"What is the atomic number of Plutonium (Pu)?",options:["93","96","94","95"],answer:"94",hint:"This actinide is near #94.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["S","Po","Pu","Pr"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Fe","Ce","Hg"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Pt",name:"Platinum",z:78,prompt:"Which symbol belongs to Platinum?",options:["Nd","Yb","Pt","Ne"],answer:"Pt",hint:"Platinum is a transition metal.",explanation:"Platinum (Pt) is element #78."},
    {kind:"name",sym:"Am",name:"Americium",z:95,prompt:"Which element has atomic number 95?",options:["Fermium","Americium","Astatine","Rutherfordium"],answer:"Americium",hint:"Atomic number 95 is a actinide.",explanation:"Americium (Am) is element #95."},
    {kind:"name",sym:"Cm",name:"Curium",z:96,prompt:"Which element has atomic number 96?",options:["Curium","Nobelium","Neptunium","Cobalt"],answer:"Curium",hint:"Atomic number 96 is a actinide.",explanation:"Curium (Cm) is element #96."},
  ]},
  { id:61, name:"Mixed Main Groups", items:[
    {kind:"name",sym:"Ga",name:"Gallium",z:31,prompt:"Which element has atomic number 31?",options:["Indium","Gallium","Europium","Mendelevium"],answer:"Gallium",hint:"Atomic number 31 is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"name",sym:"In",name:"Indium",z:49,prompt:"Which element has atomic number 49?",options:["Xenon","Oganesson","Palladium","Indium"],answer:"Indium",hint:"Atomic number 49 is a post-transition metal.",explanation:"Indium (In) is element #49."},
    {kind:"name",sym:"Tl",name:"Thallium",z:81,prompt:"Which element has atomic number 81?",options:["Thulium","Darmstadtium","Gallium","Thallium"],answer:"Thallium",hint:"Atomic number 81 is a post-transition metal.",explanation:"Thallium (Tl) is element #81."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Gold","Ytterbium","Flerovium"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"name",sym:"Sn",name:"Tin",z:50,prompt:"Which element has atomic number 50?",options:["Rutherfordium","Niobium","Tin","Zinc"],answer:"Tin",hint:"Atomic number 50 is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"name",sym:"Pb",name:"Lead",z:82,prompt:"Which element has atomic number 82?",options:["Thallium","Sulfur","Lead","Gallium"],answer:"Lead",hint:"Atomic number 82 is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"Ga",name:"Gallium",z:31,prompt:"Which symbol belongs to Gallium?",options:["Cr","Ga","Y","Og"],answer:"Ga",hint:"Gallium is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"symbol",sym:"In",name:"Indium",z:49,prompt:"Which symbol belongs to Indium?",options:["Tm","Ge","Rf","In"],answer:"In",hint:"Indium is a post-transition metal.",explanation:"Indium (In) is element #49."},
    {kind:"symbol",sym:"Tl",name:"Thallium",z:81,prompt:"Which symbol belongs to Thallium?",options:["Li","Th","Ce","Tl"],answer:"Tl",hint:"Thallium is a post-transition metal.",explanation:"Thallium (Tl) is element #81."},
    {kind:"number",sym:"Ga",name:"Gallium",z:31,prompt:"What is the atomic number of Gallium (Ga)?",options:["33","31","32","30"],answer:"31",hint:"This post-transition metal is near #31.",explanation:"Gallium (Ga) is element #31."},
    {kind:"number",sym:"In",name:"Indium",z:49,prompt:"What is the atomic number of Indium (In)?",options:["50","48","51","49"],answer:"49",hint:"This post-transition metal is near #49.",explanation:"Indium (In) is element #49."},
    {kind:"number",sym:"Tl",name:"Thallium",z:81,prompt:"What is the atomic number of Thallium (Tl)?",options:["82","80","83","81"],answer:"81",hint:"This post-transition metal is near #81.",explanation:"Thallium (Tl) is element #81."},
    {kind:"find",sym:"Ga",name:"Gallium",z:31,prompt:"Tap Gallium (Ga) on the table.",options:null,answer:"Ga",hint:"Look around period 4, group 13.",explanation:"Gallium (Ga) is element #31."},
    {kind:"find",sym:"Tl",name:"Thallium",z:81,prompt:"Tap Thallium (Tl) on the table.",options:null,answer:"Tl",hint:"Look around period 6, group 13.",explanation:"Thallium (Tl) is element #81."},
  ]},
  { id:62, name:"Chalcogens", items:[
    {kind:"name",sym:"O",name:"Oxygen",z:8,prompt:"Which element has atomic number 8?",options:["Oxygen","Holmium","Rubidium","Caesium"],answer:"Oxygen",hint:"Atomic number 8 is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"name",sym:"S",name:"Sulfur",z:16,prompt:"Which element has atomic number 16?",options:["Sulfur","Hydrogen","Sodium","Fluorine"],answer:"Sulfur",hint:"Atomic number 16 is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"name",sym:"Se",name:"Selenium",z:34,prompt:"Which element has atomic number 34?",options:["Oxygen","Neon","Selenium","Rubidium"],answer:"Selenium",hint:"Atomic number 34 is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"name",sym:"Te",name:"Tellurium",z:52,prompt:"Which element has atomic number 52?",options:["Tellurium","Plutonium","Hydrogen","Radon"],answer:"Tellurium",hint:"Atomic number 52 is a metalloid.",explanation:"Tellurium (Te) is element #52."},
    {kind:"name",sym:"Po",name:"Polonium",z:84,prompt:"Which element has atomic number 84?",options:["Polonium","Calcium","Actinium","Europium"],answer:"Polonium",hint:"Atomic number 84 is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"symbol",sym:"Se",name:"Selenium",z:34,prompt:"Which symbol belongs to Selenium?",options:["Fe","Ar","Se","C"],answer:"Se",hint:"Selenium is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"symbol",sym:"Te",name:"Tellurium",z:52,prompt:"Which symbol belongs to Tellurium?",options:["Te","Fm","Gd","Re"],answer:"Te",hint:"Tellurium is a metalloid.",explanation:"Tellurium (Te) is element #52."},
    {kind:"symbol",sym:"Po",name:"Polonium",z:84,prompt:"Which symbol belongs to Polonium?",options:["Po","Pr","At","P"],answer:"Po",hint:"Polonium is a post-transition metal.",explanation:"Polonium (Po) is element #84."},
    {kind:"number",sym:"Se",name:"Selenium",z:34,prompt:"What is the atomic number of Selenium (Se)?",options:["33","36","34","35"],answer:"34",hint:"This nonmetal is near #34.",explanation:"Selenium (Se) is element #34."},
    {kind:"number",sym:"Te",name:"Tellurium",z:52,prompt:"What is the atomic number of Tellurium (Te)?",options:["52","53","51","54"],answer:"52",hint:"This metalloid is near #52.",explanation:"Tellurium (Te) is element #52."},
    {kind:"number",sym:"Po",name:"Polonium",z:84,prompt:"What is the atomic number of Polonium (Po)?",options:["84","85","83","86"],answer:"84",hint:"This post-transition metal is near #84.",explanation:"Polonium (Po) is element #84."},
    {kind:"find",sym:"Se",name:"Selenium",z:34,prompt:"Tap Selenium (Se) on the table.",options:null,answer:"Se",hint:"Look around period 4, group 16.",explanation:"Selenium (Se) is element #34."},
    {kind:"find",sym:"Te",name:"Tellurium",z:52,prompt:"Tap Tellurium (Te) on the table.",options:null,answer:"Te",hint:"Look around period 5, group 16.",explanation:"Tellurium (Te) is element #52."},
    {kind:"find",sym:"Po",name:"Polonium",z:84,prompt:"Tap Polonium (Po) on the table.",options:null,answer:"Po",hint:"Look around period 6, group 16.",explanation:"Polonium (Po) is element #84."},
  ]},
  { id:63, name:"Pnictogens", items:[
    {kind:"name",sym:"N",name:"Nitrogen",z:7,prompt:"Which element has atomic number 7?",options:["Cobalt","Nitrogen","Lithium","Yttrium"],answer:"Nitrogen",hint:"Atomic number 7 is a nonmetal.",explanation:"Nitrogen (N) is element #7."},
    {kind:"name",sym:"P",name:"Phosphorus",z:15,prompt:"Which element has atomic number 15?",options:["Magnesium","Phosphorus","Argon","Iron"],answer:"Phosphorus",hint:"Atomic number 15 is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
    {kind:"name",sym:"As",name:"Arsenic",z:33,prompt:"Which element has atomic number 33?",options:["Selenium","Californium","Uranium","Arsenic"],answer:"Arsenic",hint:"Atomic number 33 is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"name",sym:"Sb",name:"Antimony",z:51,prompt:"Which element has atomic number 51?",options:["Sodium","Antimony","Samarium","Cadmium"],answer:"Antimony",hint:"Atomic number 51 is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"name",sym:"Bi",name:"Bismuth",z:83,prompt:"Which element has atomic number 83?",options:["Oxygen","Bismuth","Lanthanum","Tin"],answer:"Bismuth",hint:"Atomic number 83 is a post-transition metal.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"symbol",sym:"As",name:"Arsenic",z:33,prompt:"Which symbol belongs to Arsenic?",options:["Cu","Fl","Ag","As"],answer:"As",hint:"Arsenic is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"symbol",sym:"Sb",name:"Antimony",z:51,prompt:"Which symbol belongs to Antimony?",options:["F","Sb","U","Os"],answer:"Sb",hint:"Antimony is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"symbol",sym:"Bi",name:"Bismuth",z:83,prompt:"Which symbol belongs to Bismuth?",options:["V","Bi","Lu","Db"],answer:"Bi",hint:"Bismuth is a post-transition metal.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"number",sym:"As",name:"Arsenic",z:33,prompt:"What is the atomic number of Arsenic (As)?",options:["34","32","35","33"],answer:"33",hint:"This metalloid is near #33.",explanation:"Arsenic (As) is element #33."},
    {kind:"number",sym:"Sb",name:"Antimony",z:51,prompt:"What is the atomic number of Antimony (Sb)?",options:["53","51","52","50"],answer:"51",hint:"This metalloid is near #51.",explanation:"Antimony (Sb) is element #51."},
    {kind:"number",sym:"Bi",name:"Bismuth",z:83,prompt:"What is the atomic number of Bismuth (Bi)?",options:["85","83","84","82"],answer:"83",hint:"This post-transition metal is near #83.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"find",sym:"As",name:"Arsenic",z:33,prompt:"Tap Arsenic (As) on the table.",options:null,answer:"As",hint:"Look around period 4, group 15.",explanation:"Arsenic (As) is element #33."},
    {kind:"find",sym:"Sb",name:"Antimony",z:51,prompt:"Tap Antimony (Sb) on the table.",options:null,answer:"Sb",hint:"Look around period 5, group 15.",explanation:"Antimony (Sb) is element #51."},
    {kind:"find",sym:"Bi",name:"Bismuth",z:83,prompt:"Tap Bismuth (Bi) on the table.",options:null,answer:"Bi",hint:"Look around period 6, group 15.",explanation:"Bismuth (Bi) is element #83."},
  ]},
  { id:64, name:"Alkaline Earth Family", items:[
    {kind:"name",sym:"Be",name:"Beryllium",z:4,prompt:"Which element has atomic number 4?",options:["Beryllium","Nobelium","Gallium","Oxygen"],answer:"Beryllium",hint:"Atomic number 4 is a alkaline earth metal.",explanation:"Beryllium (Be) is element #4."},
    {kind:"name",sym:"Mg",name:"Magnesium",z:12,prompt:"Which element has atomic number 12?",options:["Magnesium","Cobalt","Bromine","Vanadium"],answer:"Magnesium",hint:"Atomic number 12 is a alkaline earth metal.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"name",sym:"Ca",name:"Calcium",z:20,prompt:"Which element has atomic number 20?",options:["Calcium","Niobium","Dubnium","Iron"],answer:"Calcium",hint:"Atomic number 20 is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"name",sym:"Sr",name:"Strontium",z:38,prompt:"Which element has atomic number 38?",options:["Gallium","Praseodymium","Strontium","Palladium"],answer:"Strontium",hint:"Atomic number 38 is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"name",sym:"Ba",name:"Barium",z:56,prompt:"Which element has atomic number 56?",options:["Barium","Fermium","Ruthenium","Lead"],answer:"Barium",hint:"Atomic number 56 is a alkaline earth metal.",explanation:"Barium (Ba) is element #56."},
    {kind:"name",sym:"Ra",name:"Radium",z:88,prompt:"Which element has atomic number 88?",options:["Radium","Calcium","Bromine","Barium"],answer:"Radium",hint:"Atomic number 88 is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"symbol",sym:"Sr",name:"Strontium",z:38,prompt:"Which symbol belongs to Strontium?",options:["Tc","Ga","Sr","Ti"],answer:"Sr",hint:"Strontium is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"symbol",sym:"Ba",name:"Barium",z:56,prompt:"Which symbol belongs to Barium?",options:["Ba","Cs","Gd","Na"],answer:"Ba",hint:"Barium is a alkaline earth metal.",explanation:"Barium (Ba) is element #56."},
    {kind:"symbol",sym:"Ra",name:"Radium",z:88,prompt:"Which symbol belongs to Radium?",options:["Ra","Cm","Sr","Kr"],answer:"Ra",hint:"Radium is a alkaline earth metal.",explanation:"Radium (Ra) is element #88."},
    {kind:"number",sym:"Sr",name:"Strontium",z:38,prompt:"What is the atomic number of Strontium (Sr)?",options:["37","40","38","39"],answer:"38",hint:"This alkaline earth metal is near #38.",explanation:"Strontium (Sr) is element #38."},
    {kind:"number",sym:"Ba",name:"Barium",z:56,prompt:"What is the atomic number of Barium (Ba)?",options:["56","57","55","58"],answer:"56",hint:"This alkaline earth metal is near #56.",explanation:"Barium (Ba) is element #56."},
    {kind:"number",sym:"Ra",name:"Radium",z:88,prompt:"What is the atomic number of Radium (Ra)?",options:["88","89","87","90"],answer:"88",hint:"This alkaline earth metal is near #88.",explanation:"Radium (Ra) is element #88."},
    {kind:"find",sym:"Ba",name:"Barium",z:56,prompt:"Tap Barium (Ba) on the table.",options:null,answer:"Ba",hint:"Look around period 6, group 2.",explanation:"Barium (Ba) is element #56."},
    {kind:"find",sym:"Ra",name:"Radium",z:88,prompt:"Tap Radium (Ra) on the table.",options:null,answer:"Ra",hint:"Look around period 7, group 2.",explanation:"Radium (Ra) is element #88."},
  ]},
  { id:65, name:"Alkali Family Full", items:[
    {kind:"name",sym:"Li",name:"Lithium",z:3,prompt:"Which element has atomic number 3?",options:["Potassium","Lithium","Americium","Tellurium"],answer:"Lithium",hint:"Atomic number 3 is a alkali metal.",explanation:"Lithium (Li) is element #3."},
    {kind:"name",sym:"Na",name:"Sodium",z:11,prompt:"Which element has atomic number 11?",options:["Gallium","Sodium","Uranium","Argon"],answer:"Sodium",hint:"Atomic number 11 is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"name",sym:"K",name:"Potassium",z:19,prompt:"Which element has atomic number 19?",options:["Lawrencium","Potassium","Manganese","Europium"],answer:"Potassium",hint:"Atomic number 19 is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"name",sym:"Rb",name:"Rubidium",z:37,prompt:"Which element has atomic number 37?",options:["Indium","Nobelium","Germanium","Rubidium"],answer:"Rubidium",hint:"Atomic number 37 is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"name",sym:"Cs",name:"Caesium",z:55,prompt:"Which element has atomic number 55?",options:["Argon","Caesium","Thallium","Gadolinium"],answer:"Caesium",hint:"Atomic number 55 is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
    {kind:"name",sym:"Fr",name:"Francium",z:87,prompt:"Which element has atomic number 87?",options:["Argon","Francium","Manganese","Polonium"],answer:"Francium",hint:"Atomic number 87 is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"symbol",sym:"Rb",name:"Rubidium",z:37,prompt:"Which symbol belongs to Rubidium?",options:["Fl","Rn","Rf","Rb"],answer:"Rb",hint:"Rubidium is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"symbol",sym:"Cs",name:"Caesium",z:55,prompt:"Which symbol belongs to Caesium?",options:["Ba","Cs","Zn","Co"],answer:"Cs",hint:"Caesium is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
    {kind:"symbol",sym:"Fr",name:"Francium",z:87,prompt:"Which symbol belongs to Francium?",options:["H","Fr","Na","Zn"],answer:"Fr",hint:"Francium is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"number",sym:"Rb",name:"Rubidium",z:37,prompt:"What is the atomic number of Rubidium (Rb)?",options:["38","36","39","37"],answer:"37",hint:"This alkali metal is near #37.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"number",sym:"Cs",name:"Caesium",z:55,prompt:"What is the atomic number of Caesium (Cs)?",options:["57","55","56","54"],answer:"55",hint:"This alkali metal is near #55.",explanation:"Caesium (Cs) is element #55."},
    {kind:"number",sym:"Fr",name:"Francium",z:87,prompt:"What is the atomic number of Francium (Fr)?",options:["89","87","88","86"],answer:"87",hint:"This alkali metal is near #87.",explanation:"Francium (Fr) is element #87."},
    {kind:"find",sym:"Cs",name:"Caesium",z:55,prompt:"Tap Caesium (Cs) on the table.",options:null,answer:"Cs",hint:"Look around period 6, group 1.",explanation:"Caesium (Cs) is element #55."},
    {kind:"find",sym:"Fr",name:"Francium",z:87,prompt:"Tap Francium (Fr) on the table.",options:null,answer:"Fr",hint:"Look around period 7, group 1.",explanation:"Francium (Fr) is element #87."},
  ]},
  { id:66, name:"Period 6 Challenge", items:[
    {kind:"number",sym:"Hf",name:"Hafnium",z:72,prompt:"What is the atomic number of Hafnium (Hf)?",options:["72","73","71","74"],answer:"72",hint:"This transition metal is near #72.",explanation:"Hafnium (Hf) is element #72."},
    {kind:"number",sym:"Ta",name:"Tantalum",z:73,prompt:"What is the atomic number of Tantalum (Ta)?",options:["74","72","75","73"],answer:"73",hint:"This transition metal is near #73.",explanation:"Tantalum (Ta) is element #73."},
    {kind:"number",sym:"W",name:"Tungsten",z:74,prompt:"What is the atomic number of Tungsten (W)?",options:["73","76","74","75"],answer:"74",hint:"This transition metal is near #74.",explanation:"Tungsten (W) is element #74."},
    {kind:"number",sym:"Re",name:"Rhenium",z:75,prompt:"What is the atomic number of Rhenium (Re)?",options:["77","75","76","74"],answer:"75",hint:"This transition metal is near #75.",explanation:"Rhenium (Re) is element #75."},
    {kind:"number",sym:"Os",name:"Osmium",z:76,prompt:"What is the atomic number of Osmium (Os)?",options:["76","77","75","78"],answer:"76",hint:"This transition metal is near #76.",explanation:"Osmium (Os) is element #76."},
    {kind:"number",sym:"Ir",name:"Iridium",z:77,prompt:"What is the atomic number of Iridium (Ir)?",options:["78","76","79","77"],answer:"77",hint:"This transition metal is near #77.",explanation:"Iridium (Ir) is element #77."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"Hg",name:"Mercury",z:80,prompt:"What is the atomic number of Mercury (Hg)?",options:["80","81","79","82"],answer:"80",hint:"This transition metal is near #80.",explanation:"Mercury (Hg) is element #80."},
    {kind:"number",sym:"Tl",name:"Thallium",z:81,prompt:"What is the atomic number of Thallium (Tl)?",options:["82","80","83","81"],answer:"81",hint:"This post-transition metal is near #81.",explanation:"Thallium (Tl) is element #81."},
    {kind:"number",sym:"Pb",name:"Lead",z:82,prompt:"What is the atomic number of Lead (Pb)?",options:["81","84","82","83"],answer:"82",hint:"This post-transition metal is near #82.",explanation:"Lead (Pb) is element #82."},
    {kind:"number",sym:"Bi",name:"Bismuth",z:83,prompt:"What is the atomic number of Bismuth (Bi)?",options:["85","83","84","82"],answer:"83",hint:"This post-transition metal is near #83.",explanation:"Bismuth (Bi) is element #83."},
    {kind:"find",sym:"Hf",name:"Hafnium",z:72,prompt:"Tap Hafnium (Hf) on the table.",options:null,answer:"Hf",hint:"Look around period 6, group 4.",explanation:"Hafnium (Hf) is element #72."},
    {kind:"find",sym:"Ta",name:"Tantalum",z:73,prompt:"Tap Tantalum (Ta) on the table.",options:null,answer:"Ta",hint:"Look around period 6, group 5.",explanation:"Tantalum (Ta) is element #73."},
  ]},
  { id:67, name:"Lanthanide Numbers", items:[
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"Ce",name:"Cerium",z:58,prompt:"What is the atomic number of Cerium (Ce)?",options:["57","60","58","59"],answer:"58",hint:"This lanthanide is near #58.",explanation:"Cerium (Ce) is element #58."},
    {kind:"number",sym:"Pr",name:"Praseodymium",z:59,prompt:"What is the atomic number of Praseodymium (Pr)?",options:["61","59","60","58"],answer:"59",hint:"This lanthanide is near #59.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"number",sym:"Nd",name:"Neodymium",z:60,prompt:"What is the atomic number of Neodymium (Nd)?",options:["60","61","59","62"],answer:"60",hint:"This lanthanide is near #60.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"number",sym:"Pm",name:"Promethium",z:61,prompt:"What is the atomic number of Promethium (Pm)?",options:["62","60","63","61"],answer:"61",hint:"This lanthanide is near #61.",explanation:"Promethium (Pm) is element #61."},
    {kind:"number",sym:"Sm",name:"Samarium",z:62,prompt:"What is the atomic number of Samarium (Sm)?",options:["61","64","62","63"],answer:"62",hint:"This lanthanide is near #62.",explanation:"Samarium (Sm) is element #62."},
    {kind:"number",sym:"Eu",name:"Europium",z:63,prompt:"What is the atomic number of Europium (Eu)?",options:["65","63","64","62"],answer:"63",hint:"This lanthanide is near #63.",explanation:"Europium (Eu) is element #63."},
    {kind:"number",sym:"Gd",name:"Gadolinium",z:64,prompt:"What is the atomic number of Gadolinium (Gd)?",options:["64","65","63","66"],answer:"64",hint:"This lanthanide is near #64.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"number",sym:"Tb",name:"Terbium",z:65,prompt:"What is the atomic number of Terbium (Tb)?",options:["66","64","67","65"],answer:"65",hint:"This lanthanide is near #65.",explanation:"Terbium (Tb) is element #65."},
    {kind:"number",sym:"Dy",name:"Dysprosium",z:66,prompt:"What is the atomic number of Dysprosium (Dy)?",options:["65","68","66","67"],answer:"66",hint:"This lanthanide is near #66.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"number",sym:"Ho",name:"Holmium",z:67,prompt:"What is the atomic number of Holmium (Ho)?",options:["69","67","68","66"],answer:"67",hint:"This lanthanide is near #67.",explanation:"Holmium (Ho) is element #67."},
    {kind:"number",sym:"Er",name:"Erbium",z:68,prompt:"What is the atomic number of Erbium (Er)?",options:["68","69","67","70"],answer:"68",hint:"This lanthanide is near #68.",explanation:"Erbium (Er) is element #68."},
    {kind:"number",sym:"Tm",name:"Thulium",z:69,prompt:"What is the atomic number of Thulium (Tm)?",options:["70","68","71","69"],answer:"69",hint:"This lanthanide is near #69.",explanation:"Thulium (Tm) is element #69."},
    {kind:"number",sym:"Yb",name:"Ytterbium",z:70,prompt:"What is the atomic number of Ytterbium (Yb)?",options:["69","72","70","71"],answer:"70",hint:"This lanthanide is near #70.",explanation:"Ytterbium (Yb) is element #70."},
  ]},
  { id:68, name:"Lanthanide Symbols", items:[
    {kind:"symbol",sym:"La",name:"Lanthanum",z:57,prompt:"Which symbol belongs to Lanthanum?",options:["As","U","Xe","La"],answer:"La",hint:"Lanthanum is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"symbol",sym:"Ce",name:"Cerium",z:58,prompt:"Which symbol belongs to Cerium?",options:["F","Li","Ce","P"],answer:"Ce",hint:"Cerium is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"symbol",sym:"Pr",name:"Praseodymium",z:59,prompt:"Which symbol belongs to Praseodymium?",options:["Tm","Pr","Rh","In"],answer:"Pr",hint:"Praseodymium is a lanthanide.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"symbol",sym:"Nd",name:"Neodymium",z:60,prompt:"Which symbol belongs to Neodymium?",options:["Nd","Rg","I","Sc"],answer:"Nd",hint:"Neodymium is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"symbol",sym:"Pm",name:"Promethium",z:61,prompt:"Which symbol belongs to Promethium?",options:["Pu","Er","Rn","Pm"],answer:"Pm",hint:"Promethium is a lanthanide.",explanation:"Promethium (Pm) is element #61."},
    {kind:"symbol",sym:"Sm",name:"Samarium",z:62,prompt:"Which symbol belongs to Samarium?",options:["Sb","Ne","Sm","Si"],answer:"Sm",hint:"Samarium is a lanthanide.",explanation:"Samarium (Sm) is element #62."},
    {kind:"symbol",sym:"Eu",name:"Europium",z:63,prompt:"Which symbol belongs to Europium?",options:["Ne","Eu","Yb","Ba"],answer:"Eu",hint:"Europium is a lanthanide.",explanation:"Europium (Eu) is element #63."},
    {kind:"symbol",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which symbol belongs to Gadolinium?",options:["Gd","In","Cf","Nb"],answer:"Gd",hint:"Gadolinium is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"symbol",sym:"Tb",name:"Terbium",z:65,prompt:"Which symbol belongs to Terbium?",options:["Nd","Sr","Rg","Tb"],answer:"Tb",hint:"Terbium is a lanthanide.",explanation:"Terbium (Tb) is element #65."},
    {kind:"symbol",sym:"Dy",name:"Dysprosium",z:66,prompt:"Which symbol belongs to Dysprosium?",options:["Fe","Ce","Dy","Ho"],answer:"Dy",hint:"Dysprosium is a lanthanide.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"symbol",sym:"Ho",name:"Holmium",z:67,prompt:"Which symbol belongs to Holmium?",options:["Pr","Ho","Sc","Cl"],answer:"Ho",hint:"Holmium is a lanthanide.",explanation:"Holmium (Ho) is element #67."},
    {kind:"symbol",sym:"Er",name:"Erbium",z:68,prompt:"Which symbol belongs to Erbium?",options:["Er","P","Am","Cu"],answer:"Er",hint:"Erbium is a lanthanide.",explanation:"Erbium (Er) is element #68."},
    {kind:"symbol",sym:"Tm",name:"Thulium",z:69,prompt:"Which symbol belongs to Thulium?",options:["Te","Sb","Ti","Tm"],answer:"Tm",hint:"Thulium is a lanthanide.",explanation:"Thulium (Tm) is element #69."},
    {kind:"symbol",sym:"Yb",name:"Ytterbium",z:70,prompt:"Which symbol belongs to Ytterbium?",options:["Tm","Tb","Yb","Ho"],answer:"Yb",hint:"Ytterbium is a lanthanide.",explanation:"Ytterbium (Yb) is element #70."},
  ]},
  { id:69, name:"Lanthanide Find", items:[
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"Ce",name:"Cerium",z:58,prompt:"Tap Cerium (Ce) on the table.",options:null,answer:"Ce",hint:"Look around period 6 (lanthanide row), group 4.",explanation:"Cerium (Ce) is element #58."},
    {kind:"find",sym:"Pr",name:"Praseodymium",z:59,prompt:"Tap Praseodymium (Pr) on the table.",options:null,answer:"Pr",hint:"Look around period 6 (lanthanide row), group 5.",explanation:"Praseodymium (Pr) is element #59."},
    {kind:"find",sym:"Nd",name:"Neodymium",z:60,prompt:"Tap Neodymium (Nd) on the table.",options:null,answer:"Nd",hint:"Look around period 6 (lanthanide row), group 6.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"find",sym:"Pm",name:"Promethium",z:61,prompt:"Tap Promethium (Pm) on the table.",options:null,answer:"Pm",hint:"Look around period 6 (lanthanide row), group 7.",explanation:"Promethium (Pm) is element #61."},
    {kind:"find",sym:"Sm",name:"Samarium",z:62,prompt:"Tap Samarium (Sm) on the table.",options:null,answer:"Sm",hint:"Look around period 6 (lanthanide row), group 8.",explanation:"Samarium (Sm) is element #62."},
    {kind:"find",sym:"Eu",name:"Europium",z:63,prompt:"Tap Europium (Eu) on the table.",options:null,answer:"Eu",hint:"Look around period 6 (lanthanide row), group 9.",explanation:"Europium (Eu) is element #63."},
    {kind:"find",sym:"Gd",name:"Gadolinium",z:64,prompt:"Tap Gadolinium (Gd) on the table.",options:null,answer:"Gd",hint:"Look around period 6 (lanthanide row), group 10.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"find",sym:"Tb",name:"Terbium",z:65,prompt:"Tap Terbium (Tb) on the table.",options:null,answer:"Tb",hint:"Look around period 6 (lanthanide row), group 11.",explanation:"Terbium (Tb) is element #65."},
    {kind:"find",sym:"Dy",name:"Dysprosium",z:66,prompt:"Tap Dysprosium (Dy) on the table.",options:null,answer:"Dy",hint:"Look around period 6 (lanthanide row), group 12.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"find",sym:"Ho",name:"Holmium",z:67,prompt:"Tap Holmium (Ho) on the table.",options:null,answer:"Ho",hint:"Look around period 6 (lanthanide row), group 13.",explanation:"Holmium (Ho) is element #67."},
    {kind:"find",sym:"Er",name:"Erbium",z:68,prompt:"Tap Erbium (Er) on the table.",options:null,answer:"Er",hint:"Look around period 6 (lanthanide row), group 14.",explanation:"Erbium (Er) is element #68."},
    {kind:"find",sym:"Tm",name:"Thulium",z:69,prompt:"Tap Thulium (Tm) on the table.",options:null,answer:"Tm",hint:"Look around period 6 (lanthanide row), group 15.",explanation:"Thulium (Tm) is element #69."},
    {kind:"find",sym:"Yb",name:"Ytterbium",z:70,prompt:"Tap Ytterbium (Yb) on the table.",options:null,answer:"Yb",hint:"Look around period 6 (lanthanide row), group 16.",explanation:"Ytterbium (Yb) is element #70."},
  ]},
  { id:70, name:"Milestone 70", items:[
    {kind:"find",sym:"Lu",name:"Lutetium",z:71,prompt:"Tap Lutetium (Lu) on the table.",options:null,answer:"Lu",hint:"Look around period 6 (lanthanide row), group 17.",explanation:"Lutetium (Lu) is element #71."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Rn",name:"Radon",z:86,prompt:"Tap Radon (Rn) on the table.",options:null,answer:"Rn",hint:"Look around period 6, group 18.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"Lu",name:"Lutetium",z:71,prompt:"What is the atomic number of Lutetium (Lu)?",options:["73","71","72","70"],answer:"71",hint:"This lanthanide is near #71.",explanation:"Lutetium (Lu) is element #71."},
    {kind:"number",sym:"Pt",name:"Platinum",z:78,prompt:"What is the atomic number of Platinum (Pt)?",options:["77","80","78","79"],answer:"78",hint:"This transition metal is near #78.",explanation:"Platinum (Pt) is element #78."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Lu",name:"Lutetium",z:71,prompt:"Which symbol belongs to Lutetium?",options:["Re","Lu","Sg","Xe"],answer:"Lu",hint:"Lutetium is a lanthanide.",explanation:"Lutetium (Lu) is element #71."},
    {kind:"symbol",sym:"Yb",name:"Ytterbium",z:70,prompt:"Which symbol belongs to Ytterbium?",options:["Nd","Dy","Yb","In"],answer:"Yb",hint:"Ytterbium is a lanthanide.",explanation:"Ytterbium (Yb) is element #70."},
    {kind:"symbol",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which symbol belongs to Gadolinium?",options:["Gd","Ho","As","Nd"],answer:"Gd",hint:"Gadolinium is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"name",sym:"Dy",name:"Dysprosium",z:66,prompt:"Which element has atomic number 66?",options:["Neodymium","Yttrium","Dysprosium","Platinum"],answer:"Dysprosium",hint:"Atomic number 66 is a lanthanide.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"name",sym:"Ho",name:"Holmium",z:67,prompt:"Which element has atomic number 67?",options:["Nobelium","Holmium","Gold","Indium"],answer:"Holmium",hint:"Atomic number 67 is a lanthanide.",explanation:"Holmium (Ho) is element #67."},
    {kind:"name",sym:"Er",name:"Erbium",z:68,prompt:"Which element has atomic number 68?",options:["Erbium","Cerium","Roentgenium","Calcium"],answer:"Erbium",hint:"Atomic number 68 is a lanthanide.",explanation:"Erbium (Er) is element #68."},
    {kind:"name",sym:"Tm",name:"Thulium",z:69,prompt:"Which element has atomic number 69?",options:["Cerium","Yttrium","Potassium","Thulium"],answer:"Thulium",hint:"Atomic number 69 is a lanthanide.",explanation:"Thulium (Tm) is element #69."},
  ]},
  { id:71, name:"Actinide Numbers", items:[
    {kind:"number",sym:"Ac",name:"Actinium",z:89,prompt:"What is the atomic number of Actinium (Ac)?",options:["90","88","91","89"],answer:"89",hint:"This actinide is near #89.",explanation:"Actinium (Ac) is element #89."},
    {kind:"number",sym:"Th",name:"Thorium",z:90,prompt:"What is the atomic number of Thorium (Th)?",options:["89","92","90","91"],answer:"90",hint:"This actinide is near #90.",explanation:"Thorium (Th) is element #90."},
    {kind:"number",sym:"Pa",name:"Protactinium",z:91,prompt:"What is the atomic number of Protactinium (Pa)?",options:["93","91","92","90"],answer:"91",hint:"This actinide is near #91.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Np",name:"Neptunium",z:93,prompt:"What is the atomic number of Neptunium (Np)?",options:["94","92","95","93"],answer:"93",hint:"This actinide is near #93.",explanation:"Neptunium (Np) is element #93."},
    {kind:"number",sym:"Pu",name:"Plutonium",z:94,prompt:"What is the atomic number of Plutonium (Pu)?",options:["93","96","94","95"],answer:"94",hint:"This actinide is near #94.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"number",sym:"Am",name:"Americium",z:95,prompt:"What is the atomic number of Americium (Am)?",options:["97","95","96","94"],answer:"95",hint:"This actinide is near #95.",explanation:"Americium (Am) is element #95."},
    {kind:"number",sym:"Cm",name:"Curium",z:96,prompt:"What is the atomic number of Curium (Cm)?",options:["96","97","95","98"],answer:"96",hint:"This actinide is near #96.",explanation:"Curium (Cm) is element #96."},
    {kind:"number",sym:"Bk",name:"Berkelium",z:97,prompt:"What is the atomic number of Berkelium (Bk)?",options:["98","96","99","97"],answer:"97",hint:"This actinide is near #97.",explanation:"Berkelium (Bk) is element #97."},
    {kind:"number",sym:"Cf",name:"Californium",z:98,prompt:"What is the atomic number of Californium (Cf)?",options:["97","100","98","99"],answer:"98",hint:"This actinide is near #98.",explanation:"Californium (Cf) is element #98."},
    {kind:"number",sym:"Es",name:"Einsteinium",z:99,prompt:"What is the atomic number of Einsteinium (Es)?",options:["101","99","100","98"],answer:"99",hint:"This actinide is near #99.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"number",sym:"Fm",name:"Fermium",z:100,prompt:"What is the atomic number of Fermium (Fm)?",options:["100","101","99","102"],answer:"100",hint:"This actinide is near #100.",explanation:"Fermium (Fm) is element #100."},
    {kind:"number",sym:"Md",name:"Mendelevium",z:101,prompt:"What is the atomic number of Mendelevium (Md)?",options:["102","100","103","101"],answer:"101",hint:"This actinide is near #101.",explanation:"Mendelevium (Md) is element #101."},
    {kind:"number",sym:"No",name:"Nobelium",z:102,prompt:"What is the atomic number of Nobelium (No)?",options:["101","104","102","103"],answer:"102",hint:"This actinide is near #102.",explanation:"Nobelium (No) is element #102."},
  ]},
  { id:72, name:"Actinide Symbols", items:[
    {kind:"symbol",sym:"Ac",name:"Actinium",z:89,prompt:"Which symbol belongs to Actinium?",options:["Sg","Sb","Be","Ac"],answer:"Ac",hint:"Actinium is a actinide.",explanation:"Actinium (Ac) is element #89."},
    {kind:"symbol",sym:"Th",name:"Thorium",z:90,prompt:"Which symbol belongs to Thorium?",options:["S","Tl","Th","Nh"],answer:"Th",hint:"Thorium is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"Pa",name:"Protactinium",z:91,prompt:"Which symbol belongs to Protactinium?",options:["Ce","Pa","P","Fe"],answer:"Pa",hint:"Protactinium is a actinide.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Sg","Bk","Po"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Np",name:"Neptunium",z:93,prompt:"Which symbol belongs to Neptunium?",options:["At","Yb","Pu","Np"],answer:"Np",hint:"Neptunium is a actinide.",explanation:"Neptunium (Np) is element #93."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["Rf","Zr","Pu","Pt"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Am",name:"Americium",z:95,prompt:"Which symbol belongs to Americium?",options:["H","Am","I","Au"],answer:"Am",hint:"Americium is a actinide.",explanation:"Americium (Am) is element #95."},
    {kind:"symbol",sym:"Cm",name:"Curium",z:96,prompt:"Which symbol belongs to Curium?",options:["Cm","Lv","Ac","Co"],answer:"Cm",hint:"Curium is a actinide.",explanation:"Curium (Cm) is element #96."},
    {kind:"symbol",sym:"Bk",name:"Berkelium",z:97,prompt:"Which symbol belongs to Berkelium?",options:["Be","Br","Md","Bk"],answer:"Bk",hint:"Berkelium is a actinide.",explanation:"Berkelium (Bk) is element #97."},
    {kind:"symbol",sym:"Cf",name:"Californium",z:98,prompt:"Which symbol belongs to Californium?",options:["S","Cd","Cf","Sr"],answer:"Cf",hint:"Californium is a actinide.",explanation:"Californium (Cf) is element #98."},
    {kind:"symbol",sym:"Es",name:"Einsteinium",z:99,prompt:"Which symbol belongs to Einsteinium?",options:["Am","Es","Fm","Rf"],answer:"Es",hint:"Einsteinium is a actinide.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"symbol",sym:"Fm",name:"Fermium",z:100,prompt:"Which symbol belongs to Fermium?",options:["Fm","F","Ni","Mn"],answer:"Fm",hint:"Fermium is a actinide.",explanation:"Fermium (Fm) is element #100."},
    {kind:"symbol",sym:"Md",name:"Mendelevium",z:101,prompt:"Which symbol belongs to Mendelevium?",options:["Fm","Sm","Mn","Md"],answer:"Md",hint:"Mendelevium is a actinide.",explanation:"Mendelevium (Md) is element #101."},
    {kind:"symbol",sym:"No",name:"Nobelium",z:102,prompt:"Which symbol belongs to Nobelium?",options:["Ne","Sg","No","Cu"],answer:"No",hint:"Nobelium is a actinide.",explanation:"Nobelium (No) is element #102."},
  ]},
  { id:73, name:"Actinide Find", items:[
    {kind:"find",sym:"Ac",name:"Actinium",z:89,prompt:"Tap Actinium (Ac) on the table.",options:null,answer:"Ac",hint:"Look around period 7 (actinide row), group 3.",explanation:"Actinium (Ac) is element #89."},
    {kind:"find",sym:"Th",name:"Thorium",z:90,prompt:"Tap Thorium (Th) on the table.",options:null,answer:"Th",hint:"Look around period 7 (actinide row), group 4.",explanation:"Thorium (Th) is element #90."},
    {kind:"find",sym:"Pa",name:"Protactinium",z:91,prompt:"Tap Protactinium (Pa) on the table.",options:null,answer:"Pa",hint:"Look around period 7 (actinide row), group 5.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Np",name:"Neptunium",z:93,prompt:"Tap Neptunium (Np) on the table.",options:null,answer:"Np",hint:"Look around period 7 (actinide row), group 7.",explanation:"Neptunium (Np) is element #93."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Am",name:"Americium",z:95,prompt:"Tap Americium (Am) on the table.",options:null,answer:"Am",hint:"Look around period 7 (actinide row), group 9.",explanation:"Americium (Am) is element #95."},
    {kind:"find",sym:"Cm",name:"Curium",z:96,prompt:"Tap Curium (Cm) on the table.",options:null,answer:"Cm",hint:"Look around period 7 (actinide row), group 10.",explanation:"Curium (Cm) is element #96."},
    {kind:"find",sym:"Bk",name:"Berkelium",z:97,prompt:"Tap Berkelium (Bk) on the table.",options:null,answer:"Bk",hint:"Look around period 7 (actinide row), group 11.",explanation:"Berkelium (Bk) is element #97."},
    {kind:"find",sym:"Cf",name:"Californium",z:98,prompt:"Tap Californium (Cf) on the table.",options:null,answer:"Cf",hint:"Look around period 7 (actinide row), group 12.",explanation:"Californium (Cf) is element #98."},
    {kind:"find",sym:"Es",name:"Einsteinium",z:99,prompt:"Tap Einsteinium (Es) on the table.",options:null,answer:"Es",hint:"Look around period 7 (actinide row), group 13.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"find",sym:"Fm",name:"Fermium",z:100,prompt:"Tap Fermium (Fm) on the table.",options:null,answer:"Fm",hint:"Look around period 7 (actinide row), group 14.",explanation:"Fermium (Fm) is element #100."},
    {kind:"find",sym:"Md",name:"Mendelevium",z:101,prompt:"Tap Mendelevium (Md) on the table.",options:null,answer:"Md",hint:"Look around period 7 (actinide row), group 15.",explanation:"Mendelevium (Md) is element #101."},
    {kind:"find",sym:"No",name:"Nobelium",z:102,prompt:"Tap Nobelium (No) on the table.",options:null,answer:"No",hint:"Look around period 7 (actinide row), group 16.",explanation:"Nobelium (No) is element #102."},
  ]},
  { id:74, name:"Superheavy Numbers", items:[
    {kind:"number",sym:"Rf",name:"Rutherfordium",z:104,prompt:"What is the atomic number of Rutherfordium (Rf)?",options:["104","105","103","106"],answer:"104",hint:"This transition metal is near #104.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"number",sym:"Db",name:"Dubnium",z:105,prompt:"What is the atomic number of Dubnium (Db)?",options:["106","104","107","105"],answer:"105",hint:"This transition metal is near #105.",explanation:"Dubnium (Db) is element #105."},
    {kind:"number",sym:"Sg",name:"Seaborgium",z:106,prompt:"What is the atomic number of Seaborgium (Sg)?",options:["105","108","106","107"],answer:"106",hint:"This transition metal is near #106.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"number",sym:"Bh",name:"Bohrium",z:107,prompt:"What is the atomic number of Bohrium (Bh)?",options:["109","107","108","106"],answer:"107",hint:"This transition metal is near #107.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"number",sym:"Hs",name:"Hassium",z:108,prompt:"What is the atomic number of Hassium (Hs)?",options:["108","109","107","110"],answer:"108",hint:"This transition metal is near #108.",explanation:"Hassium (Hs) is element #108."},
    {kind:"number",sym:"Mt",name:"Meitnerium",z:109,prompt:"What is the atomic number of Meitnerium (Mt)?",options:["110","108","111","109"],answer:"109",hint:"This unknown category is near #109.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"number",sym:"Ds",name:"Darmstadtium",z:110,prompt:"What is the atomic number of Darmstadtium (Ds)?",options:["109","112","110","111"],answer:"110",hint:"This unknown category is near #110.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"number",sym:"Rg",name:"Roentgenium",z:111,prompt:"What is the atomic number of Roentgenium (Rg)?",options:["113","111","112","110"],answer:"111",hint:"This unknown category is near #111.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"number",sym:"Cn",name:"Copernicium",z:112,prompt:"What is the atomic number of Copernicium (Cn)?",options:["112","113","111","114"],answer:"112",hint:"This transition metal is near #112.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"number",sym:"Nh",name:"Nihonium",z:113,prompt:"What is the atomic number of Nihonium (Nh)?",options:["114","112","115","113"],answer:"113",hint:"This post-transition metal is near #113.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"number",sym:"Fl",name:"Flerovium",z:114,prompt:"What is the atomic number of Flerovium (Fl)?",options:["113","116","114","115"],answer:"114",hint:"This post-transition metal is near #114.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"number",sym:"Mc",name:"Moscovium",z:115,prompt:"What is the atomic number of Moscovium (Mc)?",options:["117","115","116","114"],answer:"115",hint:"This post-transition metal is near #115.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"number",sym:"Lv",name:"Livermorium",z:116,prompt:"What is the atomic number of Livermorium (Lv)?",options:["116","117","115","118"],answer:"116",hint:"This post-transition metal is near #116.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"number",sym:"Ts",name:"Tennessine",z:117,prompt:"What is the atomic number of Tennessine (Ts)?",options:["118","116","115","117"],answer:"117",hint:"This halogen is near #117.",explanation:"Tennessine (Ts) is element #117."},
  ]},
  { id:75, name:"Superheavy Symbols", items:[
    {kind:"symbol",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which symbol belongs to Rutherfordium?",options:["Rf","Rb","Rn","No"],answer:"Rf",hint:"Rutherfordium is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"symbol",sym:"Db",name:"Dubnium",z:105,prompt:"Which symbol belongs to Dubnium?",options:["Dy","Mt","Tl","Db"],answer:"Db",hint:"Dubnium is a transition metal.",explanation:"Dubnium (Db) is element #105."},
    {kind:"symbol",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which symbol belongs to Seaborgium?",options:["Mn","As","Sg","Sb"],answer:"Sg",hint:"Seaborgium is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"symbol",sym:"Bh",name:"Bohrium",z:107,prompt:"Which symbol belongs to Bohrium?",options:["I","Bh","Be","Md"],answer:"Bh",hint:"Bohrium is a transition metal.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"symbol",sym:"Hs",name:"Hassium",z:108,prompt:"Which symbol belongs to Hassium?",options:["Hs","Ga","Cl","Og"],answer:"Hs",hint:"Hassium is a transition metal.",explanation:"Hassium (Hs) is element #108."},
    {kind:"symbol",sym:"Mt",name:"Meitnerium",z:109,prompt:"Which symbol belongs to Meitnerium?",options:["Au","Kr","P","Mt"],answer:"Mt",hint:"Meitnerium is a unknown category.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"symbol",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Which symbol belongs to Darmstadtium?",options:["Hs","Ne","Ds","O"],answer:"Ds",hint:"Darmstadtium is a unknown category.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"symbol",sym:"Rg",name:"Roentgenium",z:111,prompt:"Which symbol belongs to Roentgenium?",options:["Lr","Rg","Rb","Ni"],answer:"Rg",hint:"Roentgenium is a unknown category.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"symbol",sym:"Cn",name:"Copernicium",z:112,prompt:"Which symbol belongs to Copernicium?",options:["Cn","Db","Ti","C"],answer:"Cn",hint:"Copernicium is a transition metal.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"symbol",sym:"Nh",name:"Nihonium",z:113,prompt:"Which symbol belongs to Nihonium?",options:["Rf","Og","Fe","Nh"],answer:"Nh",hint:"Nihonium is a post-transition metal.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"symbol",sym:"Fl",name:"Flerovium",z:114,prompt:"Which symbol belongs to Flerovium?",options:["Sb","H","Fl","Hs"],answer:"Fl",hint:"Flerovium is a post-transition metal.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"symbol",sym:"Mc",name:"Moscovium",z:115,prompt:"Which symbol belongs to Moscovium?",options:["Lv","Mc","Mt","Mo"],answer:"Mc",hint:"Moscovium is a post-transition metal.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"symbol",sym:"Lv",name:"Livermorium",z:116,prompt:"Which symbol belongs to Livermorium?",options:["Lv","Cl","Tl","W"],answer:"Lv",hint:"Livermorium is a post-transition metal.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"symbol",sym:"Ts",name:"Tennessine",z:117,prompt:"Which symbol belongs to Tennessine?",options:["Yb","Sc","Cr","Ts"],answer:"Ts",hint:"Tennessine is a halogen.",explanation:"Tennessine (Ts) is element #117."},
  ]},
  { id:76, name:"Superheavy Find", items:[
    {kind:"find",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Tap Rutherfordium (Rf) on the table.",options:null,answer:"Rf",hint:"Look around period 7, group 4.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"find",sym:"Db",name:"Dubnium",z:105,prompt:"Tap Dubnium (Db) on the table.",options:null,answer:"Db",hint:"Look around period 7, group 5.",explanation:"Dubnium (Db) is element #105."},
    {kind:"find",sym:"Sg",name:"Seaborgium",z:106,prompt:"Tap Seaborgium (Sg) on the table.",options:null,answer:"Sg",hint:"Look around period 7, group 6.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"find",sym:"Bh",name:"Bohrium",z:107,prompt:"Tap Bohrium (Bh) on the table.",options:null,answer:"Bh",hint:"Look around period 7, group 7.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"find",sym:"Hs",name:"Hassium",z:108,prompt:"Tap Hassium (Hs) on the table.",options:null,answer:"Hs",hint:"Look around period 7, group 8.",explanation:"Hassium (Hs) is element #108."},
    {kind:"find",sym:"Mt",name:"Meitnerium",z:109,prompt:"Tap Meitnerium (Mt) on the table.",options:null,answer:"Mt",hint:"Look around period 7, group 9.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"find",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Tap Darmstadtium (Ds) on the table.",options:null,answer:"Ds",hint:"Look around period 7, group 10.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"find",sym:"Rg",name:"Roentgenium",z:111,prompt:"Tap Roentgenium (Rg) on the table.",options:null,answer:"Rg",hint:"Look around period 7, group 11.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"find",sym:"Cn",name:"Copernicium",z:112,prompt:"Tap Copernicium (Cn) on the table.",options:null,answer:"Cn",hint:"Look around period 7, group 12.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"find",sym:"Nh",name:"Nihonium",z:113,prompt:"Tap Nihonium (Nh) on the table.",options:null,answer:"Nh",hint:"Look around period 7, group 13.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"find",sym:"Fl",name:"Flerovium",z:114,prompt:"Tap Flerovium (Fl) on the table.",options:null,answer:"Fl",hint:"Look around period 7, group 14.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"find",sym:"Mc",name:"Moscovium",z:115,prompt:"Tap Moscovium (Mc) on the table.",options:null,answer:"Mc",hint:"Look around period 7, group 15.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"find",sym:"Lv",name:"Livermorium",z:116,prompt:"Tap Livermorium (Lv) on the table.",options:null,answer:"Lv",hint:"Look around period 7, group 16.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
  ]},
  { id:77, name:"Mixed Heavy", items:[
    {kind:"name",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which element has atomic number 104?",options:["Rutherfordium","Technetium","Mercury","Samarium"],answer:"Rutherfordium",hint:"Atomic number 104 is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"number",sym:"Db",name:"Dubnium",z:105,prompt:"What is the atomic number of Dubnium (Db)?",options:["106","104","107","105"],answer:"105",hint:"This transition metal is near #105.",explanation:"Dubnium (Db) is element #105."},
    {kind:"symbol",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which symbol belongs to Seaborgium?",options:["In","Pd","Sg","Ti"],answer:"Sg",hint:"Seaborgium is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"find",sym:"Bh",name:"Bohrium",z:107,prompt:"Tap Bohrium (Bh) on the table.",options:null,answer:"Bh",hint:"Look around period 7, group 7.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"name",sym:"Hs",name:"Hassium",z:108,prompt:"Which element has atomic number 108?",options:["Hassium","Yttrium","Technetium","Titanium"],answer:"Hassium",hint:"Atomic number 108 is a transition metal.",explanation:"Hassium (Hs) is element #108."},
    {kind:"number",sym:"Mt",name:"Meitnerium",z:109,prompt:"What is the atomic number of Meitnerium (Mt)?",options:["110","108","111","109"],answer:"109",hint:"This unknown category is near #109.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"symbol",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Which symbol belongs to Darmstadtium?",options:["Pb","Zn","Ds","Mo"],answer:"Ds",hint:"Darmstadtium is a unknown category.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"find",sym:"Rg",name:"Roentgenium",z:111,prompt:"Tap Roentgenium (Rg) on the table.",options:null,answer:"Rg",hint:"Look around period 7, group 11.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"name",sym:"Cn",name:"Copernicium",z:112,prompt:"Which element has atomic number 112?",options:["Copernicium","Scandium","Livermorium","Roentgenium"],answer:"Copernicium",hint:"Atomic number 112 is a transition metal.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"number",sym:"Nh",name:"Nihonium",z:113,prompt:"What is the atomic number of Nihonium (Nh)?",options:["114","112","115","113"],answer:"113",hint:"This post-transition metal is near #113.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"symbol",sym:"Fl",name:"Flerovium",z:114,prompt:"Which symbol belongs to Flerovium?",options:["Bi","Nb","Fl","Au"],answer:"Fl",hint:"Flerovium is a post-transition metal.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"find",sym:"Mc",name:"Moscovium",z:115,prompt:"Tap Moscovium (Mc) on the table.",options:null,answer:"Mc",hint:"Look around period 7, group 15.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"name",sym:"Lv",name:"Livermorium",z:116,prompt:"Which element has atomic number 116?",options:["Livermorium","Praseodymium","Lanthanum","Lithium"],answer:"Livermorium",hint:"Atomic number 116 is a post-transition metal.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
  ]},
  { id:78, name:"Symbol Traps", items:[
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Xe","Ag","Al","Og"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["La","Au","Tl","N"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"symbol",sym:"Fe",name:"Iron",z:26,prompt:"Which symbol belongs to Iron?",options:["Lr","Ti","Fe","Pb"],answer:"Fe",hint:"Iron is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Hg",name:"Mercury",z:80,prompt:"Which symbol belongs to Mercury?",options:["Hg","Re","Rh","Ga"],answer:"Hg",hint:"Mercury is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Ta","Au","Pb","C"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"Sn",name:"Tin",z:50,prompt:"Which symbol belongs to Tin?",options:["Tc","Rh","Sn","Ga"],answer:"Sn",hint:"Tin is a post-transition metal.",explanation:"Tin (Sn) is element #50."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Xe","K","Pm","Cu"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["C","Na","Tl","I"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"symbol",sym:"W",name:"Tungsten",z:74,prompt:"Which symbol belongs to Tungsten?",options:["Ru","Os","W","Cn"],answer:"W",hint:"Tungsten is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"symbol",sym:"Sb",name:"Antimony",z:51,prompt:"Which symbol belongs to Antimony?",options:["Bi","Sb","S","Tb"],answer:"Sb",hint:"Antimony is a metalloid.",explanation:"Antimony (Sb) is element #51."},
    {kind:"symbol",sym:"Cu",name:"Copper",z:29,prompt:"Which symbol belongs to Copper?",options:["C","Pm","Rb","Cu"],answer:"Cu",hint:"Copper is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"symbol",sym:"Mn",name:"Manganese",z:25,prompt:"Which symbol belongs to Manganese?",options:["Ts","Nd","Fr","Mn"],answer:"Mn",hint:"Manganese is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"symbol",sym:"Sr",name:"Strontium",z:38,prompt:"Which symbol belongs to Strontium?",options:["Er","S","Sr","Nb"],answer:"Sr",hint:"Strontium is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"symbol",sym:"Cs",name:"Caesium",z:55,prompt:"Which symbol belongs to Caesium?",options:["Co","Cs","Os","Lu"],answer:"Cs",hint:"Caesium is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
  ]},
  { id:79, name:"Number Gauntlet", items:[
    {kind:"number",sym:"Cr",name:"Chromium",z:24,prompt:"What is the atomic number of Chromium (Cr)?",options:["24","25","23","26"],answer:"24",hint:"This transition metal is near #24.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Mn",name:"Manganese",z:25,prompt:"What is the atomic number of Manganese (Mn)?",options:["26","24","27","25"],answer:"25",hint:"This transition metal is near #25.",explanation:"Manganese (Mn) is element #25."},
    {kind:"number",sym:"Co",name:"Cobalt",z:27,prompt:"What is the atomic number of Cobalt (Co)?",options:["29","27","28","26"],answer:"27",hint:"This transition metal is near #27.",explanation:"Cobalt (Co) is element #27."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Zn",name:"Zinc",z:30,prompt:"What is the atomic number of Zinc (Zn)?",options:["29","32","30","31"],answer:"30",hint:"This transition metal is near #30.",explanation:"Zinc (Zn) is element #30."},
    {kind:"number",sym:"Br",name:"Bromine",z:35,prompt:"What is the atomic number of Bromine (Br)?",options:["37","35","36","34"],answer:"35",hint:"This halogen is near #35.",explanation:"Bromine (Br) is element #35."},
    {kind:"number",sym:"Kr",name:"Krypton",z:36,prompt:"What is the atomic number of Krypton (Kr)?",options:["36","37","35","38"],answer:"36",hint:"This noble gas is near #36.",explanation:"Krypton (Kr) is element #36."},
    {kind:"number",sym:"Rb",name:"Rubidium",z:37,prompt:"What is the atomic number of Rubidium (Rb)?",options:["38","36","39","37"],answer:"37",hint:"This alkali metal is near #37.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"number",sym:"Sr",name:"Strontium",z:38,prompt:"What is the atomic number of Strontium (Sr)?",options:["37","40","38","39"],answer:"38",hint:"This alkaline earth metal is near #38.",explanation:"Strontium (Sr) is element #38."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Sn",name:"Tin",z:50,prompt:"What is the atomic number of Tin (Sn)?",options:["49","52","50","51"],answer:"50",hint:"This post-transition metal is near #50.",explanation:"Tin (Sn) is element #50."},
    {kind:"number",sym:"I",name:"Iodine",z:53,prompt:"What is the atomic number of Iodine (I)?",options:["54","52","55","53"],answer:"53",hint:"This halogen is near #53.",explanation:"Iodine (I) is element #53."},
    {kind:"number",sym:"Xe",name:"Xenon",z:54,prompt:"What is the atomic number of Xenon (Xe)?",options:["53","56","54","55"],answer:"54",hint:"This noble gas is near #54.",explanation:"Xenon (Xe) is element #54."},
    {kind:"number",sym:"Ba",name:"Barium",z:56,prompt:"What is the atomic number of Barium (Ba)?",options:["56","57","55","58"],answer:"56",hint:"This alkaline earth metal is near #56.",explanation:"Barium (Ba) is element #56."},
  ]},
  { id:80, name:"Milestone 80", items:[
    {kind:"find",sym:"Fr",name:"Francium",z:87,prompt:"Tap Francium (Fr) on the table.",options:null,answer:"Fr",hint:"Look around period 7, group 1.",explanation:"Francium (Fr) is element #87."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"Fr",name:"Francium",z:87,prompt:"What is the atomic number of Francium (Fr)?",options:["89","87","88","86"],answer:"87",hint:"This alkali metal is near #87.",explanation:"Francium (Fr) is element #87."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Pu",name:"Plutonium",z:94,prompt:"What is the atomic number of Plutonium (Pu)?",options:["93","96","94","95"],answer:"94",hint:"This actinide is near #94.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
    {kind:"symbol",sym:"Fr",name:"Francium",z:87,prompt:"Which symbol belongs to Francium?",options:["Ts","Fr","Th","Fm"],answer:"Fr",hint:"Francium is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Si","Ra","Hg"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["Sg","Fl","Pu","Y"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Og",name:"Oganesson",z:118,prompt:"Which symbol belongs to Oganesson?",options:["Ds","Sb","Og","Sc"],answer:"Og",hint:"Oganesson is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"name",sym:"Es",name:"Einsteinium",z:99,prompt:"Which element has atomic number 99?",options:["Lanthanum","Einsteinium","Oganesson","Protactinium"],answer:"Einsteinium",hint:"Atomic number 99 is a actinide.",explanation:"Einsteinium (Es) is element #99."},
    {kind:"name",sym:"Fm",name:"Fermium",z:100,prompt:"Which element has atomic number 100?",options:["Fermium","Vanadium","Americium","Lithium"],answer:"Fermium",hint:"Atomic number 100 is a actinide.",explanation:"Fermium (Fm) is element #100."},
    {kind:"name",sym:"Md",name:"Mendelevium",z:101,prompt:"Which element has atomic number 101?",options:["Lanthanum","Darmstadtium","Hassium","Mendelevium"],answer:"Mendelevium",hint:"Atomic number 101 is a actinide.",explanation:"Mendelevium (Md) is element #101."},
    {kind:"name",sym:"No",name:"Nobelium",z:102,prompt:"Which element has atomic number 102?",options:["Protactinium","Germanium","Nobelium","Helium"],answer:"Nobelium",hint:"Atomic number 102 is a actinide.",explanation:"Nobelium (No) is element #102."},
  ]},
  { id:81, name:"Find the Transition Metals", items:[
    {kind:"find",sym:"Sc",name:"Scandium",z:21,prompt:"Tap Scandium (Sc) on the table.",options:null,answer:"Sc",hint:"Look around period 4, group 3.",explanation:"Scandium (Sc) is element #21."},
    {kind:"find",sym:"Ti",name:"Titanium",z:22,prompt:"Tap Titanium (Ti) on the table.",options:null,answer:"Ti",hint:"Look around period 4, group 4.",explanation:"Titanium (Ti) is element #22."},
    {kind:"find",sym:"V",name:"Vanadium",z:23,prompt:"Tap Vanadium (V) on the table.",options:null,answer:"V",hint:"Look around period 4, group 5.",explanation:"Vanadium (V) is element #23."},
    {kind:"find",sym:"Cr",name:"Chromium",z:24,prompt:"Tap Chromium (Cr) on the table.",options:null,answer:"Cr",hint:"Look around period 4, group 6.",explanation:"Chromium (Cr) is element #24."},
    {kind:"find",sym:"Mn",name:"Manganese",z:25,prompt:"Tap Manganese (Mn) on the table.",options:null,answer:"Mn",hint:"Look around period 4, group 7.",explanation:"Manganese (Mn) is element #25."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Co",name:"Cobalt",z:27,prompt:"Tap Cobalt (Co) on the table.",options:null,answer:"Co",hint:"Look around period 4, group 9.",explanation:"Cobalt (Co) is element #27."},
    {kind:"find",sym:"Ni",name:"Nickel",z:28,prompt:"Tap Nickel (Ni) on the table.",options:null,answer:"Ni",hint:"Look around period 4, group 10.",explanation:"Nickel (Ni) is element #28."},
    {kind:"find",sym:"Cu",name:"Copper",z:29,prompt:"Tap Copper (Cu) on the table.",options:null,answer:"Cu",hint:"Look around period 4, group 11.",explanation:"Copper (Cu) is element #29."},
    {kind:"find",sym:"Zn",name:"Zinc",z:30,prompt:"Tap Zinc (Zn) on the table.",options:null,answer:"Zn",hint:"Look around period 4, group 12.",explanation:"Zinc (Zn) is element #30."},
    {kind:"find",sym:"Y",name:"Yttrium",z:39,prompt:"Tap Yttrium (Y) on the table.",options:null,answer:"Y",hint:"Look around period 5, group 3.",explanation:"Yttrium (Y) is element #39."},
    {kind:"find",sym:"Zr",name:"Zirconium",z:40,prompt:"Tap Zirconium (Zr) on the table.",options:null,answer:"Zr",hint:"Look around period 5, group 4.",explanation:"Zirconium (Zr) is element #40."},
    {kind:"find",sym:"Nb",name:"Niobium",z:41,prompt:"Tap Niobium (Nb) on the table.",options:null,answer:"Nb",hint:"Look around period 5, group 5.",explanation:"Niobium (Nb) is element #41."},
    {kind:"find",sym:"Mo",name:"Molybdenum",z:42,prompt:"Tap Molybdenum (Mo) on the table.",options:null,answer:"Mo",hint:"Look around period 5, group 6.",explanation:"Molybdenum (Mo) is element #42."},
    {kind:"find",sym:"Tc",name:"Technetium",z:43,prompt:"Tap Technetium (Tc) on the table.",options:null,answer:"Tc",hint:"Look around period 5, group 7.",explanation:"Technetium (Tc) is element #43."},
    {kind:"find",sym:"Ru",name:"Ruthenium",z:44,prompt:"Tap Ruthenium (Ru) on the table.",options:null,answer:"Ru",hint:"Look around period 5, group 8.",explanation:"Ruthenium (Ru) is element #44."},
  ]},
  { id:82, name:"Find Period 5-6", items:[
    {kind:"find",sym:"Rh",name:"Rhodium",z:45,prompt:"Tap Rhodium (Rh) on the table.",options:null,answer:"Rh",hint:"Look around period 5, group 9.",explanation:"Rhodium (Rh) is element #45."},
    {kind:"find",sym:"Pd",name:"Palladium",z:46,prompt:"Tap Palladium (Pd) on the table.",options:null,answer:"Pd",hint:"Look around period 5, group 10.",explanation:"Palladium (Pd) is element #46."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"Cd",name:"Cadmium",z:48,prompt:"Tap Cadmium (Cd) on the table.",options:null,answer:"Cd",hint:"Look around period 5, group 12.",explanation:"Cadmium (Cd) is element #48."},
    {kind:"find",sym:"In",name:"Indium",z:49,prompt:"Tap Indium (In) on the table.",options:null,answer:"In",hint:"Look around period 5, group 13.",explanation:"Indium (In) is element #49."},
    {kind:"find",sym:"Sn",name:"Tin",z:50,prompt:"Tap Tin (Sn) on the table.",options:null,answer:"Sn",hint:"Look around period 5, group 14.",explanation:"Tin (Sn) is element #50."},
    {kind:"find",sym:"Sb",name:"Antimony",z:51,prompt:"Tap Antimony (Sb) on the table.",options:null,answer:"Sb",hint:"Look around period 5, group 15.",explanation:"Antimony (Sb) is element #51."},
    {kind:"find",sym:"Te",name:"Tellurium",z:52,prompt:"Tap Tellurium (Te) on the table.",options:null,answer:"Te",hint:"Look around period 5, group 16.",explanation:"Tellurium (Te) is element #52."},
    {kind:"find",sym:"Hf",name:"Hafnium",z:72,prompt:"Tap Hafnium (Hf) on the table.",options:null,answer:"Hf",hint:"Look around period 6, group 4.",explanation:"Hafnium (Hf) is element #72."},
    {kind:"find",sym:"Ta",name:"Tantalum",z:73,prompt:"Tap Tantalum (Ta) on the table.",options:null,answer:"Ta",hint:"Look around period 6, group 5.",explanation:"Tantalum (Ta) is element #73."},
    {kind:"find",sym:"W",name:"Tungsten",z:74,prompt:"Tap Tungsten (W) on the table.",options:null,answer:"W",hint:"Look around period 6, group 6.",explanation:"Tungsten (W) is element #74."},
    {kind:"find",sym:"Re",name:"Rhenium",z:75,prompt:"Tap Rhenium (Re) on the table.",options:null,answer:"Re",hint:"Look around period 6, group 7.",explanation:"Rhenium (Re) is element #75."},
    {kind:"find",sym:"Os",name:"Osmium",z:76,prompt:"Tap Osmium (Os) on the table.",options:null,answer:"Os",hint:"Look around period 6, group 8.",explanation:"Osmium (Os) is element #76."},
    {kind:"find",sym:"Ir",name:"Iridium",z:77,prompt:"Tap Iridium (Ir) on the table.",options:null,answer:"Ir",hint:"Look around period 6, group 9.",explanation:"Iridium (Ir) is element #77."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
  ]},
  { id:83, name:"Name the Numbers", items:[
    {kind:"name",sym:"Ti",name:"Titanium",z:22,prompt:"Which element has atomic number 22?",options:["Iron","Iridium","Titanium","Palladium"],answer:"Titanium",hint:"Atomic number 22 is a transition metal.",explanation:"Titanium (Ti) is element #22."},
    {kind:"name",sym:"V",name:"Vanadium",z:23,prompt:"Which element has atomic number 23?",options:["Lithium","Vanadium","Hassium","Beryllium"],answer:"Vanadium",hint:"Atomic number 23 is a transition metal.",explanation:"Vanadium (V) is element #23."},
    {kind:"name",sym:"Cr",name:"Chromium",z:24,prompt:"Which element has atomic number 24?",options:["Chromium","Radon","Terbium","Praseodymium"],answer:"Chromium",hint:"Atomic number 24 is a transition metal.",explanation:"Chromium (Cr) is element #24."},
    {kind:"name",sym:"Mn",name:"Manganese",z:25,prompt:"Which element has atomic number 25?",options:["Scandium","Thorium","Rutherfordium","Manganese"],answer:"Manganese",hint:"Atomic number 25 is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"name",sym:"Co",name:"Cobalt",z:27,prompt:"Which element has atomic number 27?",options:["Technetium","Cobalt","Astatine","Terbium"],answer:"Cobalt",hint:"Atomic number 27 is a transition metal.",explanation:"Cobalt (Co) is element #27."},
    {kind:"name",sym:"Ni",name:"Nickel",z:28,prompt:"Which element has atomic number 28?",options:["Nickel","Nitrogen","Actinium","Argon"],answer:"Nickel",hint:"Atomic number 28 is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"name",sym:"Cu",name:"Copper",z:29,prompt:"Which element has atomic number 29?",options:["Nobelium","Chromium","Zirconium","Copper"],answer:"Copper",hint:"Atomic number 29 is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"name",sym:"Zn",name:"Zinc",z:30,prompt:"Which element has atomic number 30?",options:["Dubnium","Iron","Zinc","Ytterbium"],answer:"Zinc",hint:"Atomic number 30 is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"name",sym:"Ga",name:"Gallium",z:31,prompt:"Which element has atomic number 31?",options:["Molybdenum","Gallium","Hydrogen","Thallium"],answer:"Gallium",hint:"Atomic number 31 is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"name",sym:"Ge",name:"Germanium",z:32,prompt:"Which element has atomic number 32?",options:["Germanium","Gold","Ruthenium","Strontium"],answer:"Germanium",hint:"Atomic number 32 is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"name",sym:"Se",name:"Selenium",z:34,prompt:"Which element has atomic number 34?",options:["Rubidium","Titanium","Selenium","Erbium"],answer:"Selenium",hint:"Atomic number 34 is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"name",sym:"Br",name:"Bromine",z:35,prompt:"Which element has atomic number 35?",options:["Iodine","Bromine","Tennessine","Polonium"],answer:"Bromine",hint:"Atomic number 35 is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"name",sym:"Kr",name:"Krypton",z:36,prompt:"Which element has atomic number 36?",options:["Krypton","Sodium","Niobium","Iodine"],answer:"Krypton",hint:"Atomic number 36 is a noble gas.",explanation:"Krypton (Kr) is element #36."},
    {kind:"name",sym:"Rb",name:"Rubidium",z:37,prompt:"Which element has atomic number 37?",options:["Technetium","Tantalum","Potassium","Rubidium"],answer:"Rubidium",hint:"Atomic number 37 is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"name",sym:"Sr",name:"Strontium",z:38,prompt:"Which element has atomic number 38?",options:["Niobium","Calcium","Strontium","Silicon"],answer:"Strontium",hint:"Atomic number 38 is a alkaline earth metal.",explanation:"Strontium (Sr) is element #38."},
    {kind:"name",sym:"Zr",name:"Zirconium",z:40,prompt:"Which element has atomic number 40?",options:["Zirconium","Uranium","Iron","Thallium"],answer:"Zirconium",hint:"Atomic number 40 is a transition metal.",explanation:"Zirconium (Zr) is element #40."},
  ]},
  { id:84, name:"Symbol Sprint", items:[
    {kind:"symbol",sym:"Sc",name:"Scandium",z:21,prompt:"Which symbol belongs to Scandium?",options:["Cr","K","C","Sc"],answer:"Sc",hint:"Scandium is a transition metal.",explanation:"Scandium (Sc) is element #21."},
    {kind:"symbol",sym:"Ti",name:"Titanium",z:22,prompt:"Which symbol belongs to Titanium?",options:["Cr","Sm","Ti","Th"],answer:"Ti",hint:"Titanium is a transition metal.",explanation:"Titanium (Ti) is element #22."},
    {kind:"symbol",sym:"V",name:"Vanadium",z:23,prompt:"Which symbol belongs to Vanadium?",options:["Be","V","Hg","Eu"],answer:"V",hint:"Vanadium is a transition metal.",explanation:"Vanadium (V) is element #23."},
    {kind:"symbol",sym:"Cr",name:"Chromium",z:24,prompt:"Which symbol belongs to Chromium?",options:["Cr","U","Ba","Ni"],answer:"Cr",hint:"Chromium is a transition metal.",explanation:"Chromium (Cr) is element #24."},
    {kind:"symbol",sym:"Mn",name:"Manganese",z:25,prompt:"Which symbol belongs to Manganese?",options:["Cu","C","No","Mn"],answer:"Mn",hint:"Manganese is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"symbol",sym:"Co",name:"Cobalt",z:27,prompt:"Which symbol belongs to Cobalt?",options:["Lu","Co","As","Ca"],answer:"Co",hint:"Cobalt is a transition metal.",explanation:"Cobalt (Co) is element #27."},
    {kind:"symbol",sym:"Ni",name:"Nickel",z:28,prompt:"Which symbol belongs to Nickel?",options:["Ni","Os","Mg","Ne"],answer:"Ni",hint:"Nickel is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"symbol",sym:"Cu",name:"Copper",z:29,prompt:"Which symbol belongs to Copper?",options:["Cl","Sm","Sc","Cu"],answer:"Cu",hint:"Copper is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"symbol",sym:"Zn",name:"Zinc",z:30,prompt:"Which symbol belongs to Zinc?",options:["Au","Hf","Zn","Gd"],answer:"Zn",hint:"Zinc is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"symbol",sym:"Ga",name:"Gallium",z:31,prompt:"Which symbol belongs to Gallium?",options:["Db","Ga","Ds","Fe"],answer:"Ga",hint:"Gallium is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"symbol",sym:"Ge",name:"Germanium",z:32,prompt:"Which symbol belongs to Germanium?",options:["Ge","Si","O","He"],answer:"Ge",hint:"Germanium is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"As",name:"Arsenic",z:33,prompt:"Which symbol belongs to Arsenic?",options:["Ar","K","P","As"],answer:"As",hint:"Arsenic is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"symbol",sym:"Se",name:"Selenium",z:34,prompt:"Which symbol belongs to Selenium?",options:["No","Ni","Se","U"],answer:"Se",hint:"Selenium is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"symbol",sym:"Br",name:"Bromine",z:35,prompt:"Which symbol belongs to Bromine?",options:["Bi","Br","Ce","Pm"],answer:"Br",hint:"Bromine is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"symbol",sym:"Kr",name:"Krypton",z:36,prompt:"Which symbol belongs to Krypton?",options:["Kr","Ne","Ge","Ba"],answer:"Kr",hint:"Krypton is a noble gas.",explanation:"Krypton (Kr) is element #36."},
    {kind:"symbol",sym:"Rb",name:"Rubidium",z:37,prompt:"Which symbol belongs to Rubidium?",options:["Cd","Rn","Th","Rb"],answer:"Rb",hint:"Rubidium is a alkali metal.",explanation:"Rubidium (Rb) is element #37."},
  ]},
  { id:85, name:"Atomic Number Sprint", items:[
    {kind:"number",sym:"K",name:"Potassium",z:19,prompt:"What is the atomic number of Potassium (K)?",options:["21","19","20","18"],answer:"19",hint:"This alkali metal is near #19.",explanation:"Potassium (K) is element #19."},
    {kind:"number",sym:"Ca",name:"Calcium",z:20,prompt:"What is the atomic number of Calcium (Ca)?",options:["20","21","19","22"],answer:"20",hint:"This alkaline earth metal is near #20.",explanation:"Calcium (Ca) is element #20."},
    {kind:"number",sym:"Sc",name:"Scandium",z:21,prompt:"What is the atomic number of Scandium (Sc)?",options:["22","20","23","21"],answer:"21",hint:"This transition metal is near #21.",explanation:"Scandium (Sc) is element #21."},
    {kind:"number",sym:"Ti",name:"Titanium",z:22,prompt:"What is the atomic number of Titanium (Ti)?",options:["21","24","22","23"],answer:"22",hint:"This transition metal is near #22.",explanation:"Titanium (Ti) is element #22."},
    {kind:"number",sym:"V",name:"Vanadium",z:23,prompt:"What is the atomic number of Vanadium (V)?",options:["25","23","24","22"],answer:"23",hint:"This transition metal is near #23.",explanation:"Vanadium (V) is element #23."},
    {kind:"number",sym:"Cr",name:"Chromium",z:24,prompt:"What is the atomic number of Chromium (Cr)?",options:["24","25","23","26"],answer:"24",hint:"This transition metal is near #24.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Mn",name:"Manganese",z:25,prompt:"What is the atomic number of Manganese (Mn)?",options:["26","24","27","25"],answer:"25",hint:"This transition metal is near #25.",explanation:"Manganese (Mn) is element #25."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Co",name:"Cobalt",z:27,prompt:"What is the atomic number of Cobalt (Co)?",options:["29","27","28","26"],answer:"27",hint:"This transition metal is near #27.",explanation:"Cobalt (Co) is element #27."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
    {kind:"number",sym:"Cu",name:"Copper",z:29,prompt:"What is the atomic number of Copper (Cu)?",options:["30","28","31","29"],answer:"29",hint:"This transition metal is near #29.",explanation:"Copper (Cu) is element #29."},
    {kind:"number",sym:"Zn",name:"Zinc",z:30,prompt:"What is the atomic number of Zinc (Zn)?",options:["29","32","30","31"],answer:"30",hint:"This transition metal is near #30.",explanation:"Zinc (Zn) is element #30."},
    {kind:"number",sym:"Ga",name:"Gallium",z:31,prompt:"What is the atomic number of Gallium (Ga)?",options:["33","31","32","30"],answer:"31",hint:"This post-transition metal is near #31.",explanation:"Gallium (Ga) is element #31."},
    {kind:"number",sym:"Ge",name:"Germanium",z:32,prompt:"What is the atomic number of Germanium (Ge)?",options:["32","33","31","34"],answer:"32",hint:"This metalloid is near #32.",explanation:"Germanium (Ge) is element #32."},
    {kind:"number",sym:"As",name:"Arsenic",z:33,prompt:"What is the atomic number of Arsenic (As)?",options:["34","32","35","33"],answer:"33",hint:"This metalloid is near #33.",explanation:"Arsenic (As) is element #33."},
    {kind:"number",sym:"Se",name:"Selenium",z:34,prompt:"What is the atomic number of Selenium (Se)?",options:["33","36","34","35"],answer:"34",hint:"This nonmetal is near #34.",explanation:"Selenium (Se) is element #34."},
  ]},
  { id:86, name:"Deep Table Mix", items:[
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"Ce",name:"Cerium",z:58,prompt:"Tap Cerium (Ce) on the table.",options:null,answer:"Ce",hint:"Look around period 6 (lanthanide row), group 4.",explanation:"Cerium (Ce) is element #58."},
    {kind:"find",sym:"Nd",name:"Neodymium",z:60,prompt:"Tap Neodymium (Nd) on the table.",options:null,answer:"Nd",hint:"Look around period 6 (lanthanide row), group 6.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"find",sym:"Sm",name:"Samarium",z:62,prompt:"Tap Samarium (Sm) on the table.",options:null,answer:"Sm",hint:"Look around period 6 (lanthanide row), group 8.",explanation:"Samarium (Sm) is element #62."},
    {kind:"find",sym:"Gd",name:"Gadolinium",z:64,prompt:"Tap Gadolinium (Gd) on the table.",options:null,answer:"Gd",hint:"Look around period 6 (lanthanide row), group 10.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"find",sym:"Dy",name:"Dysprosium",z:66,prompt:"Tap Dysprosium (Dy) on the table.",options:null,answer:"Dy",hint:"Look around period 6 (lanthanide row), group 12.",explanation:"Dysprosium (Dy) is element #66."},
    {kind:"find",sym:"Er",name:"Erbium",z:68,prompt:"Tap Erbium (Er) on the table.",options:null,answer:"Er",hint:"Look around period 6 (lanthanide row), group 14.",explanation:"Erbium (Er) is element #68."},
    {kind:"find",sym:"Yb",name:"Ytterbium",z:70,prompt:"Tap Ytterbium (Yb) on the table.",options:null,answer:"Yb",hint:"Look around period 6 (lanthanide row), group 16.",explanation:"Ytterbium (Yb) is element #70."},
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"Ce",name:"Cerium",z:58,prompt:"What is the atomic number of Cerium (Ce)?",options:["57","60","58","59"],answer:"58",hint:"This lanthanide is near #58.",explanation:"Cerium (Ce) is element #58."},
    {kind:"number",sym:"Nd",name:"Neodymium",z:60,prompt:"What is the atomic number of Neodymium (Nd)?",options:["60","61","59","62"],answer:"60",hint:"This lanthanide is near #60.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"number",sym:"Gd",name:"Gadolinium",z:64,prompt:"What is the atomic number of Gadolinium (Gd)?",options:["64","65","63","66"],answer:"64",hint:"This lanthanide is near #64.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"symbol",sym:"La",name:"Lanthanum",z:57,prompt:"Which symbol belongs to Lanthanum?",options:["F","Ba","Sn","La"],answer:"La",hint:"Lanthanum is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"symbol",sym:"Ce",name:"Cerium",z:58,prompt:"Which symbol belongs to Cerium?",options:["Cd","Xe","Ce","La"],answer:"Ce",hint:"Cerium is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"symbol",sym:"Nd",name:"Neodymium",z:60,prompt:"Which symbol belongs to Neodymium?",options:["Nd","Cl","Ga","Cr"],answer:"Nd",hint:"Neodymium is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"name",sym:"Eu",name:"Europium",z:63,prompt:"Which element has atomic number 63?",options:["Copernicium","Europium","Bromine","Lutetium"],answer:"Europium",hint:"Atomic number 63 is a lanthanide.",explanation:"Europium (Eu) is element #63."},
  ]},
  { id:87, name:"Actinide Mix", items:[
    {kind:"find",sym:"Ac",name:"Actinium",z:89,prompt:"Tap Actinium (Ac) on the table.",options:null,answer:"Ac",hint:"Look around period 7 (actinide row), group 3.",explanation:"Actinium (Ac) is element #89."},
    {kind:"find",sym:"Th",name:"Thorium",z:90,prompt:"Tap Thorium (Th) on the table.",options:null,answer:"Th",hint:"Look around period 7 (actinide row), group 4.",explanation:"Thorium (Th) is element #90."},
    {kind:"find",sym:"Pa",name:"Protactinium",z:91,prompt:"Tap Protactinium (Pa) on the table.",options:null,answer:"Pa",hint:"Look around period 7 (actinide row), group 5.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Np",name:"Neptunium",z:93,prompt:"Tap Neptunium (Np) on the table.",options:null,answer:"Np",hint:"Look around period 7 (actinide row), group 7.",explanation:"Neptunium (Np) is element #93."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Am",name:"Americium",z:95,prompt:"Tap Americium (Am) on the table.",options:null,answer:"Am",hint:"Look around period 7 (actinide row), group 9.",explanation:"Americium (Am) is element #95."},
    {kind:"find",sym:"Cm",name:"Curium",z:96,prompt:"Tap Curium (Cm) on the table.",options:null,answer:"Cm",hint:"Look around period 7 (actinide row), group 10.",explanation:"Curium (Cm) is element #96."},
    {kind:"number",sym:"Ac",name:"Actinium",z:89,prompt:"What is the atomic number of Actinium (Ac)?",options:["90","88","91","89"],answer:"89",hint:"This actinide is near #89.",explanation:"Actinium (Ac) is element #89."},
    {kind:"number",sym:"Th",name:"Thorium",z:90,prompt:"What is the atomic number of Thorium (Th)?",options:["89","92","90","91"],answer:"90",hint:"This actinide is near #90.",explanation:"Thorium (Th) is element #90."},
    {kind:"number",sym:"Pa",name:"Protactinium",z:91,prompt:"What is the atomic number of Protactinium (Pa)?",options:["93","91","92","90"],answer:"91",hint:"This actinide is near #91.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Ac",name:"Actinium",z:89,prompt:"Which symbol belongs to Actinium?",options:["Au","Tl","Sg","Ac"],answer:"Ac",hint:"Actinium is a actinide.",explanation:"Actinium (Ac) is element #89."},
    {kind:"symbol",sym:"Th",name:"Thorium",z:90,prompt:"Which symbol belongs to Thorium?",options:["Fm","Ir","Th","Rn"],answer:"Th",hint:"Thorium is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"Pa",name:"Protactinium",z:91,prompt:"Which symbol belongs to Protactinium?",options:["Np","Pa","Po","Am"],answer:"Pa",hint:"Protactinium is a actinide.",explanation:"Protactinium (Pa) is element #91."},
    {kind:"name",sym:"Np",name:"Neptunium",z:93,prompt:"Which element has atomic number 93?",options:["Arsenic","Sodium","Europium","Neptunium"],answer:"Neptunium",hint:"Atomic number 93 is a actinide.",explanation:"Neptunium (Np) is element #93."},
  ]},
  { id:88, name:"Superheavy Mix", items:[
    {kind:"find",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Tap Rutherfordium (Rf) on the table.",options:null,answer:"Rf",hint:"Look around period 7, group 4.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"find",sym:"Db",name:"Dubnium",z:105,prompt:"Tap Dubnium (Db) on the table.",options:null,answer:"Db",hint:"Look around period 7, group 5.",explanation:"Dubnium (Db) is element #105."},
    {kind:"find",sym:"Sg",name:"Seaborgium",z:106,prompt:"Tap Seaborgium (Sg) on the table.",options:null,answer:"Sg",hint:"Look around period 7, group 6.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"find",sym:"Bh",name:"Bohrium",z:107,prompt:"Tap Bohrium (Bh) on the table.",options:null,answer:"Bh",hint:"Look around period 7, group 7.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"find",sym:"Hs",name:"Hassium",z:108,prompt:"Tap Hassium (Hs) on the table.",options:null,answer:"Hs",hint:"Look around period 7, group 8.",explanation:"Hassium (Hs) is element #108."},
    {kind:"find",sym:"Mt",name:"Meitnerium",z:109,prompt:"Tap Meitnerium (Mt) on the table.",options:null,answer:"Mt",hint:"Look around period 7, group 9.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"find",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Tap Darmstadtium (Ds) on the table.",options:null,answer:"Ds",hint:"Look around period 7, group 10.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"find",sym:"Rg",name:"Roentgenium",z:111,prompt:"Tap Roentgenium (Rg) on the table.",options:null,answer:"Rg",hint:"Look around period 7, group 11.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"number",sym:"Rf",name:"Rutherfordium",z:104,prompt:"What is the atomic number of Rutherfordium (Rf)?",options:["104","105","103","106"],answer:"104",hint:"This transition metal is near #104.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"number",sym:"Db",name:"Dubnium",z:105,prompt:"What is the atomic number of Dubnium (Db)?",options:["106","104","107","105"],answer:"105",hint:"This transition metal is near #105.",explanation:"Dubnium (Db) is element #105."},
    {kind:"number",sym:"Sg",name:"Seaborgium",z:106,prompt:"What is the atomic number of Seaborgium (Sg)?",options:["105","108","106","107"],answer:"106",hint:"This transition metal is near #106.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"number",sym:"Bh",name:"Bohrium",z:107,prompt:"What is the atomic number of Bohrium (Bh)?",options:["109","107","108","106"],answer:"107",hint:"This transition metal is near #107.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"symbol",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which symbol belongs to Rutherfordium?",options:["Rf","Te","Tb","Ti"],answer:"Rf",hint:"Rutherfordium is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"symbol",sym:"Db",name:"Dubnium",z:105,prompt:"Which symbol belongs to Dubnium?",options:["Bk","Rg","Lr","Db"],answer:"Db",hint:"Dubnium is a transition metal.",explanation:"Dubnium (Db) is element #105."},
    {kind:"symbol",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which symbol belongs to Seaborgium?",options:["P","Dy","Sg","Nb"],answer:"Sg",hint:"Seaborgium is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"name",sym:"Bh",name:"Bohrium",z:107,prompt:"Which element has atomic number 107?",options:["Argon","Bohrium","Titanium","Zinc"],answer:"Bohrium",hint:"Atomic number 107 is a transition metal.",explanation:"Bohrium (Bh) is element #107."},
  ]},
  { id:89, name:"Everything So Far", items:[
    {kind:"find",sym:"K",name:"Potassium",z:19,prompt:"Tap Potassium (K) on the table.",options:null,answer:"K",hint:"Look around period 4, group 1.",explanation:"Potassium (K) is element #19."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"K",name:"Potassium",z:19,prompt:"What is the atomic number of Potassium (K)?",options:["21","19","20","18"],answer:"19",hint:"This alkali metal is near #19.",explanation:"Potassium (K) is element #19."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Ac","K","Pm","Co"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Zn","Ag","Be","Fe"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"La",name:"Lanthanum",z:57,prompt:"Which symbol belongs to Lanthanum?",options:["Sb","No","Re","La"],answer:"La",hint:"Lanthanum is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","O","Cn","Fr"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"name",sym:"Cs",name:"Caesium",z:55,prompt:"Which element has atomic number 55?",options:["Phosphorus","Caesium","Copper","Calcium"],answer:"Caesium",hint:"Atomic number 55 is a alkali metal.",explanation:"Caesium (Cs) is element #55."},
    {kind:"name",sym:"Au",name:"Gold",z:79,prompt:"Which element has atomic number 79?",options:["Fluorine","Gold","Manganese","Radon"],answer:"Gold",hint:"Atomic number 79 is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"name",sym:"Th",name:"Thorium",z:90,prompt:"Which element has atomic number 90?",options:["Barium","Nobelium","Thorium","Platinum"],answer:"Thorium",hint:"Atomic number 90 is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"name",sym:"Xe",name:"Xenon",z:54,prompt:"Which element has atomic number 54?",options:["Bromine","Caesium","Xenon","Neon"],answer:"Xenon",hint:"Atomic number 54 is a noble gas.",explanation:"Xenon (Xe) is element #54."},
  ]},
  { id:90, name:"Milestone 90", items:[
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"find",sym:"Fr",name:"Francium",z:87,prompt:"Tap Francium (Fr) on the table.",options:null,answer:"Fr",hint:"Look around period 7, group 1.",explanation:"Francium (Fr) is element #87."},
    {kind:"find",sym:"Pu",name:"Plutonium",z:94,prompt:"Tap Plutonium (Pu) on the table.",options:null,answer:"Pu",hint:"Look around period 7 (actinide row), group 8.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"find",sym:"Gd",name:"Gadolinium",z:64,prompt:"Tap Gadolinium (Gd) on the table.",options:null,answer:"Gd",hint:"Look around period 6 (lanthanide row), group 10.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"Fr",name:"Francium",z:87,prompt:"What is the atomic number of Francium (Fr)?",options:["89","87","88","86"],answer:"87",hint:"This alkali metal is near #87.",explanation:"Francium (Fr) is element #87."},
    {kind:"number",sym:"Pu",name:"Plutonium",z:94,prompt:"What is the atomic number of Plutonium (Pu)?",options:["93","96","94","95"],answer:"94",hint:"This actinide is near #94.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"number",sym:"Gd",name:"Gadolinium",z:64,prompt:"What is the atomic number of Gadolinium (Gd)?",options:["64","65","63","66"],answer:"64",hint:"This lanthanide is near #64.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"symbol",sym:"Og",name:"Oganesson",z:118,prompt:"Which symbol belongs to Oganesson?",options:["Se","Mc","Og","Er"],answer:"Og",hint:"Oganesson is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"symbol",sym:"Fr",name:"Francium",z:87,prompt:"Which symbol belongs to Francium?",options:["Fl","Fr","Ac","Ag"],answer:"Fr",hint:"Francium is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["Cf","N","Pu","Lv"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which symbol belongs to Gadolinium?",options:["Gd","Lv","U","W"],answer:"Gd",hint:"Gadolinium is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"name",sym:"Og",name:"Oganesson",z:118,prompt:"Which element has atomic number 118?",options:["Molybdenum","Platinum","Oganesson","Hassium"],answer:"Oganesson",hint:"Atomic number 118 is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"name",sym:"Fr",name:"Francium",z:87,prompt:"Which element has atomic number 87?",options:["Fluorine","Francium","Platinum","Mercury"],answer:"Francium",hint:"Atomic number 87 is a alkali metal.",explanation:"Francium (Fr) is element #87."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Silver","Promethium","Plutonium","Carbon"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"name",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which element has atomic number 64?",options:["Gadolinium","Rhodium","Cerium","Promethium"],answer:"Gadolinium",hint:"Atomic number 64 is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
  ]},
  { id:91, name:"Full Table Numbers A", items:[
    {kind:"number",sym:"H",name:"Hydrogen",z:1,prompt:"What is the atomic number of Hydrogen (H)?",options:["2","3","4","1"],answer:"1",hint:"This nonmetal is near #1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"number",sym:"C",name:"Carbon",z:6,prompt:"What is the atomic number of Carbon (C)?",options:["5","8","6","7"],answer:"6",hint:"This nonmetal is near #6.",explanation:"Carbon (C) is element #6."},
    {kind:"number",sym:"O",name:"Oxygen",z:8,prompt:"What is the atomic number of Oxygen (O)?",options:["8","9","7","10"],answer:"8",hint:"This nonmetal is near #8.",explanation:"Oxygen (O) is element #8."},
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Si",name:"Silicon",z:14,prompt:"What is the atomic number of Silicon (Si)?",options:["13","16","14","15"],answer:"14",hint:"This metalloid is near #14.",explanation:"Silicon (Si) is element #14."},
    {kind:"number",sym:"Cl",name:"Chlorine",z:17,prompt:"What is the atomic number of Chlorine (Cl)?",options:["18","16","19","17"],answer:"17",hint:"This halogen is near #17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Cu",name:"Copper",z:29,prompt:"What is the atomic number of Copper (Cu)?",options:["30","28","31","29"],answer:"29",hint:"This transition metal is near #29.",explanation:"Copper (Cu) is element #29."},
    {kind:"number",sym:"Br",name:"Bromine",z:35,prompt:"What is the atomic number of Bromine (Br)?",options:["37","35","36","34"],answer:"35",hint:"This halogen is near #35.",explanation:"Bromine (Br) is element #35."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Sn",name:"Tin",z:50,prompt:"What is the atomic number of Tin (Sn)?",options:["49","52","50","51"],answer:"50",hint:"This post-transition metal is near #50.",explanation:"Tin (Sn) is element #50."},
    {kind:"number",sym:"I",name:"Iodine",z:53,prompt:"What is the atomic number of Iodine (I)?",options:["54","52","55","53"],answer:"53",hint:"This halogen is near #53.",explanation:"Iodine (I) is element #53."},
    {kind:"number",sym:"Xe",name:"Xenon",z:54,prompt:"What is the atomic number of Xenon (Xe)?",options:["53","56","54","55"],answer:"54",hint:"This noble gas is near #54.",explanation:"Xenon (Xe) is element #54."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"Hg",name:"Mercury",z:80,prompt:"What is the atomic number of Mercury (Hg)?",options:["80","81","79","82"],answer:"80",hint:"This transition metal is near #80.",explanation:"Mercury (Hg) is element #80."},
    {kind:"number",sym:"Pb",name:"Lead",z:82,prompt:"What is the atomic number of Lead (Pb)?",options:["81","84","82","83"],answer:"82",hint:"This post-transition metal is near #82.",explanation:"Lead (Pb) is element #82."},
    {kind:"number",sym:"Rn",name:"Radon",z:86,prompt:"What is the atomic number of Radon (Rn)?",options:["85","88","86","87"],answer:"86",hint:"This noble gas is near #86.",explanation:"Radon (Rn) is element #86."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
  ]},
  { id:92, name:"Full Table Numbers B", items:[
    {kind:"number",sym:"He",name:"Helium",z:2,prompt:"What is the atomic number of Helium (He)?",options:["1","4","2","3"],answer:"2",hint:"This noble gas is near #2.",explanation:"Helium (He) is element #2."},
    {kind:"number",sym:"Li",name:"Lithium",z:3,prompt:"What is the atomic number of Lithium (Li)?",options:["5","3","4","2"],answer:"3",hint:"This alkali metal is near #3.",explanation:"Lithium (Li) is element #3."},
    {kind:"number",sym:"Be",name:"Beryllium",z:4,prompt:"What is the atomic number of Beryllium (Be)?",options:["4","5","3","6"],answer:"4",hint:"This alkaline earth metal is near #4.",explanation:"Beryllium (Be) is element #4."},
    {kind:"number",sym:"B",name:"Boron",z:5,prompt:"What is the atomic number of Boron (B)?",options:["6","4","7","5"],answer:"5",hint:"This metalloid is near #5.",explanation:"Boron (B) is element #5."},
    {kind:"number",sym:"N",name:"Nitrogen",z:7,prompt:"What is the atomic number of Nitrogen (N)?",options:["9","7","8","6"],answer:"7",hint:"This nonmetal is near #7.",explanation:"Nitrogen (N) is element #7."},
    {kind:"number",sym:"F",name:"Fluorine",z:9,prompt:"What is the atomic number of Fluorine (F)?",options:["10","8","11","9"],answer:"9",hint:"This halogen is near #9.",explanation:"Fluorine (F) is element #9."},
    {kind:"number",sym:"Ne",name:"Neon",z:10,prompt:"What is the atomic number of Neon (Ne)?",options:["9","12","10","11"],answer:"10",hint:"This noble gas is near #10.",explanation:"Neon (Ne) is element #10."},
    {kind:"number",sym:"Mg",name:"Magnesium",z:12,prompt:"What is the atomic number of Magnesium (Mg)?",options:["12","13","11","14"],answer:"12",hint:"This alkaline earth metal is near #12.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"number",sym:"Al",name:"Aluminium",z:13,prompt:"What is the atomic number of Aluminium (Al)?",options:["14","12","15","13"],answer:"13",hint:"This post-transition metal is near #13.",explanation:"Aluminium (Al) is element #13."},
    {kind:"number",sym:"P",name:"Phosphorus",z:15,prompt:"What is the atomic number of Phosphorus (P)?",options:["17","15","16","14"],answer:"15",hint:"This nonmetal is near #15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"number",sym:"S",name:"Sulfur",z:16,prompt:"What is the atomic number of Sulfur (S)?",options:["16","17","15","18"],answer:"16",hint:"This nonmetal is near #16.",explanation:"Sulfur (S) is element #16."},
    {kind:"number",sym:"Ar",name:"Argon",z:18,prompt:"What is the atomic number of Argon (Ar)?",options:["17","20","18","19"],answer:"18",hint:"This noble gas is near #18.",explanation:"Argon (Ar) is element #18."},
    {kind:"number",sym:"K",name:"Potassium",z:19,prompt:"What is the atomic number of Potassium (K)?",options:["21","19","20","18"],answer:"19",hint:"This alkali metal is near #19.",explanation:"Potassium (K) is element #19."},
    {kind:"number",sym:"Ca",name:"Calcium",z:20,prompt:"What is the atomic number of Calcium (Ca)?",options:["20","21","19","22"],answer:"20",hint:"This alkaline earth metal is near #20.",explanation:"Calcium (Ca) is element #20."},
    {kind:"number",sym:"Ti",name:"Titanium",z:22,prompt:"What is the atomic number of Titanium (Ti)?",options:["21","24","22","23"],answer:"22",hint:"This transition metal is near #22.",explanation:"Titanium (Ti) is element #22."},
    {kind:"number",sym:"Cr",name:"Chromium",z:24,prompt:"What is the atomic number of Chromium (Cr)?",options:["24","25","23","26"],answer:"24",hint:"This transition metal is near #24.",explanation:"Chromium (Cr) is element #24."},
    {kind:"number",sym:"Mn",name:"Manganese",z:25,prompt:"What is the atomic number of Manganese (Mn)?",options:["26","24","27","25"],answer:"25",hint:"This transition metal is near #25.",explanation:"Manganese (Mn) is element #25."},
    {kind:"number",sym:"Ni",name:"Nickel",z:28,prompt:"What is the atomic number of Nickel (Ni)?",options:["28","29","27","30"],answer:"28",hint:"This transition metal is near #28.",explanation:"Nickel (Ni) is element #28."},
  ]},
  { id:93, name:"Full Table Symbols A", items:[
    {kind:"symbol",sym:"H",name:"Hydrogen",z:1,prompt:"Which symbol belongs to Hydrogen?",options:["Ne","Hs","No","H"],answer:"H",hint:"Hydrogen is a nonmetal.",explanation:"Hydrogen (H) is element #1."},
    {kind:"symbol",sym:"He",name:"Helium",z:2,prompt:"Which symbol belongs to Helium?",options:["Sc","Fe","He","Ru"],answer:"He",hint:"Helium is a noble gas.",explanation:"Helium (He) is element #2."},
    {kind:"symbol",sym:"Li",name:"Lithium",z:3,prompt:"Which symbol belongs to Lithium?",options:["O","Li","He","Ir"],answer:"Li",hint:"Lithium is a alkali metal.",explanation:"Lithium (Li) is element #3."},
    {kind:"symbol",sym:"Be",name:"Beryllium",z:4,prompt:"Which symbol belongs to Beryllium?",options:["Be","Ra","Sc","Sm"],answer:"Be",hint:"Beryllium is a alkaline earth metal.",explanation:"Beryllium (Be) is element #4."},
    {kind:"symbol",sym:"B",name:"Boron",z:5,prompt:"Which symbol belongs to Boron?",options:["Re","Cr","Hs","B"],answer:"B",hint:"Boron is a metalloid.",explanation:"Boron (B) is element #5."},
    {kind:"symbol",sym:"C",name:"Carbon",z:6,prompt:"Which symbol belongs to Carbon?",options:["Sc","Dy","C","Es"],answer:"C",hint:"Carbon is a nonmetal.",explanation:"Carbon (C) is element #6."},
    {kind:"symbol",sym:"N",name:"Nitrogen",z:7,prompt:"Which symbol belongs to Nitrogen?",options:["Br","N","Hg","Fl"],answer:"N",hint:"Nitrogen is a nonmetal.",explanation:"Nitrogen (N) is element #7."},
    {kind:"symbol",sym:"O",name:"Oxygen",z:8,prompt:"Which symbol belongs to Oxygen?",options:["O","Tl","Bk","Os"],answer:"O",hint:"Oxygen is a nonmetal.",explanation:"Oxygen (O) is element #8."},
    {kind:"symbol",sym:"F",name:"Fluorine",z:9,prompt:"Which symbol belongs to Fluorine?",options:["He","Ge","Rb","F"],answer:"F",hint:"Fluorine is a halogen.",explanation:"Fluorine (F) is element #9."},
    {kind:"symbol",sym:"Ne",name:"Neon",z:10,prompt:"Which symbol belongs to Neon?",options:["Lu","Cm","Ne","In"],answer:"Ne",hint:"Neon is a noble gas.",explanation:"Neon (Ne) is element #10."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["B","Na","U","V"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"symbol",sym:"Mg",name:"Magnesium",z:12,prompt:"Which symbol belongs to Magnesium?",options:["Mg","Bk","Sc","Pu"],answer:"Mg",hint:"Magnesium is a alkaline earth metal.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"symbol",sym:"Al",name:"Aluminium",z:13,prompt:"Which symbol belongs to Aluminium?",options:["Ne","Pt","Ds","Al"],answer:"Al",hint:"Aluminium is a post-transition metal.",explanation:"Aluminium (Al) is element #13."},
    {kind:"symbol",sym:"Si",name:"Silicon",z:14,prompt:"Which symbol belongs to Silicon?",options:["F","Rb","Si","La"],answer:"Si",hint:"Silicon is a metalloid.",explanation:"Silicon (Si) is element #14."},
    {kind:"symbol",sym:"P",name:"Phosphorus",z:15,prompt:"Which symbol belongs to Phosphorus?",options:["Yb","P","Og","Ru"],answer:"P",hint:"Phosphorus is a nonmetal.",explanation:"Phosphorus (P) is element #15."},
    {kind:"symbol",sym:"S",name:"Sulfur",z:16,prompt:"Which symbol belongs to Sulfur?",options:["S","Cr","Og","Na"],answer:"S",hint:"Sulfur is a nonmetal.",explanation:"Sulfur (S) is element #16."},
    {kind:"symbol",sym:"Cl",name:"Chlorine",z:17,prompt:"Which symbol belongs to Chlorine?",options:["Br","Se","Nb","Cl"],answer:"Cl",hint:"Chlorine is a halogen.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"symbol",sym:"Ar",name:"Argon",z:18,prompt:"Which symbol belongs to Argon?",options:["Er","Tc","Ar","Cl"],answer:"Ar",hint:"Argon is a noble gas.",explanation:"Argon (Ar) is element #18."},
  ]},
  { id:94, name:"Full Table Symbols B", items:[
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Fl","K","B","Cm"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Ca",name:"Calcium",z:20,prompt:"Which symbol belongs to Calcium?",options:["Ca","K","Cd","C"],answer:"Ca",hint:"Calcium is a alkaline earth metal.",explanation:"Calcium (Ca) is element #20."},
    {kind:"symbol",sym:"Sc",name:"Scandium",z:21,prompt:"Which symbol belongs to Scandium?",options:["Mo","Br","Se","Sc"],answer:"Sc",hint:"Scandium is a transition metal.",explanation:"Scandium (Sc) is element #21."},
    {kind:"symbol",sym:"Ti",name:"Titanium",z:22,prompt:"Which symbol belongs to Titanium?",options:["Nh","S","Ti","Md"],answer:"Ti",hint:"Titanium is a transition metal.",explanation:"Titanium (Ti) is element #22."},
    {kind:"symbol",sym:"V",name:"Vanadium",z:23,prompt:"Which symbol belongs to Vanadium?",options:["In","V","Br","Cl"],answer:"V",hint:"Vanadium is a transition metal.",explanation:"Vanadium (V) is element #23."},
    {kind:"symbol",sym:"Cr",name:"Chromium",z:24,prompt:"Which symbol belongs to Chromium?",options:["Cr","Cl","Mg","Pd"],answer:"Cr",hint:"Chromium is a transition metal.",explanation:"Chromium (Cr) is element #24."},
    {kind:"symbol",sym:"Mn",name:"Manganese",z:25,prompt:"Which symbol belongs to Manganese?",options:["Ga","Ca","Fr","Mn"],answer:"Mn",hint:"Manganese is a transition metal.",explanation:"Manganese (Mn) is element #25."},
    {kind:"symbol",sym:"Fe",name:"Iron",z:26,prompt:"Which symbol belongs to Iron?",options:["P","Ti","Fe","Cm"],answer:"Fe",hint:"Iron is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Co",name:"Cobalt",z:27,prompt:"Which symbol belongs to Cobalt?",options:["Eu","Co","K","N"],answer:"Co",hint:"Cobalt is a transition metal.",explanation:"Cobalt (Co) is element #27."},
    {kind:"symbol",sym:"Ni",name:"Nickel",z:28,prompt:"Which symbol belongs to Nickel?",options:["Ni","Sb","Li","In"],answer:"Ni",hint:"Nickel is a transition metal.",explanation:"Nickel (Ni) is element #28."},
    {kind:"symbol",sym:"Cu",name:"Copper",z:29,prompt:"Which symbol belongs to Copper?",options:["Zr","Ca","Fm","Cu"],answer:"Cu",hint:"Copper is a transition metal.",explanation:"Copper (Cu) is element #29."},
    {kind:"symbol",sym:"Zn",name:"Zinc",z:30,prompt:"Which symbol belongs to Zinc?",options:["B","Y","Zn","In"],answer:"Zn",hint:"Zinc is a transition metal.",explanation:"Zinc (Zn) is element #30."},
    {kind:"symbol",sym:"Ga",name:"Gallium",z:31,prompt:"Which symbol belongs to Gallium?",options:["Sr","Ga","Fm","I"],answer:"Ga",hint:"Gallium is a post-transition metal.",explanation:"Gallium (Ga) is element #31."},
    {kind:"symbol",sym:"Ge",name:"Germanium",z:32,prompt:"Which symbol belongs to Germanium?",options:["Ge","Cr","Ag","P"],answer:"Ge",hint:"Germanium is a metalloid.",explanation:"Germanium (Ge) is element #32."},
    {kind:"symbol",sym:"As",name:"Arsenic",z:33,prompt:"Which symbol belongs to Arsenic?",options:["Tc","Rh","Ag","As"],answer:"As",hint:"Arsenic is a metalloid.",explanation:"Arsenic (As) is element #33."},
    {kind:"symbol",sym:"Se",name:"Selenium",z:34,prompt:"Which symbol belongs to Selenium?",options:["Cu","Si","Se","Sc"],answer:"Se",hint:"Selenium is a nonmetal.",explanation:"Selenium (Se) is element #34."},
    {kind:"symbol",sym:"Br",name:"Bromine",z:35,prompt:"Which symbol belongs to Bromine?",options:["Sr","Br","Zr","Ga"],answer:"Br",hint:"Bromine is a halogen.",explanation:"Bromine (Br) is element #35."},
    {kind:"symbol",sym:"Kr",name:"Krypton",z:36,prompt:"Which symbol belongs to Krypton?",options:["Kr","W","Bk","Ne"],answer:"Kr",hint:"Krypton is a noble gas.",explanation:"Krypton (Kr) is element #36."},
  ]},
  { id:95, name:"Full Table Find A", items:[
    {kind:"find",sym:"Na",name:"Sodium",z:11,prompt:"Tap Sodium (Na) on the table.",options:null,answer:"Na",hint:"Look around period 3, group 1.",explanation:"Sodium (Na) is element #11."},
    {kind:"find",sym:"Mg",name:"Magnesium",z:12,prompt:"Tap Magnesium (Mg) on the table.",options:null,answer:"Mg",hint:"Look around period 3, group 2.",explanation:"Magnesium (Mg) is element #12."},
    {kind:"find",sym:"Al",name:"Aluminium",z:13,prompt:"Tap Aluminium (Al) on the table.",options:null,answer:"Al",hint:"Look around period 3, group 13.",explanation:"Aluminium (Al) is element #13."},
    {kind:"find",sym:"Si",name:"Silicon",z:14,prompt:"Tap Silicon (Si) on the table.",options:null,answer:"Si",hint:"Look around period 3, group 14.",explanation:"Silicon (Si) is element #14."},
    {kind:"find",sym:"P",name:"Phosphorus",z:15,prompt:"Tap Phosphorus (P) on the table.",options:null,answer:"P",hint:"Look around period 3, group 15.",explanation:"Phosphorus (P) is element #15."},
    {kind:"find",sym:"S",name:"Sulfur",z:16,prompt:"Tap Sulfur (S) on the table.",options:null,answer:"S",hint:"Look around period 3, group 16.",explanation:"Sulfur (S) is element #16."},
    {kind:"find",sym:"Cl",name:"Chlorine",z:17,prompt:"Tap Chlorine (Cl) on the table.",options:null,answer:"Cl",hint:"Look around period 3, group 17.",explanation:"Chlorine (Cl) is element #17."},
    {kind:"find",sym:"Ar",name:"Argon",z:18,prompt:"Tap Argon (Ar) on the table.",options:null,answer:"Ar",hint:"Look around period 3, group 18.",explanation:"Argon (Ar) is element #18."},
    {kind:"find",sym:"K",name:"Potassium",z:19,prompt:"Tap Potassium (K) on the table.",options:null,answer:"K",hint:"Look around period 4, group 1.",explanation:"Potassium (K) is element #19."},
    {kind:"find",sym:"Ca",name:"Calcium",z:20,prompt:"Tap Calcium (Ca) on the table.",options:null,answer:"Ca",hint:"Look around period 4, group 2.",explanation:"Calcium (Ca) is element #20."},
    {kind:"find",sym:"Sc",name:"Scandium",z:21,prompt:"Tap Scandium (Sc) on the table.",options:null,answer:"Sc",hint:"Look around period 4, group 3.",explanation:"Scandium (Sc) is element #21."},
    {kind:"find",sym:"Ti",name:"Titanium",z:22,prompt:"Tap Titanium (Ti) on the table.",options:null,answer:"Ti",hint:"Look around period 4, group 4.",explanation:"Titanium (Ti) is element #22."},
    {kind:"find",sym:"V",name:"Vanadium",z:23,prompt:"Tap Vanadium (V) on the table.",options:null,answer:"V",hint:"Look around period 4, group 5.",explanation:"Vanadium (V) is element #23."},
    {kind:"find",sym:"Cr",name:"Chromium",z:24,prompt:"Tap Chromium (Cr) on the table.",options:null,answer:"Cr",hint:"Look around period 4, group 6.",explanation:"Chromium (Cr) is element #24."},
    {kind:"find",sym:"Mn",name:"Manganese",z:25,prompt:"Tap Manganese (Mn) on the table.",options:null,answer:"Mn",hint:"Look around period 4, group 7.",explanation:"Manganese (Mn) is element #25."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Co",name:"Cobalt",z:27,prompt:"Tap Cobalt (Co) on the table.",options:null,answer:"Co",hint:"Look around period 4, group 9.",explanation:"Cobalt (Co) is element #27."},
    {kind:"find",sym:"Ni",name:"Nickel",z:28,prompt:"Tap Nickel (Ni) on the table.",options:null,answer:"Ni",hint:"Look around period 4, group 10.",explanation:"Nickel (Ni) is element #28."},
  ]},
  { id:96, name:"Full Table Find B", items:[
    {kind:"find",sym:"Cu",name:"Copper",z:29,prompt:"Tap Copper (Cu) on the table.",options:null,answer:"Cu",hint:"Look around period 4, group 11.",explanation:"Copper (Cu) is element #29."},
    {kind:"find",sym:"Zn",name:"Zinc",z:30,prompt:"Tap Zinc (Zn) on the table.",options:null,answer:"Zn",hint:"Look around period 4, group 12.",explanation:"Zinc (Zn) is element #30."},
    {kind:"find",sym:"Ga",name:"Gallium",z:31,prompt:"Tap Gallium (Ga) on the table.",options:null,answer:"Ga",hint:"Look around period 4, group 13.",explanation:"Gallium (Ga) is element #31."},
    {kind:"find",sym:"Ge",name:"Germanium",z:32,prompt:"Tap Germanium (Ge) on the table.",options:null,answer:"Ge",hint:"Look around period 4, group 14.",explanation:"Germanium (Ge) is element #32."},
    {kind:"find",sym:"As",name:"Arsenic",z:33,prompt:"Tap Arsenic (As) on the table.",options:null,answer:"As",hint:"Look around period 4, group 15.",explanation:"Arsenic (As) is element #33."},
    {kind:"find",sym:"Se",name:"Selenium",z:34,prompt:"Tap Selenium (Se) on the table.",options:null,answer:"Se",hint:"Look around period 4, group 16.",explanation:"Selenium (Se) is element #34."},
    {kind:"find",sym:"Br",name:"Bromine",z:35,prompt:"Tap Bromine (Br) on the table.",options:null,answer:"Br",hint:"Look around period 4, group 17.",explanation:"Bromine (Br) is element #35."},
    {kind:"find",sym:"Kr",name:"Krypton",z:36,prompt:"Tap Krypton (Kr) on the table.",options:null,answer:"Kr",hint:"Look around period 4, group 18.",explanation:"Krypton (Kr) is element #36."},
    {kind:"find",sym:"Rb",name:"Rubidium",z:37,prompt:"Tap Rubidium (Rb) on the table.",options:null,answer:"Rb",hint:"Look around period 5, group 1.",explanation:"Rubidium (Rb) is element #37."},
    {kind:"find",sym:"Sr",name:"Strontium",z:38,prompt:"Tap Strontium (Sr) on the table.",options:null,answer:"Sr",hint:"Look around period 5, group 2.",explanation:"Strontium (Sr) is element #38."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"Sn",name:"Tin",z:50,prompt:"Tap Tin (Sn) on the table.",options:null,answer:"Sn",hint:"Look around period 5, group 14.",explanation:"Tin (Sn) is element #50."},
    {kind:"find",sym:"I",name:"Iodine",z:53,prompt:"Tap Iodine (I) on the table.",options:null,answer:"I",hint:"Look around period 5, group 17.",explanation:"Iodine (I) is element #53."},
    {kind:"find",sym:"Xe",name:"Xenon",z:54,prompt:"Tap Xenon (Xe) on the table.",options:null,answer:"Xe",hint:"Look around period 5, group 18.",explanation:"Xenon (Xe) is element #54."},
    {kind:"find",sym:"Cs",name:"Caesium",z:55,prompt:"Tap Caesium (Cs) on the table.",options:null,answer:"Cs",hint:"Look around period 6, group 1.",explanation:"Caesium (Cs) is element #55."},
    {kind:"find",sym:"Ba",name:"Barium",z:56,prompt:"Tap Barium (Ba) on the table.",options:null,answer:"Ba",hint:"Look around period 6, group 2.",explanation:"Barium (Ba) is element #56."},
    {kind:"find",sym:"Pt",name:"Platinum",z:78,prompt:"Tap Platinum (Pt) on the table.",options:null,answer:"Pt",hint:"Look around period 6, group 10.",explanation:"Platinum (Pt) is element #78."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
  ]},
  { id:97, name:"Lanthanide-Actinide Mastery", items:[
    {kind:"name",sym:"La",name:"Lanthanum",z:57,prompt:"Which element has atomic number 57?",options:["Strontium","Promethium","Iodine","Lanthanum"],answer:"Lanthanum",hint:"Atomic number 57 is a lanthanide.",explanation:"Lanthanum (La) is element #57."},
    {kind:"name",sym:"Ce",name:"Cerium",z:58,prompt:"Which element has atomic number 58?",options:["Aluminium","Tungsten","Cerium","Praseodymium"],answer:"Cerium",hint:"Atomic number 58 is a lanthanide.",explanation:"Cerium (Ce) is element #58."},
    {kind:"name",sym:"Nd",name:"Neodymium",z:60,prompt:"Which element has atomic number 60?",options:["Neodymium","Fluorine","Lithium","Erbium"],answer:"Neodymium",hint:"Atomic number 60 is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"name",sym:"Eu",name:"Europium",z:63,prompt:"Which element has atomic number 63?",options:["Dysprosium","Europium","Manganese","Antimony"],answer:"Europium",hint:"Atomic number 63 is a lanthanide.",explanation:"Europium (Eu) is element #63."},
    {kind:"name",sym:"Gd",name:"Gadolinium",z:64,prompt:"Which element has atomic number 64?",options:["Gadolinium","Copper","Chlorine","Barium"],answer:"Gadolinium",hint:"Atomic number 64 is a lanthanide.",explanation:"Gadolinium (Gd) is element #64."},
    {kind:"name",sym:"U",name:"Uranium",z:92,prompt:"Which element has atomic number 92?",options:["Uranium","Ytterbium","Francium","Vanadium"],answer:"Uranium",hint:"Atomic number 92 is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Bromine","Protactinium","Plutonium","Neptunium"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"name",sym:"Am",name:"Americium",z:95,prompt:"Which element has atomic number 95?",options:["Rhodium","Americium","Copper","Nobelium"],answer:"Americium",hint:"Atomic number 95 is a actinide.",explanation:"Americium (Am) is element #95."},
    {kind:"symbol",sym:"Th",name:"Thorium",z:90,prompt:"Which symbol belongs to Thorium?",options:["Pu","Br","Th","Ti"],answer:"Th",hint:"Thorium is a actinide.",explanation:"Thorium (Th) is element #90."},
    {kind:"symbol",sym:"U",name:"Uranium",z:92,prompt:"Which symbol belongs to Uranium?",options:["U","Mc","Rg","Ce"],answer:"U",hint:"Uranium is a actinide.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"Pu",name:"Plutonium",z:94,prompt:"Which symbol belongs to Plutonium?",options:["Tc","P","Pu","Po"],answer:"Pu",hint:"Plutonium is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"symbol",sym:"Nd",name:"Neodymium",z:60,prompt:"Which symbol belongs to Neodymium?",options:["Nd","Ne","Tb","Br"],answer:"Nd",hint:"Neodymium is a lanthanide.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"number",sym:"La",name:"Lanthanum",z:57,prompt:"What is the atomic number of Lanthanum (La)?",options:["58","56","59","57"],answer:"57",hint:"This lanthanide is near #57.",explanation:"Lanthanum (La) is element #57."},
    {kind:"number",sym:"Ce",name:"Cerium",z:58,prompt:"What is the atomic number of Cerium (Ce)?",options:["57","60","58","59"],answer:"58",hint:"This lanthanide is near #58.",explanation:"Cerium (Ce) is element #58."},
    {kind:"number",sym:"Th",name:"Thorium",z:90,prompt:"What is the atomic number of Thorium (Th)?",options:["89","92","90","91"],answer:"90",hint:"This actinide is near #90.",explanation:"Thorium (Th) is element #90."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Nd",name:"Neodymium",z:60,prompt:"Tap Neodymium (Nd) on the table.",options:null,answer:"Nd",hint:"Look around period 6 (lanthanide row), group 6.",explanation:"Neodymium (Nd) is element #60."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
  ]},
  { id:98, name:"Superheavy Mastery", items:[
    {kind:"name",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Which element has atomic number 104?",options:["Rutherfordium","Neptunium","Chromium","Tellurium"],answer:"Rutherfordium",hint:"Atomic number 104 is a transition metal.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"name",sym:"Db",name:"Dubnium",z:105,prompt:"Which element has atomic number 105?",options:["Krypton","Chlorine","Iridium","Dubnium"],answer:"Dubnium",hint:"Atomic number 105 is a transition metal.",explanation:"Dubnium (Db) is element #105."},
    {kind:"name",sym:"Sg",name:"Seaborgium",z:106,prompt:"Which element has atomic number 106?",options:["Lead","Iron","Seaborgium","Berkelium"],answer:"Seaborgium",hint:"Atomic number 106 is a transition metal.",explanation:"Seaborgium (Sg) is element #106."},
    {kind:"name",sym:"Bh",name:"Bohrium",z:107,prompt:"Which element has atomic number 107?",options:["Praseodymium","Bohrium","Terbium","Lawrencium"],answer:"Bohrium",hint:"Atomic number 107 is a transition metal.",explanation:"Bohrium (Bh) is element #107."},
    {kind:"name",sym:"Hs",name:"Hassium",z:108,prompt:"Which element has atomic number 108?",options:["Hassium","Gold","Chromium","Oganesson"],answer:"Hassium",hint:"Atomic number 108 is a transition metal.",explanation:"Hassium (Hs) is element #108."},
    {kind:"name",sym:"Og",name:"Oganesson",z:118,prompt:"Which element has atomic number 118?",options:["Fluorine","Argon","Oganesson","Livermorium"],answer:"Oganesson",hint:"Atomic number 118 is a noble gas.",explanation:"Oganesson (Og) is element #118."},
    {kind:"symbol",sym:"Mt",name:"Meitnerium",z:109,prompt:"Which symbol belongs to Meitnerium?",options:["Og","Rg","Rf","Mt"],answer:"Mt",hint:"Meitnerium is a unknown category.",explanation:"Meitnerium (Mt) is element #109."},
    {kind:"symbol",sym:"Ds",name:"Darmstadtium",z:110,prompt:"Which symbol belongs to Darmstadtium?",options:["Bh","Ne","Ds","Db"],answer:"Ds",hint:"Darmstadtium is a unknown category.",explanation:"Darmstadtium (Ds) is element #110."},
    {kind:"symbol",sym:"Rg",name:"Roentgenium",z:111,prompt:"Which symbol belongs to Roentgenium?",options:["Rh","Rg","Ho","Cs"],answer:"Rg",hint:"Roentgenium is a unknown category.",explanation:"Roentgenium (Rg) is element #111."},
    {kind:"symbol",sym:"Cn",name:"Copernicium",z:112,prompt:"Which symbol belongs to Copernicium?",options:["Cn","H","Cf","Fl"],answer:"Cn",hint:"Copernicium is a transition metal.",explanation:"Copernicium (Cn) is element #112."},
    {kind:"number",sym:"Nh",name:"Nihonium",z:113,prompt:"What is the atomic number of Nihonium (Nh)?",options:["114","112","115","113"],answer:"113",hint:"This post-transition metal is near #113.",explanation:"Nihonium (Nh) is element #113."},
    {kind:"number",sym:"Fl",name:"Flerovium",z:114,prompt:"What is the atomic number of Flerovium (Fl)?",options:["113","116","114","115"],answer:"114",hint:"This post-transition metal is near #114.",explanation:"Flerovium (Fl) is element #114."},
    {kind:"number",sym:"Mc",name:"Moscovium",z:115,prompt:"What is the atomic number of Moscovium (Mc)?",options:["117","115","116","114"],answer:"115",hint:"This post-transition metal is near #115.",explanation:"Moscovium (Mc) is element #115."},
    {kind:"number",sym:"Lv",name:"Livermorium",z:116,prompt:"What is the atomic number of Livermorium (Lv)?",options:["116","117","115","118"],answer:"116",hint:"This post-transition metal is near #116.",explanation:"Livermorium (Lv) is element #116."},
    {kind:"number",sym:"Ts",name:"Tennessine",z:117,prompt:"What is the atomic number of Tennessine (Ts)?",options:["118","116","115","117"],answer:"117",hint:"This halogen is near #117.",explanation:"Tennessine (Ts) is element #117."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
    {kind:"find",sym:"Ts",name:"Tennessine",z:117,prompt:"Tap Tennessine (Ts) on the table.",options:null,answer:"Ts",hint:"Look around period 7, group 17.",explanation:"Tennessine (Ts) is element #117."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
  ]},
  { id:99, name:"Grand Review", items:[
    {kind:"find",sym:"H",name:"Hydrogen",z:1,prompt:"Tap Hydrogen (H) on the table.",options:null,answer:"H",hint:"Look around period 1, group 1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"find",sym:"Fe",name:"Iron",z:26,prompt:"Tap Iron (Fe) on the table.",options:null,answer:"Fe",hint:"Look around period 4, group 8.",explanation:"Iron (Fe) is element #26."},
    {kind:"find",sym:"Ag",name:"Silver",z:47,prompt:"Tap Silver (Ag) on the table.",options:null,answer:"Ag",hint:"Look around period 5, group 11.",explanation:"Silver (Ag) is element #47."},
    {kind:"find",sym:"Au",name:"Gold",z:79,prompt:"Tap Gold (Au) on the table.",options:null,answer:"Au",hint:"Look around period 6, group 11.",explanation:"Gold (Au) is element #79."},
    {kind:"find",sym:"U",name:"Uranium",z:92,prompt:"Tap Uranium (U) on the table.",options:null,answer:"U",hint:"Look around period 7 (actinide row), group 6.",explanation:"Uranium (U) is element #92."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"number",sym:"O",name:"Oxygen",z:8,prompt:"What is the atomic number of Oxygen (O)?",options:["8","9","7","10"],answer:"8",hint:"This nonmetal is near #8.",explanation:"Oxygen (O) is element #8."},
    {kind:"number",sym:"Na",name:"Sodium",z:11,prompt:"What is the atomic number of Sodium (Na)?",options:["13","11","12","10"],answer:"11",hint:"This alkali metal is near #11.",explanation:"Sodium (Na) is element #11."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Sc","K","Mg","Xe"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"W",name:"Tungsten",z:74,prompt:"Which symbol belongs to Tungsten?",options:["Si","Ta","W","Te"],answer:"W",hint:"Tungsten is a transition metal.",explanation:"Tungsten (W) is element #74."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Si","Na","Pb","Pr"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"symbol",sym:"Hg",name:"Mercury",z:80,prompt:"Which symbol belongs to Mercury?",options:["Hg","Tl","Hs","Md"],answer:"Hg",hint:"Mercury is a transition metal.",explanation:"Mercury (Hg) is element #80."},
    {kind:"name",sym:"Pu",name:"Plutonium",z:94,prompt:"Which element has atomic number 94?",options:["Nitrogen","Actinium","Plutonium","Potassium"],answer:"Plutonium",hint:"Atomic number 94 is a actinide.",explanation:"Plutonium (Pu) is element #94."},
    {kind:"name",sym:"Rn",name:"Radon",z:86,prompt:"Which element has atomic number 86?",options:["Bohrium","Krypton","Radon","Chlorine"],answer:"Radon",hint:"Atomic number 86 is a noble gas.",explanation:"Radon (Rn) is element #86."},
  ]},
  { id:100, name:"Periodic Master", items:[
    {kind:"find",sym:"La",name:"Lanthanum",z:57,prompt:"Tap Lanthanum (La) on the table.",options:null,answer:"La",hint:"Look around period 6 (lanthanide row), group 3.",explanation:"Lanthanum (La) is element #57."},
    {kind:"find",sym:"Ac",name:"Actinium",z:89,prompt:"Tap Actinium (Ac) on the table.",options:null,answer:"Ac",hint:"Look around period 7 (actinide row), group 3.",explanation:"Actinium (Ac) is element #89."},
    {kind:"find",sym:"Rf",name:"Rutherfordium",z:104,prompt:"Tap Rutherfordium (Rf) on the table.",options:null,answer:"Rf",hint:"Look around period 7, group 4.",explanation:"Rutherfordium (Rf) is element #104."},
    {kind:"find",sym:"Og",name:"Oganesson",z:118,prompt:"Tap Oganesson (Og) on the table.",options:null,answer:"Og",hint:"Look around period 7, group 18.",explanation:"Oganesson (Og) is element #118."},
    {kind:"find",sym:"Hg",name:"Mercury",z:80,prompt:"Tap Mercury (Hg) on the table.",options:null,answer:"Hg",hint:"Look around period 6, group 12.",explanation:"Mercury (Hg) is element #80."},
    {kind:"number",sym:"H",name:"Hydrogen",z:1,prompt:"What is the atomic number of Hydrogen (H)?",options:["2","3","4","1"],answer:"1",hint:"This nonmetal is near #1.",explanation:"Hydrogen (H) is element #1."},
    {kind:"number",sym:"C",name:"Carbon",z:6,prompt:"What is the atomic number of Carbon (C)?",options:["5","8","6","7"],answer:"6",hint:"This nonmetal is near #6.",explanation:"Carbon (C) is element #6."},
    {kind:"number",sym:"Fe",name:"Iron",z:26,prompt:"What is the atomic number of Iron (Fe)?",options:["25","28","26","27"],answer:"26",hint:"This transition metal is near #26.",explanation:"Iron (Fe) is element #26."},
    {kind:"number",sym:"Ag",name:"Silver",z:47,prompt:"What is the atomic number of Silver (Ag)?",options:["49","47","48","46"],answer:"47",hint:"This transition metal is near #47.",explanation:"Silver (Ag) is element #47."},
    {kind:"number",sym:"Au",name:"Gold",z:79,prompt:"What is the atomic number of Gold (Au)?",options:["81","79","80","78"],answer:"79",hint:"This transition metal is near #79.",explanation:"Gold (Au) is element #79."},
    {kind:"number",sym:"U",name:"Uranium",z:92,prompt:"What is the atomic number of Uranium (U)?",options:["92","93","91","94"],answer:"92",hint:"This actinide is near #92.",explanation:"Uranium (U) is element #92."},
    {kind:"number",sym:"Og",name:"Oganesson",z:118,prompt:"What is the atomic number of Oganesson (Og)?",options:["116","115","118","117"],answer:"118",hint:"This noble gas is near #118.",explanation:"Oganesson (Og) is element #118."},
    {kind:"symbol",sym:"Na",name:"Sodium",z:11,prompt:"Which symbol belongs to Sodium?",options:["Cu","Na","Si","Ge"],answer:"Na",hint:"Sodium is a alkali metal.",explanation:"Sodium (Na) is element #11."},
    {kind:"symbol",sym:"K",name:"Potassium",z:19,prompt:"Which symbol belongs to Potassium?",options:["Ho","K","Ir","Re"],answer:"K",hint:"Potassium is a alkali metal.",explanation:"Potassium (K) is element #19."},
    {kind:"symbol",sym:"Fe",name:"Iron",z:26,prompt:"Which symbol belongs to Iron?",options:["As","Cd","Fe","Ca"],answer:"Fe",hint:"Iron is a transition metal.",explanation:"Iron (Fe) is element #26."},
    {kind:"symbol",sym:"Ag",name:"Silver",z:47,prompt:"Which symbol belongs to Silver?",options:["Nd","Ag","Li","Fm"],answer:"Ag",hint:"Silver is a transition metal.",explanation:"Silver (Ag) is element #47."},
    {kind:"symbol",sym:"Au",name:"Gold",z:79,prompt:"Which symbol belongs to Gold?",options:["Ir","Au","Fl","Po"],answer:"Au",hint:"Gold is a transition metal.",explanation:"Gold (Au) is element #79."},
    {kind:"symbol",sym:"Pb",name:"Lead",z:82,prompt:"Which symbol belongs to Lead?",options:["Os","Sb","Pb","Cu"],answer:"Pb",hint:"Lead is a post-transition metal.",explanation:"Lead (Pb) is element #82."},
    {kind:"name",sym:"Cm",name:"Curium",z:96,prompt:"Which element has atomic number 96?",options:["Curium","Sulfur","Americium","Berkelium"],answer:"Curium",hint:"Atomic number 96 is a actinide.",explanation:"Curium (Cm) is element #96."},
    {kind:"name",sym:"Es",name:"Einsteinium",z:99,prompt:"Which element has atomic number 99?",options:["Europium","Einsteinium","Thorium","Uranium"],answer:"Einsteinium",hint:"Atomic number 99 is a actinide.",explanation:"Einsteinium (Es) is element #99."},
  ]},
];


function cloneQuestion(q) {
    return { ...q, options: Array.isArray(q.options) ? q.options.slice() : null };
}
function levelTitle(n) {
    if (n <= 100) return "Level " + n + " - " + (LEVELS[n - 1] ? LEVELS[n - 1].name : "Quiz");
    return "Endless " + n + " - Generated Pack";
}
function getStaticLevel(levelNum) {
    const def = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelNum - 1))];
    return { id: def.id, name: def.name, items: def.items.map(cloneQuestion) };
}
function pickDistractorsDet(pool, el, rnd, get) {
    let src = pool.filter((x) => x[2] !== el[2]);
    if (src.length < 3) src = E.filter((x) => x[2] !== el[2]);
    return shuffle(src, rnd).slice(0, 3).map(get);
}
function generateEndlessLevel(levelNum) {
    const rnd = mulberry32((levelNum * 2654435761) >>> 0);
    const tier = Math.max(0, levelNum - 101);
    const count = Math.min(20, 12 + Math.floor(tier / 10));
    const maxZ = Math.min(118, 36 + tier * 2);
    const pool = E.filter((el) => el[2] <= Math.max(36, maxZ));
    const picks = shuffle(pool, rnd).slice(0, count);
    const kinds = ["find", "name", "symbol", "number"];
    const offset = Math.floor(rnd() * kinds.length);
    const items = picks.map((el, i) => {
        const kind = kinds[(i + offset) % kinds.length];
        const base = {
            kind, sym: el[0], name: el[1], z: el[2],
            prompt: "",
            options: null,
            answer: "",
            hint: "Think about element #" + el[2] + " (" + el[1] + ").",
            explanation: el[1] + " (" + el[0] + ") is element #" + el[2] + ".",
        };
        if (kind === "find") {
            base.prompt = "Tap " + el[1] + " (" + el[0] + ") on the table.";
            base.answer = el[0];
            base.options = null;
            base.hint = "Look around period " + (el[4] <= 7 ? el[4] : (el[4] === 9 ? "6 (lanthanide row)" : "7 (actinide row)")) + ", group " + el[3] + ".";
            return base;
        }
        let answer, opts;
        if (kind === "name") {
            answer = el[1];
            opts = pickDistractorsDet(pool, el, rnd, (x) => x[1]);
            base.prompt = "Which element has atomic number " + el[2] + "?";
        } else if (kind === "symbol") {
            answer = el[0];
            opts = pickDistractorsDet(pool, el, rnd, (x) => x[0]);
            base.prompt = "Which symbol belongs to " + el[1] + "?";
        } else {
            answer = String(el[2]);
            const cand = [];
            for (let d = 1; d <= 18; d++) {
                if (el[2] - d >= 1) cand.push(String(el[2] - d));
                if (el[2] + d <= 118) cand.push(String(el[2] + d));
            }
            opts = shuffle(cand, rnd).slice(0, 3);
            base.prompt = "What is the atomic number of " + el[1] + " (" + el[0] + ")?";
        }
        base.answer = answer;
        base.options = shuffle([answer].concat(opts), rnd);
        return base;
    });
    return { id: levelNum, name: "Endless Pack " + levelNum, items };
}
function getLevelDef(levelNum) {
    const n = Math.max(1, Math.floor(Number(levelNum) || 1));
    if (n <= 100) return getStaticLevel(n);
    return generateEndlessLevel(n);
}

/* =============================================================== */
/* Pure logic (no DOM) - single-player quiz                        */
/* =============================================================== */

/* Deterministic PRNG so a seed always yields the same match. */
function mulberry32(a) {
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffle(arr, rnd = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
function distractors(pool, el, rnd, get) {
    let src = pool.filter((x) => x[2] !== el[2]);
    if (src.length < 3) src = E.filter((x) => x[2] !== el[2]);
    return shuffle(src, rnd).slice(0, 3).map(get);
}

/* Build a playable round list from a level definition.
   Static levels 1-100 come from LEVELS[].items (handcrafted).
   Levels 101+ come from generateEndlessLevel(levelNum) (deterministic). */
function buildMatch(levelNum) {
    const def = getLevelDef(levelNum);
    return def.items.map((q) => {
        const el = BY_SYM[q.sym] || E[0];
        return {
            kind: q.kind,
            sym: el[0],
            name: el[1],
            z: el[2],
            row: el[4],
            fam: el[5],
            prompt: q.prompt,
            options: Array.isArray(q.options) ? q.options.slice() : null,
            answer: q.answer,
            hint: q.hint || "",
            explanation: q.explanation || (el[1] + " (" + el[0] + ") is element #" + el[2] + "."),
        };
    });
}

function generateMatch(levelNum) {
    return buildMatch(levelNum);
}

function judge(q, pick) {
    if (q.kind === "find") return pick === q.answer;
    return q.options[pick] === q.answer;
}
function correctPick(q) {
    return q.kind === "find" ? q.answer : q.options.indexOf(q.answer);
}
function answerText(q) {
    if (q.kind === "find") return q.name + " (" + q.sym + ")";
    if (q.kind === "name") return q.answer;
    if (q.kind === "symbol") return q.answer + " - " + q.name;
    return "#" + q.answer;
}

function initialState() {
    return {
        phase: "menu", // menu | playing | reveal | over
        level: 1,
        levelNum: 1,
        levelName: "",
        seed: 0,
        rounds: [],
        total: 0,
        idx: 0,
        player: { correct: 0, lives: LIVES, answered: 0 },
        last: null,
        reason: null, // "lives" | "rounds"
        cheated: false,
        deadline: 0,
    };
}
function cloneState(s) {
    return {
        ...s,
        player: { ...s.player },
        last: s.last ? { ...s.last } : null,
    };
}
function applyAnswer(s, pick, cheat) {
    const q = s.rounds[s.idx];
    const good = judge(q, pick);
    const p = s.player;
    p.answered += 1;
    if (good) p.correct += 1;
    else p.lives = Math.max(0, p.lives - 1);
    if (cheat) s.cheated = true;
    s.last = { pick, good, skipped: false, timeout: false };
    s.phase = "reveal";
    s.deadline = 0;
    return s;
}

/* Authoritative reducer. Returns the SAME reference when an action is invalid. */
function reduce(state, action) {
    if (!state || !action || typeof action.type !== "string") return state;
    const s = cloneState(state);
    switch (action.type) {
        case "start": {
            if (state.phase !== "menu" && state.phase !== "over") return state;
            const levelNum = Math.max(1, Math.floor(Number(action.levelNum || action.level || state.levelNum || 1)));
            const seed = (Date.now() ^ (levelNum * 0x9e3775b1)) >>> 0;
            const rounds = generateMatch(levelNum);
            Object.assign(s, {
                level: levelNum,
                levelNum,
                levelName: (levelNum <= 100 && LEVELS[levelNum - 1]) ? LEVELS[levelNum - 1].name : ("Endless Pack " + levelNum),
                seed, rounds,
                total: rounds.length,
                idx: 0,
                player: { correct: 0, lives: LIVES, answered: 0 },
                phase: "playing",
                last: null, reason: null,
                cheated: false,
                deadline: Date.now() + TURN_MS,
            });
            return s;
        }
        case "answer": {
            if (state.phase !== "playing" || action.idx !== state.idx) return state;
            const q = state.rounds[state.idx];
            const pick = action.pick;
            if (q.kind === "find") {
                if (typeof pick !== "string" || !SYMS.has(pick)) return state;
            } else if (!Number.isInteger(pick) || pick < 0 || pick >= q.options.length) {
                return state;
            }
            return applyAnswer(s, pick, Boolean(action.cheat));
        }
        case "timeout": {
            if (state.phase !== "playing" || action.idx !== state.idx) return state;
            const p = s.player;
            p.answered += 1;
            p.lives = Math.max(0, p.lives - 1);
            s.last = { pick: null, good: false, skipped: false, timeout: true };
            s.phase = "reveal";
            s.deadline = 0;
            return s;
        }
        case "advance": {
            if (state.phase !== "reveal" || action.idx !== state.idx) return state;
            if (s.player.lives <= 0) {
                s.phase = "over";
                s.reason = "lives";
                return s;
            }
            if (s.idx + 1 >= s.total) {
                s.phase = "over";
                s.reason = "rounds";
                return s;
            }
            s.idx += 1;
            s.phase = "playing";
            s.last = null;
            s.deadline = Date.now() + TURN_MS;
            return s;
        }
        case "menu": {
            if (state.phase !== "over") return state;
            s.phase = "menu";
            return s;
        }
        /* ---- cheats: single-player only ---- */
        case "cheat-life": {
            if (state.phase !== "playing" || state.player.lives >= MAX_LIVES) return state;
            s.player.lives += 1;
            s.cheated = true;
            return s;
        }
        case "cheat-skip": {
            if (state.phase !== "playing") return state;
            s.last = { pick: null, good: false, skipped: true, timeout: false };
            s.phase = "reveal";
            s.deadline = 0;
            s.cheated = true;
            return s;
        }
        case "cheat-solve": {
            if (state.phase !== "playing") return state;
            return applyAnswer(s, correctPick(state.rounds[state.idx]), true);
        }
        case "cheat-mark": {
            if (state.phase === "menu" || state.phase === "over") return state;
            s.cheated = true;
            return s;
        }
        default:
            return state;
    }
}

/* =============================================================== */
/* mount() - UI + input + networking wiring (template contract)     */
/* =============================================================== */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"periodic-quiz"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

    /* Local-only UI state. */
    const ui = {
        cursor: "H",      // table cursor symbol
        reveal: false,    // cheat: highlight answer
        fifty: null,      // cheat: {hide:[i,j]} for MCQ or {row} for find
        qKey: "",         // resets per-question cheats
        help: true,       // show How to play on game entry
        cheats: false,
        pad: coarse,      // virtual D-pad (auto-on for touch devices)
        level: 1,
        savedSeed: -1,
    };
    let paused = false;
    clearLegacyProgress();
    let progress = loadProgress();
    let best = progress.bestScore || 0;
    ui.level = Math.max(1, progress.unlocked || 1);

    /* Named timers can be frozen as one group; their Date.now() due anchors
       are replayed on resume so the clock never jumps past a paused overlay. */
    let frozen = false, frozenAt = 0;
    const timers = new Map(), deferred = new Map();
    const TK = { timeout: "timeout", advance: "advance" };
    let tickI = 0;
    function clearTimer(name) {
        const r = timers.get(name);
        if (r) clearTimeout(r.id);
        timers.delete(name);
        deferred.delete(name);
    }
    function clearAllTimers() {
        for (const r of timers.values()) clearTimeout(r.id);
        timers.clear();
        deferred.clear();
        frozen = false;
    }
    function later(name, ms, fn) {
        clearTimer(name);
        if (frozen) { deferred.set(name, { wait: Math.max(0, ms), fn }); return; }
        const id = setTimeout(() => { timers.delete(name); fn(); }, Math.max(0, ms));
        timers.set(name, { id, due: Date.now() + Math.max(0, ms), fn });
    }
    function freezeTimers() {
        if (frozen) return;
        frozen = true;
        frozenAt = Date.now();
        for (const [name, r] of timers) {
            clearTimeout(r.id);
            deferred.set(name, { wait: Math.max(0, r.due - frozenAt), fn: r.fn });
        }
        timers.clear();
    }
    function thawTimers() {
        if (!frozen) return;
        const away = Date.now() - frozenAt;
        frozen = false;
        if (state && state.phase === "playing") state.deadline += away;
        const queue = [...deferred];
        deferred.clear();
        for (const [name, r] of queue) later(name, r.wait, r.fn);
    }
    function syncOverlayPause() {
        const want = paused || ui.help || ui.cheats;
        if (want && !frozen) freezeTimers();
        else if (!want && frozen) thawTimers();
    }

    const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

    /* ---------------- shell (UI kit) ---------------- */
    const kit = createGameShell(root, {
      prefix: "pq",
      boardClass: "pq-panel",
      category: context.category || META.category,
      hud: { keys: { round: "q" }, values: { q: "—", score: 0 }, hiddenChips: ["lives", "time"] },
      info: [
        { raw: '<span class="gui-chip">LV <b data-hud="lv">1</b></span>' },
        { raw: '<span class="gui-chip">LIVES <b data-hud="lives">3</b></span>' },
        { raw: '<span class="gui-chip">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip pq-clock" data-clock hidden>TIME <b data-hud="time">0s</b><span class="pq-bar"><i data-hud="timerbar"></i></span></span>' },
        { raw: '<span class="gui-chip" data-hud="status">Ready</span>' },
      ],
      controls: [
        { label: "D-pad", icon: "gamepad2", attrs: ' data-act="pad-toggle" data-pad-toggle' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "pq-content", "data-content": "" }, board);
          return {};
        },
      },
      pad: {
        build(padEl, { mk }) {
          mk("div", { class: "pq-padhost", "data-padhost": "" }, padEl);
          return {};
        },
      },
      overlays: {
        menu: {
          title: "Periodic Quiz",
          body: '<div data-el="menuBody"></div>',
        },
        over: {
          title: "Quiz over",
          body: '<div data-el="overBody"></div>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheats: {
          title: "Cheat console",
          closeLabel: "Close", closeAction: "cheats-close",
          paragraphs: ["Cheats are for single-player practice only. Using any cheat marks this run as cheated and disables personal-best saving."],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Reveal answer" },
            { key: "cheat", value: "fifty", label: "50:50" },
            { key: "cheat", value: "life", label: "+1 life" },
            { key: "cheat", value: "skip", label: "Skip question" },
            { key: "cheat", value: "solve", label: "Auto-solve" },
          ],
          note: "Press C to toggle this console, Esc to close.",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: [
              "Answer periodic-table questions before time runs out. You have " + LIVES + " lives; a wrong answer or a " + (TURN_MS / 1000) + "-second timeout costs one. Clear all questions to finish the level and unlock the next campaign level."
            ] },
            { title: "Question types", items: [
              "<b>Find on table</b> - tap the cell matching the given name + symbol.",
              "<b>Name</b> - pick the element with the given atomic number.",
              "<b>Symbol</b> - pick the symbol belonging to the element.",
              "<b>Atomic number</b> - pick the number of the given element.",
            ] },
            { title: "Desktop controls", items: [
              "Mouse: click cells, options and buttons. Hovering a cell shows its info.",
              '<span class="gui-kbd">←</span> <span class="gui-kbd">↑</span> <span class="gui-kbd">→</span> <span class="gui-kbd">↓</span> move the table cursor, <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> picks the cell.',
              '<span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> picks an option · <span class="gui-kbd">←</span>/<span class="gui-kbd">→</span> changes campaign level in menu.',
              '<span class="gui-kbd">Space</span> start / rematch · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">Esc</span> close overlays.',
            ] },
            { title: "Mobile controls", paragraphs: [
              "Tap cells or options directly, or steer the cursor with the on-screen D-pad and confirm with Pick. Toggle the pad with the D-pad button in the HUD. The table scrolls sideways on narrow screens and follows the cursor.",
            ] },
            { title: "Campaign levels", paragraphs: [
              "Levels 1-100 are handcrafted periodic-table question packs stored in this game file. Difficulty rises from common elements and symbols to full-table numbers, symbols, finds, lanthanides, actinides, and superheavy elements.",
              "Clear a level to unlock the next one. After level 100, level 101+ continues as endless deterministic generated packs (seeded by level number) using the same question mechanics.",
            ] },
            { title: "Cheats", paragraphs: [
              "Single-player only: reveal, 50:50, +1 life, skip, and auto-solve. Using any cheat disables personal-best saving for that run.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (sel) => root.querySelector(sel);
    const board = $("[data-board]");
    const content = $("[data-content]");
    const padHost = $("[data-padhost]");
    const statusEl = $('[data-hud="status"]');
    const cheatsBtn = $("[data-cheats]");
    const clockChip = $("[data-clock]");
    const helpOv = $('[data-ov="help"]');
    const cheatOv = $('[data-ov="cheats"]');
    const pauseOv = $('[data-ov="pause"]');
    const menuOv = $('[data-ov="menu"]');
    const overOv = $('[data-ov="over"]');
    const menuBody = $('[data-el="menuBody"]');
    const overBody = $('[data-el="overBody"]');

    /* ---------------- helpers ---------------- */
    const currentQ = () => (state && state.rounds.length ? state.rounds[state.idx] : null);
    const canAnswer = () => Boolean(state && state.phase === "playing");
    const setStatus = (t) => { statusEl.textContent = t; };
    function startAction(levelNum) {
        return { type: "start", levelNum };
    }
    function focusHTML() {
        const el = BY_SYM[ui.cursor] || E[0];
        return "<b>" + el[0] + "</b>" + esc(el[1]) + " · #" + el[2] + " · " + FAM[el[5]][1];
    }
    function updateCursor(scroll) {
        const prev = root.querySelector(".pq-cell.cur");
        if (prev) prev.classList.remove("cur");
        const cell = root.querySelector('.pq-cell[data-sym="' + ui.cursor + '"]');
        if (cell) {
            cell.classList.add("cur");
            if (scroll) cell.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
        const strip = root.querySelector("[data-cursor]");
        if (strip) strip.innerHTML = focusHTML();
    }
    function moveCursor(dx, dy) {
        const cur = BY_SYM[ui.cursor] || E[0];
        let next = null;
        if (dx) {
            const row = E.filter((e) => e[4] === cur[4]).sort((a, b) => a[3] - b[3]);
            const i = row.findIndex((e) => e[0] === cur[0]);
            next = row[(i + dx + row.length) % row.length];
        } else {
            let ri = ROWS.indexOf(cur[4]);
            for (let step = 0; step < ROWS.length; step++) {
                ri = (ri + dy + ROWS.length) % ROWS.length;
                const cand = E.filter((e) => e[4] === ROWS[ri]);
                if (cand.length) {
                    next = cand.reduce((best, e) => (Math.abs(e[3] - cur[3]) < Math.abs(best[3] - cur[3]) ? e : best), cand[0]);
                    break;
                }
            }
        }
        if (next) { ui.cursor = next[0]; updateCursor(true); }
    }

    /* ---------------- render helpers ---------------- */
    function legendHTML() {
        return '<div class="pq-legend">' + Object.keys(FAM).map((k) => '<span><i style="background:' + FAM[k][0] + '"></i>' + FAM[k][1] + "</span>").join("") + "</div>";
    }
    function tableHTML(q) {
        const mine = canAnswer();
        const reveal = state.phase === "reveal";
        const last = state.last;
        const find = q.kind === "find";
        let h = '<div class="pq-tablewrap"><div class="pq-table' + (find && mine ? " live" : "") + '">';
        for (const el of E) {
            const cls = ["pq-cell"];
            if (el[0] === ui.cursor) cls.push("cur");
            if (reveal && find) {
                if (el[0] === q.answer) cls.push("good");
                else if (last && !last.good && last.pick === el[0]) cls.push("bad");
            }
            if (find && mine && ui.reveal && el[0] === q.answer) cls.push("hint");
            if (find && mine && ui.fifty && ui.fifty.row === el[4]) cls.push("scan");
            h += '<button type="button" class="' + cls.join(" ") + '" data-sym="' + el[0] + '" style="grid-column:' + el[3] + ";grid-row:" + el[4] + ";background:" + FAM[el[5]][0] + '" aria-label="' + esc(el[1]) + ", " + el[2] + '"><span class="pq-z">' + el[2] + "</span>" + el[0] + "</button>";
        }
        h += '<div class="pq-ph" style="grid-column:3;grid-row:6">57-71</div>';
        h += '<div class="pq-ph" style="grid-column:3;grid-row:7">89-103</div>';
        h += '<div class="pq-spacer" style="grid-column:1/-1;grid-row:8"></div>';
        return h + "</div></div>";
    }
    function optionsHTML(q) {
        const mine = canAnswer();
        const reveal = state.phase === "reveal";
        const last = state.last;
        return '<div class="pq-opts">' + q.options.map((o, i) => {
            const cls = ["pq-opt"];
            if (mine && ui.fifty && ui.fifty.hide && ui.fifty.hide.includes(i)) cls.push("gone");
            if (mine && ui.reveal && o === q.answer) cls.push("hint");
            if (reveal) {
                if (o === q.answer) cls.push("good");
                else if (last && !last.good && last.pick === i) cls.push("bad");
            }
            return '<button type="button" class="' + cls.join(" ") + '" data-opt="' + i + '"' + (mine ? "" : " disabled") + "><kbd>" + (i + 1) + "</kbd>" + esc(o) + "</button>";
        }).join("") + "</div>";
    }
    function padHTML() {
        const dis = canAnswer() ? "" : " disabled";
        return '<div class="pq-pad">' +
            '<span></span><button type="button" data-dir="0,-1" aria-label="Up"' + dis + ">▲</button><span></span>" +
            '<button type="button" data-dir="-1,0" aria-label="Left"' + dis + '>◀</button><button type="button" class="pq-pick" data-act="pick"' + dis + '>✓ Pick</button><button type="button" data-dir="1,0" aria-label="Right"' + dis + ">▶</button>" +
            '<span></span><button type="button" data-dir="0,1" aria-label="Down"' + dis + ">▼</button><span></span>" +
            "</div>";
    }
    function feedbackHTML(q) {
        const last = state.last;
        if (state.phase === "reveal" && last) {
            const extra = q.explanation ? ' <span style="font-weight:600;color:var(--gui-muted)">' + esc(q.explanation) + '</span>' : '';
            if (last.skipped) return '<div class="pq-fb" aria-live="polite">Skipped - no penalty, no point.' + extra + '</div>';
            if (last.timeout) return '<div class="pq-fb bad" aria-live="polite">Time is up - it was ' + esc(answerText(q)) + '.' + extra + '</div>';
            if (last.good) return '<div class="pq-fb good" aria-live="polite">Correct!' + extra + '</div>';
            return '<div class="pq-fb bad" aria-live="polite">Wrong - it was ' + esc(answerText(q)) + '.' + extra + '</div>';
        }
        if (canAnswer()) {
            const hint = q.kind === "find" ? "Tap a cell, or steer with arrows / D-pad and press Enter." : "Pick an option (keys 1-4).";
            return '<div class="pq-fb" aria-live="polite">' + hint + "</div>";
        }
        return '<div class="pq-fb" aria-live="polite">Ready.</div>';
    }
    function gameHTML() {
        const q = currentQ();
        let h = '<div class="pq-card pq-prompt"><span class="pq-kind">' + KIND_LABEL[q.kind] + '</span><div class="pq-q">' + esc(q.prompt) + "</div></div>";
        h += tableHTML(q);
        h += legendHTML();
        if (q.kind === "find") {
            h += '<div class="pq-strip"><span class="pq-focus" data-cursor>' + focusHTML() + "</span></div>";
        } else {
            h += optionsHTML(q);
        }
        h += feedbackHTML(q);
        return h;
    }
    function menuHTML() {
        const cur = Math.max(1, Math.min(progress.unlocked || 1, 9999));
        ui.level = Math.max(1, Math.min(ui.level || cur, cur));
        const def = getLevelDef(ui.level);
        const total = def.items.length;
        const isEndless = ui.level > 100;
        let h = '<div class="pq-card pq-menu"><h3>Campaign Level</h3><p class="pq-sub">100 handcrafted periodic-table levels, then endless generated packs from level 101+. Each level is a curated question pack with increasing difficulty.</p>';
        h += '<div class="pq-card pq-center" style="margin:10px 0"><div class="pq-kind">' + (isEndless ? 'ENDLESS' : 'CAMPAIGN') + '</div><div class="pq-q" style="margin-top:4px">' + esc(levelTitle(ui.level)) + '</div><div class="pq-sub" style="margin:6px 0 0">' + total + ' questions · ' + (isEndless ? 'Deterministic generated pack' : 'Handcrafted pack') + '</div></div>';
        h += '<div class="pq-row" style="margin-top:0"><button type="button" class="pq-mini" data-act="prev-level"' + (ui.level <= 1 ? ' disabled' : '') + '>Prev</button><button type="button" class="pq-mini" data-act="next-level"' + (ui.level >= cur ? ' disabled' : '') + '>Next</button></div>';
        h += '<ul class="pq-facts"><li>You have ' + LIVES + ' lives - wrong or late answers cost one.</li><li>Clear the level to unlock the next one. Level 100 unlocks endless mode.</li><li>Levels 101+ are deterministic generated packs (seeded by level number).</li></ul>';
        if (progress.bestLevel > 0) h += '<p class="pq-best">Best level cleared: <b>' + progress.bestLevel + '</b> · Best score (no cheats): <b>' + (progress.bestScore || 0) + '</b></p>';
        h += '<div class="pq-row"><button type="button" class="pq-cta" data-act="start">Start level ' + ui.level + '</button><button type="button" class="pq-mini" data-help>How to play</button></div>';
        return h + "</div>";
    }
    function overHTML() {
        const p = state.player;
        const cleared = state.reason === "rounds" && p.lives > 0;
        const title = cleared ? "Level cleared!" : "Out of lives";
        const sub = cleared
            ? "You cleared " + esc(levelTitle(state.levelNum || state.level)) + "."
            : "You ran out of lives on " + esc(levelTitle(state.levelNum || state.level)) + " after " + p.answered + " questions.";
        const acc = p.answered ? Math.round((p.correct / p.answered) * 100) : 0;
        let h = '<div class="pq-card pq-over pq-center"><h3>' + title + '</h3><p class="pq-sub">' + sub + "</p>";
        if (state.cheated) h += '<span class="pq-badge">cheats used - progress not saved</span>';
        h += '<div class="pq-stats"><div class="pq-stat"><b>Your run</b><span>' + p.correct + " correct / " + p.answered + " answered · " + acc + "%</span><span>" + p.lives + " lives left</span></div></div>";
        if (progress.bestLevel > 0) h += '<p class="pq-best">Best level cleared: <b>' + progress.bestLevel + '</b> · Best score (no cheats): <b>' + (progress.bestScore || 0) + '</b></p>';
        h += '<div class="pq-row">';
        if (cleared) h += '<button type="button" class="pq-cta" data-act="next">Next level</button>';
        h += '<button type="button" class="pq-cta' + (cleared ? ' alt' : '') + '" data-act="rematch">Retry level</button><button type="button" class="pq-cta alt" data-act="menu">Level menu</button><button type="button" class="pq-mini" data-help>How to play</button></div>';
        return h + "</div>";
    }
    function updateCheats() {
        if (!ui.cheats || ui.help || paused) return;
        const playing = Boolean(state && state.phase === "playing");
        const mine = canAnswer();
        const rows = [
            { id: "reveal", t: "Reveal answer", d: "Highlight the correct cell / option for this question.", label: ui.reveal ? "On" : "Off", dis: !mine },
            { id: "fifty", t: "50:50", d: "MCQ: hide two wrong options. Find: highlight the right period.", label: ui.fifty ? "Used" : "Use", dis: !mine || Boolean(ui.fifty) },
            { id: "life", t: "+1 life", d: "Add a life, up to " + MAX_LIVES + ".", label: "Use", dis: !playing || state.player.lives >= MAX_LIVES },
            { id: "skip", t: "Skip question", d: "Move on with no penalty and no point.", label: "Use", dis: !mine },
            { id: "solve", t: "Auto-solve", d: "Instantly answer the current question correctly.", label: "Use", dis: !mine },
        ];
        root.querySelectorAll("[data-cheat]").forEach((btn) => {
            const row = rows.find((r) => r.id === btn.dataset.cheat);
            if (!row) return;
            btn.disabled = Boolean(row.dis);
            const em = btn.querySelector("em");
            if (em) em.textContent = row.label;
        });
    }
    function render() {
        if (!state) {
            content.innerHTML = '<div class="pq-card pq-center"><h3>Loading…</h3><p class="pq-sub">Preparing quiz.</p></div>';
            syncUI();
            return;
        }
        const qKey = state.seed + ":" + state.idx;
        if (ui.qKey !== qKey) { ui.qKey = qKey; ui.reveal = false; ui.fifty = null; }
        const menuVisible = state.phase === "menu";
        const overVisible = state.phase === "over";
        menuOv.hidden = !menuVisible || ui.help || ui.cheats || paused;
        overOv.hidden = !overVisible || ui.help || ui.cheats || paused;
        if (menuVisible && menuBody) menuBody.innerHTML = menuHTML();
        if (overVisible && overBody) overBody.innerHTML = overHTML();
        content.innerHTML = (!menuVisible && !overVisible) ? gameHTML() : "";
        const q = currentQ();
        padHost.innerHTML = (!ui.help && !ui.cheats && !paused && q && q.kind === "find" && ui.pad) ? padHTML() : "";
        updateCheats();
        syncUI();
        updateCursor(false);
    }
    function setText(sel, text) {
        const el = $(sel);
        if (el) el.textContent = text;
    }
    function syncUI() {
        const s = state;
        const p = s ? s.player : null;
        const lv = s ? (s.levelNum || s.level) : ui.level;
        setText('[data-hud="lv"]', String(lv || 1));
        setText('[data-hud="q"]', s && s.phase !== "menu" && s.phase !== "over" ? Math.min(s.idx + 1, s.total) + "/" + s.total : "—");
        setText('[data-hud="lives"]', p ? String(p.lives) : String(LIVES));
        setText('[data-hud="best"]', String(progress.bestScore || 0));
        kit.setChip("score", p ? p.correct : 0);
        clockChip.hidden = !s || s.phase !== "playing";
        if (!clockChip.hidden) {
            const remain = Math.max(0, s.deadline - Date.now());
            setText('[data-hud="time"]', Math.ceil(remain / 1000) + "s");
            paintClock(remain);
        }
        if (!s) setStatus("Ready");
        else if (s.phase === "menu") setStatus("Pick a campaign level");
        else if (s.phase === "over") setStatus(s.reason === "rounds" && s.player.lives > 0 ? "Level cleared" : "Try again");
        else if (paused) setStatus("Paused");
        else if (s.phase === "playing") setStatus("Level " + (s.levelNum || s.level) + " - answer the question");
        else setStatus("Check the answer");

        const pbtn = $("[data-pause]");
        if (pbtn) {
            pbtn.hidden = false;
            const plabel = pbtn.querySelector(".gui-btn-label");
            if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
            kit.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
        const padbtn = $("[data-pad-toggle]");
        if (padbtn) {
            padbtn.classList.toggle("on", ui.pad);
            const padlabel = padbtn.querySelector(".gui-btn-label");
            if (padlabel) padlabel.textContent = "D-pad " + (ui.pad ? "on" : "off");
            padbtn.setAttribute("aria-label", "D-pad " + (ui.pad ? "on" : "off"));
        }
        if (cheatsBtn) cheatsBtn.hidden = false;

        helpOv.hidden = !ui.help;
        cheatOv.hidden = !ui.cheats || ui.help || paused;
        pauseOv.hidden = !paused || ui.help || ui.cheats;
        menuOv.hidden = !s || s.phase !== "menu" || ui.help || ui.cheats || paused;
        overOv.hidden = !s || s.phase !== "over" || ui.help || ui.cheats || paused;
        syncOverlayPause();
    }
    function paintClock(remain) {
        const bar = $('[data-hud="timerbar"]');
        if (!bar) return;
        bar.style.width = Math.max(0, Math.min(100, (remain / TURN_MS) * 100)) + "%";
        bar.classList.toggle("low", remain < 8000);
    }
    function toggleHelp(on) {
        ui.help = typeof on === "boolean" ? on : !ui.help;
        if (ui.help) ui.cheats = false;
        render();
    }
    function toggleCheats(on) {
        ui.cheats = typeof on === "boolean" ? on : !ui.cheats;
        if (ui.cheats) ui.help = false;
        render();
    }
    function setPaused(on) {
        if (!state) return;
        paused = typeof on === "boolean" ? on : !paused;
        render();
    }
    function restart() {
        clearAllTimers();
        paused = false;
        ui.help = false;
        ui.cheats = false;
        ui.qKey = "";
        ui.reveal = false;
        ui.fifty = null;
        const levelNum = state ? (state.levelNum || state.level) : ui.level;
        state = initialState();
        applyAction(startAction(levelNum));
    }

    /* ---------------- state flow ---------------- */
    function syncTimers() {
        clearTimer(TK.timeout);
        clearTimer(TK.advance);
        if (!state) return;
        const idx = state.idx;
        if (state.phase === "playing") {
            const remain = Math.max(0, state.deadline - Date.now()) + 250;
            later(TK.timeout, remain, () => applyAction({ type: "timeout", idx }));
        } else if (state.phase === "reveal") {
            const delay = state.last && state.last.good ? 1200 : 1700;
            later(TK.advance, delay, () => applyAction({ type: "advance", idx }));
        }
    }
    function applyAction(action) {
        const next = reduce(state, action);
        if (next === state) return;
        state = next;
        render();
        syncTimers();
        maybeSaveBest();
    }
    function maybeSaveBest() {
        if (!state || state.phase !== "over" || state.cheated) return;
        if (ui.savedSeed === state.seed) return;
        ui.savedSeed = state.seed;
        const score = state.player.correct;
        let changed = false;
        const cleared = state.reason === "rounds" && state.player.lives > 0;
        if (cleared) {
            const lv = state.levelNum || state.level;
            if (lv > (progress.bestLevel || 0)) { progress.bestLevel = lv; changed = true; }
            const nextUnlock = lv + 1;
            if (nextUnlock > (progress.unlocked || 1)) { progress.unlocked = nextUnlock; changed = true; }
        }
        if (score > (progress.bestScore || 0)) { progress.bestScore = score; best = score; changed = true; }
        if (changed) { saveProgress(progress); render(); }
    }

    /* ---------------- inputs ---------------- */
    function submitCell(sym) {
        const q = currentQ();
        if (!canAnswer() || !q || q.kind !== "find") return;
        applyAction({ type: "answer", idx: state.idx, pick: sym, cheat: Boolean(ui.reveal || ui.fifty) });
    }
    function submitOption(i) {
        const q = currentQ();
        if (!canAnswer() || !q || q.kind === "find") return;
        if (ui.fifty && ui.fifty.hide && ui.fifty.hide.includes(i)) return;
        applyAction({ type: "answer", idx: state.idx, pick: i, cheat: Boolean(ui.reveal || ui.fifty) });
    }
    function useCheat(id) {
        if (!state) return;
        const q = currentQ();
        if (id === "reveal") {
            if (!canAnswer()) return;
            ui.reveal = !ui.reveal;
            if (ui.reveal) applyAction({ type: "cheat-mark" });
            else render();
            return;
        }
        if (id === "fifty") {
            if (!canAnswer() || ui.fifty || !q) return;
            if (q.kind === "find") {
                ui.fifty = { row: q.row };
            } else {
                const wrong = q.options.map((o, i) => i).filter((i) => q.options[i] !== q.answer);
                ui.fifty = { hide: shuffle(wrong).slice(0, 2) };
            }
            applyAction({ type: "cheat-mark" });
            return;
        }
        if (id === "life") applyAction({ type: "cheat-life" });
        else if (id === "skip") applyAction({ type: "cheat-skip" });
        else if (id === "solve") applyAction({ type: "cheat-solve" });
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        if (t.closest("[data-restart]")) { restart(); return; }
        if (t.classList && t.classList.contains("gui-ov")) {
            const which = t.dataset.ov;
            if (which === "help") toggleHelp(false);
            else if (which === "cheats") toggleCheats(false);
            else if (which === "pause") setPaused(false);
            return;
        }
        if (ui.help || ui.cheats || paused) return;
        const el = t.closest("[data-act],[data-sym],[data-opt],[data-dir],[data-cheat]");
        if (!el || el.disabled) return;
        if (el.dataset.cheat) { useCheat(el.dataset.cheat); return; }
        if (el.dataset.opt !== undefined) { submitOption(Number(el.dataset.opt)); return; }
        if (el.dataset.sym) { submitCell(el.dataset.sym); return; }
        if (el.dataset.dir) { const d = el.dataset.dir.split(",").map(Number); moveCursor(d[0], d[1]); return; }
        const act = el.dataset.act;
        if (act === "start") applyAction(startAction(ui.level));
        else if (act === "rematch") applyAction(startAction(state ? (state.levelNum || state.level) : ui.level));
        else if (act === "next") {
            const next = Math.max(1, (state ? (state.levelNum || state.level) : ui.level) + 1);
            ui.level = next;
            applyAction(startAction(next));
        }
        else if (act === "menu") applyAction({ type: "menu" });
        else if (act === "pad-toggle") { ui.pad = !ui.pad; render(); }
        else if (act === "pick") submitCell(ui.cursor);
        else if (act === "prev-level") { ui.level = Math.max(1, (ui.level || 1) - 1); render(); }
        else if (act === "next-level") { ui.level = Math.min(progress.unlocked || 1, (ui.level || 1) + 1); render(); }
    }
    function handleOver(event) {
        if (ui.help || ui.cheats || paused) return;
        const t = event.target;
        const c = t && t.closest ? t.closest(".pq-cell") : null;
        if (c && c.dataset.sym && c.dataset.sym !== ui.cursor) {
            ui.cursor = c.dataset.sym;
            updateCursor(false);
        }
    }
    function onKey(e) {
        if (!root.isConnected) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const k = e.key, code = e.code || "";
        const hit = (c, letter) => code === c || k === letter || k === letter.toUpperCase();
        if (hit("KeyH", "h")) { e.preventDefault(); toggleHelp(); return; }
        if (hit("KeyC", "c")) { e.preventDefault(); if (!ui.help) toggleCheats(); return; }
        if (hit("KeyP", "p")) { e.preventDefault(); if (!ui.help) setPaused(); return; }
        if (hit("KeyR", "r")) { e.preventDefault(); if (!ui.help && !ui.cheats) restart(); return; }
        if (ui.help || ui.cheats || paused) {
            if (k === "Escape") {
                e.preventDefault();
                if (ui.help) toggleHelp(false);
                else if (ui.cheats) toggleCheats(false);
                else setPaused(false);
            }
            return;
        }
        if (!state) return;
        if (state.phase === "menu" || state.phase === "over") {
            if (state.phase === "menu" && (k === "ArrowLeft" || k === "ArrowRight")) {
                e.preventDefault();
                const dir = k === "ArrowRight" ? 1 : -1;
                const maxLv = progress.unlocked || 1;
                ui.level = Math.max(1, Math.min(maxLv, (ui.level || 1) + dir));
                render();
                return;
            }
            if (state.phase === "over" && (k === "n" || k === "N")) {
                const cleared = state.reason === "rounds" && state.player.lives > 0;
                if (cleared) { e.preventDefault(); const next = (state.levelNum || state.level) + 1; ui.level = next; applyAction(startAction(next)); return; }
            }
            if (k === " " || k === "Enter") {
                e.preventDefault();
                if (state.phase === "over") {
                    const cleared = state.reason === "rounds" && state.player.lives > 0;
                    const next = cleared ? (state.levelNum || state.level) + 1 : (state.levelNum || state.level);
                    ui.level = next;
                    applyAction(startAction(next));
                } else {
                    applyAction(startAction(ui.level));
                }
            }
            return;
        }
        if (!canAnswer()) return;
        const q = currentQ();
        if (q.kind === "find") {
            const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            if (dirs[k]) { e.preventDefault(); moveCursor(dirs[k][0], dirs[k][1]); return; }
            if (k === "Enter" || k === " ") { e.preventDefault(); submitCell(ui.cursor); }
        } else if (k >= "1" && k <= "4") {
            e.preventDefault();
            submitOption(Number(k) - 1);
        }
    }

    /* lightweight HUD clock repaint */
    tickI = setInterval(() => {
        if (!state || state.phase !== "playing" || frozen || paused || ui.help || ui.cheats) return;
        const remain = Math.max(0, state.deadline - Date.now());
        paintClock(remain);
        setText('[data-hud="time"]', Math.ceil(remain / 1000) + "s");
    }, 250);

    root.addEventListener("click", handleClick);
    root.addEventListener("pointerover", handleOver);
    document.addEventListener("keydown", onKey);

    /* ---------------- boot ---------------- */
    state = initialState();
    render();
    syncTimers();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"periodic-quiz"));
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerover", handleOver);
            document.removeEventListener("keydown", onKey);
            clearAllTimers();
            clearInterval(tickI);
            root.replaceChildren();
        },
    };
}

/* exposed for unit tests / manifest tooling (pure, DOM-free) */
export const __test = { E, FAM, LEVELS, mulberry32, shuffle, generateMatch, generateEndlessLevel, getLevelDef, buildMatch, initialState, reduce, judge, correctPick, answerText, TURN_MS, LIVES, STORAGE_KEY, LEGACY_KEYS };