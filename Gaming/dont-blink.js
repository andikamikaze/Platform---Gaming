/* ==== GAME: dont-blink.js ==== */
/*
 * Dont Blink - ported to the game template (export META + mount).
 * Setelah edit: node tools/build-games-manifest.mjs
 *
 * - Singleplayer: tanpa bot, tanpa kursi/turn, tanpa room. Satu pemain,
 *   8 ronde tetap, grid seeded per-match dan SELALU ada tepat 1 perubahan.
 * - "How to play" (help internal) muncul lebih dulu setiap kali game dibuka;
 *   clock dibekukan sampai panduan ditutup.
 * - Layout: HUD bar (chip + tombol ikon), board penuh tinggi, overlay
 *   result/pause/cheat/help di dalam board. Styling gameplay ada di
 *   CSS/games.css blok .db-*.
 * - Desktop: mouse + keyboard (1-9, panah + Enter, Space, H, C, P, R, Esc).
 * - Cheat overlay: reveal target, slow watch, infinite lives, auto spot.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- dont-blink (.db-) ---- */
.game-app[data-db] > .game-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:clamp(56px,7vw,64px) clamp(8px,1.5vw,16px) clamp(8px,1.5vw,16px);border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:var(--gui-surface-soft)}
.game-app[data-db] > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.db-grid{display:grid;grid-template-columns:repeat(var(--n,3),minmax(0,1fr));gap:clamp(6px,1.2vw,12px);width:min(100%,calc(var(--n,3) * 92px));margin:0 auto;aspect-ratio:1/1}
.db-cell{position:relative;display:grid;place-items:center;min-width:0;padding:6px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;touch-action:manipulation;transition:border-color .15s,background .15s,box-shadow .15s,transform .15s}
.db-cell svg{display:block;width:100%;height:100%;max-width:76px;max-height:76px;pointer-events:none}
.db-cell:not(:disabled):hover{border-color:var(--gui-accent);background:var(--gui-surface-soft);transform:translateY(-1px)}
.db-grid.locked .db-cell{cursor:default}
.db-grid.locked .db-cell:hover{border-color:var(--gui-line);background:var(--gui-surface);transform:none}
.db-cell.good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 14%,var(--gui-surface));box-shadow:0 0 0 2px var(--gui-green)}
.db-cell.bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface))}
.db-cell.hint{border-color:var(--gui-amber);box-shadow:0 0 0 2px var(--gui-amber)}
.db-cell.cursor{outline:2px dashed var(--gui-accent);outline-offset:2px}
.db-flash{position:absolute;inset:0;z-index:2;background:#fff;opacity:0;pointer-events:none}
.db-flash.go{animation:db-flash .46s ease-out}
@keyframes db-flash{0%{opacity:0}35%{opacity:.9}100%{opacity:0}}
.db-status-dot{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%;background:var(--gui-muted)}
@media (max-width:640px){
.db-grid{width:min(100%,calc(var(--n,3) * 64px))}
.db-cell{padding:4px;border-radius:10px}
}
`;


export const META = {
    id: "dont-blink", // harus sama dengan nama file (tanpa .js)
    name: "Dont Blink",
    category: "educational",
    catLabel: "Educational",
    desc: "Memorize the grid, then spot the one shape that changed after the blink.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 24s8-11 22-11 22 11 22 11-8 11-22 11S2 24 2 24z"/><circle cx="24" cy="24" r="5"/></svg>',
    bg: ["#fda4af", "#f43f5e"],
    bestKey: "dontBlinkBest",
};

/* ---------------- constants ---------------- */
const ROUNDS = 8;
const LIVES = 3;
const FIND_MS = 15000; /* batas waktu mencari */
const BLINK_MS = 460;
const CHANGE_MS = 150; /* perubahan diterapkan di tengah kedipan */
const REVEAL_MS = 1250;
const SIZES = [3, 3, 4, 4, 4, 5, 5, 5];
const KINDS = ["color", "shape", "color", "size", "shape", "size", "color", "shape"];

const SHAPES = {
    circle: '<circle cx="20" cy="20" r="13"/>',
    square: '<rect x="8" y="8" width="24" height="24" rx="4"/>',
    triangle: '<path d="M20 7l13 24H7z"/>',
    diamond: '<path d="M20 6l14 14-14 14L6 20z"/>',
    star: '<path d="M20 6l4.2 9.2 10 .9-7.6 6.6 2.3 9.8L20 26.8l-8.9 5.7 2.3-9.8L5.8 16.1l10-.9z"/>',
    hexagon: '<path d="M20 6l12 7v14l-12 7-12-7V13z"/>',
};
const COLORS = ["#ef4444", "#f59e0b", "#34d399", "#38bdf8", "#a78bfa", "#f472b6"];
const SHAPE_KEYS = Object.keys(SHAPES);

const CHEAT_DEFS = [
    { key: "reveal", label: "Reveal target" },
    { key: "slow", label: "Slow watch x2.5" },
    { key: "lives", label: "Infinite lives" },
    { key: "auto", label: "Auto spot" },
];

/* PRNG deterministik: grid selalu valid & bisa diselesaikan */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeRound(seed, idx, slow) {
    const rnd = mulberry32((seed + idx * 7919) >>> 0);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const n = SIZES[idx];
    const kind = KINDS[idx];
    const cells = [];
    for (let k = 0; k < n * n; k++) {
        cells.push({ shape: pick(SHAPE_KEYS), color: pick(COLORS), big: false });
    }
    const ci = Math.floor(rnd() * cells.length);
    const before = Object.assign({}, cells[ci]);
    const t = cells[ci];
    /* tepat satu perubahan yang dijamin terlihat -> ronde selalu bisa diselesaikan */
    if (kind === "color") {
        let c;
        do { c = pick(COLORS); } while (c === t.color);
        t.color = c;
    } else if (kind === "shape") {
        let s;
        do { s = pick(SHAPE_KEYS); } while (s === t.shape);
        t.shape = s;
    } else {
        t.big = true;
    }
    const obs = Math.max(1800, 3600 - idx * 220);
    return { n, cells, ci, before, obs: Math.round(obs * (slow ? 2.5 : 1)) };
}

function cellSvg(c) {
    const scale = c.big ? ' transform="translate(20 20) scale(1.28) translate(-20 -20)"' : "";
    return (
        '<svg viewBox="0 0 40 40"' + scale +
        ' fill="' + c.color + '" stroke="rgba(0,0,0,.18)" stroke-width="1" aria-hidden="true">' +
        SHAPES[c.shape] + "</svg>"
    );
}

/* ---------------- mount ---------------- */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"dont-blink"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    let destroyed = false;
    let cheatsOpen = false;
    let helpOpen = true; /* "How to play" muncul lebih dulu setiap kali masuk game */
    let paused = false;
    let frozen = false;
    let freezeAt = 0;
    let kbMode = false;
    let cursor = 0;
    let autoTag = "";
    let matchCounter = 0;
    let lastGridKey = "";
    let lastPhase = "";
    let changeApplied = true;

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "db",
      boardClass: "db-board",
      category: context.category || META.category,
      hud: { values: { round: "1/" + ROUNDS, score: 0, lives: LIVES, time: FIND_MS / 1000 } },
      info: [
        { raw: '<span class="gui-chip db-status"><i class="db-status-dot"></i><span data-status aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip"><span data-phase aria-live="polite"></span></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const grid = mk("div", { class: "db-grid", "data-grid": "", style: "--n:3" }, board);
          mk("div", { class: "db-flash", "data-flash": "", "aria-hidden": "true" }, board);
          return { grid };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="overTitle"></span>',
          body: '<p data-el="overSub"></p>',
          primary: "Play again", primaryAction: "restart",
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: CHEAT_DEFS.map((d) => ({ key: "cheat", value: d.key, label: d.label })),
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Memorize the grid during watch, then spot the one shape that changed after the blink.",
              "Finish all " + ROUNDS + " rounds before you run out of lives.",
            ] },
            { title: "Desktop", items: [
              'Click the changed cell, or press <span class="gui-kbd">1</span>–<span class="gui-kbd">9</span> to pick by index.',
              '<span class="gui-kbd">←</span><span class="gui-kbd">→</span><span class="gui-kbd">↑</span><span class="gui-kbd">↓</span> move the cursor, <span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> confirms.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: ["Tap the changed cell directly; no virtual buttons needed."] },
            { title: "Rules", items: [
              "There are " + ROUNDS + " rounds; exactly one cell changes (color, shape or size) every round.",
              "You have " + LIVES + " lives. A wrong pick or a timeout costs one life unless cheat is on.",
              "Your best score is saved on this device.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol standar & close memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const roundAlias = root.querySelector('[data-hud="round"]');
    if (roundAlias) roundAlias.dataset.round = "";
    const countAlias = root.querySelector('[data-hud="time"]');
    if (countAlias) countAlias.dataset.count = "";

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-status]"),
        phaseEl = $("[data-phase]"),
        countEl = $("[data-count]"),
        gridEl = $("[data-grid]"),
        flashEl = $("[data-flash]"),
        overEl = $('[data-ov="over"]'),
        overTitleEl = $('[data-el="overTitle"]'),
        overSubEl = $('[data-el="overSub"]'),
        pauseBtnEl = $('[data-ui-action="pause"]'),
        cheatsBtnEl = $('[data-ui-action="cheats"]');
    const ov = {
        over: overEl,
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const helpPrimary = ov.help && ov.help.querySelector(".gui-primary");
    const cheatInputs = Array.from(root.querySelectorAll("[data-cheat]"));

    /* ---------------- helpers ---------------- */
    const now = () => Date.now();
    const myCheats = () => (state && state.cheats) || {};

    function focusHelp() {
        if (helpOpen && helpPrimary && !ov.help.contains(document.activeElement)) {
            helpPrimary.focus({ preventScroll: true });
        }
    }

    /* ---------------- freeze / overlays ---------------- */
    function shiftClock(ms) {
        if (!state || !ms || ms < 0) return;
        if (state.endsAt) state.endsAt += ms;
        if (state.changeAt) state.changeAt += ms;
        if (state.findAt) state.findAt += ms;
    }
    function syncFreeze() {
        const next = paused || helpOpen || cheatsOpen;
        if (next === frozen) return;
        frozen = next;
        if (frozen) {
            freezeAt = now();
        } else {
            const shift = freezeAt ? now() - freezeAt : 0;
            freezeAt = 0;
            shiftClock(shift);
        }
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatsOpen = false; helpOpen = false; }
        syncFreeze();
        render();
    }
    function syncOverlays() {
        const overVisible = Boolean(state && state.phase === "over");
        ov.over.hidden = !overVisible || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen || paused;
        ov.help.hidden = !helpOpen;
        if (cheatsBtnEl) {
            const c = myCheats();
            const active = Object.keys(c).filter((k) => c[k]).length;
            cheatsBtnEl.classList.toggle("on", active > 0);
        }
        if (pauseBtnEl) {
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
            pauseBtnEl.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtnEl.title = paused ? "Resume (P)" : "Pause (P)";
        }
    }

    /* ---------------- state (lokal, single player) ---------------- */
    function blankState() {
        return {
            phase: "idle", round: 1,
            seed: 0, matchId: 0, n: 0, cells: [], ci: -1, before: null,
            pick: null, good: false, score: 0, lives: LIVES,
            cheats: {}, endsAt: 0, changeAt: 0, findAt: 0,
            reason: "",
        };
    }

    function newMatch() {
        const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
        const keepCheats = state && state.cheats ? state.cheats : {};
        matchCounter += 1;
        state = blankState();
        state.seed = seed;
        state.matchId = matchCounter;
        state.cheats = keepCheats;
        beginRound(1);
    }

    function beginRound(k) {
        const slow = !!state.cheats.slow;
        const gen = makeRound(state.seed, k - 1, slow);
        state.round = k;
        state.n = gen.n;
        state.cells = gen.cells;
        state.ci = gen.ci;
        state.before = gen.before;
        state.pick = null;
        state.good = false;
        state.phase = "watch";
        state.endsAt = now() + gen.obs;
        state.changeAt = 0;
        state.findAt = 0;
        publish();
    }

    function resolvePick(i) {
        const good = i === state.ci;
        state.pick = i;
        state.good = good;
        if (good) state.score += 1;
        else if (!state.cheats.lives) state.lives = Math.max(0, state.lives - 1);
        state.phase = "reveal";
        state.endsAt = now() + REVEAL_MS;
        publish();
    }

    function finish(reason) {
        state.phase = "over";
        state.reason = reason;
        state.endsAt = 0;
        try {
            const prev = Number(localStorage.getItem(META.bestKey)) || 0;
            if (state.score > prev) localStorage.setItem(META.bestKey, String(state.score));
        } catch (err) { /* storage tidak tersedia */ }
        publish();
    }

    /* transisi waktu */
    function advance() {
        const t = now();
        if (state.phase === "watch") {
            state.phase = "blink";
            state.changeAt = t + CHANGE_MS;
            state.endsAt = t + BLINK_MS;
            publish();
        } else if (state.phase === "blink") {
            state.phase = "find";
            state.findAt = t;
            state.endsAt = t + FIND_MS;
            publish();
        } else if (state.phase === "find") {
            resolvePick(-1); /* timeout dihitung miss */
        } else if (state.phase === "reveal") {
            if (state.lives <= 0) finish("lives");
            else if (state.round >= ROUNDS) finish("rounds");
            else beginRound(state.round + 1);
        }
    }

    /* ---------------- template plumbing ---------------- */
    function publish() {
        render();
    }

    function applyAction(action) {
        if (destroyed || !state || !action) return;
        if (action.type === "start" || action.type === "restart") { newMatch(); return; }
        if (action.type === "cheat") {
            if (!CHEAT_DEFS.some((d) => d.key === action.key)) return;
            state.cheats[action.key] = !!action.on;
            publish();
            return;
        }
        if (action.type === "tap") {
            if (state.phase !== "find") return;
            const i = action.i;
            if (!Number.isInteger(i) || i < 0 || i >= state.cells.length) return;
            resolvePick(i);
        }
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------------- render ---------------- */
    function buildGrid() {
        const s = state;
        if (!s || !s.cells.length) {
            gridEl.innerHTML = "";
            changeApplied = true;
            return;
        }
        const useBefore = s.phase === "watch" || (s.phase === "blink" && now() < s.changeAt);
        gridEl.style.setProperty("--n", String(s.n));
        let html = "";
        for (let i = 0; i < s.cells.length; i++) {
            const c = i === s.ci && useBefore ? s.before : s.cells[i];
            html += '<button type="button" class="db-cell" data-i="' + i + '" aria-label="Cell ' + (i + 1) + '">' + cellSvg(c) + "</button>";
        }
        gridEl.innerHTML = html;
        changeApplied = !useBefore;
    }

    function decorate() {
        const s = state;
        if (!s) return;
        const mine = s.phase === "find";
        gridEl.classList.toggle("locked", !mine);
        const reveal = mine && !!myCheats().reveal;
        const cells = gridEl.children;
        for (let i = 0; i < cells.length; i++) {
            const el = cells[i];
            el.classList.toggle("good", s.phase === "reveal" && i === s.ci);
            el.classList.toggle("bad", s.phase === "reveal" && Number.isInteger(s.pick) && s.pick >= 0 && s.pick === i && i !== s.ci);
            el.classList.toggle("hint", reveal && i === s.ci);
            el.classList.toggle("cursor", kbMode && mine && i === cursor);
        }
    }

    function tickText() {
        const s = state;
        if (!s) { countEl.textContent = ""; return; }
        if (frozen) return; /* zaman dibekukan saat pause/help/cheat */
        if (s.phase === "watch" || s.phase === "find") {
            countEl.textContent = String(Math.max(0, Math.ceil((s.endsAt - now()) / 1000)));
        } else countEl.textContent = "";
    }

    function render() {
        if (destroyed) return;
        const s = state;
        if (!s) return;

        let phaseTxt = "", statusTxt = "Ready";
        if (s.phase === "watch") {
            phaseTxt = "Memorize";
            statusTxt = s.round === 1 ? "Get ready" : "Round " + s.round;
        } else if (s.phase === "blink") {
            statusTxt = "Blink!";
        } else if (s.phase === "find") {
            phaseTxt = "Spot the change";
            statusTxt = "Your turn";
        } else if (s.phase === "reveal") {
            phaseTxt = s.good ? "Spotted" : s.pick === -1 ? "Too slow" : "Missed";
            statusTxt = phaseTxt;
        } else if (s.phase === "over") {
            statusTxt = "Finished";
        }
        statusEl.textContent = statusTxt;
        phaseEl.textContent = phaseTxt;
        ui.setChip("round", Math.min(s.round, ROUNDS) + "/" + ROUNDS);
        ui.setChip("score", s.score);
        ui.setChip("lives", s.lives);

        const gridKey = s.matchId + ":" + s.round + ":" +
            (s.phase === "watch" || s.phase === "blink" ? "b" : "a") + ":" +
            (s.phase === "reveal" ? s.pick : "");
        if (gridKey !== lastGridKey) {
            lastGridKey = gridKey;
            cursor = 0;
            buildGrid();
        }
        decorate();

        if (s.phase === "blink" && lastPhase !== "blink") {
            flashEl.classList.remove("go");
            void flashEl.offsetWidth; /* restart animasi */
            flashEl.classList.add("go");
        }
        lastPhase = s.phase;

        if (s.phase === "over") {
            overTitleEl.textContent = s.reason === "lives" ? "Game over" : "Well done!";
            overSubEl.textContent = "Score " + s.score + "/" + ROUNDS +
                (s.reason === "lives" ? " · Out of lives" : " · All rounds complete");
        }

        cheatInputs.forEach((button) => {
            const on = !!myCheats()[button.dataset.cheat];
            button.classList.toggle("on", on);
            button.setAttribute("aria-pressed", String(on));
            const em = button.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
        tickText();
        syncOverlays();
        if (helpOpen) focusHelp();
    }

    /* ---------------- input ---------------- */
    function tap(i) {
        if (frozen || !state || state.phase !== "find") return;
        kbMode = false;
        submitAction({ type: "tap", i });
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatsOpen = false;
        syncFreeze();
        submitAction({ type: "restart" });
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) {
            submitAction({ type: "cheat", key: cheatBtn.dataset.cheat, on: !myCheats()[cheatBtn.dataset.cheat] });
            return;
        }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "start") submitAction({ type: "start" });
            else if (a === "restart") restartGame();
            else if (a === "cheats") toggleCheats();
            else if (a === "cheats-close") toggleCheats(false);
            else if (a === "help-close") toggleHelp(false);
            return;
        }
        const cell = t.closest(".db-cell");
        if (cell) tap(Number(cell.dataset.i));
    }

    /* mouse + sentuhan: tap langsung sel grid (tanpa tombol virtual) */
    function handlePointer(event) {
        if (typeof event.button === "number" && event.button > 0) return;
        const cell = event.target.closest(".db-cell");
        if (!cell) return;
        event.preventDefault();
        tap(Number(cell.dataset.i));
    }

    function handleChange(event) {
        const input = event.target.closest("input[data-cheat]");
        if (!input) return;
        submitAction({ type: "cheat", key: input.dataset.cheat, on: input.checked });
    }

    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const k = event.key;
        const code = event.code || "";
        const tag = event.target && event.target.tagName;
        const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
        const is = (letter) => code === "Key" + letter || k === letter.toLowerCase() || k === letter.toUpperCase();

        /* prioritas: help -> cheats -> pause/Escape -> aksi game */
        if (is("H")) { event.preventDefault(); toggleHelp(); return; }
        if (is("C")) { event.preventDefault(); if (!helpOpen && !paused) toggleCheats(); return; }
        if (is("P") || k === "Escape") {
            event.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            return;
        }
        if (is("R") && !typing) { event.preventDefault(); restartGame(); return; }
        if (k === "Enter" || k === " ") {
            if (helpOpen) { event.preventDefault(); toggleHelp(false); return; }
            if (cheatsOpen) { event.preventDefault(); toggleCheats(false); return; }
            if (paused) { event.preventDefault(); togglePause(false); return; }
            if (frozen || typing || (event.target && event.target.closest && event.target.closest("button"))) return;
        }
        if (frozen || typing) { event.preventDefault(); return; }

        const s = state;
        if (!s) return;
        if (s.phase === "over") {
            if (k === " " || k === "Enter") {
                if (event.target.closest && event.target.closest("button")) return; /* aktivasi native */
                event.preventDefault();
                restartGame();
            }
            return;
        }
        if (s.phase !== "find") return;
        if (k >= "1" && k <= "9") {
            const i = Number(k) - 1;
            if (i < s.cells.length) tap(i);
            return;
        }
        const n = s.n;
        if (cursor >= n * n) cursor = 0;
        let r = Math.floor(cursor / n), c = cursor % n, moved = true;
        if (k === "ArrowLeft") c = (c + n - 1) % n;
        else if (k === "ArrowRight") c = (c + 1) % n;
        else if (k === "ArrowUp") r = (r + n - 1) % n;
        else if (k === "ArrowDown") r = (r + 1) % n;
        else moved = false;
        if (moved) { event.preventDefault(); kbMode = true; cursor = r * n + c; decorate(); return; }
        if (k === "Enter" || k === " ") {
            event.preventDefault();
            kbMode = true;
            tap(cursor);
        }
    }

    /* ---------------- clock ---------------- */
    const tickId = setInterval(() => {
        if (destroyed || !state || frozen) return;
        const s = state, t = now();
        tickText();
        if (s.phase === "blink" && !changeApplied && t >= s.changeAt) {
            const el = gridEl.children[s.ci];
            if (el) el.innerHTML = cellSvg(s.cells[s.ci]);
            changeApplied = true;
        }
        if (s.endsAt && t >= s.endsAt &&
            (s.phase === "watch" || s.phase === "blink" || s.phase === "find" || s.phase === "reveal")) {
            advance();
        }
        if (s.phase === "find" && myCheats().auto) {
            const tag = s.matchId + ":" + s.round;
            if (autoTag !== tag && t >= s.findAt + 350) {
                autoTag = tag;
                submitAction({ type: "tap", i: s.ci });
            }
        }
    }, 100);

    /* ---------------- wiring ---------------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    gridEl.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);

    state = blankState();
    newMatch();
    syncFreeze();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"dont-blink"));
            destroyed = true;
            clearInterval(tickId);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            gridEl.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}
