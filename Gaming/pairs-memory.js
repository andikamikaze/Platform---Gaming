/* ==== GAME: pairs-memory.js ==== */

/* =============================================================
MEMORY MATCH - flip cards two at a time and find every pair
before the clock (90s) or the move budget (30) runs out.
8 pairs of SVG shapes on a 4x4 grid. Pure SVG, no emoji.
Singleplayer only. Uses shared game-ui shell.
============================================================= */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- pairs-memory (.mm-) ---- */
.mm.game-fill > .mm-board[data-board]{position:relative;flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:56px 12px 12px;border:1px solid var(--gui-line);border-radius:12px;background:#0b1020;overflow:hidden;container-type:size}
.mm .gui-board-top{z-index:3}
.mm [data-board] .gui-ov{z-index:4}
.mm-wrap{width:min(100cqw,100cqh,560px);height:min(100cqw,100cqh,560px);max-width:100%;max-height:100%;display:flex;align-items:center;justify-content:center}
.mm-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(6px,1.5cqmin,12px);width:100%;height:100%}
.mm-card{position:relative;width:100%;height:100%;min-width:0;min-height:0;border:0;border-radius:12px;background:#1b2547;padding:0;cursor:pointer;transition:transform .18s}
.mm-card:hover{transform:translateY(-2px)}
.mm-card:disabled,.mm-card.done{cursor:default}
.mm-face{position:absolute;inset:0;border-radius:12px;display:grid;place-items:center;backface-visibility:hidden;transition:opacity .2s}
.mm-face svg{width:min(72%,100%);height:min(72%,100%);display:block}
.mm-back svg{width:min(55%,100%);height:min(55%,100%)}
.mm-back{background:linear-gradient(135deg,#312e81,#4f46e5);opacity:1}
.mm-front{background:#0f1a33;border:2px solid #ffffff22;opacity:0}
.mm-card:not(.hidden) .mm-back{opacity:0}
.mm-card:not(.hidden) .mm-front{opacity:1}
.mm-card.done .mm-front{border-color:#34d39966;background:#0f2a1e}
.mm-shake{animation:mm-shake .35s ease}
@keyframes mm-shake{0%,100%{transform:translateX(0)}30%{transform:translateX(-6px)}70%{transform:translateX(6px)}}
@media (max-width:640px){
  .mm.game-fill > .mm-board[data-board]{padding:52px 8px 8px}
  .mm.game-fill > .mm-board[data-board]:not(:has(.gui-ov:not([hidden]))){flex:1 1 auto;min-height:0}
  .mm.game-fill > .mm-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;flex:0 0 auto;min-height:min(70dvh,620px)}
  .mm-wrap{width:min(100cqw,100cqh);height:min(100cqw,100cqh)}
}
@media (prefers-reduced-motion:reduce){
  .mm-card,.mm-face{transition:none !important}
  .mm-shake{animation:none !important}
}
`;


export const META = {
    id: "pairs-memory",
    name: "Pairs Memory",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Flip two cards at a time and find all 8 pairs before time runs out.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="17" height="24" rx="3" fill="#4f46e5"/><rect x="26" y="5" width="17" height="24" rx="3" fill="#f59e0b"/><rect x="5" y="31" width="17" height="12" rx="3" fill="#f59e0b"/><rect x="26" y="31" width="17" height="12" rx="3" fill="#4f46e5" stroke="none" transform="rotate(8 34 37)"/><text x="13.5" y="22" font-size="11" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">A</text><text x="34.5" y="22" font-size="11" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">a</text></svg>',
    bg: ["#c7d2fe", "#a5b4fc"],
};

/* ---------- pure logic (exposed via _test) ---------- */
const GRID = 4;
const PAIRS = 8;
const TIME_LIMIT = 90;
const MOVE_LIMIT = 30;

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

const SHAPES = [
    { id: "sun", color: "#fbbf24", body: '<circle cx="24" cy="24" r="13" fill="#fbbf24"/>' },
    { id: "moon", color: "#a5b4fc", body: '<path d="M30 8a16 16 0 1 0 10 28A18 18 0 0 1 30 8z" fill="#a5b4fc"/>' },
    { id: "tri", color: "#34d399", body: '<polygon points="24,9 39,38 9,38" fill="#34d399"/>' },
    { id: "dia", color: "#f472b6", body: '<polygon points="24,8 40,24 24,40 8,24" fill="#f472b6"/>' },
    { id: "star", color: "#facc15", body: '<polygon points="24,7 29,19 42,20 32,29 35,42 24,35 13,42 16,29 6,20 19,19" fill="#facc15"/>' },
    { id: "heart", color: "#f87171", body: '<path d="M24 40C10 30 6 22 6 16a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 6-4 14-18 24z" fill="#f87171"/>' },
    { id: "cross", color: "#60a5fa", body: '<path d="M19 8h10v11h11v10H29v11H19V29H8V19h11z" fill="#60a5fa"/>' },
    { id: "ring", color: "#2dd4bf", body: '<circle cx="24" cy="24" r="14" fill="none" stroke="#2dd4bf" stroke-width="8"/>' },
];

function makeDeck(rnd) {
    const deck = [];
    for (let p = 0; p < PAIRS; p++) { deck.push(p); deck.push(p); }
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
}

function newGame(rnd) {
    return { deck: makeDeck(rnd), open: [], matched: [], moves: 0, time: 0 };
}

function pick(g, idx) {
    if (idx < 0 || idx >= g.deck.length) return { g, ev: { type: "locked" } };
    if (g.matched.indexOf(idx) >= 0 || g.open.indexOf(idx) >= 0) return { g, ev: { type: "already" } };
    if (g.open.length >= 2) return { g, ev: { type: "locked" } };
    const g2 = { deck: g.deck, open: g.open.slice(), matched: g.matched.slice(), moves: g.moves, time: g.time };
    g2.open.push(idx);
    if (g2.open.length < 2) return { g: g2, ev: { type: "flip" } };
    g2.moves = g.moves + 1;
    const a = g2.open[0], b = g2.open[1];
    if (g2.deck[a] === g2.deck[b]) {
        g2.matched = g2.matched.concat(a, b);
        g2.open = [];
        return { g: g2, ev: { type: g2.matched.length === g2.deck.length ? "win" : "match" } };
    }
    return { g: g2, ev: { type: "miss" } };
}

function closeMiss(g) {
    return { deck: g.deck, open: [], matched: g.matched, moves: g.moves, time: g.time };
}
function isWin(g) { return g.matched.length === g.deck.length; }
function isLose(g) { return !isWin(g) && (g.moves >= MOVE_LIMIT || g.time >= TIME_LIMIT); }

export const _test = { GRID, PAIRS, TIME_LIMIT, MOVE_LIMIT, SHAPES, rng, makeDeck, newGame, pick, closeMiss, isWin, isLose };

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"pairs-memory"), GAME_CSS);
    const { onExit = () => {}, category = META.category } = context;
    const $ = (s, r) => (r || root).querySelector(s);
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    const ui = createGameShell(root, {
        prefix: "mm",
        boardClass: "mm-board",
        category,
        hud: {
            chips: [
                { key: "pairs", label: "PAIRS", value: `0/${PAIRS}` },
                { key: "moves", label: "MOVES", value: `0/${MOVE_LIMIT}` },
                { key: "time", label: "TIME", value: `${TIME_LIMIT}s` },
            ],
        },
        board: {
            type: "builder",
            build(board) {
                const wrap = document.createElement("div");
                wrap.className = "mm-wrap";
                const grid = document.createElement("div");
                grid.className = "mm-grid";
                grid.dataset.grid = "";
                wrap.append(grid);
                board.append(wrap);
                return { grid };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeAction: "help-close",
                sections: [
                    { title: "Desktop", items: [
                        "Click a card to flip it, or press <span class=\"gui-kbd\">1</span>-<span class=\"gui-kbd\">9</span>, <span class=\"gui-kbd\">0</span> for cards 1-10.",
                        "Two matching shapes stay open; a mismatch flips back after a short pause.",
                        "<span class=\"gui-kbd\">H</span> help, <span class=\"gui-kbd\">C</span> cheats, <span class=\"gui-kbd\">P</span> pause, <span class=\"gui-kbd\">R</span> restart, <span class=\"gui-kbd\">Esc</span> close panel.",
                    ] },
                    { title: "Mobile", items: [
                        "Tap cards on the board; use HUD buttons for help, cheats, pause, restart, and exit.",
                    ] },
                    { title: "Rules", items: [
                        `Find all ${PAIRS} pairs before the ${TIME_LIMIT}-second clock or the ${MOVE_LIMIT}-move budget runs out.`,
                        "Every two flipped cards cost one move, so remember where each shape lives.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it",
                primaryAction: "help-close",
            },
            start: {
                title: "Pairs Memory",
                paragraphs: [
                    `16 cards hide ${PAIRS} pairs of shapes. Flip two cards per move - a matching pair stays open, a mismatch flips back.`,
                    `Find every pair within ${TIME_LIMIT} seconds and ${MOVE_LIMIT} moves.`,
                ],
                primary: "Start game",
                primaryAction: "start",
            },
            cheat: {
                title: "Cheats",
                closeAction: "cheat-close",
                toggles: [
                    { key: "cheat", value: "peek", label: "Reveal every card" },
                    { key: "cheat", value: "freeze", label: "Freeze the clock" },
                ],
                cardActions: [
                    { key: "cheatact", value: "time", label: "Add 30 seconds" },
                    { key: "cheatact", value: "moves", label: "Reset move counter" },
                    { key: "cheatact", value: "pair", label: "Match one pair" },
                ],
                note: "Toggles apply immediately",
            },
            pause: {
                title: "Paused",
                paragraphs: ["The clock and every pending flip are frozen. Your progress is kept when you resume."],
                primary: "Resume",
                primaryAction: "resume",
            },
            over: {
                title: '<span data-ov="title">Game over</span>',
                paragraphs: ['<span data-ov="reason"></span>'],
                primary: "Play again",
                primaryAction: "start",
            },
        },
    });

    const gridEl = ui.grid || $("[data-grid]");
    const ovTitle = $('[data-ov="title"]');
    const ovReason = $('[data-ov="reason"]');

    let g = null;
    let running = false, active = true, busy = false;
    let phase = "start"; // start | play | over
    let overReady = false, resultWin = false;
    let paused = false, cheatsOpen = false, helpOpen = true;
    const cheats = { peek: false, freeze: false };
    const cards = [];

    const timers = new Map();
    let timerSeq = 0, pauseAt = 0, isFrozen = false;
    function arm(id) {
        const t = timers.get(id);
        if (!t || t.handle !== null) return;
        t.due = Date.now() + t.ms;
        t.handle = setTimeout(() => { timers.delete(id); t.handle = null; if (active) t.fn(); }, t.ms);
    }
    function after(ms, fn, key) {
        const id = key || ++timerSeq;
        timers.set(id, { due: 0, ms: Math.max(0, ms), fn, handle: null });
        if (!isFrozen) arm(id);
        return id;
    }
    function clearTimers() {
        for (const t of timers.values()) { if (t.handle !== null) clearTimeout(t.handle); }
        timers.clear(); isFrozen = false; pauseAt = 0;
    }
    function freezeTimers() {
        if (isFrozen) return;
        isFrozen = true; pauseAt = Date.now();
        for (const t of timers.values()) {
            if (t.handle !== null) { clearTimeout(t.handle); t.handle = null; t.ms = Math.max(0, t.due - pauseAt); }
        }
    }
    function resumeTimers() {
        if (!isFrozen) return;
        const shift = Date.now() - pauseAt;
        isFrozen = false; pauseAt = 0;
        for (const [id, t] of timers) { t.due += shift; t.ms = Math.max(0, t.due - Date.now()); arm(id); }
    }
    function frozen() { return helpOpen || cheatsOpen || paused; }
    function syncFreeze() { if (frozen()) freezeTimers(); else resumeTimers(); }

    function cardEl(idx) {
        const shape = SHAPES[g.deck[idx]];
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mm-card hidden";
        b.setAttribute("aria-label", "Card " + (idx + 1));
        b.innerHTML =
            '<span class="mm-face mm-back"><svg viewBox="0 0 48 48" width="55%" height="55%" fill="none" stroke="#c7d2fe" stroke-width="4" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="8"/><path d="M24 10v-4M24 42v-4M10 24H6M42 24h-4M14 14l-3-3M37 37l3 3M34 14l3-3M11 37l-3 3"/></svg></span>' +
            '<span class="mm-face mm-front"><svg viewBox="0 0 48 48" width="72%" height="72%" aria-hidden="true">' + shape.body + '</svg></span>';
        b.addEventListener("click", () => onCard(idx, b));
        return b;
    }

    function renderGrid() {
        gridEl.innerHTML = "";
        cards.length = 0;
        for (let i = 0; i < g.deck.length; i++) {
            const el = cardEl(i);
            cards.push(el);
            gridEl.appendChild(el);
        }
    }

    function syncCard(idx) {
        const el = cards[idx];
        if (!el) return;
        const open = g.open.indexOf(idx) >= 0 || g.matched.indexOf(idx) >= 0;
        el.classList.toggle("hidden", !open && !cheats.peek);
        el.classList.toggle("done", g.matched.indexOf(idx) >= 0);
    }

    function syncUI() {
        const pairs = g ? g.matched.length / 2 : 0;
        const moves = g ? g.moves : 0;
        const timeLeft = g ? Math.max(0, TIME_LIMIT - Math.floor(g.time)) : TIME_LIMIT;
        ui.setChip("pairs", `${pairs}/${PAIRS}`);
        ui.setChip("moves", `${moves}/${MOVE_LIMIT}`);
        ui.setChip("time", `${timeLeft}s`);
        for (let i = 0; i < cards.length; i++) syncCard(i);

        const ovStart = ui.overlay("start");
        const ovOver = ui.overlay("over");
        if (ovStart) ovStart.hidden = phase !== "start" || helpOpen || cheatsOpen || paused;
        ui.overlay("help").hidden = !helpOpen;
        ui.overlay("cheat").hidden = !cheatsOpen || helpOpen;
        ui.overlay("pause").hidden = !paused || cheatsOpen || helpOpen;
        if (ovOver) ovOver.hidden = phase !== "over" || !overReady || cheatsOpen || helpOpen || paused;

        root.querySelectorAll("[data-cheat]").forEach((btn) => {
            const k = btn.dataset.cheat;
            if (!Object.prototype.hasOwnProperty.call(cheats, k)) return;
            btn.classList.toggle("on", cheats[k]);
            const em = btn.querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
        });

        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        ui.setButton("cheats", { active: cheats.peek || cheats.freeze });
        const pbtn = root.querySelector('[data-ui-action="pause"]');
        if (pbtn) pbtn.disabled = phase !== "play" || !running;
    }

    function scheduleTick() { after(1000, onTick, "tick"); }
    function onTick() {
        if (!running || phase !== "play") return;
        if (!cheats.freeze) g.time += 1;
        syncUI();
        if (g.time >= TIME_LIMIT) {
            finish(false, `Time ran out with ${PAIRS - g.matched.length / 2} pairs still hidden.`);
            return;
        }
        scheduleTick();
    }

    function onCard(idx, el) {
        if (!running || busy || frozen()) return;
        const res = pick(g, idx);
        if (res.ev.type === "already" || res.ev.type === "locked") {
            el.classList.remove("mm-shake");
            void el.offsetWidth;
            el.classList.add("mm-shake");
            return;
        }
        g = res.g;
        syncCard(idx);
        if (res.ev.type === "match" || res.ev.type === "win") {
            g.open.forEach(syncCard);
            if (res.ev.type === "win") finish(true, `All ${PAIRS} pairs found in ${g.moves} moves and ${Math.floor(g.time)}s.`);
        } else if (res.ev.type === "miss") {
            busy = true;
            const missed = g.open.slice();
            after(750, () => {
                g = closeMiss(g);
                missed.forEach(syncCard);
                busy = false;
                if (g.moves >= MOVE_LIMIT) finish(false, `Move budget used up with ${PAIRS - g.matched.length / 2} pairs still hidden.`);
                else syncUI();
            });
        }
        syncUI();
    }

    function finish(win, reason) {
        running = false; phase = "over"; resultWin = win; overReady = false;
        if (ovTitle) { ovTitle.textContent = win ? "All pairs found!" : "Game over"; ovTitle.className = win ? "mgp-win" : "mgp-lose"; ovTitle.style.color = win ? "var(--gui-green)" : "var(--gui-red)"; }
        if (ovReason) ovReason.textContent = reason;
        syncUI();
        after(600, () => { overReady = true; syncUI(); });
    }

    function startGame() {
        clearTimers();
        g = newGame(Math.random);
        busy = false; running = true; phase = "play";
        overReady = false; resultWin = false; paused = false; cheatsOpen = false; helpOpen = false;
        renderGrid();
        syncFreeze();
        syncUI();
        scheduleTick();
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; }
        syncFreeze(); syncUI();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze(); syncUI();
    }
    function togglePause(on) {
        if (phase !== "play" || !running) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze(); syncUI();
    }

    function cheatAction(key) {
        if (!g) return;
        if (key === "time") { g.time = Math.max(0, g.time - 30); syncUI(); return; }
        if (key === "moves") { g.moves = 0; syncUI(); return; }
        if (key === "pair" && phase === "play" && running && !busy) {
            for (let a = 0; a < g.deck.length; a++) {
                if (g.matched.indexOf(a) >= 0 || g.open.indexOf(a) >= 0) continue;
                for (let b = a + 1; b < g.deck.length; b++) {
                    if (g.deck[a] !== g.deck[b]) continue;
                    if (g.matched.indexOf(b) >= 0 || g.open.indexOf(b) >= 0) continue;
                    let r = pick(g, a); g = r.g;
                    r = pick(g, b); g = r.g;
                    syncCard(a); syncCard(b); syncUI();
                    if (r.ev.type === "win") finish(true, `All ${PAIRS} pairs matched with a little help.`);
                    return;
                }
            }
        }
    }

    root.addEventListener("click", (e) => {
        if (!active) return;
        const t = e.target?.closest?.bind(e.target);
        if (!t) return;
        if (t('[data-ui-action="help"],[data-help]')) { toggleHelp(); return; }
        if (t('[data-ui-action="help-close"],[data-help-close]')) { toggleHelp(false); return; }
        if (t('[data-ui-action="exit"],[data-exit]')) { onExit(); return; }
        if (t('[data-ui-action="cheats"],[data-cheats]')) { toggleCheats(); return; }
        if (t('[data-ui-action="cheat-close"],[data-cheat-close],[data-close]')) { toggleCheats(false); return; }
        if (t('[data-ui-action="pause"],[data-pause]')) { togglePause(); return; }
        if (t('[data-ui-action="resume"],[data-resume]')) { togglePause(false); return; }
        if (t('[data-ui-action="restart"],[data-restart]')) { startGame(); return; }
        const sw = e.target.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                sw.classList.toggle("on", cheats[k]);
                const em = sw.querySelector("em"); if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                syncFreeze(); syncUI();
            }
            return;
        }
        const ca = e.target.closest("[data-cheatact]");
        if (ca) { cheatAction(ca.dataset.cheatact); return; }
        const act = e.target.closest("[data-ui-action='start'],[data-act='start']");
        if (act) startGame();
    });

    function onKey(e) {
        if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target?.tagName || "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (c === "KeyR") { startGame(); e.preventDefault(); return; }
        if (c === "Enter") {
            if (helpOpen) { toggleHelp(false); e.preventDefault(); return; }
            if (cheatsOpen) { toggleCheats(false); e.preventDefault(); return; }
            if (phase !== "play") { startGame(); e.preventDefault(); return; }
        }
        if (frozen() || !running) return;
        if (/^[0-9]$/.test(e.key || "")) {
            const idx = e.key === "0" ? 9 : Number(e.key) - 1;
            if (idx < cards.length && cards[idx]) onCard(idx, cards[idx]);
            e.preventDefault();
        }
    }

    g = newGame(rng(7));
    renderGrid();
    syncUI();
    syncFreeze();
    document.addEventListener("keydown", onKey);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"pairs-memory"));
            active = false; running = false;
            document.removeEventListener("keydown", onKey);
            clearTimers();
        },
    };
}
