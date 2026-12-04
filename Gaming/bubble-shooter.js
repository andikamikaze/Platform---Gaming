/* ==== GAME: bubble-shooter.js ==== */
/*
 * Template-compliant module: export META + export mount().
 * Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- bubble shooter (.bub-) ---- */
.bub.game-fill{display:flex;flex-direction:column;gap:10px;min-height:0}
.bub.game-fill>.bub-board[data-board]{position:relative;flex:1 1 auto;min-width:0;min-height:320px;width:min(100%,460px);margin:0 auto;padding:56px 8px 8px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);box-sizing:border-box}
.bub.game-fill>.bub-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
/* Board-top overlay (z-3) and modals (z-4) inside [data-board] */
.bub [data-board] .gui-board-top{z-index:3}
.bub [data-board] .gui-ov{z-index:4}
.bub .bub-svg{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none}
.bub .bub-danger{stroke:var(--gui-amber);stroke-width:1.5;stroke-dasharray:6 5;opacity:.8}
.bub .bub-aim{stroke:var(--gui-ink);stroke-width:2;stroke-linecap:round;stroke-dasharray:4 5;opacity:.7}
.bub .bub-trace{fill:none;stroke:var(--gui-ink);stroke-width:1.6;stroke-linecap:round;stroke-dasharray:2 7;opacity:.45}
.bub .bub-ghost{fill:none;stroke:var(--gui-ink);stroke-width:1.5;stroke-dasharray:4 3;opacity:.75}
.bub .bub-base{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:1.5}
.bub .bub-pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:bub-pop .34s ease-out forwards}
@keyframes bub-pop{0%{opacity:.9;transform:scale(.6)}100%{opacity:0;transform:scale(1.7)}}
.bub .bub-padbtn{min-width:70px;min-height:44px;padding:8px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font-size:11px;font-weight:700;text-transform:uppercase;cursor:pointer}
.bub .bub-padbtn:hover{border-color:var(--gui-accent)}
.bub .bub-padbtn:disabled{opacity:.45;cursor:not-allowed}
.bub .bub-fire{border-color:var(--gui-amber);color:var(--gui-amber)}
`;


export const META = {
    id: "bubble-shooter", // harus sama dengan nama file (tanpa .js)
    name: "Bubble Shooter",
    category: "casual",
    catLabel: "Casual",
    desc: "Match colours, clear the board, and beat your best score in a solo bubble shooter.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="14" r="6"/><circle cx="31" cy="12" r="6"/><circle cx="38" cy="25" r="6"/><circle cx="13" cy="28" r="6"/><circle cx="25" cy="30" r="6"/><path d="M24 44l-5-8h10z"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
    bestKey: "bubbleShooterBest",
};

/* ---------------- constants ---------------- */
const COLS_A = 10, COLS_B = 9, MAX_ROWS = 16, DANGER_ROW = 15;
const DX = 30, DY = 26, OX = 20, OY = 18;
const R = 13.5, NEW_ROW_EVERY = 6, POP_MIN = 3;
const W = 320, H = 470, SHOOTER_Y = 440, SPEED = 540;
const MIN_A = -Math.PI + 0.12, MAX_A = -0.12;
const PALETTE = ["#f87171", "#60a5fa", "#34d399", "#fbbf24", "#a78bfa"];

const colsIn = (row) => (row.off ? COLS_B : COLS_A);
const cellX = (row, c) => OX + c * DX + (row.off ? 15 : 0);
const cellY = (r) => OY + r * DY;
const clampA = (a) => Math.max(MIN_A, Math.min(MAX_A, a));
const cloneRows = (rows) => rows.map((r) => ({ off: r.off, cells: r.cells.slice() }));

/* ---------------- campaign progress + level data ---------------- */
const STORAGE_KEY = "bubbleShooterProgress_v2";
const PROGRESS_SCHEMA = 2;
const CAMPAIGN_LEVELS = 100;

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0 };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
            bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        };
    } catch (_) {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (_) { /* storage unavailable */ }
}

function mulberry32(a) {
    return function () {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const CHAR_COLOR = { R: 0, B: 1, G: 2, Y: 3, P: 4 };
const COLOR_CHARS = ["R", "B", "G", "Y", "P"];

const LEVELS = [
  { id: 1, name: "Prism", map: ["RBGYPRBGYR", "RBGYPRBGY", "RBGYPRBGYR", "RBGYPRBGY", "RBGYPRBGYR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 2, name: "Columns", map: ["RBGYRBGYRB", "BGYRBGYRB", "GYRBGYRBRB", "YRBGYRBRB", "RBGYRBRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 3, name: "Bloom", map: ["RGRGRGRGRG", "GRGRGRGRG", "BYBYBYBYBY", "YBYBYBYBY", "RGRGRGRGRG"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 4, name: "Sunrise", map: ["RRBBGGYYPP", "RRBBGGYYP", "RRBBGGYYPP", "RRBBGGYYP", "RRBBGGYYPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 5, name: "Lagoon", map: ["RBGYPRBGYP", "BGYPRBGYP", "GYPRBGYPRB", "YPRBGYPRB", "PRBGYPRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 6, name: "Candy Bars", map: ["RPYGBRBGYP", "PYGBRBGYP", "RPYGBRBGYP", "PYGBRBGYP", "RPYGBRBGYP", "PYGBRBGYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 7, name: "Chevron", map: [".RBBGGYYP.", "BBGGYYPPR", "RRBBGGYYPP", "BBGGYYPPR", "RRBBGGYYPP", "BBGGYYPPR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 8, name: "Orchard", map: ["RBBGGYYPPR", "RBBGGYYPP", "BBGGYYPPRR", "BBGGYYPPR", "BGGYYPPRRB", "BGGYYPPRR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 9, name: "Harbor", map: ["RRBBGGYYPP", "BBGGYYPPR", "GGYYPPRRBB", "YYPPRRBBG", "PPRRBBGGYY", "RRBBGGYYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 10, name: "Gateway", map: [".BGYPRBGY.", "YPRBGYPRB", "BGYPRBGYPR", "PRBGYPRBG", "GYPRBGYPRB", "RBGYPRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 11, name: "Ripple", map: ["PYGBRRBGYP", "PYGBRBGYP", "RPYGBBGYPR", "RPYGBGYPR", "BRPYGGYPRB", "BRPYGYPRB"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 12, name: "Trellis", map: ["RBGYPPYGBR", "BGYPRYGBR", "GYPRBGBRPY", "YPRBGBRPY", "PRBGYRPYGB", "RBGYPPYGB"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 13, name: "Basket", map: ["RRRBBGGYYP", "RBBGGYYPR", "BGGYYPRRRB", "GYYPRRRBB", "YPRRRBBGGY", "RRRBBGGYY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 14, name: "Beacon", map: ["RBGRBGYPYP", "GRBGYPYPR", "GRBGYPYPRB", "YPYPRBGRB", "BGYPYPRBGR", "RBGRBGYPY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 15, name: "Mosaic", map: ["RBGYPRBGYP", "RBGYPRBGY", "BGYPRBGYPR", "BGYPRBGYP", "GYPRBGYPRB", "GYPRBGYPR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 16, name: "Zigzag", map: ["RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 17, name: "Lattice", map: [".BGYPPYGB.", "BGYPPYGBR", "GYPPYGBRRB", "YPPYGBRRB", "PPYGBRRBGY", "PYGBRRBGY", "YGBRRBGYPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 18, name: "Petals", map: ["RRBGGYPPYB", "GGYPPYBRR", "PPYBRRBGGY", "BRRBGGYPP", "BGGYPPYBRR", "YPPYBRRBG", "YBRRBGGYPP"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 19, name: "Crown", map: ["RRBBGGYYPP", "BBGGYYPPR", "GGYYPPRRBB", "YYPPRRBBG", "PPRRBBGGYY", "RRBBGGYYP", "BBGGYYPPRR"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 20, name: "Pinwheel", map: [".BPPBRBPP.", "BGRRGBGRR", "GYBBYGYBBY", "YPGGPYPGG", "PRYYRPRYYR", "RBPPBRBPP", "BGRRGBGRRG"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 21, name: "Dunes", map: ["YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 22, name: "Quilt", map: ["YRBGYRBGYR", "RBGYRBGYR", "BGYRBGYRYR", "GYRBGYRYR", "YRBGYRYRBG", "RBGYRYRBG", "BGYRYRBGYR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 23, name: "Temple", map: ["YBYBYBYBYB", "BYBYBYBYB", "RGRGRGRGRG", "GRGRGRGRG", "YBYBYBYBYB", "BYBYBYBYB", "RGRGRGRGRG"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 24, name: "Cascade", map: ["YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 25, name: "Orbit", map: ["YRBGPYRBGP", "RBGPYRBGP", "BGPYRBGPYR", "GPYRBGPYR", "PYRBGPYRBG", "YRBGPYRBG", "RBGPYRBGPY"], target: {"type":"score","value":2750}, moveLimit: 50, newRowEvery: 6 },
  { id: 26, name: "Ember", map: ["YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 27, name: "Frost", map: [".YRRBBGGP.", "RRBBGGPPY", "YYRRBBGGPP", "RRBBGGPPY", "YYRRBBGGPP", "RRBBGGPPY", "YYRRBBGGPP"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 28, name: "Garden", map: ["YRRBBGGPPY", "YRRBBGGPP", "RRBBGGPPYY", "RRBBGGPPY", "RBBGGPPYYR", "RBBGGPPYY", "BBGGPPYYRR"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 29, name: "Delta", map: ["YYRRBBGGPP", "RRBBGGPPY", "BBGGPPYYRR", "GGPPYYRRB", "PPYYRRBBGG", "YYRRBBGGP", "RRBBGGPPYY"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 30, name: "Pyramid", map: [".RBGPYRBG.", "GPYR.GPYR", "RBGPYRBGPY", "PYRBGPYRB", "BGPYRBGPYR", "YRBGPYRBG", "GPYRBGPYRB"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 31, name: "Lantern", map: ["PGBRYYRBGP", "PGBRYRBGP", "YPGBRRBGPY", "YPGBRBGPY", "RYPGBBGPYR", "RYPGBGPYR", "BRYPGGPYRB"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 32, name: "Coral", map: ["YRBGPPGBRY", "RBGPYGBRY", "BGPYRBRYPG", "GPYRBRYPG", "PYRBGYPGBR", "YRBGPPGBR", "RBGPYGBRYP"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 33, name: "Aurora", map: ["YYYRRBBGGP", "YRRBBGGPY", "RBBGGPYYYR", "BGGPYYYRR", "GPYYYRRBBG", "YYYRRBBGG", "YRRBBGGPYY"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 34, name: "Ribbons", map: ["YRBYRBGPGP", "BYRBGPGPY", "BYRBGPGPYR", "GPGPYRBYR", "RBGPGPYRBY", "YRBYRBGPG", "GPGPYRBYRB"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 35, name: "Citadel", map: ["YRBGPYRBGP", "YRBG.YRBG", "RBGPYRBGPY", "RBGPYRBGP", "BGPYRBGPYR", "BGPYRBGPY", "GPYRBGPYRB"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 36, name: "Meadow", map: ["YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 37, name: "Comet", map: [".RBGPPGBR.", "RBGPPGBRY", "BGPPGBRYYR", "GPPGBRYYR", "PPGBRYYRBG", "PGBRYYRBG", "GBRYYRBGPP", "BRYYRBGPP"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 38, name: "Tapestry", map: ["YYRBBGPPGR", "BBGPPGRYY", "PPGRYYRBBG", "RYYRBBGPP", "RBBGPPGRYY", "GPPGRYYRB", "GRYYRBBGPP", "YRBBGPPGR"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 39, name: "Harlequin", map: ["YYRRBBGGPP", "RRBBGGPPY", "BBGGPPYYRR", "GGPPYYRRB", "PPYYRRBBGG", "YYRRBBGGP", "RRBBGGPPYY", "BBGGPPYYR"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 40, name: "Summit", map: [".RPPRYRPP.", "RBYY.RBYY", "BGRRGBGRRG", "GPBBPGPBB", "PYGGYPYGGY", "YRPPRYRPP", "RBYYBRBYYB", "BGRRGBGRR"], target: {"type":"clear"}, moveLimit: 46, newRowEvery: 6 },
  { id: 41, name: "Terrace", map: ["GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 42, name: "Vortex", map: ["GYRBGYRBGY", "YRBGYRBGY", "RBGYRBGYGY", "BGYRBGYGY", "GYRBGYGYRB", "YRBGYGYRB", "RBGYGYRBGY", "BGYGYRBGY"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 43, name: "Canopy", map: ["GRGRGRGRGR", "RGRGRGRGR", "YBYBYBYBYB", "BYBYBYBYB", "GRGRGRGRGR", "RGRGRGRGR", "YBYBYBYBYB", "BYBYBYBYB"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 44, name: "Marina", map: ["GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 45, name: "Saffron", map: ["GYRBPGYRBP", "YRBP.YRBP", "RBPGYRBPGY", "BPGYRBPGY", "PGYRBPGYRB", "GYRBPGYRB", "YRBPGYRBPG", "RBPGYRBPG"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 46, name: "Glacier", map: ["GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 47, name: "Bamboo", map: [".GYYRRBBP.", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 48, name: "Mirage", map: ["GYYRRBBPPG", "GYYRRBBPP", "YYRRBBPPGG", "YYRRBBPPG", "YRRBBPPGGY", "YRRBBPPGG", "RRBBPPGGYY", "RRBBPPGGY"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 49, name: "Pagoda", map: ["GGYYRRBBPP", "YYRRBBPPG", "RRBBPPGGYY", "BBPPGGYYR", "PPGGYYRRBB", "GGYYRRBBP", "YYRRBBPPGG", "RRBBPPGGY"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 50, name: "Fortress", map: [".YRBPGYRB.", "BPGY.BPGY", "YRBPGYRBPG", "PGYRBPGYR", "RBPGYRBPGY", "GYRBPGYRB", "BPGYRBPGYR", "YRBPGYRBP"], target: {"type":"score","value":3500}, moveLimit: 42, newRowEvery: 6 },
  { id: 51, name: "Nebula", map: ["PBRYGGYRBP", "PBRYGYRBP", "GPBRYYRBPG", "GPBRYRBPG", "YGPBRRBPGY", "YGPBRBPGY", "RYGPBBPGYR", "RYGPBPGYR"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 52, name: "Wreath", map: ["GYRBPPBRYG", "YRBPGBRYG", "RBPGYRYGPB", "BPGYRYGPB", "PGYRBGPBRY", "GYRBPPBRY", "YRBPGBRYGP", "RBPGYRYGP"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 53, name: "Sunburst", map: ["GGGYYRRBBP", "GYYRRBBPG", "YRRBBPGGGY", "RBBPGGGYY", "BPGGGYYRRB", "GGGYYRRBB", "GYYRRBBPGG", "YRRBBPGGG"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 54, name: "Cavern", map: ["GYRGYRBPBP", "RGYRBPBPG", "RGYRBPBPGY", "BPBPGYRGY", "YRBPBPGYRG", "GYRGYRBPB", "BPBPGYRGYR", "YRBPBPGYR"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 55, name: "Plaza", map: ["GYRBPGYRBP", "GYRB.GYRB", "YRBPGYRBPG", "YRBPGYRBP", "RBPGYRBPGY", "RBPGYRBPG", "BPGYRBPGYR", "BPGYRBPGY"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 56, name: "Grove", map: ["GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 57, name: "Monsoon", map: [".YRBPPBRY.", "YRBPPBRYG", "RBPPBRYGGY", "BPPBRYGGY", "PPBRYGGYRB", "PBRYGGYRB", "BRYGGYRBPP", "RYGGYRBPP", "YGGYRBPPBR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 58, name: "Bastion", map: ["GGYRRBPPBY", "RRBPPBYGG", "PPBYGGYRRB", "YGGYRRBPP", "YRRBPPBYGG", "BPPBYGGYR", "BYGGYRRBPP", "GYRRBPPBY", "RBPPBYGGYR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 59, name: "Spire", map: ["GGYYRRBBPP", "YYRRBBPPG", "RRBBPPGGYY", "BBPPGGYYR", "PPGGYYRRBB", "GGYYRRBBP", "YYRRBBPPGG", "RRBBPPGGY", "BBPPGGYYRR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 60, name: "Horizon", map: [".YPPYGYPP.", "YRGG.YRGG", "RBYYBRBYYB", "BPRRPBPRR", "PGBBGPGBBG", "GYPPYGYPP", "YRGGRYRGGR", "RBYYBRBYY", "B.RRPBPR.P"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 6 },
  { id: 61, name: "Lagoon II", map: ["BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 62, name: "Prism II", map: ["BGYRBGYRBG", "GYRBGYRBG", "YRBGYRBGBG", "RBGYRBGBG", "BGYRBGBGYR", "GYRBGBGYR", "YRBGBGYRBG", "RBGBGYRBG", "BGBGYRBGYR"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 63, name: "Chevron II", map: ["BYBYBYBYBY", "YBYBYBYBY", "GRGRGRGRGR", "RGRGRGRGR", "BYBYBYBYBY", "YBYBYBYBY", "GRGRGRGRGR", "RGRGRGRGR", "BYBYBYBYBY"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 64, name: "Orchard II", map: ["BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "B.GGYYRR.P"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 65, name: "Harbor II", map: ["BGYRPBGYRP", "GYRP.GYRP", "YRPBGYRPBG", "RPBGYRPBG", "PBGYRPBGYR", "BGYRPBGYR", "GYRPBGYRPB", "YRPBGYRPB", "RPBGYRPBGY"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 66, name: "Mosaic II", map: ["BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 67, name: "Pinwheel II", map: [".BGGYYRRP.", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 68, name: "Cascade II", map: ["BGGYYRRPPB", "BGGYYRRPP", "GGYYRRPPBB", "GGYYRRPPB", "GYYRRPPBBG", "GYYRRPPBB", "YYRRPPBBGG", "YYRRPPBBG", "Y.RPPBBG.Y"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 69, name: "Aurora II", map: ["BBGGYYRRPP", "GGYYRRPPB", "YYRRPPBBGG", "RRPPBBGGY", "PPBBGGYYRR", "BBGGYYRRP", "GGYYRRPPBB", "YYRRPPBBG", "RRPPBBGGYY"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 70, name: "Citadel II", map: [".GYRPBGYR.", "RPBG.RPBG", "GYRPBGYRPB", "PBGYRPBGY", "YRPBGYRPBG", "BGYRPBGYR", "RPBGYRPBGY", "GYRPBGYRP", "PBGYRPBGYR"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 71, name: "Comet II", map: ["PRYGBBGYRP", "PRYGBGYRP", "BPRYGGYRPB", "BPRYGYRPB", "GBPRYYRPBG", "GBPRYRPBG", "YGBPRRPBGY", "YGBPRPBGY", "RYGBPPBGYR"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 72, name: "Terrace II", map: ["BGYRPPRYGB", "GYRPBRYGB", "YRPBGYGBPR", "RPBGYGBPR", "PBGYRBPRYG", "BGYRPPRYG", "GYRPBRYGBP", "YRPBGYGBP", "R.BGYGBP.Y"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 73, name: "Canopy II", map: ["BBBGGYYRRP", "BGGYYRRPB", "GYYRRPBBBG", "YRRPBBBGG", "RPBBBGGYYR", "BBBGGYYRR", "BGGYYRRPBB", "GYYRRPBBB", "YRRPBBBGGY"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 74, name: "Marina II", map: ["BGYBGYRPRP", "YBGYRPRPB", "YBGYRPRPBG", "RPRPBGYBG", "GYRPRPBGYB", "BGYBGYRPR", "RPRPBGYBGY", "GYRPRPBGY", "RPBGYBGYRP"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 75, name: "Glacier II", map: ["BGYRPBGYRP", "BGYR.BGYR", "GYRPBGYRPB", "GYRPBGYRP", "YRPBGYRPBG", "YRPBGYRPB", "RPBGYRPBGY", "RPBGYRPBG", "PBGYRPBGYR"], target: {"type":"score","value":4250}, moveLimit: 37, newRowEvery: 5 },
  { id: 76, name: "Pagoda II", map: ["BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "Y.PBGYR.B"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 77, name: "Nebula II", map: [".GYRPPRYG.", "GYRPPRYGB", "YRPPRYGBBG", "RPPRYGBBG", "PPRYGBBGYR", "PRYGBBGYR", "RYGBBGYRPP", "YGBBGYRPP", "GBBGYRPPRY", "BBGYRPPRY"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 78, name: "Sunburst II", map: ["BBGYYRPPRG", "YYRPPRGBB", "PPRGBBGYYR", "GBBGYYRPP", "GYYRPPRGBB", "RPPRGBBGY", "RGBBGYYRPP", "BGYYRPPRG", "YRPPRGBBGY", "PRGBBGYYR"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 79, name: "Bastion II", map: ["BBGGYYRRPP", "GGYYRRPPB", "YYRRPPBBGG", "RRPPBBGGY", "PPBBGGYYRR", "BBGGYYRRP", "GGYYRRPPBB", "YYRRPPBBG", "RRPPBBGGYY", "PPBBGGYYR"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 80, name: "Spire II", map: [".GPPGBGPP.", "GYBB.GYBB", "YRGGRYRGGR", "RPYYPRPYY", "PBRRBPBRRB", "BGPPGBGPP", "GYBBYGYBBY", "YRGGRYRGG", "RPYYPRPYYP", "P.RRBPB.R"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 81, name: "Grand Prism", map: ["PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 82, name: "Grand Mosaic", map: ["PBRYPBRYPB", "BRYPBRYPB", "RYPBRYPBPB", "YPBRYPBPB", "PBRYPBPBRY", "BRYPBPBRY", "RYPBPBRYPB", "YPBPBRYPB", "PBPBRYPBRY", "BPBRYPBRY"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 83, name: "Grand Cascade", map: ["PRPRPRPRPR", "RPRPRPRPR", "BYBYBYBYBY", "YBYBYBYBY", "PRPRPRPRPR", "RPRPRPRPR", "BYBYBYBYBY", "YBYBYBYBY", "PRPRPRPRPR", "RPRPRPRPR"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 84, name: "Grand Aurora", map: ["PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "P.BBRRY.G"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 85, name: "Grand Citadel", map: ["PBRYGPBRYG", "BRYG.BRYG", "RYGPBRYGPB", "YGPBRYGPB", "GPBRYGPBRY", "PBRYGPBRY", "BRYGPBRYGP", "RYGPBRYGP", "YGPBRYGPBR", "GPBRYGPBR"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 86, name: "Grand Canopy", map: ["PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 87, name: "Grand Glacier", map: [".PBBRRYYG.", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 88, name: "Grand Nebula", map: ["PBBRRYYGGP", "PBBRRYYGG", "BBRRYYGGPP", "BBRRYYGGP", "BRRYYGGPPB", "BRRYYGGPP", "RRYYGGPPBB", "RRYYGGPPB", "RYYGGPPBBR", "R.YGGPP.B"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 89, name: "Grand Bastion", map: ["PPBBRRYYGG", "BBRRYYGGP", "RRYYGGPPBB", "YYGGPPBBR", "GGPPBBRRYY", "PPBBRRYYG", "BBRRYYGGPP", "RRYYGGPPB", "YYGGPPBBRR", "GGPPBBRRY"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 90, name: "Grand Spire", map: [".BRYGPBRY.", "YGPB.YGPB", "BRYGPBRYGP", "GPBRYGPBR", "RYGPBRYGPB", "PBRYGPBRY", "YGPBRYGPBR", "BRYGPBRYG", "GPBRYGPBRY", "RYGPBRYGP"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 91, name: "Master Bloom", map: ["GYRBPPBRYG", "GYRBPBRYG", "PGYRBBRYGP", "PGYRBRYGP", "BPGYRRYGPB", "BPGYRYGPB", "RBPGYYGPBR", "RBPGYGPBR", "YRBPGGPBRY", "YRBPGPBRY"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 92, name: "Master Chevron", map: ["PBRYGGYRBP", "BRYGPYRBP", "RYGPBRBPGY", "YGPBRBPGY", "GPBRYPGYRB", "PBRYGGYRB", "BRYGPYRBPG", "RYGPBRBPG", "YGPBRBPGYR", "G.BRYPG.R"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 93, name: "Master Lattice", map: ["PPPBBRRYYG", "PBBRRYYGP", "BRRYYGPPPB", "RYYGPPPBB", "YGPPPBBRRY", "PPPBBRRYY", "PBBRRYYGPP", "BRRYYGPPP", "RYYGPPPBBR", "YGPPPBBRR"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 94, name: "Master Orbit", map: ["PBRPBRYGYG", "RPBRYGYGP", "RPBRYGYGPB", "YGYGPBRPB", "BRYGYGPBRP", "PBRPBRYGY", "YGYGPBRPBR", "BRYGYGPBR", "YGPBRPBRYG", "YGPBRPBRY"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 95, name: "Master Summit", map: ["PBRYGPBRYG", "PBRY.PBRY", "BRYGPBRYGP", "BRYGPBRYG", "RYGPBRYGPB", "RYGPBRYGP", "YGPBRYGPBR", "YGPBRYGPB", "GPBRYGPBRY", "GPBRYGPBR"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 96, name: "Master Vortex", map: ["PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "P.RYGPBR.G"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 97, name: "Master Grove", map: [".BRYGGYRB.", "BRYGGYRBP", "RYGGYRBPPB", "YGGYRBPPB", "GGYRBPPBRY", "GYRBPPBRY", "YRBPPBRYGG", "RBPPBRYGG", "BPPBRYGGYR", "PPBRYGGYR", "PBRYGGYRBP"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 98, name: "Master Horizon", map: ["PPBRRYGGYB", "RRYGGYBPP", "GGYBPPBRRY", "BPPBRRYGG", "BRRYGGYBPP", "YGGYBPPBR", "YBPPBRRYGG", "PBRRYGGYB", "RYGGYBPPBR", "GYBPPBRRY", "PPBRRYGGYB"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 99, name: "Master Temple", map: ["PPBBRRYYGG", "BBRRYYGGP", "RRYYGGPPBB", "YYGGPPBBR", "GGPPBBRRYY", "PPBBRRYYG", "BBRRYYGGPP", "RRYYGGPPB", "YYGGPPBBRR", "GGPPBBRRY", "PPBBRRYYGG"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 100, name: "Finale", map: [".BGGBPBGG.", "BRPP.BRPP", "RYBBYRYBBY", "YGRRGYGRR", "GPYYPGPYYP", "PBGGBPBGG", "BRPPRBRPPR", "RYBBYRYBB", "YGRRGYGRRG", "GPYYPGPYY", "P.GGBPBG.B"], target: {"type":"clear"}, moveLimit: 30, newRowEvery: 5 }
];

function buildLevel(levelDef) {
    return levelDef.map.map((s, r) => ({
        off: r % 2,
        cells: Array.from(s, (ch) => (ch === "." ? null : CHAR_COLOR[ch])),
    }));
}

function generateEndlessLevel(n) {
    // Deterministic endless layout for 101+. Static 1-100 remain handcrafted above.
    const tier = Math.max(1, n - CAMPAIGN_LEVELS);
    const rng = mulberry32(9000 + n * 97);
    const rows = Math.min(12, 9 + Math.floor(tier / 20));
    const newRowEvery = Math.max(4, 5 - Math.floor(tier / 60));
    const moveLimit = Math.max(24, 34 - Math.floor(tier / 8));
    const palettes = [["R","B","G","Y","P"],["Y","R","B","G","P"],["G","Y","R","B","P"],["B","G","Y","R","P"],["P","B","R","Y","G"]];
    const pal = palettes[(n - 1) % palettes.length];
    const namesA = ["Endless Orbit","Endless Drift","Endless Surge","Endless Bloom","Endless Spire","Endless Rift","Endless Nova","Endless Tide"];
    const name = namesA[(n - 1) % namesA.length] + " " + n;
    const pattern = Math.floor(rng() * 5);
    const map = [];
    for (let r = 0; r < rows; r++) {
        const off = r % 2;
        const cols = off ? COLS_B : COLS_A;
        let row = "";
        for (let c = 0; c < cols; c++) {
            let ch;
            if (pattern === 0) ch = pal[(c + r) % 5];
            else if (pattern === 1) ch = pal[(c + Math.floor(r / 2)) % 5];
            else if (pattern === 2) ch = pal[((r % 2 === 0 ? c : c + 2) + r) % 5];
            else if (pattern === 3) ch = pal[(Math.floor(c / 2) + r) % 5];
            else ch = pal[(c * 2 + r) % 5];
            if (r === 0 && (c === 0 || c === cols - 1) && rng() < 0.35) ch = ".";
            if (r === 1 && c === Math.floor(cols / 2) && rng() < 0.25) ch = ".";
            row += ch;
        }
        map.push(row);
    }
    const target = (tier % 15 === 0)
        ? { type: "score", value: 3200 + tier * 20 }
        : { type: "clear" };
    return { id: n, name, map, target, moveLimit, newRowEvery, endless: true };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(Number(n) || 1));
    if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
    return generateEndlessLevel(num);
}

/* ---------------- pure grid rules ---------------- */
function neighbors(rows, r, c) {
    const out = [[r, c - 1], [r, c + 1]];
    if (rows[r].off === 0) {
        out.push([r - 1, c - 1], [r - 1, c], [r + 1, c - 1], [r + 1, c]);
    } else {
        out.push([r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]);
    }
    return out.filter(
        ([rr, cc]) => rr >= 0 && rr < rows.length && cc >= 0 && cc < colsIn(rows[rr]),
    );
}
function findCluster(rows, r0, c0) {
    const color = rows[r0].cells[c0];
    if (color === null || color === undefined) return [];
    const seen = new Set([r0 + ":" + c0]);
    const out = [[r0, c0]];
    const stack = [[r0, c0]];
    while (stack.length) {
        const cur = stack.pop();
        for (const nb of neighbors(rows, cur[0], cur[1])) {
            const key = nb[0] + ":" + nb[1];
            if (seen.has(key)) continue;
            if (rows[nb[0]].cells[nb[1]] === color) {
                seen.add(key);
                out.push(nb);
                stack.push(nb);
            }
        }
    }
    return out;
}
function findFloating(rows) {
    const seen = new Set();
    const stack = [];
    if (rows.length) {
        for (let c = 0; c < colsIn(rows[0]); c++) {
            if (rows[0].cells[c] !== null) {
                seen.add("0:" + c);
                stack.push([0, c]);
            }
        }
    }
    while (stack.length) {
        const cur = stack.pop();
        for (const nb of neighbors(rows, cur[0], cur[1])) {
            const key = nb[0] + ":" + nb[1];
            if (seen.has(key)) continue;
            if (rows[nb[0]].cells[nb[1]] !== null) {
                seen.add(key);
                stack.push(nb);
            }
        }
    }
    const floating = [];
    for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < colsIn(rows[r]); c++) {
            if (rows[r].cells[c] !== null && !seen.has(r + ":" + c)) floating.push([r, c]);
        }
    }
    return floating;
}
/* Baris virtual di bawah tumpukan, agar tembakan bisa mendarat
   walau semua baris yang ada masih penuh (kondisi grid awal). */
function rowAt(rows, r) {
    if (r < rows.length) return rows[r];
    const off = rows.length ? rows[rows.length - 1].off ^ 1 : 0;
    return { off, cells: new Array(off ? COLS_B : COLS_A).fill(null) };
}
function ensureRow(rows, r) {
    while (rows.length <= r) {
        const off = rows.length ? rows[rows.length - 1].off ^ 1 : 0;
        rows.push({ off, cells: new Array(off ? COLS_B : COLS_A).fill(null) });
    }
}
function isSupported(rows, r, c) {
    if (r === 0) return true;
    const row = rowAt(rows, r);
    const up = row.off === 0 ? [[r - 1, c - 1], [r - 1, c]] : [[r - 1, c], [r - 1, c + 1]];
    for (const [rr, cc] of up) {
        if (rr >= 0 && rr < rows.length) {
            const u = rows[rr];
            if (cc >= 0 && cc < colsIn(u) && u.cells[cc] !== null) return true;
        }
    }
    if (c > 0 && row.cells[c - 1] !== null) return true;
    if (c < colsIn(row) - 1 && row.cells[c + 1] !== null) return true;
    return false;
}
function nearestCell(rows, x, y) {
    let best = null, bd = Infinity;
    const limit = Math.min(MAX_ROWS, rows.length + 1);
    for (let r = 0; r < limit; r++) {
        const row = rowAt(rows, r);
        for (let c = 0; c < colsIn(row); c++) {
            if (row.cells[c] !== null || !isSupported(rows, r, c)) continue;
            const dx = cellX(row, c) - x, dy = cellY(r) - y;
            const d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = [r, c]; }
        }
    }
    return best;
}
function dangerBubbles(rows) {
    const out = [];
    for (let r = DANGER_ROW; r < rows.length; r++) {
        for (let c = 0; c < colsIn(rows[r]); c++) {
            if (rows[r].cells[c] !== null) out.push([r, c]);
        }
    }
    return out;
}
const gridEmpty = (rows) => rows.every((row) => row.cells.every((v) => v === null));
function colorsPresent(rows) {
    const set = new Set();
    rows.forEach((row) => row.cells.forEach((v) => { if (v !== null) set.add(v); }));
    return Array.from(set);
}

/* ---------------- deterministic shot physics ---------------- */
function simulateShot(rows, angle) {
    let x = W / 2, y = SHOOTER_Y - 16;
    let vx = Math.cos(angle) * SPEED, vy = Math.sin(angle) * SPEED;
    const path = [[x, y]];
    const dt = 1 / 120, lim = (2 * R - 2) * (2 * R - 2);
    for (let i = 0; i < 1600; i++) {
        x += vx * dt;
        y += vy * dt;
        if (x < OX + R) { x = OX + R; vx = Math.abs(vx); }
        if (x > W - OX - R + 10) { x = W - OX - R + 10; vx = -Math.abs(vx); }
        let hit = y <= OY + R;
        if (!hit) {
            outer: for (let r = 0; r < rows.length; r++) {
                const row = rows[r];
                for (let c = 0; c < colsIn(row); c++) {
                    if (row.cells[c] === null) continue;
                    const dx = cellX(row, c) - x, dy = cellY(r) - y;
                    if (dx * dx + dy * dy < lim) { hit = true; break outer; }
                }
            }
        }
        if (hit || i % 2 === 0) path.push([x, y]);
        if (hit) break;
    }
    return { path, cell: nearestCell(rows, x, y) };
}
function bestWildColor(rows, r, c, fallback) {
    const cand = new Set([fallback]);
    for (const [rr, cc] of neighbors(rows, r, c)) {
        const v = rows[rr].cells[cc];
        if (v !== null) cand.add(v);
    }
    let best = fallback, bestN = -1;
    for (const col of cand) {
        rows[r].cells[c] = col;
        const n = findCluster(rows, r, c).length;
        rows[r].cells[c] = null;
        if (n > bestN) { bestN = n; best = col; }
    }
    return best;
}

/* ---------------- state factory & shot resolution (singleplayer) ---------------- */
function freshState(levelNum) {
    const levelDef = getLevel(levelNum);
    const rows = buildLevel(levelDef);
    const pal = colorsPresent(rows);
    const pick = () => (pal.length ? pal[Math.floor(Math.random() * pal.length)] : 0);
    const moveLimit = Number.isFinite(levelDef.moveLimit) ? Math.max(1, Math.floor(levelDef.moveLimit)) : null;
    const newRowEvery = Math.max(2, Math.floor(Number(levelDef.newRowEvery) || NEW_ROW_EVERY));
    return {
        v: 3,
        phase: "playing",
        levelNum: Math.max(1, Math.floor(Number(levelNum) || 1)),
        levelDef,
        levelName: "Lv " + levelDef.id + " · " + levelDef.name,
        rows,
        loaded: pick(),
        next: pick(),
        score: 0,
        popped: 0,
        shots: 0,
        movesUsed: 0,
        moveLimit,
        target: levelDef.target || { type: "clear" },
        newRowEvery,
        sinceRow: 0,
        rowsAdded: 0,
        cheats: { wild: false, freeze: false },
        lastShot: null,
        won: false,
        reason: "",
    };
}

function isTargetMet(st) {
    if (!st || !st.target) return gridEmpty(st.rows);
    if (st.target.type === "score") return st.score >= Number(st.target.value || 0) || gridEmpty(st.rows);
    return gridEmpty(st.rows);
}

function resolveShot(st, angle) {
    const sim = simulateShot(st.rows, angle);
    const shot = {
        id: st.shots + 1, angle,
        wild: st.cheats.wild, color: st.loaded,
        path: sim.path, cell: sim.cell,
        pops: [], floats: [], rowAdded: false,
    };
    st.shots += 1;
    st.movesUsed += 1;
    st.lastShot = shot;
    if (!sim.cell) {
        st.phase = "over"; st.won = false; st.reason = "jammed";
        return;
    }
    const [r, c] = sim.cell;
    ensureRow(st.rows, r);
    let color = st.loaded;
    if (st.cheats.wild) color = bestWildColor(st.rows, r, c, st.loaded);
    shot.color = color;
    st.rows[r].cells[c] = color;
    const cluster = findCluster(st.rows, r, c);
    if (cluster.length >= POP_MIN) {
        shot.pops = cluster.map(([rr, cc]) => [rr, cc, st.rows[rr].cells[cc]]);
        for (const [rr, cc] of cluster) st.rows[rr].cells[cc] = null;
        st.score += cluster.length * 10;
        st.popped += cluster.length;
        const fl = findFloating(st.rows);
        if (fl.length) {
            shot.floats = fl.map(([rr, cc]) => [rr, cc, st.rows[rr].cells[cc]]);
            for (const [rr, cc] of fl) st.rows[rr].cells[cc] = null;
            st.score += fl.length * 20;
            st.popped += fl.length;
        }
    }
    st.sinceRow += 1;
    if (isTargetMet(st)) {
        st.phase = "over"; st.won = true; st.reason = st.target.type === "score" ? "score" : "clear";
        return;
    }
    if (st.sinceRow >= st.newRowEvery && !st.cheats.freeze) {
        st.sinceRow = 0;
        st.rowsAdded += 1;
        const pal = colorsPresent(st.rows).sort((a, b) => a - b);
        const off = st.rows[0].off ^ 1;
        const n = off ? COLS_B : COLS_A;
        const cells = [];
        for (let cc = 0; cc < n; cc++) cells.push(pal.length ? pal[(cc + st.rowsAdded) % pal.length] : 0);
        st.rows.unshift({ off, cells });
        shot.rowAdded = true;
    }
    if (dangerBubbles(st.rows).length) {
        st.phase = "over"; st.won = false; st.reason = "danger";
        return;
    }
    if (st.moveLimit !== null && st.movesUsed >= st.moveLimit) {
        st.phase = "over"; st.won = false; st.reason = "moves";
        return;
    }
    st.loaded = st.next;
    const pal = colorsPresent(st.rows);
    st.next = pal.length ? pal[Math.floor(Math.random() * pal.length)] : 0;
}

/* ================================================================ */
/* mount                                                            */
/* ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"bubble-shooter"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;
    let state = null;

    const dangerY = cellY(DANGER_ROW) + R + 3;

    /* ---- UI-local state (canonical state/engine untouched) ---- */
    let cheatsOpen = false, helpOpen = true, paused = false;
    let progress = loadProgress();
    let currentLevelNum = Math.max(1, Math.floor(Number(progress.unlocked) || 1));
    let best = Math.max(0, Math.floor(Number(progress.bestScore) || 0));

    const ui = createGameShell(root, {
      prefix: "bub", // unik: ".bs-" dipakai block-shift di CSS/games.css
      category,
      hud: {
        values: {
          level: "Lv " + currentLevelNum, score: "0", best: String(best),
          left: "—",
        },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="gui-dot" data-hud="statusdot"></i><span data-hud="status">Ready</span></span>' },
        { raw: '<span class="gui-chip">NEXT <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle data-hud="next" cx="8" cy="8" r="7" fill="#e2e8f0"/></svg></span>' },
        { raw: '<span class="gui-chip" data-hud="target">Target: Clear</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "bub-svg", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet",
            "data-el": "svg", "aria-label": "Bubble Shooter board",
          }, board);
          mk("line", { class: "bub-danger", x1: 8, y1: dangerY, x2: W - 8, y2: dangerY }, svg);
          mk("g", { "data-el": "grid" }, svg);
          mk("polyline", { class: "bub-trace", "data-el": "trace", visibility: "hidden" }, svg);
          mk("line", { class: "bub-aim", "data-el": "aim", visibility: "hidden" }, svg);
          mk("circle", { class: "bub-ghost", "data-el": "ghost", r: R, visibility: "hidden" }, svg);
          mk("g", { "data-el": "fx" }, svg);
          mk("circle", { "data-el": "proj", r: R, visibility: "hidden" }, svg);
          const base = mk("g", {}, svg);
          mk("rect", { class: "bub-base", x: 146, y: SHOOTER_Y - 4, width: 28, height: 22, rx: 9 }, base);
          mk("circle", { "data-el": "loaded", cx: 160, cy: SHOOTER_Y - 16, r: R, fill: "#e2e8f0" }, base);
          return { svg };
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "wild", label: "Wild bubble" },
            { key: "cheat", value: "freeze", label: "Freeze ceiling" },
            { key: "cheat", value: "trace", label: "Full trajectory" },
          ],
          cardActions: [
            { key: "cheat-act", value: "score", label: "+250 pts" },
            { key: "cheat-act", value: "clear", label: "Clear bottom row" },
          ],
          note: "C toggles cheats · Esc closes",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        result: {
          title: '<span data-el="res-title">Game over</span>',
          body: '<p data-el="res-sub"></p><p data-el="res-best">Best 0</p>',
          primary: "Play again", primaryAction: "restart",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Move the mouse over the board to aim, click to fire.",
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> fine-tune the aim.',
              '<span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> fires.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Drag on the board to aim, or use the left / FIRE / right controls below it.",
            ] },
            { title: "Rules", items: [
              "Match 3 or more of the same colour to pop them.",
              "Disconnected bubbles drop for bonus points.",
              "A new row is added periodically; the HUD shows when the next row arrives.",
              "Some levels have a move limit or score target - check the HUD target chip.",
              "Cross the dashed danger line or run out of moves and you lose.",
              "Clear 100 handcrafted campaign levels. Level 101+ continues as endless generated layouts.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          mk("button", { class: "bub-padbtn", type: "button", "data-pad": "left", "aria-label": "Aim left", text: "Aim left" }, padEl);
          mk("button", { class: "bub-padbtn bub-fire", type: "button", "data-pad": "fire", text: "Fire" }, padEl);
          mk("button", { class: "bub-padbtn", type: "button", "data-pad": "right", "aria-label": "Aim right", text: "Aim right" }, padEl);
        },
      },
    });
    if ((window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || window.innerWidth <= 640) {
      ui.app.classList.add("touch");
    }

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-el="svg"]');
    const gridG = $('[data-el="grid"]');
    const aimEl = $('[data-el="aim"]');
    const traceEl = $('[data-el="trace"]');
    const ghostEl = $('[data-el="ghost"]');
    const projEl = $('[data-el="proj"]');
    const fxG = $('[data-el="fx"]');
    const loadedEl = $('[data-el="loaded"]');
    const hud = {
        level: $('[data-hud="level"]'),
        score: $('[data-hud="score"]'),
        best: $('[data-hud="best"]'),
        left: $('[data-hud="left"]'),
        status: $('[data-hud="status"]'),
        statusDot: $('[data-hud="statusdot"]'),
        next: $('[data-hud="next"]'),
        target: $('[data-hud="target"]'),
    };
    const ov = {
        cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'),
        result: $('[data-ov="result"]'),
        help: $('[data-ov="help"]'),
    };
    const resTitle = $('[data-el="res-title"]');
    const resSub = $('[data-el="res-sub"]');
    const resBest = $('[data-el="res-best"]');
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const padEl = $("[data-gui-pad]");
    const fireBtn = $('[data-pad="fire"]');
    const wildChk = $('[data-cheat="wild"]');
    const freezeChk = $('[data-cheat="freeze"]');
    const traceChk = $('[data-cheat="trace"]');

    /* ---------------- local (non-canonical) state ---------------- */
    let destroyed = false;
    let angle = -Math.PI / 2;
    let animating = false;
    let shownRows = null, shownShotId = 0;
    let rafId = 0, holdTimer = 0;
    let pausedAt = 0, animStart = 0, animElapsed = 0, shotFrame = null, animFrozen = false;
    let traceOn = false, savedBest = false;
    const fxTimers = new Set();

    const canShoot = () =>
        Boolean(state) && state.phase === "playing" &&
        !animating && !paused && !helpOpen && !cheatsOpen && !destroyed;

    /* ---------------- rendering ---------------- */
    const bubbleSvg = (x, y, color) =>
        '<circle cx="' + x + '" cy="' + y + '" r="' + R + '" fill="' + PALETTE[color] + '"/>' +
        '<circle cx="' + (x - 4) + '" cy="' + (y - 4.5) + '" r="3.2" fill="#ffffff" opacity=".45"/>';

    function renderGrid(rows) {
        let html = "";
        for (let r = 0; r < rows.length; r++) {
            for (let c = 0; c < colsIn(rows[r]); c++) {
                const v = rows[r].cells[c];
                if (v !== null) html += bubbleSvg(cellX(rows[r], c), cellY(r), v);
            }
        }
        gridG.innerHTML = html;
    }
    function spawnFx(list, rowsRef) {
        if (!list || !rowsRef) return;
        for (const [r, c, color] of list) {
            if (!rowsRef[r]) continue;
            const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            el.setAttribute("class", "bub-pop");
            el.setAttribute("cx", String(cellX(rowsRef[r], c)));
            el.setAttribute("cy", String(cellY(r)));
            el.setAttribute("r", String(R));
            el.setAttribute("fill", PALETTE[color] ?? "#94a3b8");
            fxG.appendChild(el);
            const id = setTimeout(() => {
                fxTimers.delete(id);
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 340);
            fxTimers.add(id);
        }
    }
    function hideAim() {
        aimEl.setAttribute("visibility", "hidden");
        ghostEl.setAttribute("visibility", "hidden");
        traceEl.setAttribute("visibility", "hidden");
    }
    function drawAim() {
        if (!canShoot()) { hideAim(); return; }
        const cos = Math.cos(angle), sin = Math.sin(angle);
        if (traceOn) {
            aimEl.setAttribute("visibility", "hidden");
            const sim = simulateShot(state.rows, angle);
            traceEl.setAttribute("points", sim.path.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "));
            traceEl.setAttribute("visibility", "visible");
            if (sim.cell) {
                const row = rowAt(state.rows, sim.cell[0]);
                ghostEl.setAttribute("cx", String(cellX(row, sim.cell[1])));
                ghostEl.setAttribute("cy", String(cellY(sim.cell[0])));
                ghostEl.setAttribute("visibility", "visible");
            } else {
                ghostEl.setAttribute("visibility", "hidden");
            }
        } else {
            traceEl.setAttribute("visibility", "hidden");
            aimEl.setAttribute("x1", String(W / 2 + cos * 22));
            aimEl.setAttribute("y1", String(SHOOTER_Y - 16 + sin * 22));
            aimEl.setAttribute("x2", String(W / 2 + cos * 110));
            aimEl.setAttribute("y2", String(SHOOTER_Y - 16 + sin * 110));
            aimEl.setAttribute("visibility", "visible");
            ghostEl.setAttribute("cx", String(W / 2 + cos * 110));
            ghostEl.setAttribute("cy", String(SHOOTER_Y - 16 + sin * 110));
            ghostEl.setAttribute("visibility", "visible");
        }
    }
    function statusText() {
        if (!state) return "Loading...";
        if (state.phase === "over") {
            if (state.won) return state.levelNum >= CAMPAIGN_LEVELS ? "Campaign level cleared" : "Level cleared";
            return "Game over";
        }
        if (state.shots === 0) return "Ready - take a shot";
        return "Your turn";
    }
    function targetText() {
        if (!state) return "Target";
        const base = state.target && state.target.type === "score" ? ("Score " + state.target.value) : "Clear board";
        const moves = state.moveLimit !== null ? (" · Moves " + Math.max(0, state.moveLimit - state.movesUsed) + "/" + state.moveLimit) : "";
        return "Target: " + base + moves;
    }
    function saveOutcome() {
        if (!state || state.phase !== "over" || savedBest) return;
        savedBest = true;
        if (state.score > best) best = state.score;
        progress.bestScore = Math.max(progress.bestScore || 0, best);
        if (state.won) {
            const nextUnlock = Math.max(progress.unlocked || 1, state.levelNum + 1);
            progress.unlocked = nextUnlock;
        }
        saveProgress(progress);
    }
    function markToggle(el, on) {
        if (!el) return;
        el.classList.toggle("on", on);
        el.setAttribute("aria-pressed", String(on));
        const em = el.querySelector("em");
        if (em) em.textContent = on ? "ON" : "OFF";
    }
    function syncCheats() {
        markToggle(wildChk, Boolean(state?.cheats?.wild));
        markToggle(freezeChk, Boolean(state?.cheats?.freeze));
        markToggle(traceChk, traceOn);
    }
    function syncUI() {
        if (!state) return;
        const active = ["wild", "freeze"].filter((k) => state.cheats[k]).length + (traceOn ? 1 : 0);
        cheatsBtn.classList.toggle("on", cheatsOpen || active > 0);
        ui.setButton("cheats", { label: active > 0 && !cheatsOpen ? "Cheats " + active : "Cheats" });
        pauseBtn.classList.toggle("on", paused);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        hud.statusDot.classList.toggle("on", state.phase === "playing");
        hud.statusDot.classList.toggle("warn", state.phase === "over" && !state.won);
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.result.hidden = state.phase !== "over" || cheatsOpen || helpOpen || paused;
        fireBtn.disabled = !canShoot();
    }
    function setResultPrimary(label, action) {
        const btn = ov.result.querySelector("[data-action]");
        if (!btn) return;
        btn.textContent = label;
        btn.setAttribute("data-action", action);
    }
    function drawAll() {
        if (!state || destroyed) return;
        shownRows = cloneRows(state.rows);
        shownShotId = state.lastShot ? state.lastShot.id : 0;
        if (state.shots === 0) savedBest = false;
        renderGrid(state.rows);
        hud.level.textContent = state.levelName;
        hud.score.textContent = String(state.score);
        hud.status.textContent = statusText();
        const rowInfo = state.cheats.freeze ? "Ceiling frozen" : "Row in " + Math.max(0, state.newRowEvery - state.sinceRow);
        const moveInfo = state.moveLimit !== null ? "Moves " + Math.max(0, state.moveLimit - state.movesUsed) : rowInfo;
        hud.left.textContent = state.moveLimit !== null ? (moveInfo + " · " + rowInfo) : rowInfo;
        if (hud.target) hud.target.textContent = targetText();
        hud.next.setAttribute("fill", PALETTE[state.next] ?? "#e2e8f0");
        loadedEl.setAttribute("fill", state.cheats.wild ? "#ffffff" : PALETTE[state.loaded]);
        loadedEl.setAttribute("stroke", state.cheats.wild ? "#94a3b8" : "none");
        loadedEl.setAttribute("stroke-dasharray", state.cheats.wild ? "3 3" : "none");
        syncCheats();
        if (state.phase === "over") {
            const whyMap = { clear: "Board cleared", score: "Target score reached", danger: "Danger line crossed", jammed: "Board jammed", moves: "Out of moves" };
            const why = whyMap[state.reason] || "";
            if (state.won) {
                const isCampaignEnd = state.levelNum === CAMPAIGN_LEVELS;
                resTitle.textContent = isCampaignEnd ? "Campaign complete!" : (state.levelNum > CAMPAIGN_LEVELS ? "Endless level cleared" : "Level cleared");
                resSub.textContent = "Score " + state.score + (why ? " · " + why : "") + " · Lv " + state.levelNum;
                setResultPrimary(isCampaignEnd ? "Start Endless" : "Next Level", "next");
            } else {
                resTitle.textContent = "Game over";
                resSub.textContent = "Score " + state.score + (why ? " · " + why : "") + " · Lv " + state.levelNum;
                setResultPrimary("Retry", "restart");
            }
            resBest.textContent = "Best " + Math.max(best, state.score);
        }
        syncUI();
        drawAim();
        saveOutcome();
        hud.best.textContent = String(best);
    }

    function animateShot(ls) {
        animating = true;
        renderGrid(shownRows);
        hideAim();
        fireBtn.disabled = true;
        const pts = (ls.path || []).slice();
        if (!pts.length) pts.push([W / 2, SHOOTER_Y - 16]);
        if (pts.length < 2) pts.push(pts[pts.length - 1]);
        const cum = [0];
        for (let i = 1; i < pts.length; i++) {
            cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        }
        const total = cum[cum.length - 1] || 1;
        const dur = Math.max(160, (total / (SPEED * 1.3)) * 1000);
        projEl.setAttribute("fill", ls.wild ? "#ffffff" : PALETTE[ls.color]);
        projEl.setAttribute("stroke", ls.wild ? "#94a3b8" : "none");
        projEl.setAttribute("stroke-dasharray", ls.wild ? "3 3" : "none");
        projEl.setAttribute("visibility", "visible");
        animStart = Date.now();
        const frame = () => {
            if (destroyed || paused) return;
            const k = Math.min(1, (Date.now() - animStart) / dur);
            const d = k * total;
            let i = 1;
            while (i < cum.length - 1 && cum[i] < d) i++;
            const seg = cum[i] - cum[i - 1] || 1;
            const f = (d - cum[i - 1]) / seg;
            projEl.setAttribute("cx", String(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f));
            projEl.setAttribute("cy", String(pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f));
            if (k < 1) { rafId = requestAnimationFrame(frame); return; }
            projEl.setAttribute("visibility", "hidden");
            spawnFx(ls.pops, shownRows);
            spawnFx(ls.floats, shownRows);
            shotFrame = null;
            animFrozen = false;
            animating = false;
            drawAll();
        };
        shotFrame = frame;
        animFrozen = false;
        rafId = requestAnimationFrame(frame);
    }
    function render() {
        if (destroyed || !state) return;
        syncUI();
        if (animating) return;
        const ls = state.lastShot;
        if (ls && ls.id !== shownShotId && shownRows) animateShot(ls);
        else drawAll();
    }

    /* ---------------- actions ---------------- */
    function applyAction(action) {
        if (destroyed || !state || !action) return;
        if (action.type === "fire") {
            if (state.phase !== "playing") return;
            const a = Number(action.angle);
            if (!Number.isFinite(a)) return;
            resolveShot(state, clampA(a));
            render();
        } else if (action.type === "cheat") {
            const key = action.key;
            if (key === "wild" || key === "freeze") {
                state.cheats[key] = !state.cheats[key];
                if (key === "freeze" && state.cheats.freeze) state.sinceRow = 0;
                render();
            } else if (key === "score" && state.phase === "playing") {
                state.score += 250;
                render();
            } else if (key === "clear" && state.phase === "playing") {
                let idx = -1;
                for (let r = state.rows.length - 1; r >= 0; r--) {
                    if (state.rows[r].cells.some((v) => v !== null)) { idx = r; break; }
                }
                if (idx >= 0) {
                    const list = [];
                    for (let c = 0; c < colsIn(state.rows[idx]); c++) {
                        const v = state.rows[idx].cells[c];
                        if (v !== null) { list.push([idx, c, v]); state.rows[idx].cells[c] = null; }
                    }
                    for (const [r, c] of findFloating(state.rows)) {
                        list.push([r, c, state.rows[r].cells[c]]);
                        state.rows[r].cells[c] = null;
                    }
                    spawnFx(list, state.rows);
                    if (gridEmpty(state.rows)) {
                        state.phase = "over"; state.won = true; state.reason = "clear";
                    }
                    render();
                }
            }
        } else if (action.type === "restart") {
            state = freshState(currentLevelNum);
            savedBest = false;
            angle = -Math.PI / 2;
            render();
        } else if (action.type === "next") {
            const nextLevel = Math.max(1, (state?.levelNum || currentLevelNum) + 1);
            currentLevelNum = nextLevel;
            progress.unlocked = Math.max(progress.unlocked || 1, nextLevel);
            saveProgress(progress);
            state = freshState(currentLevelNum);
            savedBest = false;
            angle = -Math.PI / 2;
            render();
        }
    }
    function fire() {
        if (!canShoot()) return;
        applyAction({ type: "fire", angle });
    }

    /* ---------------- pause (freeze timers + shift anchors) ---------------- */
    function stopHold() { clearInterval(holdTimer); holdTimer = 0; }
    function setPaused(on) {
        if (destroyed || paused === on) return;
        paused = on;
        if (on) {
            pausedAt = Date.now();
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
                animElapsed = Math.max(0, pausedAt - animStart);
                animFrozen = true;
            }
            stopHold();
            hideAim();
        } else {
            if (animFrozen && shotFrame) {
                animStart = Date.now() - animElapsed; // geser anchor setelah jeda
                animFrozen = false;
                rafId = requestAnimationFrame(shotFrame);
            }
        }
        render();
    }

    /* ---------------- pointer (mouse / touch) ---------------- */
    function svgPoint(e) {
        const rect = svgEl.getBoundingClientRect();
        const scale = Math.min(rect.width / W, rect.height / H); // preserveAspectRatio="xMidYMid meet"
        if (!scale || !Number.isFinite(scale)) return { x: W / 2, y: SHOOTER_Y };
        const ox = rect.left + (rect.width - W * scale) / 2;
        const oy = rect.top + (rect.height - H * scale) / 2;
        return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
    }
    function updateAim(px, py) {
        let a = Math.atan2(py - SHOOTER_Y, px - W / 2);
        if (a > MAX_A) a = py < SHOOTER_Y ? MAX_A : MIN_A;
        angle = clampA(a);
        drawAim();
    }
    const onMove = (e) => { if (!canShoot()) return; const p = svgPoint(e); updateAim(p.x, p.y); };
    const onDown = (e) => {
        if (!canShoot()) return;
        const p = svgPoint(e);
        updateAim(p.x, p.y);
        try { svgEl.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    };
    const onUp = () => { if (!canShoot()) return; fire(); };
    svgEl.addEventListener("pointermove", onMove);
    svgEl.addEventListener("pointerdown", onDown);
    svgEl.addEventListener("pointerup", onUp);

    /* ---------------- virtual pad (mobile) ---------------- */
    const padStep = (dir) => { if (!canShoot()) return; angle = clampA(angle + dir * 0.05); drawAim(); };
    const onPadDown = (e) => {
        const btn = e.target.closest ? e.target.closest("[data-pad]") : null;
        if (!btn || btn.dataset.pad === "fire") return;
        e.preventDefault();
        const dir = btn.dataset.pad === "left" ? -1 : 1;
        padStep(dir);
        stopHold();
        holdTimer = setInterval(() => padStep(dir), 90);
    };
    padEl.addEventListener("pointerdown", onPadDown);
    padEl.addEventListener("pointerup", stopHold);
    padEl.addEventListener("pointercancel", stopHold);
    padEl.addEventListener("pointerleave", stopHold);

    /* ---------------- overlays ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        if (helpOpen) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) syncCheats();
        render();
    }

    /* ---------------- keyboard (desktop): help → cheats → pause → actions ---------------- */
    const onKey = (e) => {
        if (destroyed || !state) return;
        const k = e.code;
        if (k === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Escape" || k === "Enter" || k === "Space") toggleHelp(false);
            e.preventDefault();
            return;
        }
        if (k === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape" || k === "Enter") toggleCheats(false);
            e.preventDefault();
            return;
        }
        if (k === "KeyP" || k === "Escape") { setPaused(!paused); e.preventDefault(); return; }
        if (paused) return;
        if (k === "KeyR") {
            setPaused(false);
            applyAction({ type: "restart" });
            e.preventDefault();
            return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            if (!canShoot()) return;
            angle = clampA(angle + (k === "ArrowLeft" ? -0.035 : 0.035));
            drawAim();
        } else if (k === "Space" || k === "Enter") {
            e.preventDefault();
            fire();
        }
    };
    document.addEventListener("keydown", onKey);

    /* ---------------- clicks & cheat toggles ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-restart]") || t.closest('[data-action="restart"]')) { if (paused) setPaused(false); applyAction({ type: "restart" }); return; }
        if (t.closest('[data-action="next"]')) { if (paused) setPaused(false); applyAction({ type: "next" }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        const act = t.closest("[data-cheat-act]");
        if (act) { applyAction({ type: "cheat", key: act.dataset.cheatAct }); return; }
        const toggle = t.closest("[data-cheat]");
        if (toggle) {
            const key = toggle.dataset.cheat;
            if (key === "trace") { traceOn = !traceOn; syncCheats(); drawAim(); return; } // visual-only, lokal
            applyAction({ type: "cheat", key });
            return;
        }
        if (t.closest('[data-pad="fire"]')) { fire(); return; }
    }
    root.addEventListener("click", handleClick);

    /* ---------------- boot: bantuan selalu tampil lebih dulu ---------------- */
    state = freshState(currentLevelNum);
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"bubble-shooter"));
            destroyed = true;
            cancelAnimationFrame(rafId);
            clearInterval(holdTimer);
            fxTimers.forEach((id) => clearTimeout(id));
            fxTimers.clear();
            document.removeEventListener("keydown", onKey);
            root.removeEventListener("click", handleClick);
            svgEl.removeEventListener("pointermove", onMove);
            svgEl.removeEventListener("pointerdown", onDown);
            svgEl.removeEventListener("pointerup", onUp);
            padEl.removeEventListener("pointerdown", onPadDown);
            padEl.removeEventListener("pointerup", stopHold);
            padEl.removeEventListener("pointercancel", stopHold);
            padEl.removeEventListener("pointerleave", stopHold);
            root.replaceChildren();
        },
    };
}
