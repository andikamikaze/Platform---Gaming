/* ==== GAME: nonogram.js ==== */

/* =============================================================
NONOGRAM - MGP puzzle module (ESM / mount() template)
Picross: random mirror-symmetric pictures at ~55% density, run
length clues on top and left, clue dimming when a line matches,
X marks, 5-mistake limit and level progression. Pure inline SVG,
no canvas, no emoji, no assets.
============================================================= */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- nonogram (.nono-) ---- */
.nono{--ink:var(--gui-text,#1f2937);--mut:var(--gui-text-secondary,#6b7280);--line:var(--gui-border,#e5e7eb);--accent:#f59e0b}
.nono.game-fill>.nono-board[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.nono.game-fill>.nono-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.nono-board{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;padding:58px 10px 10px;border:1px solid var(--line);border-radius:12px;background:var(--gui-surface,#ffffff);overflow:hidden}
.nono [data-board] .gui-board-top{z-index:3}
.nono [data-board] .gui-ov{z-index:4}
.nono-wrap{width:100%;height:100%;min-height:0;display:flex;align-items:center;justify-content:center}
#nonogram-svg{display:block;width:100%;height:100%;max-width:min(100%,620px);max-height:100%;touch-action:manipulation}
.nono-cell{cursor:pointer}
.nono-empty{fill:transparent;stroke:var(--line);stroke-width:1}
.nono-fill{fill:var(--ink);stroke:var(--ink);stroke-width:1;cursor:default}
.nono-tint{fill:var(--accent);stroke:var(--accent);stroke-width:1;opacity:.85}
.nono-ghost{opacity:.35}
.nono-clue{fill:var(--ink);font-weight:600}
.nono-clue.nono-dim{opacity:.35;fill:var(--mut)}
.nono-x{stroke:var(--mut);stroke-width:2.5;stroke-linecap:round;pointer-events:none}
.nono-cursor{fill:none;stroke:var(--accent);stroke-width:2.5;pointer-events:none}
.nono-err{fill:rgba(239,68,68,.35);pointer-events:none;animation:nonoFlash .55s ease-out forwards}
@keyframes nonoFlash{0%{opacity:1}70%{opacity:.85}100%{opacity:0}}
.nono-over{text-align:center;display:flex;flex-direction:column;gap:8px}
.nono-over-title{margin:0;font-size:1.1rem;font-weight:600;color:var(--ink)}
.nono-over-title.mgp-win{color:#22c55e}
.nono-over-title.mgp-lose{color:#ef4444}
.nono-over-reason{margin:0;color:var(--mut);font-size:.9rem;line-height:1.4}
.nono-over-hint{margin:0;color:var(--mut);font-size:.8rem}
`;


export const META = {
    id: "nonogram",
    name: "Nonogram",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Fill cells from the number clues to reveal the hidden picture.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><text x="4" y="9" font-size="9" font-family="inherit" text-anchor="start" fill="currentColor" stroke="none">3 1</text><rect x="4" y="14" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="14" y="14" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="24" y="14" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="34" y="14" width="9" height="9" rx="1.5"/><rect x="4" y="24" width="9" height="9" rx="1.5"/><rect x="14" y="24" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="24" y="24" width="9" height="9" rx="1.5"/><rect x="34" y="24" width="9" height="9" rx="1.5"/><rect x="4" y="34" width="9" height="9" rx="1.5"/><rect x="14" y="34" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="24" y="34" width="9" height="9" rx="1.5" fill="currentColor" stroke="none"/><rect x="34" y="34" width="9" height="9" rx="1.5"/></svg>',
    bg: ["#ffedd5", "#fed7aa"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"nonogram"), GAME_CSS);
    const { onExit = () => { } , category = META.category} = context;
    const NS = "http://www.w3.org/2000/svg";
    const $ = (s, r) => (r || root).querySelector(s);
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };
    const CELL = 34; // svg units per grid cell
    const MAX_MISTAKES = 5;
    const HELP_KEY = "nonogramHelpSeen";

    const icon = (name) => iconSVG(name, { size: 14 });  const kitUI = createGameShell(root, {
    prefix: "nono",
    boardClass: "nono-board",
    category: context.category || META.category,
    hud: { keys: { level: "level", time: "time" }, },
    info: [
    { raw: "<span class=\"nono-chip gui-chip\" data-hud=\"size\">SIZE 5×5</span>" },
    { raw: "<span class=\"nono-chip gui-chip\" data-hud=\"filled\">FILLED 0</span>" },
    { raw: "<span class=\"nono-chip gui-chip\">MISTAKES <b data-hud=\"mis\">0/5</b></span>" },
    { raw: "<span class=\"nono-chip gui-chip\" data-hud=\"status\">READY</span>" }
    ],
    controls: [
    { label: "X mode: off", attrs: "type=\"button\" data-xmode=\"\" data-xlabel=\"\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"nono-wrap\">\r\n      <svg id=\"nonogram-svg\" viewBox=\"0 0 240 240\" role=\"img\" aria-label=\"Nonogram board\">\r\n        <g class=\"nono-clues\"></g>\r\n        <g class=\"nono-cells\"></g>\r\n        <g class=\"nono-fx\"></g>\r\n      </svg>\r\n    </div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Desktop", items: ["Click a cell to fill it; right-click to mark it empty (X).","Arrow keys move the cursor; <span class=\"gui-kbd\">Space</span> / <span class=\"gui-kbd\">Enter</span> acts on it.","<span class=\"gui-kbd\">X</span> toggles X mode, <span class=\"gui-kbd\">R</span> restarts.","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">Esc</span> close."], paragraphs: [] },
      { title: "Mobile", items: ["Tap a cell to fill it; turn on X mode to tap empty marks.","The X-mode, Cheats and Pause buttons sit in the top bar."], paragraphs: [] },
      { title: "Rules", items: ["Each clue is the length of an unbroken run of filled cells in that row or column, in order.","A clue dims when that line already matches it exactly.","Five wrong fills end the run; the hidden picture is revealed faintly.","Finish the picture to unlock the next, larger board."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "cell", label: "Reveal one correct cell" },
      { key: "cheat", value: "row", label: "Complete one row" },
      { key: "cheat", value: "solve", label: "Solve the picture" },
      { key: "cheat", value: "mistakes", label: "Clear mistakes" },
      { key: "cheat", value: "time", label: "Reset the clock" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      over: {
        title: "Game Over",
        body: '<div class="nono-over"><p class="nono-over-title" data-ov="title">Picture complete</p><p class="nono-over-reason" data-ov="reason">...</p><p class="nono-over-hint">Press R to restart or Esc to close</p></div>',
        actions: [
          { label: "Play again", attrs: 'type="button" data-act="again"' },
          { label: "Next level", variant: "primary", attrs: 'type="button" data-act="next" data-next=""' }
        ]
      }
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("nono-btn-label"));


    const svg = $("#nonogram-svg");
    const gClues = $(".nono-clues");
    const gCells = $(".nono-cells");
    const gFx = $(".nono-fx");
    const xBtn = $("[data-xmode]");
    const xLabel = $("[data-xlabel]");
    const pBtn = $("[data-pause]");
    const pIcon = $('[data-pause-icon]');
    const hud = {
        level: $('[data-hud="level"]'),
        size: $('[data-hud="size"]'),
        filled: $('[data-hud="filled"]'),
        mis: $('[data-hud="mis"]'),
        time: $('[data-hud="time"]'),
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

    /* ---------- pure rules (unchanged) ---------- */
    /* run-length encoder: line is an array where 1 = filled, anything
       else counts as empty. Returns the clue, e.g. [1,2]; [] when empty. */
    function cluesFrom(line) {
        const out = [];
        let run = 0;
        for (let i = 0; i < line.length; i++) {
            if (line[i] === 1) run++;
            else if (run > 0) {
                out.push(run);
                run = 0;
            }
        }
        if (run > 0) out.push(run);
        return out;
    }

    /* true when the filled pattern of line has exactly the given runs */
    function matchesClue(line, clues) {
        const a = cluesFrom(line);
        const b = clues || [];
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++)
            if (a[i] !== b[i]) return false;
        return true;
    }

    /* random solution: ~55% density with horizontal mirror symmetry */
    function genSolution(w, h) {
        for (; ;) {
            const half = Math.ceil(w / 2);
            const sol = [];
            let filled = 0;
            for (let y = 0; y < h; y++) {
                const row = new Array(w).fill(0);
                for (let x = 0; x < half; x++) {
                    const v = Math.random() < 0.55 ? 1 : 0;
                    row[x] = v;
                    row[w - 1 - x] = v;
                }
                for (let x = 0; x < w; x++) filled += row[x];
                sol.push(row);
            }
            if (filled >= w * h * 0.2 && filled <= w * h * 0.9) return sol;
        }
    }

    /* clue sets for a full solution: { rows: [[..]..], cols: [[..]..] } */
    function cluesOf(solution) {
        const h = solution.length,
            w = solution[0].length;
        const rows = solution.map((r) => cluesFrom(r));
        const cols = [];
        for (let x = 0; x < w; x++) {
            const col = [];
            for (let y = 0; y < h; y++) col.push(solution[y][x]);
            cols.push(cluesFrom(col));
        }
        return { rows, cols };
    }

    /* ---------- state ---------- */
    let level = 1,
        w = 5,
        h = 5;
    let sol = [],
        rowsClues = [],
        colsClues = [];
    let marks = []; // 0 empty, 1 filled, 2 X
    let mistakes = 0,
        xmode = false;
    let started = true,
        over = false,
        overShown = false,
        won = false;
    let destroyed = false,
        paused = false,
        cheatsOpen = false,
        helpOpen = false;
    let timeSec = 0,
        timerOn = false,
        timerId = null,
        clockBase = 0,
        pauseStart = 0,
        pauseOffset = 0;
    let cursor = { x: 0, y: 0 };
    /* layout metrics */
    let clueFont = 14,
        stepX = 17,
        stepY = 18,
        gridX = 60,
        gridY = 60;

    /* ---------- pause-aware timers ---------- */
    const clockNow = () => Date.now() - pauseOffset;
    const timers = new Map();
    let timerSeq = 0;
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
        if (timerOn || over || paused || blocked()) return;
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
        render();
    }

    /* ---------- level setup ---------- */
    function sizeFor(lv) {
        if (lv <= 2) return [5, 5];
        if (lv <= 4) return [7, 7];
        return [9, 7];
    }

    function layout() {
        clueFont = w <= 5 ? 14 : w <= 7 ? 13 : 12; // shrink font on big levels
        stepX = clueFont + 3;
        stepY = clueFont + 4;
        let maxRow = 1,
            maxCol = 1;
        for (let i = 0; i < rowsClues.length; i++)
            maxRow = Math.max(maxRow, rowsClues[i].length);
        for (let i = 0; i < colsClues.length; i++)
            maxCol = Math.max(maxCol, colsClues[i].length);
        gridX = maxRow * stepX + 12;
        gridY = maxCol * stepY + 10;
        svg.setAttribute(
            "viewBox",
            "0 0 " + (gridX + w * CELL) + " " + (gridY + h * CELL),
        );
    }

    function newLevel(lv) {
        clearTimers();
        stopTimer();
        level = lv;
        over = false;
        overShown = false;
        won = false;
        const sz = sizeFor(lv);
        w = sz[0];
        h = sz[1];
        sol = genSolution(w, h);
        const cl = cluesOf(sol);
        rowsClues = cl.rows;
        colsClues = cl.cols;
        resetMarks();
        cursor = { x: 0, y: 0 };
        layout();
        render();
        updateHud();
    }

    /* restart the CURRENT puzzle from scratch */
    function restartPuzzle() {
        if (paused) setPaused(false);
        helpOpen = false;
        cheatsOpen = false;
        clearTimers();
        stopTimer();
        resetMarks();
        over = false;
        overShown = false;
        won = false;
        started = true;
        render();
        updateHud();
    }

    function resetMarks() {
        mistakes = 0;
        timeSec = 0;
        clockBase = clockNow();
        marks = [];
        for (let y = 0; y < h; y++) marks.push(new Array(w).fill(0));
    }

    /* ---------- rendering ---------- */
    function render() {
        gClues.innerHTML = "";
        gCells.innerHTML = "";
        gFx.innerHTML = "";
        /* row clues (left, right-aligned toward the grid) */
        for (let y = 0; y < h; y++) {
            const clues = rowsClues[y];
            const list = clues.length ? clues : [0];
            const dim = matchesClue(marks[y], clues);
            const len = list.length;
            for (let k = 0; k < len; k++) {
                const tx = gridX - 10 - (len - k) * stepX + stepX / 2;
                const ty = gridY + y * CELL + CELL / 2 + clueFont * 0.36;
                const t = mk(
                    "text",
                    {
                        x: tx,
                        y: ty,
                        "text-anchor": "middle",
                        "font-family": "inherit",
                        "font-size": clueFont,
                        class: "nono-clue" + (dim ? " nono-dim" : ""),
                    },
                    gClues,
                );
                t.textContent = String(list[k]);
            }
        }
        /* column clues (top, stacked toward the grid) */
        for (let x = 0; x < w; x++) {
            const clues = colsClues[x];
            const list = clues.length ? clues : [0];
            const col = [];
            for (let y = 0; y < h; y++) col.push(marks[y][x] === 1 ? 1 : 0);
            const dim = matchesClue(col, clues);
            const len = list.length;
            for (let j = 0; j < len; j++) {
                const ty = gridY - 8 - (len - j) * stepY + stepY / 2;
                const tx = gridX + x * CELL + CELL / 2;
                const t = mk(
                    "text",
                    {
                        x: tx,
                        y: ty + clueFont * 0.36,
                        "text-anchor": "middle",
                        "font-family": "inherit",
                        "font-size": clueFont,
                        class: "nono-clue" + (dim ? " nono-dim" : ""),
                    },
                    gClues,
                );
                t.textContent = String(list[j]);
            }
        }
        /* cells */
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const px = gridX + x * CELL,
                    py = gridY + y * CELL;
                const g = mk("g", {}, gCells);
                const rect = mk(
                    "rect",
                    {
                        x: px + 1,
                        y: py + 1,
                        width: CELL - 2,
                        height: CELL - 2,
                        rx: "4",
                        "data-x": x,
                        "data-y": y,
                    },
                    g,
                );
                if (over) {
                    // end game: tint the picture (ghosted on a loss)
                    if (sol[y][x] === 1) {
                        rect.setAttribute(
                            "class",
                            "nono-cell nono-tint" + (won ? "" : " nono-ghost"),
                        );
                    } else {
                        rect.setAttribute("class", "nono-cell nono-empty");
                    }
                    continue;
                }
                const m = marks[y][x];
                if (m === 1) {
                    rect.setAttribute("class", "nono-cell nono-fill");
                } else {
                    rect.setAttribute("class", "nono-cell nono-empty");
                    if (m === 2) {
                        mk(
                            "line",
                            {
                                x1: px + 10,
                                y1: py + 10,
                                x2: px + CELL - 10,
                                y2: py + CELL - 10,
                                class: "nono-x",
                            },
                            g,
                        );
                        mk(
                            "line",
                            {
                                x1: px + CELL - 10,
                                y1: py + 10,
                                x2: px + 10,
                                y2: py + CELL - 10,
                                class: "nono-x",
                            },
                            g,
                        );
                    }
                }
            }
        }
        if (!over && !blocked()) {
            mk(
                "rect",
                {
                    x: gridX + cursor.x * CELL + 1,
                    y: gridY + cursor.y * CELL + 1,
                    width: CELL - 2,
                    height: CELL - 2,
                    rx: "4",
                    class: "nono-cursor",
                },
                gFx,
            );
        }
        /* overlays suppress each other; first-run help matches cheats/pause */
        ov.over.hidden = !overShown || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const pLabel = pBtn.querySelector(".nono-btn-label");
        if (pLabel) pLabel.textContent = paused ? "Resume" : "Pause";
        pBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (pIcon) pIcon.innerHTML = icon(paused ? "play" : "pause");
    }

    function filledCount() {
        let n = 0;
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) if (marks[y][x] === 1) n++;
        return n;
    }

    function updateHud() {
        hud.level.textContent = String(level);
        hud.size.textContent = "SIZE " + w + "×" + h;
        hud.filled.textContent = "FILLED " + filledCount() + "/" + w * h;
        hud.mis.textContent = mistakes + "/" + MAX_MISTAKES;
        hud.time.textContent = fmt(timeSec);
        hud.status.textContent = over
            ? won ? "WIN" : "LOSE"
            : paused ? "PAUSED"
                : blocked() ? "GUIDE"
                    : timerOn ? "PLAYING" : "READY";
    }

    function checkWin() {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (sol[y][x] === 1 && marks[y][x] !== 1) return false;
                if (sol[y][x] === 0 && marks[y][x] === 1) return false;
            }
        }
        return true;
    }

    /* ---------- game flow ---------- */
    function afterChange() {
        if (checkWin()) {
            over = true;
            won = true;
            stopTimer();
            render();
            updateHud();
            later(showOver, 650);
            return;
        }
        render();
        updateHud();
    }

    function wrongFill(x, y) {
        mistakes++;
        marks[y][x] = 2; // rejected fill: flash red, then auto-marked empty
        if (mistakes >= MAX_MISTAKES) {
            over = true;
            won = false;
            stopTimer();
        }
        render();
        addFlash(x, y);
        updateHud();
        if (over) later(showOver, 1000);
    }

    function addFlash(x, y) {
        const r = mk(
            "rect",
            {
                x: gridX + x * CELL + 1,
                y: gridY + y * CELL + 1,
                width: CELL - 2,
                height: CELL - 2,
                rx: "4",
                class: "nono-err",
            },
            gFx,
        );
        later(() => {
            if (r.parentNode) r.parentNode.removeChild(r);
        }, 550);
    }

    function showOver() {
        if (!over) return;
        ovTitle.classList.remove("mgp-win", "mgp-lose");
        if (won) {
            ovTitle.textContent = "Picture complete";
            ovTitle.classList.add("mgp-win");
            ovReason.textContent =
                "Level " +
                level +
                " solved in " +
                fmt(timeSec) +
                " with " +
                mistakes +
                " mistake" +
                (mistakes === 1 ? "" : "s") +
                ".";
        } else {
            ovTitle.textContent = "Too many mistakes";
            ovTitle.classList.add("mgp-lose");
            ovReason.textContent =
                "Five cells were filled that do not belong to the picture. The hidden picture is shown faintly behind the board.";
        }
        const againBtn = $('[data-act="again"]');
        const nextBtn = $("[data-next]");
        if (againBtn) againBtn.textContent = won ? "Play again" : "Try again";
        if (nextBtn) nextBtn.hidden = !won;
        overShown = true;
        render();
        updateHud();
    }

    /* ---------- input ---------- */
    function cellFill(x, y) {
        // left click / tap in fill mode
        if (destroyed || !started || over || blocked()) return;
        ensureTimer();
        const m = marks[y][x];
        if (m === 1 || m === 2) {
            // clear a fill or an X back to empty
            marks[y][x] = 0;
            afterChange();
            return;
        }
        if (sol[y][x] === 1) {
            marks[y][x] = 1;
            afterChange();
        } else {
            wrongFill(x, y);
        }
    }

    function cellX(x, y) {
        // X mode click or right click
        if (destroyed || !started || over || blocked()) return;
        ensureTimer();
        const m = marks[y][x];
        marks[y][x] = m === 2 ? 0 : m === 1 ? 0 : 2;
        afterChange();
    }

    function toggleXMode() {
        xmode = !xmode;
        xLabel.textContent = xmode ? "X mode: on" : "X mode: off";
        xBtn.classList.toggle("nono-on", xmode);
        xBtn.setAttribute("aria-label", xLabel.textContent);
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
        updateHud();
    }

    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
        updateHud();
    }

    function applyCheat(kind) {
        if (!over && !paused) {
            if (kind === "cell") {
                outer: for (let y = 0; y < h; y++)
                    for (let x = 0; x < w; x++)
                        if (sol[y][x] === 1 && marks[y][x] !== 1) {
                            marks[y][x] = 1;
                            break outer;
                        }
                afterChange();
            } else if (kind === "row") {
                let picked = -1;
                for (let y = 0; y < h && picked < 0; y++)
                    for (let x = 0; x < w; x++)
                        if (sol[y][x] === 1 && marks[y][x] !== 1) {
                            picked = y;
                            break;
                        }
                if (picked >= 0) {
                    for (let x = 0; x < w; x++)
                        marks[picked][x] = sol[picked][x] === 1 ? 1 : 2;
                    afterChange();
                }
            } else if (kind === "solve") {
                for (let y = 0; y < h; y++)
                    for (let x = 0; x < w; x++) marks[y][x] = sol[y][x];
                afterChange();
            } else if (kind === "mistakes") {
                mistakes = 0;
                updateHud();
            } else if (kind === "time") {
                timeSec = 0;
                clockBase = clockNow();
                updateHud();
            }
        }
        cheatsOpen = false;
        render();
        updateHud();
    }

    /* ---------- events ---------- */
    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; render(); updateHud(); return; }
        if (t.closest("[data-cheat]")) { applyCheat(t.closest("[data-cheat]").dataset.cheat); return; }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            return;
        }
        if (t.closest("[data-act=\"resume\"]")) { setPaused(false); return; }
        if (t.closest("[data-restart]")) { restartPuzzle(); return; }
        if (t.closest("[data-act=\"again\"]")) { restartPuzzle(); return; }
        if (t.closest("[data-next]")) { newLevel(level + 1); render(); updateHud(); return; }
        if (t.closest("[data-xmode]")) { toggleXMode(); return; }
        if (blocked() || over || !started) return;
        const cell = t.closest("[data-x]");
        if (cell && gCells.contains(cell)) {
            const x = Number(cell.dataset.x),
                y = Number(cell.dataset.y);
            cursor = { x, y };
            if (xmode) cellX(x, y);
            else cellFill(x, y);
        }
    }

    function handleContext(e) {
        e.preventDefault();
        if (destroyed || blocked() || over || !started) return;
        const t = e.target;
        if (t && t.dataset && t.dataset.x !== undefined) {
            const x = Number(t.dataset.x),
                y = Number(t.dataset.y);
            cursor = { x, y };
            cellX(x, y);
        }
    }

    function handleKey(e) {
        if (destroyed) return;
        const t = e.target;
        if (t && t.closest && t.closest("input,textarea,select,[contenteditable=true]")) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") {
            if (!helpOpen) toggleCheats();
            e.preventDefault(); return;
        }
        if (c === "KeyP") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            e.preventDefault(); return;
        }
        if (c === "KeyR") { restartPuzzle(); e.preventDefault(); return; }
        if (c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault(); return;
        }
        if (blocked() || over || !started) {
            if (c === "Enter" || c === "Space" || e.key === " ") {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (paused) setPaused(false);
                else if (over) restartPuzzle();
                e.preventDefault();
            }
            return;
        }
        let nx = cursor.x,
            ny = cursor.y;
        if (c === "ArrowLeft") nx = Math.max(0, nx - 1);
        else if (c === "ArrowRight") nx = Math.min(w - 1, nx + 1);
        else if (c === "ArrowUp") ny = Math.max(0, ny - 1);
        else if (c === "ArrowDown") ny = Math.min(h - 1, ny + 1);
        else if (c === "Space" || c === "Enter" || e.key === " ") {
            if (xmode) cellX(cursor.x, cursor.y);
            else cellFill(cursor.x, cursor.y);
            e.preventDefault();
            return;
        } else if (c === "KeyX") { toggleXMode(); e.preventDefault(); return; }
        else return;
        cursor = { x: nx, y: ny };
        render();
        e.preventDefault();
    }

    root.addEventListener("click", handleClick);
    gCells.addEventListener("contextmenu", handleContext);
    document.addEventListener("keydown", handleKey);

    /* ---------- show How to play first on every enter ---------- */
    helpOpen = true;

    /* ---------- boot ---------- */
    newLevel(1);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"nonogram"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            gCells.removeEventListener("contextmenu", handleContext);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            stopTimer();
        },
        _test: {
            cluesFrom, // (line) -> run lengths, e.g. [1,2], [] when empty
            matchesClue, // (line, clues) -> bool (exact run-length match)
            genSolution, // (w, h) -> 2D 0/1 solution, ~55% density, mirrored
            cluesOf, // (solution) -> { rows: [...], cols: [...] }
        },
    };
}
