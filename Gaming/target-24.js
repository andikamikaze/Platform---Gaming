/* ==== GAME: target-24.js ==== */

/* =============================================================== */
/* Target 24 - trivia game                                          */
/* Combine four numbers with + - x / to make exactly 24. Every      */
/* puzzle is verified solvable by an exhaustive solver. Merge       */
/* tiles step by step; undo anytime. 5 puzzles, 100 seconds each.   */
/* Layout: single HUD bar + fill-height board + overlays/help.      */
/* =============================================================== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
[data-t24] [data-board]{background:linear-gradient(160deg,#0f172a,#1e293b)}
[data-t24] .t24-status .game-status-dot{width:7px;height:7px;border-radius:50%;background:#94a3b8;display:inline-block}
[data-t24] .t24-timebar{display:inline-block;width:54px;height:4px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden;vertical-align:middle}
[data-t24] .t24-timebar i{display:block;height:100%;width:100%;background:#34d399;transition:width .2s linear,background .2s}
[data-t24] .t24-timebar i.warn{background:#fbbf24}
[data-t24] .t24-timebar i.danger{background:#f87171}
[data-t24] .t24-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:100%;max-width:560px;min-width:0;max-height:100%;margin:0 auto;padding:56px 8px 8px;box-sizing:border-box}
[data-t24] .t24-goal{display:flex;align-items:baseline;justify-content:center;gap:8px;flex-wrap:wrap;text-align:center}
[data-t24] .t24-big{font-size:clamp(36px,10vw,44px);font-weight:800;color:#34d399;line-height:1}
[data-t24] .t24-sub{color:#94a3b8;font-size:13px;font-weight:700;line-height:1.4}
[data-t24] .t24-tiles{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;min-height:80px;width:100%}
[data-t24] .t24-tile{flex:0 1 88px;min-width:72px;height:88px;border-radius:12px;border:1px solid #ffffff24;background:#182148;color:#fff;font-size:clamp(24px,7vw,29px);font-weight:800;padding:8px 12px;transition:transform .12s,border-color .15s,background .15s;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
[data-t24] .t24-tile small{font-size:9.5px;font-weight:700;color:#8b93a7;letter-spacing:.3px;max-width:86px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-t24] .t24-tile:hover{transform:translateY(-2px)}
[data-t24] .t24-tile.sel{border-color:#14b8a6;background:#134e4a}
[data-t24] .t24-tile.merged{border-color:#14b8a666}
[data-t24] .t24-ops{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
[data-t24] .t24-op{width:56px;height:48px;border-radius:10px;border:1px solid #ffffff24;background:#182148;color:#e5e7eb;font-size:22px;font-weight:800;padding:0;transition:transform .1s,border-color .15s;cursor:pointer}
[data-t24] .t24-op:hover{border-color:#14b8a6;transform:translateY(-2px)}
[data-t24] .t24-op.sel{border-color:#14b8a6;background:#134e4a}
[data-t24] .t24-expr{min-height:20px;font-size:14px;line-height:1.4;color:#94a3b8;font-weight:700;text-align:center;max-width:520px;overflow-wrap:anywhere}
[data-t24] .t24-feedback{min-height:22px;font-weight:800;font-size:15px;line-height:1.4;text-align:center}
[data-t24] .t24-feedback.good{color:#34d399}
[data-t24] .t24-feedback.bad{color:#f87171}
@media (max-width:640px){
  [data-t24] .t24-wrap{gap:8px;padding-top:48px}
  [data-t24] .t24-goal{gap:6px}
  [data-t24] .t24-big{font-size:34px}
  [data-t24] .t24-sub{font-size:11px}
  [data-t24] .t24-tiles{gap:6px;min-height:76px}
  [data-t24] .t24-tile{min-width:68px;height:76px}
  [data-t24] .t24-ops{gap:6px}
  [data-t24] .t24-expr{font-size:12px}
  [data-t24] .t24-feedback{font-size:13.5px}
}
`;

const CAMPAIGN_LEVELS = 100;
const TIME_LIMIT = 100;
const STORAGE_KEY = "target24Campaign_v1";
const PROGRESS_SCHEMA = 1;
const LEGACY_STORAGE_KEYS = ["target24Best", "target-24-best", "target24Progress", "target-24-progress"];
const EPS = 1e-6;

/* ---------- solver: can nums (array of numbers) reach target? ---------- */
function solvable(nums, target) {
    if (nums.length === 1) return Math.abs(nums[0] - target) < EPS;
    for (let i = 0; i < nums.length; i++) {
        for (let j = 0; j < nums.length; j++) {
            if (i === j) continue;
            const rest = [];
            for (let k = 0; k < nums.length; k++)
                if (k !== i && k !== j) rest.push(nums[k]);
            const a = nums[i],
                b = nums[j];
            const cands = [a + b, a - b, a * b];
            if (Math.abs(b) > EPS) cands.push(a / b);
            for (const c of cands) {
                if (solvable(rest.concat([c]), target)) return true;
            }
        }
    }
    return false;
}
/* solver that also returns a readable expression (used by the reveal cheat) */
function solveExpr(nums, target) {
    function go(items) {
        if (items.length === 1)
            return Math.abs(items[0].v - target) < EPS ? items[0].s : "";
        for (let i = 0; i < items.length; i++) {
            for (let j = 0; j < items.length; j++) {
                if (i === j) continue;
                const a = items[i],
                    b = items[j];
                const rest = items.filter((_, k) => k !== i && k !== j);
                const cands = [
                    [a.v + b.v, "+"],
                    [a.v - b.v, "-"],
                    [a.v * b.v, "x"],
                ];
                if (Math.abs(b.v) > EPS) cands.push([a.v / b.v, "/"]);
                for (const [v, op] of cands) {
                    const expr = go(
                        rest.concat([
                            { v: v, s: "(" + a.s + " " + op + " " + b.s + ")" },
                        ]),
                    );
                    if (expr) return expr;
                }
            }
        }
        return "";
    }
    return go(nums.map((n) => ({ v: n, s: fmt(n) })));
}
function applyOp(a, b, op) {
    switch (op) {
        case "+":
            return a + b;
        case "-":
            return a - b;
        case "x":
            return a * b;
        default:
            return Math.abs(b) > EPS ? a / b : NaN;
    }
}
function fmt(v) {
    if (Math.abs(v - Math.round(v)) < EPS) return String(Math.round(v));
    return String(Math.round(v * 100) / 100);
}

/* ---------- campaign: 100 handcrafted predefined levels + 101+ endless ---------- */
/* Each level is one solvable 24-game puzzle: four numbers, combine to 24. */
const LEVELS = Object.freeze([
    { id: 1, nums: [2, 3, 9, 3] },
    { id: 2, nums: [5, 2, 5, 3] },
    { id: 3, nums: [6, 5, 1, 3] },
    { id: 4, nums: [3, 2, 4, 1] },
    { id: 5, nums: [2, 1, 9, 6] },
    { id: 6, nums: [6, 4, 1, 1] },
    { id: 7, nums: [6, 5, 2, 6] },
    { id: 8, nums: [6, 5, 3, 4] },
    { id: 9, nums: [6, 3, 2, 1] },
    { id: 10, nums: [4, 2, 5, 2] },
    { id: 11, nums: [7, 2, 3, 2] },
    { id: 12, nums: [2, 5, 2, 2] },
    { id: 13, nums: [2, 2, 6, 7] },
    { id: 14, nums: [1, 4, 4, 5] },
    { id: 15, nums: [5, 2, 3, 8] },
    { id: 16, nums: [5, 2, 6, 3] },
    { id: 17, nums: [5, 2, 5, 4] },
    { id: 18, nums: [1, 7, 1, 2] },
    { id: 19, nums: [6, 1, 5, 1] },
    { id: 20, nums: [2, 3, 2, 6] },
    { id: 21, nums: [6, 2, 2, 5] },
    { id: 22, nums: [5, 3, 2, 7] },
    { id: 23, nums: [4, 6, 6, 2] },
    { id: 24, nums: [1, 9, 2, 7] },
    { id: 25, nums: [1, 8, 2, 8] },
    { id: 26, nums: [5, 3, 2, 3] },
    { id: 27, nums: [2, 4, 5, 6] },
    { id: 28, nums: [3, 1, 7, 3] },
    { id: 29, nums: [2, 4, 6, 4] },
    { id: 30, nums: [1, 5, 2, 7] },
    { id: 31, nums: [5, 9, 1, 2] },
    { id: 32, nums: [4, 4, 6, 4] },
    { id: 33, nums: [1, 6, 2, 5] },
    { id: 34, nums: [3, 7, 7, 2] },
    { id: 35, nums: [8, 4, 1, 12] },
    { id: 36, nums: [1, 4, 9, 8] },
    { id: 37, nums: [8, 3, 4, 9] },
    { id: 38, nums: [5, 12, 7, 1] },
    { id: 39, nums: [6, 8, 5, 6] },
    { id: 40, nums: [9, 2, 3, 5] },
    { id: 41, nums: [2, 5, 4, 11] },
    { id: 42, nums: [13, 2, 7, 2] },
    { id: 43, nums: [7, 9, 3, 5] },
    { id: 44, nums: [6, 9, 9, 4] },
    { id: 45, nums: [5, 3, 8, 4] },
    { id: 46, nums: [1, 3, 3, 8] },
    { id: 47, nums: [1, 8, 5, 1] },
    { id: 48, nums: [5, 1, 8, 8] },
    { id: 49, nums: [5, 1, 8, 3] },
    { id: 50, nums: [2, 1, 7, 4] },
    { id: 51, nums: [10, 3, 1, 2] },
    { id: 52, nums: [7, 9, 1, 5] },
    { id: 53, nums: [5, 6, 1, 8] },
    { id: 54, nums: [4, 1, 4, 7] },
    { id: 55, nums: [4, 2, 7, 3] },
    { id: 56, nums: [10, 5, 3, 6] },
    { id: 57, nums: [6, 10, 2, 4] },
    { id: 58, nums: [8, 1, 4, 1] },
    { id: 59, nums: [2, 2, 10, 10] },
    { id: 60, nums: [3, 12, 2, 1] },
    { id: 61, nums: [5, 8, 2, 2] },
    { id: 62, nums: [1, 6, 9, 4] },
    { id: 63, nums: [8, 3, 9, 9] },
    { id: 64, nums: [8, 9, 1, 7] },
    { id: 65, nums: [12, 2, 1, 2] },
    { id: 66, nums: [8, 8, 4, 9] },
    { id: 67, nums: [4, 1, 5, 9] },
    { id: 68, nums: [3, 13, 6, 1] },
    { id: 69, nums: [10, 4, 3, 12] },
    { id: 70, nums: [6, 12, 13, 7] },
    { id: 71, nums: [7, 3, 11, 11] },
    { id: 72, nums: [5, 8, 3, 12] },
    { id: 73, nums: [11, 11, 11, 12] },
    { id: 74, nums: [9, 12, 8, 7] },
    { id: 75, nums: [10, 9, 1, 7] },
    { id: 76, nums: [2, 8, 5, 12] },
    { id: 77, nums: [11, 8, 8, 4] },
    { id: 78, nums: [8, 6, 13, 10] },
    { id: 79, nums: [9, 6, 8, 2] },
    { id: 80, nums: [12, 6, 3, 10] },
    { id: 81, nums: [5, 13, 2, 10] },
    { id: 82, nums: [1, 7, 12, 2] },
    { id: 83, nums: [2, 6, 9, 3] },
    { id: 84, nums: [12, 5, 11, 6] },
    { id: 85, nums: [2, 10, 4, 12] },
    { id: 86, nums: [7, 12, 8, 11] },
    { id: 87, nums: [5, 10, 11, 11] },
    { id: 88, nums: [8, 12, 13, 9] },
    { id: 89, nums: [12, 5, 10, 1] },
    { id: 90, nums: [8, 12, 12, 1] },
    { id: 91, nums: [10, 7, 3, 10] },
    { id: 92, nums: [4, 12, 11, 3] },
    { id: 93, nums: [4, 11, 5, 1] },
    { id: 94, nums: [8, 7, 2, 11] },
    { id: 95, nums: [10, 1, 13, 9] },
    { id: 96, nums: [5, 6, 12, 2] },
    { id: 97, nums: [1, 5, 12, 11] },
    { id: 98, nums: [8, 9, 2, 11] },
    { id: 99, nums: [7, 6, 12, 3] },
    { id: 100, nums: [3, 6, 11, 10] },
]);

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Endless 101+: deterministic solvable puzzle generator. */
function generateEndlessLevel(n) {
    const rng = mulberry32(((n * 2654435761) ^ 0x24d24) >>> 0);
    for (let tries = 0; tries < 500; tries++) {
        const nums = [];
        for (let i = 0; i < 4; i++) nums.push(1 + Math.floor(rng() * 13));
        if (solvable(nums, 24)) return { id: n, nums, endless: true };
    }
    return { id: n, nums: [3, 3, 8, 8], endless: true };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
    return generateEndlessLevel(num);
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestCleared: 0 };
}

function loadProgress() {
    try {
        for (const k of LEGACY_STORAGE_KEYS) localStorage.removeItem(k);
    } catch (_) { /* storage blocked */ }
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
            bestCleared: Math.max(0, Math.floor(Number(raw.bestCleared) || 0)),
        };
    } catch (_) {
        return freshProgress();
    }
}

function saveProgress(p) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(p.unlocked || 1)),
            bestCleared: Math.max(0, Math.floor(p.bestCleared || 0)),
        }));
    } catch (_) { /* storage blocked */ }
}

/* generate 4 random solvable numbers 1..13 (used by cheats/tests) */
function makePuzzle() {
    for (let tries = 0; tries < 200; tries++) {
        const nums = [];
        for (let i = 0; i < 4; i++)
            nums.push(1 + Math.floor(Math.random() * 13));
        if (solvable(nums, 24)) return nums;
    }
    return [3, 3, 8, 8];
}

export const TEST = {
    CAMPAIGN_LEVELS,
    TIME_LIMIT,
    LEVELS,
    getLevel,
    generateEndlessLevel,
    solvable,
    solveExpr,
    makePuzzle,
    applyOp,
    fmt,
};

export const META = {
    id: "target-24",
    name: "Target 24",
    category: "trivia",
    catLabel: "Trivia",
    desc: "Four numbers, four operations - build an expression worth 24 across 100 campaign levels.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="14" width="12" height="20" rx="4"/><rect x="30" y="14" width="12" height="20" rx="4"/><path d="M9 20h6m-3-3v6"/><path d="M33 22h6m-6 6h6"/><path d="M24 10v28"/><path d="M18 24h12"/></svg>',
    bg: ["#99f6e4", "#14b8a6"],
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => {} } = context;

    /* ---------------- shell dari UI kit bersama ---------------- */
    createGameShell(root, {
      prefix: "t24",
      category: context.category || META.category,
      hud: {
        chips: [
          { key: "round", label: "LEVEL" },
          { key: "score", label: "SOLVED" },
        ],
        values: { round: "1/" + CAMPAIGN_LEVELS, score: 0 },
      },
      info: [
        { raw: '<span class="gui-chip t24-status"><i class="game-status-dot"></i><span data-hud="status">Ready</span></span>' },
        { raw: '<span class="gui-chip">TIME <span class="t24-timebar"><i data-hud="time"></i></span> <b data-hud="secs">' + TIME_LIMIT + '</b>s</span>' },
      ],
      controls: [
        { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" title="Undo (U)"' },
        { label: "Skip", icon: "skipForward", attrs: ' data-act="skip" title="Skip puzzle"' },
        { label: "Reset", icon: "refresh", attrs: ' data-act="reset" title="Reset puzzle"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "t24-wrap" }, board);
          const goal = mk("div", { class: "t24-goal" }, wrap);
          mk("span", { class: "t24-big", text: "24" }, goal);
          mk("span", { class: "t24-sub", text: "combine all four numbers" }, goal);
          mk("div", { class: "t24-tiles", "data-el": "tiles" }, wrap);
          const ops = mk("div", { class: "t24-ops", "data-el": "ops" }, wrap);
          for (const op of ["+", "-", "x", "/"]) {
            mk("button", { class: "t24-op", type: "button", "data-op": op, text: op }, ops);
          }
          mk("div", { class: "t24-expr", "data-el": "expr" }, wrap);
          mk("div", { class: "t24-feedback", "data-el": "fb" }, wrap);
          return {};
        },
      },
      overlays: {
        ready: {
          title: "Target 24",
          paragraphs: [
            "Tap a number, tap an operation, tap a second number - they merge into the result. Keep merging until one value remains: exactly 24. Clear 100 handcrafted campaign levels, then continue in endless mode from level 101+.",
          ],
          stats: [
            { label: "Campaign", value: CAMPAIGN_LEVELS + " levels" },
            { label: "Endless", value: "101+" },
            { label: "Per puzzle", value: TIME_LIMIT + "s" },
          ],
          note: "Enter / Space to start",
          primary: "Start game", primaryAction: "launch",
        },
        over: {
          title: '<span data-el="overTitle">Level failed</span>',
          paragraphs: ['<span data-el="overReason"></span>'],
          stats: [
            { label: "Level", key: "level" },
            { label: "Solved", key: "score" },
          ],
          primary: "Retry level", primaryAction: "retry",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          cardActions: [
            { key: "cheat", value: "solve", label: "Solve puzzle" },
            { key: "cheat", value: "timer", label: "Reset timer" },
            { key: "cheat", value: "levelup", label: "+1 level" },
            { key: "cheat", value: "reveal", label: "Reveal solution" },
            { key: "cheat", value: "goto100", label: "Go to level 100" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a tile, an operator, then a second tile to merge them.",
              'Keys <span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> pick tiles; <span class="gui-kbd">+</span> <span class="gui-kbd">-</span> <span class="gui-kbd">x</span> <span class="gui-kbd">/</span> pick operators; <span class="gui-kbd">U</span> undoes.',
              '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause &middot; <span class="gui-kbd">R</span> restart. <span class="gui-kbd">Enter</span> starts.',
            ] },
            { title: "Mobile", items: [
              "Tap tiles and operators; the controls above the board hold Undo, Skip and Reset.",
              "Pause freezes the timer; it resumes from the same second.",
            ] },
            { title: "Rules", items: [
              "100 handcrafted campaign levels, then endless generated puzzles from level 101+.",
              "Combine all four numbers into one value of exactly 24.",
              "Fractions are allowed; division by zero is blocked.",
              "Every puzzle is solvable - Undo is always free.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const app = $("[data-t24]");
    const tilesEl = $('[data-el="tiles"]'),
        opsEl = $('[data-el="ops"]'),
        exprEl = $('[data-el="expr"]'),
        fbEl = $('[data-el="fb"]');
    const hud = {
        status: $('[data-hud="status"]'),
        level: $('[data-hud="round"]'),
        solved: $('[data-hud="score"]'),
        secs: $('[data-hud="secs"]'),
        time: $('[data-hud="time"]'),
    };
    const ov = {
        ready: $('[data-ov="ready"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const out = {
        title: $('[data-el="overTitle"]'),
        reason: $('[data-el="overReason"]'),
        score: $('[data-out="score"]'),
        level: $('[data-out="level"]'),
        primary: $('[data-ov="over"] [data-ui-action="retry"]'),
    };
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");

    /* ---------------- state ---------------- */
    let destroyed = false;
    let started = false,
        over = false,
        paused = false,
        overMode = ""; // "fail" | "cleared"
    let levelNum = 1,
        cleared = 0,
        tLeft = TIME_LIMIT,
        lock = false;
    let tiles = [],
        history = [],
        selTile = -1,
        selOp = null;
    let helpOpen = false,
        cheatsOpen = false;
    let progress = loadProgress();

    /* first-run internal help (global dialog stays closed via game-info) */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("target-24-help-seen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("target-24-help-seen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- pause-aware timers ---------------- */
    const timers = new Set();
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
            if (rec.id) clearTimeout(rec.id);
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (freezeAt) return;
                timers.delete(rec);
                if (!destroyed) fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        timers.add(rec);
        if (!freezeAt) rec.arm();
        return rec;
    }
    function clearTimers() {
        for (const rec of timers) {
            if (rec.id) clearTimeout(rec.id);
            rec.id = 0;
        }
        timers.clear();
    }
    function setFrozen(on) {
        if (on) {
            if (freezeAt) return;
            freezeAt = Date.now();
            for (const rec of timers) {
                if (rec.id) clearTimeout(rec.id);
                rec.id = 0;
            }
        } else {
            if (!freezeAt) return;
            const delta = Date.now() - freezeAt;
            for (const rec of timers) rec.due += delta;
            freezeAt = 0;
            for (const rec of timers) rec.arm();
        }
    }
    function refreshFreeze() {
        setFrozen(paused || helpOpen || cheatsOpen);
    }

    function levelLabel(n) {
        return n <= CAMPAIGN_LEVELS ? n + "/" + CAMPAIGN_LEVELS : n + "+";
    }
    function updateHud() {
        hud.level.textContent = levelLabel(levelNum);
        hud.solved.textContent = String(cleared);
        hud.secs.textContent = String(Math.max(0, tLeft));
        hud.time.style.width = Math.max(0, (tLeft / TIME_LIMIT) * 100) + "%";
        hud.time.className =
            tLeft <= 15 ? "danger" : tLeft <= 35 ? "warn" : "";
    }
    function clearSel() {
        selTile = -1;
        selOp = null;
        Array.from(tilesEl.children).forEach((t) => t.classList.remove("sel"));
        Array.from(opsEl.children).forEach((o) => o.classList.remove("sel"));
    }

    /* ---------------- render ---------------- */
    function renderTiles(freshIdx) {
        let html = "";
        tiles.forEach((t, i) => {
            html +=
                '<button class="t24-tile' +
                (i === freshIdx ? " merged" : "") +
                '" data-i="' +
                i +
                '">' +
                fmt(t.v) +
                (t.expr ? "<small>" + t.expr + "</small>" : "") +
                "</button>";
        });
        tilesEl.innerHTML = html;
        exprEl.textContent =
            tiles.length === 1
                ? "Result: " + fmt(tiles[0].v)
                : "Values left: " + tiles.map((t) => fmt(t.v)).join("   ");
    }

    function syncUI() {
        hud.status.textContent = over
            ? (overMode === "cleared" ? "Cleared" : "Failed")
            : paused ? "Paused" : !started ? "Ready" : "Playing";
        ov.ready.hidden = started || over || cheatsOpen || helpOpen;
        ov.over.hidden = !over || cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        cheatsBtn.classList.toggle("on", cheatsOpen);
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        const iconName = paused ? "play" : "pause";
        if (pauseBtn.dataset.iconState !== iconName) {
            pauseBtn.dataset.iconState = iconName;
            const svg = pauseBtn.querySelector("svg");
            if (svg) svg.outerHTML = iconSVG(iconName, { size: 14 });
        }
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
    }

    /* ---------------- puzzle flow ---------------- */
    function tick() {
        if (destroyed || !started || over || paused || helpOpen || cheatsOpen) return;
        tLeft--;
        updateHud();
        if (tLeft <= 0) failLevel("Out of time");
        else schedule(1000, tick);
    }

    function startLevel(n) {
        if (destroyed) return;
        levelNum = Math.max(1, Math.floor(n));
        over = false;
        overMode = "";
        lock = false;
        const lvl = getLevel(levelNum);
        tiles = lvl.nums.map((v) => ({ v, expr: "" }));
        history = [];
        clearSel();
        renderTiles();
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
        tLeft = TIME_LIMIT;
        updateHud();
        clearTimers();
        if (!freezeAt) schedule(1000, tick);
        syncUI();
    }

    /* selection state machine: both "tile op tile" and "op tile tile" work.
       selTile = left operand (or -1), selOp = chosen operator (or null).
       When both are set, the next different tile tapped becomes the right
       operand and triggers the merge. */
    function tapTile(i) {
        if (lock || over || !started || paused || helpOpen || cheatsOpen) return;
        if (selOp === null) {
            /* no operator yet: pick / toggle the first operand */
            if (selTile === i) {
                clearSel();
                return;
            }
            clearSel();
            selTile = i;
            tilesEl.children[i].classList.add("sel");
        } else if (selTile === -1) {
            /* operator first: this tile becomes the left operand */
            selTile = i;
            tilesEl.children[i].classList.add("sel");
        } else if (selTile === i) {
            clearSel(); /* toggle off, keep nothing */
        } else {
            merge(selTile, i, selOp); /* right operand -> merge */
        }
    }
    function tapOp(op) {
        if (lock || over || !started || paused || helpOpen || cheatsOpen) return;
        selOp = op;
        Array.from(opsEl.children).forEach((o) =>
            o.classList.toggle("sel", o.dataset.op === op),
        );
    }

    function merge(i, j, op) {
        const a = tiles[i],
            b = tiles[j];
        if (op === "/" && Math.abs(b.v) < EPS) {
            fbEl.textContent = "Cannot divide by zero.";
            fbEl.className = "t24-feedback bad";
            clearSel();
            return;
        }
        history.push(tiles.map((t) => ({ v: t.v, expr: t.expr })));
        const v = applyOp(a.v, b.v, op);
        const expr =
            (a.expr || fmt(a.v)) + " " + op + " " + (b.expr || fmt(b.v));
        const rest = tiles.filter((_, k) => k !== i && k !== j);
        tiles = rest.concat([{ v: v, expr: "(" + expr + ")" }]);
        clearSel();
        renderTiles(tiles.length - 1);
        if (tiles.length === 1) resolvePuzzle();
    }

    function resolvePuzzle() {
        lock = true;
        clearTimers();
        const val = tiles[0].v;
        if (Math.abs(val - 24) < EPS) {
            clearLevel();
        } else {
            fbEl.textContent =
                "That makes " + fmt(val) + ", not 24. Undo and retry!";
            fbEl.className = "t24-feedback bad";
            /* allow undo to keep trying while timer would have stopped - restart it */
            lock = false;
            tLeft = Math.max(tLeft, 20); /* small mercy window */
            updateHud();
            schedule(1000, tick);
        }
        syncUI();
    }

    function persistProgress() {
        progress.unlocked = Math.max(progress.unlocked, Math.min(levelNum + 1, 9999));
        progress.bestCleared = Math.max(progress.bestCleared, cleared);
        saveProgress(progress);
    }

    function clearLevel() {
        cleared += 1;
        fbEl.textContent = "24! " + tiles[0].expr + " = 24";
        fbEl.className = "t24-feedback good";
        persistProgress();
        updateHud();

        const finishedCampaign = levelNum === CAMPAIGN_LEVELS;
        if (finishedCampaign) {
            over = true;
            overMode = "cleared";
            paused = false;
            clearTimers();
            freezeAt = 0;
            out.title.textContent = "Campaign complete!";
            out.title.className = "mgp-win";
            out.reason.textContent =
                "You cleared all " + CAMPAIGN_LEVELS + " handcrafted levels. Level 101+ continues as endless generated puzzles.";
            out.score.textContent = String(cleared);
            if (out.level) out.level.textContent = String(levelNum);
            if (out.primary) out.primary.textContent = "Start endless";
            syncUI();
            return;
        }

        schedule(1200, () => {
            if (destroyed || over) return;
            startLevel(levelNum + 1);
        });
        syncUI();
    }

    function failLevel(reason) {
        lock = true;
        over = true;
        overMode = "fail";
        paused = false;
        clearTimers();
        freezeAt = 0;
        fbEl.textContent = reason + " - try again.";
        fbEl.className = "t24-feedback bad";
        out.title.textContent = "Level failed";
        out.title.className = "mgp-lose";
        out.reason.textContent =
            reason + ". Level " + levelNum + " was not cleared. Every puzzle is solvable - undo and retry!";
        out.score.textContent = String(cleared);
        if (out.level) out.level.textContent = String(levelNum);
        if (out.primary) out.primary.textContent = "Retry level";
        syncUI();
    }

    function undo() {
        if (lock && overMode !== "fail") return;
        if (!history.length || !started || paused || helpOpen || cheatsOpen) return;
        if (over && overMode !== "fail") return;
        tiles = history.pop();
        lock = false;
        if (over && overMode === "fail") {
            over = false;
            overMode = "";
            tLeft = Math.max(tLeft, 20);
            clearTimers();
            if (!freezeAt) schedule(1000, tick);
        }
        clearSel();
        renderTiles();
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
        syncUI();
    }
    function resetPuzzle() {
        if (!started || paused || helpOpen || cheatsOpen) return;
        if (over) { startLevel(levelNum); return; }
        if (!history.length) { startLevel(levelNum); return; }
        tiles = history[0].map((t) => ({ v: t.v, expr: t.expr }));
        history = [];
        lock = false;
        clearSel();
        renderTiles();
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
    }
    function skipPuzzle() {
        if (!started || paused || helpOpen || cheatsOpen) return;
        if (over) { startLevel(levelNum); return; }
        failLevel("Skipped");
    }

    function startGame() {
        if (destroyed) return;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        over = false;
        overMode = "";
        started = true;
        lock = false;
        clearTimers();
        freezeAt = 0;
        progress = loadProgress();
        cleared = 0;
        levelNum = Math.max(1, Math.min(progress.unlocked || 1, CAMPAIGN_LEVELS + 9999));
        tilesEl.innerHTML = "";
        exprEl.textContent = "";
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
        updateHud();
        startLevel(levelNum);
    }

    /* ---------------- overlays ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        refreshFreeze();
        syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        refreshFreeze();
        syncUI();
    }
    function togglePause(on) {
        if (!started || over) return;
        paused = typeof on === "boolean" ? on : !paused;
        refreshFreeze();
        syncUI();
    }

    function handleOverAction() {
        if (overMode === "cleared") {
            startLevel(levelNum + 1);
        } else {
            startLevel(levelNum);
        }
    }

    function runCheat(key) {
        if (key === "timer") {
            tLeft = TIME_LIMIT;
            updateHud();
            syncUI();
            return;
        }
        if (key === "reveal") {
            if (!started) return;
            const expr = solveExpr(tiles.map((t) => t.v), 24);
            fbEl.textContent = expr ? "One solution: " + expr : "No solution found.";
            fbEl.className = "t24-feedback good";
            return;
        }
        if (key === "levelup") {
            if (!started) return;
            cheatsOpen = false;
            refreshFreeze();
            if (!over || overMode !== "cleared") {
                cleared += 1;
                persistProgress();
            }
            over = false;
            overMode = "";
            lock = false;
            startLevel(levelNum + 1);
            return;
        }
        if (key === "goto100") {
            if (!started) startGame();
            cheatsOpen = false;
            refreshFreeze();
            over = false;
            overMode = "";
            lock = false;
            startLevel(100);
            return;
        }
        if (key === "solve") {
            if (!started || lock) return;
            if (over && overMode === "fail") { over = false; overMode = ""; }
            tiles = [{ v: 24, expr: "24 (cheat)" }];
            history = [];
            renderTiles(0);
            cheatsOpen = false;
            refreshFreeze();
            resolvePuzzle();
        }
    }

    /* ---------------- events ---------------- */
    tilesEl.addEventListener("pointerdown", (e) => {
        const el = e.target.closest ? e.target.closest(".t24-tile") : null;
        if (el) tapTile(Number(el.dataset.i));
    });
    opsEl.addEventListener("pointerdown", (e) => {
        const el = e.target.closest ? e.target.closest(".t24-op") : null;
        if (el) tapOp(el.dataset.op);
    });
    app.addEventListener("click", (e) => {
        if (destroyed) return;
        const t = e.target.closest ? e.target : null;
        if (!t) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { startGame(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-launch]")) { startGame(); return; }
        if (t.closest("[data-retry]")) { handleOverAction(); return; }
        const cheat = t.closest("[data-cheat]");
        if (cheat) { runCheat(cheat.dataset.cheat); return; }
        const act = t.closest("[data-act]");
        if (act) {
            if (act.dataset.act === "undo") undo();
            else if (act.dataset.act === "skip") skipPuzzle();
            else if (act.dataset.act === "reset") resetPuzzle();
        }
    });
    const onKey = (e) => {
        if (destroyed) return;
        const k = e.code || "";
        const key = String(e.key || "").toLowerCase();
        /* priority: help -> cheats -> pause / escape -> game actions */
        if (k === "KeyH" || key === "h") {
            e.preventDefault();
            toggleHelp();
            return;
        }
        if (k === "KeyC" || key === "c") {
            e.preventDefault();
            if (!helpOpen) toggleCheats();
            return;
        }
        if (k === "KeyP" || key === "p") {
            e.preventDefault();
            if (!helpOpen && !cheatsOpen) togglePause();
            return;
        }
        if (e.key === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            return;
        }
        if (k === "KeyR" || key === "r") {
            if (!helpOpen && !cheatsOpen) {
                e.preventDefault();
                startGame();
            }
            return;
        }
        const isButton = e.target && e.target.tagName === "BUTTON";
        if (e.key === "Enter" || e.key === " ") {
            if (isButton) return;
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (!started) startGame();
            else if (over) handleOverAction();
            return;
        }
        if (helpOpen || cheatsOpen || paused || !started || over) return;
        if (e.key >= "1" && e.key <= "4") {
            e.preventDefault();
            const i = Number(e.key) - 1;
            if (i < tiles.length) tapTile(i);
        } else if (
            e.key === "+" ||
            e.key === "-" ||
            e.key === "x" ||
            e.key === "*" ||
            e.key === "/"
        ) {
            e.preventDefault();
            tapOp(e.key === "*" ? "x" : e.key);
        } else if (k === "KeyU" || key === "u") {
            e.preventDefault();
            undo();
        }
    };
    document.addEventListener("keydown", onKey);

    /* ---------------- initial paint ---------------- */
    updateHud();
    syncUI();

    function destroy() {
        destroyed = true;
        clearTimers();
        freezeAt = 0;
        document.removeEventListener("keydown", onKey);
        removeGameStyle(META.id);
        root.replaceChildren();
    }
    return { destroy };
}
