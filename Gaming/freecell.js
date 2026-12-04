import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- freecell (.fc-) ---- */
.fc.game-fill > .fc-panel[data-board]{position:relative;flex:1 1 auto;min-height:0;min-width:0;aspect-ratio:auto;display:flex;flex-direction:column;padding:0;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.fc.game-fill > .fc-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.fc [data-board] .gui-board-top{z-index:3}
.fc [data-board] .gui-ov{z-index:4}
.fc .fc-wrap{position:relative;flex:1 1 auto;min-height:0;min-width:0;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:56px 8px 8px;box-sizing:border-box}
.fc .fc-board{position:relative;flex:none;border-radius:10px;background:transparent;outline:none;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.fc .fc-board *,.fc .fc-board *::before,.fc .fc-board *::after{box-sizing:border-box}
.fc .slot{position:absolute;border:1px dashed var(--gui-line);border-radius:6px;cursor:pointer}
.fc .slot .lab{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--gui-muted);font-weight:700;opacity:.55}
.fc .slot.colbase{border-color:transparent}
.fc .slot.colbase.empty{border-color:var(--gui-line)}
.fc .card{position:absolute;border:1px solid #dfe4ea;border-radius:6px;background:#fff;box-shadow:0 1px 2px rgba(20,30,50,.18);cursor:pointer;transition:box-shadow .16s,transform .16s}
.fc .card .rk{position:absolute;font-weight:700;line-height:1}
.fc .card .cs{position:absolute;line-height:0}
.fc .card .pip{position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);opacity:.13;line-height:0}
.fc .card.sel{box-shadow:0 0 0 2px var(--gui-accent),0 4px 10px rgba(20,30,50,.18);transform:translateY(-2px)}
.fc .card.hint,.fc .slot.hint{box-shadow:0 0 0 2px var(--gui-amber)}
.fc .card.cur,.fc .slot.cur{outline:2px dashed var(--gui-accent);outline-offset:2px}
.fc .fc-board.wild .card.sel{box-shadow:0 0 0 2px var(--gui-amber),0 4px 10px rgba(20,30,50,.18)}
@media (hover:hover){.fc .card:hover{transform:translateY(-1px);box-shadow:0 3px 8px rgba(20,30,50,.16)}}
@media (max-width:640px){.fc .fc-wrap{padding-top:64px}}
@media (prefers-reduced-motion:reduce){.fc .card{transition:none}}
`;


/* ================================================================ */
/*  freecell.js - FreeCell                                          */
/*  Template: export META + mount(root, context)                    */
/*  - Single player only: no bot, no online room.                    */
/*  - Deals: Microsoft FreeCell #1-32000 (minus #11982), all        */
/*    proven solvable. Deal number is shown and replayable.         */
/* ================================================================ */

export const META = {
    id: "freecell",
    name: "FreeCell",
    category: "cards",
    catLabel: "Cards",
    desc: "Solvable deals. A focused single-player card classic.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g stroke-width="2.5"><rect x="3" y="10" width="9" height="9" rx="2"/><rect x="14" y="10" width="9" height="9" rx="2"/><rect x="3" y="21" width="9" height="9" rx="2"/><rect x="14" y="21" width="9" height="9" rx="2"/></g><rect x="28" y="8" width="17" height="30" rx="3"/><path d="M36.5 14.5c-1.7-2.1-4.9-1.4-4.9 1.1 0 1.9 2.3 3.8 4.9 6.1 2.6-2.3 4.9-4.2 4.9-6.1 0-2.5-3.2-3.2-4.9-1.1z" fill="currentColor" stroke="none"/></svg>',
    bg: ["#bfdbfe", "#60a5fa"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"freecell"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;
    let dead = false;

    /* ---------- constants ---------- */
    const SUIT_KEYS = ["spade", "heart", "diamond", "club"];
    const SUIT_MARK = {
        spade: '<path d="M12 2C8 7.5 4 10 4 13.7c0 2.5 2 4.3 4.3 4.3 1.2 0 2.3-.5 3-1.3-.2 1.9-1 3.3-2.3 4.3h6c-1.3-1-2.1-2.4-2.3-4.3.7.8 1.8 1.3 3 1.3 2.3 0 4.3-1.8 4.3-4.3C20 10 16 7.5 12 2z"/>',
        heart: '<path d="M12 21C5.5 15.5 2 11.6 2 7.8 2 4.9 4.2 3 6.8 3c1.9 0 3.7 1 5.2 3C13.5 4 15.3 3 17.2 3 19.8 3 22 4.9 22 7.8c0 3.8-3.5 7.7-10 13.2z"/>',
        diamond: '<path d="M12 2l7.5 10L12 22 4.5 12z"/>',
        club: '<circle cx="12" cy="6.8" r="4.3"/><circle cx="7" cy="13.5" r="4.3"/><circle cx="17" cy="13.5" r="4.3"/><path d="M10.8 12h2.4c.2 4 .9 6.9 2.6 9H8.2c1.7-2.1 2.4-5 2.6-9z"/>',
    };
    const RED = "#d64560", BLK = "#2c3644";

    /* ---------- pure rules ---------- */
    function isRed(s) { return s === 1 || s === 2; }
    function rankLabel(r) { return r === 1 ? "A" : r === 11 ? "J" : r === 12 ? "Q" : r === 13 ? "K" : String(r); }
    function canTableau(moving, onto) {
        if (!onto) return true;
        return moving.r === onto.r - 1 && isRed(moving.s) !== isRed(onto.s);
    }
    function canFoundation(card, top) {
        if (!top) return card.r === 1;
        return card.s === top.s && card.r === top.r + 1;
    }
    function maxMovable(freeCells, emptyCols) { return (1 + freeCells) * Math.pow(2, emptyCols); }
    function foundTotal(p) { let n = 0; for (const f of p.found) n += f ? f.r : 0; return n; }
    function fitFound(p, card) { for (let i = 0; i < 4; i++) if (canFoundation(card, p.found[i])) return i; return -1; }
    function suitSlot(p, s) { for (let i = 0; i < 4; i++) if (p.found[i] && p.found[i].s === s) return i; return -1; }
    function firstEmptyFound(p) { for (let i = 0; i < 4; i++) if (!p.found[i]) return i; return -1; }
    function freeCount(p) { let n = 0; for (const f of p.free) if (!f) n++; return n; }
    function emptyColCount(p) { let n = 0; for (const c of p.cols) if (!c.length) n++; return n; }
    function moveLimit(p, destCol) {
        let e = emptyColCount(p);
        if (destCol >= 0 && !p.cols[destCol].length) e--;
        return maxMovable(freeCount(p), e);
    }
    function isStuck(p) {
        const cols = p.cols, free = p.free;
        const has = (c) => c && c.length > 0;
        const anyCol = cols.some(has), anyFree = free.some((f) => !!f);
        if (!anyCol && !anyFree) return false;
        const fc = freeCount(p), ec = emptyColCount(p);
        if (anyCol && fc > 0) return false;
        if (ec > 0) return false;
        for (const col of cols) if (has(col) && fitFound(p, col[col.length - 1]) >= 0) return false;
        for (const f of free) if (f && fitFound(p, f) >= 0) return false;
        for (const f of free) {
            if (!f) continue;
            for (const col of cols) if (has(col) && canTableau(f, col[col.length - 1])) return false;
        }
        const lim = maxMovable(fc, ec);
        for (let i = 0; i < cols.length; i++) {
            const col = cols[i];
            if (!has(col)) continue;
            let m = col.length - 1;
            while (m > 0) {
                const b = col[m - 1], c = col[m];
                if (c.r !== b.r - 1 || isRed(c.s) === isRed(b.s)) break;
                m--;
            }
            for (let s = m; s < col.length; s++) {
                if (col.length - s > lim) continue;
                const head = col[s];
                for (let d = 0; d < cols.length; d++) {
                    if (d === i) continue;
                    const dest = cols[d];
                    if (!dest.length || canTableau(head, dest[dest.length - 1])) return false;
                }
            }
        }
        return true;
    }

    /* ---------- solvable dealer (Microsoft FreeCell LCG) ---------- */
    function dealFromNumber(n) {
        let seed = n >>> 0;
        const cards = [];
        for (let i = 0; i < 52; i++) cards.push(i);
        const cols = [[], [], [], [], [], [], [], []];
        for (let i = 0; i < 52; i++) {
            seed = (seed * 214013 + 2531011) % 2147483648;
            const j = (seed >>> 16) % (52 - i);
            const c = cards[j];
            cards[j] = cards[51 - i];
            cols[i % 8].push({ s: 3 - (c % 4), r: (c >> 2) + 1 });
        }
        return cols;
    }
    function randomDeal() {
        let n;
        do { n = 1 + ((Math.random() * 32000) | 0); } while (n === 11982);
        return n;
    }

    /* ---------- campaign: 100 handcrafted predefined levels, 101+ endless ---------- */
    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "freecell_campaign_v1";
    const PROGRESS_SCHEMA = 1;
    const LEVELS = [
      { id: 1, deal: 1 },
      { id: 2, deal: 2 },
      { id: 3, deal: 3 },
      { id: 4, deal: 4 },
      { id: 5, deal: 5 },
      { id: 6, deal: 6 },
      { id: 7, deal: 7 },
      { id: 8, deal: 8 },
      { id: 9, deal: 9 },
      { id: 10, deal: 10 },
      { id: 11, deal: 11 },
      { id: 12, deal: 12 },
      { id: 13, deal: 13 },
      { id: 14, deal: 14 },
      { id: 15, deal: 15 },
      { id: 16, deal: 16 },
      { id: 17, deal: 17 },
      { id: 18, deal: 18 },
      { id: 19, deal: 19 },
      { id: 20, deal: 20 },
      { id: 21, deal: 21 },
      { id: 22, deal: 22 },
      { id: 23, deal: 23 },
      { id: 24, deal: 24 },
      { id: 25, deal: 25 },
      { id: 26, deal: 26 },
      { id: 27, deal: 27 },
      { id: 28, deal: 28 },
      { id: 29, deal: 29 },
      { id: 30, deal: 30 },
      { id: 31, deal: 31 },
      { id: 32, deal: 32 },
      { id: 33, deal: 33 },
      { id: 34, deal: 34 },
      { id: 35, deal: 35 },
      { id: 36, deal: 36 },
      { id: 37, deal: 37 },
      { id: 38, deal: 38 },
      { id: 39, deal: 39 },
      { id: 40, deal: 40 },
      { id: 41, deal: 41 },
      { id: 42, deal: 42 },
      { id: 43, deal: 43 },
      { id: 44, deal: 44 },
      { id: 45, deal: 45 },
      { id: 46, deal: 46 },
      { id: 47, deal: 47 },
      { id: 48, deal: 48 },
      { id: 49, deal: 49 },
      { id: 50, deal: 50 },
      { id: 51, deal: 51 },
      { id: 52, deal: 52 },
      { id: 53, deal: 53 },
      { id: 54, deal: 54 },
      { id: 55, deal: 55 },
      { id: 56, deal: 56 },
      { id: 57, deal: 57 },
      { id: 58, deal: 58 },
      { id: 59, deal: 59 },
      { id: 60, deal: 60 },
      { id: 61, deal: 100 },
      { id: 62, deal: 150 },
      { id: 63, deal: 200 },
      { id: 64, deal: 250 },
      { id: 65, deal: 300 },
      { id: 66, deal: 400 },
      { id: 67, deal: 500 },
      { id: 68, deal: 600 },
      { id: 69, deal: 700 },
      { id: 70, deal: 800 },
      { id: 71, deal: 900 },
      { id: 72, deal: 1000 },
      { id: 73, deal: 1200 },
      { id: 74, deal: 1400 },
      { id: 75, deal: 1600 },
      { id: 76, deal: 1800 },
      { id: 77, deal: 2000 },
      { id: 78, deal: 2500 },
      { id: 79, deal: 3000 },
      { id: 80, deal: 3500 },
      { id: 81, deal: 4000 },
      { id: 82, deal: 4500 },
      { id: 83, deal: 5000 },
      { id: 84, deal: 6000 },
      { id: 85, deal: 7000 },
      { id: 86, deal: 8000 },
      { id: 87, deal: 9000 },
      { id: 88, deal: 10000 },
      { id: 89, deal: 12000 },
      { id: 90, deal: 14000 },
      { id: 91, deal: 16000 },
      { id: 92, deal: 18000 },
      { id: 93, deal: 20000 },
      { id: 94, deal: 22000 },
      { id: 95, deal: 24000 },
      { id: 96, deal: 26000 },
      { id: 97, deal: 28000 },
      { id: 98, deal: 30000 },
      { id: 99, deal: 31000 },
      { id: 100, deal: 32000 },
    ];

    function dealForLevel(level) {
        const n = Math.max(1, Math.floor(Number(level) || 1));
        if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1].deal;
        // Level 101+: endless generator - random Microsoft FreeCell deal (all solvable except #11982)
        return randomDeal();
    }

    function freshProgress() {
        return { schema: PROGRESS_SCHEMA, unlocked: 1, current: 1 };
    }
    function loadProgress() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
            if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
            const unlocked = Math.max(1, Math.min(CAMPAIGN_LEVELS + 999999, Math.floor(Number(raw.unlocked) || 1)));
            const current = Math.max(1, Math.min(unlocked, Math.floor(Number(raw.current) || unlocked)));
            return { schema: PROGRESS_SCHEMA, unlocked, current };
        } catch {
            return freshProgress();
        }
    }
    function saveProgress(p) {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    }

    createGameShell(root, {
      prefix: "fc",
      boardClass: "fc-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "best", "turn"],
      },
      info: [
        { raw: '<span class="gui-chip">DEAL <b data-hud="deal">\u2013</b></span>' },
        { raw: '<span class="gui-chip">MOVES <b data-hud="moves">0</b></span>' },
        { raw: '<span class="gui-chip">HOME <b data-hud="home">0</b>/52</span>' },
        { raw: '<span class="gui-chip fc-status" data-status>Ready</span>' },
        { raw: '<span class="gui-chip fc-cheatflag" data-hud="cheatflag" hidden>cheats</span>' },
        { raw: '<span class="gui-chip fc-msg" data-msg aria-live="polite" hidden></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "fc-wrap", "data-wrap": "" }, board);
          mk("div", { class: "fc-board", "data-fcboard": "", tabindex: "0", "aria-label": "FreeCell board" }, wrap);
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "wild", label: "Wild move" },
          ],
          cardActions: [
            { key: "cheat", value: "auto", label: "Auto home", hint: "RUN" },
            { key: "cheat", value: "pull", label: "Pull next cards", hint: "RUN" },
            { key: "cheat", value: "hint", label: "Hint", hint: "RUN" },
            { key: "cheat", value: "win", label: "Instant win", hint: "RUN" },
          ],
        },
        over: {
          title: '<span data-el="ovTitle">You win</span>',
          body: '<p data-el="ovReason"></p>',
          actions: [
            { label: "Next level", attrs: ' data-act="next"' },
            { label: "Replay level", attrs: ' data-act="restart"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click a card or run, then click a cell, foundation or column to place it.",
              "Double-click / right-click a top card to send it home.",
              '<span class="gui-kbd">\u2190 \u2191 \u2192 \u2193</span> move the cursor, <span class="gui-kbd">Enter</span> select / place, <span class="gui-kbd">1\u20138</span> jump to a column.',
              '<span class="gui-kbd">A</span> auto home \u00b7 <span class="gui-kbd">G</span> hint \u2014 also in Cheats',
              '<span class="gui-kbd">R</span> replay deal \u00b7 <span class="gui-kbd">Esc</span> deselect',
              '<span class="gui-kbd">H</span> help \u00b7 <span class="gui-kbd">C</span> cheats \u00b7 <span class="gui-kbd">P</span> pause',
            ] },
            { title: "Mobile", items: [
              "Tap a card then a destination; use the buttons in the top bar.",
              "Double-tap or long-press a top card to send it home.",
              "Open Cheats for auto home, hints and other shortcuts.",
            ] },
            { title: "Rules", items: [
              "Build the four foundations from Ace to King, one per suit.",
              "Tableau columns build down in alternating red / black.",
              "Only a top card, or a correctly ordered run, may move. A run's size is limited by free cells and empty columns.",
              "Campaign: 100 handcrafted predefined deals (levels 1-100), then Endless from 101+ with generated solvable deals.",
              "Deals use Microsoft FreeCell #1\u201332000 (except #11982), all proven solvable; the deal number is shown in the info bar.",
              "This is a single-player game. Pause freezes all timers.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });


    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const boardEl = $("[data-fcboard]");
    const wrapEl = $("[data-wrap]");
    const statusEl = $("[data-status]");
    const msgEl = $("[data-msg]");
    const hudDeal = $('[data-hud="deal"]');
    const hudMoves = $('[data-hud="moves"]');
    const hudHome = $('[data-hud="home"]');
    const hudLevel = $('[data-hud="level"]');
    const cheatFlag = $('[data-hud="cheatflag"]');
    const cheatsEl = $('[data-ov="cheat"]');
    const wildRow = $('[data-cheat="wild"]');
    const overEl = $('[data-ov="over"]');
    const pauseOvEl = $('[data-ov="pause"]');
    const helpEl = $('[data-ov="help"]');
    const ovTitle = $('[data-el="ovTitle"]');
    const ovReason = $('[data-el="ovReason"]');
    const restartBtns = $$('[data-act="restart"]');
    const nextBtns = $$('[data-act="next"]');
    const btnCheats = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const restartBtn = $("[data-restart]");

    /* ---------- state ---------- */
    let rafId = 0;
    let sel = null, hint = null, wildArmed = false, kbActive = false;
    let cheatsOpen = false, helpOpen = true, paused = false;
    let cursor = { row: "col", col: 0, idx: 0 };
    let progress = loadProgress();
    let currentLevel = Math.max(1, Math.floor(Number(progress.current) || 1));

    /* Pause-aware timers: keep Date.now() due anchors and replay only the
       remaining delay on resume so hints / toasts never jump ahead. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    function setT(key, fn, ms) {
        clearT(key);
        if (paused) { deferredTimers.push({ key, fn, wait: Math.max(0, ms) }); return; }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!dead && !paused) fn();
        }, ms);
        timers.set(key, { id, due: Date.now() + ms, fn });
    }
    function clearT(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function pauseTimers() {
        const now = Date.now();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) setT(t.key, t.fn, t.wait);
    }
    function clearAllTimers() {
        for (const rec of timers.values()) clearTimeout(rec.id);
        timers.clear();
        deferredTimers = [];
    }

    function freshPlayer(deal) {
        return {
            cols: dealFromNumber(deal), free: [null, null, null, null], found: [null, null, null, null],
            moves: 0, stuck: false, cheated: false,
        };
    }
    function initState(level, deal) {
        return { level, deal, phase: "play", winner: null, reason: "", player: freshPlayer(deal) };
    }
    function canRestart() { return !!state; }
    function resetClient() {
        sel = null; hint = null; wildArmed = false; cheatsOpen = false;
        cursor = { row: "col", col: 0, idx: state ? Math.max(0, state.player.cols[0].length - 1) : 0 };
        clearT("hint");
        clearT("msg");
        msgEl.textContent = "";
        msgEl.hidden = true;
        cheatsEl.hidden = true;
    }
    function flash(text) {
        msgEl.textContent = text;
        msgEl.hidden = !text;
        clearT("msg");
        setT("msg", () => { msgEl.textContent = ""; msgEl.hidden = true; }, 2400);
    }
    function announce() {
        if (!state) return;
        const endless = state.level > CAMPAIGN_LEVELS;
        flash("Level " + state.level + (endless ? " (Endless)" : "/" + CAMPAIGN_LEVELS) + " - Deal #" + state.deal);
    }

    /* ---------- move plumbing ---------- */
    function cardsAt(p, from, wild) {
        if (!from) return null;
        if (from.zone === "col") {
            const col = p.cols[from.col];
            if (!col || from.idx < 0 || from.idx >= col.length) return null;
            if (!wild) {
                for (let j = from.idx; j < col.length - 1; j++) {
                    const a = col[j], b = col[j + 1];
                    if (b.r !== a.r - 1 || isRed(b.s) === isRed(a.s)) return null;
                }
            }
            return col.slice(from.idx);
        }
        if (from.zone === "cell") {
            const c = p.free[from.cell];
            return c ? [c] : null;
        }
        return null;
    }
    function destOk(p, from, cards, to, wild) {
        if (!to || !cards || !cards.length) return false;
        if (to.zone === "col") {
            if (from.zone === "col" && from.col === to.col) return false;
            const dest = p.cols[to.col];
            if (!dest) return false;
            if (!wild && cards.length > moveLimit(p, to.col)) return false;
            return wild || canTableau(cards[0], dest.length ? dest[dest.length - 1] : null);
        }
        if (to.zone === "cell") return cards.length === 1 && !p.free[to.cell];
        if (to.zone === "found") {
            if (cards.length !== 1) return false;
            if (to.fi >= 0) return canFoundation(cards[0], p.found[to.fi]);
            return fitFound(p, cards[0]) >= 0;
        }
        return false;
    }
    function removeFrom(p, from, count) {
        if (from.zone === "col") p.cols[from.col].splice(from.idx, count);
        else if (from.zone === "cell") p.free[from.cell] = null;
    }
    function placeTo(p, to, cards) {
        if (to.zone === "col") { for (const c of cards) p.cols[to.col].push(c); }
        else if (to.zone === "cell") p.free[to.cell] = cards[0];
        else if (to.zone === "found") {
            let fi = to.fi;
            if (fi < 0) fi = fitFound(p, cards[0]);
            p.found[fi] = cards[0];
        }
    }
    function afterMove() {
        const p = state.player;
        if (foundTotal(p) === 52) {
            state.phase = "over"; state.winner = 0; state.reason = "All 52 cards are home.";
            const nextLevel = state.level + 1;
            if (nextLevel > progress.unlocked) progress.unlocked = nextLevel;
            progress.current = nextLevel;
            saveProgress(progress);
            return;
        }
        p.stuck = isStuck(p);
        if (p.stuck) { state.phase = "over"; state.winner = 1; state.reason = "No legal move remains."; }
    }

    /* ---------- actions ---------- */
    function applyAction(a) {
        if (dead || !a) return;
        const t = a.t;
        if (t === "restart") {
            const level = state ? state.level : currentLevel;
            const deal = state ? state.deal : dealForLevel(level);
            currentLevel = level;
            progress.current = level;
            saveProgress(progress);
            state = initState(level, deal);
            resetClient();
            publish();
            announce();
            return;
        }
        if (t === "next") {
            const base = state ? state.level : currentLevel;
            const nextLevel = Math.max(1, base + 1);
            currentLevel = nextLevel;
            progress.current = nextLevel;
            if (nextLevel > progress.unlocked) progress.unlocked = nextLevel;
            saveProgress(progress);
            state = initState(nextLevel, dealForLevel(nextLevel));
            resetClient();
            publish();
            announce();
            return;
        }
        if (!state || state.phase !== "play") return;
        const p = state.player;
        if (t === "move") {
            const cards = cardsAt(p, a.from, a.wild);
            if (!cards || !destOk(p, a.from, cards, a.to, a.wild)) return;
            removeFrom(p, a.from, cards.length);
            placeTo(p, a.to, cards);
            p.moves++;
            if (a.wild) p.cheated = true;
            afterMove();
            publish();
            return;
        }
        if (t === "auto") {
            let n = 0;
            for (; ;) {
                let moved = false;
                for (let c = 0; c < 8; c++) {
                    const col = p.cols[c];
                    if (!col.length) continue;
                    const card = col[col.length - 1], fi = fitFound(p, card);
                    if (fi >= 0) { col.pop(); p.found[fi] = card; n++; moved = true; }
                }
                for (let i = 0; i < 4; i++) {
                    const card = p.free[i];
                    if (!card) continue;
                    const fi = fitFound(p, card);
                    if (fi >= 0) { p.free[i] = null; p.found[fi] = card; n++; moved = true; }
                }
                if (!moved) break;
            }
            if (!n) return;
            p.moves += n;
            afterMove();
            publish();
            return;
        }
        if (t === "pull") {
            let n = 0;
            for (let s = 0; s < 4; s++) {
                const si = suitSlot(p, s);
                const need = si >= 0 ? p.found[si].r + 1 : 1;
                if (need > 13) continue;
                let got = false;
                for (let c = 0; c < 8 && !got; c++) {
                    const col = p.cols[c];
                    for (let i = 0; i < col.length; i++) {
                        if (col[i].s === s && col[i].r === need) { col.splice(i, 1); got = true; break; }
                    }
                }
                if (!got) {
                    for (let i = 0; i < 4; i++) {
                        const f = p.free[i];
                        if (f && f.s === s && f.r === need) { p.free[i] = null; got = true; break; }
                    }
                }
                if (!got) continue;
                const slot = si >= 0 ? si : firstEmptyFound(p);
                if (slot < 0) continue;
                p.found[slot] = { s, r: need };
                n++;
            }
            if (!n) return;
            p.moves += n;
            p.cheated = true;
            afterMove();
            publish();
            return;
        }
        if (t === "win") {
            for (let s = 0; s < 4; s++) {
                const si = suitSlot(p, s);
                const slot = si >= 0 ? si : firstEmptyFound(p);
                if (slot >= 0) p.found[slot] = { s, r: 13 };
            }
            p.moves++;
            p.cheated = true;
            afterMove();
            publish();
        }
    }
    function publish() { render(); }
    function submitAction(a) { if (!dead) applyAction(a); }

    /* ---------- hint (used by the cheats panel / G key) ---------- */
    function findHint() {
        if (!state || state.phase !== "play") return null;
        const p = state.player;
        const moves = [];
        const add = (from, to, rank) => moves.push({ from, to, rank });

        for (let c = 0; c < 8; c++) {
            const col = p.cols[c];
            if (!col.length) continue;
            const card = col[col.length - 1], fi = fitFound(p, card);
            if (fi >= 0) add({ zone: "col", col: c, idx: col.length - 1 }, { zone: "found", fi }, 100 + card.r);
        }
        for (let i = 0; i < 4; i++) {
            const card = p.free[i];
            if (!card) continue;
            const fi = fitFound(p, card);
            if (fi >= 0) add({ zone: "cell", cell: i }, { zone: "found", fi }, 100 + card.r);
        }
        for (let c = 0; c < 8; c++) {
            const col = p.cols[c];
            if (!col.length) continue;
            let start = col.length - 1;
            while (start > 0) {
                const a = col[start - 1], b = col[start];
                if (b.r !== a.r - 1 || isRed(b.s) === isRed(a.s)) break;
                start--;
            }
            for (let idx = start; idx < col.length; idx++) {
                const runLen = col.length - idx, head = col[idx];
                for (let d = 0; d < 8; d++) {
                    if (d === c) continue;
                    const dest = p.cols[d];
                    if (!dest.length) continue;
                    if (canTableau(head, dest[dest.length - 1]) && runLen <= moveLimit(p, d)) {
                        add({ zone: "col", col: c, idx }, { zone: "col", col: d }, 40 + head.r + runLen * 2);
                    }
                }
            }
        }
        for (let i = 0; i < 4; i++) {
            const card = p.free[i];
            if (!card) continue;
            for (let d = 0; d < 8; d++) {
                const dest = p.cols[d];
                if (!dest.length || canTableau(card, dest[dest.length - 1])) {
                    add({ zone: "cell", cell: i }, { zone: "col", col: d }, 20 + card.r);
                }
            }
        }
        for (let i = 0; i < 4; i++) {
            if (p.free[i]) continue;
            for (let c = 0; c < 8; c++) {
                const col = p.cols[c];
                if (col.length) add({ zone: "col", col: c, idx: col.length - 1 }, { zone: "cell", cell: i }, 10 + col[col.length - 1].r);
            }
        }
        if (!moves.length) return null;
        moves.sort((a, b) => b.rank - a.rank);
        return moves[0];
    }

    /* ---------- client input helpers ---------- */
    function selFrom() { return sel.src === "col" ? { zone: "col", col: sel.col, idx: sel.idx } : { zone: "cell", cell: sel.cell }; }
    function tryMove(from, to) {
        if (!state || state.phase !== "play") return false;
        const p = state.player;
        const cards = cardsAt(p, from, wildArmed);
        if (!cards) { flash("A run must descend in alternating colors."); return false; }
        if (!destOk(p, from, cards, to, wildArmed)) {
            if (to.zone === "cell" && cards.length > 1) flash("A free cell holds a single card.");
            else if (to.zone === "found") flash("Foundations build up by suit from the Ace.");
            else if (to.zone === "col" && !wildArmed && cards.length > moveLimit(p, to.col)) flash("You can move at most " + moveLimit(p, to.col) + " card(s) right now.");
            else flash("That spot does not accept these cards.");
            return false;
        }
        const wild = wildArmed;
        sel = null; wildArmed = false; hint = null;
        submitAction({ t: "move", from, to, wild });
        render();
        return true;
    }
    function sendHome(from) {
        if (!state || state.phase !== "play") return;
        const p = state.player;
        const cards = cardsAt(p, from, false);
        if (!cards || cards.length !== 1) { flash("Only a single top card can go home."); return; }
        const fi = fitFound(p, cards[0]);
        if (fi < 0) { flash("That card cannot go home yet."); return; }
        sel = null; wildArmed = false; hint = null;
        submitAction({ t: "move", from, to: { zone: "found", fi } });
        render();
    }
    function selectRun(ci, idx) {
        const col = state.player.cols[ci];
        if (idx < 0 || idx >= col.length) return;
        if (!wildArmed) {
            for (let j = idx; j < col.length - 1; j++) {
                const a = col[j], b = col[j + 1];
                if (b.r !== a.r - 1 || isRed(b.s) === isRed(a.s)) { flash("A run must descend in alternating colors."); return; }
            }
        }
        sel = { src: "col", col: ci, idx, cell: -1, cards: col.slice(idx) };
        render();
    }
    function cellClick(i) {
        const p = state.player;
        if (p.free[i]) {
            if (sel && sel.src === "cell" && sel.cell === i) sel = null;
            else sel = { src: "cell", col: -1, idx: -1, cell: i, cards: [p.free[i]] };
            render();
            return;
        }
        if (sel) tryMove(selFrom(), { zone: "cell", cell: i });
    }
    function foundationClick(fi) { if (sel) tryMove(selFrom(), { zone: "found", fi }); }
    function colCardClick(ci, idx) {
        if (sel) {
            const sameCol = sel.src === "col" && sel.col === ci;
            if (sameCol && sel.idx === idx) { sel = null; render(); return; }
            if (!sameCol && tryMove(selFrom(), { zone: "col", col: ci })) return;
            selectRun(ci, idx);
        } else selectRun(ci, idx);
    }
    function colBaseClick(ci) {
        if (!sel) return;
        if (sel.src === "col" && sel.col === ci) { sel = null; render(); return; }
        tryMove(selFrom(), { zone: "col", col: ci });
    }
    function doHint() {
        const mv = findHint();
        if (!mv) { flash("No productive move found \u2014 try replaying the deal."); return; }
        hint = { from: mv.from, to: mv.to };
        clearT("hint");
        setT("hint", () => { hint = null; render(); }, 2000);
        render();
    }
    function runCheat(kind) {
        if (!state || state.phase !== "play") { cheatsOpen = false; cheatsEl.hidden = true; return; }
        if (kind === "wild") {
            wildArmed = !wildArmed;
            cheatsOpen = false; cheatsEl.hidden = true;
            flash(wildArmed ? "Wild move armed \u2014 your next placement ignores the rules." : "Wild move cancelled.");
            render();
            return;
        }
        cheatsOpen = false; cheatsEl.hidden = true;
        if (kind === "auto") { sel = null; hint = null; submitAction({ t: "auto" }); render(); return; }
        if (kind === "hint") { doHint(); return; }
        if (kind === "pull") { sel = null; submitAction({ t: "pull" }); render(); return; }
        if (kind === "win") { sel = null; submitAction({ t: "win" }); render(); }
    }

    /* ---------- rendering ---------- */
    function metrics(maxN) {
        const w = Math.max(280, wrapEl.clientWidth || 640);
        const cs = getComputedStyle(wrapEl);
        const padTop = parseFloat(cs.paddingTop) || 0;
        const padBottom = parseFloat(cs.paddingBottom) || 0;
        const availH = Math.max(0, (wrapEl.clientHeight || 0) - padTop - padBottom);
        const pad = w < 460 ? 8 : 14;
        const gap = w < 460 ? 5 : 8;
        let cw = Math.floor((w - pad * 2 - gap * 7) / 8);
        cw = Math.max(30, Math.min(78, cw));
        const n = Math.max(1, maxN || 1);
        const heightFor = (width) => {
            const ch = Math.round(width * 1.42);
            const stackH = n ? stackOffset(n, ch) * (n - 1) + ch : ch;
            return pad * 2 + ch + Math.round(gap * 1.6) + stackH;
        };
        /* Keep the whole 8-column layout proportional and inside the flex board. */
        if (availH > 240) {
            for (let i = 0; i < 4 && heightFor(cw) > availH - 8; i++) {
                cw = Math.max(18, Math.floor(cw * ((availH - 8) / heightFor(cw))));
            }
        }
        const ch = Math.round(cw * 1.42);
        return { pad, gap, cw, ch, pitch: cw + gap, topY: pad, colY: pad + ch + Math.round(gap * 1.6), boardW: pad * 2 + cw * 8 + gap * 7 };
    }
    function suitSVG(s, size) {
        return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true"><g fill="currentColor">' + SUIT_MARK[SUIT_KEYS[s]] + "</g></svg>";
    }
    function cardHTML(card, x, y, m, attrs, cls) {
        const color = isRed(card.s) ? RED : BLK;
        const rk = Math.max(10, Math.round(m.cw * 0.26));
        const cs = Math.round(m.cw * 0.24);
        const pip = Math.round(m.cw * 0.6);
        const left = Math.max(3, Math.round(m.cw * 0.07));
        const top = Math.round(m.ch * 0.05);
        return '<div class="card ' + (cls || "") + '" style="left:' + x + "px;top:" + y + "px;width:" + m.cw + "px;height:" + m.ch + "px;color:" + color + '"' + (attrs || "") + ">"
            + '<span class="rk" style="left:' + left + "px;top:" + top + "px;font-size:" + rk + 'px">' + rankLabel(card.r) + "</span>"
            + '<span class="cs" style="left:' + left + "px;top:" + (top + rk + 2) + 'px">' + suitSVG(card.s, cs) + "</span>"
            + '<span class="pip">' + suitSVG(card.s, pip) + "</span></div>";
    }
    function slotHTML(x, y, w, h, attrs, lab, cls) {
        return '<div class="slot ' + (cls || "") + '" style="left:' + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + 'px"' + (attrs || "") + ">"
            + (lab ? '<span class="lab">' + lab + "</span>" : "") + "</div>";
    }
    function hintFrom(zone, col, idx, cell) {
        if (!hint || !hint.from) return false;
        const f = hint.from;
        if (zone === "col") return f.zone === "col" && f.col === col && idx >= f.idx;
        if (zone === "cell") return f.zone === "cell" && f.cell === cell;
        return false;
    }
    function hintTo(zone, col, fi, cell) {
        if (!hint || !hint.to) return false;
        const t = hint.to;
        if (zone === "col") return t.zone === "col" && t.col === col;
        if (zone === "found") return t.zone === "found" && (t.fi === fi || t.fi < 0);
        if (zone === "cell") return t.zone === "cell" && t.cell === cell;
        return false;
    }
    function curMatch(zone, col, idx) {
        if (!kbActive) return false;
        if (cursor.row === "top") {
            return (zone === "cell" && cursor.col < 4 && col === cursor.col) || (zone === "found" && cursor.col >= 4 && col === cursor.col - 4);
        }
        return zone === "col" && col === cursor.col && idx === cursor.idx;
    }
    function stackOffset(n, ch) {
        if (n < 2) return 0;
        return Math.min(Math.round(ch * 0.3), Math.max(Math.round(ch * 0.16), Math.floor((ch * 2.7) / (n - 1))));
    }
    function renderBoard() {
        if (!state) { boardEl.innerHTML = ""; boardEl.style.width = "100%"; boardEl.style.height = "320px"; return; }
        const p = state.player;
        const maxN = p.cols.reduce((n, col) => Math.max(n, col.length), 1);
        const m = metrics(maxN);
        let h = "";
        const cellIcon = '<svg viewBox="0 0 24 24" width="' + Math.round(m.cw * 0.34) + '" height="' + Math.round(m.cw * 0.34) + '" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>';
        for (let i = 0; i < 4; i++) {
            const x = m.pad + i * m.pitch;
            const at = ' data-zone="cell" data-cell="' + i + '"';
            if (p.free[i]) {
                const cls = (sel && sel.src === "cell" && sel.cell === i ? "sel " : "") + (hintFrom("cell", -1, -1, i) ? "hint " : "") + (curMatch("cell", i, -1) ? "cur" : "");
                h += cardHTML(p.free[i], x, m.topY, m, at, cls);
            } else {
                const cls = (hintTo("cell", -1, -1, i) ? "hint " : "") + (curMatch("cell", i, -1) ? "cur" : "");
                h += slotHTML(x, m.topY, m.cw, m.ch, at, cellIcon, cls);
            }
        }
        for (let i = 0; i < 4; i++) {
            const x = m.pad + (4 + i) * m.pitch;
            const at = ' data-zone="found" data-fi="' + i + '"';
            const cls = (hintTo("found", -1, i, -1) ? "hint " : "") + (curMatch("found", i, -1) ? "cur" : "");
            if (p.found[i]) h += cardHTML(p.found[i], x, m.topY, m, at, cls);
            else h += slotHTML(x, m.topY, m.cw, m.ch, at, "A", cls);
        }
        let maxBottom = m.ch;
        for (let c = 0; c < 8; c++) {
            const col = p.cols[c], x = m.pad + c * m.pitch, n = col.length;
            const off = stackOffset(n, m.ch);
            const stackH = n ? off * (n - 1) + m.ch : m.ch;
            if (stackH > maxBottom) maxBottom = stackH;
            let baseCls = "colbase" + (n ? "" : " empty");
            if (hintTo("col", c, -1, -1)) baseCls += " hint";
            if (!n && kbActive && cursor.row === "col" && cursor.col === c) baseCls += " cur";
            h += slotHTML(x, m.colY, m.cw, stackH, ' data-zone="colbase" data-col="' + c + '"', "", baseCls);
            for (let i = 0; i < n; i++) {
                const inSel = sel && sel.src === "col" && sel.col === c && i >= sel.idx;
                const cls = (inSel ? "sel " : "") + (hintFrom("col", c, i, -1) ? "hint " : "") + (i === n - 1 && hintTo("col", c, -1, -1) ? "hint " : "") + (curMatch("col", c, i) ? "cur" : "");
                h += cardHTML(col[i], x, m.colY + off * i, m, ' data-zone="col" data-col="' + c + '" data-idx="' + i + '"', cls);
            }
        }
        boardEl.style.width = m.boardW + "px";
        boardEl.style.height = m.colY + maxBottom + m.pad + "px";
        boardEl.classList.toggle("wild", wildArmed);
        boardEl.innerHTML = h;
    }
    function statusText() {
        if (!state) return "Ready";
        if (state.phase === "over") return state.winner === 0 ? "You win" : "No more moves";
        return "Playing";
    }
    function fillOver() {
        const win = state.winner === 0;
        const lvl = state.level;
        const endless = lvl > CAMPAIGN_LEVELS;
        ovTitle.textContent = win ? (endless ? "Endless cleared" : "Level " + lvl + " complete") : "No more moves";
        ovTitle.className = win ? "win" : "";
        const me = state.player;
        let r = state.reason + " Level " + lvl + (endless ? " (Endless)" : "/" + CAMPAIGN_LEVELS) + " - Deal #" + state.deal + ". You made " + me.moves + " moves.";
        if (win && lvl === CAMPAIGN_LEVELS) r += " Level 101+ is now Endless mode with generated solvable deals.";
        if (me.cheated) r += " (cheats used)";
        ovReason.textContent = r;
    }
    function render() {
        if (dead) return;
        const me = state ? state.player : null;
        const lvl = state ? state.level : currentLevel;
        const lvlLabel = lvl > CAMPAIGN_LEVELS ? (lvl + " \u221E") : (lvl + "/" + CAMPAIGN_LEVELS);
        if (hudLevel) hudLevel.textContent = lvlLabel;
        hudDeal.textContent = state ? "#" + state.deal : "\u2013";
        hudMoves.textContent = me ? String(me.moves) : "0";
        hudHome.textContent = me ? String(foundTotal(me)) : "0";
        cheatFlag.hidden = !(me && me.cheated);
        statusEl.textContent = statusText();
        const play = !!state && state.phase === "play";
        const won = !!state && state.phase === "over" && state.winner === 0;
        restartBtns.forEach((b) => { b.disabled = !state; });
        nextBtns.forEach((b) => { b.disabled = !won; });
        btnCheats.disabled = !play;
        btnCheats.classList.toggle("on", wildArmed || cheatsOpen);
        restartBtn.disabled = !state;
        wildRow.classList.toggle("on", wildArmed);
        renderBoard();
        syncUI();
    }

    /* Overlays suppress each other: help > cheats > pause > result.
       Pause labels update the span only, so the icon is never destroyed. */
    function syncUI() {
        const isOver = !!state && state.phase === "over";
        if (isOver && cheatsOpen) cheatsOpen = false;
        if (isOver) fillOver();
        overEl.hidden = !isOver || cheatsOpen || helpOpen || paused;
        pauseOvEl.hidden = !paused || cheatsOpen || helpOpen;
        cheatsEl.hidden = !cheatsOpen || helpOpen;
        helpEl.hidden = !helpOpen;
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }

    function togglePause(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) { pauseStart = performance.now(); pauseTimers(); }
        else {
            if (pauseStart) pauseOffset += performance.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }

    /* ---------- events ---------- */
    function zoneClick(el) {
        const z = el.getAttribute("data-zone");
        if (z === "cell") cellClick(+el.getAttribute("data-cell"));
        else if (z === "found") foundationClick(+el.getAttribute("data-fi"));
        else if (z === "col") colCardClick(+el.getAttribute("data-col"), +el.getAttribute("data-idx"));
        else if (z === "colbase") colBaseClick(+el.getAttribute("data-col"));
    }
    function handleClick(e) {
        const t = e.target;
        const blocked = () => helpOpen || cheatsOpen || paused;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) {
            if (!blocked() && state && state.phase === "play") { cheatsOpen = true; render(); }
            return;
        }
        if (t.closest("[data-cheat-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) {
            if (!blocked() && canRestart()) submitAction({ t: "restart" });
            return;
        }
        const actEl = t.closest("[data-act]");
        if (actEl) {
            if (actEl.disabled) return;
            const act = actEl.getAttribute("data-act");
            if (act === "restart") {
                if (!blocked() && canRestart()) submitAction({ t: "restart" });
            } else if (act === "next") {
                if (!blocked() && state && state.phase === "over" && state.winner === 0) submitAction({ t: "next" });
            }
            return;
        }
        const cheatEl = t.closest("[data-cheat]");
        if (cheatEl) {
            if (helpOpen || paused) return;
            runCheat(cheatEl.getAttribute("data-cheat"));
            return;
        }
        if (blocked()) return;
        const zoneEl = t.closest("[data-zone]");
        if (zoneEl) {
            if (!state || state.phase !== "play") return;
            kbActive = false;
            zoneClick(zoneEl);
            return;
        }
        if (t === boardEl && sel) { sel = null; render(); }
    }
    function handleDbl(e) {
        if (!state || state.phase !== "play") return;
        const el = e.target.closest("[data-zone]");
        if (!el) return;
        const z = el.getAttribute("data-zone");
        if (z === "cell") {
            const i = +el.getAttribute("data-cell");
            if (state.player.free[i]) sendHome({ zone: "cell", cell: i });
        } else if (z === "col") {
            const ci = +el.getAttribute("data-col"), idx = +el.getAttribute("data-idx");
            const col = state.player.cols[ci];
            if (idx === col.length - 1) sendHome({ zone: "col", col: ci, idx });
        }
    }
    function handleCtx(e) {
        if (!state || state.phase !== "play") return;
        const el = e.target.closest("[data-zone]");
        if (!el) return;
        const z = el.getAttribute("data-zone");
        if (z === "col" || z === "cell") { e.preventDefault(); handleDbl(e); }
    }
    function handleKey(e) {
        if (dead || !root.contains(document.activeElement)) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const k = e.key;
        const code = e.code || "";
        const lower = k.length === 1 ? k.toLowerCase() : k;
        if ((lower === "Enter" || lower === " ") && tag === "BUTTON") return;
        /* priority: help -> cheats -> pause -> Escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") { e.preventDefault(); toggleHelp(); return; }
        if (code === "KeyC") {
            e.preventDefault();
            if (!helpOpen && state && state.phase === "play") { cheatsOpen = !cheatsOpen; render(); }
            return;
        }
        if (code === "KeyP") { e.preventDefault(); if (!helpOpen && !cheatsOpen) togglePause(); return; }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) togglePause(false);
            else { sel = null; wildArmed = false; render(); }
            return;
        }
        if (code === "KeyR") {
            e.preventDefault();
            if (!helpOpen && !cheatsOpen && !paused && canRestart()) submitAction({ t: "restart" });
            return;
        }
        if (helpOpen || cheatsOpen || paused || !state) return;
        if (state.phase !== "play") return;
        const nav = (fn) => { e.preventDefault(); kbActive = true; fn(); render(); };
        if (lower === "g") { e.preventDefault(); doHint(); return; }
        if (lower === "a") {
            e.preventDefault();
            sel = null; hint = null;
            submitAction({ t: "auto" });
            return;
        }
        const p = state.player;
        const clampIdx = () => { cursor.idx = Math.max(0, Math.min(cursor.idx, p.cols[cursor.col].length - 1)); };
        if (lower === "ArrowLeft") { nav(() => { cursor.col = (cursor.col + 7) % 8; clampIdx(); }); return; }
        if (lower === "ArrowRight") { nav(() => { cursor.col = (cursor.col + 1) % 8; clampIdx(); }); return; }
        if (lower === "ArrowUp") { nav(() => { if (cursor.row === "col") { if (cursor.idx <= 0) cursor.row = "top"; else cursor.idx--; } }); return; }
        if (lower === "ArrowDown") {
            nav(() => {
                if (cursor.row === "top") { cursor.row = "col"; cursor.idx = Math.max(0, p.cols[cursor.col].length - 1); }
                else cursor.idx = Math.min(p.cols[cursor.col].length - 1, cursor.idx + 1);
            });
            return;
        }
        if (k >= "1" && k <= "8") { nav(() => { cursor.row = "col"; cursor.col = +k - 1; cursor.idx = Math.max(0, p.cols[cursor.col].length - 1); }); return; }
        if (lower === "Enter" || lower === " ") {
            nav(() => {
                if (cursor.row === "top") { if (cursor.col < 4) cellClick(cursor.col); else foundationClick(cursor.col - 4); }
                else {
                    const col = p.cols[cursor.col];
                    if (col.length) colCardClick(cursor.col, Math.min(cursor.idx, col.length - 1));
                    else colBaseClick(cursor.col);
                }
            });
        }
    }
    root.addEventListener("click", handleClick);
    boardEl.addEventListener("dblclick", handleDbl);
    boardEl.addEventListener("contextmenu", handleCtx);
    document.addEventListener("keydown", handleKey);
    let ro = null;
    const onResize = () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => { rafId = 0; renderBoard(); });
    };
    if (typeof ResizeObserver === "function") { ro = new ResizeObserver(onResize); ro.observe(wrapEl); }
    else window.addEventListener("resize", onResize);

    /* ---------- boot: help guide is shown before play starts ---------- */
    currentLevel = Math.max(1, Math.floor(Number(progress.current) || progress.unlocked || 1));
    state = initState(currentLevel, dealForLevel(currentLevel));
    resetClient();
    publish();
    announce();
    try { boardEl.focus({ preventScroll: true }); } catch (err) { /* older browsers */ }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"freecell"));
            dead = true;
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("dblclick", handleDbl);
            boardEl.removeEventListener("contextmenu", handleCtx);
            document.removeEventListener("keydown", handleKey);
            if (ro) ro.disconnect();
            else window.removeEventListener("resize", onResize);
            clearAllTimers();
            if (rafId) cancelAnimationFrame(rafId);
            root.replaceChildren();
        },
    };
}
