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
    desc: "A single-player quiz on the full periodic table: find elements, match symbols, names and numbers.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="14" height="14" rx="3"/><rect x="24" y="6" width="14" height="14" rx="3"/><rect x="6" y="24" width="14" height="14" rx="3"/><rect x="24" y="24" width="14" height="14" rx="3"/><path d="M11 13h4M13 11v4M29 13h4M11 31h4m8 0h1m-9 8h1"/></svg>',
    bg: ["#fbcfe8", "#ec4899"],
    bestKey: "periodicQuizBest",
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
const FAMOUS = new Set(["Ag", "Sn", "I", "Au", "Hg", "Pb", "Pt", "W", "U"]);
const LEVELS = [
    { id: 1, name: "Foundations", rounds: 10, desc: "45 familiar elements", filter: (el) => el[2] <= 36 || FAMOUS.has(el[0]) },
    { id: 2, name: "Main table", rounds: 12, desc: "71 elements, periods 1-6", filter: (el) => el[4] <= 6 && el[5] !== "ln" && el[5] !== "ac" },
    { id: 3, name: "Full table", rounds: 14, desc: "All 118 elements", filter: () => true },
];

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

/* Random level generator. Guarantees a solvable match:
   - distinct elements
   - every kind appears (cycled with a random offset)
   - MCQ: 4 unique options, exactly one correct
   - "find": target is always a rendered cell
   - "number": distractors are nearby valid atomic numbers */
function generateMatch(seed, level) {
    const L = LEVELS[level - 1];
    const rnd = mulberry32(seed);
    const pool = E.filter(L.filter);
    const picks = shuffle(pool, rnd).slice(0, L.rounds);
    const offset = Math.floor(rnd() * 4);
    return picks.map((el, i) => {
        const kind = KINDS[(i + offset) % 4];
        const base = { kind, sym: el[0], name: el[1], z: el[2], row: el[4], fam: el[5] };
        if (kind === "find") {
            return { ...base, prompt: "Tap " + el[1] + " (" + el[0] + ") on the table.", options: null, answer: el[0] };
        }
        let answer, opts;
        if (kind === "name") {
            answer = el[1];
            opts = distractors(pool, el, rnd, (x) => x[1]);
        } else if (kind === "symbol") {
            answer = el[0];
            opts = distractors(pool, el, rnd, (x) => x[0]);
        } else {
            answer = String(el[2]);
            const cand = [];
            for (let d = 1; d <= 12; d++) {
                if (el[2] - d >= 1) cand.push(String(el[2] - d));
                if (el[2] + d <= 118) cand.push(String(el[2] + d));
            }
            opts = shuffle(cand, rnd).slice(0, 3);
        }
        const options = shuffle([answer].concat(opts), rnd);
        const prompt =
            kind === "name"
                ? "Which element has atomic number " + el[2] + "?"
                : kind === "symbol"
                    ? "Which symbol belongs to " + el[1] + "?"
                    : "What is the atomic number of " + el[1] + " (" + el[0] + ")?";
        return { ...base, prompt, options, answer };
    });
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
            const level = Math.min(3, Math.max(1, Math.round(action.level || state.level || 1)));
            const seed = Math.floor(Math.random() * 0x7fffffff);
            const rounds = generateMatch(seed, level);
            Object.assign(s, {
                level, seed, rounds,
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
    let best = 0;
    try { best = parseInt(localStorage.getItem(META.bestKey), 10) || 0; } catch (e) { /* private mode */ }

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
          title: "Choose a level",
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
              "Answer periodic-table questions before time runs out. You have " + LIVES + " lives; a wrong answer or a " + (TURN_MS / 1000) + "-second timeout costs one. Clear all questions or get the highest score before you run out of lives.",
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
              '<span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> picks an option · <span class="gui-kbd">1</span>-<span class="gui-kbd">3</span> selects a level in the menu.',
              '<span class="gui-kbd">Space</span> start / rematch · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">Esc</span> close overlays.',
            ] },
            { title: "Mobile controls", paragraphs: [
              "Tap cells or options directly, or steer the cursor with the on-screen D-pad and confirm with Pick. Toggle the pad with the D-pad button in the HUD. The table scrolls sideways on narrow screens and follows the cursor.",
            ] },
            { title: "Levels", paragraphs: [
              "Foundations: 10 questions, 45 familiar elements. Main table: 12 questions, periods 1-6. Full table: 14 questions, all 118 elements. Every match is randomly generated and always solvable: unique options with exactly one correct answer and real table targets.",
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
    function startAction(level) {
        return { type: "start", level };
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
            if (last.skipped) return '<div class="pq-fb" aria-live="polite">Skipped - no penalty, no point.</div>';
            if (last.timeout) return '<div class="pq-fb bad" aria-live="polite">Time is up - it was ' + esc(answerText(q)) + ".</div>";
            if (last.good) return '<div class="pq-fb good" aria-live="polite">Correct!</div>';
            return '<div class="pq-fb bad" aria-live="polite">Wrong - it was ' + esc(answerText(q)) + ".</div>";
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
        let h = '<div class="pq-card pq-menu"><h3>Choose a level</h3><p class="pq-sub">Every run is freshly generated and always solvable: unique options, real table targets, and a fair mix of question types.</p><div class="pq-levels">';
        h += LEVELS.map((L) => '<button type="button" class="pq-level' + (ui.level === L.id ? " sel" : "") + '" data-level="' + L.id + '"><b>' + L.id + ". " + L.name + "</b><span>" + L.rounds + " questions · " + L.desc + "</span></button>").join("");
        h += '</div><ul class="pq-facts"><li>You have ' + LIVES + ' lives - wrong or late answers cost one.</li><li>Answer all questions before running out of lives to finish the run.</li></ul>';
        if (best > 0) h += '<p class="pq-best">Personal best (no cheats): <b>' + best + "</b> correct</p>";
        h += '<div class="pq-row"><button type="button" class="pq-cta" data-act="start">Start quiz</button><button type="button" class="pq-mini" data-help>How to play</button></div>';
        return h + "</div>";
    }
    function overHTML() {
        const p = state.player;
        const cleared = state.reason === "rounds" && p.lives > 0;
        const title = cleared ? "Quiz complete!" : "Out of lives";
        const sub = cleared
            ? "You answered all " + state.total + " questions."
            : "You ran out of lives after " + p.answered + " questions.";
        const acc = p.answered ? Math.round((p.correct / p.answered) * 100) : 0;
        let h = '<div class="pq-card pq-over pq-center"><h3>' + title + '</h3><p class="pq-sub">' + sub + "</p>";
        if (state.cheated) h += '<span class="pq-badge">cheats used - best score not saved</span>';
        h += '<div class="pq-stats"><div class="pq-stat"><b>Your run</b><span>' + p.correct + " correct / " + p.answered + " answered · " + acc + "%</span><span>" + p.lives + " lives left</span></div></div>";
        if (best > 0) h += '<p class="pq-best">Personal best (no cheats): <b>' + best + "</b> correct</p>";
        h += '<div class="pq-row"><button type="button" class="pq-cta" data-act="rematch">Play again</button><button type="button" class="pq-cta alt" data-act="menu">Change level</button><button type="button" class="pq-mini" data-help>How to play</button></div>';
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
        setText('[data-hud="lv"]', s ? String(s.level) : "—");
        setText('[data-hud="q"]', s && s.phase !== "menu" && s.phase !== "over" ? Math.min(s.idx + 1, s.total) + "/" + s.total : "—");
        setText('[data-hud="lives"]', p ? String(p.lives) : String(LIVES));
        setText('[data-hud="best"]', String(best));
        kit.setChip("score", p ? p.correct : 0);
        clockChip.hidden = !s || s.phase !== "playing";
        if (!clockChip.hidden) {
            const remain = Math.max(0, s.deadline - Date.now());
            setText('[data-hud="time"]', Math.ceil(remain / 1000) + "s");
            paintClock(remain);
        }
        if (!s) setStatus("Ready");
        else if (s.phase === "menu") setStatus("Pick a level");
        else if (s.phase === "over") setStatus("Quiz over");
        else if (paused) setStatus("Paused");
        else if (s.phase === "playing") setStatus("Answer the question");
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
        const level = state ? state.level : ui.level;
        state = initialState();
        applyAction(startAction(level));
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
        if (score > best) {
            best = score;
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { /* ignore */ }
            render();
        }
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
        const el = t.closest("[data-act],[data-sym],[data-opt],[data-dir],[data-cheat],[data-level]");
        if (!el || el.disabled) return;
        if (el.dataset.cheat) { useCheat(el.dataset.cheat); return; }
        if (el.dataset.level) { ui.level = Number(el.dataset.level); render(); return; }
        if (el.dataset.opt !== undefined) { submitOption(Number(el.dataset.opt)); return; }
        if (el.dataset.sym) { submitCell(el.dataset.sym); return; }
        if (el.dataset.dir) { const d = el.dataset.dir.split(",").map(Number); moveCursor(d[0], d[1]); return; }
        const act = el.dataset.act;
        if (act === "start") applyAction(startAction(ui.level));
        else if (act === "rematch") applyAction(startAction(state ? state.level : ui.level));
        else if (act === "menu") applyAction({ type: "menu" });
        else if (act === "pad-toggle") { ui.pad = !ui.pad; render(); }
        else if (act === "pick") submitCell(ui.cursor);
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
            if (state.phase === "menu" && k >= "1" && k <= "3") { e.preventDefault(); ui.level = Number(k); render(); return; }
            if (k === " " || k === "Enter") {
                e.preventDefault();
                applyAction(startAction(state.phase === "over" ? state.level : ui.level));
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
export const __test = { E, FAM, LEVELS, mulberry32, shuffle, generateMatch, initialState, reduce, judge, correctPick, answerText, TURN_MS, LIVES };