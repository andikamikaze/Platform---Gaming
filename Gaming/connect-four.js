/* ==== GAME: connect-four.js ==== */
/* =============================================================
   CONNECT FOUR - minimalist red vs blue
   - AI mode  : minimax + alpha-beta (Hard depth 4 / Easy depth 1) with a
                 3-drop forced-win scan, random first mover, cheats (offline).
   - Room mode: host-authoritative state, random seat (red/blue)
                 and random first mover on every round.
   - Input    : tap/click a column (no virtual mobile buttons),
                 keys 1-7, arrows + Enter/Space, H, C, P, R, Esc.
   - Layout   : HUD bar + fill-height board, internal How-to-play
                 modal (shown first on every open), pause freezes AI timers.
   - No level generator, no emoji, no assets.
   ============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- connect-four (.cf) — papan kotak + lubang/disc SVG ---- */
.cf{--cf-board:var(--color-surface-muted);--cf-slot:var(--gui-surface);--cf-edge:var(--gui-line);width:100%;height:100%;min-height:0;font-variant-numeric:tabular-nums}
.cf.game-fill{display:flex;flex-direction:column}
.cf.game-fill > .cf-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;width:min(100%,560px);max-width:100%;aspect-ratio:auto;margin:0 auto;padding:58px clamp(8px,1.5vw,16px) clamp(8px,1.5vw,16px);overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--cf-board)}
.cf.game-fill > .cf-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.cf .cf-panel[data-board] .gui-board-top{z-index:3}
.cf .cf-panel[data-board] .gui-ov{z-index:4}
.cf .cf-svg{display:block;width:100%;height:100%;max-width:100%;max-height:100%;background:var(--cf-board);touch-action:manipulation;user-select:none;-webkit-user-select:none}
.cf .cf-frame{fill:var(--cf-board);stroke:var(--cf-edge);stroke-width:2}
.cf .cf-hole{fill:var(--cf-slot);stroke:var(--cf-edge);stroke-width:1}
.cf .cf-hit{fill:transparent;pointer-events:all;cursor:pointer}
.cf .cf-hl{fill:#fff;pointer-events:none}
.cf .cf-disc{stroke:rgba(0,0,0,.35);stroke-width:1.5}
.cf .cf-disc.cf-winner{stroke:var(--gui-ink);stroke-width:2.5}
.cf .cf-ghost{opacity:0;pointer-events:none;transition:opacity .12s}
.cf .cf-ghost.cf-on{opacity:.85}
.cf .cf-threat{fill:none;stroke:var(--gui-amber);stroke-width:3;stroke-dasharray:5 4;pointer-events:none}
.cf .cf-chance{fill:none;stroke:var(--gui-green);stroke-width:3;pointer-events:none}
.cf .cf-threat-n{fill:var(--gui-ink);font:800 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;pointer-events:none;paint-order:stroke;stroke:var(--gui-surface);stroke-width:2px}
.cf .cf-ring{fill:none;stroke:var(--gui-ink);stroke-width:3;pointer-events:none}
.cf .cf-hintmark{pointer-events:none}
.cf .cf-hintlabel{fill:var(--gui-ink);font:800 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-anchor:middle;pointer-events:none}
.cf .cf-svg.cf-dim .cf-disc:not(.cf-winner){opacity:.45}
.cf .cf-dot{display:inline-block;width:8px;height:8px;flex:none;border-radius:50%;background:var(--gui-muted)}
.cf .cf-meta{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.cf .cf-thinking{animation:cf-pulse 1s ease-in-out infinite}
@keyframes cf-pulse{50%{opacity:.45}}
@media (max-width:640px){
.cf.game-fill > .cf-panel[data-board]{padding:96px 6px 6px}
.cf.game-fill > .cf-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
}
`;


export const META = {
    id: "connect-four", // harus sama dengan nama file (tanpa .js)
    name: "Connect Four",
    category: "board",
    catLabel: "Board",
    desc: "Drop discs and connect four in a row before your opponent does.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><rect x="5" y="9" width="38" height="34" rx="5"/><circle cx="14.5" cy="18.5" r="3.6" fill="currentColor" stroke="none"/><circle cx="24" cy="18.5" r="3.6"/><circle cx="33.5" cy="18.5" r="3.6" fill="currentColor" stroke="none"/><circle cx="14.5" cy="28" r="3.6"/><circle cx="24" cy="28" r="3.6" fill="currentColor" stroke="none"/><circle cx="33.5" cy="28" r="3.6"/><circle cx="14.5" cy="37.5" r="3.6" fill="currentColor" stroke="none"/><circle cx="24" cy="37.5" r="3.6"/><circle cx="33.5" cy="37.5" r="3.6" fill="currentColor" stroke="none"/></svg>',
    bg: ["#f87171", "#3b82f6"],
};

/* ---------- pure rules + AI helpers (no DOM) ---------- */
const COLS = 7,
    ROWS = 6;
const COLORS = { 1: "#ef4444", 2: "#3b82f6" }; // red / blue
const NAMES = { 1: "Red", 2: "Blue" };
const ORDER = [3, 2, 4, 1, 5, 0, 6]; // center-first move preference

const emptyGrid = () =>
    Array.from({ length: ROWS }, () => new Array(COLS).fill(0));

const lowRow = (g, c) => {
    for (let r = ROWS - 1; r >= 0; r--) if (!g[r][c]) return r;
    return -1;
};

function winCellsAt(g, r, c) {
    const p = g[r][c];
    if (!p) return null;
    const dirs = [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
    ];
    for (const [dr, dc] of dirs) {
        const cells = [[r, c]];
        for (let s = 1; s < 4; s++) {
            const rr = r + dr * s,
                cc = c + dc * s;
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || g[rr][cc] !== p) break;
            cells.push([rr, cc]);
        }
        for (let s = 1; s < 4; s++) {
            const rr = r - dr * s,
                cc = c - dc * s;
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || g[rr][cc] !== p) break;
            cells.unshift([rr, cc]);
        }
        if (cells.length >= 4) return cells;
    }
    return null;
}

function score4(a, b, c, d) {
    let me = 0,
        yo = 0;
    if (a === 2) me++;
    else if (a === 1) yo++;
    if (b === 2) me++;
    else if (b === 1) yo++;
    if (c === 2) me++;
    else if (c === 1) yo++;
    if (d === 2) me++;
    else if (d === 1) yo++;
    if (me && yo) return 0;
    if (me === 4) return 100000;
    if (yo === 4) return -100000;
    if (me === 3) return 60;
    if (yo === 3) return -80;
    if (me === 2) return 9;
    if (yo === 2) return -10;
    return 0;
}

function evaluate(g) {
    let s = 0;
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < 4; c++)
            s += score4(g[r][c], g[r][c + 1], g[r][c + 2], g[r][c + 3]);
    for (let c = 0; c < COLS; c++)
        for (let r = 0; r < 3; r++)
            s += score4(g[r][c], g[r + 1][c], g[r + 2][c], g[r + 3][c]);
    for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) {
            s += score4(g[r][c], g[r + 1][c + 1], g[r + 2][c + 2], g[r + 3][c + 3]);
            s += score4(g[r + 3][c], g[r + 2][c + 1], g[r + 1][c + 2], g[r][c + 3]);
        }
    for (let r = 0; r < ROWS; r++) {
        if (g[r][3] === 2) s += 4;
        else if (g[r][3] === 1) s -= 4;
    }
    return s;
}

function winnerOf(g) {
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < 4; c++) {
            const w = g[r][c];
            if (w && g[r][c + 1] === w && g[r][c + 2] === w && g[r][c + 3] === w) return w;
        }
    for (let c = 0; c < COLS; c++)
        for (let r = 0; r < 3; r++) {
            const w = g[r][c];
            if (w && g[r + 1][c] === w && g[r + 2][c] === w && g[r + 3][c] === w) return w;
        }
    for (let r = 0; r < 3; r++)
        for (let c = 0; c < 4; c++) {
            const w = g[r][c];
            if (w && g[r + 1][c + 1] === w && g[r + 2][c + 2] === w && g[r + 3][c + 3] === w) return w;
            const v = g[r + 3][c];
            if (v && g[r + 2][c + 1] === v && g[r + 1][c + 2] === v && g[r][c + 3] === v) return v;
        }
    return 0;
}

function minimax(g, depth, alpha, beta, maxing) {
    const w = winnerOf(g);
    if (w === 2) return 100000 + depth * 10;
    if (w === 1) return -100000 - depth * 10;
    const cols = [];
    for (const c of ORDER) if (!g[0][c]) cols.push(c);
    if (!cols.length) return 0;
    if (depth === 0) return evaluate(g);
    if (maxing) {
        let best = -Infinity;
        for (const c of cols) {
            const r = lowRow(g, c);
            g[r][c] = 2;
            const s = minimax(g, depth - 1, alpha, beta, false);
            g[r][c] = 0;
            if (s > best) best = s;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }
    let best = Infinity;
    for (const c of cols) {
        const r = lowRow(g, c);
        g[r][c] = 1;
        const s = minimax(g, depth - 1, alpha, beta, true);
        g[r][c] = 0;
        if (s < best) best = s;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
    }
    return best;
}

const legalCols = (g) => ORDER.filter((c) => !g[0][c]);

/* Forced-win search. `seat` to move: can it win within `moves` of its own
   drops while the opponent answers every legal column? Winning replies by
   the opponent immediately refute the line, so only forced wins count. */
function forcedWinFrom(g, seat, moves) {
    if (moves <= 0) return false;
    const cols = legalCols(g);
    if (!cols.length) return false; // full board = draw, not a win
    for (const c of cols) {
        const r = lowRow(g, c);
        g[r][c] = seat;
        let ok = Boolean(winCellsAt(g, r, c));
        if (!ok && moves > 1) ok = canForceWinAfter(g, seat, moves - 1);
        g[r][c] = 0;
        if (ok) return true;
    }
    return false;
}

/* Opponent to move; every legal reply must still leave `seat` a forced win. */
function canForceWinAfter(g, seat, moves) {
    const cols = legalCols(g);
    if (!cols.length) return false;
    for (const c of cols) {
        const r = lowRow(g, c);
        g[r][c] = 3 - seat;
        const foeWin = Boolean(winCellsAt(g, r, c));
        const ok = !foeWin && forcedWinFrom(g, seat, moves);
        g[r][c] = 0;
        if (!ok) return false;
    }
    return true;
}

/* Soonest forced win (in own drops) after playing `c`; 0 means none found.
   `maxMoves = 3` is the cheat scanner's three-step look-ahead. */
function winPliesForColumn(g, c, seat, maxMoves = 3) {
    const r = lowRow(g, c);
    if (r < 0) return 0;
    g[r][c] = seat;
    if (winCellsAt(g, r, c)) { g[r][c] = 0; return 1; }
    g[r][c] = 0;
    for (let n = 2; n <= maxMoves; n++) {
        g[r][c] = seat;
        const ok = canForceWinAfter(g, seat, n - 1);
        g[r][c] = 0;
        if (ok) return n;
    }
    return 0;
}

/* Column -> drops needed to force a win, for both seats. */
function analyzeThreats(g, maxMoves = 3) {
    const map = { 1: new Map(), 2: new Map() };
    for (const seat of [1, 2])
        for (const c of legalCols(g)) {
            const n = winPliesForColumn(g, c, seat, maxMoves);
            if (n) map[seat].set(c, n);
        }
    return map;
}

/* Best column for `seat` (1 = red, 2 = blue). The forced-win scan runs first:
   take the fastest win, otherwise block the rival's fastest one; minimax with
   random tie-break is the fallback. `smart = false` keeps Easy AI simple. */
function bestColumn(g, seat, depth, smart = true) {
    const cols = legalCols(g);
    if (!cols.length) return -1;
    if (smart) {
        const threats = analyzeThreats(g, 3);
        for (const owner of [seat, 3 - seat]) {
            const hits = threats[owner];
            if (!hits.size) continue;
            const fastest = Math.min(...hits.values());
            const picks = [...hits].filter(([, n]) => n === fastest).map(([c]) => c);
            return picks[(Math.random() * picks.length) | 0];
        }
    }
    let best = seat === 2 ? -Infinity : Infinity;
    let picks = [];
    for (const c of cols) {
        const r = lowRow(g, c);
        g[r][c] = seat;
        const s = minimax(g, depth - 1, -Infinity, Infinity, seat !== 2);
        g[r][c] = 0;
        const better = seat === 2 ? s > best : s < best;
        if (better) {
            best = s;
            picks = [c];
        } else if (s === best) picks.push(c);
    }
    return picks[(Math.random() * picks.length) | 0];
}
/* ---------- end pure helpers ---------- */


/* ---------- campaign: 100 handcrafted predefined + 101+ endless ---------- */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = 'connectFourCampaign_v1';
const OLD_PROGRESS_KEYS = ['connect-four-progress', 'connectFourProgress', 'connectFourBest', 'connect-four-best'];

const LEVELS = [
  { id: 1, name: "First Connect", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,1,1,0,2,2,0]
    ] },
  { id: 2, name: "Stack Up", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,0,0,0,0,0,0],
      [1,0,0,2,0,0,0],
      [1,0,0,2,0,0,0]
    ] },
  { id: 3, name: "Diagonal Rise", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,1,2,2,0,0],
      [0,1,2,1,1,0,0]
    ] },
  { id: 4, name: "Right Edge", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,2,2],
      [0,0,0,0,1,1,1]
    ] },
  { id: 5, name: "High Column", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,0,0,1,0,0],
      [0,2,0,2,1,0,0]
    ] },
  { id: 6, name: "Drop the Middle", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,2,0,0],
      [0,0,1,1,1,2,0]
    ] },
  { id: 7, name: "Diagonal Fall", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,1,2,2,0,0,0],
      [0,1,1,1,2,2,0]
    ] },
  { id: 8, name: "Top Row Setup", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,2,2,0,0,0,0],
      [2,1,1,1,0,0,0]
    ] },
  { id: 9, name: "Gap Finder", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,0,0,0,2],
      [1,1,0,1,1,2,2]
    ] },
  { id: 10, name: "Corner Threat", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,1],
      [0,0,0,0,0,2,1],
      [0,0,0,0,2,2,1]
    ] },
  { id: 11, name: "Lean Left", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,0,0,0,0],
      [1,1,1,0,2,2,0]
    ] },
  { id: 12, name: "Lean Right", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,2],
      [0,2,2,0,1,1,1]
    ] },
  { id: 13, name: "Second Row Win", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,1,1,1,0,2,0],
      [1,2,2,2,1,2,0]
    ] },
  { id: 14, name: "Center Column", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,0,1,2,0,0]
    ] },
  { id: 15, name: "Diagonal Left", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,1,1,0,2,2,0]
    ] },
  { id: 16, name: "Bridge Gap", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,2,0,0],
      [1,1,0,1,1,2,0]
    ] },
  { id: 17, name: "Rising Diag", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,1,1,1,2,2,0]
    ] },
  { id: 18, name: "Backslash", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,0,0,0],
      [0,0,1,2,0,0,0],
      [0,0,1,2,2,1,0]
    ] },
  { id: 19, name: "Quiet Threat", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,2,1,0,2,0,0],
      [0,1,1,1,2,2,0]
    ] },
  { id: 20, name: "Last Slot", turn: 1, ai: "easy", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,2,0,0],
      [2,2,1,0,1,1,1]
    ] },
  { id: 21, name: "Warmup Match", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0]
    ] },
  { id: 22, name: "Easy Going", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0]
    ] },
  { id: 23, name: "Friendly Start", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0]
    ] },
  { id: 24, name: "Blue Opens", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0]
    ] },
  { id: 25, name: "Side Start", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,0,0,0,0,0,2]
    ] },
  { id: 26, name: "Center Claim", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,2,0,0]
    ] },
  { id: 27, name: "Two by Two", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,1,2,0,2]
    ] },
  { id: 28, name: "Open Field", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0]
    ] },
  { id: 29, name: "Small Skirmish", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,1,0,0]
    ] },
  { id: 30, name: "Easy Finish", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,1,1,2,0,0]
    ] },
  { id: 31, name: "Helping Hand", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,1,1,0,0,2,2]
    ] },
  { id: 32, name: "Head Start", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,2,1,2,0,0]
    ] },
  { id: 33, name: "Good Base", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,0,0,0],
      [0,1,2,0,2,0,0]
    ] },
  { id: 34, name: "Three Pillars", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,0,1,2,1,0,2]
    ] },
  { id: 35, name: "Double Line", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,1,0,0,0],
      [0,0,2,2,0,0,1]
    ] },
  { id: 36, name: "Safe Corner", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,0,0,0,0,0,0],
      [1,2,0,0,0,0,2]
    ] },
  { id: 37, name: "Build Up", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,2,1,2,0,1]
    ] },
  { id: 38, name: "Wide Base", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,1,0,0,2,2,1]
    ] },
  { id: 39, name: "Center Hold", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [2,0,0,1,2,2,0]
    ] },
  { id: 40, name: "Easy Control", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,0,0,2],
      [0,0,1,2,0,0,1]
    ] },
  { id: 41, name: "Blue Pressure", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,1,2,1,0,0]
    ] },
  { id: 42, name: "Split Threat", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,2,0,0],
      [0,0,1,1,2,1,0]
    ] },
  { id: 43, name: "Hold the Line", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,1,1,2,2,1,0]
    ] },
  { id: 44, name: "Counter Play", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,2,0,0],
      [0,2,1,1,1,2,0]
    ] },
  { id: 45, name: "Side Pressure", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,0,0,0,0],
      [1,2,2,0,0,1,1]
    ] },
  { id: 46, name: "Middle Fight", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,2,1,1,2,0]
    ] },
  { id: 47, name: "Blue Stack", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,0,2,1,0,0],
      [0,0,1,1,2,0,0]
    ] },
  { id: 48, name: "Narrow Lane", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,2,1,0,2,1,1]
    ] },
  { id: 49, name: "Block and Build", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,2,0,0,0,0],
      [1,2,1,0,0,1,2]
    ] },
  { id: 50, name: "Easy Milestone", turn: 1, ai: "easy", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,2,0,0,0],
      [0,1,2,1,1,2,0]
    ] },
  { id: 51, name: "Hard Intro", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0]
    ] },
  { id: 52, name: "Hard but Fair", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,2,0,0]
    ] },
  { id: 53, name: "Center Edge", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,1,2,0,0]
    ] },
  { id: 54, name: "Red Advantage", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,1,2,2,0,1]
    ] },
  { id: 55, name: "Twin Columns", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,1,0,0],
      [0,0,2,1,2,0,0]
    ] },
  { id: 56, name: "Prepared Ground", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,1,0,0],
      [0,0,2,2,2,0,1]
    ] },
  { id: 57, name: "Strong Base", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,1,0,0,0],
      [0,2,1,2,2,0,1]
    ] },
  { id: 58, name: "Smart Opening", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,1,2,2,0,0]
    ] },
  { id: 59, name: "Hold Center", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [2,0,1,2,1,0,0]
    ] },
  { id: 60, name: "Hard Milestone", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,1,0,0,2,0,0]
    ] },
  { id: 61, name: "Hard Match I", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0]
    ] },
  { id: 62, name: "Hard Match II", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0]
    ] },
  { id: 63, name: "Hard Match III", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,0,0,0,1]
    ] },
  { id: 64, name: "Hard Match IV", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,2,0,1,0,0]
    ] },
  { id: 65, name: "Hard Match V", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,0,1,1,0,0]
    ] },
  { id: 66, name: "Hard Match VI", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,2,0,0]
    ] },
  { id: 67, name: "Hard Match VII", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,1,2,2,0]
    ] },
  { id: 68, name: "Hard Match VIII", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [1,2,0,0,0,0,2]
    ] },
  { id: 69, name: "Hard Match IX", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,1,0,0,0,0],
      [0,0,2,1,0,0,0]
    ] },
  { id: 70, name: "Hard Match X", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,1,2,1,0,0]
    ] },
  { id: 71, name: "Pressure Cooker", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,2,0,0],
      [0,0,1,1,1,2,0]
    ] },
  { id: 72, name: "Tight Space", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,2,0,0],
      [0,0,0,1,1,0,0],
      [0,0,2,2,1,2,1]
    ] },
  { id: 73, name: "Blue Ahead", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,0,2,1,0,0],
      [0,0,1,1,2,1,0]
    ] },
  { id: 74, name: "Counter Strike", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,2,0,1,0,0],
      [1,1,2,0,2,1,0]
    ] },
  { id: 75, name: "Narrow Win", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,2,0,0],
      [0,1,1,2,2,1,0]
    ] },
  { id: 76, name: "Defense First", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,2,2,0,0,0],
      [0,1,1,1,2,2,0]
    ] },
  { id: 77, name: "Thin Margin", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,0,2,2,0,0],
      [1,2,1,1,2,1,0]
    ] },
  { id: 78, name: "Late Game", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,0,2,1,0,0],
      [0,2,1,1,2,1,2]
    ] },
  { id: 79, name: "Crowded Board", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,0,2,2,0,0],
      [0,0,1,1,1,0,0],
      [2,2,1,2,2,1,1]
    ] },
  { id: 80, name: "Hard Push", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,1,1,2,0,0],
      [2,1,1,2,2,1,0]
    ] },
  { id: 81, name: "Hidden Vertical", turn: 1, ai: "hard", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,1,0,0,0],
      [2,0,0,1,2,0,0],
      [2,1,1,2,2,0,0]
    ] },
  { id: 82, name: "Hidden Horizontal", turn: 1, ai: "hard", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,2,2,0,0,1,0],
      [2,1,1,1,0,1,2]
    ] },
  { id: 83, name: "Diagonal Sneak", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,2,1,2,1,0,0],
      [0,1,2,1,2,1,0]
    ] },
  { id: 84, name: "Back Diagonal", turn: 1, ai: "hard", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [2,0,0,1,2,0,0],
      [1,2,0,1,1,2,2]
    ] },
  { id: 85, name: "Crowded Win", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,1,0,0],
      [1,2,2,2,1,0,0],
      [2,1,1,1,2,2,0]
    ] },
  { id: 86, name: "High Diagonal", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,2,1,2,0,0],
      [0,2,1,2,1,1,2]
    ] },
  { id: 87, name: "Edge Squeeze", turn: 1, ai: "hard", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,0,0,0,0],
      [2,1,1,1,0,0,2]
    ] },
  { id: 88, name: "Middle Trap", turn: 1, ai: "hard", objective: {"type":"win_in","moves":1}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,1,0,0],
      [0,0,2,1,2,0,0],
      [1,1,2,1,2,2,2]
    ] },
  { id: 89, name: "Almost Full", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,1,0,0,2,0,0],
      [1,2,0,1,1,0,2],
      [2,1,1,2,2,0,1],
      [1,2,2,1,1,2,2]
    ] },
  { id: 90, name: "Final Puzzle", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [2,0,0,2,1,0,0],
      [1,2,1,2,2,0,0],
      [2,1,1,1,2,1,2]
    ] },
  { id: 91, name: "Master Match I", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,2,2,1,0,0]
    ] },
  { id: 92, name: "Master Match II", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,2,0,0],
      [0,1,1,2,2,1,2]
    ] },
  { id: 93, name: "Master Match III", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,1,0,0],
      [0,2,0,1,2,1,0]
    ] },
  { id: 94, name: "Master Match IV", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,1,1,1,0,0],
      [0,2,2,1,2,1,0]
    ] },
  { id: 95, name: "Master Match V", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,0,2,2,0,0],
      [0,0,1,1,1,0,0],
      [0,2,1,2,2,1,0]
    ] },
  { id: 96, name: "Grand Setup", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,2,0,0],
      [0,0,0,2,1,0,0],
      [0,1,2,1,1,2,0]
    ] },
  { id: 97, name: "Deep Think", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,0,0,0],
      [0,0,0,1,1,0,0],
      [0,0,1,2,2,0,0],
      [2,1,1,2,1,2,0]
    ] },
  { id: 98, name: "The Gauntlet", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,2,1,0,0],
      [0,0,1,1,2,0,0],
      [0,2,2,1,1,2,1]
    ] },
  { id: 99, name: "Almost Legend", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,0,1,0,0],
      [0,0,0,2,2,0,0],
      [0,0,2,1,1,0,0],
      [1,2,1,2,2,1,0]
    ] },
  { id: 100, name: "Connect Four Legend", turn: 1, ai: "hard", objective: {"type":"win"}, grid: [
      [0,0,0,0,0,0,0],
      [0,0,0,0,0,0,0],
      [0,0,0,1,0,0,0],
      [0,0,0,2,2,0,0],
      [0,0,1,2,1,0,0],
      [2,1,1,2,2,1,0]
    ] },
];

function cloneGrid(g) { return g.map((row) => row.slice()); }

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateEndless(n) {
  const rng = mulberry32((n * 2654435761) >>> 0);
  const tier = n - CAMPAIGN_LEVELS; // 1..
  // Every 5th endless level is a win_in_1 puzzle; others are campaign-vs-AI setups.
  if (tier % 5 === 0) {
    // Build a simple win_in_1 puzzle by placing a base and a 3-in-a-row opportunity.
    const g = emptyGrid();
    const col = Math.floor(rng() * 4); // 0..3 start for horizontal
    const row = 5 - Math.floor(rng() * 2); // bottom two rows
    // place support under target row where needed
    for (let c = col; c < col + 3; c++) {
      for (let r = ROWS - 1; r > row; r--) {
        if (!g[r][c]) g[r][c] = (rng() < 0.5 ? 1 : 2);
      }
      if (!g[row][c]) g[row][c] = 1;
    }
    // place some filler opponent pieces (valid, no wins created ideally)
    let fillers = 2 + Math.floor(rng() * 4);
    let guard = 0;
    while (fillers > 0 && guard++ < 200) {
      const c = Math.floor(rng() * COLS);
      const r = lowRow(g, c);
      if (r < 0) continue;
      if (c >= col && c < col + 3 && r === row) continue;
      // avoid giving opponent an immediate win and avoid filling the solution column
      if (c === col + 3 && r === row) continue;
      g[r][c] = 2;
      if (winCellsAt(g, r, c)) { g[r][c] = 0; continue; }
      fillers--;
    }
    // ensure solution column is playable at row
    const test = g.map(row2 => row2.slice());
    const rSol = lowRow(test, col + 3);
    let ok = false;
    if (rSol === row) { test[rSol][col + 3] = 1; ok = Boolean(winCellsAt(test, rSol, col + 3)); }
    let won = 0, c1 = 0, c2 = 0;
    for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) { if (g[rr][cc] === 1) c1++; if (g[rr][cc] === 2) c2++; if (g[rr][cc] && winCellsAt(g, rr, cc)) won = g[rr][cc]; }
    if (!ok || won || Math.abs(c1 - c2) > 2) {
      // fallback: simple horizontal on empty board
      const g2 = emptyGrid();
      g2[5][0]=1; g2[5][1]=1; g2[5][2]=1; g2[5][4]=2; g2[5][5]=2;
      return { id:n, name:'Endless Puzzle '+tier, turn:1, ai:'hard', objective:{type:'win_in',moves:1}, grid:g2 };
    }
    return { id:n, name:'Endless Puzzle '+tier, turn:1, ai: tier % 10 === 0 ? 'hard' : 'easy', objective:{type:'win_in',moves:1}, grid:g };
  }

  // Campaign-vs-AI setup
  const g = emptyGrid();
  const pieces = Math.min(10, 2 + Math.floor(rng() * 6) + Math.floor(tier / 10));
  let placed = 0;
  let guard = 0;
  while (placed < pieces && guard++ < 300) {
    const c = Math.floor(rng() * COLS);
    const r = lowRow(g, c);
    if (r < 0) continue;
    const p = (placed % 2 === 0) ? 1 : 2;
    g[r][c] = p;
    if (winCellsAt(g, r, c)) { g[r][c] = 0; continue; }
    placed++;
  }
  const ai = (tier % 3 === 0) ? 'hard' : (tier % 3 === 1 ? 'easy' : 'hard');
  return { id:n, name:'Endless Match '+tier, turn:1, ai, objective:{type:'win'}, grid:g };
}

function getLevelConfig(n) {
  const num = Math.max(1, n | 0);
  if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
  return generateEndless(num);
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { unlocked: 1 };
    const parsed = JSON.parse(raw);
    const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(parsed.unlocked, 10) || 1));
    return { unlocked };
  } catch (_) { return { unlocked: 1 }; }
}

function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: Math.max(1, p.unlocked | 0) })); } catch (_) {}
}

function clearOldProgress() {
  try { for (const k of OLD_PROGRESS_KEYS) localStorage.removeItem(k); } catch (_) {}
}
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"connect-four"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* ---------- local (non-synced) state ---------- */
    let diff = "hard";
    let busy = false;
    let aiQueued = false;
    let hoverC = null;
    let cursor = 3;
    let cursorVisible = false;
    let hintCol = null;
    let hintKey = -1; // state.moves the current hint was computed for
    let skipAI = false;
    const cheats = { weak: false, threats: false, hint: false };
    let history = []; // offline snapshots for the Undo cheat
    const score = { w: 0, l: 0, d: 0 };
    let talliedRound = 0;
    let resultShown = false;
    let resultOpen = false;
    let renderedRound = -1;
    let renderedMoves = -1;
    let discEls = [];
    let helpOpen = true, /* "How to play" muncul lebih dulu setiap kali masuk game */
        cheatsOpen = false, paused = false;

    /* ---------- campaign (AI mode) ---------- */
    let campaignProgress = { unlocked: 1 };
    let levelNum = 1;
    let levelCfg = null;
    if (!online) {
        clearOldProgress();
        campaignProgress = loadProgress();
        saveProgress(campaignProgress);
        levelNum = campaignProgress.unlocked;
    }

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so the AI drop / result never jump ahead. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const nowMs = () => Date.now() - pauseOffset;

    function later(key, fn, ms) {
        clearTimer(key);
        if (paused) {
            deferredTimers.push({ key, fn, wait: Math.max(0, ms) });
            return;
        }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn });
    }
    function clearTimer(key) {
        const rec = timers.get(key);
        if (rec) {
            clearTimeout(rec.id);
            timers.delete(key);
        }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferredTimers = [];
    }
    function pauseTimers() {
        const now = nowMs();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.key, t.fn, t.wait);
    }

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "cf",
      boardClass: "cf-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip"><i class="cf-dot" data-dot></i><b data-turn>Ready</b></span>' },
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip" data-you>You: Red</span>' },
        { raw: '<span class="gui-chip" data-level>Level 1/100</span>' },
        { raw: '<span class="gui-chip" data-score>0W · 0L · 0D</span>' },
        { raw: '<span class="gui-chip" data-mode>Solo</span>' },
      ],
      controls: [
        { label: "AI: Hard", hidden: online, attrs: ' data-diff aria-label="AI difficulty" title="Toggle AI strength"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "cf-svg", viewBox: "0 0 472 472", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Connect Four board" }, board);
          mk("rect", { x: 4, y: 64, width: 464, height: 408, rx: 18, class: "cf-frame" }, svg);
          for (const ref of ["holes", "hls", "threats", "discs", "marks"]) mk("g", { ["data-" + ref]: "" }, svg);
          mk("circle", { class: "cf-ghost", "data-ghost": "", r: 22, cy: 32, fill: "#ef4444" }, svg);
          mk("g", { "data-hits": "" }, svg);
          return { svg };
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          note: "Offline games only",
          toggles: [
            { key: "cheat", value: "weak", label: "Weak AI (random moves)" },
            { key: "cheat", value: "threats", label: "Threat scanner (win in 1–3)" },
            { key: "cheat", value: "hint", label: "Best move hint (auto)" },
            { key: "cheat", value: "skip", label: "Skip AI turn (once)" },
          ],
          cardActions: [
            { key: "cheat", value: "undo", label: "Undo my last move" },
          ],
        },
        over: {
          title: '<span data-el="resultTitle">Result</span>',
          body: '<p class="cf-meta" data-el="resultSub"></p>',
          note: "Press R for a new round",
          primary: "Play again", primaryAction: "again",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a column to drop your disc.",
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">7</span> drop directly into a column.',
              '<span class="gui-kbd">←</span> <span class="gui-kbd">→</span> aim, <span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> / <span class="gui-kbd">↓</span> drop.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> close',
            ] },
            { title: "Mobile", items: [
              "Tap a column to drop a disc; the board keeps its square shape.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Rules", items: [
              "Connect four of your discs horizontally, vertically or diagonally to win.",
              "The board is 7 columns × 6 rows; a full board with no winner is a draw.",
              "Who moves first is random. In Room mode your red/blue seat is random too.",
              "Your seat, turn, W-L-D tally and AI strength live in the HUD bar.",
              "Cheats (auto hint, threat scan, undo, skip AI, weak AI) are offline only.",
              "Campaign: 100 handcrafted levels, then endless 101+ generated setups. Win to unlock the next level.",
              "Threat rings mark a forced win in 1–3 drops: amber = AI, green = you.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------- dom helpers ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const mk = ui.mk;

    const svg = $(".cf-svg");
    const gHoles = $("[data-holes]");
    const gHls = $("[data-hls]");
    const gThreats = $("[data-threats]");
    const gDiscs = $("[data-discs]");
    const gMarks = $("[data-marks]");
    const gHits = $("[data-hits]");
    const ghost = $("[data-ghost]");
    const statusEl = $("[data-status]");
    const dotEl = $("[data-dot]");
    const turnEl = $("[data-turn]");
    const youEl = $("[data-you]");
    const levelEl = $("[data-level]");
    const scoreEl = $("[data-score]");
    const modeEl = $("[data-mode]");
    const ov = {
        cheat: $('[data-ov="cheat"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'),
    };
    const resultTitle = $('[data-el="resultTitle"]');
    const resultSub = $('[data-el="resultSub"]');
    const diffBtn = $("[data-diff]");
    const diffLabel = diffBtn.querySelector(".gui-btn-label");
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const hintBtn = $('[data-cheat="hint"]');
    const undoBtn = $('[data-cheat="undo"]');
    const skipBtn = $('[data-cheat="skip"]');
    const weakBtn = $('[data-cheat="weak"]');
    const threatBtn = $('[data-cheat="threats"]');

    const cxOf = (c) => 44 + c * 64;
    const cyOf = (r) => 108 + r * 64;

    /* ---------- static board + pointer input (mouse & touch) ---------- */
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
            mk("circle", { cx: cxOf(c), cy: cyOf(r), r: 27, class: "cf-hole" }, gHoles);

    const hlEls = [];
    for (let c = 0; c < COLS; c++) {
        hlEls.push(
            mk("rect", { x: 12 + c * 64, y: 64, width: 64, height: 408, class: "cf-hl" }, gHls),
        );
        const hit = mk(
            "rect",
            { x: 12 + c * 64, y: 0, width: 64, height: 472, class: "cf-hit" },
            gHits,
        );
        hit.addEventListener("pointerdown", () => tryDrop(c));
        hit.addEventListener("pointerenter", () => {
            hoverC = c;
            cursor = c;
            refreshHover();
        });
        hit.addEventListener("pointerleave", () => {
            hoverC = null;
            refreshHover();
        });
    }
    svg.addEventListener("pointerleave", () => {
        hoverC = null;
        refreshHover();
    });

    /* ---------- seats / turns ---------- */
    // Random seat assignment in multiplayer: the host draws a seat (1 or 2)
    // every round, the guest gets the other one. Offline the human is red.
    function mySeat() {
        if (!online) return 1;
        if (!state) return room.isHost ? 1 : 2;
        return room.isHost ? state.hostSeat : 3 - state.hostSeat;
    }

    function freshState(prevRound) {
        if (!online) {
            levelCfg = getLevelConfig(levelNum);
            diff = levelCfg.ai === "easy" ? "easy" : "hard";
            const grid = cloneGrid(levelCfg.grid);
            let moves = 0;
            for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c]) moves++;
            return {
                grid,
                turn: levelCfg.turn === 2 ? 2 : 1,
                moves,
                over: false,
                winner: 0,
                winCells: null,
                lastMove: null,
                hostSeat: 1,
                round: prevRound + 1,
                levelNum,
                levelName: levelCfg.name || ("Level " + levelNum),
                objective: levelCfg.objective || { type: "win" },
            };
        }
        return {
            grid: emptyGrid(),
            turn: Math.random() < 0.5 ? 1 : 2, // random first mover (both modes)
            moves: 0,
            over: false,
            winner: 0,
            winCells: null,
            lastMove: null,
            hostSeat: online ? (Math.random() < 0.5 ? 1 : 2) : 1, // random seat
            round: prevRound + 1,
        };
    }

    function canPlay() {
        return Boolean(state) && !state.over && !busy && !paused && !helpOpen && !cheatsOpen && state.turn === mySeat();
    }

    /* ---------- canonical state flow (template pattern) ---------- */
    function publish() {
        settle();
        render();
        // Only the host writes canonical state to Firebase.
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(action, seat) {
        if (destroyed || !state || !action) return;
        if (action.type === "restart") {
            resetRound();
            publish();
            return;
        }
        if (action.type !== "drop") return;
        if (state.over || state.turn !== seat) return;
        const c = Number(action.col);
        if (!Number.isInteger(c) || c < 0 || c >= COLS) return;
        const r = lowRow(state.grid, c);
        if (r < 0) return;
        if (!online && seat === 1) history.push(JSON.parse(JSON.stringify(state)));
        if (seat === 2) hintCol = null;
        state.grid[r][c] = seat;
        state.moves++;
        state.lastMove = { r, c, p: seat };
        const cells = winCellsAt(state.grid, r, c);
        if (cells) {
            state.over = true;
            state.winner = seat;
            state.winCells = cells;
        } else if (state.moves >= ROWS * COLS) {
            state.over = true;
            state.winner = 0;
            state.winCells = null;
        } else {
            let next = 3 - seat;
            if (!online && seat === 1 && skipAI) {
                skipAI = false; // cheat: extra turn, AI is skipped once
                next = 1;
            }
            state.turn = next;
        }
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    function tryDrop(c) {
        if (!canPlay()) return;
        hintCol = null;
        submitAction({ type: "drop", col: c });
    }

    /* ---------- round management ---------- */
    function resetRound() {
        clearTimers();
        aiQueued = false;
        busy = false;
        history = [];
        hintCol = null;
        hintKey = -1;
        skipAI = false;
        talliedRound = 0;
        resultShown = false;
        resultOpen = false;
        cheatsOpen = false;
        state = freshState(state ? state.round : 0);
    }

    /* Score tally + offline AI scheduling after any state change. */
    function settle() {
        if (!state) return;
        if (state.over && talliedRound !== state.round) {
            talliedRound = state.round;
            const me = mySeat();
            if (state.winner === 0) score.d++;
            else if (state.winner === me) score.w++;
            else score.l++;
            if (!online && state.winner === me) {
                const nextUnlock = Math.max(campaignProgress.unlocked, levelNum + 1);
                if (nextUnlock !== campaignProgress.unlocked) {
                    campaignProgress = { unlocked: nextUnlock };
                    saveProgress(campaignProgress);
                }
            }
            if (!resultShown) {
                resultShown = true;
                later("result", showResult, 900);
            }
        }
        if (!online && !state.over && state.turn === 2 && !aiQueued) {
            aiQueued = true;
            later("ai", () => {
                aiQueued = false;
                aiTurn();
            }, 720);
        }
    }

    /* ---------- AI ---------- */
    function aiTurn() {
        if (destroyed || online || !state || state.over || state.turn !== 2) return;
        const cols = [];
        for (const c of ORDER) if (!state.grid[0][c]) cols.push(c);
        if (!cols.length) return;
        let pick;
        if (cheats.weak) pick = cols[(Math.random() * cols.length) | 0];
        else {
            pick = bestColumn(state.grid, 2, diff === "easy" ? 1 : 4, diff !== "easy");
            if (pick < 0) pick = cols[0];
        }
        applyAction({ type: "drop", col: pick }, 2);
    }

    /* ---------- cheats (offline only) ---------- */
    function undoCheat() {
        if (online || !state || !history.length) return;
        clearTimers();
        aiQueued = false;
        busy = false;
        if (talliedRound === state.round) {
            const me = mySeat();
            if (state.winner === 0) score.d = Math.max(0, score.d - 1);
            else if (state.winner === me) score.w = Math.max(0, score.w - 1);
            else score.l = Math.max(0, score.l - 1);
            talliedRound = 0;
        }
        resultShown = false;
        resultOpen = false;
        state = history.pop(); // back to before your last move (AI reply included)
        hintCol = null;
        hintKey = -1;
        render();
    }

    function handleCheat(kind) {
        if (online) return;
        if (kind === "hint") {
            cheats.hint = !cheats.hint;
            hintCol = null;
            hintKey = -1;
        } else if (kind === "undo") undoCheat();
        else if (kind === "skip") {
            if (state && !state.over) skipAI = !skipAI;
        } else if (kind === "weak") cheats.weak = !cheats.weak;
        else if (kind === "threats") cheats.threats = !cheats.threats;
        updateButtons();
        render();
    }

    /* ---------- rendering ---------- */
    function renderDiscs(animateLast) {
        gDiscs.innerHTML = "";
        discEls = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
        svg.classList.remove("cf-dim");
        for (let r = 0; r < ROWS; r++)
            for (let c = 0; c < COLS; c++) {
                const p = state.grid[r][c];
                if (!p) continue;
                const el = mk(
                    "circle",
                    { cx: cxOf(c), cy: cyOf(r), r: 27, class: "cf-disc", fill: COLORS[p] },
                    gDiscs,
                );
                discEls[r][c] = el;
                if (animateLast && state.lastMove && state.lastMove.r === r && state.lastMove.c === c) {
                    el.style.transform = "translateY(" + -(cyOf(r) - 32) + "px)";
                    el.style.transition = "transform .5s cubic-bezier(.3,.6,.4,1.08)";
                    requestAnimationFrame(() =>
                        requestAnimationFrame(() => {
                            if (!destroyed) el.style.transform = "translateY(0)";
                        }),
                    );
                }
            }
        if (state.over && state.winCells) {
            svg.classList.add("cf-dim");
            state.winCells.forEach((cell) => {
                const el = discEls[cell[0]][cell[1]];
                if (el) el.classList.add("cf-winner");
                mk("circle", { cx: cxOf(cell[1]), cy: cyOf(cell[0]), r: 27, class: "cf-ring" }, gDiscs);
            });
        }
    }

    function renderMarks() {
        gThreats.innerHTML = "";
        gMarks.innerHTML = "";
        if (!state || state.over || online) return;
        if (cheats.threats) {
            const threats = analyzeThreats(state.grid, 3);
            const labels = new Map();
            for (const [seat, cls] of [[2, "cf-threat"], [1, "cf-chance"]]) {
                threats[seat].forEach((n, c) => {
                    const r = lowRow(state.grid, c);
                    if (r < 0) return;
                    mk("circle", { cx: cxOf(c), cy: cyOf(r), r: seat === 2 ? 27 : 21, class: cls }, gThreats);
                    labels.set(c, [...(labels.get(c) || []), n]);
                });
            }
            labels.forEach((ns, c) => {
                const r = lowRow(state.grid, c);
                mk("text", { x: cxOf(c), y: cyOf(r) + 3, class: "cf-threat-n", text: ns.join("/") }, gThreats);
            });
        }
        if (hintCol != null && !state.grid[0][hintCol]) {
            const x = cxOf(hintCol);
            mk("polygon", {
                points: x - 9 + ",12 " + (x + 9) + ",12 " + x + ",30",
                fill: COLORS[1],
                class: "cf-hintmark",
            }, gMarks);
            mk("text", { x, y: 45, class: "cf-hintlabel", text: "BEST" }, gMarks);
        }
    }

    function refreshHover() {
        hlEls.forEach((h) => (h.style.opacity = 0));
        const c = hoverC != null ? hoverC : cursorVisible ? cursor : null;
        if (c != null && canPlay() && lowRow(state.grid, c) >= 0) {
            ghost.setAttribute("cx", cxOf(c));
            ghost.setAttribute("fill", COLORS[mySeat()]);
            ghost.classList.add("cf-on");
            hlEls[c].style.opacity = 0.12;
        } else {
            ghost.classList.remove("cf-on");
        }
    }

    function setStatus(text, color, thinking) {
        statusEl.textContent = text;
        dotEl.style.background = color;
        statusEl.classList.toggle("cf-thinking", Boolean(thinking));
    }

    function setCheatState(btn, on, onLabel, offLabel) {
        btn.classList.toggle("on", on);
        const em = btn.querySelector("em");
        if (em) em.textContent = on ? onLabel : offLabel;
    }
    function updateButtons() {
        if (diffLabel) diffLabel.textContent = diff === "hard" ? "AI: Hard" : "AI: Easy";
        setCheatState(weakBtn, cheats.weak, "ON", "OFF");
        setCheatState(threatBtn, cheats.threats, "ON", "OFF");
        setCheatState(hintBtn, cheats.hint, "ON", "OFF");
        setCheatState(skipBtn, skipAI, "ARMED", "ARM");
        skipBtn.disabled = !state || state.over;
        undoBtn.disabled = online || !history.length;
        hintBtn.disabled = online;
    }

    /* Overlays suppress each other: help > cheats > pause > result.
       HUD labels update via the label span so the icon is never destroyed. */
    function syncUI() {
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatsOpen || cheats.weak || cheats.threats || cheats.hint || skipAI);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        if (diffLabel) diffLabel.textContent = diff === "hard" ? "AI: Hard" : "AI: Easy";
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = Date.now();
            pauseTimers();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }

    function restartRound() {
        helpOpen = false;
        cheatsOpen = false;
        if (paused) togglePause(false);
        submitAction({ type: "restart" });
    }

    function nextOrRetry() {
        helpOpen = false;
        cheatsOpen = false;
        if (paused) togglePause(false);
        if (!online && state && state.over && state.winner === mySeat()) {
            // advance to next level (endless after 100)
            levelNum = Math.max(1, levelNum + 1);
        }
        // on loss/draw or non-campaign, retry same level / restart round
        restartRound();
    }

    function render() {
        if (destroyed) return;
        updateButtons();
        if (!state) {
            setStatus("Waiting for host", "#64748b", false);
            turnEl.textContent = "—";
            youEl.textContent = "You: " + NAMES[mySeat()];
            levelEl.textContent = online ? "Level -" : ("Level " + levelNum + (levelNum > CAMPAIGN_LEVELS ? "+" : "/" + CAMPAIGN_LEVELS));
            scoreEl.textContent = score.w + "W · " + score.l + "L · " + score.d + "D";
            modeEl.textContent = online ? "Room" : "Solo";
            gDiscs.innerHTML = "";
            gThreats.innerHTML = "";
            gMarks.innerHTML = "";
            refreshHover();
            syncUI();
            return;
        }
        const me = mySeat();
        const newRound = state.round !== renderedRound;
        const advanced = !newRound && state.lastMove && state.moves === renderedMoves + 1;
        if (newRound || state.moves !== renderedMoves) {
            renderDiscs(advanced);
            renderedRound = state.round;
            renderedMoves = state.moves;
            if (advanced) {
                busy = true;
                later("busy", () => {
                    busy = false;
                    render();
                }, 500);
            }
        }
        if (cheats.hint && canPlay() && hintKey !== state.moves) {
            hintKey = state.moves;
            hintCol = bestColumn(state.grid, me, 4, true);
        } else {
            hintKey = -1; // recompute as soon as the player can act again
            hintCol = null;
        }
        renderMarks();
        refreshHover();
        if (state.over) {
            if (state.winner === 0) setStatus("Draw", "#94a3b8", false);
            else
                setStatus(
                    state.winner === me ? "You win" : online ? "Rival wins" : "AI wins",
                    COLORS[state.winner],
                    false,
                );
        } else if (state.turn === me) {
            const obj = (!online && state.objective && state.objective.type === "win_in")
                ? "Win in " + state.objective.moves
                : "Your turn";
            setStatus(obj, COLORS[me], false);
        } else {
            setStatus(online ? "Rival's turn" : "AI thinking", COLORS[state.turn], !online);
        }
        turnEl.textContent = NAMES[state.turn];
        youEl.textContent = "You: " + NAMES[me];
        if (!online) {
            const n = state.levelNum || levelNum;
            levelEl.textContent = "Lv " + n + (n > CAMPAIGN_LEVELS ? "+" : "/" + CAMPAIGN_LEVELS);
            levelEl.title = (state.levelName || "") + (state.objective && state.objective.type === "win_in" ? " - Win in " + state.objective.moves : " - Win the match");
        } else {
            levelEl.textContent = "Room";
        }
        scoreEl.textContent = score.w + "W · " + score.l + "L · " + score.d + "D";
        modeEl.textContent = online ? "Room" : ("AI " + (diff === "hard" ? "Hard" : "Easy"));
        syncUI();
    }

    function showResult() {
        if (destroyed || !state || !state.over) return;
        const me = mySeat();
        const won = state.winner === me;
        if (state.winner === 0) {
            resultTitle.textContent = "Draw";
            resultTitle.style.color = "";
        } else {
            resultTitle.textContent = won ? "You win" : online ? "Rival wins" : "AI wins";
            resultTitle.style.color = COLORS[state.winner];
        }
        if (!online) {
            const lvlName = state.levelName || ("Level " + levelNum);
            const obj = state.objective || { type: "win" };
            const objText = obj.type === "win_in" ? ("Win in " + obj.moves + " move" + (obj.moves === 1 ? "" : "s")) : "Win the match";
            const nextN = levelNum + 1;
            const nextText = won
                ? (nextN > CAMPAIGN_LEVELS ? "Endless level " + nextN + " unlocked." : "Level " + nextN + " unlocked.")
                : "Try this level again.";
            resultSub.textContent = "Level " + levelNum + (levelNum > CAMPAIGN_LEVELS ? "+" : "/" + CAMPAIGN_LEVELS) + " - " + lvlName + ". " + objText + ". " + nextText + " Session " + score.w + "-" + score.l + "-" + score.d + ".";
            const again = root.querySelector('[data-ui-action="again"], [data-again]');
            if (again) {
                const label = again.querySelector(".gui-btn-label") || again;
                if (won) label.textContent = nextN > CAMPAIGN_LEVELS ? "Next Endless" : "Next Level";
                else label.textContent = "Try Again";
            }
        } else {
            resultSub.textContent = "Session " + score.w + " - " + score.l + " - " + score.d;
            const again = root.querySelector('[data-ui-action="again"], [data-again]');
            if (again) { const label = again.querySelector(".gui-btn-label") || again; label.textContent = "Play again"; }
        }
        resultOpen = true;
        syncUI();
    }

    /* ---------- click delegation ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) {
            if (!online) { cheatsOpen = !cheatsOpen; render(); }
            return;
        }
        if (t.closest("[data-cheats-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartRound(); return; }
        if (t.closest("[data-again]") || t.closest('[data-ui-action="again"]')) { nextOrRetry(); return; }
        if (t.closest("[data-diff]")) {
            if (!online) { diff = diff === "hard" ? "easy" : "hard"; updateButtons(); syncUI(); }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) handleCheat(ch.getAttribute("data-cheat"));
    }

    /* ---------- keyboard (desktop) ---------- */
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
        const code = e.code || "";
        const k = e.key;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault();
            return;
        }
        if (code === "KeyC") {
            if (!e.repeat && !online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            e.preventDefault();
            return;
        }
        if (code === "KeyP") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault();
            return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            else if (cursorVisible) { cursorVisible = false; refreshHover(); }
            e.preventDefault();
            return;
        }
        if (code === "KeyR") {
            if (!e.repeat) restartRound();
            e.preventDefault();
            return;
        }
        if (tag === "BUTTON") return; /* keep native Enter/Space on HUD buttons */
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (k >= "1" && k <= "7") {
            cursor = Number(k) - 1;
            tryDrop(cursor);
            return;
        }
        if (k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            cursor = Math.min(COLS - 1, Math.max(0, cursor + (k === "ArrowRight" ? 1 : -1)));
            cursorVisible = true;
            hoverC = null;
            refreshHover();
            return;
        }
        if (k === "Enter" || k === " " || k === "ArrowDown") {
            if (cursorVisible) {
                e.preventDefault();
                tryDrop(cursor);
            }
            return;
        }
    }

    /* ---------- boot ---------- */
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    if (online) {
        room.onRoom((nextRoom) => {
            if (destroyed) return;
            roomData = nextRoom;
            render();
        });
        if (room.isHost) {
            resetRound();
            publish();
            // Guest seat is the opposite of the randomly drawn host seat.
            room.onAction((action) => applyAction(action, 3 - state.hostSeat));
        } else {
            render();
            room.onState((nextState) => {
                if (destroyed) return;
                state = nextState;
                settle();
                render();
            });
        }
    } else {
        resetRound();
        publish();
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"connect-four"));
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            root.replaceChildren();
        },
    };
}
