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
    desc: "Slide tiles into the gap and order the board, classic 15-puzzle.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="14" height="14" rx="3"/><rect x="17" y="2" width="14" height="14" rx="3"/><rect x="32" y="2" width="14" height="14" rx="3"/><rect x="2" y="17" width="14" height="14" rx="3"/><rect x="17" y="17" width="14" height="14" rx="3"/><rect x="32" y="17" width="14" height="14" rx="3"/><rect x="2" y="32" width="14" height="14" rx="3"/><rect x="17" y="32" width="14" height="14" rx="3"/><g font-size="9" text-anchor="middle" font-family="inherit" fill="currentColor" stroke="none"><text x="9" y="12.5">1</text><text x="24" y="12.5">2</text><text x="39" y="12.5">3</text><text x="9" y="27.5">4</text><text x="24" y="27.5">5</text><text x="39" y="27.5">6</text><text x="9" y="42.5">7</text><text x="24" y="42.5">8</text></g></svg>',
    bg: ["#ede9fe", "#c4b5fd"],
};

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
    const SIZES = [3, 4, 5];
    const U = 36; // svg units per tile

    /* ---------- pure rules (exposed via _test) ---------- */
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

    /* ---------- state ---------- */
    let destroyed = false;
    let paused = false,
        cheatsOpen = false,
        helpOpen = false;
    let sizeIdx = 0;
    let cols = 3,
        rows = 3;
    let tiles = solvedTiles(3, 3);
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
    hud: { keys: { time: "time", moves: "moves" }, },
    info: [
    { raw: "<span class=\"slp-chip gui-chip\" data-hud=\"size\">SIZE 3×3</span>" },
    { raw: "<span class=\"slp-chip gui-chip\" data-hud=\"status\">READY</span>" }
    ],
    controls: [
    { label: "3×3", attrs: "type=\"button\" data-size=\"\" data-size-label=\"\"" }
    ],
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
      { title: "Desktop", items: ["Click a tile next to the gap to slide it.","Arrow keys slide the tile below / above / beside the gap.","<span class=\"gui-kbd\">S</span> changes board size, <span class=\"gui-kbd\">R</span> restarts.","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">Esc</span> close."], paragraphs: [] },
      { title: "Mobile", items: ["Tap a tile or use the on-screen arrow pad.","Size, Cheats and Pause sit in the top bar."], paragraphs: [] },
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
      { key: "cheat", value: "shuffle", label: "New shuffle" },
      { key: "cheat", value: "time", label: "Reset the clock" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    over: {
      title: "<span data-ov=\"title\">You win</span>",
      body: "<div ></div> <div class=\"slp-body\"><p data-ov=\"reason\">...</p></div> <div > <span >R restarts · Esc closes</span> <button class=\"gui-btn gui-primary\" type=\"button\" data-act=\"again\">Play again</button> </div>",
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
    const sizeBtn = $("[data-size]");
    const sizeLabel = $("[data-size-label]");
    const pBtn = $("[data-pause]");
    const pIcon = $(".slp-picon");
    const hud = {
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
        hud.moves.textContent = String(moves);
        hud.time.textContent = fmt(timeSec);
        hud.size.textContent = "SIZE " + cols + "×" + rows;
        sizeLabel.textContent = cols + "×" + rows;
        sizeBtn.setAttribute("aria-label", "Board size: " + cols + " by " + rows);
        hud.status.textContent = over ? "WIN" : paused ? "PAUSED" : moves > 0 ? "PLAYING" : "READY";
    }

    function syncUI() {
        /* overlays suppress each other; first-run help matches cheats/pause */
        ov.over.hidden = !overShown || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const label = pBtn.querySelector(".slp-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (pIcon) pIcon.innerHTML = icon(paused ? "play" : "pause");
        $("[data-cheats]").classList.toggle("on", cheatsOpen);
        hud.size.textContent = "SIZE " + cols + "×" + rows;
        sizeLabel.textContent = cols + "×" + rows;
        hud.status.textContent = over ? "WIN" : paused ? "PAUSED" : moves > 0 ? "PLAYING" : "READY";
    }

    /* ---------- game flow ---------- */
    function newGame() {
        clearTimers();
        if (paused) {
            pauseOffset += Date.now() - pauseStart;
            paused = false;
        }
        stopTimer();
        cols = rows = SIZES[sizeIdx];
        const sh = genShuffle(cols, rows);
        tiles = sh.tiles;
        moves = 0;
        timeSec = 0;
        over = false;
        overShown = false;
        buildBoard();
        updateHud();
        syncUI();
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

    function winGame() {
        over = true;
        stopTimer();
        updateHud();
        later(() => {
            if (destroyed || !over) return;
            ovTitle.classList.remove("mgp-win", "mgp-lose");
            ovTitle.textContent = "You win";
            ovTitle.classList.add("mgp-win");
            ovReason.textContent =
                "Solved the " + cols + "x" + rows + " board in " + moves +
                " moves and " + fmt(timeSec) + ".";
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
                newGame();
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
        if (hit("[data-size]")) {
            sizeIdx = (sizeIdx + 1) % SIZES.length;
            newGame();
            return;
        }
        if (hit("[data-help]")) { toggleHelp(); return; }
        if (hit("[data-help-close]")) { toggleHelp(false); return; }
        if (hit("[data-exit]")) { onExit(); return; }
        if (hit("[data-cheats]")) { toggleCheats(); return; }
        if (hit("[data-cheat-close]")) { cheatsOpen = false; syncUI(); return; }
        const cheat = hit("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        if (hit("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused(!paused);
            return;
        }
        if (hit('[data-act="resume"]')) { setPaused(false); return; }
        if (hit("[data-restart]") || hit('[data-act="again"]')) { newGame(); return; }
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
        if (c === "KeyS") { sizeIdx = (sizeIdx + 1) % SIZES.length; newGame(); e.preventDefault(); return; }
        if (c === "KeyR") { newGame(); e.preventDefault(); return; }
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
            if (c === "Enter" || c === "Space" || e.key === " ") { newGame(); e.preventDefault(); }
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
        },
    };
}
