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

const ROUNDS = 5,
    PASS = 3,
    TIME_LIMIT = 100;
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
/* generate 4 numbers 1..13 (with repeats) that can reach 24 */
function makePuzzle() {
    for (let tries = 0; tries < 200; tries++) {
        const nums = [];
        for (let i = 0; i < 4; i++)
            nums.push(1 + Math.floor(Math.random() * 13));
        if (solvable(nums, 24)) return nums;
    }
    return [3, 3, 8, 8]; /* known-solvable fallback (8/(3-8/3)) */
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
export const TEST = {
    ROUNDS,
    PASS,
    TIME_LIMIT,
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
    desc: "Four numbers, four operations - build an expression worth 24.",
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
        values: { round: "1/" + ROUNDS, score: 0 },
        hiddenChips: ["tries", "best"],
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
            "Tap a number, tap an operation, tap a second number - they merge into the result. Keep merging until one value remains: exactly 24. Every puzzle is solvable, undo is free, and you get " + TIME_LIMIT + " seconds each. Solve " + PASS + " of " + ROUNDS + " to win.",
          ],
          stats: [
            { label: "Puzzles", value: ROUNDS },
            { label: "Pass mark", value: PASS },
            { label: "Per puzzle", value: TIME_LIMIT + "s" },
          ],
          note: "Enter / Space to start",
          primary: "Start game", primaryAction: "launch",
        },
        over: {
          title: '<span data-el="overTitle">Game over</span>',
          paragraphs: ['<span data-el="overReason"></span>'],
          stats: [
            { label: "Solved", key: "score" },
            { label: "Pass mark", value: PASS },
            { label: "Puzzles", value: ROUNDS },
          ],
          primary: "Play again", primaryAction: "retry",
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
            { key: "cheat", value: "solved", label: "+1 solved" },
            { key: "cheat", value: "reveal", label: "Reveal solution" },
            { key: "cheat", value: "pass", label: "Instant pass" },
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
              ROUNDS + " puzzles, " + TIME_LIMIT + " seconds each. Solve " + PASS + " to win.",
              "Combine all four numbers into one value of exactly 24.",
              "Fractions are allowed; division by zero is blocked.",
              "Every puzzle has a solution - Undo is always free.",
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
        round: $('[data-hud="round"]'),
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
    };
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");

    /* ---------------- state ---------------- */
    let destroyed = false;
    let started = false,
        over = false,
        paused = false;
    let round = 1,
        solved = 0,
        tLeft = TIME_LIMIT,
        lock = false;
    let tiles = [],
        history = [],
        selTile = -1,
        selOp = null;
    let helpOpen = false,
        cheatsOpen = false;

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

    function updateHud() {
        hud.round.textContent = String(round);
        hud.solved.textContent = String(solved);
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
            ? (solved >= PASS ? "Passed" : "Failed")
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
        if (tLeft <= 0) missPuzzle("Out of time");
        else schedule(1000, tick);
    }
    function startRound() {
        if (over || destroyed) return;
        lock = false;
        const nums = makePuzzle();
        tiles = nums.map((n) => ({ v: n, expr: "" }));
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
        if (selTile === -1) {
            /* operator chosen first - wait for left operand */
            selOp = op;
        } else {
            /* left operand chosen: store operator, wait for right tile */
            selOp = op;
        }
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
            solved++;
            fbEl.textContent = "24! " + tiles[0].expr + " = 24";
            fbEl.className = "t24-feedback good";
            updateHud();
            nextPuzzle(1400);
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

    function missPuzzle(reason) {
        lock = true;
        clearTimers();
        fbEl.textContent = reason + " - puzzle missed.";
        fbEl.className = "t24-feedback bad";
        nextPuzzle(1300);
        syncUI();
    }
    function nextPuzzle(delay) {
        const last = round >= ROUNDS;
        schedule(delay, () => {
            if (destroyed || over) return;
            if (last) finish();
            else {
                round++;
                startRound();
            }
        });
    }

    function undo() {
        if (lock && fbEl.className.indexOf("bad") === -1) return;
        if (!history.length || over || !started || paused || helpOpen || cheatsOpen) return;
        tiles = history.pop();
        lock = false;
        clearSel();
        renderTiles();
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
    }
    function resetPuzzle() {
        if (over || !started || paused || helpOpen || cheatsOpen) return;
        if (!history.length) return;
        tiles = history[0].map((t) => ({ v: t.v, expr: t.expr }));
        history = [];
        lock = false;
        clearSel();
        renderTiles();
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
    }
    function skipPuzzle() {
        if (over || !started || paused || helpOpen || cheatsOpen) return;
        missPuzzle("Skipped");
    }

    function finish() {
        over = true;
        paused = false;
        clearTimers();
        freezeAt = 0;
        out.score.textContent = String(solved);
        if (solved >= PASS) {
            out.title.textContent = "Number cruncher!";
            out.title.className = "mgp-win";
            out.reason.textContent =
                "You built 24 in " +
                solved +
                " of " +
                ROUNDS +
                " puzzles. Arithmetic ace!";
        } else {
            out.title.textContent = "Target missed";
            out.title.className = "mgp-lose";
            out.reason.textContent =
                "You solved " +
                solved +
                " of " +
                ROUNDS +
                " puzzles - goal was " +
                PASS +
                ". Remember: fractions are allowed!";
        }
        syncUI();
    }

    function startGame() {
        if (destroyed) return;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        freezeAt = 0;
        clearTimers();
        round = 1;
        solved = 0;
        tLeft = TIME_LIMIT;
        over = false;
        started = true;
        lock = false;
        tilesEl.innerHTML = "";
        exprEl.textContent = "";
        fbEl.textContent = "";
        fbEl.className = "t24-feedback";
        updateHud();
        startRound();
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
    function runCheat(key) {
        if (key === "solved") {
            solved = Math.min(ROUNDS, solved + 1);
            updateHud();
            syncUI();
            return;
        }
        if (key === "timer") {
            tLeft = TIME_LIMIT;
            updateHud();
            syncUI();
            return;
        }
        if (key === "reveal") {
            if (!started || over) return;
            const expr = solveExpr(tiles.map((t) => t.v), 24);
            fbEl.textContent = expr ? "One solution: " + expr : "No solution found.";
            fbEl.className = "t24-feedback good";
            return;
        }
        if (key === "pass") {
            if (!started || over) return;
            solved = Math.max(solved, PASS);
            cheatsOpen = false;
            refreshFreeze();
            finish();
            return;
        }
        if (key === "solve") {
            if (!started || over || lock) return;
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
        if (t.closest("[data-launch]") || t.closest("[data-retry]")) { startGame(); return; }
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
            else if (!started || over) startGame();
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
