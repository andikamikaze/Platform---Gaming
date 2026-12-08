import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/* ==== GAME: tetris.js ==== */
/* ============================================================= */
/* TETRIS — template mount()/META (host-authoritative online).    */
/* Mode: Solo (campaign 100 level + endless 101+), Vs Bot,        */
/* Online (room). Fitur: UI minimalis, tutorial, cheat overlay,   */
/* tombol virtual mobile, keyboard+mouse desktop, animasi jatuh   */
/* & line-clear, giliran pertama acak (vs bot), posisi pemain     */
/* acak (multiplayer), area papan lebih besar.                    */
/* ============================================================= */

const NS = "http://www.w3.org/2000/svg";
const COLS = 10, ROWS = 20, CELL = 26;
const LINE_PTS = [0, 100, 300, 500, 800];
const BATTLE_TARGET = 12;      // target line mode battle
const HEADSTART_MS = 1200;     // head-start pemain yang jalan duluan
const CLEAR_MS = 230;          // durasi animasi line clear
const DROP_MS = 95;            // durasi animasi hard drop
const BEST_KEY = "tetrisBest";
/* Campaign 1-100 handcrafted + endless generator 101+. Progress is versioned
   so runs from the old random-level mode never leak into the campaign. */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "tetrisCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = [BEST_KEY, "tetrisLevel", "tetrisProgress"];

const GAME_CSS = `
/* ---- tetris (.tx-) ---- */
.tx{user-select:none;-webkit-tap-highlight-color:transparent}
.tx *{box-sizing:border-box}
.tx [hidden]{display:none!important}
.tx button{font:inherit;color:inherit}
.tx .tx-panel{position:relative;background:#10131a;border:1px solid #ffffff12;border-radius:16px;padding:14px;max-width:960px;margin:0 auto;width:100%;color:#e8ebf1;--gui-surface:#141824;--gui-surface-soft:#ffffff0d;--gui-line:#ffffff1c;--gui-ink:#e8ebf1;--gui-muted:#9aa3b5;--gui-accent:#8ab4ff;--gui-accent-soft:#8ab4ff20;--gui-green:#86efac;--gui-red:#fca5a5;--gui-amber:#fbbf24}
.tx.game-fill>.tx-panel[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto;display:flex;flex-direction:column;overflow:hidden}
.tx.game-fill>.tx-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}

/* Board-top overlay: keep in flow for tetris so it doesn't cover the arena */
.tx .gui-board-top{position:relative;top:auto;left:auto;right:auto;z-index:3;order:-1;margin-bottom:8px;flex:none}
.tx .gui-board-top .gui-info,.tx .gui-board-top .gui-controls{pointer-events:auto}

/* HUD info chips (rendered by shell into gui-info) */
.tx .tx-chip{font-size:11px;font-weight:600;letter-spacing:.05em;color:#9aa3b5;border:1px solid #ffffff14;border-radius:999px;padding:5px 10px;white-space:nowrap;display:inline-flex;align-items:center;gap:5px;background:#ffffff06}
.tx .tx-chip b{color:#e8ebf1;font-variant-numeric:tabular-nums}
.tx .tx-chip.warn{color:#fca5a5;border-color:#fca5a544}
.tx .tx-dot{width:6px;height:6px;border-radius:50%;background:#86efac;display:inline-block;flex:none}

/* Arena */
.tx .tx-arena{display:flex;gap:14px;align-items:center;justify-content:center;width:100%;flex:1 1 auto;min-height:0}
.tx .tx-col{display:flex;flex-direction:column;gap:6px;min-width:0;justify-content:center;max-height:100%}
.tx .tx-arena.solo .tx-col{width:var(--tx-colw,min(30vh,310px,calc(94vw - 160px)))}
.tx .tx-arena.battle .tx-col{width:var(--tx-colw,min(26vh,250px,calc(47vw - 14px)))}
.tx .tx-colhead{display:flex;justify-content:space-between;align-items:center;min-height:20px}
.tx .tx-pname{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#9aa3b5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tx .tx-pname.me{color:#8ab4ff}
.tx .tx-gbadge{font-size:10.5px;font-weight:700;color:#fca5a5;border:1px solid #fca5a544;border-radius:999px;padding:1px 7px}
.tx .tx-nextrow{display:flex;gap:5px;align-items:center;min-height:30px}
.tx .tx-nextlabel{font-size:9.5px;font-weight:700;letter-spacing:.08em;color:#6b7385;text-transform:uppercase;margin-right:2px}
.tx .tx-mini{width:44px;height:28px;background:#0c0f16;border:1px solid #ffffff10;border-radius:7px;display:block}
.tx .tx-bwrap{position:relative;background:#0b0e15;border:1px solid #ffffff14;border-radius:12px;padding:4px;width:100%;aspect-ratio:1/2;max-height:100%;margin:0 auto}
.tx svg.tx-board{width:100%;height:100%;display:block;border-radius:8px}
.tx .tx-aim{fill:#ffffff;opacity:.045;pointer-events:none}
.tx .tx-cell{transition:transform .2s cubic-bezier(.3,.7,.3,1)}
.tx .tx-cell rect,.tx .tx-pieceg rect{transform-box:fill-box;transform-origin:center}
.tx .tx-cell.is-new rect{animation:txPop .18s ease-out}
.tx .tx-cell.is-clearing rect{animation:txClear ${CLEAR_MS}ms ease-in forwards}
.tx .tx-pieceg{transition:transform .08s linear}
.tx .tx-dead{position:absolute;inset:0;display:grid;place-items:center;background:#0b0e15cc;border-radius:12px;font-size:12px;font-weight:800;letter-spacing:.15em;color:#fca5a5}
.tx .tx-colstats{display:flex;justify-content:space-between;gap:6px;font-size:11px;color:#9aa3b5;font-weight:600}
.tx .tx-colstats b{color:#e8ebf1;font-variant-numeric:tabular-nums}

/* Touch pad */
.tx .tx-pad{display:flex;gap:8px;justify-content:center;margin-top:2px;touch-action:none;flex:none}
.tx .tx-padbtn{width:52px;height:44px;display:grid;place-items:center;background:#ffffff08;border:1px solid #ffffff16;border-radius:11px;cursor:pointer;touch-action:none;color:#e8ebf1}
.tx .tx-padbtn:active{background:#8ab4ff2b;border-color:#8ab4ff66}
.tx .tx-padbtn svg{width:20px;height:20px}

/* Toast */
.tx .tx-toast{position:absolute;left:50%;bottom:10px;transform:translateX(-50%) translateY(6px);z-index:8;background:#141824ee;border:1px solid #ffffff1e;border-radius:999px;padding:7px 14px;font-size:12px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis;color:#e8ebf1}
.tx .tx-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.tx .tx-spin{display:inline-block;width:14px;height:14px;border:2px solid #8ab4ff44;border-top-color:#8ab4ff;border-radius:99px;animation:txSpin .8s linear infinite;vertical-align:-2px;margin-right:6px}

/* Overlay content (inside gui-ov/gui-card) */
.tx .gui-ov[data-ov="levelup"] .gui-head,
.tx .gui-ov[data-ov="over"] .gui-head,
.tx .gui-ov[data-ov="count"] .gui-head{display:none}
.tx .tx-card{background:transparent;border:0;padding:0;max-width:none;width:100%;text-align:center}
.tx .tx-ovtitle{margin:0 0 6px;font-size:20px;font-weight:800;letter-spacing:-.01em;color:var(--gui-ink,#e8ebf1)}
.tx .tx-ovtitle.win{color:var(--gui-green,#86efac)}.tx .tx-ovtitle.lose{color:var(--gui-red,#fca5a5)}
.tx .tx-ovsub{margin:0 0 14px;font-size:12.5px;color:var(--gui-muted,#9aa3b5);line-height:1.55}
.tx .tx-stats{font-size:13px;font-weight:700;color:var(--gui-ink,#e8ebf1);margin:0 0 14px;font-variant-numeric:tabular-nums}
.tx .tx-cardbtns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.tx .tx-btn{background:transparent;border:1px solid var(--gui-line,#ffffff1c);border-radius:9px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s;color:var(--gui-ink,#e8ebf1)}
.tx .tx-btn:hover{background:var(--gui-surface-soft,#ffffff0d);border-color:var(--gui-accent,#8ab4ff)}
.tx .tx-btn.pri{background:var(--gui-accent,#8ab4ff);border-color:var(--gui-accent,#8ab4ff);color:#fff}
.tx .tx-btn.pri:hover{filter:brightness(1.08)}
.tx .tx-modecards{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:14px 0}
.tx .tx-modecard{flex:1;min-width:150px;max-width:200px;background:var(--gui-surface-soft,#ffffff06);border:1px solid var(--gui-line,#ffffff16);border-radius:12px;padding:14px;cursor:pointer;text-align:center;transition:border-color .15s,background .15s;color:var(--gui-ink,#e8ebf1)}
.tx .tx-modecard:hover{border-color:var(--gui-accent,#8ab4ff);background:var(--gui-accent-soft,#8ab4ff12)}
.tx .tx-modecard b{display:block;font-size:14px;margin-bottom:4px}
.tx .tx-modecard span{font-size:11px;color:var(--gui-muted,#9aa3b5);line-height:1.4;display:block}
.tx .tx-count{font-size:64px;font-weight:800;line-height:1;color:var(--gui-accent,#8ab4ff);font-variant-numeric:tabular-nums}
.tx .tx-countsub{font-size:12.5px;color:var(--gui-muted,#9aa3b5);margin-top:10px;line-height:1.6}
.tx .tx-kbd{display:inline-block;border:1px solid var(--gui-line,#ffffff2a);border-bottom-width:2px;border-radius:5px;padding:0 6px;font-size:11px;font-weight:700;background:var(--gui-surface-soft,#ffffff0a);color:var(--gui-ink,#e8ebf1)}

@keyframes txPop{0%{transform:scale(1.22);filter:brightness(1.6)}100%{transform:scale(1);filter:brightness(1)}}
@keyframes txClear{0%{filter:brightness(2.4);opacity:1}55%{filter:brightness(2.4);opacity:1}100%{transform:scale(.15);opacity:0}}
@keyframes txSpin{to{transform:rotate(360deg)}}

@media (max-width:640px){
  .tx.game-fill>.tx-panel[data-board]{padding:10px}
  .tx .gui-board-top{margin-bottom:6px;gap:4px}
  .tx .tx-chip{padding:4px 6px;font-size:9px}
  .tx .tx-arena{gap:8px}
  .tx .tx-pad{margin-top:6px;gap:5px}
  .tx .tx-padbtn{width:46px;height:44px}
}
@media (prefers-reduced-motion:reduce){
  .tx .tx-cell,.tx .tx-pieceg,.tx .tx-toast,.tx .tx-btn,.tx .tx-modecard,.tx .tx-padbtn{transition:none!important;animation:none!important}
}
`;

export const META = {
    id: "tetris", // harus sama dengan nama file (tanpa .js)
    name: "Tetris",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Susun balok jatuh dan bersihkan baris. Solo dengan level acak yang dijamin bisa diselesaikan, tantang bot, atau duel online. Ada tutorial, cheat, dan kontrol sentuh.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="6" width="11" height="11" rx="2.5"/><rect x="8" y="19.5" width="11" height="11" rx="2.5"/><rect x="8" y="33" width="11" height="11" rx="2.5"/><rect x="21.5" y="33" width="11" height="11" rx="2.5"/><rect x="30" y="6" width="11" height="11" rx="2.5"/></svg>',
    bg: ["#bfdbfe", "#93c5fd"],
    bestKey: BEST_KEY,
};

/* ---------- definisi balok (palet kalem / minimalis) ---------- */
const PIECES = {
    I: { color: "#7dd3fc", m: [[1, 1, 1, 1]] },
    O: { color: "#fde68a", m: [[1, 1], [1, 1]] },
    T: { color: "#c4b5fd", m: [[0, 1, 0], [1, 1, 1]] },
    S: { color: "#86efac", m: [[0, 1, 1], [1, 1, 0]] },
    Z: { color: "#fca5a5", m: [[1, 1, 0], [0, 1, 1]] },
    J: { color: "#93c5fd", m: [[1, 0, 0], [1, 1, 1]] },
    L: { color: "#fdba74", m: [[0, 0, 1], [1, 1, 1]] },
};
const TYPES = Object.keys(PIECES);
const GARBAGE_COLOR = "#55607a";
const colorOf = (t) => (t === "G" ? GARBAGE_COLOR : PIECES[t].color);

/* ---------- util murni ---------- */
const emptyRow = () => new Array(COLS).fill(null);
const emptyBoard = () => Array.from({ length: ROWS }, emptyRow);

function rotateCW(m) {
    const rows = m.length, cols = m[0].length, out = [];
    for (let x = 0; x < cols; x++) { out.push([]); for (let y = 0; y < rows; y++) out[x][y] = m[rows - 1 - y][x]; }
    return out;
}
function rotateCCW(m) {
    const rows = m.length, cols = m[0].length, out = [];
    for (let x = 0; x < cols; x++) { out.push([]); for (let y = 0; y < rows; y++) out[x][y] = m[y][cols - 1 - x]; }
    return out;
}
function collide(board, m, px, py) {
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) {
        if (!m[y][x]) continue;
        const bx = px + x, by = py + y;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && board[by][bx]) return true;
    }
    return false;
}
function eachCell(m, px, py, fn) {
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) if (m[y][x]) fn(px + x, py + y);
}
function boundsOf(m) {
    let a = 9, b = -1, c = 9, d = -1;
    m.forEach((row, y) => row.forEach((v, x) => { if (v) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } }));
    return { minX: a, maxX: b, minY: c, maxY: d };
}
function dropY(board, piece) { let y = piece.y; while (!collide(board, piece.m, piece.x, y + 1)) y++; return y; }

/* RNG deterministik per pemain (mulberry32, state tersimpan di p.rng)
   → di battle kedua pemain memakai seed sama = urutan balok identik (adil). */
function rngNext(p) {
    p.rng = (p.rng + 0x6D2B79F5) | 0;
    let t = p.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function drawBag(p) {
    if (!p.bag.length) {
        p.bag = p.easy ? ["I", "I", "O", "O", "T", "L", "J"] : TYPES.slice(); // cheat: balok mudah
        for (let i = p.bag.length - 1; i > 0; i--) {
            const j = Math.floor(rngNext(p) * (i + 1));
            [p.bag[i], p.bag[j]] = [p.bag[j], p.bag[i]];
        }
    }
    return p.bag.pop();
}
function fillQueue(p) { while (p.queue.length < 3) p.queue.push(drawBag(p)); }

/* =============================================================
   CAMPAIGN · 100 handcrafted challenges, endless generator 101+
   -------------------------------------------------------------
   LEVELS row shape (static in-file data):
     id       level number (1-100)
     name     challenge name
     seed     uint32 RNG seed -> deterministic 7-bag piece order
     bag      optional first pieces in play order (I O T S Z J L)
     garbage  optional garbage rows, listed top -> bottom, applied at
              the bottom of the board ("#" block, "." empty well)
     goal     lines to clear to finish the level
     tick     gravity interval in ms (lower = faster)
     mods     optional { garbageEvery } pressure modifier
   Level 101+ is generated by generateEndlessLevel() from a fixed seed
   per level number, so every run of a level is reproducible.
   ============================================================= */
const LEVELS = [
    /* 1-10 · First Drops (tutorial: kenali balok & sumur) */
    { id: 1, name: "First Drops", seed: 1101, bag: "I", goal: 3, tick: 820 },
    { id: 2, name: "Twin Shapes", seed: 1103, bag: "IO", goal: 3, tick: 800 },
    { id: 3, name: "Corner Turn", seed: 1107, bag: "IOT", goal: 4, tick: 780 },
    { id: 4, name: "Left Lean", seed: 1109, bag: "IOL", goal: 4, tick: 760 },
    { id: 5, name: "Zig Zag", seed: 1113, bag: "IOZS", goal: 5, tick: 740 },
    { id: 6, name: "Mirror Pair", seed: 1127, bag: "IOZJ", goal: 5, tick: 725 },
    { id: 7, name: "Seven Bag", seed: 1131, bag: "IOTSZJL", goal: 6, tick: 710 },
    { id: 8, name: "Single Well", seed: 1137, garbage: ["#########."], goal: 6, tick: 695 },
    { id: 9, name: "Wide Well", seed: 1139, garbage: ["########.."], goal: 7, tick: 680 },
    { id: 10, name: "First Clear", seed: 1149, garbage: ["#########.", "#########."], goal: 8, tick: 665, mods: { garbageEvery: 12 } },
    /* 11-20 · Well Builder */
    { id: 11, name: "Steady Hand", seed: 1151, garbage: ["#########."], goal: 7, tick: 650 },
    { id: 12, name: "Deep Well", seed: 1157, garbage: ["#########.", "#########."], goal: 8, tick: 640 },
    { id: 13, name: "Left Well", seed: 1163, garbage: [".#########", ".#########"], goal: 8, tick: 630 },
    { id: 14, name: "Twin Wells", seed: 1167, garbage: ["##.####.##"], goal: 8, tick: 620 },
    { id: 15, name: "Chute", seed: 1173, garbage: ["########..", "########.."], goal: 9, tick: 610 },
    { id: 16, name: "Stair Step", seed: 1179, garbage: ["#########.", "########.."], goal: 9, tick: 600 },
    { id: 17, name: "Center Well", seed: 1181, garbage: ["####.#####", "####.#####"], goal: 9, tick: 590 },
    { id: 18, name: "Split Wells", seed: 1191, garbage: ["##.####.##", "##.####.##"], goal: 10, tick: 580 },
    { id: 19, name: "Three Deep", seed: 1193, garbage: ["#########.", "#########.", "#########."], goal: 10, tick: 570 },
    { id: 20, name: "Boss · Ten Lines", seed: 1197, garbage: ["#########.", "#########.", "#########."], goal: 10, tick: 560, mods: { garbageEvery: 10 } },
    /* 21-30 · Fast Hands */
    { id: 21, name: "Quick Drop", seed: 1211, garbage: ["#########."], goal: 10, tick: 550 },
    { id: 22, name: "Wide Load", seed: 1223, garbage: ["########..", "########.."], goal: 11, tick: 540 },
    { id: 23, name: "Left Edge", seed: 1227, garbage: [".#########", ".#########", ".#########"], goal: 11, tick: 530 },
    { id: 24, name: "Mid Well", seed: 1229, garbage: ["####.#####", "####.#####", "####.#####"], goal: 11, tick: 520 },
    { id: 25, name: "Twin Split", seed: 1233, garbage: ["##.####.##", "##.####.##", "##.####.##"], goal: 12, tick: 510 },
    { id: 26, name: "Stair Two", seed: 1239, garbage: ["#########.", "########..", "#########."], goal: 12, tick: 500 },
    { id: 27, name: "Deep Nine", seed: 1241, garbage: ["#########.", "#########.", "#########."], goal: 12, tick: 492 },
    { id: 28, name: "Four High", seed: 1251, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 13, tick: 484 },
    { id: 29, name: "Wide Four", seed: 1257, garbage: ["########..", "########..", "########.."], goal: 13, tick: 476 },
    { id: 30, name: "Boss · Pressure", seed: 1263, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 14, tick: 468, mods: { garbageEvery: 9 } },
    /* 31-40 · Garbage Yard */
    { id: 31, name: "Junk Stack", seed: 1269, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 13, tick: 460 },
    { id: 32, name: "Wide Junk", seed: 1271, garbage: ["########..", "########..", "########..", "########.."], goal: 14, tick: 452 },
    { id: 33, name: "Split Junk", seed: 1277, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 14, tick: 444 },
    { id: 34, name: "Center Junk", seed: 1281, garbage: ["####.#####", "####.#####", "####.#####", "####.#####"], goal: 14, tick: 436 },
    { id: 35, name: "Five High", seed: 1283, bag: "SSZ", garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 15, tick: 428 },
    { id: 36, name: "Wide Five", seed: 1293, garbage: ["..########", "..########", "..########", "..########", "..########"], goal: 15, tick: 420 },
    { id: 37, name: "Mixed Five", seed: 1307, garbage: ["#########.", "########..", "#########.", "########.."], goal: 15, tick: 414 },
    { id: 38, name: "Split Five", seed: 1311, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 16, tick: 408 },
    { id: 39, name: "Deep Five", seed: 1313, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 16, tick: 402 },
    { id: 40, name: "Boss · Yard Master", seed: 1317, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 17, tick: 396, mods: { garbageEvery: 8 } },
    /* 41-50 · Narrow Wells */
    { id: 41, name: "Needle Left", seed: 1331, garbage: [".#########", ".#########", ".#########", ".#########", ".#########"], goal: 16, tick: 390 },
    { id: 42, name: "Needle Right", seed: 1337, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 16, tick: 384 },
    { id: 43, name: "Needle Mid", seed: 1347, garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 17, tick: 378 },
    { id: 44, name: "Needle Six", seed: 1349, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 17, tick: 372 },
    { id: 45, name: "Double Needle", seed: 1353, bag: "SSZZ", garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 17, tick: 366 },
    { id: 46, name: "Needle Off", seed: 1359, garbage: ["##.#######", "##.#######", "##.#######", "##.#######", "##.#######", "##.#######"], goal: 18, tick: 360 },
    { id: 47, name: "Needle Seven", seed: 1367, garbage: ["#######.##", "#######.##", "#######.##", "#######.##", "#######.##", "#######.##"], goal: 18, tick: 355 },
    { id: 48, name: "Wide Six", seed: 1373, garbage: ["####..####", "####..####", "####..####", "####..####", "####..####", "####..####"], goal: 18, tick: 350 },
    { id: 49, name: "Needle Deep", seed: 1379, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 19, tick: 345 },
    { id: 50, name: "Boss · Needle Wall", seed: 1383, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 20, tick: 340, mods: { garbageEvery: 8 } },
    /* 51-60 · Double Well */
    { id: 51, name: "Two Ways", seed: 1389, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 19, tick: 336 },
    { id: 52, name: "Two Ways Six", seed: 1397, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 19, tick: 332 },
    { id: 53, name: "Split High", seed: 1401, garbage: ["#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#"], goal: 20, tick: 328 },
    { id: 54, name: "Split Mix", seed: 1409, garbage: ["##..####.#", "##..####.#", "##..####.#", "##..####.#", "##..####.#", "##..####.#"], goal: 20, tick: 324 },
    { id: 55, name: "Seven Split", seed: 1419, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 20, tick: 320 },
    { id: 56, name: "Balanced", seed: 1421, garbage: ["#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#"], goal: 21, tick: 316 },
    { id: 57, name: "Seven Deep", seed: 1431, garbage: ["##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##"], goal: 21, tick: 312 },
    { id: 58, name: "Seven Wide", seed: 1433, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 21, tick: 308 },
    { id: 59, name: "Split Nine", seed: 1439, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 22, tick: 304 },
    { id: 60, name: "Boss · Twin Towers", seed: 1443, bag: "SZO", garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 22, tick: 300, mods: { garbageEvery: 7 } },
    /* 61-70 · Pressure Cooker */
    { id: 61, name: "Heat Up", seed: 1449, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 22, tick: 296 },
    { id: 62, name: "Steam", seed: 1457, garbage: ["########..", "########..", "########..", "########..", "########..", "########.."], goal: 22, tick: 292 },
    { id: 63, name: "Boil", seed: 1461, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 23, tick: 288 },
    { id: 64, name: "Valve", seed: 1463, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 23, tick: 284 },
    { id: 65, name: "Pressure", seed: 1467, garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 23, tick: 280 },
    { id: 66, name: "Gauge", seed: 1479, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 24, tick: 276 },
    { id: 67, name: "Release", seed: 1487, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 24, tick: 272 },
    { id: 68, name: "Eight High", seed: 1491, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 24, tick: 268 },
    { id: 69, name: "Critical", seed: 1499, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 25, tick: 264 },
    { id: 70, name: "Boss · Meltdown", seed: 1503, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 25, tick: 260, mods: { garbageEvery: 7 } },
    /* 71-80 · Speed Demon */
    { id: 71, name: "Rush", seed: 1509, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 25, tick: 256 },
    { id: 72, name: "Blur", seed: 1521, garbage: ["########..", "########..", "########..", "########..", "########..", "########.."], goal: 25, tick: 252 },
    { id: 73, name: "Dash", seed: 1523, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 26, tick: 248 },
    { id: 74, name: "Sprint", seed: 1541, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 26, tick: 244 },
    { id: 75, name: "Overdrive", seed: 1547, bag: "ZZSS", garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 26, tick: 240 },
    { id: 76, name: "Redline", seed: 1557, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 27, tick: 236 },
    { id: 77, name: "Nitro", seed: 1563, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 27, tick: 232 },
    { id: 78, name: "Turbo", seed: 1569, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 27, tick: 228 },
    { id: 79, name: "Terminal", seed: 1571, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 28, tick: 224 },
    { id: 80, name: "Boss · Speed Demon", seed: 1577, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 28, tick: 220, mods: { garbageEvery: 6 } },
    /* 81-90 · Skyscraper */
    { id: 81, name: "Tall Order", seed: 1587, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 27, tick: 216 },
    { id: 82, name: "High Rise", seed: 1593, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 27, tick: 212 },
    { id: 83, name: "Skyline", seed: 1599, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 28, tick: 208 },
    { id: 84, name: "Penthouse", seed: 1601, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 28, tick: 204 },
    { id: 85, name: "Spire", seed: 1607, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 28, tick: 200 },
    { id: 86, name: "Summit", seed: 1613, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 29, tick: 196 },
    { id: 87, name: "Apex", seed: 1617, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 29, tick: 192 },
    { id: 88, name: "Zenith", seed: 1619, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 29, tick: 190 },
    { id: 89, name: "Stratos", seed: 1631, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 187 },
    { id: 90, name: "Boss · Skyscraper", seed: 1641, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 184, mods: { garbageEvery: 6 } },
    /* 91-100 · Grandmaster */
    { id: 91, name: "Grandmaster", seed: 1643, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 29, tick: 180 },
    { id: 92, name: "Iron Stack", seed: 1647, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 29, tick: 176 },
    { id: 93, name: "Steel Well", seed: 1653, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 30, tick: 172 },
    { id: 94, name: "Cold Precision", seed: 1659, garbage: ["####..####", "####..####", "####..####", "####..####", "####..####", "####..####", "####..####", "####..####"], goal: 30, tick: 168 },
    { id: 95, name: "No Margin", seed: 1661, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 164 },
    { id: 96, name: "Last Stretch", seed: 1673, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 30, tick: 160 },
    { id: 97, name: "Final Form", seed: 1677, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 31, tick: 156 },
    { id: 98, name: "Overclock", seed: 1683, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 31, tick: 150 },
    { id: 99, name: "The Edge", seed: 1691, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 32, tick: 145 },
    { id: 100, name: "Boss · Tetris Master", seed: 1701, bag: "SSZZ", garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 34, tick: 135, mods: { garbageEvery: 5 } },
];

/* RNG deterministik untuk generator endless (mulberry32). */
function seedRng(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
/* Garbage endless: sumur sejajar (tidak pernah tertutup) supaya tetap bisa diselesaikan. */
function endlessGarbage(r, rows, wellCount) {
    if (rows <= 0) return [];
    const wells = [];
    let x = 1 + Math.floor(r() * 2);
    for (let i = 0; i < wellCount && x <= COLS - 3; i++) {
        const w = r() < 0.55 ? 1 : 2;
        wells.push({ x, w });
        x += w + 2 + Math.floor(r() * 3);
    }
    if (!wells.length) wells.push({ x: 4, w: 1 });
    const out = [];
    for (let y = 0; y < rows; y++) {
        const chars = new Array(COLS).fill("#");
        for (const wl of wells) for (let k = 0; k < wl.w && wl.x + k < COLS; k++) chars[wl.x + k] = ".";
        out.push(chars.join(""));
    }
    return out;
}
function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_TOTAL + 1, levelNum | 0);
    const tier = n - CAMPAIGN_TOTAL;
    const seed = (n * 2654435761) >>> 0;
    const r = seedRng(seed);
    const rows = Math.min(10, 5 + Math.floor(tier / 10));
    const wellCount = tier >= 25 ? 2 : 1;
    return {
        id: n, name: "Endless " + tier, endless: true, seed,
        garbage: endlessGarbage(r, rows, wellCount),
        goal: Math.min(40, 26 + Math.floor(tier / 4)),
        tick: Math.max(80, 150 - tier * 2),
        mods: tier >= 20 ? { garbageEvery: Math.max(5, 12 - Math.floor(tier / 15)) } : {},
    };
}
function levelDefFor(level) {
    const n = Math.max(1, Math.min(9999, Math.round(Number(level) || 1)));
    return n <= CAMPAIGN_TOTAL ? LEVELS[n - 1] : generateEndlessLevel(n);
}

/* Progress campaign versioned. Save lama (best score / level acak) diabaikan & dibersihkan. */
function freshCampaign() { return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 }; }
function loadCampaign() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked)) || 1)),
                bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel)) || 0),
                bestScore: Math.max(0, Math.floor(Number(raw.bestScore)) || 0),
            };
        }
    } catch (_) { /* storage blocked or corrupt save */ }
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) { /* ignore */ }
    return freshCampaign();
}
function saveCampaign(c) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: CAMPAIGN_SCHEMA, unlocked: c.unlocked, bestLevel: c.bestLevel, bestScore: c.bestScore }));
        // Mirror ke bestKey manifest supaya chip "best" di launcher tetap terisi.
        localStorage.setItem(BEST_KEY, String(c.bestScore));
    } catch (_) { /* ignore */ }
}

export const TEST = { LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, levelDefFor, generateEndlessLevel };

/* ---------- bot: heuristic klasik (height/holes/bumpiness/clears) ---------- */
function simulate(board, m, x) {
    let y = -4;
    if (collide(board, m, x, y)) return null;
    while (!collide(board, m, x, y + 1)) y++;
    const b = board.map((r) => r.slice());
    let dead = false;
    eachCell(m, x, y, (bx, by) => { if (by < 0) dead = true; else b[by][bx] = { t: "X" }; });
    if (dead) return null;
    const full = [];
    for (let r = 0; r < ROWS; r++) if (b[r].every((c) => c)) full.push(r);
    const nb = b.filter((_, r) => !full.includes(r));
    while (nb.length < ROWS) nb.unshift(emptyRow());
    const h = new Array(COLS).fill(0);
    let holes = 0;
    for (let cx = 0; cx < COLS; cx++) {
        let seen = false;
        for (let r = 0; r < ROWS; r++) {
            if (nb[r][cx]) { if (!seen) h[cx] = ROWS - r; seen = true; }
            else if (seen) holes++;
        }
    }
    const agg = h.reduce((s, v) => s + v, 0);
    let bump = 0;
    for (let cx = 0; cx < COLS - 1; cx++) bump += Math.abs(h[cx] - h[cx + 1]);
    const score = 0.76 * full.length - 0.51 * agg - 0.9 * holes - 0.18 * bump + (Math.random() - 0.5) * 0.25;
    return { score };
}
function botPlan(p) {
    let best = null, m = p.piece.m;
    const seen = new Set();
    for (let r = 0; r < 4; r++) {
        const sig = m.map((row) => row.join("")).join("|");
        if (!seen.has(sig)) {
            seen.add(sig);
            for (let x = -3; x < COLS; x++) {
                const res = simulate(p.board, m, x);
                if (res && (!best || res.score > best.score)) best = { rot: r, x, score: res.score };
            }
        }
        m = rotateCW(m);
    }
    if (!best) best = { rot: 0, x: p.piece.x };
    return { pieceId: p.piece.id, rot: best.rot, x: best.x };
}

/* ============================================================= */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = online ? Boolean(room.isHost) : true;
    const myActor = online && !room.isHost ? 1 : 0;
    const authority = () => !online || isHost;
    let roomData = room?.room || null;
    let state = null;

    /* ---------- UI state (lokal, tidak diserialisasi) ---------- */
    const ui = { cheatsOpen: false, cheat: { slow: false, freeze: false, easy: false, guard: false } };
    let helpOpen = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("tetrisHelpSeen") === "1"; } catch (_) { }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("tetrisHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }
    const anyCheatOn = () => Object.values(ui.cheat).some(Boolean);
    let campaign = loadCampaign();
    let best = campaign.bestScore;

    /* ---------- timers terlacak (dibekukan saat pause, dibersihkan saat destroy) ---------- */
    const T = { grav: [null, null], bot: null, misc: new Set(), hello: null, pub: null, toast: null, repeats: new Map() };
    const offs = [];
    const nowMs = () => Date.now();
    let pausedAt = 0, toastLeft = 0, toastAt = 0;
    function after(ms, fn) {
        const rec = { fn, left: ms, at: 0, id: null };
        rec.arm = () => {
            rec.at = nowMs();
            rec.id = setTimeout(() => { T.misc.delete(rec); rec.id = null; fn(); }, Math.max(0, rec.left));
        };
        rec.arm();
        T.misc.add(rec);
        return rec;
    }
    function freezeTimers() {
        const t = nowMs();
        for (const rec of T.misc) {
            if (rec.id == null) continue;
            rec.left = Math.max(0, rec.left - (t - rec.at));
            clearTimeout(rec.id); rec.id = null;
        }
        if (T.pub) { clearTimeout(T.pub); T.pub = null; }
        if (T.toast) { toastLeft = Math.max(0, toastLeft - (t - toastAt)); clearTimeout(T.toast); T.toast = null; }
    }
    function thawTimers() {
        for (const rec of T.misc) if (rec.id == null) rec.arm();
        if (!T.toast && toastLeft > 0) armToast();
    }
    function shiftAnchors(delta) {
        if (typeof publish._last === "number") publish._last += delta;
        views.forEach((v) => { if (v.lastWheel) v.lastWheel += delta; });
    }
    function resetPauseState() {
        if (!pausedAt) return;
        pausedAt = 0;
        for (const rec of [...T.misc]) if (rec.id == null) T.misc.delete(rec);
        if (!T.toast && toastLeft > 0) { toastLeft = 0; toastEl.classList.remove("show"); }
    }
    function stopGrav(i) { clearTimeout(T.grav[i]); T.grav[i] = null; }
    function stopBot() { clearInterval(T.bot); T.bot = null; }
    function stopAll() { stopGrav(0); stopGrav(1); stopBot(); }

    /* ============================================================= */
    /* HTML + CSS (minimalis: netral gelap, 1 aksen, border tipis)    */
    /* ============================================================= */
    const shell = createGameShell(root, {
      prefix: "tx",
      boardClass: "tx-panel tx-board",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        /* Atribut legasi dipertahankan lewat keyAttrs agar selector lama
           tetap bekerja setelah elemen dipindah ke HUD. */
        keys: { level: "lv", score: "score", best: "best" },
        keyAttrs: { level: " data-hud-lv", score: " data-hud-score", best: " data-hud-best data-hudbest" },
        values: { lv: 1, score: 0, best },
      },
      info: [
        { raw: '<span class="tx-chip" data-hud="status"><i class="tx-dot"></i><b data-hud-status>Siap</b></span>' },
        { raw: '<span class="tx-chip" data-hud="mode">Pilih mode</span>' },
        { raw: '<span class="tx-chip">LINE <b data-hud-lines>0</b></span>' },
        { raw: '<span class="tx-chip" data-hud="goal"></span>' },
        { raw: '<span class="tx-chip" data-hud="first" hidden>FIRST —</span>' },
        { raw: '<span class="tx-chip warn" data-hud="cheat" hidden>CHEAT AKTIF</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const arena = mk("div", { class: "tx-arena solo", "data-arena": "" }, board);
          arena.insertAdjacentHTML("beforeend", boardColHTML(0) + boardColHTML(1));
          mk("div", { class: "tx-toast", "data-toast": "", role: "status" }, board);
          return {};
        },
      },
      overlays: {
        intro: {
          title: "Tetris",
          body: `<p class="sub">Pilih mode permainan. Skor terbaik: <b data-intro-best>0</b> · Campaign <b data-intro-campaign>1/100</b></p>
            <div class="tx-modecards">
              <button class="tx-modecard" type="button" data-act="solo"><b>Solo · Campaign</b><span>100 level handcrafted + endless 101+. Lanjut dari level tersimpan, kejar target line.</span></button>
              <button class="tx-modecard" type="button" data-act="bot"><b>Vs Bot</b><span>Balapan ${BATTLE_TARGET} line melawan bot. Siapa yang mulai duluan diacak.</span></button>
            </div>`,
          primary: "Cara bermain", primaryAction: "help",
        },
        lobby: {
          title: "Multiplayer",
          body: '<p class="sub"><span class="tx-spin"></span><span data-lobby-text>Menunggu lawan…</span></p><p class="sub">Posisi pemain (P1 kiri / P2 kanan) akan diacak saat pertandingan dimulai.</p>',
        },
        count: {
          title: "",
          body: '<div class="tx-count" data-count>3</div><div class="tx-countsub" data-count-sub></div>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        levelup: {
          title: "",
          body: '<div class="tx-card" data-levelup-card></div>',
        },
        over: {
          title: "",
          body: '<div class="tx-card" data-over-card></div>',
        },
        help: {
          title: "Cara bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Tujuan", items: [
              "Solo: campaign 100 level handcrafted + generator endless dari level 101. Capai target line tiap level; urutan balok, terrain garbage, dan kecepatan sudah ditentukan per level (deterministik) dan makin menantang.",
              "Vs Bot / Online: balapan 40 line. Lawan tumbang (top-out) = kamu menang. Clear 2+ baris sekaligus mengirim garbage ke lawan.",
              "Urutan balok kedua pemain identik (seed sama); yang jalan duluan & posisi P1/P2 diacak adil.",
            ] },
            { title: "Keyboard", items: [
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> geser · <span class="gui-kbd">↓</span> soft drop (+1/sel)',
              '<span class="gui-kbd">↑</span> / <span class="gui-kbd">X</span> putar searah jarum jam · <span class="gui-kbd">Z</span> putar balik',
              '<span class="gui-kbd">Space</span> hard drop (+2/sel) · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang',
              '<span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">Esc</span> tutup panel',
            ] },
            { title: "Mouse & mobile", items: [
              "Arahkan kursor → kolom sasaran ditandai. Klik = geser balok ke kolom itu; klik ganda / Shift+klik = hard drop. Klik kanan atau scroll = putar balok.",
              "Gunakan tombol virtual di bawah papan. Tahan ◀ ▶ ▼ untuk gerakan berulang.",
            ] },
            { title: "Skor", items: ["Clear 1/2/3/4 baris = 100/300/500/800 × level. Kecepatan naik seiring progres."] },
          ],
          note: "Tekan H untuk membuka panduan ini",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [
            { key: "cheat-toggle", value: "slow", label: "Gravitasi lambat ×2.5" },
            { key: "cheat-toggle", value: "freeze", label: "Bekukan gravitasi" },
            { key: "cheat-toggle", value: "easy", label: "Balok mudah" },
            { key: "cheat-toggle", value: "guard", label: "Kesempatan kedua" },
          ],
          cardActions: [
            { key: "cheat", value: "clearRow", label: "Hapus baris terbawah" },
            { key: "cheat", value: "skipLevel", label: "Lewati level", attrs: ' data-cheat-solo' },
            { key: "cheat", value: "garbage", label: "Kirim 2 garbage ke lawan", attrs: ' data-cheat-battle' },
          ],
          note: "Memakai cheat menandai permainan (skor tidak dicatat sebagai terbaik) dan dinonaktifkan saat online.",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "tx-pad", "data-pad": "" }, padEl);
          for (const [mv, label, d] of [
            ["left", "Geser kiri", "M15 6l-6 6 6 6"],
            ["rotate", "Putar", "M20.49 15a9 9 0 1 1-2.12-9.36L23 10"],
            ["right", "Geser kanan", "M9 6l6 6-6 6"],
            ["down", "Soft drop", "M6 9l6 6 6-6"],
            ["drop", "Hard drop", "M6 5l6 6 6-6M6 12l6 6 6-6"],
          ]) {
            const b = mk("button", { class: "tx-padbtn", type: "button", "data-mv": mv, "aria-label": label, title: label }, pad);
            b.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`);
          }
        },
      },
    });

    function boardColHTML(slot) {
        return `
    <div class="tx-col" data-col="${slot}">
      <div class="tx-colhead"><span class="tx-pname" data-pname>P${slot + 1}</span><span class="tx-gbadge" data-garbage hidden></span></div>
      <div class="tx-nextrow"><span class="tx-nextlabel">Next</span><span data-nextrow style="display:flex;gap:5px"></span></div>
      <div class="tx-bwrap">
        <svg class="tx-board" viewBox="0 0 ${COLS * CELL} ${ROWS * CELL}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Papan Tetris pemain ${slot + 1}">
          <g data-grid></g><g data-cells></g><g data-ghost></g><g data-piece class="tx-pieceg"></g>
          <rect data-aim class="tx-aim" x="0" y="0" width="${CELL}" height="${ROWS * CELL}" hidden></rect>
        </svg>
        <div class="tx-dead" data-dead hidden>TOP OUT</div>
      </div>
      <div class="tx-colstats"><span>Skor <b data-score>0</b></span><span>Line <b data-lines>0</b></span></div>
    </div>`;
    }

    /* ---------- refs & views ---------- */
    const $ = (s) => root.querySelector(s);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const board = $("[data-board]");
    const arena = $("[data-arena]");
    const toastEl = $("[data-toast]");
    const hud = {
        status: $("[data-hud-status]"), mode: $('[data-hud="mode"]'), lv: $("[data-hud-lv] b"),
        chipLv: $('[data-chip="lv"]'), score: $("[data-hud-score] b"), lines: $("[data-hud-lines]"),
        goal: $('[data-hud="goal"]'), first: $('[data-hud="first"]'), best: $("[data-hud-best] b"),
        cheat: $('[data-hud="cheat"]'),
    };
    const btnCheats = $("[data-gui-hud] [data-cheats]");
    const btnPause = $("[data-gui-hud] [data-pause]");
    const btnRestart = $("[data-gui-hud] [data-restart]");
    const ov = {
        intro: $('[data-ov="intro"]'), lobby: $('[data-ov="lobby"]'), count: $('[data-ov="count"]'),
        pause: $('[data-ov="pause"]'), levelup: $('[data-ov="levelup"]'), over: $('[data-ov="over"]'),
        help: $('[data-ov="help"]'), cheats: $('[data-ov="cheats"]'),
    };
    function armToast() {
        if (!toastEl || toastLeft <= 0) return;
        toastAt = nowMs();
        T.toast = setTimeout(() => { T.toast = null; toastEl.classList.remove("show"); }, toastLeft);
    }

    const views = [0, 1].map((slot) => {
        const col = root.querySelector(`[data-col="${slot}"]`);
        const svg = col.querySelector(".tx-board");
        let g = "";
        for (let x = 1; x < COLS; x++) g += `<line x1="${x * CELL}" y1="0" x2="${x * CELL}" y2="${ROWS * CELL}" stroke="#ffffff08"/>`;
        for (let y = 1; y < ROWS; y++) g += `<line x1="0" y1="${y * CELL}" x2="${COLS * CELL}" y2="${y * CELL}" stroke="#ffffff08"/>`;
        svg.querySelector("[data-grid]").innerHTML = g;
        return {
            col, svg,
            cellsG: svg.querySelector("[data-cells]"), ghostG: svg.querySelector("[data-ghost]"),
            pieceG: svg.querySelector("[data-piece]"), aim: svg.querySelector("[data-aim]"),
            cellEls: new Map(), pieceSig: "", nextSig: "", lastWheel: 0,
            name: col.querySelector("[data-pname]"), gbadge: col.querySelector("[data-garbage]"),
            score: col.querySelector("[data-score]"), lines: col.querySelector("[data-lines]"),
            nextrow: col.querySelector("[data-nextrow]"), dead: col.querySelector("[data-dead]"),
        };
    });

    let ro = null;
    function fitBoards() {
        if (!board || !arena) return;
        const top = board.querySelector(".gui-board-top");
        const topH = top ? top.offsetHeight + 8 : 0;
        const cs = typeof getComputedStyle === "function" ? getComputedStyle(board) : null;
        const padY = cs ? (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) : 28;
        const padX = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 28;
        const h = board.clientHeight - padY - topH;
        const w = board.clientWidth - padX;
        if (h <= 0 || w <= 0) return;
        const battle = Boolean(state && (state.mode === "bot" || state.mode === "online"));
        const vw = (typeof window !== "undefined" && window.innerWidth) || 800;
        const vh = (typeof window !== "undefined" && window.innerHeight) || 600;
        const capW = battle ? Math.min(250, vw * 0.46) : Math.min(310, vw * 0.88);
        const capH = vh * (battle ? 0.26 : 0.30);
        const maxByH = Math.max(90, (h - 78) / 2);
        const maxByW = battle ? Math.max(90, (w - 14) / 2) : w;
        arena.style.setProperty("--tx-colw", Math.round(Math.max(110, Math.min(capW, capH, maxByH, maxByW))) + "px");
    }

    const mySlot = () => (online && state ? state.actorSlot[myActor] : 0);

    /* ---------- state factory ---------- */
    function freshPlayer(name, bot) {
        return {
            name, bot: Boolean(bot), board: emptyBoard(), piece: null, bag: [], queue: [], rng: 1, garbAcc: 0,
            score: 0, lines: 0, linesLevel: 0, pendingGarbage: 0, alive: true,
            clearing: null, clearNoScore: false, dropping: false, cheated: false, easy: false, guardUsed: false, plan: null,
        };
    }
    function baseState() {
        return {
            gid: 1, mode: null, phase: "intro", level: 1, goal: levelDefFor(1).goal, target: BATTLE_TARGET,
            first: 0, actorSlot: [0, 1], count: 0, winner: null, reason: "", seq: 1, names: { 1: null },
            players: [freshPlayer(playerName, false), freshPlayer("Lawan", false)],
        };
    }

    /* ============================================================= */
    /* RENDER — sel papan direkonsiliasi per-id supaya CSS transition */
    /* menganimasikan balok yang turun saat baris di-clear.           */
    /* ============================================================= */
    function cellRectLocal(color) {
        return `<rect x="1" y="1" width="${CELL - 2}" height="${CELL - 2}" rx="5" fill="${color}" stroke="#0b102077" stroke-width="1.5"/>`;
    }
    function syncBoard(view, p, slot) {
        const clearSet = p.clearing ? new Set(p.clearing) : null;
        const seen = new Set();
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
            const c = p.board[y][x];
            if (!c) continue;
            seen.add(c.id);
            let el = view.cellEls.get(c.id);
            if (!el) {
                el = document.createElementNS(NS, "g");
                el.setAttribute("class", "tx-cell is-new");
                el.innerHTML = cellRectLocal(colorOf(c.t));
                view.cellEls.set(c.id, el);
                view.cellsG.appendChild(el);
            }
            el.style.transform = `translate(${x * CELL}px,${y * CELL}px)`;
            el.classList.toggle("is-clearing", Boolean(clearSet && clearSet.has(y)));
        }
        for (const [id, el] of view.cellEls) if (!seen.has(id)) { el.remove(); view.cellEls.delete(id); }

        if (p.piece) {
            const sig = p.piece.t + p.piece.m.map((r) => r.join("")).join("|");
            if (sig !== view.pieceSig) {
                view.pieceSig = sig;
                let s = "";
                p.piece.m.forEach((row, y) => row.forEach((v, x) => { if (v) s += `<g transform="translate(${x * CELL},${y * CELL})">${cellRectLocal(colorOf(p.piece.t))}</g>`; }));
                view.pieceG.innerHTML = s;
            }
            view.pieceG.style.transform = `translate(${p.piece.x * CELL}px,${p.piece.y * CELL}px)`;
            const gy = dropY(p.board, p.piece);
            let gs = "";
            if (gy > p.piece.y) eachCell(p.piece.m, p.piece.x, gy, (bx, by) => {
                if (by >= 0) gs += `<rect x="${bx * CELL + 1}" y="${by * CELL + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="5" fill="${colorOf(p.piece.t)}" opacity="0.14" stroke="${colorOf(p.piece.t)}" stroke-opacity="0.4" stroke-width="1.5"/>`;
            });
            view.ghostG.innerHTML = gs;
        } else { view.pieceG.innerHTML = ""; view.pieceSig = ""; view.ghostG.innerHTML = ""; }

        const nsig = p.queue.join("");
        if (nsig !== view.nextSig) {
            view.nextSig = nsig;
            view.nextrow.innerHTML = p.queue.map((t) => {
                const m = PIECES[t].m, b = boundsOf(m), u = 10;
                const ox = (44 - (b.maxX - b.minX + 1) * u) / 2, oy = (28 - (b.maxY - b.minY + 1) * u) / 2;
                let s = "";
                m.forEach((row, y) => row.forEach((v, x) => { if (v) s += `<rect x="${ox + (x - b.minX) * u + 0.5}" y="${oy + (y - b.minY) * u + 0.5}" width="${u - 1}" height="${u - 1}" rx="2.5" fill="${PIECES[t].color}"/>`; }));
                return `<svg class="tx-mini" viewBox="0 0 44 28" aria-hidden="true">${s}</svg>`;
            }).join("");
        }

        const me = slot === mySlot() && state.mode;
        view.name.textContent = p.name + (me ? " · Kamu" : "");
        view.name.classList.toggle("me", Boolean(me));
        view.score.textContent = p.score;
        view.lines.textContent = state.mode === "solo" ? `${p.linesLevel}/${state.goal}` : `${p.lines}/${state.target}`;
        view.gbadge.hidden = !(p.pendingGarbage > 0);
        view.gbadge.textContent = `⚠ +${p.pendingGarbage}`;
        view.dead.hidden = p.alive || state.mode === "solo" || state.phase === "intro";
        if (slot !== mySlot() || state.phase !== "playing") view.aim.setAttribute("hidden", "");
    }

    let overKey = "", levelKey = "", countKey = "";
    function render() {
        if (!state) {
            hud.status.textContent = "Menghubungkan…";
            arena.style.visibility = "hidden";
            ov.lobby.hidden = false; ov.intro.hidden = true;
            return;
        }
        arena.style.visibility = "";
        const ph = state.phase, md = state.mode, p0 = state.players[0], p1 = state.players[1];
        const battle = md === "bot" || md === "online";
        const me = state.players[mySlot()] || p0;

        hud.status.textContent = { intro: "Siap", lobby: "Menunggu lawan", countdown: "Bersiap…", playing: "Bermain", paused: "Jeda", levelup: "Level selesai", over: "Selesai" }[ph] || "Siap";
        hud.mode.textContent = md === "solo" ? `Solo · Level ${state.level}` : md === "bot" ? "Vs Bot" : md === "online" ? "Online" : "Pilih mode";
        hud.lv.textContent = state.level > CAMPAIGN_TOTAL ? `${state.level} ∞` : String(state.level);
        hud.chipLv.hidden = battle;
        hud.score.textContent = String(me.score);
        hud.lines.textContent = battle ? `${me.lines}/${state.target}` : `${p0.linesLevel}/${state.goal}`;
        hud.goal.hidden = battle;
        hud.goal.textContent = `TARGET ${state.goal} LINE`;
        hud.first.hidden = !battle || ph === "intro";
        hud.first.textContent = `FIRST P${(state.first || 0) + 1}`;
        hud.best.textContent = String(best);
        hud.cheat.hidden = !p0.cheated || online;

        arena.classList.toggle("solo", !battle);
        arena.classList.toggle("battle", battle);
        views[1].col.hidden = !battle;
        syncBoard(views[0], p0, 0);
        if (battle) syncBoard(views[1], p1, 1);
        fitBoards();
        $("[data-intro-best]").textContent = best;
        $("[data-intro-campaign]").textContent = campaign.unlocked > CAMPAIGN_TOTAL ? `Endless ${campaign.unlocked}` : `${campaign.unlocked}/${CAMPAIGN_TOTAL}`;

        btnCheats.hidden = online;
        btnCheats.classList.toggle("on", anyCheatOn());
        btnPause.hidden = online || (ph !== "playing" && ph !== "paused");
        const pLabel = btnPause.querySelector(".gui-btn-label");
        if (pLabel) pLabel.textContent = ph === "paused" ? "Resume" : "Pause";
        btnPause.setAttribute("aria-label", ph === "paused" ? "Resume" : "Pause");
        btnPause.title = ph === "paused" ? "Resume (P)" : "Pause (P)";
        btnRestart.hidden = online ? !(isHost && ph === "over") : !(md && ph !== "intro" && ph !== "countdown");

        const quiet = helpOpen || ui.cheatsOpen;
        ov.intro.hidden = ph !== "intro" || quiet;
        ov.lobby.hidden = ph !== "lobby" || quiet;
        ov.count.hidden = ph !== "countdown" || quiet;
        ov.pause.hidden = ph !== "paused" || quiet;
        ov.levelup.hidden = ph !== "levelup" || quiet;
        ov.over.hidden = ph !== "over" || quiet;
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !ui.cheatsOpen || online || helpOpen;
        $("[data-lobby-text]").textContent = isHost ? "Menunggu lawan bergabung…" : "Menunggu host memulai…";

        if (ph === "countdown") {
            const key = `${state.count}|${state.first}|${state.actorSlot.join("")}|${p1.name}`;
            if (key !== countKey) {
                countKey = key;
                $("[data-count]").textContent = state.count;
                const ms = mySlot();
                $("[data-count-sub]").innerHTML =
                    `Posisi diacak: kamu <b>P${ms + 1}</b> (${ms === 0 ? "kiri" : "kanan"})<br>` +
                    `🎲 <b>${esc(state.players[state.first].name)}</b> jalan duluan (head-start ${HEADSTART_MS / 1000} detik)`;
            }
        }
        if (ph === "levelup") {
            const key = `${state.level}|${p0.score}|${p0.lines}`;
            if (key !== levelKey) {
                levelKey = key;
                const next = levelDefFor(state.level + 1);
                $("[data-levelup-card]").innerHTML = `
          <h3 class="tx-ovtitle win">Level ${state.level} selesai!</h3>
          <p class="tx-stats">Skor ${p0.score} · Total line ${p0.lines}${p0.cheated ? " · (cheat)" : ""}</p>
          <p class="tx-ovsub">Berikutnya: <b>${esc(next.name)}</b> · target ${next.goal} line${next.endless ? " · mode endless" : ""}.</p>
          <div class="tx-cardbtns"><button class="tx-btn pri" type="button" data-act="next-level">${state.level >= CAMPAIGN_TOTAL ? "Masuk Endless →" : "Level berikutnya →"}</button></div>`;
            }
        }
        if (ph === "over") {
            const key = `${state.gid}|${state.winner}|${state.reason}|${p0.score}|${p1.score}`;
            if (key !== overKey) {
                overKey = key;
                const ms = mySlot();
                const win = battle ? state.winner === ms : false;
                const title = battle ? (win ? "Kamu menang! 🎉" : "Kamu kalah") : "Game over";
                const stats = battle
                    ? `Kamu: ${state.players[ms].score} pts · ${state.players[ms].lines} line<br>Lawan: ${state.players[1 - ms].score} pts · ${state.players[1 - ms].lines} line`
                    : `Skor ${p0.score} · Line ${p0.lines} · Level ${state.level}${p0.cheated ? "<br><small>(cheat — skor tidak dicatat)</small>" : `<br>Terbaik ${best}`}`;
                let btns;
                if (online) btns = isHost
                    ? `<button class="tx-btn pri" type="button" data-act="rematch">Rematch (acak ulang)</button>`
                    : `<button class="tx-btn pri" type="button" data-act="ask-rematch">Minta rematch</button>`;
                else btns = `<button class="tx-btn pri" type="button" data-act="again">Main lagi</button><button class="tx-btn" type="button" data-act="menu">Ganti mode</button>`;
                $("[data-over-card]").innerHTML = `
          <h3 class="tx-ovtitle ${battle ? (win ? "win" : "lose") : "lose"}">${title}</h3>
          <p class="tx-ovsub">${esc(state.reason)}</p>
          <p class="tx-stats">${stats}</p>
          <div class="tx-cardbtns">${btns}</div>`;
            }
        }
        root.querySelectorAll("[data-cheat-toggle]").forEach((c) => {
        const on = !!ui.cheat[c.dataset.cheatToggle];
        c.classList.toggle("on", on);
        const em = c.querySelector("em");
        if (em) em.textContent = on ? "ON" : "OFF";
    });
        $("[data-cheat-solo]").hidden = md !== "solo";
        $("[data-cheat-battle]").hidden = md !== "bot";
    }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    function publish() {
        render();
        if (!(online && isHost)) return;
        const now = nowMs();
        const send = () => { T.pub = null; publish._last = nowMs(); room.publishState(state).catch(console.warn); };
        if (now - (publish._last || 0) >= 90) send();
        else if (!T.pub) T.pub = setTimeout(send, 90 - (now - publish._last));
    }

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        if (T.toast) { clearTimeout(T.toast); T.toast = null; }
        toastLeft = 2400; armToast();
    }

    /* ============================================================= */
    /* GAME FLOW                                                      */
    /* ============================================================= */
    function tickMsFor(p) {
        if (state.mode === "solo") {
            const def = levelDefFor(state.level);
            const ramp = Math.min(40, Math.floor(p.linesLevel / 4) * 4);
            return Math.max(75, Math.round(def.tick - ramp));
        }
        const sl = 1 + Math.floor(p.lines / 6);
        return Math.max(110, 680 - (sl - 1) * 70);
    }
    function scheduleGrav(i) {
        stopGrav(i);
        if (!authority() || !state || state.phase !== "playing") return;
        const p = state.players[i];
        if (!p || !p.alive || p.bot || !p.piece || p.dropping || p.clearing) return;
        if (!online && i === 0 && ui.cheat.freeze) return;
        let ms = tickMsFor(p);
        if (!online && i === 0 && ui.cheat.slow) ms = Math.round(ms * 2.5);
        T.grav[i] = setTimeout(() => gravity(i), ms);
    }
    function gravity(i) {
        if (!state || state.phase !== "playing") return;
        const p = state.players[i];
        if (!p || !p.piece || p.dropping || p.clearing) return;
        if (!collide(p.board, p.piece.m, p.piece.x, p.piece.y + 1)) { p.piece.y++; publish(); scheduleGrav(i); }
        else lockPiece(i);
    }

    function spawn(i) {
        const p = state.players[i];
        fillQueue(p);
        const t = p.queue.shift();
        p.queue.push(drawBag(p));
        const m = PIECES[t].m.map((r) => r.slice());
        const x = Math.floor((COLS - m[0].length) / 2);
        if (!collide(p.board, m, x, 0)) p.piece = { t, m, x, y: 0, id: state.seq++ };
        else if (!collide(p.board, m, x, -1)) p.piece = { t, m, x, y: -1, id: state.seq++ };
        else { p.piece = null; return false; }
        p.plan = null;
        return true;
    }

    /* Setup level deterministik: seed bag, opening pieces, garbage preset. */
    function applyLevelSetup(p, level) {
        const def = levelDefFor(level);
        p.rng = def.seed >>> 0;
        p.garbAcc = 0;
        if (def.bag) p.bag = def.bag.split("").reverse(); // pop() -> urutan main
        const rows = def.garbage || [];
        for (let i = 0; i < rows.length; i++) {
            const y = ROWS - rows.length + i;
            for (let x = 0; x < COLS; x++) if (rows[i][x] === "#") p.board[y][x] = { t: "G", id: state.seq++ };
        }
        return def;
    }
    /* Tekanan garbage opsional: sumur tetap sama tiap baris supaya tetap fair. */
    function applySoloPressure(p, lines) {
        const def = levelDefFor(state.level);
        const every = def.mods && def.mods.garbageEvery;
        if (!every) return;
        p.garbAcc = (p.garbAcc || 0) + lines;
        let injected = 0;
        while (p.garbAcc >= every && injected < 3) {
            p.garbAcc -= every;
            if (p.board[0].some((c) => c)) break; // jangan buang tumpukan puncak
            p.board.shift();
            const row = emptyRow();
            const hole = (def.seed >>> 3) % COLS;
            for (let x = 0; x < COLS; x++) if (x !== hole) row[x] = { t: "G", id: state.seq++ };
            p.board.push(row);
            injected++;
        }
    }

    function startSolo(level, carry) {
        resetPauseState();
        stopAll();
        state.gid++;
        state.mode = "solo";
        state.level = Math.max(1, Math.min(9999, level | 0));
        const def = levelDefFor(state.level);
        state.goal = def.goal;
        state.winner = null; state.reason = "";
        const old = state.players[0];
        const p = freshPlayer(playerName, false);
        if (carry) { p.score = old.score; p.lines = old.lines; p.cheated = old.cheated; }
        p.easy = ui.cheat.easy;
        if (anyCheatOn()) p.cheated = true;
        state.players = [p, freshPlayer("—", false)];
        applyLevelSetup(p, state.level);
        fillQueue(p);
        state.phase = "playing";
        spawn(0);
        publish();
        scheduleGrav(0);
        toast(`Level ${state.level}${def.endless ? " ∞" : ""}: ${def.name} · target ${state.goal} line`);
    }

    function resetBattle(md) {
        resetPauseState();
        stopAll();
        state.gid++;
        state.mode = md; state.target = BATTLE_TARGET;
        state.first = Math.random() < 0.5 ? 0 : 1;                                  // 🎲 siapa jalan duluan
        state.actorSlot = md === "online" && Math.random() < 0.5 ? [1, 0] : [0, 1]; // 🎲 posisi P1/P2
        const seed = (Math.random() * 2 ** 31) | 0;
        const names = md === "online"
            ? [null, null].map((_, slot) => slot === state.actorSlot[0] ? playerName : (state.names?.[1] || "Lawan"))
            : [playerName, "Bot"];
        state.players = names.map((n, idx) => {
            const p = freshPlayer(n || "Lawan", md === "bot" && idx === 1);
            p.rng = seed; // seed sama → urutan balok identik
            fillQueue(p);
            return p;
        });
        if (md !== "online") { state.players[0].easy = ui.cheat.easy; if (anyCheatOn()) state.players[0].cheated = true; }
        state.phase = "countdown"; state.count = 3; state.winner = null; state.reason = "";
        publish();
        const gid = state.gid;
        after(800, () => {
            if (state.gid !== gid) return; state.count = 2; publish();
            after(800, () => {
                if (state.gid !== gid) return; state.count = 1; publish();
                after(800, () => { if (state.gid !== gid) return; beginBattlePlay(); });
            });
        });
    }
    function beginBattlePlay() {
        state.phase = "playing";
        publish();
        const f = state.first, o = 1 - f;
        scheduleGrav(f);
        after(HEADSTART_MS, () => scheduleGrav(o));
        if (state.mode === "bot") {
            if (f === 1) startBotLoop();
            else after(HEADSTART_MS, startBotLoop);
        }
        toast(`🎲 ${state.players[f].name} jalan duluan!`);
    }
    function startBotLoop() { stopBot(); T.bot = setInterval(botTick, 170); }
    function botTick() {
        if (!state || state.mode !== "bot" || state.phase !== "playing") return;
        const p = state.players[1];
        if (!p.alive || !p.piece || p.dropping || p.clearing) return;
        if (Math.random() < 0.1) return; // sedikit "ragu" supaya bisa dikalahkan
        if (!p.plan || p.plan.pieceId !== p.piece.id) p.plan = botPlan(p);
        if (p.plan.rot > 0) { const ok = doRotate(1, 1); p.plan.rot--; if (!ok) p.plan = null; return; }
        if (p.piece.x !== p.plan.x) {
            const bx = p.piece.x;
            doMove(1, Math.sign(p.plan.x - bx));
            if (p.piece && p.piece.x === bx) doHard(1);
            return;
        }
        doHard(1);
    }

    function lockPiece(i) {
        const p = state.players[i];
        if (!state || state.phase !== "playing" || !p.piece) return;
        stopGrav(i);
        let top = false;
        eachCell(p.piece.m, p.piece.x, p.piece.y, (bx, by) => {
            if (by < 0) top = true;
            else p.board[by][bx] = { t: p.piece.t, id: state.seq++ };
        });
        p.piece = null;
        if (top) { handleDeath(i, "Tumpukan mencapai puncak."); return; }
        const rows = [];
        for (let y = 0; y < ROWS; y++) if (p.board[y].every((c) => c)) rows.push(y);
        if (rows.length) {
            p.clearing = rows; // fase animasi flash + shrink
            publish();
            const gid = state.gid;
            after(CLEAR_MS, () => { if (state.gid === gid) collapse(i, rows); });
        } else afterLock(i);
    }
    function collapse(i, rows) {
        const p = state.players[i];
        const noScore = p.clearNoScore;
        p.clearNoScore = false;
        p.board = p.board.filter((_, y) => !rows.includes(y));
        while (p.board.length < ROWS) p.board.unshift(emptyRow());
        p.clearing = null; // sel survivor bergeser turun → dianimasikan CSS transition
        if (!noScore) {
            const n = rows.length;
            p.lines += n; p.linesLevel += n;
            p.score += LINE_PTS[n] * (state.mode === "solo" ? state.level : 1);
            if (state.mode === "solo") {
                if (p.linesLevel >= state.goal) { levelComplete(); return; }
                applySoloPressure(p, n);
            } else {
                if (n >= 2) {
                    state.players[1 - i].pendingGarbage += n - 1;
                    if (1 - i === mySlot()) toast(`⚠ Garbage +${n - 1} masuk!`);
                }
                if (p.lines >= state.target) { endBattle(i, `${p.name} mencapai ${state.target} line.`); return; }
            }
        }
        afterLock(i);
    }
    function applyGarbage(p) {
        const n = p.pendingGarbage;
        p.pendingGarbage = 0;
        const hole = Math.floor(Math.random() * COLS);
        for (let k = 0; k < n; k++) {
            const top = p.board.shift();
            if (top.some((c) => c)) return false;
            const row = emptyRow();
            for (let x = 0; x < COLS; x++) if (x !== hole) row[x] = { t: "G", id: state.seq++ };
            p.board.push(row);
        }
        return true;
    }
    function afterLock(i) {
        const p = state.players[i];
        if (state.phase !== "playing") { publish(); return; }
        if (!p.piece) {
            if (state.mode !== "solo" && p.pendingGarbage > 0 && !applyGarbage(p)) { handleDeath(i, "Tertimbun garbage."); return; }
            if (!spawn(i)) { handleDeath(i, "Tidak ada ruang untuk balok baru."); return; }
        }
        publish();
        scheduleGrav(i);
    }
    function handleDeath(i, reason) {
        const p = state.players[i];
        if (state.mode === "solo" && ui.cheat.guard && !p.guardUsed) {
            p.guardUsed = true; p.cheated = true;
            p.board.splice(ROWS - 8, 8);
            while (p.board.length < ROWS) p.board.unshift(emptyRow());
            if (p.piece || spawn(i)) { toast("🛟 Kesempatan kedua dipakai!"); publish(); scheduleGrav(i); return; }
        }
        p.alive = false;
        stopAll();
        if (state.mode === "solo") {
            state.winner = null; state.reason = reason; state.phase = "over";
            commitProgress(state.level, p.score, false, p.cheated);
        } else {
            state.winner = 1 - i;
            state.reason = `${p.name} tumbang. ${reason}`;
            state.phase = "over";
        }
        publish();
    }
    function levelComplete() {
        stopAll();
        state.phase = "levelup";
        const p = state.players[0];
        commitProgress(state.level, p.score, true, p.cheated);
        publish();
    }
    function endBattle(winnerSlot, reason) {
        stopAll();
        state.winner = winnerSlot;
        state.reason = reason;
        state.phase = "over";
        publish();
    }
    /* Simpan progres campaign (unlock level berikutnya + best). Cheat/online tidak dicatat. */
    function commitProgress(levelNum, score, advance, cheated) {
        if (online || cheated) return;
        if (advance) {
            if (levelNum >= campaign.unlocked) campaign.unlocked = Math.min(9999, levelNum + 1);
            if (levelNum > campaign.bestLevel) campaign.bestLevel = levelNum;
        }
        if (score > campaign.bestScore) campaign.bestScore = score;
        best = campaign.bestScore;
        saveCampaign(campaign);
    }
    function backToMenu() {
        resetPauseState();
        stopAll();
        state.gid++;
        state.mode = null; state.phase = "intro";
        state.players = [freshPlayer(playerName, false), freshPlayer("Lawan", false)];
        publish();
    }
    function togglePause() {
        if (online || !state) return;
        if (state.phase === "playing") {
            pausedAt = nowMs();
            freezeTimers();
            stopAll();
            state.phase = "paused"; publish();
        } else if (state.phase === "paused") {
            const delta = Math.max(0, nowMs() - pausedAt);
            shiftAnchors(delta);   // Date.now()-anchor tidak "loncat" setelah jeda
            thawTimers();
            pausedAt = 0;
            state.phase = "playing"; publish();
            scheduleGrav(0); scheduleGrav(1);
            if (state.mode === "bot") startBotLoop();
        }
    }

    /* ============================================================= */
    /* AKSI (dipakai input lokal, bot, dan applyAction online)        */
    /* ============================================================= */
    function canAct(p) { return state && state.phase === "playing" && p && p.alive && p.piece && !p.dropping && !p.clearing; }
    function doMove(i, dx) {
        const p = state.players[i];
        if (!canAct(p)) return false;
        dx = dx < 0 ? -1 : 1;
        if (collide(p.board, p.piece.m, p.piece.x + dx, p.piece.y)) return false;
        p.piece.x += dx;
        publish();
        return true;
    }
    function doRotate(i, dir) {
        const p = state.players[i];
        if (!canAct(p)) return false;
        const nm = dir < 0 ? rotateCCW(p.piece.m) : rotateCW(p.piece.m);
        for (const dy of [0, -1]) for (const dx of [0, -1, 1, -2, 2]) {
            if (!collide(p.board, nm, p.piece.x + dx, p.piece.y + dy)) {
                p.piece.m = nm; p.piece.x += dx; p.piece.y += dy;
                publish();
                return true;
            }
        }
        return false;
    }
    function doSoft(i) {
        const p = state.players[i];
        if (!canAct(p)) return;
        if (!collide(p.board, p.piece.m, p.piece.x, p.piece.y + 1)) { p.piece.y++; p.score += 1; publish(); scheduleGrav(i); }
        else lockPiece(i);
    }
    function doHard(i) {
        const p = state.players[i];
        if (!canAct(p)) return;
        const gy = dropY(p.board, p.piece);
        if (gy > p.piece.y) {
            p.score += (gy - p.piece.y) * 2;
            p.piece.y = gy;          // transisi CSS .08s → animasi balok meluncur jatuh
            p.dropping = true;
            publish();
            const gid = state.gid, pid = p.piece.id;
            after(DROP_MS, () => {
                if (state.gid !== gid) return;
                const q = state.players[i];
                if (!q.piece || q.piece.id !== pid) return;
                q.dropping = false;
                lockPiece(i);
            });
        } else lockPiece(i);
    }
    function perform(a, i) {
        if (a.type === "move") doMove(i, a.dx);
        else if (a.type === "rot") doRotate(i, a.dir);
        else if (a.type === "soft") doSoft(i);
        else if (a.type === "hard") doHard(i);
    }

    function applyAction(action, actor) {
        if (!online || !isHost || !state || !action || typeof action !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        if (action.type === "hello") {
            const nm = typeof action.name === "string" ? action.name.slice(0, 18) : "Lawan";
            state.names[1] = nm || "Lawan";
            const s = state.actorSlot[1];
            if (state.players[s]) state.players[s].name = state.names[1];
            if (state.phase === "lobby") resetBattle("online");
            else publish();
            return;
        }
        if (action.type === "rematch") { if (state.phase === "over") resetBattle("online"); return; }
        if (!["move", "rot", "soft", "hard"].includes(action.type)) return;
        perform(action, state.actorSlot[actor]);
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        if (online && isHost) { applyAction(action, 0); return; }
        perform(action, 0);
    }

    /* ---------- cheat ---------- */
    function cheatMark() {
        if (!state || online) return;
        state.players[0].cheated = true;
    }
    function cheatAction(kind) {
        if (!state || online || state.phase !== "playing") return;
        const p = state.players[0];
        if (kind === "clearRow") {
            if (p.clearing || p.dropping) return;
            let r = -1;
            for (let y = ROWS - 1; y >= 0; y--) if (p.board[y].some((c) => c)) { r = y; break; }
            if (r < 0) { toast("Papan sudah kosong."); return; }
            cheatMark();
            p.clearing = [r]; p.clearNoScore = true;
            publish();
            const gid = state.gid;
            after(CLEAR_MS, () => { if (state.gid === gid) collapse(0, [r]); });
        } else if (kind === "skipLevel" && state.mode === "solo") {
            cheatMark();
            p.linesLevel = state.goal;
            levelComplete();
        } else if (kind === "garbage" && state.mode === "bot") {
            cheatMark();
            state.players[1].pendingGarbage += 2;
            toast("😈 2 garbage dikirim ke Bot!");
            publish();
        }
    }

    /* ============================================================= */
    /* INPUT                                                          */
    /* ============================================================= */
    function restartGame() {
        if (online) { if (isHost && state.phase === "over") resetBattle("online"); return; }
        if (state.mode === "solo") startSolo(state.level, false);
        else if (state.mode === "bot") resetBattle("bot");
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) ui.cheatsOpen = false;
        render();
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) {
            if (!online) { ui.cheatsOpen = !ui.cheatsOpen; if (ui.cheatsOpen) helpOpen = false; render(); }
            return;
        }
        if (t.closest("[data-cheats-close]")) { ui.cheatsOpen = false; render(); return; }
        const ct = t.closest("[data-cheat-toggle]");
        if (ct && !online) {
            const key = ct.dataset.cheatToggle;
            if (key in ui.cheat) {
                ui.cheat[key] = !ui.cheat[key];
                ct.classList.toggle("on", ui.cheat[key]);
                const em = ct.querySelector("em");
                if (em) em.textContent = ui.cheat[key] ? "ON" : "OFF";
                if (ui.cheat[key]) { cheatMark(); toast("Cheat aktif — skor tidak dicatat."); }
                if (state && state.mode) {
                    state.players[0].easy = ui.cheat.easy;
                    if (key === "freeze" || key === "slow") scheduleGrav(0);
                }
                publish();
            }
            return;
        }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const b = t.closest("[data-act],[data-cheat]");
        if (!b) return;
        if (b.dataset.cheat) { cheatAction(b.dataset.cheat); return; }
        const act = b.dataset.act;
        if (act === "solo") startSolo(campaign.unlocked, false);
        else if (act === "bot") resetBattle("bot");
        else if (act === "next-level") startSolo(state.level + 1, true);
        else if (act === "again") { state.mode === "solo" ? startSolo(state.level, false) : resetBattle(state.mode); }
        else if (act === "menu") backToMenu();
        else if (act === "rematch") resetBattle("online");
        else if (act === "ask-rematch") { submitAction({ type: "rematch" }); toast("Permintaan rematch dikirim…"); }
    }
    function handleChange(event) {
        const c = event.target.closest("[data-cheat-toggle]");
        if (!c || online) return;
        const key = c.dataset.cheatToggle;
        ui.cheat[key] = c.checked;
        if (c.checked) { cheatMark(); toast("Cheat aktif — skor tidak dicatat."); }
        if (state && state.mode) {
            state.players[0].easy = ui.cheat.easy;
            if (key === "freeze" || key === "slow") scheduleGrav(0);
        }
        publish();
    }

    /* keyboard (desktop): help → cheats → pause → Escape → aksi game */
    function onKey(e) {
        if (!root.isConnected || !state) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") {
            if (!helpOpen && !online) { ui.cheatsOpen = !ui.cheatsOpen; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyP") {
            if (!helpOpen && !ui.cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (ui.cheatsOpen) { ui.cheatsOpen = false; render(); }
            else if (state.phase === "paused") togglePause();
            e.preventDefault(); return;
        }
        if (c === "Enter") {
            if (helpOpen) toggleHelp(false);
            else if (ui.cheatsOpen) { ui.cheatsOpen = false; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyR" && !online) {
            if (!helpOpen && !ui.cheatsOpen) restartGame();
            e.preventDefault(); return;
        }
        if (helpOpen || ui.cheatsOpen) return;
        const gameKeys = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Space"];
        if (gameKeys.includes(c)) e.preventDefault();
        if (state.phase !== "playing") return;
        if (c === "ArrowLeft") submitAction({ type: "move", dx: -1 });
        else if (c === "ArrowRight") submitAction({ type: "move", dx: 1 });
        else if (c === "ArrowDown") submitAction({ type: "soft" });
        else if (c === "ArrowUp" || c === "KeyX") submitAction({ type: "rot", dir: 1 });
        else if (c === "KeyZ") submitAction({ type: "rot", dir: -1 });
        else if (c === "Space" && !e.repeat) submitAction({ type: "hard" });
    }

    /* mouse (desktop): aim kolom, klik = geser, dblclick/shift+klik = drop, klik kanan/scroll = putar */
    function colFromEvent(view, e) {
        const r = view.svg.getBoundingClientRect();
        return Math.max(0, Math.min(COLS - 1, Math.floor(((e.clientX - r.left) / r.width) * COLS)));
    }
    function slideToCol(col) {
        if (!state || state.phase !== "playing") return;
        const i = mySlot(), p = state.players[i];
        if (!canAct(p)) return;
        const b = boundsOf(p.piece.m);
        const want = col - Math.floor((b.minX + b.maxX) / 2);
        let moved = false;
        while (p.piece.x < want && !collide(p.board, p.piece.m, p.piece.x + 1, p.piece.y)) { p.piece.x++; moved = true; }
        while (p.piece.x > want && !collide(p.board, p.piece.m, p.piece.x - 1, p.piece.y)) { p.piece.x--; moved = true; }
        if (moved) publish();
    }
    views.forEach((view, slot) => {
        view.svg.addEventListener("pointermove", (e) => {
            if (e.pointerType !== "mouse" || !state || state.phase !== "playing" || slot !== mySlot()) { view.aim.setAttribute("hidden", ""); return; }
            view.aim.removeAttribute("hidden");
            view.aim.setAttribute("x", String(colFromEvent(view, e) * CELL));
        });
        view.svg.addEventListener("pointerleave", () => view.aim.setAttribute("hidden", ""));
        view.svg.addEventListener("click", (e) => {
            if (slot !== mySlot() || !state || state.mode == null) return;
            const col = colFromEvent(view, e);
            slideToCol(col);
            if (e.shiftKey) submitAction({ type: "hard" });
        });
        view.svg.addEventListener("dblclick", (e) => {
            if (slot !== mySlot()) return;
            e.preventDefault();
            slideToCol(colFromEvent(view, e));
            submitAction({ type: "hard" });
        });
        view.svg.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            if (slot === mySlot()) submitAction({ type: "rot", dir: 1 });
        });
        view.svg.addEventListener("wheel", (e) => {
            if (slot !== mySlot() || !state || state.phase !== "playing") return;
            e.preventDefault();
            const now = nowMs();
            if (now - view.lastWheel < 90) return;
            view.lastWheel = now;
            submitAction({ type: "rot", dir: e.deltaY > 0 ? 1 : -1 });
        }, { passive: false });
    });

    /* tombol virtual (mobile & mouse) dengan hold-repeat */
    const pad = $("[data-pad]");
    function padAction(mv) {
        if (mv === "left") submitAction({ type: "move", dx: -1 });
        else if (mv === "right") submitAction({ type: "move", dx: 1 });
        else if (mv === "rotate") submitAction({ type: "rot", dir: 1 });
        else if (mv === "down") submitAction({ type: "soft" });
        else if (mv === "drop") submitAction({ type: "hard" });
    }
    function stopRepeat(pid) {
        const r = T.repeats.get(pid);
        if (r) { clearTimeout(r.delay); clearInterval(r.iv); T.repeats.delete(pid); }
    }
    function onPadDown(e) {
        const b = e.target.closest("[data-mv]");
        if (!b) return;
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (_) { }
        const mv = b.dataset.mv;
        padAction(mv);
        if (mv === "left" || mv === "right" || mv === "down") {
            const delay = setTimeout(() => {
                const iv = setInterval(() => padAction(mv), 70);
                const r = T.repeats.get(e.pointerId);
                if (r) r.iv = iv; else clearInterval(iv);
            }, 180);
            T.repeats.set(e.pointerId, { delay, iv: null });
        }
    }
    function onPadUp(e) { stopRepeat(e.pointerId); }
    function onPadClick(e) { // aksesibilitas keyboard (Enter/Space pada tombol fokus)
        const b = e.target.closest("[data-mv]");
        if (b && e.detail === 0) padAction(b.dataset.mv);
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    pad.addEventListener("pointerdown", onPadDown);
    pad.addEventListener("pointerup", onPadUp);
    pad.addEventListener("pointercancel", onPadUp);
    pad.addEventListener("click", onPadClick);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerup", onPadUp);
    document.addEventListener("pointercancel", onPadUp);
    if (typeof ResizeObserver !== "undefined" && board) { ro = new ResizeObserver(fitBoards); ro.observe(board); }
    if (typeof window !== "undefined") window.addEventListener("resize", fitBoards);

    /* ============================================================= */
    /* INIT sesuai template (struktur if/else dirapikan)              */
    /* ============================================================= */
    if (online) {
        const offRoom = room.onRoom((nextRoom) => {
            roomData = nextRoom;
            if (isHost && state && state.phase === "lobby") {
                const pl = roomData?.players;
                const n = Array.isArray(pl) ? pl.length : pl && typeof pl === "object" ? Object.keys(pl).length : 0;
                if (n >= 2) resetBattle("online");
            }
            render();
        });
        if (typeof offRoom === "function") offs.push(offRoom);
        if (isHost) {
            state = baseState();
            state.mode = "online";
            state.phase = "lobby";
            publish();
            const offAct = room.onAction((action) => applyAction(action, 1));
            if (typeof offAct === "function") offs.push(offAct);
        } else {
            const offState = room.onState((nextState) => { state = nextState; render(); });
            if (typeof offState === "function") offs.push(offState);
            // umumkan diri ke host (retry sampai pertandingan dimulai)
            T.hello = setInterval(() => {
                if (!state || state.phase === "lobby") room.sendAction({ type: "hello", name: playerName }).catch(() => { });
            }, 1300);
            room.sendAction({ type: "hello", name: playerName }).catch(() => { });
            render();
        }
    } else {
        state = baseState();
        render();
    }

    return {
        destroy() {
            stopAll();
            for (const rec of T.misc) if (rec.id != null) clearTimeout(rec.id);
            T.misc.clear();
            for (const pid of [...T.repeats.keys()]) stopRepeat(pid);
            clearInterval(T.hello);
            clearTimeout(T.pub);
            clearTimeout(T.toast);
            if (ro) { ro.disconnect(); ro = null; }
            if (typeof window !== "undefined") window.removeEventListener("resize", fitBoards);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerup", onPadUp);
            document.removeEventListener("pointercancel", onPadUp);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            offs.forEach((off) => { try { off(); } catch (_) { } });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}