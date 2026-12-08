/* ==== GAME: tic-tac-toe.js ==== */
/*
  Tic Tac Toe — minimalist red vs blue.
  - Solo vs bot (perfect minimax / easy), sisi X/O diacak tiap ronde.
  - Room mode: host-authoritative, mark diacak host lalu di-publish.
  - Puzzle generator acak yang diverifikasi minimax (selalu solvable).
  - Cheat overlay (solo): hint, best move, undo, freeze bot.
  - Mouse + keyboard (1-9, panah, Enter, N, R/P/C/H) + keypad virtual mobile.
  Jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- tic-tac-toe (.ttt) ---- */
.ttt{--x:#2563eb;--o:#dc2626;--ink:#111827;--mut:#6b7280;--line:#e5e7eb;--soft:#f3f4f6;
  width:100%;max-width:720px;margin:0 auto;font:14px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  font-variant-numeric:tabular-nums}
.ttt [hidden]{display:none!important}

/* Board: clear the absolute board-top bar, keep board centered */
.ttt .ttt-board{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;
  padding:56px 10px 10px;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;
  container-type:size}
.ttt .ttt-svg{display:block;width:100%;max-width:560px;aspect-ratio:1/1;height:auto;
  margin:0 auto;touch-action:manipulation}
@supports (width:1cqw){.ttt .ttt-svg{width:min(100cqw,calc(100cqh - 46px),560px);max-width:none}}
.ttt .ttt-cell{fill:rgba(0,0,0,0);transition:fill .15s}
.ttt .ttt-cell.ttt-play{cursor:pointer}
.ttt .ttt-svg[data-turn="1"] .ttt-cell.ttt-play:hover{fill:rgba(37,99,235,.08)}
.ttt .ttt-svg[data-turn="2"] .ttt-cell.ttt-play:hover{fill:rgba(220,38,38,.08)}
.ttt .ttt-cell.ttt-hint-x{fill:rgba(37,99,235,.10);stroke:var(--x);stroke-width:1.5;stroke-dasharray:5 4}
.ttt .ttt-cell.ttt-hint-o{fill:rgba(220,38,38,.10);stroke:var(--o);stroke-width:1.5;stroke-dasharray:5 4}
.ttt .ttt-cell.ttt-wincell-x{fill:rgba(37,99,235,.10)}
.ttt .ttt-cell.ttt-wincell-o{fill:rgba(220,38,38,.10)}
.ttt .ttt-grid line{stroke:var(--line);stroke-width:2;stroke-linecap:round}
.ttt .ttt-x{stroke:var(--x);stroke-width:8;stroke-linecap:round;fill:none}
.ttt .ttt-o{stroke:var(--o);stroke-width:8;fill:none}
.ttt .ttt-mark{transition:opacity .2s}
.ttt .ttt-svg.ttt-dim .ttt-mark{opacity:.25}
.ttt .ttt-svg.ttt-dim .ttt-mark.ttt-hit{opacity:1}
.ttt .ttt-ghost{opacity:.22;pointer-events:none}
.ttt .ttt-ax{stroke-dasharray:56;stroke-dashoffset:56;animation:ttt-draw .18s ease-out forwards}
.ttt .ttt-ao{stroke-dasharray:128;stroke-dashoffset:128;animation:ttt-draw .28s ease-out forwards}
@keyframes ttt-draw{to{stroke-dashoffset:0}}
.ttt .ttt-wl{stroke-width:5;stroke-linecap:round;opacity:.9;stroke-dasharray:300;stroke-dashoffset:300;
  animation:ttt-draw .35s .05s ease-out forwards}
.ttt .ttt-wl.is-x{stroke:var(--x)}
.ttt .ttt-wl.is-o{stroke:var(--o)}
.ttt .ttt-cursor{fill:none;stroke:#9ca3af;stroke-width:1.5;stroke-dasharray:4 3;pointer-events:none}
.ttt .ttt-hide{display:none!important}

/* HUD chips rendered inside gui info bar */
.ttt .ttt-dot{width:7px;height:7px;border-radius:50%;background:#9ca3af;display:inline-block;flex:none}
.ttt .ttt-dot.is-you{background:var(--x)}
.ttt .ttt-dot.is-opp{background:var(--o)}
.ttt .ttt-dot.is-think{animation:ttt-pulse 1.1s infinite}
@keyframes ttt-pulse{50%{opacity:.35}}
.ttt .ttt-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;
  padding:0 4px;border-radius:5px;font-size:10px;font-weight:700;color:#fff;vertical-align:-3px}
.ttt .ttt-badge.is-x{background:var(--x)}
.ttt .ttt-badge.is-o{background:var(--o)}

/* Result title tones */
.ttt .ttt-good{color:var(--x)}
.ttt .ttt-bad{color:var(--o)}

/* Keypad */
.ttt .gui-pad{display:none;grid-template-columns:repeat(3,1fr);gap:8px;max-width:260px;margin:0 auto;width:100%;flex:none}
@media (pointer:coarse),(max-width:640px){.ttt .gui-pad{display:grid}}
.ttt.pad-on .gui-pad{display:grid}
.ttt.pad-off .gui-pad{display:none}
.ttt .ttt-key{aspect-ratio:1/1;min-height:44px;border:1px solid var(--line);border-radius:10px;background:#fff;
  font-size:17px;font-weight:650;color:var(--mut);cursor:pointer}
.ttt .ttt-key:active{background:var(--soft)}
.ttt .ttt-key:disabled{opacity:.5;cursor:default}
.ttt .ttt-key.has-x{color:var(--x)}
.ttt .ttt-key.has-o{color:var(--o)}

/* Fill height: board grows when no modal overlay is open */
.ttt.game-fill{display:flex;flex-direction:column;gap:10px}
.ttt.game-fill > .ttt-board{flex:1 1 auto;min-height:0}
.ttt.game-fill > .ttt-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}

@media (max-width:640px){
  .ttt.game-fill{gap:8px}
  .ttt .ttt-board{padding:64px 6px 8px}
  .ttt .gui-board-top .gui-chip{padding:3px 6px;font-size:9px}
  .ttt .gui-board-top .gui-btn{min-height:30px;padding:5px 8px;font-size:9px}
  .ttt.game-fill > .ttt-board:not(:has(.gui-ov:not([hidden]))){flex:1 1 auto;min-height:0}
  .ttt.game-fill > .ttt-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
}
@media (prefers-reduced-motion:reduce){.ttt *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

export const META = {
    id: "tic-tac-toe", // harus sama dengan nama file (tanpa .js)
    name: "Tic Tac Toe",
    category: "board",
    catLabel: "Board",
    desc: "Line up three marks. Blue X versus red O — solo against a minimax bot or a friend in a room.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 6v36M31 6v36M6 17h36M6 31h36" stroke="#94a3b8" stroke-width="2.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#2563eb" stroke-width="3.4"/><circle cx="24" cy="24" r="4.6" stroke="#dc2626" stroke-width="3.4"/><path d="M32.5 32.5l7 7M39.5 32.5l-7 7" stroke="#2563eb" stroke-width="3.4"/></svg>',
    bg: ["#bfdbfe", "#fecaca"],
    bestKey: "ticTacToeBestStreak",
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* overlays + timer state (UI lokal, tidak diserialisasi ke room) */
    let helpOpen = false;
    let paused = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("ticTacToeHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("ticTacToeHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- shell (UI kit) ---------- */
    const kit = createGameShell(root, {
      prefix: "ttt",
      dataKey: "wrap",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["turn"],
        values: { round: 1, score: 0, best: 0 },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="ttt-dot" data-hud="dot"></i><b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip">YOU <b data-hud="role">Ready</b></span>' },
        { raw: '<span class="gui-chip">STREAK <b data-hud="streak">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="puzzlechip" hidden>LEVEL <b data-hud="puzzles">1</b></span>' },
      ],
      controls: [
        { label: "Perfect", icon: "brain", attrs: ' data-act="diff" data-btn="diff" aria-label="Bot difficulty" title="Toggle bot difficulty (Perfect / Easy)"' },
        { label: "Puzzle", icon: "puzzle", attrs: ' data-act="puzzle" data-btn="puzzle" aria-label="Puzzle" title="Deal a solvable puzzle (N)"' },
        { label: "Pad", icon: "grid", attrs: ' data-act="pad" data-btn="pad" aria-pressed="false" aria-label="Keypad" title="Toggle on-screen keypad"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svgEl = mk("svg", { class: "ttt-svg", viewBox: "0 0 300 300", "data-svg": "", "data-turn": 0, role: "img", "aria-label": "Tic tac toe board" }, board);
          mk("g", { "data-cells": "" }, svgEl);
          const grid = mk("g", { class: "ttt-grid" }, svgEl);
          for (const [x1, y1, x2, y2] of [[100, 14, 100, 286], [200, 14, 200, 286], [14, 100, 286, 100], [14, 200, 286, 200]])
            mk("line", { x1, y1, x2, y2 }, grid);
          mk("g", { "data-ghost": "", class: "ttt-ghost" }, svgEl);
          mk("g", { "data-marks": "" }, svgEl);
          mk("g", { "data-win": "" }, svgEl);
          mk("rect", { "data-cursor": "", class: "ttt-cursor ttt-hide", width: 84, height: 84, rx: 12 }, svgEl);
          return { svg: svgEl };
        },
      },
      overlays: {
        wait: {
          title: "Waiting for host",
          paragraphs: ["The host is setting up the first round. Marks are drawn randomly."],
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [{ key: "act", value: "cheat-hint", label: "Hint: outline my best move" }],
          cardActions: [
            { key: "act", value: "cheat-best", label: "Play my best move now" },
            { key: "act", value: "cheat-undo", label: "Undo my last move" },
            { key: "act", value: "cheat-skip", label: "Freeze bot: skip its next turn" },
          ],
          note: "Solo only · assisted rounds don't count",
        },
        result: {
          title: '<span data-el="resTitle">Round over</span>',
          body: '<p data-el="resSub"></p>',
          actions: [
            { label: "Play again", attrs: ' data-act="restart" data-el="resAgain"' },
            { label: "Retry puzzle", attrs: ' data-act="retry" data-el="resRetry" hidden' },
            { label: "New puzzle", attrs: ' data-act="puzzle" data-el="resNew" hidden' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Rules", items: [
              "Place your mark on an empty cell. Three in a row, column or diagonal wins.",
              "Marks are drawn randomly every round: blue X always opens, so you may start or answer — versus the bot or versus a friend in a room.",
              "<b>Campaign</b>: 100 handcrafted levels (puzzle setups with forced wins) then endless level 101+ from a deterministic generator. <b>Puzzle</b> gives a random practice position. Retry keeps the same position.",
              "<b>Cheats</b> (solo only) can hint, auto-play, undo or freeze the bot. Assisted rounds are not counted.",
            ] },
            { title: "Controls", items: [
              'Mouse: click a cell, hover previews your mark. Keyboard: <span class="gui-kbd">1</span>–<span class="gui-kbd">9</span> place (left to right, top to bottom), arrows + <span class="gui-kbd">Enter</span> move and place.',
              '<span class="gui-kbd">N</span> puzzle · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">H</span> help · <span class="gui-kbd">Esc</span> close.',
              "On touch devices a 3×3 keypad appears under the board.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: { build() { /* nine cell buttons are created below, as in the original game */ } },
    });

    /* UI-kit alias: legacy data-act handlers still receive standard button actions. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        if (!b.hasAttribute("data-act")) b.dataset.act = b.dataset.uiAction;
    });

    /* ---------- refs + helpers ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const wrap = $("[data-wrap]");
    const svg = $("[data-svg]");
    const gCells = $("[data-cells]");
    const gGhost = $("[data-ghost]");
    const gMarks = $("[data-marks]");
    const gWin = $("[data-win]");
    const cursorEl = $("[data-cursor]");
    const hud = {
        dot: $('[data-hud="dot"]'), status: $('[data-hud="status"]'),
        role: $('[data-hud="role"]'), round: $('[data-hud="round"]'),
        score: $('[data-hud="score"]'), streak: $('[data-hud="streak"]'),
        best: $('[data-hud="best"]'), puzzles: $('[data-hud="puzzles"]'),
        puzzleChip: $('[data-hud="puzzlechip"]'),
    };
    const ov = {
        wait: $('[data-ov="wait"]'), cheats: $('[data-ov="cheats"]'),
        result: $('[data-ov="result"]'), pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'),
    };
    const resTitle = $('[data-el="resTitle"]');
    const resSub = $('[data-el="resSub"]');
    const resAgain = $('[data-el="resAgain"]');
    const resRetry = $('[data-el="resRetry"]');
    const resNew = $('[data-el="resNew"]');
    const btnDiff = $('[data-btn="diff"]');
    const btnPuzzle = $('[data-btn="puzzle"]');
    const btnCheats = $('[data-cheats]');
    const btnPause = $('[data-pause]');
    const btnPad = $('[data-btn="pad"]');
    const padEl = $("[data-gui-pad]");
    const cheatHintBtn = $('[data-act="cheat-hint"]');
    const cheatBestBtn = $('[data-act="cheat-best"]');
    const cheatUndoBtn = $('[data-act="cheat-undo"]');
    const cheatSkipBtn = $('[data-act="cheat-skip"]');

    const mk = kit.mk;
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const CX = (i) => 50 + (i % 3) * 100;
    const CY = (i) => 50 + Math.floor(i / 3) * 100;

    const LINES = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
    ];

    // Campaign progress (v1) replaces old random/streak progress.
    let best = 0; // best = highest campaign level unlocked (displayed)
    const syncBestFromCampaign = () => { best = Math.max(best, campaign.unlocked | 0); };
    const saveBest = () => { /* legacy no-op: campaign storage is authoritative */ };
    syncBestFromCampaign();

    /* UI lokal (tidak diserialisasi ke room) */
    const ui = {
        cursor: 4, hover: -1, kbd: false, hint: false, cheats: false,
        resultShown: false, resultPending: false, animKey: "",
    };

    /* Jeda: semua timer memakai jam virtual yang berhenti saat help/cheats/pause
       terbuka. Saat dilanjutkan, penanda Date.now() digeser sebesar jeda agar
       bot tidak loncat. */
    let timers = [];
    let timerTick = null;
    let frozenAt = 0;
    const frozen = () => paused || helpOpen || ui.cheats;

    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const now = Date.now();
            const due = timers.filter((t) => t.due <= now);
            timers = timers.filter((t) => t.due > now);
            due.forEach((t) => t.fn());
            ensureTimer();
        }, Math.max(0, next - Date.now()));
    }
    const later = (fn, ms) => { timers.push({ fn, due: Date.now() + ms }); ensureTimer(); };
    const clearTimers = () => {
        if (timerTick) clearTimeout(timerTick);
        timerTick = null;
        timers = [];
    };
    function freezeTimers() {
        if (frozenAt) return;
        frozenAt = Date.now();
        if (timerTick) { clearTimeout(timerTick); timerTick = null; }
    }
    function thawTimers() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        timers.forEach((t) => { t.due += shift; });
        ensureTimer();
    }
    const syncFreeze = () => { if (frozen()) freezeTimers(); else thawTimers(); };

    /* ---------- rules + AI (minimax + alpha-beta, perspektif X) ---------- */
    function winnerOf(b) {
        for (const L of LINES) {
            const a = L[0];
            if (b[a] && b[a] === b[L[1]] && b[a] === b[L[2]]) return { p: b[a], line: L };
        }
        return b.every((v) => v) ? { p: 0, line: null } : null;
    }
    const emptyCells = (b) => { const e = []; for (let i = 0; i < 9; i++) if (!b[i]) e.push(i); return e; };

    function scoreBoard(b, mover, depth, alpha, beta) {
        const w = winnerOf(b);
        if (w) return w.p === 1 ? 10 - depth : w.p === 2 ? depth - 10 : 0;
        if (mover === 1) {
            let bestS = -Infinity;
            for (let i = 0; i < 9; i++) {
                if (b[i]) continue;
                b[i] = 1; const s = scoreBoard(b, 2, depth + 1, alpha, beta); b[i] = 0;
                if (s > bestS) bestS = s;
                if (bestS > alpha) alpha = bestS;
                if (beta <= alpha) break;
            }
            return bestS;
        }
        let bestS = Infinity;
        for (let i = 0; i < 9; i++) {
            if (b[i]) continue;
            b[i] = 2; const s = scoreBoard(b, 1, depth + 1, alpha, beta); b[i] = 0;
            if (s < bestS) bestS = s;
            if (bestS < beta) beta = bestS;
            if (beta <= alpha) break;
        }
        return bestS;
    }

    function bestMoveFor(b, mark) {
        let bestS = mark === 1 ? -Infinity : Infinity, pool = [];
        for (const i of emptyCells(b)) {
            b[i] = mark;
            const s = scoreBoard(b, 3 - mark, 1, -Infinity, Infinity);
            b[i] = 0;
            if (mark === 1 ? s > bestS : s < bestS) { bestS = s; pool = [i]; }
            else if (s === bestS) pool.push(i);
        }
        return pool.length ? pool[(Math.random() * pool.length) | 0] : -1;
    }

    /* ---------- campaign: 100 handcrafted levels + endless 101+ ---------- */
    // Shape: { id, name, board:[9] (0 empty,1 X,2 O), mover:1|2, ai:'easy'|'perfect', objective:'win' }
    // Player is always the mover mark and must find the forced win. Board is 3x3 (core mechanic preserved).
    const LEVELS = [
        { id: 1, name: "Garis Atas", board: [1, 1, 0, 2, 2, 0, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 2, name: "Garis Tengah", board: [2, 0, 1, 2, 2, 0, 0, 1, 0], mover: 2, ai: "easy", objective: "win" },
        { id: 3, name: "Diagonal", board: [1, 0, 2, 0, 1, 0, 2, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 4, name: "Kolom Kiri", board: [1, 2, 0, 1, 0, 2, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 5, name: "Kolom Tengah", board: [2, 1, 2, 0, 1, 0, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 6, name: "Tengah Baris", board: [0, 2, 2, 1, 0, 1, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 7, name: "Diagonal Balik", board: [0, 2, 0, 0, 0, 0, 0, 0, 1], mover: 1, ai: "easy", objective: "win" },
        { id: 8, name: "Kolom Kanan", board: [0, 2, 1, 0, 2, 1, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 9, name: "Tangkap Tengah", board: [1, 2, 1, 0, 0, 0, 0, 2, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 10, name: "Tutup Baris", board: [0, 0, 2, 1, 1, 0, 2, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 11, name: "Fork Sudut", board: [0, 0, 2, 1, 0, 0, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 12, name: "Fork Sayap", board: [0, 0, 2, 1, 0, 0, 0, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 13, name: "Sudut Ganda", board: [0, 0, 1, 0, 0, 1, 2, 0, 0], mover: 2, ai: "easy", objective: "win" },
        { id: 14, name: "Pancingan", board: [0, 2, 0, 0, 1, 0, 1, 0, 2], mover: 1, ai: "easy", objective: "win" },
        { id: 15, name: "L Fork", board: [1, 0, 0, 0, 1, 2, 0, 0, 2], mover: 1, ai: "easy", objective: "win" },
        { id: 16, name: "Jepit Tengah", board: [0, 1, 0, 0, 0, 0, 2, 0, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 17, name: "Dua Arah", board: [0, 0, 1, 2, 1, 0, 0, 0, 2], mover: 1, ai: "easy", objective: "win" },
        { id: 18, name: "Tebar Tekanan", board: [1, 2, 0, 0, 0, 0, 0, 2, 1], mover: 1, ai: "easy", objective: "win" },
        { id: 19, name: "O Menyerang", board: [0, 1, 0, 0, 2, 0, 2, 0, 1], mover: 1, ai: "easy", objective: "win" },
        { id: 20, name: "Pojok Cerdik", board: [2, 0, 0, 0, 2, 1, 0, 1, 0], mover: 1, ai: "easy", objective: "win" },
        { id: 21, name: "Uji Sempurna", board: [0, 0, 0, 1, 0, 0, 0, 1, 2], mover: 2, ai: "perfect", objective: "win" },
        { id: 22, name: "Fork Tenang", board: [0, 1, 0, 1, 2, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 23, name: "Sudut Paksa", board: [0, 1, 0, 2, 0, 0, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 24, name: "Tengah Emas", board: [0, 2, 0, 0, 1, 0, 1, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 25, name: "L Sempurna", board: [1, 0, 0, 0, 1, 2, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 26, name: "Penjepit", board: [0, 0, 0, 0, 0, 1, 2, 1, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 27, name: "Dua Jalan", board: [0, 0, 1, 2, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 28, name: "Tekanan Penuh", board: [1, 2, 0, 0, 0, 0, 0, 2, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 29, name: "O Memaksa", board: [0, 1, 0, 0, 2, 0, 2, 0, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 30, name: "Pojok Presisi", board: [2, 0, 0, 0, 2, 1, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 31, name: "Pembuka Tengah", board: [1, 2, 2, 0, 0, 1, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 32, name: "Sudut vs Tengah", board: [2, 0, 1, 2, 0, 0, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 33, name: "Sisi vs Tengah", board: [0, 0, 0, 0, 1, 0, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 34, name: "Balik Sudut", board: [1, 0, 2, 0, 0, 0, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 35, name: "O Membalas", board: [0, 0, 1, 0, 0, 1, 0, 2, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 36, name: "Garis Tersembunyi", board: [1, 0, 2, 0, 2, 0, 1, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 37, name: "Pancing Tengah", board: [1, 0, 0, 2, 0, 0, 2, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 38, name: "Sayap Kiri", board: [0, 1, 0, 2, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 39, name: "Sayap Kanan", board: [0, 0, 2, 1, 1, 0, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 40, name: "Jebakan Sisi", board: [2, 0, 0, 0, 1, 0, 0, 1, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 41, name: "Fork Lanjutan", board: [1, 2, 0, 0, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 42, name: "Putar Arah", board: [1, 0, 0, 1, 0, 0, 0, 0, 2], mover: 2, ai: "perfect", objective: "win" },
        { id: 43, name: "Tangga", board: [0, 2, 1, 0, 1, 0, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 44, name: "Silang", board: [0, 0, 0, 1, 0, 1, 0, 0, 2], mover: 2, ai: "perfect", objective: "win" },
        { id: 45, name: "Kunci Sudut", board: [0, 0, 1, 2, 1, 0, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 46, name: "Celah Tengah", board: [1, 0, 2, 2, 1, 0, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 47, name: "Tekan Kanan", board: [0, 2, 0, 1, 1, 2, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 48, name: "Tekan Kiri", board: [0, 2, 0, 2, 1, 1, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 49, name: "Umpan Bawah", board: [0, 0, 0, 1, 1, 2, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 50, name: "Separuh Jalan", board: [0, 0, 0, 0, 1, 2, 1, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 51, name: "O Mulai", board: [0, 0, 1, 0, 0, 1, 2, 0, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 52, name: "O Fork", board: [2, 0, 1, 0, 2, 0, 0, 0, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 53, name: "O Diagonal", board: [0, 2, 0, 0, 0, 1, 1, 1, 2], mover: 2, ai: "perfect", objective: "win" },
        { id: 54, name: "O Sudut", board: [0, 0, 1, 1, 2, 2, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 55, name: "O Sayap", board: [0, 0, 2, 1, 2, 0, 0, 0, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 56, name: "O Tekanan", board: [1, 0, 0, 2, 2, 1, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 57, name: "O Balik", board: [0, 0, 1, 0, 2, 1, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 58, name: "O Jepit", board: [1, 2, 0, 0, 2, 0, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 59, name: "O Lurus", board: [2, 1, 1, 0, 0, 0, 0, 0, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 60, name: "O Puncak", board: [1, 0, 2, 0, 2, 0, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 61, name: "Lubang Kecil", board: [1, 2, 0, 0, 1, 0, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 62, name: "Titik Buta", board: [0, 0, 2, 1, 1, 0, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 63, name: "Gunting", board: [2, 0, 0, 0, 1, 2, 1, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 64, name: "Rantai", board: [0, 0, 0, 0, 0, 0, 2, 1, 1], mover: 2, ai: "perfect", objective: "win" },
        { id: 65, name: "Pojok Dalam", board: [0, 2, 1, 0, 1, 2, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 66, name: "Sisi Dalam", board: [0, 0, 1, 1, 0, 2, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 67, name: "Putar Balik", board: [0, 0, 1, 2, 1, 2, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 68, name: "Buka Jalan", board: [1, 0, 0, 2, 1, 0, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 69, name: "Tutup Pintu", board: [0, 2, 0, 0, 1, 0, 1, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 70, name: "Mata Panah", board: [0, 1, 0, 2, 1, 2, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 71, name: "Empat Sudut", board: [1, 0, 2, 0, 0, 0, 2, 0, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 72, name: "Pusat Tekanan", board: [2, 0, 1, 0, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 73, name: "Diagonal Ganda", board: [1, 2, 0, 0, 0, 0, 0, 2, 1], mover: 1, ai: "perfect", objective: "win" },
        { id: 74, name: "Koridor", board: [0, 0, 1, 0, 0, 1, 0, 2, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 75, name: "Pisau", board: [2, 0, 0, 1, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 76, name: "Cermin", board: [0, 0, 2, 1, 1, 0, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 77, name: "Tepi Tajam", board: [0, 2, 1, 0, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 78, name: "Siku", board: [2, 0, 0, 1, 0, 1, 0, 0, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 79, name: "Tangkap", board: [0, 0, 0, 0, 0, 0, 2, 1, 1], mover: 2, ai: "perfect", objective: "win" },
        { id: 80, name: "Jalur Emas", board: [0, 0, 1, 2, 0, 0, 0, 1, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 81, name: "Akhir Cerdas", board: [1, 2, 1, 2, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 82, name: "Satu Nafas", board: [0, 0, 1, 0, 0, 2, 0, 1, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 83, name: "Hampir Penuh", board: [1, 2, 0, 0, 1, 2, 2, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 84, name: "Pola Langka", board: [2, 0, 1, 1, 1, 2, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 85, name: "Ujung Tanduk", board: [0, 2, 1, 2, 1, 0, 0, 1, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 86, name: "O Bertahan", board: [0, 2, 2, 0, 0, 1, 1, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 87, name: "O Menutup", board: [1, 2, 0, 2, 2, 1, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 88, name: "O Presisi", board: [0, 0, 0, 2, 0, 1, 2, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 89, name: "Pilih Tepat", board: [0, 1, 0, 2, 0, 1, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 90, name: "Langkah Sunyi", board: [1, 0, 0, 0, 0, 1, 0, 2, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 91, name: "Master Fork", board: [0, 1, 0, 1, 0, 0, 0, 2, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 92, name: "Master Sudut", board: [1, 0, 0, 0, 0, 1, 0, 2, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 93, name: "Master Sisi", board: [0, 1, 0, 0, 2, 0, 0, 1, 0], mover: 2, ai: "perfect", objective: "win" },
        { id: 94, name: "Master O", board: [2, 0, 0, 2, 0, 1, 0, 1, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 95, name: "Master Balik", board: [0, 0, 1, 1, 0, 0, 2, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 96, name: "Master Tengah", board: [0, 2, 0, 1, 1, 0, 0, 0, 2], mover: 1, ai: "perfect", objective: "win" },
        { id: 97, name: "Master Tekan", board: [2, 0, 0, 0, 1, 1, 0, 2, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 98, name: "Master Jebak", board: [0, 0, 2, 2, 1, 0, 1, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 99, name: "Master Akhir", board: [1, 2, 0, 2, 1, 0, 0, 0, 0], mover: 1, ai: "perfect", objective: "win" },
        { id: 100, name: "Grand Master", board: [0, 0, 1, 0, 1, 2, 2, 0, 0], mover: 1, ai: "perfect", objective: "win" },
    ];

    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    }

    const CAMPAIGN_KEY = "ticTacToeCampaign_v1";
    const CAMPAIGN_SCHEMA = 1;
    function loadCampaign() {
        try {
            const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
            if (raw && raw.schema === CAMPAIGN_SCHEMA && Number.isInteger(raw.unlocked) && raw.unlocked >= 1) {
                return { schema: CAMPAIGN_SCHEMA, unlocked: Math.max(1, raw.unlocked | 0), solved: Math.max(0, raw.solved | 0) };
            }
        } catch (_) { }
        // Reset/migrate old progress (ticTacToeBestStreak etc.) by ignoring it.
        try { localStorage.removeItem("ticTacToeBestStreak"); } catch (_) { }
        return { schema: CAMPAIGN_SCHEMA, unlocked: 1, solved: 0 };
    }
    function saveCampaign(prog) {
        try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(prog)); } catch (_) { }
    }

    function cloneLevel(def, levelNum) {
        return {
            id: def.id || levelNum,
            name: def.name || ("Level " + levelNum),
            board: def.board.slice(),
            mover: def.mover,
            ai: def.ai || "perfect",
            objective: def.objective || "win",
            levelNum,
        };
    }

    function generatePuzzleFromRng(rand, minPlies) {
        const cands = [];
        for (let t = 0; t < 400; t++) {
            const b = new Array(9).fill(0);
            const plies = 2 + ((rand() * 4) | 0); // 2..5
            let mover = 1, dead = false;
            for (let k = 0; k < plies; k++) {
                const e = emptyCells(b);
                b[e[(rand() * e.length) | 0]] = mover;
                if (winnerOf(b)) { dead = true; break; }
                mover = 3 - mover;
            }
            if (dead || emptyCells(b).length < 3) continue;
            const v = scoreBoard(b, mover, 0, -Infinity, Infinity);
            const forced = mover === 1 ? v > 0 : v < 0;
            if (!forced) continue;
            cands.push({ board: b.slice(), mover, winPlies: 10 - Math.abs(v) });
        }
        const deep = cands.filter((c) => c.winPlies >= minPlies);
        const pool = deep.length ? deep : (cands.length ? cands : []);
        if (pool.length) {
            const c = pool[(rand() * pool.length) | 0];
            return { board: c.board, mover: c.mover };
        }
        return { board: [1, 0, 0, 0, 2, 0, 0, 0, 1], mover: 1 }; // fallback fork klasik (terverifikasi)
    }

    function generateEndlessLevel(levelNum) {
        const rand = makeRng((levelNum * 2654435761) >>> 0);
        // difficulty ramps slowly after 100: deeper forced wins, perfect AI always.
        const minPlies = Math.min(7, 3 + Math.floor((levelNum - 101) / 25));
        const p = generatePuzzleFromRng(rand, minPlies);
        return {
            id: levelNum,
            name: "Endless " + (levelNum - 100),
            board: p.board.slice(),
            mover: p.mover,
            ai: "perfect",
            objective: "win",
            levelNum,
        };
    }

    function getLevel(levelNum) {
        const n = Math.max(1, levelNum | 0);
        if (n <= LEVELS.length) return cloneLevel(LEVELS[n - 1], n);
        return generateEndlessLevel(n);
    }

    // Back-compat random puzzle (used by Quick Puzzle / fallback). Non-deterministic by design.
    function generatePuzzle() {
        const p = generatePuzzleFromRng(Math.random, 3);
        return { board: p.board.slice(), mover: p.mover };
    }

    /* ---------- state (serializable, host-authoritative) ---------- */
    const freshMarks = () => (Math.random() < 0.5 ? [1, 2] : [2, 1]); // undian X/O tiap ronde
    let campaign = loadCampaign();
    let currentLevelNum = Math.max(1, campaign.unlocked | 0);
    let currentLevelDef = null;

    function initialState() {
        return {
            board: new Array(9).fill(0), base: new Array(9).fill(0), moves: [],
            turn: 1, phase: "play", winner: 0, winLine: null, last: -1,
            round: 1, marks: freshMarks(), score: { x: 0, o: 0, d: 0 }, streak: 0,
            difficulty: "perfect", cheated: false, skipAI: false,
            puzzle: null, puzzleCount: 0, puzzlesSolved: 0,
            levelNum: currentLevelNum, levelName: "", levelAi: "perfect", levelObjective: "win",
            campaignMode: true,
        };
    }
    const myMark = () => (state ? state.marks[playerIndex] : 0);
    const canPlay = (i) => Boolean(state && state.phase === "play" && state.turn === myMark()
        && !state.board[i] && !paused && !helpOpen && !ui.cheats);
    const rebuild = () => { const b = state.base.slice(); for (const mv of state.moves) b[mv.c] = mv.m; return b; };
    const scoreOf = (idx) => (state.marks[idx] === 1 ? state.score.x : state.score.o);
    const nameOf = (idx) => online
        ? (roomData?.players?.[idx]?.name || roomData?.names?.[idx] ||
            (idx === playerIndex ? playerName : idx === 0 ? "Host" : "Guest"))
        : (idx === 0 ? "You" : "Bot");

    /* ---------- board cells + keypad (dibuat sekali, tetap persisten) ---------- */
    const cellEls = [], padKeys = [];
    for (let i = 0; i < 9; i++) {
        const rc = mk("rect", {
            x: CX(i) - 42, y: CY(i) - 42, width: 84, height: 84, rx: 12,
            class: "ttt-cell", "data-cell": i,
        }, gCells);
        cellEls.push(rc);
        const key = document.createElement("button");
        key.type = "button";
        key.className = "ttt-key";
        key.setAttribute("data-cell", String(i));
        key.setAttribute("aria-label", "Cell " + (i + 1));
        key.textContent = String(i + 1);
        padEl.appendChild(key);
        padKeys.push(key);
    }

    function drawMark(parent, i, mark, opts = {}) {
        const g = mk("g", { class: "ttt-mark" }, parent);
        g.setAttribute("data-i", String(i));
        const anim = opts.anim ? (mark === 1 ? " ttt-ax" : " ttt-ao") : "";
        if (mark === 1) {
            const cls = "ttt-x" + anim;
            mk("line", { x1: CX(i) - 19, y1: CY(i) - 19, x2: CX(i) + 19, y2: CY(i) + 19, class: cls }, g);
            mk("line", { x1: CX(i) + 19, y1: CY(i) - 19, x2: CX(i) - 19, y2: CY(i) + 19, class: cls }, g);
        } else {
            mk("circle", { cx: CX(i), cy: CY(i), r: 20, class: "ttt-o" + anim }, g);
        }
        return g;
    }

    /* ---------- rendering ---------- */
    function updateCursor() {
        const showKbd = ui.kbd && state && state.phase === "play" && !frozen();
        cursorEl.classList.toggle("ttt-hide", !showKbd);
        if (showKbd) {
            cursorEl.setAttribute("x", CX(ui.cursor) - 42);
            cursorEl.setAttribute("y", CY(ui.cursor) - 42);
        }
        gGhost.innerHTML = "";
        const i = ui.hover >= 0 ? ui.hover : ui.kbd ? ui.cursor : -1;
        if (i >= 0 && canPlay(i)) drawMark(gGhost, i, myMark());
    }

    function syncOverlays() {
        const waiting = !state;
        const over = Boolean(state && state.phase === "over");
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !ui.cheats || helpOpen || waiting || online;
        ov.pause.hidden = !paused || helpOpen || ui.cheats || waiting;
        ov.wait.hidden = !waiting || helpOpen || ui.cheats || paused;
        ov.result.hidden = !(over && ui.resultShown) || helpOpen || ui.cheats || paused;

        const pLabel = btnPause.querySelector(".gui-btn-label");
        if (pLabel) pLabel.textContent = paused ? "Resume" : "Pause";
        btnPause.setAttribute("aria-label", paused ? "Resume" : "Pause");
        btnPause.disabled = online;

        const cLabel = btnCheats.querySelector(".gui-btn-label");
        if (cLabel) cLabel.textContent = ui.cheats ? "Cheats on" : "Cheats";
        btnCheats.setAttribute("aria-pressed", String(ui.cheats));
        btnCheats.classList.toggle("on", ui.cheats || ui.hint);
        btnCheats.disabled = online;

        btnDiff.hidden = online;
        btnPuzzle.hidden = online;
        if (!online) {
            const dLabel = btnDiff.querySelector(".gui-btn-label");
            if (dLabel) dLabel.textContent = state && state.difficulty === "easy" ? "Easy" : "Perfect";
            btnDiff.setAttribute("aria-label", state && state.difficulty === "easy"
                ? "Bot: Easy — click for Perfect" : "Bot: Perfect — click for Easy");
        }
    }

    function render() {
        syncOverlays();
        if (!state) { // guest menunggu state pertama dari host
            hud.status.textContent = "Waiting for host…";
            hud.dot.className = "ttt-dot";
            hud.role.textContent = "—";
            hud.round.textContent = "—";
            hud.score.textContent = "—";
            hud.streak.textContent = "—";
            hud.best.textContent = String(best);
            hud.puzzleChip.hidden = true;
            return;
        }
        const my = myMark(), opp = 3 - my;
        const over = state.phase === "over";
        const myTurn = state.phase === "play" && state.turn === my;

        svg.setAttribute("data-turn", myTurn ? String(my) : "0");
        svg.classList.toggle("ttt-dim", over && Boolean(state.winLine));

        const hintCell = ui.hint && myTurn && !online
            ? bestMoveFor(state.board.slice(), my) : -1;

        for (let i = 0; i < 9; i++) {
            const cl = cellEls[i].classList;
            cl.toggle("ttt-play", canPlay(i));
            cl.toggle("ttt-hint-x", i === hintCell && my === 1);
            cl.toggle("ttt-hint-o", i === hintCell && my === 2);
            const winHit = over && state.winLine && state.winLine.indexOf(i) >= 0;
            cl.toggle("ttt-wincell-x", Boolean(winHit) && state.winner === 1);
            cl.toggle("ttt-wincell-o", Boolean(winHit) && state.winner === 2);
        }

        const animKey = state.round + ":" + state.moves.length + ":" + state.last;
        const animate = animKey !== ui.animKey;
        ui.animKey = animKey;
        gMarks.innerHTML = "";
        for (let i = 0; i < 9; i++) {
            if (!state.board[i]) continue;
            const g = drawMark(gMarks, i, state.board[i], { anim: animate && i === state.last });
            if (over && state.winLine && state.winLine.indexOf(i) >= 0) g.classList.add("ttt-hit");
        }
        gWin.innerHTML = "";
        if (over && state.winLine) {
            const a = state.winLine[0], b = state.winLine[2];
            mk("line", {
                x1: CX(a), y1: CY(a), x2: CX(b), y2: CY(b),
                class: "ttt-wl " + (state.winner === 1 ? "is-x" : "is-o"),
            }, gWin);
        }
        updateCursor();

        /* HUD */
        hud.dot.className = "ttt-dot";
        if (over) { hud.status.textContent = "Round over"; }
        else if (myTurn) { hud.status.textContent = "Your turn"; hud.dot.classList.add("is-you"); }
        else {
            hud.status.textContent = online ? "Opponent's turn" : "Bot thinking…";
            hud.dot.classList.add("is-opp");
            if (!online) hud.dot.classList.add("is-think");
        }

        const badge = (m) => `<b class="ttt-badge ${m === 1 ? "is-x" : "is-o"}">${m === 1 ? "X" : "O"}</b>`;
        const isCampaign = Boolean(state.puzzle && state.puzzle.campaign);
        if (state.puzzle) {
            if (isCampaign) {
                const tag = state.levelNum > 100 ? "ENDLESS" : "CAMPAIGN";
                hud.role.innerHTML = `${badge(my)} ${tag} ${state.levelNum}${state.levelName ? " - " + esc(state.levelName) : ""}. Find the forced win.`;
            } else {
                hud.role.innerHTML = `Puzzle ${badge(my)} - find the forced win.`;
            }
        } else if (online) {
            hud.role.innerHTML = `${badge(my)} vs ${esc(nameOf(1 - playerIndex))} ${badge(opp)}`;
        } else {
            hud.role.innerHTML = `${badge(my)} / ${badge(opp)}`;
        }
        hud.round.textContent = isCampaign ? String(state.levelNum) : (state.puzzle ? "P#" + state.puzzle.num : String(state.round));
        hud.score.textContent = online
            ? `${scoreOf(0)}-${scoreOf(1)} | D${state.score.d}`
            : `${scoreOf(0)}-${scoreOf(1)} | D${state.score.d}`;
        hud.streak.textContent = String(state.streak);
        hud.best.textContent = String(Math.max(best, campaign.unlocked | 0));
        hud.puzzleChip.hidden = false;
        hud.puzzles.textContent = isCampaign ? (state.levelNum > 100 ? "101+" : `${state.levelNum}/100`) : String(state.puzzlesSolved);

        /* keypad virtual */
        for (let i = 0; i < 9; i++) {
            const v = state.board[i];
            padKeys[i].textContent = v ? (v === 1 ? "X" : "O") : String(i + 1);
            padKeys[i].classList.toggle("has-x", v === 1);
            padKeys[i].classList.toggle("has-o", v === 2);
            padKeys[i].disabled = !canPlay(i);
        }

        /* cheat overlay controls */
        if (over) ui.cheats = false;
        cheatHintBtn.setAttribute("aria-pressed", String(ui.hint));
        cheatHintBtn.classList.toggle("on", ui.hint);
        const hintEm = cheatHintBtn.querySelector("em");
        if (hintEm) hintEm.textContent = ui.hint ? "On" : "Off";
        cheatBestBtn.disabled = !myTurn;
        cheatUndoBtn.disabled = !(state.phase === "play" && state.moves.some((m) => m.m === state.marks[0]));
        cheatSkipBtn.disabled = !(state.phase === "play") || state.skipAI;

        /* result overlay (muncul sedikit tertunda agar garis menang terlihat) */
        if (over && !ui.resultShown && !ui.resultPending) {
            ui.resultPending = true;
            later(() => {
                ui.resultPending = false;
                if (state && state.phase === "over") { ui.resultShown = true; render(); }
            }, 650);
        }
        if (!over) { ui.resultShown = false; }
        if (over && ui.resultShown) renderResult();
    }

    function renderResult() {
        const my = myMark(), w = state.winner;
        const cheatNote = state.cheated ? " Cheat-assisted round - not counted." : "";
        const sess = online
            ? `Session: ${nameOf(0)} ${scoreOf(0)} - ${nameOf(1)} ${scoreOf(1)} - ${state.score.d} draws.`
            : `Session: ${scoreOf(0)}W / ${scoreOf(1)}L / ${state.score.d}D.`;
        let title, sub, tone = "";
        const isCampaign = Boolean(state.puzzle && state.puzzle.campaign);
        const lvlLabel = isCampaign ? `Level ${state.levelNum}${state.levelName ? " - " + state.levelName : ""}` : (state.puzzle ? "Puzzle" : "Round");
        if (state.puzzle) {
            if (state.puzzle.result === "solved") {
                title = isCampaign ? (state.levelNum >= 100 ? "Level 100 cleared!" : "Level cleared") : "Puzzle solved";
                tone = "ttt-good";
                if (isCampaign) {
                    const nextN = state.levelNum + 1;
                    sub = `${lvlLabel} solved. ${nextN > 100 ? "Endless mode unlocked from level 101+." : "Next: Level " + nextN + "."}` + cheatNote;
                } else {
                    sub = `You found the forced win. Solved ${state.puzzlesSolved} this session.` + cheatNote;
                }
            } else {
                title = isCampaign ? "Level failed" : "Puzzle failed";
                tone = "ttt-bad";
                const why = (w === 0 ? "The win slipped away - perfect defense holds a draw." : "The bot punished the mistake.");
                sub = why + (isCampaign ? " Retry the same level." : " Retry the same position or deal a new one.") + cheatNote;
            }
        } else if (w === 0) {
            title = "Draw"; sub = "Board full, no line of three. " + sess + cheatNote;
        } else if (online) {
            const idx = state.marks.indexOf(w);
            title = idx === playerIndex ? "You win" : nameOf(idx) + " wins";
            tone = idx === playerIndex ? "ttt-good" : "ttt-bad";
            sub = `Three ${w === 1 ? "blue X" : "red O"} marks in a line. ` + sess;
        } else {
            const iWon = w === my;
            title = iWon ? "You win" : "Bot wins";
            tone = iWon ? "ttt-good" : "ttt-bad";
            sub = (iWon ? `Three ${my === 1 ? "blue X" : "red O"} marks in a line. `
                : `The bot lined up three ${w === 1 ? "blue X" : "red O"} marks. `) + sess + cheatNote;
        }
        resTitle.textContent = title;
        resTitle.className = tone;
        resSub.textContent = sub;
        if (isCampaign) {
            const solved = state.puzzle.result === "solved";
            resAgain.textContent = solved ? "Next level" : "Retry level";
            resAgain.setAttribute("data-act", solved ? "next" : "restart");
            resRetry.hidden = true;
            resNew.textContent = "Quick puzzle";
            resNew.hidden = false;
        } else {
            resAgain.textContent = state.puzzle ? "Back to level" : "Play again";
            resAgain.setAttribute("data-act", "restart");
            resRetry.hidden = !state.puzzle;
            resRetry.textContent = "Retry puzzle";
            resNew.hidden = !state.puzzle;
            resNew.textContent = "New puzzle";
        }
    }
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------- round flow ---------- */
    function finishRound(w) {
        state.phase = "over";
        state.winner = w.p;
        state.winLine = w.line;
        ui.cheats = false;
        syncFreeze();
        const human = state.marks[0];
        if (state.puzzle) {
            state.puzzle.result = w.p === human ? "solved" : "failed";
            if (w.p === human && !state.cheated) {
                state.puzzlesSolved++;
                if (state.puzzle.campaign) {
                    // Advance campaign (level 100 -> 101+ endless). No old-progress leak: versioned key only.
                    campaign.solved = Math.max(campaign.solved | 0, currentLevelNum);
                    campaign.unlocked = Math.max(campaign.unlocked | 0, currentLevelNum + 1);
                    saveCampaign(campaign);
                    syncBestFromCampaign();
                }
            }
            if (w.p === human) {
                state.streak++;
                if (state.streak > best) { best = Math.max(best, campaign.unlocked | 0); }
            } else if (w.p === 3 - human) state.streak = 0;
        } else if (!state.cheated) {
            if (w.p === 1) state.score.x++;
            else if (w.p === 2) state.score.o++;
            else state.score.d++;
            if (!online) {
                if (w.p === human) {
                    state.streak++;
                    if (state.streak > best) { best = state.streak; saveBest(); }
                } else if (w.p === 3 - human) state.streak = 0;
            }
        }
        publish();
    }

    function resetRoundUi() {
        clearTimers();
        ui.resultShown = false;
        ui.resultPending = false;
        ui.cheats = false;
        helpOpen = false;
        paused = false;
        syncFreeze();
        state.moves = [];
        state.phase = "play";
        state.winner = 0;
        state.winLine = null;
        state.last = -1;
        state.cheated = false;
        state.skipAI = false;
    }

    function applyLevelDef(def) {
        currentLevelDef = def;
        currentLevelNum = def.levelNum;
        state.board = def.board.slice();
        state.base = def.board.slice();
        state.turn = def.mover;
        state.marks = [def.mover, 3 - def.mover]; // kamu selalu sisi yang harus menang
        state.difficulty = def.ai || "perfect";
        state.levelNum = def.levelNum;
        state.levelName = def.name || ("Level " + def.levelNum);
        state.levelAi = def.ai || "perfect";
        state.levelObjective = def.objective || "win";
        state.campaignMode = true;
        state.puzzle = { board: def.board.slice(), mover: def.mover, num: def.levelNum, result: null, campaign: true, name: def.name || "" };
    }

    function startCampaignLevel(levelNum) {
        resetRoundUi();
        const def = getLevel(levelNum);
        applyLevelDef(def);
        publish();
    }

    function startRound() {
        // Campaign: restart current level. (Online room keeps legacy random round.)
        if (online) {
            resetRoundUi();
            state.board = new Array(9).fill(0);
            state.base = new Array(9).fill(0);
            state.turn = 1;
            state.round++;
            state.marks = freshMarks();
            state.puzzle = null;
            state.campaignMode = false;
            publish();
            if (state.marks[1] === 1) later(aiTurn, 650);
            return;
        }
        startCampaignLevel(currentLevelNum);
    }

    function startPuzzle() {
        // Quick random practice puzzle (non-campaign). Keeps existing puzzle feature.
        if (online) return;
        resetRoundUi();
        const p = generatePuzzle();
        state.puzzleCount++;
        state.campaignMode = false;
        state.puzzle = { board: p.board.slice(), mover: p.mover, num: state.puzzleCount, result: null, campaign: false, name: "Latihan" };
        state.base = p.board.slice();
        state.board = p.board.slice();
        state.marks = [p.mover, 3 - p.mover];
        state.turn = p.mover;
        state.difficulty = "perfect";
        state.levelName = "Latihan";
        publish();
    }

    function retryPuzzle() {
        resetRoundUi();
        if (state.puzzle && state.puzzle.campaign) {
            startCampaignLevel(currentLevelNum);
            return;
        }
        if (state.puzzle) {
            state.board = state.puzzle.board.slice();
            state.base = state.puzzle.board.slice();
            state.turn = state.puzzle.mover;
            state.puzzle.result = null;
            state.marks = [state.puzzle.mover, 3 - state.puzzle.mover];
            state.difficulty = "perfect";
            state.campaignMode = false;
            state.levelName = "Latihan";
            publish();
            return;
        }
        startCampaignLevel(currentLevelNum);
    }

    function nextCampaignLevel() {
        if (online) { startRound(); return; }
        startCampaignLevel(currentLevelNum + 1);
    }

    function aiTurn() {
        if (online || !state || state.phase !== "play" || state.turn !== state.marks[1] || frozen()) return;
        if (state.skipAI) { // cheat freeze: bot lewati giliran
            state.skipAI = false;
            state.turn = state.marks[0];
            publish();
            return;
        }
        const mark = state.marks[1];
        let mv = bestMoveFor(state.board, mark);
        if (state.difficulty === "easy" && Math.random() < 0.4) {
            const e = emptyCells(state.board);
            mv = e[(Math.random() * e.length) | 0];
        }
        applyAction({ type: "place", cell: mv }, 1);
    }

    function applyCheat(a) {
        const human = state.marks[0];
        switch (a.kind) {
            case "hint":
                if (a.on) state.cheated = true;
                publish();
                break;
            case "best": {
                if (state.phase !== "play" || state.turn !== human) return;
                state.cheated = true;
                applyAction({ type: "place", cell: bestMoveFor(state.board, human) }, 0);
                break;
            }
            case "undo": {
                if (state.phase !== "play") return;
                let idx = -1;
                for (let i = state.moves.length - 1; i >= 0; i--)
                    if (state.moves[i].m === human) { idx = i; break; }
                if (idx < 0) return;
                clearTimers(); // batalkan langkah bot yang tertunda
                state.moves = state.moves.slice(0, idx);
                state.board = rebuild();
                state.turn = human;
                state.last = state.moves.length ? state.moves[state.moves.length - 1].c : -1;
                state.cheated = true;
                state.skipAI = false;
                publish();
                break;
            }
            case "skip":
                if (state.phase !== "play" || state.skipAI) return;
                state.skipAI = true;
                state.cheated = true;
                publish();
                break;
        }
    }

    /* ---------- actions (host-authoritative di room mode) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        if (online && !room.isHost) return; // guest tidak pernah mutasi lokal
        switch (action.type) {
            case "place": {
                const c = action.cell;
                if (state.phase !== "play") return;
                if (!Number.isInteger(c) || c < 0 || c > 8 || state.board[c]) return;
                const mark = state.marks[actor];
                if (!mark || mark !== state.turn) return; // validasi giliran sesuai mark
                if (!online && actor === 0 && ui.hint) state.cheated = true;
                state.board[c] = mark;
                state.moves.push({ c, m: mark });
                state.last = c;
                const w = winnerOf(state.board);
                if (w) finishRound(w);
                else {
                    state.turn = 3 - mark;
                    publish();
                    if (!online && state.turn === state.marks[1])
                        later(aiTurn, 420 + Math.random() * 260);
                }
                break;
            }
            case "restart": startRound(); break;
            case "next": if (!online) nextCampaignLevel(); else startRound(); break;
            case "puzzle": if (!online) startPuzzle(); break;
            case "retry": if (!online && state.puzzle) retryPuzzle(); break;
            case "difficulty":
                if (online) return;
                state.difficulty = state.difficulty === "perfect" ? "easy" : "perfect";
                publish();
                break;
            case "cheat": if (!online) applyCheat(action); break;
        }
    }

    function submitAction(action) {
        if (!action || typeof action !== "object") return;
        if (frozen() && (action.type === "place" || action.type === "cheat")) return;
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
    }

    /* ---------- overlay toggles ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { ui.cheats = false; paused = false; }
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        ui.cheats = typeof on === "boolean" ? on : !ui.cheats;
        if (ui.cheats) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function setPaused(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) { helpOpen = false; ui.cheats = false; }
        syncFreeze();
        render();
    }

    /* ---------- input: mouse / touch ---------- */
    function togglePad() {
        const visible = getComputedStyle(padEl).display !== "none";
        wrap.classList.toggle("pad-on", !visible);
        wrap.classList.toggle("pad-off", visible);
        btnPad.setAttribute("aria-pressed", String(!visible));
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { setPaused(false); return; }
        const cellEl = t.closest("[data-cell]");
        if (cellEl) {
            if (frozen()) return;
            ui.kbd = false;
            submitAction({ type: "place", cell: Number(cellEl.getAttribute("data-cell")) });
            return;
        }
        const actEl = t.closest("[data-act]");
        if (!actEl) return;
        switch (actEl.getAttribute("data-act")) {
            case "restart": submitAction({ type: "restart" }); break;
            case "next": submitAction({ type: "next" }); break;
            case "puzzle": submitAction({ type: "puzzle" }); break;
            case "retry": submitAction({ type: "retry" }); break;
            case "diff": submitAction({ type: "difficulty" }); break;
            case "cheats": toggleCheats(); break;
            case "cheats-close": toggleCheats(false); break;
            case "cheat-hint":
                ui.hint = !ui.hint;
                submitAction({ type: "cheat", kind: "hint", on: ui.hint });
                render();
                break;
            case "cheat-best": submitAction({ type: "cheat", kind: "best" }); break;
            case "cheat-undo": submitAction({ type: "cheat", kind: "undo" }); break;
            case "cheat-skip": submitAction({ type: "cheat", kind: "skip" }); break;
            case "pad": togglePad(); break;
        }
    }

    function onOver(e) {
        const c = e.target.closest ? e.target.closest("[data-cell]") : null;
        if (c && svg.contains(c) && !frozen()) {
            ui.hover = Number(c.getAttribute("data-cell"));
            ui.kbd = false;
            updateCursor();
        }
    }
    function onOut(e) {
        const c = e.target.closest ? e.target.closest("[data-cell]") : null;
        if (c) { ui.hover = -1; updateCursor(); }
    }

    /* ---------- input: keyboard desktop ---------- */
    function onKey(e) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
        if (t && !root.contains(t) && t !== document.body) return;
        const k = e.key;
        if ((k === "Enter" || k === " ") && t && t.closest && t.closest("button,summary,a")) return;

        /* prioritas: help → cheats → pause/Escape → aksi game */
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") { toggleCheats(); e.preventDefault(); return; }
        if (k === "p" || k === "P" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (ui.cheats) toggleCheats(false);
            else setPaused();
            e.preventDefault();
            return;
        }
        if (k === "r" || k === "R") { submitAction({ type: "restart" }); e.preventDefault(); return; }
        if (frozen()) { e.preventDefault(); return; }

        if (k >= "1" && k <= "9") {
            ui.kbd = true;
            ui.cursor = Number(k) - 1;
            submitAction({ type: "place", cell: ui.cursor });
            updateCursor();
            e.preventDefault();
            return;
        }
        switch (k) {
            case "ArrowLeft": case "ArrowRight": case "ArrowUp": case "ArrowDown": {
                ui.kbd = true;
                let r = Math.floor(ui.cursor / 3), c = ui.cursor % 3;
                if (k === "ArrowLeft") c = (c + 2) % 3;
                if (k === "ArrowRight") c = (c + 1) % 3;
                if (k === "ArrowUp") r = (r + 2) % 3;
                if (k === "ArrowDown") r = (r + 1) % 3;
                ui.cursor = r * 3 + c;
                updateCursor();
                e.preventDefault();
                break;
            }
            case "Enter": case " ":
                if (ui.kbd) { submitAction({ type: "place", cell: ui.cursor }); e.preventDefault(); }
                break;
            case "n": case "N": if (!online) submitAction({ type: "puzzle" }); break;
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerout", onOut);
    document.addEventListener("keydown", onKey);

    /* ---------- wiring room / solo ---------- */
    const subs = [];
    if (online) {
        subs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = initialState(); // host online round
            state.campaignMode = false;
            state.levelName = 'Online';
            publish();
            subs.push(room.onAction((action) => applyAction(action, 1)));
        } else {
            render(); // tampilkan "Waiting for host" sampai state pertama tiba
            // Firebase RTDB membuang key null dan array kosong saat menyimpan
            // state (mis. moves: [], winLine: null). Lengkapi dengan default
            // agar guest tidak crash saat merender state awal dari host.
            subs.push(room.onState((nextState) => {
                state = nextState ? { ...initialState(), ...nextState } : nextState;
                render();
            }));
        }
    } else {
        state = initialState();
        startCampaignLevel(currentLevelNum);
    }
    syncFreeze();

    return {
        destroy() {
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerover", onOver);
            root.removeEventListener("pointerout", onOut);
            document.removeEventListener("keydown", onKey);
            subs.forEach((off) => { if (typeof off === "function") off(); });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
