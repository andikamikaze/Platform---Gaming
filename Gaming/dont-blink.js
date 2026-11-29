/* ==== GAME: dont-blink.js ==== */
/*
 * Dont Blink - ported to the game template (export META + mount).
 * Setelah edit: node tools/build-games-manifest.mjs
 *
 * - 8 ronde tetap (bukan generator level acak tanpa akhir), pembuatan grid
 *   seeded per-match dan SELALU ada tepat 1 perubahan -> selalu bisa diselesaikan.
 * - Turn-based: vs Bot (mode "ai") atau 1v1 (mode "room", host authoritative).
 * - Giliran pertama diacak tiap match; kursi P1/P2 diacak tiap match (online).
 * - Layout: HUD bar (info + tombol ikon), board penuh tinggi, overlay
 *   start/result/pause/cheat/help di dalam board. Bantuan internal sekali jalan.
 * - Desktop: mouse + keyboard (1-9, panah + Enter, Space, H, C, P, R, Esc).
 * - Cheat overlay: reveal target, slow watch, infinite lives, auto spot.
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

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
const FIND_MS = 15000; /* batas waktu mencari (anti-stall di multiplayer) */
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

/* PRNG deterministik: grid identik untuk host & guest, match selalu valid */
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
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const authority = !online || room.isHost; /* hanya host/offline yang menjalankan clock */
    let roomData = (room && room.room) || null;
    let state = null;

    let destroyed = false;
    let cheatsOpen = false;
    let helpOpen = false;
    let paused = false;
    let frozen = false;
    let freezeAt = 0;
    let freezePerfAt = 0;
    let kbMode = false;
    let cursor = 0;
    let botPlan = null;      /* lokal (offline), tidak diserialisasi */
    let autoTag = "";
    let matchCounter = 0;
    let lastGridKey = "";
    let lastPhase = "";
    let changeApplied = true;
    const offs = [];

    /* bantuan internal: tampil sekali per perangkat, dibuka lagi lewat H / tombol Help */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("dontBlinkHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("dontBlinkHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "db",
      boardClass: "db-board",
      category: context.category || META.category,
      hud: { values: { round: "1/" + ROUNDS, score: 0, time: FIND_MS / 1000 }, hiddenChips: ["lives"] },
      info: [
        { raw: '<span class="gui-chip db-seat" data-seat="0"><span class="db-seat-name"><b data-tag>P1</b><span data-name>You</span><i class="db-cflag" data-cflag hidden>C</i></span><b data-score>0</b><span class="db-lives"><i data-life></i><i data-life></i><i data-life></i></span></span>' },
        { raw: '<span class="gui-chip db-seat" data-seat="1"><span class="db-seat-name"><b data-tag>P2</b><span data-name>' + (online ? "Player 2" : "Bot") + '</span><i class="db-cflag" data-cflag hidden>C</i></span><b data-score>0</b><span class="db-lives"><i data-life></i><i data-life></i><i data-life></i></span></span>' },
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
        cover: {
          title: '<span data-el="coverTitle">Dont Blink</span>',
          body: '<p data-el="coverSub" hidden></p>',
          primary: "Start", primaryAction: "start", primaryAttrs: ' data-el="coverBtn"',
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
            { title: "Desktop", items: [
              "Memorize the grid during watch, then spot the one shape that changed after the blink.",
              'Click the changed cell, or press <span class="gui-kbd">1</span>–<span class="gui-kbd">9</span> to pick by index.',
              '<span class="gui-kbd">←</span><span class="gui-kbd">→</span><span class="gui-kbd">↑</span><span class="gui-kbd">↓</span> move the cursor, <span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> confirms.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: ["Tap the changed cell directly; no virtual buttons needed."] },
            { title: "Rules", items: [
              "There are " + ROUNDS + " rounds; exactly one cell changes (color, shape or size) every round.",
              "You have " + LIVES + " lives. A wrong pick or a timeout costs one life unless cheat is on.",
              "Players alternate who goes first; seats are shuffled online.",
              "Run the rival out of lives, or lead in score after " + ROUNDS + " rounds, to win.",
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
    const board = $("[data-board]");
    const statusEl = $("[data-status]"),
        phaseEl = $("[data-phase]"),
        countEl = $("[data-count]"),
        gridEl = $("[data-grid]"),
        flashEl = $("[data-flash]"),
        coverEl = $('[data-ov="cover"]'),
        coverTitleEl = $('[data-el="coverTitle"]'),
        coverSubEl = $('[data-el="coverSub"]'),
        coverBtnEl = $('[data-el="coverBtn"]'),
        pauseBtnEl = $('[data-ui-action="pause"]'),
        cheatsBtnEl = $('[data-ui-action="cheats"]');
    if (coverBtnEl) {
        coverBtnEl.textContent = "";
        const coverLabel = document.createElement("span");
        coverLabel.className = "gui-btn-label";
        coverLabel.textContent = "Start";
        coverBtnEl.appendChild(coverLabel);
    }
    const ov = {
        cover: coverEl,
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const seatEls = Array.from(root.querySelectorAll(".db-seat"));
    const cheatInputs = Array.from(root.querySelectorAll("[data-cheat]"));

    /* ---------------- helpers ---------------- */
    const now = () => Date.now();
    const mySeat = () => (state ? state.seatMap[playerIndex] : 0);
    const activeSeat = () => (state.first + state.round - 1) % 2;
    const myCheats = () => (state && state.cheats && state.cheats[mySeat()]) || {};
    const seatName = (s) => {
        if (!state) return s === 0 ? "P1" : "P2";
        if (s === mySeat()) return "You";
        if (!online) return "Bot";
        const p = state.seatMap.indexOf(s);
        const rec = roomData && roomData.players && roomData.players[p];
        return (rec && rec.name) || "Player " + (p + 1);
    };

    /* ---------------- freeze / overlays ---------------- */
    function shiftClock(ms) {
        if (!authority || !state || !ms || ms < 0) return;
        if (state.endsAt) state.endsAt += ms;
        if (state.changeAt) state.changeAt += ms;
        if (state.findAt) state.findAt += ms;
        if (botPlan) botPlan.at += ms;
    }
    function syncFreeze() {
        const next = paused || helpOpen || cheatsOpen;
        if (next === frozen) return;
        frozen = next;
        if (frozen) {
            freezeAt = Date.now();
            freezePerfAt = performance.now();
        } else {
            const shift = freezeAt ? Date.now() - freezeAt : 0;
            const perfShift = freezePerfAt ? performance.now() - freezePerfAt : 0;
            freezeAt = 0;
            freezePerfAt = 0;
            void perfShift; /* penanda performa: tidak dipakai engine turn-based */
            shiftClock(shift);
            if (online && authority && state) publish();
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
        if (!authority) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { cheatsOpen = false; helpOpen = false; }
        syncFreeze();
        render();
    }
    function syncOverlays() {
        const showCover = !state || state.phase === "idle" || showOver();
        ov.cover.hidden = !showCover || cheatsOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen || paused;
        ov.help.hidden = !helpOpen;
        if (cheatsBtnEl) {
            const c = myCheats();
            const active = Object.keys(c).filter((k) => c[k]).length;
            cheatsBtnEl.classList.toggle("on", active > 0);
            cheatsBtnEl.classList.toggle("on", active > 0);
        }
        if (pauseBtnEl) {
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
            pauseBtnEl.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtnEl.title = paused ? "Resume (P)" : "Pause (P)";
            pauseBtnEl.disabled = !authority;
        }
    }
    function showOver() { return Boolean(state && state.phase === "over"); }

    /* ---------------- state (serializable, host-authoritative) ---------------- */
    function blankState() {
        return {
            phase: "idle", round: 1, first: 0, seatMap: [0, 1],
            seed: 0, matchId: 0, n: 0, cells: [], ci: -1, before: null,
            pick: null, good: false, scores: [0, 0], lives: [LIVES, LIVES],
            cheats: [{}, {}], endsAt: 0, changeAt: 0, findAt: 0,
            winner: null, reason: "",
        };
    }

    function newMatch() {
        const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
        const r = mulberry32(seed);
        const keepCheats = state && state.cheats ? state.cheats : [{}, {}];
        /* kursi P1/P2 diacak tiap match (online); offline pemain selalu kursi 0 */
        const hostSeat = online ? (r() < 0.5 ? 0 : 1) : 0;
        matchCounter += 1;
        state = blankState();
        state.seed = seed;
        state.matchId = matchCounter;
        state.seatMap = online ? [hostSeat, 1 - hostSeat] : [0, 1];
        state.first = r() < 0.5 ? 0 : 1; /* siapa jalan duluan: acak (bot & multiplayer) */
        state.cheats = keepCheats;
        beginRound(1);
    }

    function beginRound(k) {
        const seat = (state.first + k - 1) % 2;
        const slow = !!(state.cheats[seat] && state.cheats[seat].slow);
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
        botPlan = null;
        publish();
    }

    function resolvePick(i) {
        const seat = activeSeat();
        const good = i === state.ci;
        state.pick = i;
        state.good = good;
        if (good) state.scores[seat] += 1;
        else if (!(state.cheats[seat] && state.cheats[seat].lives)) {
            state.lives[seat] = Math.max(0, state.lives[seat] - 1);
        }
        state.phase = "reveal";
        state.endsAt = now() + REVEAL_MS;
        publish();
    }

    function finish(winner, reason) {
        state.phase = "over";
        state.winner = winner;
        state.reason = reason;
        state.endsAt = 0;
        if (!online) {
            try {
                const prev = Number(localStorage.getItem(META.bestKey)) || 0;
                const sc = state.scores[mySeat()];
                if (sc > prev) localStorage.setItem(META.bestKey, String(sc));
            } catch (err) { /* storage tidak tersedia */ }
        }
        publish();
    }

    /* transisi waktu, hanya dijalankan authority (offline / host) */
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
            if (!online && activeSeat() === 1) {
                /* bot: akurasi menurun sesuai ronde, delay manusiawi */
                const acc = Math.max(0.5, 0.93 - (state.round - 1) * 0.05);
                let i = state.ci;
                if (Math.random() >= acc) {
                    do { i = Math.floor(Math.random() * state.cells.length); } while (i === state.ci);
                }
                botPlan = { at: t + 700 + Math.floor(Math.random() * 1600), i };
            }
            publish();
        } else if (state.phase === "find") {
            resolvePick(-1); /* timeout dihitung miss */
        } else if (state.phase === "reveal") {
            const seat = activeSeat();
            if (state.lives[seat] <= 0) finish(1 - seat, "lives");
            else if (state.round >= ROUNDS) {
                const a = state.scores[0], b = state.scores[1];
                finish(a === b ? -1 : a > b ? 0 : 1, "rounds");
            } else beginRound(state.round + 1);
        }
    }

    /* ---------------- template plumbing ---------------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(action, actor) {
        if (destroyed || !authority || !state || !action) return;
        if (actor !== 0 && actor !== 1) return;
        const seat = state.seatMap[actor];
        if (action.type === "start") { newMatch(); return; }
        if (action.type === "cheat") {
            if (!CHEAT_DEFS.some((d) => d.key === action.key)) return;
            if (!state.cheats) state.cheats = [{}, {}];
            if (!state.cheats[seat]) state.cheats[seat] = {};
            state.cheats[seat][action.key] = !!action.on;
            publish();
            return;
        }
        if (action.type === "tap") {
            if (state.phase !== "find" || seat !== activeSeat()) return;
            const i = action.i;
            if (!Number.isInteger(i) || i < 0 || i >= state.cells.length) return;
            resolvePick(i);
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, playerIndex);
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
        const mine = s.phase === "find" && activeSeat() === mySeat();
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
        if (frozen) return; /* zaman dibekukan: jangan hitung mundur saat pause/help/cheat */
        if (s.phase === "watch" || s.phase === "find") {
            countEl.textContent = String(Math.max(0, Math.ceil((s.endsAt - now()) / 1000)));
        } else countEl.textContent = "";
    }

    function render() {
        if (destroyed) return;
        const s = state;
        if (!s) { /* guest menunggu state pertama dari host */
            statusEl.textContent = "Connecting...";
            phaseEl.textContent = "";
            countEl.textContent = "";
            coverTitleEl.textContent = META.name;
            coverSubEl.hidden = false;
            coverSubEl.textContent = "Waiting for host...";
            coverBtnEl.hidden = true;
            syncOverlays();
            return;
        }

        const mine = activeSeat() === mySeat();
        const who = mine ? "You" : seatName(activeSeat());
        let phaseTxt = "", statusTxt = "Ready";
        if (s.phase === "watch") {
            phaseTxt = mine ? "Memorize" : who + " memorizing...";
            statusTxt = s.round === 1 ? who + (mine ? " go first" : " goes first") : mine ? "Your turn" : who + "'s turn";
        } else if (s.phase === "blink") {
            phaseTxt = "";
            statusTxt = mine ? "Your turn" : who + "'s turn";
        } else if (s.phase === "find") {
            phaseTxt = mine ? "Spot the change" : who + " looking...";
            statusTxt = mine ? "Your turn" : "Waiting";
        } else if (s.phase === "reveal") {
            phaseTxt = s.good ? "Spotted" : s.pick === -1 ? "Too slow" : "Missed";
            statusTxt = phaseTxt;
        } else if (s.phase === "over") {
            statusTxt = "Finished";
        }
        statusEl.textContent = statusTxt;
        phaseEl.textContent = phaseTxt;
        ui.setChip("round", Math.min(s.round, ROUNDS) + "/" + ROUNDS);
        ui.setChip("score", s.scores[mySeat()]);
        ui.setChip("lives", s.lives[mySeat()]);

        seatEls.forEach((el, seat) => {
            el.classList.toggle("on", (s.phase === "watch" || s.phase === "blink" || s.phase === "find") && activeSeat() === seat);
            el.querySelector("[data-name]").textContent = seatName(seat);
            el.querySelector("[data-score]").textContent = String(s.scores[seat]);
            const lv = s.lives[seat];
            el.querySelectorAll("[data-life]").forEach((d, j) => d.classList.toggle("off", j >= lv));
            const ch = !!(s.cheats && s.cheats[seat] && CHEAT_DEFS.some((d) => s.cheats[seat][d.key]));
            el.querySelector("[data-cflag]").hidden = !ch;
        });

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

        if (s.phase === "idle" || showOver()) {
            let title = META.name, sub = "", btn = "Start";
            if (showOver()) {
                title = s.winner === -1 ? "Draw" : s.winner === mySeat() ? "You win" : seatName(s.winner) + " wins";
                sub = s.scores[0] + " - " + s.scores[1] + (s.reason === "lives" ? " | out of lives" : "");
                btn = "Play again";
            }
            coverTitleEl.textContent = title;
            coverSubEl.textContent = sub;
            coverSubEl.hidden = !sub;
            coverBtnEl.hidden = false;
            const coverLabel = coverBtnEl.querySelector(".gui-btn-label");
            if (coverLabel) coverLabel.textContent = btn;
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
    }

    /* ---------------- input ---------------- */
    function tap(i) {
        const s = state;
        if (frozen || !s || s.phase !== "find" || activeSeat() !== mySeat()) return;
        kbMode = false;
        submitAction({ type: "tap", i });
    }
    function restartGame() {
        paused = false;
        helpOpen = false;
        cheatsOpen = false;
        syncFreeze();
        submitAction({ type: "start" });
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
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
            else if (a === "cheats") toggleCheats();
            else if (a === "cheats-close") toggleCheats(false);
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
            else if (authority) togglePause();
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
        if (s.phase === "idle" || showOver()) {
            if (k === " " || k === "Enter") {
                if (event.target.closest && event.target.closest("button")) return; /* aktivasi native */
                event.preventDefault();
                submitAction({ type: "start" });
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

    /* ---------------- clock: 1 tick ringan, tanpa write Firebase per detik ---------------- */
    const tickId = setInterval(() => {
        if (destroyed || !state || frozen) return;
        const s = state, t = now();
        tickText();
        if (s.phase === "blink" && !changeApplied && t >= s.changeAt) {
            const el = gridEl.children[s.ci];
            if (el) el.innerHTML = cellSvg(s.cells[s.ci]);
            changeApplied = true;
        }
        if (authority && s.endsAt && t >= s.endsAt &&
            (s.phase === "watch" || s.phase === "blink" || s.phase === "find" || s.phase === "reveal")) {
            advance();
        }
        if (!online && s.phase === "find" && botPlan && activeSeat() === 1 && t >= botPlan.at) {
            const p = botPlan;
            botPlan = null;
            applyAction({ type: "tap", i: p.i }, 1);
        }
        if (s.phase === "find" && activeSeat() === mySeat() && myCheats().auto) {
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

    syncFreeze();
    if (online) {
        offs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = blankState();
            publish();
            offs.push(room.onAction((action) => applyAction(action, 1)));
        } else {
            offs.push(room.onState((nextState) => { state = nextState; render(); }));
            render();
        }
    } else {
        state = blankState();
        render();
    }

    return {
        destroy() {
            destroyed = true;
            clearInterval(tickId);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            gridEl.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
            for (const off of offs) {
                if (typeof off === "function") { try { off(); } catch (err) { /* noop */ } }
            }
        },
    };
}
