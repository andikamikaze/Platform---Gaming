/* =============================================================
   CHOMP - chocolate grid strategy game
   - Modes: soloBot (vs AI, easy/hard) and versusLocal (hot-seat)
   - Rules: bite a cell to remove it and all cells above/right.
            Poison is bottom-left; eating it loses.
   - AI: Easy random (avoids poison when possible), Hard optimal
         via memoized win/loss search (full coverage up to 8x10).
   - UI: createGameShell kit, board-top info/controls, overlays.
   ============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "chomp",
  name: "Chomp",
  category: "board",
  catLabel: "Board",
  desc: "Bite the chocolate grid, but never eat the poison square. Play hot-seat or beat the AI.",
  bg: ["#7c4a2d", "#d4a373"],
  bestKey: "chompBest",
};

const GAME_CSS = `
/* ---- chomp (.chomp-) ---- */
.game-app[data-chomp] { --chomp-choc: #8b5a2b; --chomp-choc-dark: #5c3317; --chomp-choc-light: #c68642; --chomp-poison: #6ee7b7; --chomp-poison-dark: #134e4a; --chomp-bite: rgba(255,248,220,.22); }
.game-app[data-chomp].game-fill > .chomp-board[data-board] {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  width: 100%;
  padding: 72px clamp(8px, 2vw, 20px) clamp(12px, 2vw, 20px);
  overflow: hidden;
  border: 1px solid var(--gui-line);
  border-radius: 12px;
  background:
    radial-gradient(ellipse at top, rgba(255,255,255,.08), transparent 55%),
    linear-gradient(180deg, #3b2414, #24140b);
}
.game-app[data-chomp].game-fill > .chomp-board[data-board]:has(.gui-ov:not([hidden])) {
  flex: 0 0 auto;
  min-height: min(70dvh, 620px);
}
.chomp-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: min(100%, 760px);
  max-width: 100%;
}
.chomp-status {
  margin: 0;
  min-height: 1.4em;
  font: 600 13px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #f5e6d3;
  text-align: center;
  text-wrap: balance;
}
.chomp-grid {
  display: grid;
  gap: clamp(3px, 0.7vw, 6px);
  width: min(100%, calc(72dvh * var(--chomp-aspect, 1.4)));
  max-width: 100%;
  padding: clamp(6px, 1vw, 10px);
  border-radius: 14px;
  background: rgba(0,0,0,.18);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.06);
  touch-action: manipulation;
  user-select: none;
}
.chomp-cell {
  appearance: none;
  position: relative;
  aspect-ratio: 1;
  min-width: 0;
  border: 1px solid rgba(60,30,12,.55);
  border-radius: clamp(6px, 1vw, 10px);
  background:
    linear-gradient(160deg, rgba(255,255,255,.18), rgba(255,255,255,0) 35%),
    linear-gradient(180deg, var(--chomp-choc-light), var(--chomp-choc) 45%, var(--chomp-choc-dark));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.18), 0 2px 0 rgba(0,0,0,.12);
  cursor: pointer;
  padding: 0;
  transition: transform .08s ease, filter .12s ease, opacity .18s ease;
}
.chomp-cell:hover:not(:disabled):not(.chomp-empty):not(.chomp-biting) {
  filter: brightness(1.06);
}
.chomp-cell:focus-visible {
  outline: 2px solid #fde68a;
  outline-offset: 1px;
  z-index: 2;
}
.chomp-cell.chomp-empty {
  visibility: hidden;
  pointer-events: none;
}
.chomp-cell.chomp-poison {
  background:
    radial-gradient(circle at 35% 30%, rgba(255,255,255,.45), rgba(255,255,255,0) 28%),
    linear-gradient(180deg, #86efac, #34d399 45%, #0f766e);
  border-color: rgba(19,78,74,.7);
}
.chomp-cell.chomp-poison .chomp-skull {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #134e4a;
  text-shadow: 0 1px 0 rgba(255,255,255,.35);
  pointer-events: none;
}
.chomp-cell.chomp-poison .chomp-skull svg {
  width: 52%;
  height: 52%;
  display: block;
  stroke: currentColor;
  fill: none;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.chomp-cell.chomp-preview {
  filter: brightness(1.18) saturate(.95);
  box-shadow: inset 0 0 0 2px rgba(255,248,220,.7), 0 0 0 1px rgba(255,248,220,.2);
}
.chomp-cell.chomp-preview::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, rgba(255,248,220,.28), rgba(255,248,220,.05));
}
.chomp-cell.chomp-poison.chomp-preview {
  box-shadow: inset 0 0 0 2px rgba(254,240,138,.85), 0 0 0 1px rgba(254,240,138,.3);
}
.chomp-cell.chomp-biting {
  animation: chomp-bite .28s ease forwards;
  pointer-events: none;
}
@keyframes chomp-bite {
  0% { transform: scale(1); opacity: 1; filter: brightness(1.2); }
  60% { transform: scale(.92); opacity: .55; filter: brightness(1.35); }
  100% { transform: scale(.75); opacity: 0; }
}
.chomp-cell:disabled { cursor: default; }
.chomp-legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px 14px;
  font: 600 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgba(245,230,211,.82);
}
.chomp-legend span { display: inline-flex; align-items: center; gap: 6px; }
.chomp-swatch {
  width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(255,255,255,.2);
}
.chomp-swatch.choc { background: linear-gradient(180deg, #c68642, #8b5a2b); }
.chomp-swatch.poison { background: linear-gradient(180deg, #86efac, #0f766e); }
.chomp-swatch.preview { background: rgba(255,248,220,.45); }
.game-app[data-chomp] [data-chomp-select] {
  max-width: 124px;
  font: inherit;
  color: inherit;
  background: transparent;
  border: 0;
  padding: 0;
}
.game-app[data-chomp] [data-chomp-select] option { color: #111; }
@media (max-width: 640px) {
  .game-app[data-chomp].game-fill > .chomp-board[data-board] { padding: 96px 6px 8px; }
  .chomp-grid { width: min(100%, 58dvh); gap: 3px; padding: 5px; }
  .chomp-status { font-size: 12px; }
  .chomp-legend { font-size: 10px; gap: 8px 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .chomp-cell, .chomp-cell.chomp-biting { animation: none !important; transition: none !important; }
}
`;

const SIZES = [
  { rows: 3, cols: 4, label: "3 x 4" },
  { rows: 4, cols: 5, label: "4 x 5" },
  { rows: 5, cols: 7, label: "5 x 7" },
  { rows: 6, cols: 8, label: "6 x 8" },
  { rows: 8, cols: 10, label: "8 x 10" },
];

const STORE = {
  best: "chompBest",
  stats: "chompStats",
  settings: "chompSettings",
};

const SKULL_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a7 7 0 0 0-7 7c0 2.3 1.1 4.3 2.8 5.6V18a1 1 0 0 0 1 1h1v2h2v-2h1v2h2v-2h1a1 1 0 0 0 1-1v-2.4A7 7 0 0 0 19 10a7 7 0 0 0-7-7Z"/><path d="M9 10h.01M15 10h.01"/></svg>`;

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const val = JSON.parse(raw);
    return val && typeof val === "object" ? { ...fallback, ...val } : fallback;
  } catch { return fallback; }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function loadStats() {
  return loadJSON(STORE.stats, { wins: 0, losses: 0, games: 0, bestStreak: 0, streak: 0 });
}

function saveStats(stats) { saveJSON(STORE.stats, stats); }

function loadSettings() {
  const s = loadJSON(STORE.settings, { mode: "soloBot", difficulty: "hard", rows: 5, cols: 7 });
  const mode = s.mode === "versusLocal" ? "versusLocal" : "soloBot";
  const difficulty = s.difficulty === "easy" ? "easy" : "hard";
  const rows = clamp(Number(s.rows) || 5, 3, 8);
  const cols = clamp(Number(s.cols) || 7, 4, 10);
  return { mode, difficulty, rows, cols };
}

function saveSettings(s) { saveJSON(STORE.settings, s); }

function makeWidths(rows, cols) {
  return Array.from({ length: rows }, () => cols);
}

function cloneWidths(w) { return w.slice(); }

function isPoisonOnly(w) {
  for (let r = 0; r < w.length; r++) {
    if (r === 0) { if (w[r] > 1) return false; }
    else if (w[r] > 0) return false;
  }
  return true;
}

function isLegalMove(w, r, c) {
  return r >= 0 && c >= 0 && r < w.length && c < w[r];
}

function applyBite(w, r, c) {
  const next = cloneWidths(w);
  for (let i = r; i < next.length; i++) next[i] = Math.min(next[i], c);
  return next;
}

function remainingCount(w) {
  let n = 0;
  for (let i = 0; i < w.length; i++) n += w[i];
  return n;
}

function listLegalMoves(w, excludePoison = false) {
  const moves = [];
  for (let r = 0; r < w.length; r++) {
    for (let c = 0; c < w[r]; c++) {
      if (excludePoison && r === 0 && c === 0) continue;
      moves.push({ r, c });
    }
  }
  return moves;
}

/* ---------- AI: memoized win/loss search ---------- */
function stateKey(w) {
  let last = w.length;
  while (last > 0 && w[last - 1] === 0) last--;
  let s = "";
  for (let i = 0; i < last; i++) { if (i) s += ","; s += w[i]; }
  return s;
}

function findWinningMove(widths, memo) {
  const key = stateKey(widths);
  if (memo.has(key)) return memo.get(key);
  // Terminal: only poison remains => current player loses, no winning move.
  if (isPoisonOnly(widths)) { memo.set(key, null); return null; }
  // Try all legal moves except poison (eating poison is immediate loss).
  for (let r = 0; r < widths.length; r++) {
    for (let c = 0; c < widths[r]; c++) {
      if (r === 0 && c === 0) continue;
      const next = applyBite(widths, r, c);
      // If next is losing for opponent, this move wins.
      const oppWin = findWinningMove(next, memo);
      if (oppWin === null) {
        const move = { r, c };
        memo.set(key, move);
        return move;
      }
    }
  }
  memo.set(key, null);
  return null;
}

function pickAiMove(widths, difficulty, memo) {
  const legal = listLegalMoves(widths, true);
  if (!legal.length) return { r: 0, c: 0 }; // forced poison
  if (difficulty === "easy") {
    return legal[Math.floor(Math.random() * legal.length)];
  }
  // Hard: winning move if exists, else a reasonable non-poison move.
  const win = findWinningMove(widths, memo);
  if (win) return win;
  // Losing position: pick move that leaves most options / avoids poison soon.
  // Heuristic: prefer moves not creating poison-only and maximizing opponent responses.
  let best = legal[0], bestScore = -1;
  for (const m of legal) {
    const next = applyBite(widths, m.r, m.c);
    const replies = listLegalMoves(next, true).length;
    const score = replies + (isPoisonOnly(next) ? -999 : 0);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);

  const { onExit = () => {} } = context;
  const initialMode = (context.mode === "versusLocal" || context.mode === "local") ? "versusLocal" : "soloBot";
  const saved = loadSettings();
  const settings = { ...saved, mode: initialMode || saved.mode };

  let destroyed = false;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let resultOpen = false;
  let aiTimer = null;
  let animTimer = null;
  let round = 1;
  let totalTurns = 0;
  let widths = makeWidths(settings.rows, settings.cols);
  let turn = 0; // 0 = player1/you, 1 = player2/bot
  let phase = "playing"; // playing | anim | over
  let preview = null; // {r,c}
  let winner = null;
  let loser = null;
  let winReason = "";
  let cheated = false;
  let stats = loadStats();
  let best = 0;
  try { best = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch { best = 0; }
  const memo = new Map();

  function persistBest() {
    try { localStorage.setItem(META.bestKey, String(best)); } catch { /* ignore */ }
  }

  function playerName(idx) {
    if (settings.mode === "soloBot") return idx === 0 ? "You" : "Bot";
    return idx === 0 ? "P1" : "P2";
  }

  function currentName() { return playerName(turn); }

  function isHumanTurn() {
    if (phase !== "playing" || paused || helpOpen || cheatsOpen || resultOpen) return false;
    if (settings.mode === "versusLocal") return true;
    return turn === 0;
  }

  function isAiTurn() {
    return settings.mode === "soloBot" && turn === 1 && phase === "playing" && !paused;
  }

  const sizeOptions = SIZES.map((s) => `<option value="${s.rows}x${s.cols}">${s.label}</option>`).join("");

  const ui = createGameShell(root, {
    prefix: "chomp",
    boardClass: "chomp-board",
    category: context.category || META.category,
    hud: {},
    info: [
      { raw: `<span class="gui-chip"><span class="gui-chip-label">MODE</span> <select data-chomp-select data-mode aria-label="Mode"><option value="soloBot">Vs Bot</option><option value="versusLocal">2 Players</option></select></span>` },
      { raw: `<span class="gui-chip" data-diff-wrap><span class="gui-chip-label">AI</span> <select data-chomp-select data-diff aria-label="Difficulty"><option value="easy">Easy</option><option value="hard">Hard</option></select></span>` },
      { raw: `<span class="gui-chip"><span class="gui-chip-label">BOARD</span> <select data-chomp-select data-size aria-label="Board size">${sizeOptions}</select></span>` },
    ],
    controls: [
      { label: "New round", icon: "refresh", attrs: ' data-act="new"' },
      { label: "Hint", icon: "spark", attrs: ' data-act="hint"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "chomp-wrap" }, board);
        const status = mk("p", { class: "chomp-status", "data-status": "", "aria-live": "polite", text: "Bite the chocolate, but avoid the poison." }, wrap);
        const grid = mk("div", { class: "chomp-grid", "data-grid": "", role: "grid", "aria-label": "Chomp board" }, wrap);
        const legend = mk("div", { class: "chomp-legend" }, wrap);
        legend.innerHTML = `<span><i class="chomp-swatch choc"></i>Chocolate</span><span><i class="chomp-swatch poison"></i>Poison</span><span><i class="chomp-swatch preview"></i>Bite preview</span>`;
        return { wrap, status, grid, legend };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Desktop", items: [
            "Hover a chocolate square to preview the bite area.",
            "Click a square to chomp it. That square and all squares above and to the right are removed.",
            "Use New round to restart, or change mode, difficulty, and board size from the top bar.",
          ] },
          { title: "Mobile", items: [
            "Tap a square once to preview the bite area.",
            "Tap the same square again to confirm the bite.",
            "Tap a different square to move the preview before confirming.",
          ] },
          { title: "Rules", items: [
            "The bottom-left square is poison. The player who eats it loses.",
            "Players alternate turns. There is no pass.",
            "If your bite leaves only the poison square, your opponent is forced to eat it and you win.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        note: "Cheats are for practice and mark the round as assisted.",
        cardActions: [
          { key: "cheat", value: "hint", label: "Show best move", hint: "RUN" },
          { key: "cheat", value: "undo", label: "Undo last bite", hint: "RUN" },
          { key: "cheat", value: "auto", label: "Force AI move", hint: "RUN" },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      over: {
        title: '<span data-el="overTitle">Game over</span>',
        body: '<p data-el="overMsg"></p><div class="gui-stats"><div class="gui-stat-box"><u>Winner</u><b data-out="winner">-</b></div><div class="gui-stat-box"><u>Loser</u><b data-out="loser">-</b></div><div class="gui-stat-box"><u>Total turns</u><b data-out="turns">0</b></div></div>',
        primary: "Play again", primaryAction: "again",
        actions: [
          { label: "Change board", attrs: ' data-act="change-board"' },
          { label: "Main menu", attrs: ' data-act="main-menu"' },
        ],
      },
    },
  });

  const { grid, status } = ui;
  const modeSel = root.querySelector("[data-mode]");
  const diffSel = root.querySelector("[data-diff]");
  const sizeSel = root.querySelector("[data-size]");
  const diffWrap = root.querySelector("[data-diff-wrap]");
  const overTitle = root.querySelector('[data-el="overTitle"]');
  const overMsg = root.querySelector('[data-el="overMsg"]');

  modeSel.value = settings.mode;
  diffSel.value = settings.difficulty;
  sizeSel.value = `${settings.rows}x${settings.cols}`;

  let lastMoveSnapshot = null;

  function clearTimers() {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    if (animTimer) { clearTimeout(animTimer); animTimer = null; }
  }

  function setStatus(text) { status.textContent = text; }

  function syncHud() {
    ui.setChip("turn", currentName());
    ui.setChip("round", String(round));
    const wins = stats.wins || 0;
    const losses = stats.losses || 0;
    ui.setChip("score", `${wins}-${losses}`);
    ui.setChip("best", String(best));
    diffWrap.hidden = settings.mode !== "soloBot";
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
  }

  function buildGrid() {
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = `repeat(${settings.cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${settings.rows}, minmax(0, 1fr))`;
    grid.style.setProperty("--chomp-aspect", String(settings.cols / settings.rows));
    // Render top row first visually. Data r=0 is bottom.
    for (let vr = settings.rows - 1; vr >= 0; vr--) {
      for (let c = 0; c < settings.cols; c++) {
        const r = vr;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chomp-cell";
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.setAttribute("role", "gridcell");
        btn.setAttribute("aria-label", r === 0 && c === 0 ? "Poison square" : `Row ${r + 1}, column ${c + 1}`);
        if (r === 0 && c === 0) {
          btn.classList.add("chomp-poison");
          const skull = document.createElement("span");
          skull.className = "chomp-skull";
          skull.innerHTML = SKULL_SVG;
          btn.appendChild(skull);
        }
        grid.appendChild(btn);
      }
    }
  }

  function cellEl(r, c) {
    return grid.querySelector(`.chomp-cell[data-r="${r}"][data-c="${c}"]`);
  }

  function updateGrid() {
    const cells = grid.querySelectorAll(".chomp-cell");
    cells.forEach((el) => {
      const r = Number(el.dataset.r);
      const c = Number(el.dataset.c);
      const alive = c < widths[r];
      el.classList.toggle("chomp-empty", !alive);
      el.disabled = !alive || !isHumanTurn();
      const inPreview = !!preview && alive && r >= preview.r && c >= preview.c && c < widths[r];
      el.classList.toggle("chomp-preview", inPreview);
    });
  }

  function showOver() {
    resultOpen = true;
    overTitle.textContent = winner != null ? `${playerName(winner)} wins!` : "Game over";
    overMsg.textContent = winReason;
    root.querySelector('[data-out="winner"]').textContent = winner != null ? playerName(winner) : "-";
    root.querySelector('[data-out="loser"]').textContent = loser != null ? playerName(loser) : "-";
    root.querySelector('[data-out="turns"]').textContent = String(totalTurns);
    ui.show("over");
  }

  function hideOver() {
    resultOpen = false;
    ui.hide("over");
  }

  function endGame(winnerIdx, loserIdx, reason) {
    phase = "over";
    winner = winnerIdx;
    loser = loserIdx;
    winReason = reason;
    preview = null;
    clearTimers();
    if (!cheated && settings.mode === "soloBot") {
      if (winnerIdx === 0) {
        stats.wins += 1;
        stats.streak += 1;
        stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
        best = Math.max(best, stats.wins);
        persistBest();
      } else if (loserIdx === 0) {
        stats.losses += 1;
        stats.streak = 0;
      }
      stats.games += 1;
      saveStats(stats);
    } else if (!cheated) {
      stats.games += 1;
      saveStats(stats);
    }
    syncHud();
    updateGrid();
    setStatus(reason);
    showOver();
  }

  function scheduleAi() {
    clearTimers();
    if (!isAiTurn()) return;
    setStatus(`Bot is thinking...`);
    updateGrid();
    const delay = 500 + Math.floor(Math.random() * 500);
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (destroyed || !isAiTurn()) return;
      const move = pickAiMove(widths, settings.difficulty, memo);
      commitMove(move.r, move.c);
    }, delay);
  }

  function beginRound({ keepRound = false } = {}) {
    clearTimers();
    widths = makeWidths(settings.rows, settings.cols);
    phase = "playing";
    preview = null;
    winner = null;
    loser = null;
    winReason = "";
    cheated = false;
    lastMoveSnapshot = null;
    totalTurns = 0;
    turn = 0;
    if (!keepRound) round = 1;
    hideOver();
    buildGrid();
    syncHud();
    updateGrid();
    setStatus(`${currentName()} to move. Bite a chocolate square, but avoid the poison.`);
    maybeAfterTurn();
  }

  function maybeAfterTurn() {
    syncHud();
    updateGrid();
    if (phase !== "playing") return;
    if (isPoisonOnly(widths)) {
      // Current player is forced to eat poison.
      const wIdx = 1 - turn;
      const lIdx = turn;
      endGame(wIdx, lIdx, `${playerName(lIdx)} is forced to eat the poison square. ${playerName(wIdx)} wins!`);
      return;
    }
    if (isAiTurn()) scheduleAi();
    else setStatus(`${currentName()} to move. ${preview ? "Tap the highlighted area again to confirm." : "Select a square to preview the bite."}`);
  }

  function commitMove(r, c) {
    if (destroyed || phase !== "playing") return;
    if (!isLegalMove(widths, r, c)) return;
    if (paused) return;

    lastMoveSnapshot = { widths: cloneWidths(widths), turn, totalTurns, round, phase };
    preview = null;
    phase = "anim";
    clearTimers();
    totalTurns += 1;

    const biteCells = [];
    for (let rr = r; rr < settings.rows; rr++) {
      for (let cc = c; cc < widths[rr]; cc++) {
        const el = cellEl(rr, cc);
        if (el) biteCells.push(el);
      }
    }
    biteCells.forEach((el) => el.classList.add("chomp-biting"));
    setStatus(`${currentName()} chomps row ${r + 1}, column ${c + 1}.`);
    updateGrid();

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delay = reduceMotion ? 0 : 280;
    animTimer = setTimeout(() => {
      animTimer = null;
      if (destroyed) return;
      biteCells.forEach((el) => el.classList.remove("chomp-biting"));

      if (r === 0 && c === 0) {
        // Current player ate poison.
        const lIdx = turn;
        const wIdx = 1 - turn;
        endGame(wIdx, lIdx, `${playerName(lIdx)} ate the poison square. ${playerName(wIdx)} wins!`);
        return;
      }

      widths = applyBite(widths, r, c);
      const mover = turn;
      turn = 1 - turn;
      phase = "playing";

      if (isPoisonOnly(widths)) {
        // Opponent forced to eat poison next; resolve now with clear message.
        endGame(mover, turn, `${playerName(turn)} is forced to eat the poison square. ${playerName(mover)} wins!`);
        return;
      }
      maybeAfterTurn();
    }, delay);
  }

  function handleCellActivate(r, c) {
    if (!isHumanTurn()) return;
    if (!isLegalMove(widths, r, c)) return;
    if (preview && preview.r === r && preview.c === c) {
      commitMove(r, c);
      return;
    }
    preview = { r, c };
    const count = (() => { let n = 0; for (let rr = r; rr < settings.rows; rr++) n += Math.max(0, widths[rr] - c); return n; })();
    const poisonWarn = (r === 0 && c === 0) ? " This is the poison square." : "";
    setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}. ${poisonWarn || "Tap or click again to confirm."}`);
    updateGrid();
  }

  function clearPreview() {
    if (!preview) return;
    preview = null;
    updateGrid();
    if (phase === "playing") setStatus(`${currentName()} to move. Select a square to preview the bite.`);
  }

  function newRound(keepSettings = true) {
    if (!keepSettings) {
      settings.rows = 5; settings.cols = 7;
      sizeSel.value = "5x7";
    }
    round += 1;
    beginRound({ keepRound: true });
  }

  function applySettingsChange() {
    memo.clear();
    saveSettings(settings);
    round = 1;
    beginRound({ keepRound: true });
  }

  function openHelp(open) {
    helpOpen = typeof open === "boolean" ? open : !helpOpen;
    if (helpOpen) { cheatsOpen = false; ui.hide("cheats"); }
    helpOpen ? ui.show("help") : ui.hide("help");
    updateGrid();
    if (!helpOpen && phase === "playing") maybeAfterTurn();
  }

  function openCheats(open) {
    cheatsOpen = typeof open === "boolean" ? open : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; ui.hide("help"); }
    cheatsOpen ? ui.show("cheats") : ui.hide("cheats");
    updateGrid();
    if (!cheatsOpen && phase === "playing") maybeAfterTurn();
  }

  function setPaused(next) {
    const want = typeof next === "boolean" ? next : !paused;
    if (want === paused) return;
    paused = want;
    if (paused) {
      clearTimers();
      ui.show("pause");
      setStatus("Paused.");
    } else {
      ui.hide("pause");
      if (phase === "playing") maybeAfterTurn();
    }
    syncHud();
    updateGrid();
  }

  function doHint() {
    if (phase !== "playing") return;
    const move = findWinningMove(widths, memo);
    if (move) {
      preview = { r: move.r, c: move.c };
      setStatus(`Hint: biting row ${move.r + 1}, column ${move.c + 1} is a winning move.`);
    } else {
      const legal = listLegalMoves(widths, true);
      if (!legal.length) { setStatus("No moves left. The poison is unavoidable."); return; }
      const fallback = legal[Math.floor(Math.random() * legal.length)];
      preview = { r: fallback.r, c: fallback.c };
      setStatus("Hint: you are in a losing position. Try to prolong the game.");
    }
    cheated = true;
    updateGrid();
  }

  function undoLast() {
    if (!lastMoveSnapshot) { setStatus("No move to undo."); return; }
    clearTimers();
    widths = cloneWidths(lastMoveSnapshot.widths);
    turn = lastMoveSnapshot.turn;
    totalTurns = lastMoveSnapshot.totalTurns;
    phase = "playing";
    preview = null;
    winner = null;
    loser = null;
    winReason = "";
    cheated = true;
    hideOver();
    syncHud();
    updateGrid();
    setStatus(`Undid last bite. ${currentName()} to move.`);
  }

  function handleCheat(value) {
    if (value === "hint") { doHint(); return; }
    if (value === "undo") { undoLast(); return; }
    if (value === "auto") {
      if (phase !== "playing") return;
      cheated = true;
      const move = pickAiMove(widths, "hard", memo);
      commitMove(move.r, move.c);
    }
  }

  function onGridClick(e) {
    const cell = e.target.closest(".chomp-cell");
    if (!cell) return;
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    handleCellActivate(r, c);
  }

  function onGridMove(e) {
    if (!isHumanTurn()) return;
    const cell = e.target.closest(".chomp-cell");
    if (!cell) { /* keep preview on mouseleave? no */ return; }
    if (e.pointerType && e.pointerType !== "mouse") return;
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    if (!isLegalMove(widths, r, c)) return;
    if (preview && preview.r === r && preview.c === c) return;
    preview = { r, c };
    const count = (() => { let n = 0; for (let rr = r; rr < settings.rows; rr++) n += Math.max(0, widths[rr] - c); return n; })();
    setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}. Click to confirm.`);
    updateGrid();
  }

  function onGridLeave(e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    // On desktop, clear hover preview when leaving grid to avoid stale confirmation target.
    if (phase === "playing" && isHumanTurn()) clearPreview();
  }

  function handleClick(e) {
    const actionEl = e.target.closest("[data-act],[data-ui-action],[data-cheat]");
    if (!actionEl) return;
    if (actionEl.closest("[data-cheat]") && actionEl.dataset.cheat) {
      handleCheat(actionEl.dataset.cheat);
      return;
    }
    const act = actionEl.dataset.act || actionEl.dataset.uiAction;
    if (!act) return;
    if (act === "help") { openHelp(); return; }
    if (act === "help-close") { openHelp(false); return; }
    if (act === "cheats") { openCheats(); return; }
    if (act === "cheat-close") { openCheats(false); return; }
    if (act === "pause") { if (!resultOpen) setPaused(!paused); return; }
    if (act === "resume") { setPaused(false); return; }
    if (act === "restart" || act === "new" || act === "again") {
      if (paused) setPaused(false);
      round += 1;
      beginRound({ keepRound: true });
      return;
    }
    if (act === "exit") { onExit(); return; }
    if (act === "hint") { doHint(); return; }
    if (act === "change-board") {
      hideOver();
      setStatus("Choose a board size, mode, or difficulty, then start a new round.");
      // Focus size select for quick change.
      sizeSel.focus?.();
      return;
    }
    if (act === "main-menu") { onExit(); return; }
  }

  function handleChange(e) {
    const t = e.target;
    if (t === modeSel) {
      settings.mode = t.value === "versusLocal" ? "versusLocal" : "soloBot";
      applySettingsChange();
      return;
    }
    if (t === diffSel) {
      settings.difficulty = t.value === "easy" ? "easy" : "hard";
      saveSettings(settings);
      memo.clear();
      setStatus(`Difficulty set to ${settings.difficulty}.`);
      if (isAiTurn()) scheduleAi();
      return;
    }
    if (t === sizeSel) {
      const [r, c] = t.value.split("x").map(Number);
      settings.rows = clamp(r || 5, 3, 8);
      settings.cols = clamp(c || 7, 4, 10);
      applySettingsChange();
    }
  }

  function handleKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    if (k === "h") { e.preventDefault(); openHelp(); return; }
    if (k === "c") { e.preventDefault(); openCheats(); return; }
    if (k === "p") { e.preventDefault(); if (!resultOpen) setPaused(!paused); return; }
    if (k === "r") { e.preventDefault(); round += 1; beginRound({ keepRound: true }); return; }
    if (k === "escape") {
      if (helpOpen) { openHelp(false); e.preventDefault(); return; }
      if (cheatsOpen) { openCheats(false); e.preventDefault(); return; }
      if (paused) { setPaused(false); e.preventDefault(); return; }
    }
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("change", handleChange);
  grid.addEventListener("click", onGridClick);
  grid.addEventListener("pointermove", onGridMove);
  grid.addEventListener("pointerleave", onGridLeave);
  document.addEventListener("keydown", handleKey);

  beginRound({ keepRound: true });

  return {
    destroy() {
      destroyed = true;
      clearTimers();
      root.removeEventListener("click", handleClick);
      root.removeEventListener("change", handleChange);
      grid.removeEventListener("click", onGridClick);
      grid.removeEventListener("pointermove", onGridMove);
      grid.removeEventListener("pointerleave", onGridLeave);
      document.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
      root.replaceChildren();
    },
  };
}
