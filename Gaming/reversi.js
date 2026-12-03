/* ==== GAME: reversi.js ==== */

/* =============================================================
REVERSI (OTHELLO) â€” ESM / mount() template
8x8 green-felt board, black (you) vs white (AI). Standard
8-direction flips, legal-move rings, auto pass, game ends
when neither side can move. AI = greedy weight matrix (corners
best, X-squares worst) + flips, 600ms think delay; Easy =
random legal move. Inline SVG, CSS flip animation. No canvas,
no emoji, no external assets.

Layout: single HUD bar + fill-height board + internal help,
cheat, pause and result overlays. Engine rules unchanged.
============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- reversi (.rv-) ---- */
.game-app[data-rv].game-fill{display:flex;flex-direction:column;gap:10px;width:100%;max-width:620px;margin:0 auto;min-height:0}
.game-app[data-rv] > .rv-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:min(60vh,480px);width:100%;padding:60px 8px 8px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.rv .rv-wrap{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:0;min-height:0}
.rv .rv-svg{display:block;width:auto;height:100%;max-width:100%;max-height:100%;aspect-ratio:1/1;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.rv .rv-cell{cursor:pointer}
.rv .rv-cell.rv-play{cursor:pointer}
.rv .rv-disc{stroke-width:2}
.rv .rv-disc.rv-b{fill:#0d1526;stroke:#33415e}
.rv .rv-disc.rv-w{fill:#f4f6fb;stroke:#b9c2d4}
.rv .rv-ring{fill:none;stroke:rgba(255,255,255,.9);stroke-width:4;pointer-events:none}
.rv .rv-hint{fill:#facc15;opacity:.95;pointer-events:none}
.rv .rv-cursor{fill:none;stroke:#fde047;stroke-width:3;rx:6;ry:6}
.rv .rv-marker{fill:#facc15}
.rv .rv-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);padding:7px 12px;border-radius:999px;background:rgba(13,21,38,.82);color:#fff;font:600 12px/1.2 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .18s ease;white-space:nowrap;z-index:2}
.rv .rv-toast.rv-on{opacity:1}
.rv .rv-think{opacity:.75}
.rv .rv-win{color:var(--gui-green,#16a34a)}
.rv .rv-lose{color:var(--gui-red,#dc2626)}
.rv .rv-pop{animation:rv-pop .18s ease-out;transform-box:fill-box;transform-origin:center}
.rv .rv-flip{animation:rv-flip .3s ease;transform-box:fill-box;transform-origin:center}
@keyframes rv-pop{0%{transform:scale(.35);opacity:.4}100%{transform:scale(1);opacity:1}}
@keyframes rv-flip{0%{transform:scaleX(1)}50%{transform:scaleX(.08)}100%{transform:scaleX(1)}}
@media (max-width:640px){
  .game-app[data-rv].game-fill{gap:8px;max-width:100%}
  .game-app[data-rv] > .rv-panel[data-board]{padding:76px 4px 4px;border-radius:10px;min-height:min(56vh,420px)}
  .rv .rv-toast{font-size:11px;bottom:8px}
}
`;

export const META = {
    id: "reversi",
    name: "Reversi",
    category: "board",
    catLabel: "Board",
    desc: "Flip AI discs by trapping them between yours. Most discs wins.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true"><rect x="5" y="5" width="38" height="38" rx="6" fill="#2f7d4f"/><circle cx="17" cy="17" r="6.5" fill="#f4f6fb"/><circle cx="31" cy="17" r="6.5" fill="#0d1526"/><circle cx="17" cy="31" r="6.5" fill="#0d1526"/><circle cx="31" cy="31" r="6.5" fill="#f4f6fb"/></svg>',
    bg: ["#bbf7d0", "#4ade80"],
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { onExit = () => { } } = context;
    const $ = (s, r) => (r || root).querySelector(s);

    /* ---------- first-run internal help ---------- */
    const HELP_KEY = "reversiHelpSeen";
    let seenHelp = true;
    try { seenHelp = localStorage.getItem(HELP_KEY) === "1"; } catch (_) { seenHelp = true; }
    let helpOpen = !seenHelp;
    if (!seenHelp) {
        try { localStorage.setItem(HELP_KEY, "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "rv",
      boardClass: "rv-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["round", "score", "best"],
        values: { turn: "Your turn" },
      },
      info: [
        { raw: '<span class="gui-chip">YOU <b data-hud="you">2</b></span>' },
        { raw: '<span class="gui-chip">AI <b data-hud="ai">2</b></span>' },
      ],
      controls: [
        { label: "AI: Greedy", attrs: ' data-act="diff" data-ui-action="diff" title="Toggle AI difficulty"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "rv-wrap" }, board);
          const svg = mk("svg", { class: "rv-svg", viewBox: "0 0 464 464", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Reversi board" }, wrap);
          mk("rect", { x: 4, y: 4, width: 456, height: 456, rx: 10, fill: "none", stroke: "#17472f", "stroke-width": 5 }, svg);
          for (const cls of ["rv-cells", "rv-rings", "rv-hints", "rv-discs"]) mk("g", { class: cls }, svg);
          mk("rect", { class: "rv-cursor", width: 56, height: 56, "pointer-events": "none", hidden: "" }, svg);
          mk("circle", { class: "rv-marker", r: 5, "pointer-events": "none", style: "display:none" }, svg);
          mk("div", { class: "rv-toast" }, wrap);
          return { svg };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p data-el="ovReason"></p>',
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "auto", label: "Auto-play your moves" },
            { key: "cheat", value: "hint", label: "Reveal AI best reply" },
          ],
          cardActions: [
            { key: "act", value: "cheat-flip", label: "Flip a random AI disc" },
            { key: "act", value: "cheat-win", label: "Win instantly" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click any ringed cell to place a black disc.",
              '<span class="gui-kbd">← ↑ → ↓</span> move the cursor, <span class="gui-kbd">Enter</span> place a disc.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap a ringed cell; rings mark every legal move.",
              "Use the HUD buttons for Help, Cheats, Pause, Restart and Exit.",
            ] },
            { title: "Rules", items: [
              "You play black and move first; the AI plays white.",
              "A move flips every AI disc trapped in a straight line between your new disc and another of yours.",
              "If a side has no legal move its turn passes automatically.",
              "The game ends when neither side can move; most discs wins. Corners are the strongest squares.",
              "Cheats: auto-play, reveal the AI reply, flip a disc or win instantly.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });
    const mk = ui.mk;

    /* ---------- element refs ---------- */
    const gCells = $(".rv-cells");
    const gRings = $(".rv-rings");
    const gHints = $(".rv-hints");
    const gDiscs = $(".rv-discs");
    const marker = $(".rv-marker");
    const cursorEl = $(".rv-cursor");
    const toastEl = $(".rv-toast");
    const hud = {
        you: $('[data-hud="you"]'),
        ai: $('[data-hud="ai"]'),
        turn: $('[data-hud="turn"]'),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const ovTitle = $('[data-el="ovTitle"]', ov.over);
    const ovReason = $('[data-el="ovReason"]', ov.over);
    const diffBtn = $('[data-act="diff"]');
    const diffLabel = diffBtn.querySelector(".gui-btn-label");
    const pauseBtn = $("[data-pause]");

    const N = 8,
        CELL = 56,
        PAD = 8;
    const cxOf = (c) => PAD + CELL * c + CELL / 2;
    const cyOf = (r) => PAD + CELL * r + CELL / 2;
    const DIRS = [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 0],
        [1, 1],
    ];
    const WT = [
        [120, -20, 20, 5, 5, 20, -20, 120],
        [-20, -40, -5, -5, -5, -5, -40, -20],
        [20, -5, 15, 3, 3, 15, -5, 20],
        [5, -5, 3, 3, 3, 3, -5, 5],
        [5, -5, 3, 3, 3, 3, -5, 5],
        [20, -5, 15, 3, 3, 15, -5, 20],
        [-20, -40, -5, -5, -5, -5, -40, -20],
        [120, -20, 20, 5, 5, 20, -20, 120],
    ];

    /* ---------- state ---------- */
    let grid,
        discEls,
        cellEls,
        turn,
        over,
        started = true,
        active = true,
        alive = true;
    let diff = "greedy";
    let resultOpen = false;
    let cheatsOpen = false;
    let paused = false;
    let kb = false;
    let cursor = 3 * N + 3;
    const cheats = { auto: false, hint: false };

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so the AI / flip animations never jump ahead. */
    let timerSeq = 0;
    const timers = new Map();
    let deferred = [];
    let frozen = false;
    let pauseStart = 0, pauseOffset = 0;
    const perfNow = () => performance.now() - pauseOffset;

    function clearLater(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferred = deferred.filter((t) => t.key !== key);
    }
    function later(fn, ms, key) {
        if (key !== undefined) clearLater(key);
        const idKey = key === undefined ? ++timerSeq : key;
        if (frozen) { deferred.push({ key: idKey, fn, wait: Math.max(0, ms) }); return idKey; }
        const id = setTimeout(() => {
            timers.delete(idKey);
            if (alive && !frozen) fn();
        }, ms);
        timers.set(idKey, { id, due: Date.now() + ms, fn });
        return idKey;
    }
    function clearTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferred = [];
    }
    function freezeTimers() {
        if (frozen) return;
        frozen = true;
        pauseStart = performance.now();
        const now = Date.now();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferred.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function thawTimers() {
        if (!frozen) return;
        if (pauseStart) pauseOffset += performance.now() - pauseStart;
        pauseStart = 0;
        frozen = false;
        const queue = deferred;
        deferred = [];
        for (const t of queue) later(t.fn, t.wait, t.key);
    }

    /* ---------- cells ---------- */
    cellEls = [];
    for (let r = 0; r < N; r++) {
        cellEls.push([]);
        for (let c = 0; c < N; c++) {
            const rc = mk(
                "rect",
                {
                    x: PAD + CELL * c,
                    y: PAD + CELL * r,
                    width: CELL,
                    height: CELL,
                    fill: (r + c) % 2 ? "#357f56" : "#3a8a5f",
                    class: "rv-cell",
                },
                gCells,
            );
            rc.addEventListener("pointerdown", () => humanPlay(r, c));
            cellEls[r].push(rc);
        }
    }

    /* ---------- rules (unchanged engine) ---------- */
    function flipsFor(r, c, p) {
        if (grid[r][c]) return null;
        let all = null;
        for (const d of DIRS) {
            let rr = r + d[0],
                cc = c + d[1];
            const line = [];
            while (
                rr >= 0 &&
                rr < N &&
                cc >= 0 &&
                cc < N &&
                grid[rr][cc] === 3 - p
            ) {
                line.push([rr, cc]);
                rr += d[0];
                cc += d[1];
            }
            if (
                line.length &&
                rr >= 0 &&
                rr < N &&
                cc >= 0 &&
                cc < N &&
                grid[rr][cc] === p
            ) {
                if (!all) all = [];
                all = all.concat(line);
            }
        }
        return all;
    }

    function legalMoves(p) {
        const out = [];
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const f = flipsFor(r, c, p);
                if (f) out.push({ r, c, flips: f });
            }
        return out;
    }

    function counts() {
        let b = 0,
            w = 0;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                if (grid[r][c] === 1) b++;
                else if (grid[r][c] === 2) w++;
            }
        return { b, w };
    }

    function bestMove(list) {
        let best = -Infinity, pick = list[0];
        for (const m of list) {
            const s = WT[m.r][m.c] * 3 + m.flips.length;
            if (s > best) { best = s; pick = m; }
        }
        return pick;
    }

    /* ---------- rendering ---------- */
    function syncDiscs(flips, pr, pc) {
        const fmap = new Map();
        if (flips)
            flips.forEach((f, i) => fmap.set(f[0] + "_" + f[1], i));
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const v = grid[r][c];
                let el = discEls[r][c];
                if (!v) {
                    if (el) {
                        el.remove();
                        discEls[r][c] = null;
                    }
                    continue;
                }
                if (!el) {
                    el = mk(
                        "circle",
                        {
                            cx: cxOf(c),
                            cy: cyOf(r),
                            r: 23,
                            class: "rv-disc " + (v === 1 ? "rv-b" : "rv-w"),
                        },
                        gDiscs,
                    );
                    discEls[r][c] = el;
                    if (pr === r && pc === c) el.classList.add("rv-pop");
                    continue;
                }
                const idx = fmap.get(r + "_" + c);
                if (idx !== undefined) {
                    const to = v;
                    later(() => el.classList.add("rv-flip"), idx * 45);
                    later(
                        () => {
                            el.style.fill = to === 1 ? "#0d1526" : "#f4f6fb";
                            el.style.stroke = to === 1 ? "#33415e" : "#b9c2d4";
                        },
                        idx * 45 + 150,
                    );
                    later(
                        () => {
                            el.classList.remove("rv-flip");
                            el.setAttribute(
                                "class",
                                "rv-disc " + (to === 1 ? "rv-b" : "rv-w"),
                            );
                            el.style.fill = "";
                            el.style.stroke = "";
                        },
                        idx * 45 + 330,
                    );
                } else {
                    el.setAttribute(
                        "class",
                        "rv-disc " + (v === 1 ? "rv-b" : "rv-w"),
                    );
                }
            }
    }

    function renderRings() {
        gRings.innerHTML = "";
        const play = active && started && !over && turn === 1 && !frozen;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++) {
                const legal = play && !!flipsFor(r, c, 1);
                cellEls[r][c].classList.toggle("rv-play", legal);
                if (legal)
                    mk(
                        "circle",
                        { cx: cxOf(c), cy: cyOf(r), r: 9, class: "rv-ring" },
                        gRings,
                    );
            }
        gHints.innerHTML = "";
        if (cheats.hint && play) {
            const ms = legalMoves(1);
            if (ms.length) {
                const m = bestMove(ms);
                mk(
                    "circle",
                    { cx: cxOf(m.c), cy: cyOf(m.r), r: 6, class: "rv-hint" },
                    gHints,
                );
            }
        }
        renderCursor();
    }

    function renderCursor() {
        cursorEl.hidden = !kb || frozen || over || turn !== 1;
        cursorEl.setAttribute("x", PAD + CELL * (cursor & 7));
        cursorEl.setAttribute("y", PAD + CELL * (cursor >> 3));
    }

    function setMarker(r, c) {
        marker.setAttribute("cx", cxOf(c));
        marker.setAttribute("cy", cyOf(r));
        marker.style.display = "";
    }

    function updateHud() {
        const n = counts();
        hud.you.textContent = n.b;
        hud.ai.textContent = n.w;
        hud.turn.classList.remove("rv-think");
        if (over) hud.turn.textContent = "Game over";
        else if (turn === 1) hud.turn.textContent = "Your turn";
        else {
            hud.turn.textContent = "AI thinking";
            hud.turn.classList.add("rv-think");
        }
    }

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("rv-on");
        later(() => toastEl.classList.remove("rv-on"), 1600, "toast");
    }

    /* ---------- overlay / control wiring ---------- */
    function syncUI() {
        const freeze = helpOpen || cheatsOpen || paused;
        if (freeze && !frozen) freezeTimers();
        else if (!freeze && frozen) thawTimers();
        ov.over.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        cheatsOpen && cheatsOpenUiSync();
        renderRings();
    }

    function cheatsOpenUiSync() {
        root.querySelectorAll("[data-cheat]").forEach((input) => {
            const on = Boolean(cheats[input.dataset.cheat]);
            input.classList.toggle("on", on);
            const em = input.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncUI();
    }
    function toggleCheats(on) {
        if (!alive) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncUI();
        cheatsOpenUiSync();
        if (cheatsOpen && cheats.auto) armAuto();
    }
    function togglePause(on) {
        if (!alive) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        syncUI();
    }
    function toggleDiff() {
        diff = diff === "greedy" ? "easy" : "greedy";
        diffLabel.textContent = diff === "greedy" ? "Greedy" : "Easy";
        toast("AI difficulty: " + diffLabel.textContent + ".");
    }

    /* ---------- turn flow (unchanged engine) ---------- */
    function humanPlay(r, c) {
        if (!active || !started || over || turn !== 1 || frozen) return;
        const f = flipsFor(r, c, 1);
        if (!f) return;
        place(r, c, 1, f);
    }

    function place(r, c, p, flips) {
        grid[r][c] = p;
        for (const f of flips) grid[f[0]][f[1]] = p;
        syncDiscs(flips, r, c);
        setMarker(r, c);
        updateHud();
        advance(p);
    }

    function advance(p) {
        const o = 3 - p;
        const mo = legalMoves(o);
        if (mo.length) {
            turn = o;
            renderRings();
            updateHud();
            if (o === 2) later(aiMove, 600, "ai");
            else armAuto();
            return;
        }
        const mp = legalMoves(p);
        if (mp.length) {
            toast(
                o === 1
                    ? "You have no legal moves. Your turn passes."
                    : "The AI has no legal moves. It passes.",
            );
            turn = p;
            renderRings();
            updateHud();
            if (p === 2) later(aiMove, 1100, "ai");
            else armAuto();
            return;
        }
        endGame();
    }

    /* ---------- AI ---------- */
    function aiMove() {
        if (!active || over || turn !== 2 || frozen) return;
        const ms = legalMoves(2);
        if (!ms.length) return;
        let pick;
        if (diff === "easy") {
            pick = ms[Math.floor(Math.random() * ms.length)];
        } else {
            let best = -Infinity;
            for (const m of ms) {
                const s = WT[m.r][m.c] * 3 + m.flips.length;
                if (s > best) {
                    best = s;
                    pick = m;
                }
            }
        }
        place(pick.r, pick.c, 2, pick.flips);
    }

    function armAuto() {
        if (!cheats.auto || frozen || over || !active || turn !== 1) return;
        later(autoPlay, 420, "auto");
    }
    function autoPlay() {
        if (!alive || !active || over || turn !== 1 || frozen) return;
        const ms = legalMoves(1);
        if (!ms.length) return;
        const m = bestMove(ms);
        place(m.r, m.c, 1, m.flips);
    }

    function cheatFlip() {
        if (over) return;
        const whites = [];
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                if (grid[r][c] === 2) whites.push([r, c]);
        if (!whites.length) { toast("No AI discs to flip."); return; }
        const [r, c] = whites[Math.floor(Math.random() * whites.length)];
        grid[r][c] = 1;
        syncDiscs(null, -1, -1);
        updateHud();
        renderRings();
        toast("One AI disc flipped to black.");
    }
    function cheatWin() {
        if (over) return;
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                if (grid[r][c] === 2) grid[r][c] = 1;
        syncDiscs(null, -1, -1);
        updateHud();
        cheatsOpen = false;
        endGame();
        syncUI();
    }

    /* ---------- end ---------- */
    function endGame() {
        over = true;
        renderRings();
        updateHud();
        later(showOver, 750, "over");
    }

    function showOver() {
        if (!over || !alive) return;
        resultOpen = true;
        const n = counts();
        const final = "Final score: you " + n.b + " - " + n.w + " AI.";
        ovTitle.classList.remove("mgp-win", "mgp-lose", "rv-win", "rv-lose");
        if (n.b > n.w) {
            ovTitle.textContent = "You win";
            ovTitle.classList.add("mgp-win", "rv-win");
            ovReason.textContent = "You hold the majority of discs. " + final;
        } else if (n.w > n.b) {
            ovTitle.textContent = "AI wins";
            ovTitle.classList.add("mgp-lose", "rv-lose");
            ovReason.textContent = "The AI holds the majority of discs. " + final;
        } else {
            ovTitle.textContent = "Draw";
            ovReason.textContent = "Discs are split evenly, 32 - 32.";
        }
        syncUI();
    }

    /* ---------- round management ---------- */
    function resetBoard() {
        grid = Array.from({ length: N }, () => new Array(N).fill(0));
        grid[3][3] = 2;
        grid[4][4] = 2; // white
        grid[3][4] = 1;
        grid[4][3] = 1; // black
        gDiscs.innerHTML = "";
        discEls = Array.from({ length: N }, () =>
            new Array(N).fill(null),
        );
        marker.style.display = "none";
        turn = 1;
        over = false;
        syncDiscs(null, -1, -1);
        renderRings();
        updateHud();
    }

    function newGame() {
        clearTimers();
        frozen = false;
        pauseStart = 0;
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        resultOpen = false;
        started = true;
        active = true;
        resetBoard();
        syncUI();
        cheatsOpenUiSync();
        root.focus({ preventScroll: true });
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); root.focus({ preventScroll: true }); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (k === "hint") renderRings();
                if (k === "auto" && cheats[k]) armAuto();
                cheatsOpenUiSync();
            }
            return;
        }
        if (t.closest("[data-pause]")) { togglePause(); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-resume]")) { togglePause(false); root.focus({ preventScroll: true }); return; }
        if (t.closest("[data-restart]")) { newGame(); root.focus({ preventScroll: true }); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "diff") toggleDiff();
            else if (a === "cheat-flip") cheatFlip();
            else if (a === "cheat-win") cheatWin();
            root.focus({ preventScroll: true });
        }
    }

    function handleChange(event) {
        const t = event.target;
        if (t.dataset && t.dataset.cheat) {
            cheats[t.dataset.cheat] = Boolean(t.checked);
            if (t.dataset.cheat === "hint") renderRings();
            if (t.dataset.cheat === "auto" && t.checked) armAuto();
        }
    }

    function handleKey(e) {
        if (!alive) return;
        const k = e.key;
        const code = e.code || "";
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        /* priority: help -> cheats -> pause -> Escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC") {
            if (!e.repeat && !helpOpen) toggleCheats();
            e.preventDefault(); return;
        }
        if (code === "KeyP") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            e.preventDefault(); return;
        }
        if (code === "KeyR") {
            if (!e.repeat && !helpOpen && !cheatsOpen) newGame();
            e.preventDefault(); return;
        }
        if (tag === "BUTTON") return;
        if (frozen) { e.preventDefault(); return; }
        if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight") {
            e.preventDefault();
            kb = true;
            let r = cursor >> 3, c = cursor & 7;
            if (k === "ArrowUp") r = Math.max(0, r - 1);
            else if (k === "ArrowDown") r = Math.min(N - 1, r + 1);
            else if (k === "ArrowLeft") c = Math.max(0, c - 1);
            else c = Math.min(N - 1, c + 1);
            cursor = r * N + c;
            renderCursor();
            return;
        }
        if (k === "Enter" || k === " ") {
            e.preventDefault();
            kb = true;
            humanPlay(cursor >> 3, cursor & 7);
        }
    }

    root.tabIndex = 0;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    root.addEventListener("keydown", handleKey);

    /* ---------- boot ---------- */
    resetBoard();
    syncUI();
    root.focus({ preventScroll: true });

    return {
        destroy() {
            alive = false;
            active = false;
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("keydown", handleKey);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
