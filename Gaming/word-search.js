/* ==== GAME: word-search.js ==== */
/*
  - File ini mengikuti template game baru (META + mount).
  - id harus sama dengan nama file tanpa .js  ->  "word-search"
  - Setelah menambah/mengubah file ini, jalankan:
      node tools/build-games-manifest.mjs
*/

export const META = {
    id: "word-search",
    name: "Word Search",
    category: "words",
    catLabel: "Word",
    desc: "Find six hidden words before your rival. Drag, tap, or use the keyboard — wrong guesses pass the turn, two misses unlock a hint.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="34" height="34" rx="4"/><path d="M7 15.5h34M7 24h34M7 32.5h34M15.5 7v34M24 7v34M32.5 7v34"/><rect x="9.5" y="19.8" width="29" height="8.4" rx="4.2" fill="#4f46e5" stroke="none" opacity=".85"/></svg>',
    bg: ["#eef2ff", "#c7d2fe"],
    bestKey: "wordSearchBestTime",
};

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

/* ============================================================
   PURE LOGIC — seeded, deterministik, bisa dites (export _test)
   ============================================================ */
const SIZE = 10;
const WORD_COUNT = 6;
const POOL = [
    "MONKEY", "PENCIL", "SAILOR", "WIZARD", "TREASURE", "VOLCANO",
    "BUTTER", "PILLOW", "CACTUS", "DINNER", "GOLDEN", "MARBLE",
];
const DIRS = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
];

function rng(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function genPuzzle(seed, attempts = 90) {
    const rnd = rng(seed);
    const grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(""));
    const placed = [];
    for (const w of shuffle(POOL, rnd)) {
        if (placed.length >= WORD_COUNT) break;
        let done = null;
        for (let att = 0; att < attempts && !done; att++) {
            const d = DIRS[Math.floor(rnd() * DIRS.length)];
            const r0 = Math.floor(rnd() * SIZE);
            const c0 = Math.floor(rnd() * SIZE);
            const r1 = r0 + d[0] * (w.length - 1);
            const c1 = c0 + d[1] * (w.length - 1);
            if (r1 < 0 || r1 >= SIZE || c1 < 0 || c1 >= SIZE) continue;
            let ok = true;
            const cells = [];
            for (let i = 0; i < w.length; i++) {
                const r = r0 + d[0] * i, c = c0 + d[1] * i;
                if (grid[r][c] && grid[r][c] !== w[i]) { ok = false; break; }
                cells.push([r, c]);
            }
            if (ok) done = cells;
        }
        if (done) {
            done.forEach((rc, i) => { grid[rc[0]][rc[1]] = w[i]; });
            placed.push({ word: w, cells: done });
        }
    }
    const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
            if (!grid[r][c]) grid[r][c] = AZ[Math.floor(rnd() * 26)];
    return { grid, placed };
}
/* Validasi: semua 6 kata benar-benar terbaca lurus di grid */
function verifyPuzzle(p) {
    if (!p || p.placed.length !== WORD_COUNT) return false;
    for (const { word, cells } of p.placed) {
        if (cells.length !== word.length) return false;
        const a = cells[0], b = cells[cells.length - 1];
        const line = lineCells(a[0], a[1], b[0], b[1]);
        if (!line || line.length !== cells.length) return false;
        for (let i = 0; i < cells.length; i++) {
            if (line[i][0] !== cells[i][0] || line[i][1] !== cells[i][1]) return false;
            if (p.grid[cells[i][0]][cells[i][1]] !== word[i]) return false;
        }
    }
    return true;
}
/* Random level generator yang DIJAMIN bisa diselesaikan.
   Deterministik dari seed -> host & guest menghasilkan grid identik. */
function genSolvable(seed) {
    let s = seed >>> 0;
    for (let i = 0; i < 256; i++) {
        const p = genPuzzle(s);
        if (verifyPuzzle(p)) return p;
        s = (s + 0x9e3779b9) >>> 0;
    }
    for (let i = 0; i < 64; i++) {
        const p = genPuzzle(s, 500);
        if (verifyPuzzle(p)) return p;
        s = (s + 0x9e3779b9) >>> 0;
    }
    throw new Error("word-search: could not generate a solvable puzzle");
}
function lineCells(r1, c1, r2, c2) {
    const lr = Math.abs(r2 - r1), lc = Math.abs(c2 - c1);
    if (lr === 0 && lc === 0) return null;
    if (lr !== 0 && lc !== 0 && lr !== lc) return null;
    const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
    const n = Math.max(lr, lc) + 1;
    const cells = [];
    for (let i = 0; i < n; i++) cells.push([r1 + dr * i, c1 + dc * i]);
    return cells;
}
function matchLine(grid, r1, c1, r2, c2, placed) {
    const cells = lineCells(r1, c1, r2, c2);
    if (!cells) return null;
    const s = cells.map((rc) => grid[rc[0]][rc[1]]).join("");
    const rev = s.split("").reverse().join("");
    for (const p of placed) {
        if (p.found) continue;
        if (p.word === s || p.word === rev) return { word: p.word, cells };
    }
    return null;
}

export const _test = {
    SIZE, WORD_COUNT, POOL, DIRS,
    rng, shuffle, genPuzzle, genSolvable, verifyPuzzle, lineCells, matchLine,
};

/* ============================================================
   MOUNT
   ============================================================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;

    /* ---------- state & locals ---------- */
    let state = null;            // canonical, serializable (tanpa null -> aman RTDB)
    let puzzle = null;           // cache grid lokal, dibangun dari state.seed
    let gridSeed = -1;
    let anchor = null, cur = null, cursor = [0, 0];
    let dragging = false, dragMode = "fresh";
    let helpOpen = false, cheatOpen = false, paused = false;
    const cheats = { reveal: false, lazy: false };
    let tickTimer = null, padRepeat = null;
    let botTimer = null, flashTimer = null, noteTimer = null;
    let activeFlash = null, localNote = "", seenMoveTs = 0, recordNote = "";
    const offs = [];
    let best = null;
    try {
        const v = parseInt(localStorage.getItem(META.bestKey), 10);
        if (Number.isFinite(v) && v >= 0) best = v;
    } catch (_) { }

    /* First-run internal guide (global how-to is disabled for this game). */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("wordSearchHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("wordSearchHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* Virtual clock: help / cheats / pause freeze every Date.now()-based
       anchor and pending timer. On resume the frozen span is subtracted, so
       the clock, hint pulses and the bot never jump forward. Online rounds
       are never frozen, keeping cross-client timestamps comparable. */
    let frozenAtReal = 0, pauseShift = 0;
    let timers = [], timerTick = null;
    const now = () => (frozenAtReal || Date.now()) - pauseShift;
    const frozen = () => !online && (paused || helpOpen || cheatOpen);
    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const t = now();
            const due = timers.filter((x) => x.due <= t);
            timers = timers.filter((x) => x.due > t);
            due.forEach((x) => x.fn());
            ensureTimer();
        }, Math.max(0, next - now()));
    }
    function later(fn, ms) {
        const t = { fn, due: now() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    }
    function cancelLater(t) {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function clearTimers() {
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
        timers = [];
        botTimer = flashTimer = noteTimer = null;
    }
    function freezeClock() {
        if (frozenAtReal) return;
        frozenAtReal = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function thawClock() {
        if (!frozenAtReal) return;
        pauseShift += Date.now() - frozenAtReal;
        frozenAtReal = 0;
        ensureTimer();
    }
    const syncFreeze = () => { if (frozen()) freezeClock(); else thawClock(); };

    const clamp = (n) => Math.max(0, Math.min(SIZE - 1, n));
    const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    const key = (r, c) => r + "," + c;

    /* Random posisi duduk (multiplayer): host bisa jadi P1 atau P2.
       Disimpan di state agar host & guest melihat hasil yang sama. */
    function mySeat() {
        if (!online) return 0;
        if (!state) return room.isHost ? 0 : 1;
        return room.isHost ? state.hostSeat : 1 - state.hostSeat;
    }
    const seatName = (seat) =>
        seat === mySeat() ? (playerName || "You") : (online ? "Opponent" : "Bot");
    const isMyTurn = () => !!state && state.phase === "play" && state.turn === mySeat();

    /* Random giliran pertama (starter) + random seed level */
    function freshState(phase) {
        const starter = Math.random() < 0.5 ? 0 : 1;
        return {
            v: 1,
            seed: (Math.random() * 0x7fffffff) | 0,
            hostSeat: online ? (Math.random() < 0.5 ? 0 : 1) : 0,
            phase,                       // 'intro' | 'play' | 'over'
            starter, turn: starter,
            foundBy: Array(WORD_COUNT).fill(-1),   // -1 belum, 0/1 pemilik kata
            misses: [0, 0],
            hints: [],                   // {word, r, c, ts}
            moves: 0,
            lastMove: { ts: 0, actor: -1, ok: false, word: "", cells: [], pass: false },
            startAt: phase === "play" ? now() : 0,
            endAt: 0,
            winner: -2,                  // -2 belum, -1 seri, 0/1 pemenang
        };
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wse",
      category: context.category || META.category,
      hud: { hiddenChips: ["level", "score", "time"] },
      info: [
        { raw: '<span class="gui-chip"><i class="wse-dot"></i><b data-status>Ready</b></span>' },
        { raw: '<span class="gui-chip">FOUND <b data-found>0/6</b></span>' },
        { raw: '<span class="gui-chip">TIME <b data-time>0:00</b></span>' },
        { raw: '<span class="gui-chip" data-turnchip>Ready</span>' },
        { raw: '<span class="gui-chip wse-chip" data-hud="pchip0"><i class="wse-dot" style="background:#4f46e5"></i><span data-name0>Player 1</span> · <b data-score0>0</b></span>' },
        { raw: '<span class="gui-chip wse-chip" data-hud="pchip1"><i class="wse-dot" style="background:#d97706"></i><span data-name1>Player 2</span> · <b data-score1>0</b></span>' },
        { raw: '<b class="wse-cheatbadge" data-cheatbadge hidden>CHEATS</b>' },
      ],
      controls: [
        { label: "D-pad", icon: "gamepad2", attrs: ' data-act="pad" aria-label="Toggle D-pad" title="Toggle D-pad (G)" aria-pressed="false"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const main = mk("div", { class: "wse-main" }, board);
          const col = mk("div", { class: "wse-boardcol" }, main);
          mk("div", { class: "wse-grid", "data-grid": "", tabindex: "0", "aria-label": "Word search grid" }, col);
          mk("p", { class: "wse-msg", "data-msg": "", "aria-live": "polite" }, col);
          const side = mk("aside", { class: "wse-side" }, main);
          const words = mk("div", {}, side);
          mk("h3", { text: "Hidden words" }, words);
          mk("ul", { class: "wse-list", "data-list": "" }, words);
          const hints = mk("div", { "data-hintwrap": "", hidden: "" }, side);
          mk("h3", { text: "Hints" }, hints);
          mk("ul", { class: "wse-hints", "data-hints": "" }, hints);
          return {};
        },
      },
      overlays: {
        intro: {
          title: "Word Search",
          headExtra: '<span class="gui-note" data-intro-meta></span>',
          body: '<p>Six words hide in the grid — forwards, backwards, across, down, diagonally. Take turns with your rival; each found word scores a point. Most words wins.</p>' +
            '<ul class="wse-rules"><li>Correct word = 1 point, then the turn passes.</li>' +
            '<li>Wrong line = turn passes. Two misses in a row reveal a hint.</li>' +
            '<li>Arrows / WASD + Enter · drag or click both ends · D-pad below the board.</li></ul>',
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "How to play", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-over-title>Finished</span>',
          body: '<p data-over-sub></p>',
          primary: "Play again", primaryAction: "restart",
          actions: [{ label: "Exit game", attrs: " data-exit" }],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheatsclose",
          paragraphs: ['<p>Casual helpers. Reveal and Lazy bot are local-only; the rest go through normal game actions.</p>'],
          toggles: [
            { key: "cheat", value: "reveal", label: "Reveal hidden words", attrs: ' data-act="cheat-reveal"' },
            { key: "cheat", value: "lazy", label: "Lazy bot (slower & clumsy)", attrs: ' data-act="cheat-lazy"' },
          ],
          cardActions: [
            { key: "act", value: "cheat-hint", label: "Hint now" },
            { key: "act", value: "cheat-find", label: "Auto-find one word" },
            { key: "act", value: "cheat-solve", label: "Solve everything" },
            { key: "act", value: "cheat-skip", label: "Skip bot turn" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "helpclose",
          sections: [
            { title: "Goal", paragraphs: [
              "Find the six hidden words in the 10×10 grid. Words run in straight lines — horizontal, vertical, diagonal — and may read backwards. Each word you lock in scores one point; the highest score when all six are found wins.",
            ] },
            { title: "Turns & hints", paragraphs: [
              "Players alternate turns (the starting player is a coin toss). A correct selection scores and passes the turn. A wrong selection also passes the turn — and after <b>two misses in a row</b>, a hint reveals where one hidden word starts (its first cell pulses amber).",
            ] },
            { title: "Desktop", paragraphs: [
              'Mouse: drag from the first letter to the last, or click the first letter then the last.<br>Keyboard: <span class="gui-kbd">↑</span><span class="gui-kbd">↓</span><span class="gui-kbd">←</span><span class="gui-kbd">→</span> or <span class="gui-kbd">WASD</span> move the cursor · <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> set the start, then the end · <span class="gui-kbd">Esc</span> cancel · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> new game · <span class="gui-kbd">G</span> D-pad · <span class="gui-kbd">?</span> this guide.',
            ] },
            { title: "Mobile", paragraphs: [
              "Drag on the grid, or tap the first letter then the last. Prefer buttons? Toggle the D-pad in the control bar: arrows move the cursor, OK sets start/end, Cancel selection resets.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "helpclose",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const wrap = mk("div", { class: "wse-padwrap" }, padEl);
          const pad = mk("div", { class: "wse-pad", "data-pad": "" }, wrap);
          const dirs = [
            ["arrowUp", "up", "u", "wse-up", "Move up"],
            ["arrowLeft", "left", "l", "wse-left", "Move left"],
            ["arrowRight", "right", "r", "wse-right", "Move right"],
            ["arrowDown", "down", "d", "wse-down", "Move down"],
          ];
          for (const [icon, dir, , cls, label] of dirs) {
            const b = mk("button", { type: "button", class: "wse-padbtn " + cls, "data-dir": dir, "aria-label": label }, pad);
            b.innerHTML = iconSVG(icon, { size: 16 });
          }
          const ok = mk("button", { type: "button", class: "wse-padbtn wse-ok", "data-act": "pad-ok", "aria-label": "Select", text: "OK" }, pad);
          void ok;
          mk("button", { class: "wse-btn wse-padcancel", type: "button", "data-act": "pad-cancel", text: "Cancel selection" }, wrap);
          return {};
        },
      },
    });

    /* UI-kit alias: tombol overlay & kontrol memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (["start", "restart", "resume", "helpclose", "cheatsclose"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const wrapper = ui.app;
    const gridEl = $("[data-grid]");
    const listEl = $("[data-list]");
    const hintsEl = $("[data-hints]");
    const hintWrap = $("[data-hintwrap]");
    const msgEl = $("[data-msg]");
    const statusEl = $("[data-status]");
    const cheatBadge = $("[data-cheatbadge]");
    const foundEl = $("[data-found]");
    const timeEl = $("[data-time]");
    const turnChip = $("[data-turnchip]");
    const bestEl = $('[data-hud="best"]');
    const bestChip = $('[data-chip="best"]');
    const nameEls = [$("[data-name0]"), $("[data-name1]")];
    const scoreEls = [$("[data-score0]"), $("[data-score1]")];
    const ovIntro = $('[data-ov="intro"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheats = $('[data-ov="cheats"]');
    const introMeta = $("[data-intro-meta]");
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const startBtn = $('[data-act="start"]', ovIntro);
    const padCancel = $('[data-act="pad-cancel"]');
    const cheatBtns = {
        reveal: $('[data-cheat="reveal"]'),
        lazy: $('[data-cheat="lazy"]'),
        hint: $('[data-act="cheat-hint"]'),
        find: $('[data-act="cheat-find"]'),
        solve: $('[data-act="cheat-solve"]'),
        skip: $('[data-act="cheat-skip"]'),
    };

    const cellEls = [];
    for (let r = 0; r < SIZE; r++) {
        cellEls.push([]);
        for (let c = 0; c < SIZE; c++) {
            const d = document.createElement("div");
            d.className = "wse-cell";
            d.dataset.cell = "1";
            d.dataset.r = r;
            d.dataset.c = c;
            gridEl.appendChild(d);
            cellEls[r].push(d);
        }
    }

    /* ---------- puzzle cache & helpers ---------- */
    function ensurePuzzle() {
        if (!state) return;
        if (!puzzle || puzzle.seed !== state.seed) {
            puzzle = genSolvable(state.seed);
            puzzle.seed = state.seed;
            gridSeed = -1;
        }
    }
    function placedView() {
        return puzzle.placed.map((p, i) => ({
            word: p.word, cells: p.cells, found: state.foundBy[i] !== -1,
        }));
    }
    function unfoundList() {
        return puzzle.placed
            .map((p, i) => ({ p, i }))
            .filter((x) => state.foundBy[x.i] === -1);
    }
    function scores() {
        const s = [0, 0];
        state.foundBy.forEach((v) => { if (v === 0 || v === 1) s[v]++; });
        return s;
    }
    function elapsed() {
        if (!state || !state.startAt) return 0;
        const end = state.phase === "over" ? state.endAt : now();
        return Math.max(0, Math.floor((end - state.startAt) / 1000));
    }
    function note(text) {
        localNote = text;
        if (noteTimer) cancelLater(noteTimer);
        noteTimer = later(() => { localNote = ""; noteTimer = null; render(); }, 1800);
    }
    function flashCells(cells, cls) {
        if (flashTimer) cancelLater(flashTimer);
        activeFlash = { set: new Set(cells.map((rc) => key(rc[0], rc[1]))), cls };
        flashTimer = later(() => { activeFlash = null; flashTimer = null; render(); }, 700);
    }
    function addHint() {
        const un = unfoundList().filter((x) => !state.hints.some((h) => h.word === x.p.word));
        if (!un.length) return;
        const { p } = un[(Math.random() * un.length) | 0];
        state.hints.push({ word: p.word, r: p.cells[0][0], c: p.cells[0][1], ts: now() });
    }
    function finish() {
        state.phase = "over";
        state.endAt = now();
        const s = scores();
        state.winner = s[0] === s[1] ? -1 : (s[0] > s[1] ? 0 : 1);
        if (!online && state.winner === 0) {
            const t = elapsed();
            if (best == null || t < best) {
                best = t;
                recordNote = " New best!";
                try { localStorage.setItem(META.bestKey, String(t)); } catch (_) { }
            }
        }
    }

    /* ---------- render ---------- */
    function render() {
        if (!state) {
            statusEl.textContent = "Connecting…";
            ovIntro.hidden = helpOpen || cheatOpen || paused;
            introMeta.textContent = "Waiting for room state…";
            startBtn.disabled = true;
            ovOver.hidden = true;
            ovPause.hidden = !paused || helpOpen || cheatOpen;
            ovCheats.hidden = !cheatOpen || helpOpen || paused;
            ovHelp.hidden = !helpOpen;
            syncHudButtons();
            return;
        }
        startBtn.disabled = false;
        ensurePuzzle();

        if (gridSeed !== state.seed) {
            for (let r = 0; r < SIZE; r++)
                for (let c = 0; c < SIZE; c++)
                    cellEls[r][c].textContent = puzzle.grid[r][c];
            gridSeed = state.seed;
        }

        const me = mySeat();
        const myTurn = isMyTurn();
        const owner = {}, reveal = new Set(), hintSet = new Set(), pulseSet = new Set();
        puzzle.placed.forEach((p, i) => {
            const o = state.foundBy[i];
            if (o !== -1) p.cells.forEach((rc) => { owner[key(rc[0], rc[1])] = o; });
            else if (cheats.reveal) p.cells.forEach((rc) => reveal.add(key(rc[0], rc[1])));
        });
        state.hints.forEach((h) => {
            const idx = puzzle.placed.findIndex((p) => p.word === h.word);
            if (idx === -1 || state.foundBy[idx] !== -1) return;
            hintSet.add(key(h.r, h.c));
            if (now() - h.ts < 4000) pulseSet.add(key(h.r, h.c));
        });
        const sel = new Set();
        if (state.phase === "play" && anchor) {
            const line = cur ? lineCells(anchor[0], anchor[1], cur[0], cur[1]) : null;
            (line || [anchor, cur].filter(Boolean)).forEach((rc) => sel.add(key(rc[0], rc[1])));
        }

        for (let r = 0; r < SIZE; r++)
            for (let c = 0; c < SIZE; c++) {
                const k = key(r, c);
                let cls = "wse-cell";
                if (owner[k] !== undefined) cls += owner[k] === 0 ? " wse-f0" : " wse-f1";
                else if (reveal.has(k)) cls += " wse-reveal";
                if (hintSet.has(k)) cls += " wse-hint" + (pulseSet.has(k) ? " wse-hintpulse" : "");
                if (sel.has(k) && owner[k] === undefined) cls += " wse-sel";
                if (activeFlash && activeFlash.set.has(k)) cls += " " + activeFlash.cls;
                if (myTurn && cursor[0] === r && cursor[1] === c) cls += " wse-cur";
                cellEls[r][c].className = cls;
            }

        listEl.innerHTML = puzzle.placed.map((p, i) => {
            const o = state.foundBy[i];
            const dot = o === -1 ? "" :
                '<i class="wse-dot" style="background:' + (o === 0 ? "var(--wse-p0)" : "var(--wse-p1)") + '"></i>';
            const coord = cheats.reveal && o === -1
                ? '<em class="wse-coord">R' + (p.cells[0][0] + 1) + "C" + (p.cells[0][1] + 1) + "</em>" : "";
            return '<li class="wse-item' + (o !== -1 ? " wse-done" : "") + '">' + dot +
                "<span>" + p.word + "</span>" + coord + "</li>";
        }).join("");

        hintWrap.hidden = state.hints.length === 0;
        hintsEl.innerHTML = state.hints.map((h) =>
            '<li class="wse-hintchip"><b>' + h.word + "</b> starts at R" + (h.r + 1) + "·C" + (h.c + 1) + "</li>"
        ).join("");

        const s = scores();
        const found = state.foundBy.filter((v) => v !== -1).length;
        foundEl.textContent = found + "/" + WORD_COUNT;
        timeEl.textContent = fmt(elapsed());
        bestEl.textContent = best == null ? "—" : fmt(best);
        bestChip.hidden = best == null;
        nameEls[0].textContent = seatName(0) + (me === 0 ? " · you" : "");
        nameEls[1].textContent = seatName(1) + (me === 1 ? " · you" : "");
        scoreEls[0].textContent = s[0];
        scoreEls[1].textContent = s[1];

        const turnText = state.phase === "play"
            ? (myTurn ? "Your turn" : seatName(state.turn) + "’s turn")
            : (state.phase === "over" ? "Finished" : "Ready");
        turnChip.textContent = turnText;
        turnChip.classList.toggle("wse-turnme", myTurn);
        statusEl.textContent = state.phase === "play" && !myTurn && !online
            ? "Bot is thinking…" : turnText;
        wrapper.dataset.turn = myTurn ? "me" : (state.phase === "play" ? "other" : "idle");
        cheatBadge.hidden = !(cheats.reveal || cheats.lazy);

        const lm = state.lastMove;
        const lastHint = state.hints[state.hints.length - 1];
        let msg = "";
        if (localNote) msg = localNote;
        else if (lastHint && lastHint.ts > (lm ? lm.ts : 0))
            msg = "Hint unlocked: " + lastHint.word + " starts at R" + (lastHint.r + 1) + "·C" + (lastHint.c + 1) + ".";
        else if (lm && lm.ts > 0) {
            const who = lm.actor === me ? "You" : seatName(lm.actor);
            if (lm.pass) msg = who + " skipped a turn.";
            else if (lm.ok) msg = lm.word === "ALL"
                ? who + " solved everything! (cheat)"
                : who + " found " + lm.word + " ✔";
            else msg = "No word there — turn passes.";
        } else if (state.phase === "play") msg = myTurn ? "Select a word." : "Waiting for " + seatName(state.turn) + "…";
        msgEl.textContent = msg;

        ovIntro.hidden = state.phase !== "intro" || helpOpen || cheatOpen || paused;
        ovOver.hidden = state.phase !== "over" || helpOpen || cheatOpen || paused;
        ovPause.hidden = !paused || helpOpen || cheatOpen;
        ovCheats.hidden = !cheatOpen || helpOpen || paused;
        ovHelp.hidden = !helpOpen;

        if (state.phase === "intro") {
            introMeta.textContent = "Coin toss: " +
                (state.starter === me ? "you start" : seatName(state.starter) + " starts") +
                " · You play as " + (me === 0 ? "Player 1 (indigo)" : "Player 2 (amber)") + ".";
        }
        if (state.phase === "over") {
            overTitle.textContent = state.winner === -1 ? "It’s a draw"
                : state.winner === me ? "You win! 🎉"
                    : seatName(state.winner) + " wins";
            overSub.textContent = "All six words found in " + fmt(elapsed()) + " · " +
                seatName(0) + " " + s[0] + " — " + s[1] + " " + seatName(1) +
                (!online && best != null ? " · Best " + fmt(best) + recordNote : "");
        }

        const setCheatToggle = (b, on) => {
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", on);
        };
        setCheatToggle(cheatBtns.reveal, cheats.reveal);
        setCheatToggle(cheatBtns.lazy, cheats.lazy);
        cheatBtns.lazy.hidden = online;
        cheatBtns.skip.hidden = online;
        cheatBtns.hint.disabled = !myTurn;
        cheatBtns.find.disabled = !myTurn || unfoundList().length === 0;
        cheatBtns.solve.disabled = !myTurn;
        cheatBtns.skip.disabled = !(!online && state.phase === "play" && state.turn === 1);
        padCancel.disabled = !anchor;
        syncHudButtons();
    }

    /* Update label spans only — never button.textContent (it kills the icon). */
    function syncHudButtons() {
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".wse-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
            pbtn.disabled = online;
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) {
            const active = cheats.reveal || cheats.lazy;
            cbtn.classList.toggle("on", active || cheatOpen);
            const label = cbtn.querySelector(".wse-btn-label");
            if (label) label.textContent = cheatOpen ? "Close cheats" : (active ? "Cheats •" : "Cheats");
        }
        const padbtn = root.querySelector('[data-act="pad"]');
        if (padbtn) padbtn.setAttribute("aria-pressed", String(wrapper.classList.contains("wse-pad-on")));
    }

    /* ---------- canonical state flow (host-authoritative) ---------- */
    function publish() {
        syncFromState();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function syncFromState() {
        ensurePuzzle();
        const lm = state.lastMove;
        if (lm && lm.ts > 0 && lm.ts !== seenMoveTs) {
            seenMoveTs = lm.ts;
            if (lm.cells && lm.cells.length) flashCells(lm.cells, lm.ok ? "wse-good" : "wse-bad");
        }
        render();
        scheduleBot();
    }
    function adoptState(next) {
        const seedChanged = !state || state.seed !== next.seed;
        state = next;
        if (seedChanged) {
            anchor = cur = null;
            cursor = [0, 0];
            activeFlash = null;
            seenMoveTs = next.lastMove ? next.lastMove.ts : 0;
            recordNote = "";
        }
        syncFromState();
    }

    function applyAction(action, actor) {
        if (!state || !action || (actor !== 0 && actor !== 1)) return;
        ensurePuzzle();
        const t = action.type;

        if (t === "start") {
            if (state.phase !== "intro") return;
            state.phase = "play";
            state.startAt = now();
        } else if (t === "restart") {
            const keepSeat = state.hostSeat;
            state = freshState("play");
            state.hostSeat = keepSeat;
            anchor = cur = null;
            cursor = [0, 0];
            activeFlash = null;
            seenMoveTs = 0;
            recordNote = "";
            paused = false;
            frozenAtReal = 0;
            pauseShift = 0;
            clearTimers();
        } else if (t === "select") {
            if (state.phase !== "play" || actor !== state.turn) return;
            const { r1, c1, r2, c2 } = action;
            if (![r1, c1, r2, c2].every((n) => Number.isInteger(n) && n >= 0 && n < SIZE)) return;
            const cells = lineCells(r1, c1, r2, c2);
            if (!cells) return;
            const hit = matchLine(puzzle.grid, r1, c1, r2, c2, placedView());
            state.moves++;
            if (hit) {
                const idx = puzzle.placed.findIndex((p) => p.word === hit.word);
                state.foundBy[idx] = actor;
                state.misses[actor] = 0;
                state.lastMove = { ts: now(), actor, ok: true, word: hit.word, cells, pass: false };
                if (state.foundBy.every((v) => v !== -1)) finish();
                else state.turn = 1 - actor;
            } else {
                state.misses[actor]++;
                state.lastMove = { ts: now(), actor, ok: false, word: "", cells, pass: false };
                if (state.misses[actor] >= 2) { addHint(); state.misses[actor] = 0; }
                state.turn = 1 - actor;
            }
        } else if (t === "hint") {
            if (state.phase !== "play" || actor !== state.turn) return;
            addHint();
        } else if (t === "pass") {
            if (state.phase !== "play" || actor !== state.turn) return;
            state.turn = 1 - actor;
            state.lastMove = { ts: now(), actor, ok: false, word: "", cells: [], pass: true };
        } else if (t === "solve") {
            if (state.phase !== "play" || actor !== state.turn) return;
            state.foundBy = state.foundBy.map((v) => (v === -1 ? actor : v));
            state.lastMove = { ts: now(), actor, ok: true, word: "ALL", cells: [], pass: false };
            finish();
        } else return;

        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------- bot (AI mode) ---------- */
    function scheduleBot() {
        if (botTimer) cancelLater(botTimer);
        if (online || !state) return;
        if (state.phase !== "play" || state.turn !== 1 || helpOpen || paused || cheatOpen) return;
        const delay = cheats.lazy ? 3200 + Math.random() * 2000 : 1100 + Math.random() * 1200;
        botTimer = later(() => { botTimer = null; botMove(); }, delay);
    }
    function botMove() {
        if (!state || state.phase !== "play" || state.turn !== 1) return;
        ensurePuzzle();
        const un = unfoundList();
        if (!un.length) return;
        const acc = cheats.lazy ? 0.35 : 0.7;
        if (Math.random() < acc) {
            const { p } = un[(Math.random() * un.length) | 0];
            const a = p.cells[0], b = p.cells[p.cells.length - 1];
            applyAction({ type: "select", r1: a[0], c1: a[1], r2: b[0], c2: b[1] }, 1);
        } else {
            /* garis pendek 2–4 huruf: tidak mungkin cocok (semua kata >= 6 huruf) */
            for (let t = 0; t < 20; t++) {
                const d = DIRS[(Math.random() * DIRS.length) | 0];
                const len = 2 + ((Math.random() * 3) | 0);
                const r1 = (Math.random() * SIZE) | 0, c1 = (Math.random() * SIZE) | 0;
                const r2 = r1 + d[0] * (len - 1), c2 = c1 + d[1] * (len - 1);
                if (r2 < 0 || r2 >= SIZE || c2 < 0 || c2 >= SIZE) continue;
                applyAction({ type: "select", r1, c1, r2, c2 }, 1);
                return;
            }
            applyAction({ type: "pass" }, 1);
        }
    }

    /* ---------- selection: mouse / touch / keyboard / pad ---------- */
    function cellFromPoint(x, y) {
        const el = document.elementFromPoint(x, y);
        const c = el && el.closest ? el.closest("[data-cell]") : null;
        if (!c || !gridEl.contains(c)) return null;
        return [+c.dataset.r, +c.dataset.c];
    }
    function trySelect(a, b) {
        if (!a || !b) return;
        const line = lineCells(a[0], a[1], b[0], b[1]);
        if (!line) { note("Straight lines only — across, down or diagonal."); return; }
        submitAction({ type: "select", r1: a[0], c1: a[1], r2: b[0], c2: b[1] });
        anchor = cur = null;
    }
    function confirmSelect() {
        if (!isMyTurn()) return;
        if (!anchor) { anchor = [...cursor]; cur = [...cursor]; }
        else if (cur && cur[0] === anchor[0] && cur[1] === anchor[1]) anchor = cur = null;
        else trySelect(anchor, cur || cursor);
        render();
    }
    function stepCursor(v) {
        if (helpOpen || cheatOpen || paused) return;
        cursor = [clamp(cursor[0] + v[0]), clamp(cursor[1] + v[1])];
        if (anchor) cur = [...cursor];
        render();
    }

    function onGridDown(e) {
        if (!isMyTurn() || helpOpen || cheatOpen || paused) return;
        const cell = e.target.closest && e.target.closest("[data-cell]");
        if (!cell) return;
        e.preventDefault();
        try { gridEl.setPointerCapture(e.pointerId); } catch (_) { }
        const rc = [+cell.dataset.r, +cell.dataset.c];
        if (anchor && (rc[0] !== anchor[0] || rc[1] !== anchor[1])) {
            dragMode = "complete"; cur = rc;
        } else {
            dragMode = "fresh"; anchor = rc; cur = rc; cursor = [...rc];
        }
        dragging = true;
        render();
    }
    function onGridMove(e) {
        if (!dragging) return;
        const rc = cellFromPoint(e.clientX, e.clientY);
        if (rc) { cur = rc; cursor = [...rc]; render(); }
    }
    function onGridCancel() {
        dragging = false;
        cur = anchor ? [...anchor] : null;
        render();
    }
    function onDocPointerUp(e) {
        stopPadRepeat();
        if (!dragging) return;
        dragging = false;
        cur = cellFromPoint(e.clientX, e.clientY) || cur;
        if (anchor && cur) {
            if (cur[0] === anchor[0] && cur[1] === anchor[1]) {
                if (dragMode === "complete") anchor = cur = null; /* tap sama = batal */
                /* tap pertama: anchor tetap menunggu ujung kedua */
            } else trySelect(anchor, cur);
        }
        render();
    }

    /* virtual D-pad (mobile) — tahan tombol arah untuk repeat */
    const PAD_DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    function stopPadRepeat() {
        if (padRepeat) { clearInterval(padRepeat); padRepeat = null; }
    }
    function padPointerDown(e) {
        const b = e.target.closest && e.target.closest("[data-dir]");
        if (!b || !root.contains(b)) return;
        e.preventDefault();
        const v = PAD_DIRS[b.dataset.dir];
        if (!v) return;
        stepCursor(v);
        stopPadRepeat();
        padRepeat = setInterval(() => stepCursor(v), 150);
    }

    /* keyboard (desktop) */
    const KEYMAP = {
        ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
        w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
    };
    /* Overlays are mutually exclusive and share the frozen clock. */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; paused = false; }
        stopPadRepeat();
        syncFreeze();
        render();
        scheduleBot();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        stopPadRepeat();
        syncFreeze();
        render();
        scheduleBot();
    }
    function setPaused(on) {
        if (online) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatOpen = false; }
        stopPadRepeat();
        syncFreeze();
        render();
        scheduleBot();
    }
    function togglePad() {
        const on = wrapper.classList.toggle("wse-pad-on");
        const b = root.querySelector('[data-act="pad"]');
        if (b) b.setAttribute("aria-pressed", String(on));
    }
    function restartGame() {
        if (!state) return;
        paused = false;
        frozenAtReal = 0;
        pauseShift = 0;
        clearTimers();
        stopPadRepeat();
        submitAction({ type: "restart" });
    }

    function onKey(e) {
        if (!root.isConnected || e.defaultPrevented) return;
        const t = e.target;
        if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key, code = e.code || "";
        const hit = (c) => code === c || String(k).toLowerCase() === c.slice(3).toLowerCase();
        /* priority: help → cheats → pause/Escape → restart → game actions */
        if (hit("KeyH") || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (hit("KeyC")) { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (hit("KeyP")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else setPaused();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (anchor) { anchor = cur = null; render(); }
            e.preventDefault(); return;
        }
        if (hit("KeyR") || hit("KeyN")) { restartGame(); e.preventDefault(); return; }
        if (hit("KeyG")) { togglePad(); e.preventDefault(); return; }
        if (helpOpen || cheatOpen || paused) return;
        if (!state) return;
        const onButton = t && t.closest && t.closest("button");
        if (state.phase === "intro" && (k === "Enter" || k === " ") && !onButton) {
            submitAction({ type: "start" }); e.preventDefault(); return;
        }
        const mv = KEYMAP[k] || KEYMAP[String(k).toLowerCase()];
        if (mv) { stepCursor(mv); e.preventDefault(); return; }
        if ((k === "Enter" || k === " ") && !onButton) { confirmSelect(); e.preventDefault(); }
    }

    /* ---------- click delegation ---------- */
    function cheatFind() {
        if (!isMyTurn()) return;
        ensurePuzzle();
        const un = unfoundList();
        if (!un.length) return;
        const { p } = un[(Math.random() * un.length) | 0];
        const a = p.cells[0], b = p.cells[p.cells.length - 1];
        submitAction({ type: "select", r1: a[0], c1: a[1], r2: b[0], c2: b[1] });
    }
    function handleClick(e) {
        const el = e.target.closest && e.target.closest("[data-exit],[data-act],[data-help],[data-cheats],[data-pause],[data-restart]");
        if (!el || !root.contains(el)) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { setPaused(); return; }
        if (el.hasAttribute("data-restart")) { restartGame(); return; }
        switch (el.dataset.act) {
            case "start": submitAction({ type: "start" }); break;
            case "restart": restartGame(); break;
            case "help": toggleHelp(); break;
            case "helpclose": toggleHelp(false); break;
            case "cheats": toggleCheats(); break;
            case "cheatsclose": toggleCheats(false); break;
            case "resume": setPaused(false); break;
            case "pad": togglePad(); break;
            case "pad-ok": confirmSelect(); break;
            case "pad-cancel": anchor = cur = null; render(); break;
            case "cheat-reveal": cheats.reveal = !cheats.reveal; render(); break;
            case "cheat-lazy": cheats.lazy = !cheats.lazy; render(); scheduleBot(); break;
            case "cheat-hint": if (isMyTurn()) submitAction({ type: "hint" }); break;
            case "cheat-find": cheatFind(); break;
            case "cheat-solve": if (isMyTurn()) submitAction({ type: "solve" }); break;
            case "cheat-skip":
                if (!online && state && state.phase === "play" && state.turn === 1)
                    applyAction({ type: "pass" }, 1);
                break;
        }
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", padPointerDown);
    gridEl.addEventListener("pointerdown", onGridDown);
    gridEl.addEventListener("pointermove", onGridMove);
    gridEl.addEventListener("pointercancel", onGridCancel);
    document.addEventListener("pointerup", onDocPointerUp);
    document.addEventListener("keydown", onKey);
    tickTimer = setInterval(() => {
        if (frozen()) return;
        if (state && state.phase !== "intro") timeEl.textContent = fmt(elapsed());
    }, 500);
    syncFreeze();

    if (online) {
        const offRoom = room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") offs.push(offRoom);
        if (room.isHost) {
            state = freshState("intro");   // host: random seed, random starter, random hostSeat
            publish();
            const offAction = room.onAction((action) =>
                applyAction(action, state ? 1 - state.hostSeat : 1)); // aksi guest = kursi guest
            if (typeof offAction === "function") offs.push(offAction);
        } else {
            const offState = room.onState((nextState) => { if (nextState) adoptState(nextState); });
            if (typeof offState === "function") offs.push(offState);
            render();
        }
    } else {
        state = freshState("intro");     // vs bot: random starter
        render();
    }

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", padPointerDown);
            gridEl.removeEventListener("pointerdown", onGridDown);
            gridEl.removeEventListener("pointermove", onGridMove);
            gridEl.removeEventListener("pointercancel", onGridCancel);
            document.removeEventListener("pointerup", onDocPointerUp);
            document.removeEventListener("keydown", onKey);
            if (tickTimer) clearInterval(tickTimer);
            clearTimers();
            stopPadRepeat();
            offs.forEach((off) => { try { off(); } catch (_) { } });
            state = null;
            root.replaceChildren();
        },
    };
}