/* ==== games/arrow-maze.js ==== */
/* Arrow Maze — ES module for the mount(root, context) template.
   Mechanic matches the real game: an arrow slides out ALONG ITS OWN WINDING
   PATH, whole body following like a snake; it only leaves when the straight
   lane ahead of its head is empty (other arrows AND its own body block).
   Controls: click/tap; WASD-arrows + Enter/Space, I hint, C cheats, R restart,
   H help, P pause; on-screen D-pad on coarse pointers. */

import { CATEGORY_PRESETS, createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- arrow-maze (.amaze-) — muted winding paths ---- */
.amaze [data-board] .gui-board-top{z-index:3}
.amaze [data-board] .gui-ov{z-index:4}
.amaze-panel{position:relative;display:flex;align-items:center;justify-content:center;padding:56px 8px 8px;min-height:320px;box-sizing:border-box;background:linear-gradient(160deg,#1b1d33,#131528);border-color:#2a2d49;overflow:hidden}
.amaze.game-fill > .amaze-panel{flex:1 1 auto;min-height:320px;aspect-ratio:auto;display:flex;align-items:center;justify-content:center;padding:56px 8px 8px;box-sizing:border-box}
.amaze.game-fill > .amaze-panel:has(.gui-ov:not([hidden])){min-height:min(70dvh,560px)}
.amaze{--amaze-err:#b98a92;--amaze-acc:#9fb3c8}
.amaze-svg{display:block;width:min(100%,520px);max-height:100%;margin:0 auto;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.amaze-cell{fill:transparent;stroke:none;cursor:pointer;pointer-events:all}
.amaze-arrow{color:#8ea9c4;cursor:pointer}
.amaze-arrow.t1{color:#93b49b}
.amaze-arrow.t2{color:#c99aa4}
.amaze-arrow.t3{color:#c1ab82}
.amaze-arrow.amaze-open,.amaze-arrow.amaze-hot{opacity:1;filter:brightness(1.3)}
.amaze-flyer{color:#8ea9c4;pointer-events:none}
.amaze-flyer.t1{color:#93b49b}
.amaze-flyer.t2{color:#c99aa4}
.amaze-flyer.t3{color:#c1ab82}
.amaze-cursor{fill:none;stroke:var(--amaze-acc);stroke-width:.6;pointer-events:none;opacity:.85}
.amaze-fx .amaze-ring{fill:none;pointer-events:none}
.amaze-fx .amaze-ring.hint{stroke:var(--amaze-acc);stroke-width:.8;animation:amazePulse .45s ease-in-out 4 alternate}
.amaze-fx .amaze-ring.bad{stroke:var(--amaze-err);stroke-width:.9;animation:amazeFade .5s ease-out forwards}
.amaze-fx .amaze-ring.crack{stroke:#c1ab82;stroke-width:.9}
.amaze-shake{animation:amaze-shake .32s ease}
@keyframes amaze-shake{0%,100%{transform:translate(0,0)}30%{transform:translate(calc(var(--sx,0)*1px),calc(var(--sy,0)*1px))}65%{transform:translate(calc(var(--sx,0)*-.6px),calc(var(--sy,0)*-.6px))}}
@keyframes amazePulse{from{opacity:.15}to{opacity:1}}
@keyframes amazeFade{from{opacity:1}to{opacity:0}}
.amaze :where(svg,canvas,img){max-width:100%;height:auto}
@media (max-width:720px){
  .amaze-panel,.amaze.game-fill > .amaze-panel{padding-top:72px}
}
`;


export const META = {
    id: "arrow-maze",
    name: "Arrow Maze",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Pull every winding neon arrow out along its own path before time ends.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="6" fill="#0a0827"/><path d="M10 34V14h14v10h-8" stroke="#ff2e97"/><path d="M13 20l3-4 3 4" stroke="#ff2e97"/><path d="M38 12v22H26v-8h8" stroke="#3ef07a"/><path d="M31 30l3 4 3-4" stroke="#3ef07a" transform="rotate(180 34 32)"/></svg>`,
    bg: ["#1b1850", "#0a0827"],
};

const DV = [
    [0, -1], // 0 up
    [1, 0],  // 1 right
    [0, 1],  // 2 down
    [-1, 0], // 3 left
];
const PALETTE = ["#ff2e97", "#2ea8ff", "#3ef07a", "#ffd21f", "#b44dff"];
const LEVELS = [
    { n: 6, fill: 0.86, lives: 3, time: 75 },
    { n: 7, fill: 0.88, lives: 3, time: 95 },
    { n: 8, fill: 0.90, lives: 3, time: 120 },
    { n: 9, fill: 0.92, lives: 2, time: 150 },
    { n: 10, fill: 0.92, lives: 2, time: 180 },
];

function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function dirBetween(a, b, W) {
    const dx = (b % W) - (a % W), dy = ((b / W) | 0) - ((a / W) | 0);
    if (dy === -1) return 0;
    if (dx === 1) return 1;
    if (dy === 1) return 2;
    return 3;
}
function dirOfVec(a, b) {
    const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
    if (dy === -1) return 0;
    if (dx === 1) return 1;
    if (dy === 1) return 2;
    return 3;
}

/* The snake leaves along its own rails, so the ONLY contested space is the
   straight exit lane ahead of the head. Anything there blocks: other arrows
   OR the arrow's own body (the "head hits itself" bug). */
function exitClear(grid, W, H, cells, d, ignoreId) {
    const head = cells[cells.length - 1];
    const own = new Set(cells);
    const [dx, dy] = DV[d];
    let x = head % W, y = (head / W) | 0;
    for (; ;) {
        x += dx; y += dy;
        if (x < 0 || x >= W || y < 0 || y >= H) return true;
        const j = y * W + x;
        if (own.has(j)) return false;              // self-block: never allow
        const v = grid[j];
        if (v && v !== ignoreId) return false;     // blocked by another arrow
    }
}

function removable(s, id) {
    const a = s.arrows[id];
    return !!a && exitClear(s.grid, s.W, s.H, a.cells, a.d, id);
}
function removableIds(s) {
    const out = [];
    for (const id in s.arrows) if (removable(s, +id)) out.push(+id);
    return out;
}

/* Random self-avoiding walk over empty cells, biased toward bends so bodies
   wind and interlock like the reference picture. */
function walk(rnd, grid, W, H, start, maxLen) {
    const cells = [start], used = new Set(cells);
    let cur = start, prevD = -1;
    while (cells.length < maxLen) {
        const x = cur % W, y = (cur / W) | 0, free = [];
        for (let d = 0; d < 4; d++) {
            const nx = x + DV[d][0], ny = y + DV[d][1];
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const j = ny * W + nx;
            if (!grid[j] && !used.has(j)) free.push({ j, d });
        }
        if (!free.length) break;
        let pool = free;
        if (prevD >= 0 && free.length > 1 && rnd() < 0.6) {
            const turned = free.filter((f) => f.d !== prevD);
            if (turned.length) pool = turned;
        }
        const pick = pool[(rnd() * pool.length) | 0];
        cells.push(pick.j); used.add(pick.j);
        prevD = pick.d; cur = pick.j;
    }
    return cells;
}

function pickColor(grid, arrows, W, H, cells, rnd) {
    const near = new Set();
    for (const i of cells) {
        const x = i % W, y = (i / W) | 0;
        for (const [dx, dy] of DV) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const v = grid[ny * W + nx];
            if (v) near.add(arrows[v].color);
        }
    }
    const avail = PALETTE.filter((c) => !near.has(c));
    const pool = avail.length ? avail : PALETTE;
    return pool[(rnd() * pool.length) | 0];
}

/* Solvable-by-construction: a snake is placed only when its exit lane is clear
   of earlier snakes AND of its own body, so reverse placement order always
   solves the board and no arrow can ever be self-blocked. */
function genLevel(rnd, li) {
    const cfg = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, li))];
    const W = cfg.n, H = cfg.n;
    const grid = new Array(W * H).fill(0);
    const arrows = {};
    const target = Math.floor(W * H * cfg.fill);
    let nextId = 1, placed = 0, guard = 0;

    while (placed < target && guard++ < 500) {
        const empties = [];
        for (let i = 0; i < W * H; i++) if (!grid[i]) empties.push(i);
        if (!empties.length) break;

        const options = [];
        const tries = Math.min(40, 12 + empties.length);
        for (let t = 0; t < tries && options.length < 6; t++) {
            const start = empties[(rnd() * empties.length) | 0];
            const maxLen = Math.max(1, Math.min(3 + ((rnd() * 7) | 0), target - placed, empties.length));
            const cells = walk(rnd, grid, W, H, start, maxLen);
            if (cells.length < 2) {
                for (let d = 0; d < 4; d++)
                    if (exitClear(grid, W, H, cells, d, 0)) options.push({ cells, d });
                continue;
            }
            const dF = dirBetween(cells[cells.length - 2], cells[cells.length - 1], W);
            if (exitClear(grid, W, H, cells, dF, 0)) options.push({ cells, d: dF });
            const rev = cells.slice().reverse();
            const dB = dirBetween(cells[1], cells[0], W);
            if (exitClear(grid, W, H, rev, dB, 0)) options.push({ cells: rev, d: dB });
        }
        if (!options.length) {
            for (const i of empties) {
                let done = false;
                for (let d = 0; d < 4 && !done; d++)
                    if (exitClear(grid, W, H, [i], d, 0)) { options.push({ cells: [i], d }); done = true; }
                if (done) break;
            }
            if (!options.length) break;
        }

        let total = 0;
        const wts = options.map((o) => { const w = o.cells.length * o.cells.length; total += w; return w; });
        let r = rnd() * total, pick = 0;
        for (let k = 0; k < options.length; k++) { r -= wts[k]; if (r <= 0) { pick = k; break; } }
        const o = options[pick];
        const id = nextId++;
        const color = pickColor(grid, arrows, W, H, o.cells, rnd);
        for (const cell of o.cells) grid[cell] = id;
        arrows[id] = { id, cells: o.cells, d: o.d, color };
        placed += o.cells.length;
    }
    return { grid, arrows, W, H, cfg };
}

function bestMove(s) {
    const list = removableIds(s);
    if (!list.length) return -1;
    let best = -1, bestV = -Infinity;
    for (const id of list) {
        const v = s.arrows[id].cells.length * 3 + Math.random() * 2;
        if (v > bestV) { bestV = v; best = id; }
    }
    return best;
}

/* ---------- geometry ---------- */
const fp = (p) => p[0].toFixed(2) + " " + p[1].toFixed(2);

function roundedPath(pts, r) {
    if (pts.length < 2) return "";
    if (pts.length < 3) return "M" + pts.map(fp).join("L");
    let d = "M" + fp(pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i], a = pts[i - 1], b = pts[i + 1];
        const iv = [Math.sign(p[0] - a[0]), Math.sign(p[1] - a[1])];
        const ov = [Math.sign(b[0] - p[0]), Math.sign(b[1] - p[1])];
        const rr = Math.min(r, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(b[0] - p[0], b[1] - p[1]) / 2);
        d += "L" + fp([p[0] - iv[0] * rr, p[1] - iv[1] * rr]) +
            "Q" + fp(p) + " " + fp([p[0] + ov[0] * rr, p[1] + ov[1] * rr]);
    }
    return d + "L" + fp(pts[pts.length - 1]);
}

function headTri(tip, d, c) {
    const [dx, dy] = DV[d];
    const t = [tip[0] + dx * c * 0.36, tip[1] + dy * c * 0.36];
    const bc = [tip[0] - dx * c * 0.08, tip[1] - dy * c * 0.08];
    const px = -dy, py = dx;
    const b1 = [bc[0] + px * c * 0.3, bc[1] + py * c * 0.3];
    const b2 = [bc[0] - px * c * 0.3, bc[1] - py * c * 0.3];
    return "M" + fp(t) + "L" + fp(b1) + "L" + fp(b2) + "Z";
}

/* Arc-length slicing of a polyline: the visible piece of the snake while it
   slides along its rails (tail at `from`, head at `to`). */
function railCum(rail) {
    const cum = [0];
    for (let i = 1; i < rail.length; i++)
        cum.push(cum[i - 1] + Math.hypot(rail[i][0] - rail[i - 1][0], rail[i][1] - rail[i - 1][1]));
    return cum;
}
function pointAt(rail, cum, s) {
    const total = cum[cum.length - 1];
    s = Math.max(0, Math.min(s, total));
    for (let i = 0; i < rail.length - 1; i++) {
        if (s <= cum[i + 1] || i === rail.length - 2) {
            const seg = cum[i + 1] - cum[i] || 1;
            const t = (s - cum[i]) / seg;
            return [rail[i][0] + (rail[i + 1][0] - rail[i][0]) * t,
            rail[i][1] + (rail[i + 1][1] - rail[i][1]) * t];
        }
    }
    return rail[rail.length - 1];
}
function railSlice(rail, cum, from, to) {
    const total = cum[cum.length - 1];
    from = Math.max(0, Math.min(from, total));
    to = Math.max(from, Math.min(to, total));
    if (to - from < 1e-4) return [pointAt(rail, cum, from)];
    const pts = [pointAt(rail, cum, from)];
    for (let i = 1; i < rail.length - 1; i++)
        if (cum[i] > from + 1e-4 && cum[i] < to - 1e-4) pts.push(rail[i]);
    pts.push(pointAt(rail, cum, to));
    return pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4);
}

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { }, category = META.category } = context;
    let state = null;

    const coarse =
        (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
        "ontouchstart" in window;

    let best = 0;
    try { best = Number(localStorage.getItem("arrowMazeBest")) || 0; } catch (err) { /* storage blocked */ }

    const ui = createGameShell(root, {
        prefix: "amaze",
        boardClass: "amaze-panel",
        category: context.category || META.category,
        hud: {
            chips: [
                ...CATEGORY_PRESETS.puzzle,
                { key: "lives", label: "LIVES" },
                { key: "cheat", label: "CHEAT ON", type: "badge", hidden: true },
            ],
            values: { level: "1/" + LEVELS.length, score: 0, best, time: 0, moves: 0, lives: LEVELS[0].lives },
        },
        controls: [
            {
                label: "Hint",
                icon: "lightbulb",
                attrs: { "data-act": "hint", "data-ui-action": "hint", "data-hintbtn": "" },
            },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const svg = mk("svg", {
                    class: "amaze-svg",
                    viewBox: "0 0 100 100",
                    preserveAspectRatio: "xMidYMid meet",
                    role: "img",
                    "aria-label": "Arrow maze grid",
                }, board);
                const cellsG = mk("g", { class: "amaze-cells", "data-cells": "" }, svg);
                const cursorEl = mk("rect", {
                    class: "amaze-cursor", "data-cursor": "", rx: 2,
                    x: 0, y: 0, width: 0, height: 0,
                }, svg);
                const fxG = mk("g", { class: "amaze-fx", "data-fx": "" }, svg);
                return { svg, cellsG, cursorEl, fxG };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Goal",
                        items: [
                            "Pull every neon arrow out of the grid before time runs out.",
                            "Each arrow is one long winding body; the triangle is its head.",
                            "Tapping slides it out ALONG its own path, body following like a snake.",
                            "It only leaves if the straight lane ahead of its head is empty.",
                            "A blocked tap bumps the arrow and costs one life.",
                        ],
                    },
                    {
                        title: "Scoring",
                        items: [
                            "5 pts per cell of the arrow · +25 bonus for clearing a board.",
                            "Long arrows are worth more — but they block more neighbours.",
                        ],
                    },
                    {
                        title: "Controls",
                        items: [
                            "Click or tap an arrow to pull it; hover to highlight it.",
                            "WASD / arrows move, Enter or Space fires.",
                            "I hint · C cheats · P pause · R restart · H help.",
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                toggles: [
                    { key: "act", value: "cheat-toggle", label: "Freeze timer", attrs: ' data-key="freeze"' },
                    { key: "act", value: "cheat-toggle", label: "Reveal arrows", attrs: ' data-key="reveal"' },
                    { key: "act", value: "cheat-toggle", label: "Safe mode", attrs: ' data-key="safe"' },
                ],
                cardActions: [
                    { key: "act", value: "cheat-time", label: "+30s" },
                    { key: "act", value: "cheat-auto", label: "Fire best" },
                    { key: "act", value: "cheat-skip", label: "Skip board" },
                ],
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            clear: {
                title: "Board cleared",
                stats: [
                    { label: "Score", key: "score" },
                    { label: "Lives", key: "lives" },
                    { label: "Board", key: "level" },
                ],
                primary: "Next board", primaryAction: "next",
                actions: [{ label: "Restart", attrs: ' data-act="restart"' }],
            },
            over: {
                title: '<span data-out="title">Game over</span>',
                paragraphs: ['<span data-out="reason"></span>'],
                stats: [
                    { label: "Score", key: "score" },
                    { label: "Best", key: "best" },
                ],
                primary: "Rematch", primaryAction: "restart",
                actions: [{ label: "Exit game", attrs: " data-exit" }],
            },
        },
        pad: {
            dpad: true,
            actions: [{ pad: "f", label: "FIRE", variant: "fire" }],
        },
    });

    if (coarse) ui.app.classList.add("touch");

    const { svg, cellsG, cursorEl, fxG } = ui;
    const hintBtn = root.querySelector("[data-hintbtn]");
    const pauseBtn = root.querySelector('[data-ui-action="pause"]');
    const cheatsOv = ui.overlay("cheats");

    let helpOpen = false, cheatsOpen = false, paused = false;

    let seenHelp = true;
    try { seenHelp = localStorage.getItem("arrowMazeHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("arrowMazeHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        render();
    }

    const rnd = rng((Math.random() * 1e9) | 0);
    const MARG = 2;
    let cursor = { x: 2, y: 2 };
    let lastFx = 0, fxSeq = 0;
    let tickTimer = null, lastTick = Date.now();
    const fxTimeouts = new Set();
    const rafIds = new Set();

    function later(fn, ms) {
        const id = setTimeout(() => { fxTimeouts.delete(id); fn(); }, ms);
        fxTimeouts.add(id);
    }
    function raf(fn) {
        const id = requestAnimationFrame((t) => { rafIds.delete(id); fn(t); });
        rafIds.add(id);
        return id;
    }

    /* ---------- state ---------- */
    function newBoard(level, score, cheats) {
        const gen = genLevel(rnd, level);
        const cfg = LEVELS[level];
        return {
            level, W: gen.W, H: gen.H, grid: gen.grid, arrows: gen.arrows,
            score, lives: cfg.lives,
            hints: 3, timeLeft: cfg.time,
            phase: "play", reason: "",
            cheats, fx: null,
        };
    }
    function newMatch() {
        state = newBoard(0, 0, { freeze: false, reveal: false, safe: false });
        lastTick = Date.now();
    }
    function setFx(kind, payload) { state.fx = Object.assign({ id: ++fxSeq, kind }, payload); }

    /* ---------- reducer ---------- */
    function applyAction(action) {
        if (!state || !action) return;
        const s = state;
        if (action.type === "fire") {
            if (s.phase !== "play") return;
            const i = action.i | 0;
            if (i < 0 || i >= s.grid.length) return;
            const id = s.grid[i];
            if (!id) return;
            const a = s.arrows[id];
            if (removable(s, id)) {
                for (const cell of a.cells) s.grid[cell] = 0;
                delete s.arrows[id];
                s.score += a.cells.length * 5;
                setFx("fly", { cells: a.cells, d: a.d, color: a.color });
                if (!Object.keys(s.arrows).length) {
                    s.score += 25;
                    if (s.level >= LEVELS.length - 1) { s.phase = "over"; s.reason = "done"; }
                    else s.phase = "clear";
                }
            } else {
                setFx("bad", { i, id, d: a.d });
                if (!s.cheats.safe) {
                    s.score = Math.max(0, s.score - 5);
                    s.lives -= 1;
                    if (s.lives <= 0) { s.phase = "over"; s.reason = "lives"; }
                }
            }
            publish();
        } else if (action.type === "hint") {
            if (s.phase !== "play" || s.hints <= 0) return;
            const h = bestMove(s);
            if (h < 0) return;
            s.hints--;
            const a = s.arrows[h];
            setFx("hint", { i: a.cells[a.cells.length - 1], id: h });
            publish();
        } else if (action.type === "next") {
            if (s.phase !== "clear") return;
            if (s.level + 1 >= LEVELS.length) { s.phase = "over"; s.reason = "done"; }
            else { state = newBoard(s.level + 1, s.score, s.cheats); lastTick = Date.now(); }
            publish();
        } else if (action.type === "restart") {
            newMatch();
            publish();
        } else if (action.type === "cheat") {
            const k = action.key;
            if (k === "freeze" || k === "reveal" || k === "safe") s.cheats[k] = !s.cheats[k];
            else if (k === "time" && s.phase === "play") s.timeLeft = Math.min(999, s.timeLeft + 30);
            else if (k === "skip" && s.phase === "play") {
                if (s.level >= LEVELS.length - 1) { s.phase = "over"; s.reason = "done"; }
                else s.phase = "clear";
            } else return;
            publish();
        }
    }

    function submitAction(action) { applyAction(action); }

    function publish() {
        if (state && (state.phase === "clear" || state.phase === "over")) cheatsOpen = false;
        render();
    }

    /* ---------- clock ---------- */
    function startTick() {
        tickTimer = setInterval(() => {
            const now = Date.now();
            const dt = Math.min(1, (now - lastTick) / 1000);
            lastTick = now;
            if (!state || state.phase !== "play" || state.cheats.freeze || paused) return;
            const before = Math.ceil(state.timeLeft);
            state.timeLeft = Math.max(0, state.timeLeft - dt);
            if (state.timeLeft <= 0) {
                state.phase = "over"; state.reason = "time";
                publish();
            } else if (Math.ceil(state.timeLeft) !== before) publish();
        }, 200);
    }

    /* ---------- rendering ---------- */
    function cellSize() { return (100 - MARG * 2) / state.W; }
    function cellXY(i) {
        const c = cellSize();
        return [MARG + (i % state.W) * c, MARG + ((i / state.W) | 0) * c, c];
    }
    function centerOf(i, c) {
        return [MARG + ((i % state.W) + 0.5) * c, MARG + (((i / state.W) | 0) + 0.5) * c];
    }

    function bodyMarkup(pts, c) {
        const w = c * 0.17;
        const d = roundedPath(pts, c * 0.3);
        return '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + (w * 2.6).toFixed(2) +
            '" opacity=".18" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="' + w.toFixed(2) +
            '" stroke-linecap="round" stroke-linejoin="round"/>';
    }

    function arrowMarkup(a) {
        const c = cellSize();
        const pts = a.cells.map((i) => centerOf(i, c));
        const open = state.cheats.reveal && removable(state, a.id);
        const w = c * 0.17;
        return '<g class="amaze-arrow' + (open ? " amaze-open" : "") + '" data-arrow="' + a.id +
            '" style="color:' + a.color + '">' + bodyMarkup(pts, c) +
            '<path d="' + headTri(pts[pts.length - 1], a.d, c) + '" fill="currentColor" stroke="currentColor" stroke-width="' +
            (w * 0.6).toFixed(2) + '" stroke-linejoin="round"/></g>';
    }

    function setCursorRect() {
        if (!state) return;
        const c = cellSize();
        cursor.x = Math.max(0, Math.min(state.W - 1, cursor.x));
        cursor.y = Math.max(0, Math.min(state.H - 1, cursor.y));
        cursorEl.setAttribute("x", (MARG + cursor.x * c + 0.6).toFixed(2));
        cursorEl.setAttribute("y", (MARG + cursor.y * c + 0.6).toFixed(2));
        cursorEl.setAttribute("width", (c - 1.2).toFixed(2));
        cursorEl.setAttribute("height", (c - 1.2).toFixed(2));
    }

    function highlight(id) {
        cellsG.querySelectorAll(".amaze-arrow.amaze-hot").forEach((g) => g.classList.remove("amaze-hot"));
        if (!id) return;
        const g = cellsG.querySelector('[data-arrow="' + id + '"]');
        if (g) g.classList.add("amaze-hot");
    }

    /* Snake exit animation: the body is pulled along its own rails (tail chases
       head), head runs straight out of the board. Re-sliced every frame. */
    function spawnFly(fx) {
        const c = cellSize();
        const NS = "http://www.w3.org/2000/svg";
        const pts = fx.cells.map((i) => centerOf(i, c));
        const head = pts[pts.length - 1];
        const hx = fx.cells[fx.cells.length - 1] % state.W;
        const hy = (fx.cells[fx.cells.length - 1] / state.W) | 0;
        const [dx, dy] = DV[fx.d];
        const steps = dx === 1 ? state.W - 1 - hx : dx === -1 ? hx : dy === 1 ? state.H - 1 - hy : hy;
        const rail = pts.slice();
        for (let k = 1; k <= steps + 2; k++) rail.push([head[0] + dx * k * c, head[1] + dy * k * c]);
        const cum = railCum(rail);
        const total = cum[cum.length - 1];
        const bodyLen = (fx.cells.length - 1) * c;

        const g = document.createElementNS(NS, "g");
        g.setAttribute("class", "amaze-flyer");
        g.setAttribute("style", "color:" + fx.color);
        const w = c * 0.17;
        const glow = document.createElementNS(NS, "path");
        glow.setAttribute("fill", "none");
        glow.setAttribute("stroke", "currentColor");
        glow.setAttribute("stroke-width", (w * 2.6).toFixed(2));
        glow.setAttribute("opacity", ".18");
        glow.setAttribute("stroke-linecap", "round");
        glow.setAttribute("stroke-linejoin", "round");
        const core = document.createElementNS(NS, "path");
        core.setAttribute("fill", "none");
        core.setAttribute("stroke", "currentColor");
        core.setAttribute("stroke-width", w.toFixed(2));
        core.setAttribute("stroke-linecap", "round");
        core.setAttribute("stroke-linejoin", "round");
        const hd = document.createElementNS(NS, "path");
        hd.setAttribute("fill", "currentColor");
        hd.setAttribute("stroke", "currentColor");
        hd.setAttribute("stroke-width", (w * 0.6).toFixed(2));
        hd.setAttribute("stroke-linejoin", "round");
        g.appendChild(glow); g.appendChild(core); g.appendChild(hd);
        fxG.appendChild(g);

        const dur = Math.min(950, 420 + fx.cells.length * 55);
        const t0 = performance.now();
        function frame(now) {
            if (!g.parentNode) return;
            const p = Math.min(1, (now - t0) / dur);
            const s = total * p * p;                    // ease-in: accelerates out
            const vis = railSlice(rail, cum, s, Math.min(s + bodyLen, total));
            let bodyD = "", tip, hdDir;
            if (vis.length < 2) { tip = vis[0]; hdDir = fx.d; }
            else {
                tip = vis[vis.length - 1];
                hdDir = dirOfVec(vis[vis.length - 2], tip);
                bodyD = roundedPath(vis, c * 0.3);
            }
            glow.setAttribute("d", bodyD);
            core.setAttribute("d", bodyD);
            hd.setAttribute("d", headTri(tip, hdDir, c));
            if (p >= 1) { if (g.parentNode) g.parentNode.removeChild(g); return; }
            raf(frame);
        }
        raf(frame);
        later(() => { if (g.parentNode) g.parentNode.removeChild(g); }, dur + 250);
    }

    function ringAt(i, kind, ms) {
        if (!state || i == null || i >= state.W * state.H) return;
        const [x, y, c] = cellXY(i);
        const ring = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        ring.setAttribute("class", "amaze-ring " + kind);
        ring.setAttribute("x", (x + 0.7).toFixed(2));
        ring.setAttribute("y", (y + 0.7).toFixed(2));
        ring.setAttribute("width", (c - 1.4).toFixed(2));
        ring.setAttribute("height", (c - 1.4).toFixed(2));
        ring.setAttribute("rx", "2");
        fxG.appendChild(ring);
        later(() => { if (ring.parentNode) ring.parentNode.removeChild(ring); }, ms);
    }

    function spawnFx(fx) {
        if (!state) return;
        if (fx.kind === "fly") { spawnFly(fx); return; }
        if (fx.kind === "bad") {
            const g = cellsG.querySelector('[data-arrow="' + fx.id + '"]');
            if (g) {
                g.style.setProperty("--sx", (DV[fx.d][0] * 2).toFixed(1));
                g.style.setProperty("--sy", (DV[fx.d][1] * 2).toFixed(1));
                g.classList.add("amaze-shake");
                later(() => g.classList.remove("amaze-shake"), 340);
            }
            ringAt(fx.i, "bad", 520);
        } else if (fx.kind === "hint") {
            ringAt(fx.i, "hint", 1900);
            highlight(fx.id);
            later(() => highlight(state ? state.grid[cursor.y * state.W + cursor.x] : 0), 1900);
        }
    }

    function setOverlay(name, visible) {
        if (visible) ui.show(name);
        else ui.hide(name);
    }

    function fillResult(name, s) {
        const card = ui.overlay(name);
        const setOut = (key, value) => {
            const el = card && card.querySelector('[data-out="' + key + '"]');
            if (el) el.textContent = value;
        };
        if (name === "over") {
            setOut("title",
                s.reason === "done" ? "You win" :
                    s.reason === "lives" ? "Game over" : "Time up");
            setOut("reason",
                s.reason === "done" ? "All boards cleared. " :
                    s.reason === "lives" ? "Out of lives. " : "Time up. ");
        }
        setOut("score", s.score);
        setOut("lives", s.lives);
        setOut("level", (s.level + 1) + "/" + LEVELS.length);
        setOut("best", best);
    }

    function render() {
        const s = state;
        const ended = Boolean(s && (s.phase === "clear" || s.phase === "over"));
        const showResult = ended && !helpOpen && !paused;

        setOverlay("help", helpOpen);
        setOverlay("pause", paused && !helpOpen);
        setOverlay("clear", Boolean(s && s.phase === "clear" && showResult));
        setOverlay("over", Boolean(s && s.phase === "over" && showResult));
        setOverlay("cheats", cheatsOpen && !helpOpen && !paused && !ended);

        const want = paused ? "play" : "pause";
        if (pauseBtn && pauseBtn.dataset.iconState !== want) {
            pauseBtn.dataset.iconState = want;
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: want });
        }

        if (!s) {
            ui.setChip("level", "1/" + LEVELS.length);
            ui.setChip("score", 0);
            ui.setChip("best", best);
            ui.setChip("time", 0);
            ui.setChip("moves", 0);
            ui.setChip("lives", LEVELS[0].lives);
            ui.chip("cheat")?.toggleAttribute("hidden", true);
            cellsG.innerHTML = "";
            return;
        }

        const left = Object.keys(s.arrows).length;
        const t = Math.ceil(s.timeLeft);

        if (s.score > best) {
            best = s.score;
            try { localStorage.setItem("arrowMazeBest", String(best)); } catch (err) { /* noop */ }
        }

        ui.setChip("level", (s.level + 1) + "/" + LEVELS.length);
        ui.setChip("score", s.score);
        ui.setChip("best", best);
        ui.setChip("time", t);
        ui.setChip("moves", left);
        ui.setChip("lives", s.lives);
        ui.chip("cheat")?.toggleAttribute("hidden", !(s.cheats.freeze || s.cheats.reveal || s.cheats.safe));

        if (showResult) fillResult(s.phase === "clear" ? "clear" : "over", s);

        const c = cellSize();
        let out = "";
        for (const id in s.arrows) out += arrowMarkup(s.arrows[id]);
        for (let i = 0; i < s.grid.length; i++) {
            const [x, y] = cellXY(i);
            out += '<rect class="amaze-cell" data-cell="' + i + '" x="' + x.toFixed(2) + '" y="' + y.toFixed(2) +
                '" width="' + c.toFixed(2) + '" height="' + c.toFixed(2) + '" rx="1.6"/>';
        }
        cellsG.innerHTML = out;
        setCursorRect();
        highlight(s.grid[cursor.y * s.W + cursor.x]);

        if (hintBtn) {
            const label = hintBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = "Hint · " + s.hints;
            hintBtn.disabled = s.phase !== "play" || s.hints <= 0;
        }
        if (cheatsOv) cheatsOv.querySelectorAll("[data-key]").forEach((b) => {
            const on = Boolean(s.cheats[b.dataset.key]);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", on);
        });

        if (s.fx && s.fx.id !== lastFx) {
            lastFx = s.fx.id;
            spawnFx(s.fx);
        }
    }

    /* ---------- input ---------- */
    function cursorIndex() { return cursor.y * state.W + cursor.x; }
    function moveCursor(dx, dy) {
        if (!state) return;
        cursor.x = Math.max(0, Math.min(state.W - 1, cursor.x + dx));
        cursor.y = Math.max(0, Math.min(state.H - 1, cursor.y + dy));
        setCursorRect();
        highlight(state.grid[cursorIndex()]);
    }
    function fireAt(i) {
        if (!state || state.phase !== "play") return;
        if (!state.grid[i]) return;
        submitAction({ type: "fire", i });
    }

    function handleClick(event) {
        const t = event.target.closest
            ? event.target.closest("[data-ui-action],[data-act],[data-pad],[data-exit],[data-cell]")
            : null;
        if (!t) return;
        if (t.hasAttribute("data-exit")) { onExit(); return; }

        const pad = t.dataset.pad;
        if (pad) {
            if (pad === "u") moveCursor(0, -1);
            else if (pad === "d") moveCursor(0, 1);
            else if (pad === "l") moveCursor(-1, 0);
            else if (pad === "r") moveCursor(1, 0);
            else if (pad === "f" && state) fireAt(cursorIndex());
            return;
        }

        const act = t.dataset.act || t.dataset.uiAction;
        if (act) {
            if (act === "help") toggleHelp();
            else if (act === "help-close") toggleHelp(false);
            else if (act === "cheats") { if (!helpOpen && !paused) toggleCheats(); }
            else if (act === "cheat-close") toggleCheats(false);
            else if (act === "pause") togglePause();
            else if (act === "resume") togglePause(false);
            else if (act === "restart") submitAction({ type: "restart" });
            else if (act === "exit") onExit();
            else if (act === "hint") submitAction({ type: "hint" });
            else if (act === "next") submitAction({ type: "next" });
            else if (act === "cheat-toggle") submitAction({ type: "cheat", key: t.dataset.key });
            else if (act === "cheat-time") submitAction({ type: "cheat", key: "time" });
            else if (act === "cheat-auto") {
                if (state && state.phase === "play") {
                    const id = bestMove(state);
                    if (id >= 0) submitAction({ type: "fire", i: state.arrows[id].cells[0] });
                }
            }
            else if (act === "cheat-skip") submitAction({ type: "cheat", key: "skip" });
            return;
        }

        if (t.hasAttribute("data-cell") && state) {
            const i = +t.dataset.cell;
            cursor.x = i % state.W;
            cursor.y = (i / state.W) | 0;
            setCursorRect();
            fireAt(i);
        }
    }

    function handleHover(event) {
        if (!state || coarse) return;
        const el = event.target.closest("[data-cell]");
        if (!el) return;
        const i = +el.dataset.cell;
        const x = i % state.W, y = (i / state.W) | 0;
        if (x !== cursor.x || y !== cursor.y) {
            cursor.x = x; cursor.y = y;
            setCursorRect();
        }
        highlight(state.grid[i]);
    }

    function handleKey(event) {
        if (!root.isConnected) return;
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = event.key;
        if (helpOpen) {
            if (k === "Escape" || k === "h" || k === "H" || k === "Enter" || k === " ") toggleHelp(false);
            event.preventDefault(); return;
        }
        if (paused) {
            if (k === "p" || k === "P" || k === "Escape" || k === "Enter" || k === " ") togglePause(false);
            event.preventDefault(); return;
        }
        let used = true;
        if (k === "ArrowUp" || k === "w" || k === "W") moveCursor(0, -1);
        else if (k === "ArrowDown" || k === "s" || k === "S") moveCursor(0, 1);
        else if (k === "ArrowLeft" || k === "a" || k === "A") moveCursor(-1, 0);
        else if (k === "ArrowRight" || k === "d" || k === "D") moveCursor(1, 0);
        else if (k === "Enter" || k === " ") {
            if (!state) used = false;
            else if (state.phase === "clear") submitAction({ type: "next" });
            else if (state.phase === "over") submitAction({ type: "restart" });
            else fireAt(cursorIndex());
        }
        else if (k === "h" || k === "H") toggleHelp();
        else if (k === "i" || k === "I") submitAction({ type: "hint" });
        else if (k === "p" || k === "P") togglePause();
        else if (k === "c" || k === "C") { if (!state || state.phase === "play") toggleCheats(); }
        else if (k === "r" || k === "R") submitAction({ type: "restart" });
        else if (k === "Escape") { if (cheatsOpen) toggleCheats(false); else used = false; }
        else used = false;
        if (used) event.preventDefault();
    }

    root.addEventListener("click", handleClick);
    svg.addEventListener("pointermove", handleHover);
    document.addEventListener("keydown", handleKey);

    /* ---------- wiring ---------- */
    newMatch();
    publish();
    startTick();

    return {
        destroy() {
            removeGameStyle(META.id);
            root.removeEventListener("click", handleClick);
            svg.removeEventListener("pointermove", handleHover);
            document.removeEventListener("keydown", handleKey);
            if (tickTimer) clearInterval(tickTimer);
            fxTimeouts.forEach((id) => clearTimeout(id));
            fxTimeouts.clear();
            rafIds.forEach((id) => cancelAnimationFrame(id));
            rafIds.clear();
        },
    };
}