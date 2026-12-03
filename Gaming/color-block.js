/*
 * Color Block — puzzle solo menaruh blok pada grid 9x9.
 * 1. META.id harus sama dengan nama file tanpa .js.
 * 2. Logika game ada di mount().
 * 3. Jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- color-block (.cbx-) ---- */
.cbx{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--soft:#f6f7f9;--acc:#4f46e5}
.cbx-dot{width:8px;height:8px;border-radius:50%;background:#9ca3af;flex:none}
.cbx-dot.me{background:#10b981}
/* Padding-top memberi ruang agar konten tidak tertutup gui-board-top overlay.
   Saat modal terbuka, min-height memberi ruang kartu overlay. */
.cbx.game-fill>.cbx-board{position:relative;flex:0 1 auto;min-height:320px;width:min(100%,560px);margin-inline:auto;aspect-ratio:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;
  min-width:0;padding:56px 8px 8px;border:1px solid var(--line);border-radius:14px;background:#fff;overflow:hidden}
.cbx [data-board] .gui-board-top{z-index:3}
.cbx [data-board] .gui-ov{z-index:4}
/* Overlay butuh ruang lebih besar dari papan; sembunyikan papan di belakangnya
   supaya kartu tidak terpotong oleh tinggi dialog. */
.cbx.game-fill>.cbx-board:has(.gui-ov:not([hidden])){flex:0 0 auto;width:min(100%,760px);min-height:min(70dvh,620px);height:min(70dvh,620px)}
.cbx.game-fill>.cbx-board:has(.gui-ov:not([hidden]))>.cbx-svg,
.cbx.game-fill>.cbx-board:has(.gui-ov:not([hidden]))>.cbx-tray-row{visibility:hidden}
.cbx-svg{display:block;width:100%;height:auto;aspect-ratio:1;flex:0 1 auto;min-height:0;max-width:100%;max-height:100%;touch-action:manipulation}
.cbx-tray-row{display:flex;align-items:center;justify-content:center;gap:10px;flex:none;padding-top:2px}
.cbx-tray{display:flex;gap:10px;justify-content:center;flex:none}
.cbx-rotate{display:grid;place-items:center;flex:none;width:46px;height:46px;padding:0;border:1px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);font:700 24px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;transition:border-color .15s,transform .15s}
.cbx-rotate:hover:not(:disabled){border-color:var(--acc);transform:rotate(25deg)}
.cbx-rotate:disabled{opacity:.4;cursor:default}
.cbx-slot{position:relative;width:78px;height:78px;border:1px solid var(--line);border-radius:14px;background:#fff;
  display:grid;place-items:center;cursor:pointer;padding:0;font:inherit;transition:border-color .15s,box-shadow .15s,opacity .2s}
.cbx-slot:hover:not(:disabled){border-color:#c7cbd4}
.cbx-slot.sel{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc)}
.cbx-slot:disabled{cursor:default}
.cbx-slot.empty{opacity:.35}
.cbx-slot.dead{opacity:.3;filter:grayscale(.9)}
.cbx-slot kbd{position:absolute;top:5px;left:7px;font-size:9px;color:#b0b5bf;font-family:inherit}
.cbx-slot svg{display:block}
.cbx-result{margin:0;color:var(--gui-muted);font:600 11px/1.7 ui-monospace,monospace}
/* Dark mode: papan dan sel mengikuti token gelap, bukan putih hardcoded. */
:root[data-theme="dark"] .cbx.game-fill>.cbx-board{background:#111620;border-color:var(--gui-line)}
:root[data-theme="dark"] .cbx [data-bg] rect{fill:var(--gui-surface-soft)}
:root[data-theme="dark"] .cbx [data-cursor] rect{stroke:var(--gui-accent)}
:root[data-theme="dark"] .cbx-slot{background:var(--gui-surface);border-color:var(--gui-line);color:var(--gui-ink)}
:root[data-theme="dark"] .cbx-slot:hover:not(:disabled){border-color:var(--gui-accent)}
:root[data-theme="dark"] .cbx-slot.sel{border-color:var(--gui-accent)}
:root[data-theme="dark"] .cbx-slot kbd{color:var(--gui-muted)}
:root[data-theme="dark"] .cbx-rotate{background:var(--gui-surface);border-color:var(--gui-line);color:var(--gui-ink)}
:root[data-theme="dark"] .cbx-rotate:hover:not(:disabled){border-color:var(--gui-accent)}
.cbx-fill rect{transform-box:fill-box;transform-origin:center}
.cbx-pop{animation:cbxPop .28s cubic-bezier(.2,.9,.3,1.4)}
@keyframes cbxPop{from{transform:scale(.5);opacity:.3}to{transform:scale(1);opacity:1}}
.cbx-burst{transform-box:fill-box;transform-origin:center;animation:cbxBurst .55s ease-out forwards;pointer-events:none}
@keyframes cbxBurst{
  0%{transform:scale(1) rotate(0deg);opacity:.95}
  100%{transform:scale(1.7) rotate(14deg);opacity:0}}
@media (max-width:640px){
.cbx.game-fill>.cbx-board{min-height:280px;padding-top:52px}
.cbx.game-fill>.cbx-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.cbx .cbx-tray-row{gap:6px}
.cbx .cbx-tray{gap:8px}
.cbx .cbx-slot{width:64px;height:64px}
.cbx .cbx-rotate{width:42px;height:42px;font-size:21px}
}
`;


export const META = {
    id: "color-block",
    name: "Color Block",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Place colorful blocks on a 9x9 grid. Clear rows and columns to beat your best solo score.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="11" height="11" rx="2.5" fill="currentColor" stroke="none"/><rect x="19.5" y="7" width="11" height="11" rx="2.5"/><rect x="32" y="7" width="11" height="11" rx="2.5" fill="currentColor" stroke="none"/><rect x="7" y="19.5" width="11" height="11" rx="2.5"/><rect x="19.5" y="19.5" width="11" height="11" rx="2.5" fill="currentColor" stroke="none"/><rect x="32" y="19.5" width="11" height="11" rx="2.5"/><rect x="7" y="32" width="11" height="11" rx="2.5"/><rect x="19.5" y="32" width="11" height="11" rx="2.5"/><rect x="32" y="32" width="11" height="11" rx="2.5" fill="currentColor" stroke="none"/></svg>',
    bg: ["#e0e7ff", "#c7d2fe"],
    bestKey: "colorBlockBest",
};

/* ================= pure logic ================= */
const GRID = 9;
const CELL = 40;
const BOARD = GRID * CELL;
const MINI = 16;

/* Famili shape -> rotasi unik digenerate otomatis (tiap varian bisa diputar) */
function rotationsOf(cells) {
    const out = [], seen = new Set();
    let cur = cells.map((c) => [...c]);
    for (let r = 0; r < 4; r++) {
        const mx = Math.min(...cur.map((c) => c[0]));
        const my = Math.min(...cur.map((c) => c[1]));
        const norm = cur.map(([x, y]) => [x - mx, y - my]);
        const key = norm.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((c) => c.join(",")).join(";");
        if (!seen.has(key)) { seen.add(key); out.push(norm); }
        cur = norm.map(([x, y]) => [-y, x]);
    }
    return out;
}

const FAMILIES = [
    { fam: "dot", color: "#06b6d4", cells: [[0, 0]] },
    { fam: "I2", color: "#eab308", cells: [[0, 0], [1, 0]] },
    { fam: "I3", color: "#8b5cf6", cells: [[0, 0], [1, 0], [2, 0]] },
    { fam: "I4", color: "#3b82f6", cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    { fam: "I5", color: "#0ea5e9", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
    { fam: "O2", color: "#22c55e", cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    { fam: "O3", color: "#ef4444", cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]] },
    { fam: "R23", color: "#60a5fa", cells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
    { fam: "L3", color: "#f97316", cells: [[0, 0], [1, 0], [0, 1]] },
    { fam: "L4", color: "#fb923c", cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
    { fam: "J4", color: "#f472b6", cells: [[1, 0], [1, 1], [1, 2], [0, 2]] },
    { fam: "T4", color: "#a78bfa", cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
    { fam: "S4", color: "#34d399", cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    { fam: "Z4", color: "#f87171", cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    { fam: "C3", color: "#14b8a6", cells: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]] },
    { fam: "X5", color: "#d946ef", cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] },
    /* bentuk tambahan: lebih banyak variasi dan rotasi */
    { fam: "I6", color: "#0284c7", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]] },
    { fam: "L5", color: "#ea580c", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
    { fam: "J5", color: "#db2777", cells: [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3]] },
    { fam: "T5", color: "#7c3aed", cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
    { fam: "U5", color: "#0891b2", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0]] },
    { fam: "P5", color: "#65a30d", cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] },
    { fam: "S5", color: "#059669", cells: [[1, 0], [2, 0], [0, 1], [1, 1], [0, 2]] },
    { fam: "Z5", color: "#e11d48", cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]] },
    { fam: "R24", color: "#2563eb", cells: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]] },
    { fam: "V5", color: "#d97706", cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]] },
    { fam: "W5", color: "#ae8b0d", cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]] },
];

const SHAPES = [];
const ROTATIONS_BY_FAM = Object.create(null);
for (const f of FAMILIES) {
    const list = rotationsOf(f.cells).map((cells, index) => ({
        id: `${f.fam}-${index}`, fam: f.fam, color: f.color, cells, index,
    }));
    ROTATIONS_BY_FAM[f.fam] = list;
    SHAPES.push(...list);
}
const SHAPE_BY_ID = Object.fromEntries(SHAPES.map((s) => [s.id, s]));
const ROT_OF = Object.fromEntries(SHAPES.map((s) => [s.id, { list: ROTATIONS_BY_FAM[s.fam], index: s.index }]));
const EASY_POOL = SHAPES.filter((s) => ["dot", "I2", "L3", "O2"].includes(s.fam));

const idx = (x, y) => y * GRID + x;

function fitsAt(board, cells, gx, gy) {
    for (const [cx, cy] of cells) {
        const x = gx + cx, y = gy + cy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) return false;
        if (board[idx(x, y)]) return false;
    }
    return true;
}

function fitsAnywhere(board, cells) {
    for (let y = 0; y < GRID; y++)
        for (let x = 0; x < GRID; x++)
            if (fitsAt(board, cells, x, y)) return true;
    return false;
}

/* clear baris+kolom penuh sekaligus; kembalikan sel yg hancur utk animasi */
function clearLines(board) {
    const rows = [], cols = [];
    for (let y = 0; y < GRID; y++) {
        let full = true;
        for (let x = 0; x < GRID; x++) if (!board[idx(x, y)]) { full = false; break; }
        if (full) rows.push(y);
    }
    for (let x = 0; x < GRID; x++) {
        let full = true;
        for (let y = 0; y < GRID; y++) if (!board[idx(x, y)]) { full = false; break; }
        if (full) cols.push(x);
    }
    const n = rows.length + cols.length;
    if (!n) return { board, cleared: [], lines: 0, gained: 0 };
    const nb = board.slice();
    const cleared = [];
    const wipe = (x, y) => {
        const c = nb[idx(x, y)];
        if (c) { cleared.push({ x, y, color: c }); nb[idx(x, y)] = null; }
    };
    rows.forEach((y) => { for (let x = 0; x < GRID; x++) wipe(x, y); });
    cols.forEach((x) => { for (let y = 0; y < GRID; y++) wipe(x, y); });
    return { board: nb, cleared, lines: n, gained: 10 * n + 5 * n * (n - 1) };
}

function randTray(easy) {
    const pool = easy ? EASY_POOL : SHAPES;
    return [0, 1, 2].map(() => pool[Math.floor(Math.random() * pool.length)].id);
}

/* heuristic untuk cheat "Best move": skor + mobilitas tray + hindari lubang */
function bestMove(state) {
    const board = state.board;
    let best = null, bestVal = -Infinity;
    state.tray.forEach((id, slot) => {
        const sh = id && SHAPE_BY_ID[id];
        if (!sh) return;
        for (let gy = 0; gy < GRID; gy++) {
            for (let gx = 0; gx < GRID; gx++) {
                if (!fitsAt(board, sh.cells, gx, gy)) continue;
                let nb = board.slice();
                sh.cells.forEach(([cx, cy]) => { nb[idx(gx + cx, gy + cy)] = sh.color; });
                const res = clearLines(nb);
                nb = res.board;
                let rest = 0;
                state.tray.forEach((oid, oslot) => {
                    if (oslot === slot || !oid) return;
                    if (fitsAnywhere(nb, SHAPE_BY_ID[oid].cells)) rest++;
                });
                let holes = 0;
                for (let y = 0; y < GRID; y++) {
                    for (let x = 0; x < GRID; x++) {
                        if (nb[idx(x, y)]) continue;
                        const closed = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
                            const nx = x + dx, ny = y + dy;
                            return nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || nb[idx(nx, ny)];
                        });
                        if (closed) holes++;
                    }
                }
                const v = sh.cells.length + res.gained * 1.4 + rest * 0.3 - holes * 0.15 + Math.random() * 0.05;
                if (v > bestVal) { bestVal = v; best = { slot, x: gx, y: gy }; }
            }
        }
    });
    return best;
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"color-block"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    let destroyed = false;
    let selected = -1;
    let cursor = { x: 4, y: 4 };
    let cheatsOpen = false;
    let helpOpen = true; // "How to play" selalu tampil lebih dulu saat masuk game.
    let paused = false;
    let pauseStart = 0;
    let pauseOffset = 0;
    let fxTimer = null;
    let lastFxKey = null;
    let bestSavedFor = null;
    let resultDismissed = false;

    let best = 0;
    try { best = Number(localStorage.getItem(META.bestKey) || 0) || 0; } catch (_) { }

    const blocked = () => paused || helpOpen || cheatsOpen;

    /* ---------- state factory ---------- */
    function newGame(prev) {
        return {
            gameId: (prev?.gameId || 0) + 1,
            board: new Array(GRID * GRID).fill(null), // flat, serializable
            tray: randTray(false),
            score: 0,
            lines: 0,
            moves: 0,
            phase: "playing", // "playing" | "over"
            easy: false,
            fx: null, // {key, placed[], cleared[]} untuk animasi
        };
    }

    const trayShape = (i) => (state?.tray[i] ? SHAPE_BY_ID[state.tray[i]] : null);

    /* ---------- shell (UI kit bersama) ---------- */
    createGameShell(root, {
      prefix: "cbx",
      boardClass: "cbx-board",
      category: context.category || META.category,
      hud: {
        values: { level: 1, score: 0, best, time: "—", moves: 0 },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="cbx-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip">LINES <b data-hud="lines">0</b></span>' },
        { raw: '<span class="gui-chip">PIECES <b data-hud="pieces">3</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "cbx-svg", "data-svg": "", viewBox: `0 0 ${BOARD} ${BOARD}`,
            preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Color Block board",
          }, board);
          mk("g", { "data-bg": "" }, svg);
          mk("g", { class: "cbx-fill", "data-fill": "" }, svg);
          mk("g", { "data-fx": "" }, svg);
          mk("g", { "data-ghost": "" }, svg);
          mk("g", { "data-cursor": "" }, svg);
          mk("g", { "data-hit": "" }, svg);
          const trayRow = mk("div", { class: "cbx-tray-row" }, board);
          mk("div", { class: "cbx-tray", "data-tray": "" }, trayRow);
          mk("button", {
            type: "button", class: "cbx-rotate", "data-rotate": "", text: "↻",
            "aria-label": "Rotate selected piece (X)", title: "Rotate (X) · Z to rotate back",
          }, trayRow);
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a piece in the tray, then a cell to place it.",
              '<span class="gui-kbd">1</span> <span class="gui-kbd">2</span> <span class="gui-kbd">3</span> select a piece · arrows move the cursor.',
              '<span class="gui-kbd">Enter</span> place · <span class="gui-kbd">Esc</span> clear selection.',
              '<span class="gui-kbd">X</span> rotate · <span class="gui-kbd">Z</span> rotate back.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap a piece in the tray, then tap a cell on the board.",
              "Tap the ↻ button to rotate the selected piece before placing it.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Rules", items: [
              "Place one of your three pieces on the shared 9×9 grid.",
              "Rotate a selected piece with X / Z (or the ↻ button) before placing it.",
              "Fill an entire row or column to clear it and score bonus points.",
              "Score = piece size + 10 per cleared line + 5 per extra line.",
              "The game ends when none of your remaining pieces fit anywhere.",
              "Keep the board open, collect lines and beat your best score.",
              "Cheats: clear board, add points, reroll pieces, easy set or best move.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [{ key: "cheat", value: "easy", label: "Easy pieces", hint: "OFF" }],
          cardActions: [
            { key: "cheat", value: "wipe", label: "Clear board" },
            { key: "cheat", value: "score", label: "+100 points" },
            { key: "cheat", value: "reroll", label: "New pieces" },
            { key: "cheat", value: "best", label: "Best move" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        over: {
          title: "Game over",
          body: '<p class="cbx-result" data-res-sub></p>',
          closeLabel: "Close", closeAction: "close",
          note: "Press R to restart",
          primary: "Play again", primaryAction: "restart",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const svgEl = $("[data-svg]");
    const bgG = $("[data-bg]"), fillG = $("[data-fill]"), fxG = $("[data-fx]");
    const ghostG = $("[data-ghost]"), cursorG = $("[data-cursor]"), hitG = $("[data-hit]");
    const trayEl = $("[data-tray]");
    const rotateBtn = $("[data-rotate]");
    const dotEl = $("[data-dot]");
    const hud = {
        status: $("[data-hud='status']"),
        score: $("[data-hud='score']"),
        best: $("[data-hud='best']"),
        lines: $("[data-hud='lines']"),
        pieces: $("[data-hud='pieces']"),
        level: $("[data-hud='level']"),
        moves: $("[data-hud='moves']"),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const resSub = $("[data-res-sub]");
    const easyBtn = $('[data-cheat="easy"]'), bestBtn = $('[data-cheat="best"]');
    const cheatBtns = Array.from(ov.cheat.querySelectorAll("[data-cheat]"));

    /* papan statis: background + hit-layer sekali saja */
    {
        let bg = "", hit = "";
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                bg += `<rect x="${x * CELL + 1}" y="${y * CELL + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="6" fill="#f1f3f7"/>`;
                hit += `<rect x="${x * CELL}" y="${y * CELL}" width="${CELL}" height="${CELL}" fill="transparent" data-cell data-x="${x}" data-y="${y}"/>`;
            }
        }
        bgG.innerHTML = bg;
        hitG.innerHTML = hit;
    }

    /* ---------- render ---------- */
    function miniSvg(sh) {
        const w = (Math.max(...sh.cells.map((c) => c[0])) + 1) * MINI;
        const h = (Math.max(...sh.cells.map((c) => c[1])) + 1) * MINI;
        let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`;
        sh.cells.forEach(([x, y]) => {
            s += `<rect x="${x * MINI + 1}" y="${y * MINI + 1}" width="${MINI - 2}" height="${MINI - 2}" rx="3.5" fill="${sh.color}"/>`;
        });
        return s + "</svg>";
    }

    function renderBoard() {
        let s = "";
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = state.board[idx(x, y)];
                if (c) s += `<rect data-idx="${idx(x, y)}" x="${x * CELL + 3}" y="${y * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="7" fill="${c}" stroke="#00000012"/>`;
            }
        }
        fillG.innerHTML = s;
    }

    function renderTray() {
        if (selected >= 0 && !trayShape(selected)) selected = -1;
        trayEl.innerHTML = "";
        state.tray.forEach((id, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.slot = i;
            const sh = id ? SHAPE_BY_ID[id] : null;
            const dead = sh && !fitsAnywhere(state.board, sh.cells);
            b.className = "cbx-slot" + (i === selected ? " sel" : "") + (!sh ? " empty" : "") + (dead ? " dead" : "");
            b.innerHTML = `<kbd>${i + 1}</kbd>`;
            if (!sh || dead || state.phase !== "playing" || blocked()) b.disabled = true;
            b.setAttribute("aria-label", sh ? `Piece ${sh.fam}` : "Empty slot");
            if (sh) b.innerHTML += miniSvg(sh);
            trayEl.appendChild(b);
        });
        const rot = selected >= 0 ? ROT_OF[state.tray[selected]] : null;
        rotateBtn.disabled = !rot || rot.list.length < 2 || blocked() || state.phase !== "playing";
    }

    /* Putar keping yang sedang dipilih (X maju, Z mundur). */
    function rotateSelected(dir = 1) {
        if (!state || blocked() || state.phase !== "playing" || selected < 0) return;
        const rot = ROT_OF[state.tray[selected]];
        if (!rot || rot.list.length < 2) return;
        const next = rot.list[(rot.index + dir + rot.list.length) % rot.list.length];
        state.tray[selected] = next.id;
        renderTray();
        drawGhost();
        root.focus({ preventScroll: true });
    }

    function drawGhost() {
        const sh = selected >= 0 ? trayShape(selected) : null;
        if (!sh || blocked() || state.phase !== "playing") { ghostG.innerHTML = ""; return; }
        const ok = fitsAt(state.board, sh.cells, cursor.x, cursor.y);
        const color = ok ? "#10b981" : "#ef4444";
        let s = "";
        for (const [cx, cy] of sh.cells) {
            const x = cursor.x + cx, y = cursor.y + cy;
            if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
            s += `<rect x="${x * CELL + 3}" y="${y * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="7" fill="${color}" fill-opacity=".25" stroke="${color}" stroke-opacity=".6" stroke-width="1.5"/>`;
        }
        ghostG.innerHTML = s;
    }

    function drawCursor() {
        if (blocked() || state.phase !== "playing") { cursorG.innerHTML = ""; return; }
        cursorG.innerHTML = `<rect x="${cursor.x * CELL + 2}" y="${cursor.y * CELL + 2}" width="${CELL - 4}" height="${CELL - 4}" rx="7" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    }

    function playFx() {
        const fx = state.fx;
        if (!fx || fx.key === lastFxKey) return;
        lastFxKey = fx.key;
        // pop-in blok yang baru dipasang
        (fx.placed || []).forEach((p) => {
            const r = fillG.querySelector(`[data-idx="${idx(p.x, p.y)}"]`);
            if (r) r.classList.add("cbx-pop");
        });
        // ledakan blok yang hancur
        let s = "";
        (fx.cleared || []).forEach((p, i) => {
            s += `<rect class="cbx-burst" style="animation-delay:${i * 18}ms" x="${p.x * CELL + 3}" y="${p.y * CELL + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="7" fill="${p.color}"/>`;
        });
        fxG.innerHTML = s;
        clearTimeout(fxTimer);
        fxTimer = setTimeout(() => { fxG.innerHTML = ""; }, 900);
    }

    /* Overlays suppress each other: help > cheats > pause > result. HUD labels
       are updated on the label span so the icon is never destroyed. */
    function syncUI() {
        const resultOpen = Boolean(state && state.phase !== "playing") && !resultDismissed;
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatsOpen);
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
    }

    function render() {
        if (destroyed) return;
        if (!state) {
            hud.status.textContent = "Loading…";
            dotEl.className = "cbx-dot";
            fillG.innerHTML = ""; trayEl.innerHTML = "";
            syncUI();
            return;
        }
        const playing = state.phase === "playing";

        renderBoard();
        renderTray();
        drawGhost();
        drawCursor();
        playFx();

        hud.status.textContent = playing ? "Place a piece" : "Game over";
        dotEl.className = "cbx-dot" + (playing ? " me" : "");
        hud.score.textContent = String(state.score);
        hud.best.textContent = String(best);
        hud.lines.textContent = String(state.lines);
        hud.pieces.textContent = String(state.tray.filter(Boolean).length);
        hud.level.textContent = String(state.gameId);
        hud.moves.textContent = String(state.moves);

        if (!playing) {
            let newBest = false;
            if (bestSavedFor !== state.gameId) {
                bestSavedFor = state.gameId;
                if (state.score > best) {
                    best = state.score;
                    newBest = true;
                    try { localStorage.setItem(META.bestKey, String(best)); } catch (_) { }
                    hud.best.textContent = String(best);
                }
            }
            resSub.textContent = `Final score ${state.score} · ${state.lines} lines · ${state.moves} moves`
                + (newBest ? " · New best!" : "");
        }

        const easyEm = easyBtn.querySelector("em");
        if (easyEm) easyEm.textContent = state.easy ? "ON" : "OFF";
        easyBtn.classList.toggle("on", state.easy);
        cheatBtns.forEach((b) => {
            if (b.dataset.cheat === "best") b.disabled = !playing || paused || helpOpen;
            else b.disabled = !playing || paused || helpOpen;
        });
        bestBtn.classList.toggle("on", cheatsOpen && state.easy);
        syncUI();
    }

    /* ---------- overlays ---------- */
    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        if (next === helpOpen) return;
        helpOpen = next;
        if (helpOpen) {
            if (paused) togglePause(false);
            cheatsOpen = false;
        }
        render();
    }

    function toggleCheats(on) {
        const next = typeof on === "boolean" ? on : !cheatsOpen;
        if (next === cheatsOpen) return;
        cheatsOpen = next;
        if (cheatsOpen) {
            if (paused) togglePause(false);
            helpOpen = false;
        }
        render();
    }

    function togglePause(on) {
        if (destroyed) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            paused = true;
            pauseStart = Date.now();
            clearTimeout(fxTimer); fxTimer = null;
            fxG.innerHTML = "";
            cheatsOpen = false; helpOpen = false;
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            paused = false;
        }
        render();
    }

    function publish() {
        render();
    }

    /* ---------- mutasi state (lokal, singleplayer) ---------- */
    function checkEnd() {
        if (state.phase !== "playing") return;
        const alive = state.tray.some((id) => id && fitsAnywhere(state.board, SHAPE_BY_ID[id].cells));
        if (!alive) state.phase = "over";
    }

    function doPlace(slot, gx, gy) {
        const id = state.tray[slot];
        const sh = id && SHAPE_BY_ID[id];
        if (!sh || !fitsAt(state.board, sh.cells, gx, gy)) return false;
        const placed = sh.cells.map(([cx, cy]) => ({ x: gx + cx, y: gy + cy }));
        placed.forEach((p) => { state.board[idx(p.x, p.y)] = sh.color; });
        state.score += sh.cells.length;
        const res = clearLines(state.board);
        state.board = res.board;
        state.score += res.gained;
        state.lines += res.lines;
        state.tray[slot] = null;
        if (state.tray.every((t) => !t)) state.tray = randTray(state.easy);
        state.moves++;
        state.fx = { key: `${state.gameId}:${state.moves}`, placed, cleared: res.cleared };
        checkEnd();
        return true;
    }

    function applyAction(action) {
        if (destroyed || !action || !state) return;

        if (action.type === "restart") {
            clearTimeout(fxTimer); fxTimer = null;
            fxG.innerHTML = "";
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            paused = false;
            helpOpen = false; cheatsOpen = false; resultDismissed = false;
            selected = -1;
            state = newGame(state);
            publish();
            return;
        }
        if (state.phase !== "playing") return;

        if (action.type === "place") {
            const slot = Number(action.slot), gx = Number(action.x), gy = Number(action.y);
            if (!Number.isInteger(slot) || slot < 0 || slot > 2) return;
            if (!Number.isInteger(gx) || !Number.isInteger(gy)) return;
            if (doPlace(slot, gx, gy)) publish();
            return;
        }
        if (action.type === "cheat") {
            const kind = action.kind;
            if (kind === "wipe") {
                const cleared = [];
                for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
                    const c = state.board[idx(x, y)];
                    if (c) { cleared.push({ x, y, color: c }); state.board[idx(x, y)] = null; }
                }
                state.moves++;
                state.fx = { key: `${state.gameId}:${state.moves}`, placed: [], cleared };
            } else if (kind === "score") {
                state.score += 100;
            } else if (kind === "reroll") {
                state.tray = randTray(state.easy);
                checkEnd();
            } else if (kind === "easy") {
                state.easy = !state.easy;
            } else if (kind === "best") {
                const mv = bestMove(state);
                if (!mv || !doPlace(mv.slot, mv.x, mv.y)) return;
            } else return;
            publish();
        }
    }

    const submitAction = applyAction;

    /* ---------- input: mouse / tap ---------- */
    function handleClick(event) {
        const t = event.target;
        if (destroyed) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-rotate]")) { rotateSelected(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) { submitAction({ type: "restart" }); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-close]")) { resultDismissed = true; render(); root.focus({ preventScroll: true }); return; }
        const act = t.closest("[data-act]");
        if (act) {
            root.focus({ preventScroll: true });
            return;
        }
        if (!state) return;
        const cheat = t.closest("[data-cheat]");
        if (cheat && !cheat.disabled && !paused && !helpOpen) {
            submitAction({ type: "cheat", kind: cheat.dataset.cheat });
            root.focus({ preventScroll: true });
            return;
        }
        if (blocked() || state.phase !== "playing") return;

        const slotBtn = t.closest("[data-slot]");
        if (slotBtn && !slotBtn.disabled) {
            const i = Number(slotBtn.dataset.slot);
            selected = selected === i ? -1 : i;
            renderTray(); drawGhost();
            root.focus({ preventScroll: true }); // renderTray mengganti tombol yang sedang difokuskan
            return;
        }
        const cell = t.closest("[data-cell]");
        if (cell) {
            cursor = { x: Number(cell.dataset.x), y: Number(cell.dataset.y) };
            tryPlace();
        }
    }

    function tryPlace() {
        if (!state || blocked() || state.phase !== "playing" || selected < 0) return;
        submitAction({ type: "place", slot: selected, x: cursor.x, y: cursor.y });
        selected = -1;
        drawGhost();
        root.focus({ preventScroll: true });
    }

    function handlePointerMove(e) {
        if (!state || blocked() || state.phase !== "playing") return;
        const c = e.target.closest?.("[data-cell]");
        if (!c) return;
        cursor = { x: Number(c.dataset.x), y: Number(c.dataset.y) };
        drawGhost(); drawCursor();
    }
    function handlePointerLeave() { ghostG.innerHTML = ""; }

    /* ---------- input: keyboard (desktop) ---------- */
    function handleKey(e) {
        if (destroyed || e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = e.code;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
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
            else { selected = -1; renderTray(); drawGhost(); drawCursor(); }
            return;
        }
        if (k === "KeyR") {
            e.preventDefault();
            if (!e.repeat && !helpOpen && !cheatsOpen) submitAction({ type: "restart" });
            return;
        }
        if (k === "KeyX" || k === "KeyZ") {
            e.preventDefault();
            if (!e.repeat) rotateSelected(k === "KeyZ" ? -1 : 1);
            return;
        }
        if (tag === "BUTTON") return; // keep native Enter/Space on HUD buttons
        if (!state || blocked()) { e.preventDefault(); return; }
        const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
        if (move) {
            e.preventDefault();
            cursor.x = Math.min(GRID - 1, Math.max(0, cursor.x + move[0]));
            cursor.y = Math.min(GRID - 1, Math.max(0, cursor.y + move[1]));
            drawGhost(); drawCursor();
            return;
        }
        if (k === "Digit1" || k === "Digit2" || k === "Digit3") {
            e.preventDefault();
            const i = Number(k.slice(-1)) - 1;
            const btn = trayEl.querySelector(`[data-slot="${i}"]`);
            if (btn && !btn.disabled) { selected = selected === i ? -1 : i; renderTray(); drawGhost(); }
            return;
        }
        if (k === "Enter" || k === "Space") {
            e.preventDefault();
            if (state.phase !== "playing") return;
            if (selected < 0) { // pilih piece pertama yang masih hidup
                const i = state.tray.findIndex((id) => id && fitsAnywhere(state.board, SHAPE_BY_ID[id].cells));
                if (i >= 0) { selected = i; renderTray(); drawGhost(); }
            } else tryPlace();
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    svgEl.addEventListener("pointermove", handlePointerMove);
    svgEl.addEventListener("pointerleave", handlePointerLeave);
    root.addEventListener("keydown", handleKey);

    /* ---------- wiring: singleplayer ---------- */
    state = newGame();
    render();
    root.focus({ preventScroll: true });

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"color-block"));
            destroyed = true;
            clearTimeout(fxTimer); fxTimer = null;
            root.removeEventListener("click", handleClick);
            svgEl.removeEventListener("pointermove", handlePointerMove);
            svgEl.removeEventListener("pointerleave", handlePointerLeave);
            root.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}
