/* ==== GAME: sliding-puzzle.js ==== */

/* =============================================================
SLIDING PUZZLE - MGP puzzle module (ESM / mount() template)
Classic 15-puzzle in 3x3, 4x4 and 5x5. Shuffle is always
solvable: 150+ random legal moves from the solved state, never
undoing the previous move. Tiles are SVG groups animated with a
CSS transform transition. No canvas, no emoji, no assets.
============================================================= */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- sliding-puzzle (.slp-) ---- */
.slp{--ink:#e5e7eb;--mut:#94a3b8;--line:#ffffff1a;--accent:#8b5cf6}
.slp.game-fill>.slp-board[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.slp-board{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;padding:10px;border:1px solid var(--line);border-radius:12px;background:#111831;overflow:hidden}
.slp-wrap{width:100%;height:100%;min-height:0;display:flex;align-items:center;justify-content:center}
.slp-svg{display:block;width:100%;height:100%;max-width:min(100%,520px);max-height:100%;touch-action:manipulation}
.slp-bg{fill:#111831;stroke:#ffffff14;stroke-width:1}
.slp-tile{cursor:pointer;transition:transform .13s ease}
.slp-tile:hover .slp-r{fill:#7c3aed}
.slp-hint .slp-r{fill:#b45309;stroke:#fbbf24}
@media (max-width:640px){
.slp.game-fill>.slp-board[data-board]{flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
}
`;


export const META = {
    id: "sliding-puzzle",
    name: "Sliding Puzzle",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Slide tiles into the gap and order the board. 100 handcrafted campaign levels, then endless 101+ generated puzzles.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="14" height="14" rx="3"/><rect x="17" y="2" width="14" height="14" rx="3"/><rect x="32" y="2" width="14" height="14" rx="3"/><rect x="2" y="17" width="14" height="14" rx="3"/><rect x="17" y="17" width="14" height="14" rx="3"/><rect x="32" y="17" width="14" height="14" rx="3"/><rect x="2" y="32" width="14" height="14" rx="3"/><rect x="17" y="32" width="14" height="14" rx="3"/><g font-size="9" text-anchor="middle" font-family="inherit" fill="currentColor" stroke="none"><text x="9" y="12.5">1</text><text x="24" y="12.5">2</text><text x="39" y="12.5">3</text><text x="9" y="27.5">4</text><text x="24" y="27.5">5</text><text x="39" y="27.5">6</text><text x="9" y="42.5">7</text><text x="24" y="42.5">8</text></g></svg>',
    bg: ["#ede9fe", "#c4b5fd"],
};

const STORAGE_KEY = "slidingPuzzleCampaign_v1";
const PROGRESS_SCHEMA = 1;
const CAMPAIGN_LEVELS = 100;

/* ---------- pure rules (module scope for campaign + tests) ---------- */
/* tiles: array of length cols*rows, values 1..N-1, 0 = the gap */
function solvedTiles(cols, rows) {
    const t = [];
    for (let i = 1; i < cols * rows; i++) t.push(i);
    t.push(0);
    return t;
}

function isSolved(tiles, cols) {
    const n = tiles.length;
    for (let i = 0; i < n - 1; i++)
        if (tiles[i] !== i + 1) return false;
    return tiles[n - 1] === 0;
}

/* pure: slide the tile at index idx into the gap when it is
     orthogonally adjacent; returns a NEW array, or null when the
     move is illegal. */
function applyMove(tiles, idx, cols) {
    const n = tiles.length;
    if (idx < 0 || idx >= n || tiles[idx] === 0) return null;
    const gap = tiles.indexOf(0);
    const dr = Math.floor(idx / cols) - Math.floor(gap / cols);
    const dc = (idx % cols) - (gap % cols);
    if (Math.abs(dr) + Math.abs(dc) !== 1) return null;
    const out = tiles.slice();
    out[gap] = tiles[idx];
    out[idx] = 0;
    return out;
}

/* always-solvable shuffle: 150+ random legal moves from the
     solved state, never immediately undoing the previous move.
     Returns { tiles, moves } where moves lists the tile values in
     the order they were slid. */
function genShuffle(cols, rows) {
    let tiles = solvedTiles(cols, rows);
    const n = cols * rows;
    const steps = Math.max(150, n * 18);
    const moves = [];
    let prevTile = -1;
    for (let s = 0; s < steps; s++) {
        const gap = tiles.indexOf(0);
        const r = Math.floor(gap / cols),
            c = gap % cols;
        const cand = [];
        if (r > 0) cand.push(gap - cols);
        if (r < rows - 1) cand.push(gap + cols);
        if (c > 0) cand.push(gap - 1);
        if (c < cols - 1) cand.push(gap + 1);
        let pool = cand.filter((i) => tiles[i] !== prevTile);
        if (!pool.length) pool = cand;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const val = tiles[pick];
        moves.push(val);
        tiles = tiles.slice();
        tiles[gap] = val;
        tiles[pick] = 0;
        prevTile = val;
    }
    if (isSolved(tiles, cols)) return genShuffle(cols, rows); // astronomically rare
    return { tiles, moves };
}

/* proof of solvability: replay every shuffle move backwards.
     Returns the solved board, or null when any inverse move is
     illegal (which would mean the shuffle was broken). */
function replayInverse(tiles, moves, cols) {
    let t = tiles.slice();
    for (let k = moves.length - 1; k >= 0; k--) {
        const idx = t.indexOf(moves[k]);
        const next = applyMove(t, idx, cols);
        if (!next) return null;
        t = next;
    }
    return t;
}

/* 100 handcrafted predefined campaign levels (static, solvable by construction).
   Level 101+ uses genShuffle endless generator. */
const LEVELS = [
  { id:1, size:3, tiles:[2,3,0,1,5,7,4,8,6] },
  { id:2, size:3, tiles:[5,2,0,1,7,3,8,4,6] },
  { id:3, size:3, tiles:[6,2,1,7,4,3,0,5,8] },
  { id:4, size:3, tiles:[5,8,1,7,0,2,6,3,4] },
  { id:5, size:3, tiles:[0,2,5,4,7,8,3,6,1] },
  { id:6, size:3, tiles:[1,6,2,4,0,8,5,7,3] },
  { id:7, size:3, tiles:[5,6,1,7,3,8,0,2,4] },
  { id:8, size:3, tiles:[8,5,6,4,0,7,3,2,1] },
  { id:9, size:3, tiles:[1,7,0,4,8,3,5,6,2] },
  { id:10, size:3, tiles:[3,8,5,1,4,2,6,7,0] },
  { id:11, size:3, tiles:[5,8,1,2,4,6,3,7,0] },
  { id:12, size:3, tiles:[2,7,6,8,5,4,3,1,0] },
  { id:13, size:3, tiles:[4,5,2,7,0,6,1,3,8] },
  { id:14, size:3, tiles:[2,4,5,1,6,7,8,3,0] },
  { id:15, size:3, tiles:[0,2,1,7,3,5,4,6,8] },
  { id:16, size:3, tiles:[5,1,4,2,0,8,6,3,7] },
  { id:17, size:3, tiles:[6,1,5,8,7,3,0,2,4] },
  { id:18, size:3, tiles:[0,3,7,4,1,6,8,5,2] },
  { id:19, size:3, tiles:[5,4,8,3,0,7,2,1,6] },
  { id:20, size:3, tiles:[4,5,3,7,0,1,2,8,6] },
  { id:21, size:4, tiles:[5,1,3,6,9,2,11,4,14,13,8,7,10,15,12,0] },
  { id:22, size:4, tiles:[1,0,7,3,9,2,5,4,13,6,12,10,14,15,8,11] },
  { id:23, size:4, tiles:[0,3,8,2,1,5,11,4,9,7,10,15,13,6,12,14] },
  { id:24, size:4, tiles:[6,8,5,7,3,10,12,2,1,0,4,15,9,13,14,11] },
  { id:25, size:4, tiles:[1,2,4,7,5,14,9,3,0,13,10,8,6,11,15,12] },
  { id:26, size:4, tiles:[9,10,2,4,13,1,7,6,14,12,8,15,11,3,0,5] },
  { id:27, size:4, tiles:[10,8,3,4,1,2,13,6,14,11,0,7,5,9,15,12] },
  { id:28, size:4, tiles:[15,0,10,4,7,2,9,8,3,13,14,11,1,6,12,5] },
  { id:29, size:4, tiles:[2,4,8,11,5,7,13,12,10,9,15,6,3,0,14,1] },
  { id:30, size:4, tiles:[11,9,2,0,13,5,1,4,7,14,6,8,10,12,3,15] },
  { id:31, size:4, tiles:[5,1,8,7,12,10,2,15,3,13,6,4,9,0,14,11] },
  { id:32, size:4, tiles:[11,1,7,0,4,6,15,2,3,13,5,8,14,10,12,9] },
  { id:33, size:4, tiles:[9,10,0,6,1,7,2,11,8,5,3,4,13,14,15,12] },
  { id:34, size:4, tiles:[14,7,2,8,0,5,6,4,12,13,10,3,15,1,9,11] },
  { id:35, size:4, tiles:[2,1,15,12,10,0,11,6,13,5,14,8,3,9,7,4] },
  { id:36, size:4, tiles:[14,13,9,15,2,6,0,4,3,5,1,8,7,12,10,11] },
  { id:37, size:4, tiles:[14,3,8,2,9,7,6,0,15,5,12,4,13,1,11,10] },
  { id:38, size:4, tiles:[4,13,11,1,10,6,2,8,9,3,5,12,0,14,15,7] },
  { id:39, size:4, tiles:[7,3,12,4,8,2,11,14,1,5,15,6,10,0,9,13] },
  { id:40, size:4, tiles:[6,10,5,8,14,9,13,1,3,2,11,0,15,7,12,4] },
  { id:41, size:4, tiles:[7,13,1,10,5,0,12,4,14,3,8,6,9,11,2,15] },
  { id:42, size:4, tiles:[5,0,12,6,15,3,14,8,4,1,7,11,13,2,9,10] },
  { id:43, size:4, tiles:[5,6,3,15,9,1,11,2,13,7,0,12,14,8,10,4] },
  { id:44, size:4, tiles:[6,3,15,4,11,5,0,7,13,8,14,12,9,10,2,1] },
  { id:45, size:4, tiles:[1,5,0,3,7,12,13,4,6,9,14,8,10,15,2,11] },
  { id:46, size:4, tiles:[4,0,10,9,1,2,7,6,12,13,11,3,5,15,14,8] },
  { id:47, size:4, tiles:[12,4,2,3,10,5,15,9,13,1,7,6,14,11,8,0] },
  { id:48, size:4, tiles:[3,14,7,11,9,10,6,2,15,5,4,8,0,12,13,1] },
  { id:49, size:4, tiles:[8,2,1,12,6,15,10,0,3,4,7,11,13,14,5,9] },
  { id:50, size:4, tiles:[1,7,2,13,15,11,4,6,14,0,12,8,9,10,3,5] },
  { id:51, size:4, tiles:[12,8,15,4,14,1,13,7,0,6,5,10,3,11,9,2] },
  { id:52, size:4, tiles:[15,6,2,10,3,13,0,9,4,8,12,5,1,14,7,11] },
  { id:53, size:4, tiles:[13,11,12,3,2,7,5,8,6,15,9,4,14,0,1,10] },
  { id:54, size:4, tiles:[5,14,13,7,3,4,0,2,1,10,8,11,12,9,6,15] },
  { id:55, size:4, tiles:[14,6,8,10,9,0,4,1,2,5,3,12,15,13,7,11] },
  { id:56, size:4, tiles:[5,13,9,11,15,7,0,2,3,6,12,4,8,10,1,14] },
  { id:57, size:4, tiles:[1,11,7,4,14,5,13,9,2,12,8,10,6,0,15,3] },
  { id:58, size:4, tiles:[14,13,15,8,3,2,1,12,10,11,6,9,5,4,0,7] },
  { id:59, size:4, tiles:[9,14,6,3,11,2,4,7,1,12,0,5,8,13,15,10] },
  { id:60, size:4, tiles:[6,12,1,14,15,7,4,8,5,10,11,9,2,3,0,13] },
  { id:61, size:5, tiles:[1,7,2,3,4,17,11,10,8,14,6,16,12,5,15,22,0,18,13,24,21,23,20,9,19] },
  { id:62, size:5, tiles:[7,3,8,1,5,2,11,9,15,10,6,13,18,4,14,21,17,19,20,24,16,12,22,23,0] },
  { id:63, size:5, tiles:[6,3,0,4,9,2,1,8,5,10,12,7,16,15,19,21,17,13,18,14,22,11,23,20,24] },
  { id:64, size:5, tiles:[1,8,9,4,19,6,3,10,2,5,0,7,14,23,24,12,21,17,18,15,16,11,22,13,20] },
  { id:65, size:5, tiles:[7,1,2,4,5,9,12,10,3,15,11,23,8,14,0,16,13,17,20,24,21,6,22,19,18] },
  { id:66, size:5, tiles:[2,13,16,3,15,1,12,8,10,5,0,6,9,23,19,18,11,24,4,14,17,7,21,22,20] },
  { id:67, size:5, tiles:[1,2,3,4,5,11,6,12,0,15,16,8,7,9,19,23,21,24,14,17,22,18,20,10,13] },
  { id:68, size:5, tiles:[11,3,7,4,5,21,1,9,0,10,6,2,22,14,15,17,8,18,20,16,12,13,23,24,19] },
  { id:69, size:5, tiles:[13,11,1,5,9,2,8,3,10,4,0,16,17,7,18,22,23,21,15,6,19,24,14,12,20] },
  { id:70, size:5, tiles:[7,8,0,10,4,6,12,2,5,15,11,1,13,3,19,16,14,17,21,18,24,22,23,20,9] },
  { id:71, size:5, tiles:[6,23,19,5,4,11,7,8,3,15,12,1,14,10,0,21,2,24,18,13,16,17,22,20,9] },
  { id:72, size:5, tiles:[2,3,9,10,20,7,1,14,5,4,12,16,13,11,15,21,17,23,6,19,22,24,0,8,18] },
  { id:73, size:5, tiles:[0,7,12,5,15,11,3,2,13,22,8,16,9,4,20,1,23,21,19,24,6,17,18,10,14] },
  { id:74, size:5, tiles:[2,12,4,9,5,16,3,7,1,10,6,11,0,8,18,17,15,14,13,23,22,24,19,21,20] },
  { id:75, size:5, tiles:[21,6,2,8,7,1,16,23,17,3,11,4,9,18,0,22,12,15,5,10,24,20,14,19,13] },
  { id:76, size:5, tiles:[13,11,7,4,12,3,0,2,9,6,1,16,23,10,24,21,17,19,5,14,8,18,22,20,15] },
  { id:77, size:5, tiles:[6,10,5,12,15,1,3,14,9,24,2,8,19,13,4,11,0,18,17,22,16,7,23,20,21] },
  { id:78, size:5, tiles:[1,17,3,22,5,10,12,23,0,8,2,7,4,14,18,11,24,16,19,15,6,20,13,9,21] },
  { id:79, size:5, tiles:[1,4,14,19,15,8,3,7,10,5,21,16,6,12,0,22,2,23,18,9,11,17,24,20,13] },
  { id:80, size:5, tiles:[21,14,3,19,1,7,18,8,0,4,12,6,17,5,2,13,20,23,24,9,16,22,11,15,10] },
  { id:81, size:5, tiles:[9,11,2,4,19,7,3,6,8,10,12,17,13,14,24,18,0,22,20,15,16,5,21,1,23] },
  { id:82, size:5, tiles:[6,16,2,3,9,11,8,18,4,22,21,15,12,20,14,7,0,13,1,5,23,19,17,24,10] },
  { id:83, size:5, tiles:[21,11,3,2,9,6,0,18,10,7,15,5,24,20,8,19,17,22,13,4,1,12,23,16,14] },
  { id:84, size:5, tiles:[2,17,15,20,9,18,6,4,3,19,11,5,10,7,0,13,21,16,23,14,22,24,1,8,12] },
  { id:85, size:5, tiles:[1,4,15,5,24,18,2,12,0,13,16,6,11,3,8,17,14,7,22,23,21,20,19,10,9] },
  { id:86, size:5, tiles:[4,22,13,9,19,17,20,12,5,3,7,1,21,6,8,11,15,24,0,2,18,16,23,14,10] },
  { id:87, size:5, tiles:[21,16,11,10,13,6,22,2,8,4,12,23,15,3,0,18,17,24,1,5,20,9,14,19,7] },
  { id:88, size:5, tiles:[10,2,16,9,8,1,5,22,3,17,24,13,7,15,23,6,14,11,19,18,12,20,4,21,0] },
  { id:89, size:5, tiles:[6,1,3,22,20,12,0,15,21,2,11,10,4,14,24,17,23,18,7,5,16,13,8,9,19] },
  { id:90, size:5, tiles:[8,1,19,10,24,4,2,15,11,7,6,22,0,18,14,5,16,3,13,20,9,12,21,23,17] },
  { id:91, size:5, tiles:[11,6,8,24,3,7,16,12,0,15,2,21,19,18,1,14,13,23,10,4,22,17,9,5,20] },
  { id:92, size:5, tiles:[3,19,22,20,10,18,4,2,11,9,6,7,15,8,1,17,16,21,0,23,5,14,12,24,13] },
  { id:93, size:5, tiles:[4,7,8,15,10,17,16,9,3,11,13,21,20,19,5,22,23,24,1,12,0,6,18,2,14] },
  { id:94, size:5, tiles:[2,6,17,23,5,4,8,14,18,9,3,1,22,11,10,12,7,16,19,13,20,21,15,24,0] },
  { id:95, size:5, tiles:[16,11,6,1,22,4,17,18,8,24,20,2,19,23,12,7,9,14,0,5,13,3,10,21,15] },
  { id:96, size:5, tiles:[7,8,11,3,15,22,4,6,0,5,16,1,24,10,2,23,21,17,9,20,18,12,14,13,19] },
  { id:97, size:5, tiles:[1,11,3,2,0,4,19,18,16,15,22,23,24,8,9,7,6,14,10,5,12,20,21,13,17] },
  { id:98, size:5, tiles:[17,4,23,5,18,10,1,8,2,24,3,14,7,11,9,6,0,15,20,22,21,16,12,13,19] },
  { id:99, size:5, tiles:[12,15,14,8,20,24,2,9,19,3,5,17,18,7,0,13,22,6,23,10,16,11,1,4,21] },
  { id:100, size:5, tiles:[7,17,12,4,2,13,9,19,1,23,21,18,5,24,0,16,22,11,14,10,20,3,6,15,8] }
];

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, completed: {} };
}
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
            completed: raw.completed && typeof raw.completed === "object" ? raw.completed : {},
        };
    } catch {
        return freshProgress();
    }
}
function saveProgress(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch { }
}

function getLevelConfig(n) {
    const levelNum = Math.max(1, Math.floor(n));
    if (levelNum <= CAMPAIGN_LEVELS) {
        const preset = LEVELS[levelNum - 1];
        return {
            id: levelNum,
            size: preset.size,
            tiles: preset.tiles.slice(),
            endless: false,
        };
    }
    // 101+ endless: deterministic-ish variety by alternating 4x4/5x5, generated solvable
    const size = (levelNum % 2 === 0) ? 5 : 4;
    const sh = genShuffle(size, size);
    return {
        id: levelNum,
        size,
        tiles: sh.tiles.slice(),
        endless: true,
    };
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"sliding-puzzle"), GAME_CSS);
    const { onExit = () => {} , category = META.category} = context;
    const NS = "http://www.w3.org/2000/svg";
    const $ = (s, r) => (r || root).querySelector(s);
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };
    const icon = (name) => iconSVG(name, { size: 14 });
    const HELP_KEY = "slidingPuzzleHelpSeen";
    const U = 36; // svg units per tile

    /* ---------- state ---------- */
    let destroyed = false;
    let paused = false,
        cheatsOpen = false,
        helpOpen = false;
    let progress = loadProgress();
    let levelNum = Math.max(1, progress.unlocked || 1);
    let levelConfig = getLevelConfig(levelNum);
    let cols = levelConfig.size,
        rows = levelConfig.size;
    let tiles = levelConfig.tiles.slice();
    let moves = 0,
        timeSec = 0,
        timerOn = false,
        timerId = null;
    let over = false,
        overShown = false;
    let clockBase = 0,
        pauseStart = 0,
        pauseOffset = 0;
    const timers = new Map();
    let timerSeq = 0;
    const tileEls = {}; // value -> <g>

    /* ---------- markup ---------- */  const kitUI = createGameShell(root, {
    prefix: "slp",
    boardClass: "slp-board",
    category: context.category || META.category,
    hud: { keys: { level: "level", time: "time", moves: "moves" } },
    info: [
    { raw: "<span class=\"slp-chip gui-chip\" data-hud=\"size\">SIZE 3×3</span>" },
    { raw: "<span class=\"slp-chip gui-chip\" data-hud=\"status\">READY</span>" }
    ],
    controls: [],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"slp-wrap\">\r\n      <svg class=\"slp-svg\" viewBox=\"0 0 108 108\" role=\"img\" aria-label=\"Sliding puzzle board\">\r\n        <rect class=\"slp-bg\" x=\"0.5\" y=\"0.5\" width=\"107\" height=\"107\" rx=\"10\"></rect>\r\n        <g class=\"slp-tiles\"></g>\r\n      </svg>\r\n    </div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Desktop", items: ["Click a tile next to the gap to slide it.","Arrow keys slide the tile below / above / beside the gap.","<span class=\"gui-kbd\">R</span> restarts level, <span class=\"gui-kbd\">N</span> next level after win.","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">Esc</span> close."], paragraphs: [] },
      { title: "Mobile", items: ["Tap a tile or use the on-screen arrow pad.","Use Cheats and Pause in the top bar."], paragraphs: [] },
      { title: "Campaign", items: ["Levels 1-100 are handcrafted static puzzles with increasing difficulty.","Level 101+ continues as endless generated puzzles.","Your campaign progress is saved automatically."], paragraphs: [] },
      { title: "Rules", items: ["Arrange the tiles in order, 1 in the top left through to the last tile in the bottom right.","Green tiles already sit in their final spot.","The clock starts on your first move.","Every shuffle is guaranteed solvable."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "solve", label: "Solve the board" },
      { key: "cheat", value: "hint", label: "Highlight a misplaced tile" },
      { key: "cheat", value: "shuffle", label: "Reshuffle level" },
      { key: "cheat", value: "time", label: "Reset the clock" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    over: {
      title: "<span data-ov=\"title\">You win</span>",
      body: "<div class=\"slp-body\"><p data-ov=\"reason\">...</p></div><div class=\"gui-foot\"><button class=\"gui-btn\" type=\"button\" data-act=\"again\">Replay</button><button class=\"gui-btn gui-primary\" type=\"button\" data-act=\"next\">Next level</button></div>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      padEl.setAttribute("aria-label", "Direction pad");
      padEl.insertAdjacentHTML("beforeend", "<div class=\"slp-dpad\">\r\n      <button class=\"slp-dbtn\" type=\"button\" data-dir=\"up\" aria-label=\"Slide tile up\">${icon(\"arrowUp\")}</button>\r\n      <button class=\"slp-dbtn\" type=\"button\" data-dir=\"left\" aria-label=\"Slide tile left\">${icon(\"arrowLeft\")}</button>\r\n      <button class=\"slp-dbtn\" type=\"button\" data-dir=\"right\" aria-label=\"Slide tile right\">${icon(\"arrowRight\")}</button>\r\n      <button class=\"slp-dbtn\" type=\"button\" data-dir=\"down\" aria-label=\"Slide tile down\">${icon(\"arrowDown\")}</button>\r\n    </div>\r\n    <span class=\"slp-note\">Arrow keys work too</span>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("slp-btn-label"));


    /* ---------- element refs ---------- */
    const svg = $(".slp-svg");
    const bg = $(".slp-bg");
    const gTiles = $(".slp-tiles");
    const pBtn = $("[data-pause-btn]") || $('[data-ui-action="pause"]');
    const pIcon = $("[data-pause-icon]");
    const hud = {
        level: $('[data-hud="level"]'),
        moves: $('[data-hud="moves"]'),
        time: $('[data-hud="time"]'),
        size: $('[data-hud="size"]'),
        status: $('[data-hud="status"]'),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-ov="title"]', ov.over);
    const ovReason = $('[data-ov="reason"]', ov.over);

    /* ---------- pause-aware timers ---------- */
    const clockNow = () => Date.now() - pauseOffset;
    const later = (fn, ms) => {
        const id = ++timerSeq;
        const due = clockNow() + ms;
        const t = setTimeout(() => runTimer(id), ms);
        timers.set(id, { id, fn, due, t });
        return id;
    };
    function runTimer(id) {
        const rec = timers.get(id);
        if (!rec) return;
        timers.delete(id);
        rec.fn();
    }
    function freezeTimers() {
        for (const rec of timers.values()) {
            if (rec.t) clearTimeout(rec.t);
            rec.t = null;
        }
    }
    function resumeTimers() {
        for (const rec of timers.values()) {
            rec.t = setTimeout(() => runTimer(rec.id), Math.max(0, rec.due - clockNow()));
        }
    }
    function clearTimers() {
        for (const rec of timers.values()) if (rec.t) clearTimeout(rec.t);
        timers.clear();
    }
    const blocked = () => paused || helpOpen || cheatsOpen;
    const fmt = (t) =>
        Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");

    /* ---------- timer ---------- */
    function beginTick() {
        if (timerId !== null) clearInterval(timerId);
        timerId = setInterval(() => {
            if (paused) return;
            timeSec = Math.max(0, Math.floor((clockNow() - clockBase) / 1000));
            hud.time.textContent = fmt(timeSec);
        }, 250);
    }
    function ensureTimer() {
        if (timerOn || over || blocked()) return;
        timerOn = true;
        clockBase = clockNow() - timeSec * 1000;
        beginTick();
    }
    function stopTimer() {
        if (timerOn && timerId !== null)
            timeSec = Math.max(timeSec, Math.floor((clockNow() - clockBase) / 1000));
        timerOn = false;
        if (timerId !== null) {
            clearInterval(timerId);
            timerId = null;
        }
        hud.time.textContent = fmt(timeSec);
    }
    function setPaused(on) {
        if (destroyed || paused === on || over) return;
        if (on) {
            if (timerOn) timeSec = Math.max(timeSec, Math.floor((clockNow() - clockBase) / 1000));
            pauseStart = Date.now();
            paused = true;
            if (timerId !== null) {
                clearInterval(timerId);
                timerId = null;
            }
            freezeTimers();
        } else {
            paused = false;
            pauseOffset += Date.now() - pauseStart;
            if (timerOn) beginTick();
            resumeTimers();
        }
        syncUI();
    }

    /* ---------- board ---------- */
    function buildBoard() {
        gTiles.innerHTML = "";
        for (const k in tileEls) delete tileEls[k];
        const W = cols * U,
            H = rows * U;
        svg.setAttribute("viewBox", "0 0 " + W + " " + H);
        bg.setAttribute("width", W - 1);
        bg.setAttribute("height", H - 1);
        for (let v = 1; v < cols * rows; v++) {
            const idx = tiles.indexOf(v);
            const g = mk("g", { class: "slp-tile", "data-v": v }, gTiles);
            mk(
                "rect",
                {
                    x: 2,
                    y: 2,
                    width: U - 4,
                    height: U - 4,
                    rx: 8,
                    class: "slp-r",
                },
                g,
            );
            const t = mk(
                "text",
                {
                    x: U / 2,
                    y: U / 2 + 6,
                    "text-anchor": "middle",
                    "font-family": "inherit",
                    "font-size": "17",
                    "font-weight": "700",
                    class: "slp-t",
                },
                g,
            );
            t.textContent = String(v);
            /* set the transform before the node enters the layout tree so
                 the slide transition does not fire on creation */
            g.style.transform =
                "translate(" +
                (idx % cols) * U +
                "px," +
                Math.floor(idx / cols) * U +
                "px)";
            tileEls[v] = g;
        }
        markCorrect();
    }

    function markCorrect() {
        for (let v = 1; v < cols * rows; v++) {
            const idx = tiles.indexOf(v);
            tileEls[v].classList.toggle("slp-ok", idx === v - 1);
        }
    }

    function renderTiles() {
        for (let v = 1; v < cols * rows; v++) {
            const idx = tiles.indexOf(v);
            tileEls[v].style.transform =
                "translate(" +
                (idx % cols) * U +
                "px," +
                Math.floor(idx / cols) * U +
                "px)";
        }
        markCorrect();
    }

    function updateHud() {
        if (hud.level) hud.level.textContent = String(levelNum);
        hud.moves.textContent = String(moves);
        hud.time.textContent = fmt(timeSec);
        hud.size.textContent = "SIZE " + cols + "×" + rows;
        hud.status.textContent = over ? "WIN" : paused ? "PAUSED" : moves > 0 ? "PLAYING" : "READY";
    }

    function syncUI() {
        /* overlays suppress each other; first-run help matches cheats/pause */
        ov.over.hidden = !overShown || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        if (pBtn) {
            const label = pBtn.querySelector(".slp-btn-label") || pBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        }
        if (pIcon) pIcon.innerHTML = icon(paused ? "play" : "pause");
        const cheatsBtn = $("[data-cheats]") || $('[data-ui-action="cheats"]');
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatsOpen);
        if (hud.level) hud.level.textContent = String(levelNum);
        hud.size.textContent = "SIZE " + cols + "×" + rows;
        hud.status.textContent = over ? "WIN" : paused ? "PAUSED" : moves > 0 ? "PLAYING" : "READY";
    }

    /* ---------- game flow ---------- */
    function loadLevel(n) {
        clearTimers();
        if (paused) {
            pauseOffset += Date.now() - pauseStart;
            paused = false;
        }
        stopTimer();
        levelNum = Math.max(1, Math.floor(n));
        levelConfig = getLevelConfig(levelNum);
        cols = rows = levelConfig.size;
        tiles = levelConfig.tiles.slice();
        moves = 0;
        timeSec = 0;
        over = false;
        overShown = false;
        buildBoard();
        updateHud();
        syncUI();
    }

    function newGame() {
        loadLevel(levelNum);
    }

    function tryMove(idx) {
        if (destroyed || blocked() || over) return;
        const next = applyMove(tiles, idx, cols);
        if (!next) return;
        tiles = next;
        ensureTimer();
        moves++;
        renderTiles();
        updateHud();
        if (isSolved(tiles, cols)) winGame();
    }

    /* dir "up" = the tile BELOW the gap moves up, etc. */
    function moveDir(dir) {
        const gap = tiles.indexOf(0);
        const r = Math.floor(gap / cols),
            c = gap % cols;
        let idx = -1;
        if (dir === "up" && r < rows - 1) idx = gap + cols;
        else if (dir === "down" && r > 0) idx = gap - cols;
        else if (dir === "left" && c < cols - 1) idx = gap + 1;
        else if (dir === "right" && c > 0) idx = gap - 1;
        if (idx >= 0) tryMove(idx);
    }

    function persistWin() {
        const prevUnlocked = Math.max(1, progress.unlocked || 1);
        const nextUnlock = Math.max(prevUnlocked, levelNum + 1);
        progress = {
            schema: PROGRESS_SCHEMA,
            unlocked: nextUnlock,
            completed: { ...(progress.completed || {}), [String(levelNum)]: true },
        };
        saveProgress(progress);
    }

    function winGame() {
        over = true;
        stopTimer();
        persistWin();
        updateHud();
        later(() => {
            if (destroyed || !over) return;
            ovTitle.classList.remove("mgp-win", "mgp-lose");
            ovTitle.textContent = levelNum === CAMPAIGN_LEVELS ? "Campaign complete!" : "Level complete";
            ovTitle.classList.add("mgp-win");
            const suffix = levelNum >= CAMPAIGN_LEVELS
                ? `Endless level ${levelNum} cleared. Level ${levelNum + 1} is ready.`
                : `Level ${levelNum + 1} is unlocked.`;
            ovReason.textContent =
                `Solved ${cols}×${rows} level ${levelNum} in ${moves} moves and ${fmt(timeSec)}. ${suffix}`;
            const nextBtn = ov.over.querySelector('[data-act="next"]');
            if (nextBtn) nextBtn.textContent = levelNum >= CAMPAIGN_LEVELS ? "Next endless" : "Next level";
            overShown = true;
            syncUI();
        }, 450);
    }

    /* ---------- cheats ---------- */
    function applyCheat(kind) {
        if (!over && !paused) {
            if (kind === "solve") {
                tiles = solvedTiles(cols, rows);
                renderTiles();
                updateHud();
                if (isSolved(tiles, cols)) winGame();
            } else if (kind === "shuffle") {
                clearTimers();
                if (paused) { pauseOffset += Date.now() - pauseStart; paused = false; }
                stopTimer();
                const sh = genShuffle(cols, rows);
                tiles = sh.tiles;
                moves = 0;
                timeSec = 0;
                over = false;
                overShown = false;
                buildBoard();
                updateHud();
                syncUI();
            } else if (kind === "time") {
                timeSec = 0;
                clockBase = clockNow();
                updateHud();
            } else if (kind === "hint") {
                let v = -1;
                for (let i = 0; i < cols * rows - 1; i++) {
                    if (tiles[i] !== i + 1) { v = i + 1; break; }
                }
                if (v > 0 && tileEls[v]) {
                    const g = tileEls[v];
                    g.classList.add("slp-hint");
                    later(() => g.classList.remove("slp-hint"), 900);
                }
            }
        }
        cheatsOpen = false;
        syncUI();
    }

    /* ---------- overlays ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
    }

    /* ---------- events ---------- */
    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        const hit = (sel) => t.closest(sel);
        if (hit("[data-help]") || hit('[data-ui-action="help"]')) { toggleHelp(); return; }
        if (hit("[data-help-close]")) { toggleHelp(false); return; }
        if (hit("[data-exit]")) { onExit(); return; }
        if (hit("[data-cheats]") || hit("[data-cheat-open]") || hit('[data-ui-action="cheats"]')) { toggleCheats(); return; }
        if (hit("[data-cheat-close]") || hit('[data-ui-action="cheat-close"]')) { cheatsOpen = false; syncUI(); return; }
        const cheat = hit("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        if (hit("[data-pause]") || hit("[data-pause-btn]") || hit('[data-ui-action="pause"]')) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            return;
        }
        if (hit('[data-act="resume"]')) { setPaused(false); return; }
        if (hit("[data-restart]") || hit('[data-ui-action="restart"]') || hit('[data-act="again"]')) { loadLevel(levelNum); return; }
        if (hit('[data-act="next"]')) { loadLevel(levelNum + 1); return; }
        const dir = hit("[data-dir]");
        if (dir) { moveDir(dir.dataset.dir); return; }
        if (destroyed || blocked() || over) return;
        const tile = hit(".slp-tile");
        if (tile && gTiles.contains(tile)) tryMove(tiles.indexOf(Number(tile.dataset.v)));
    }

    function handleKey(e) {
        if (destroyed) return;
        const t = e.target;
        if (t && t.closest && t.closest("input,textarea,select,[contenteditable=true]")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        /* priority: help -> cheats -> pause -> escape -> game actions */
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyR") { loadLevel(levelNum); e.preventDefault(); return; }
        if (c === "KeyN") { if (over) { loadLevel(levelNum + 1); e.preventDefault(); } return; }
        if (c === "KeyP") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            e.preventDefault(); return;
        }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault(); return;
        }
        if (blocked()) {
            if (c === "Enter" || c === "Space" || e.key === " ") {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (paused) setPaused(false);
                e.preventDefault();
            }
            return;
        }
        if (over) {
            if (c === "Enter" || c === "Space" || e.key === " ") { loadLevel(levelNum + 1); e.preventDefault(); }
            return;
        }
        const dir = {
            ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
        }[c];
        if (dir) { moveDir(dir); e.preventDefault(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- first-run internal help ---------- */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- boot ---------- */
    newGame();
    syncUI();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"sliding-puzzle"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            stopTimer();
        },
        _test: {
            isSolved, // (tiles, cols) -> bool
            applyMove, // (tiles, idx, cols) -> new tiles | null (pure)
            genShuffle, // (cols, rows) -> { tiles, moves } (always solvable)
            replayInverse, // (tiles, moves, cols) -> solved tiles | null (solvability proof)
            solvedTiles, // (cols, rows) -> [1..N-1, 0]
            LEVELS,
            CAMPAIGN_LEVELS,
            getLevelConfig, // (n) -> {id,size,tiles,endless}
            loadProgress,
            STORAGE_KEY,
        },
    };
}
