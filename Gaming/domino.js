/* ==== GAME: domino.js ==== */
/* Domino - Draw / Block / All Fives. Solo vs bot or online (room). */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "domino", // harus sama dengan nama file (tanpa .js)
    name: "Domino",
    category: "board",
    catLabel: "Board",
    desc: "Draw, Block, or All Fives domino - versus the bot or a friend.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="32" height="16" rx="3" fill="#f8fafc" stroke="#94a3b8"/><line x1="24" y1="8" x2="24" y2="24" stroke="#94a3b8"/><circle cx="16" cy="16" r="2.4" fill="#1e293b" stroke="none"/><circle cx="32" cy="12.5" r="2.4" fill="#1e293b" stroke="none"/><circle cx="32" cy="19.5" r="2.4" fill="#1e293b" stroke="none"/><rect x="14" y="28" width="20" height="14" rx="3" fill="#e2e8f0" stroke="#94a3b8" transform="rotate(-8 24 35)"/><circle cx="21" cy="35" r="2.2" fill="#1e293b" stroke="none"/><circle cx="28" cy="35" r="2.2" fill="#1e293b" stroke="none"/></svg>',
    bg: ["#7c2d12", "#78350f"],
};

/* ================= pure logic (serializable state) ================= */
const TARGET = 100;
const MODES = { draw: "Draw", block: "Block", fives: "All Fives" };
const pips = (t) => t.a + t.b;
const sum = (h) => h.reduce((x, t) => x + pips(t), 0);
const round5 = (n) => Math.round(n / 5) * 5;
const clone = (o) => JSON.parse(JSON.stringify(o));

function makeSet() {
    const t = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push({ a, b });
    return t;
}
function shuffle(arr) {
    const c = arr.slice();
    for (let i = c.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
}
function blank(hostSeat) {
    return {
        phase: "menu", mode: null, hostSeat,
        hands: [[], []], boneyard: [], chain: [],
        leftEnd: null, rightEnd: null, turn: 0,
        score: [0, 0], passes: 0, over: false, winner: null,
        locked: false, round: 0, last: null, endInfo: null,
    };
}
/* standard shuffled deal - random first player, no level generator */
function deal(mode, hostSeat, round = 1, score = [0, 0]) {
    const deck = shuffle(makeSet());
    return {
        ...blank(hostSeat), phase: "play", mode,
        hands: [deck.slice(0, 7), deck.slice(7, 14)],
        boneyard: deck.slice(14),
        turn: Math.random() < 0.5 ? 0 : 1,
        score: score.slice(), round,
    };
}
function playable(s, i) {
    const out = [];
    if (!s.chain.length) {
        s.hands[i].forEach((t, k) => out.push({ side: "R", tileIdx: k }));
        return out;
    }
    s.hands[i].forEach((t, k) => {
        if (t.a === s.leftEnd || t.b === s.leftEnd) out.push({ side: "L", tileIdx: k });
        if (t.a === s.rightEnd || t.b === s.rightEnd) out.push({ side: "R", tileIdx: k });
    });
    return out;
}
function place(s, i, tileIdx, side) {
    if (!playable(s, i).some((m) => m.tileIdx === tileIdx && m.side === side))
        return { err: "illegal" };
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    const tile = hands[i].splice(tileIdx, 1)[0];
    const chain = s.chain.map((e) => ({ ...e }));
    let L = s.leftEnd, R = s.rightEnd;
    if (!chain.length) {
        chain.push({ L: tile.a, R: tile.b }); L = tile.a; R = tile.b;
    } else if (side === "L") {
        const e = tile.a === L ? { L: tile.b, R: tile.a } : { L: tile.a, R: tile.b };
        chain.unshift(e); L = e.L;
    } else {
        const e = tile.a === R ? { L: tile.a, R: tile.b } : { L: tile.b, R: tile.a };
        chain.push(e); R = e.R;
    }
    let gained = 0;
    if (s.mode === "fives") {
        const tot = L + R;
        if (tot > 0 && tot % 5 === 0) gained = tot;
    }
    const score = s.score.slice();
    if (gained) score[i] += gained;
    return {
        s: {
            ...s, hands, chain, leftEnd: L, rightEnd: R, score,
            passes: 0, turn: 1 - i,
            last: { by: i, kind: "play", a: tile.a, b: tile.b, gained },
        },
        gained, tile,
    };
}
/* one tap: draw until something fits (or the yard runs dry) */
function drawAuto(s, i) {
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    const by = s.boneyard.slice();
    const cur = { ...s, hands, boneyard: by };
    let drew = 0;
    while (by.length && !playable(cur, i).length) {
        hands[i].push(by.shift()); drew++;
    }
    cur.last = { by: i, kind: "draw", drew };
    return { s: cur, drew, stuck: !playable(cur, i).length };
}
function pass(s) {
    const passes = s.passes + 1;
    const ns = { ...s, passes, turn: 1 - s.turn, last: { by: s.turn, kind: "pass" } };
    if (passes >= 2) {
        const p = [sum(s.hands[0]), sum(s.hands[1])];
        const winner = p[0] < p[1] ? 0 : p[1] < p[0] ? 1 : null;
        return finish(ns, winner, "locked");
    }
    return ns;
}
function finish(s, winner, kind) {
    const p = [sum(s.hands[0]), sum(s.hands[1])];
    const score = s.score.slice();
    let gained = 0;
    if (s.mode === "fives" && winner != null) {
        gained = round5(p[1 - winner]);
        score[winner] += gained;
    }
    const hit = s.mode === "fives" && (score[0] >= TARGET || score[1] >= TARGET);
    const phase = s.mode === "fives" && !hit ? "round" : "over";
    return { ...s, score, over: true, winner, locked: kind === "locked", phase, endInfo: { kind, winner, pips: p, gained } };
}
function bestMove(s, i) {
    const moves = playable(s, i);
    let best = null, bv = -1;
    for (const m of moves) {
        const r = place(s, i, m.tileIdx, m.side);
        if (r.err) continue;
        const t = s.hands[i][m.tileIdx];
        const v = (r.gained || 0) * 100 + pips(t) + (t.a === t.b ? 5 : 0);
        if (v > bv) { bv = v; best = m; }
    }
    return best;
}
/* Firebase RTDB drops empty arrays - rebuild them on receive */
function normalize(s) {
    if (!s) return s;
    return {
        ...s,
        hands: [(s.hands && s.hands[0]) || [], (s.hands && s.hands[1]) || []],
        boneyard: s.boneyard || [], chain: s.chain || [], score: s.score || [0, 0],
        leftEnd: s.leftEnd ?? null, rightEnd: s.rightEnd ?? null,
        winner: s.winner ?? null, last: s.last || null, endInfo: s.endInfo || null,
    };
}

/* ================= tile art ================= */
const PIPS = {
    0: [], 1: [[22, 22]],
    2: [[13, 13], [31, 31]],
    3: [[13, 13], [22, 22], [31, 31]],
    4: [[13, 13], [31, 13], [13, 31], [31, 31]],
    5: [[13, 13], [31, 13], [22, 22], [13, 31], [31, 31]],
    6: [[13, 12], [31, 12], [13, 22], [31, 22], [13, 32], [31, 32]],
};
function halfSVG(v, ox, oy) {
    return PIPS[v].map((p) =>
        '<circle cx="' + (ox + p[0]) + '" cy="' + (oy + p[1]) + '" r="3.6" fill="#18181b"/>'
    ).join("");
}
function tileSVG(t, vert, mini) {
    const cls = "dm-tile" + (vert ? " dm-vert" : "") + (mini ? " dm-mini" : "");
    if (vert) {
        return '<svg class="' + cls + '" viewBox="0 0 44 88" aria-hidden="true">' +
            '<rect x="1" y="1" width="42" height="86" rx="6" fill="#fafafa" stroke="#d4d4d8"/>' +
            '<line x1="5" y1="44" x2="39" y2="44" stroke="#d4d4d8" stroke-width="2"/>' +
            halfSVG(t.a, 0, 0) + halfSVG(t.b, 0, 44) + "</svg>";
    }
    return '<svg class="' + cls + '" viewBox="0 0 66 44" aria-hidden="true">' +
        '<rect x="1" y="1" width="64" height="42" rx="6" fill="#fafafa" stroke="#d4d4d8"/>' +
        '<line x1="33" y1="5" x2="33" y2="39" stroke="#d4d4d8" stroke-width="2"/>' +
        halfSVG(t.a, -11, 0) + halfSVG(t.b, 22, 0) + "</svg>";
}
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ================= mount ================= */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "dm",
      boardClass: "dm-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip dm-chip"><i class="dm-dot" data-hud="dot"></i><span data-hud="status" aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="mode">Solo</span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="round" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="score" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="bone" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="chain" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="hand" hidden></span>' },
        { raw: '<span class="gui-chip dm-chip" data-hud="seat" hidden></span>' },
      ],
      controls: [
        { label: "Mode", attrs: ' data-modes title="Change mode" aria-label="Change mode"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const main = mk("div", { class: "dm-board" }, board);
          const opp = mk("div", {}, main);
          mk("span", { class: "dm-label", "data-g": "opplabel" }, opp);
          mk("div", { class: "dm-row", "data-g": "opp" }, opp);
          const chainWrap = mk("div", { class: "dm-chainwrap" }, main);
          const lend = mk("button", { class: "dm-end", type: "button", "data-end": "L", "aria-label": "Left end" }, chainWrap);
          mk("span", { class: "gui-btn-label", text: "-" }, lend);
          const box = mk("div", { class: "dm-chainbox" }, chainWrap);
          mk("div", { class: "dm-chain", "data-g": "chain" }, box);
          const rend = mk("button", { class: "dm-end", type: "button", "data-end": "R", "aria-label": "Right end" }, chainWrap);
          mk("span", { class: "gui-btn-label", text: "-" }, rend);
          mk("div", { class: "dm-msg", "data-g": "msg", "aria-live": "polite" }, main);
          mk("div", { class: "dm-row dm-hand", "data-g": "hand" }, main);
          const controls = mk("div", { class: "dm-controls" }, main);
          const nav = mk("div", { class: "dm-nav" }, controls);
          mk("button", { class: "dm-btn", type: "button", "data-act": "sel-prev", "aria-label": "Previous tile", text: "Prev" }, nav);
          mk("button", { class: "dm-btn", type: "button", "data-act": "sel-next", "aria-label": "Next tile", text: "Next" }, nav);
          mk("div", { class: "dm-primary", "data-g": "primary" }, controls);
          return {};
        },
      },
      overlays: {
        menu: { title: "Domino", body: '<div data-card="menu"></div>' },
        round: { title: "Round", body: '<div data-card="round"></div>' },
        over: { title: "Game over", body: '<div data-card="over"></div>' },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          body: '<div data-card="cheat"></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click a tile in your hand to play it; use <span class="gui-kbd">â†</span> <span class="gui-kbd">â†’</span> to cycle legal tiles.',
              '<span class="gui-kbd">Enter</span> / <span class="gui-kbd">Space</span> play the selected tile; <span class="gui-kbd">L</span> / <span class="gui-kbd">E</span> pick the left / right end.',
              '<span class="gui-kbd">D</span> draw from the boneyard; <span class="gui-kbd">K</span> pass when no tile fits.',
              '<span class="gui-kbd">H</span> help Â· <span class="gui-kbd">C</span> cheats Â· <span class="gui-kbd">P</span> pause Â· <span class="gui-kbd">R</span> restart Â· <span class="gui-kbd">Esc</span> close.',
            ] },
            { title: "Mobile", items: [
              "Tap a tile to play. The HUD holds Help, Cheats, Pause, Restart, Mode and Exit.",
              "Tap the highlighted end marker (or its on-screen button) when a tile fits both ends.",
            ] },
            { title: "Rules", items: [
              "Match a tile to either open end of the chain. First player is random.",
              "Draw: pull tiles until one fits, then play or pass. Block: pass when stuck.",
              "All Fives: matching ends summing to a multiple of 5 scores those pips; first to 100 wins.",
              "Empty your hand or lock the board with the lower pip total to win the round.",
              "Pause freezes the bot and all timers; your progress resumes exactly where it stopped.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const statusEl = $('[data-hud="status"]');
    const chips = {
        mode: $('[data-hud="mode"]'), round: $('[data-hud="round"]'),
        score: $('[data-hud="score"]'), bone: $('[data-hud="bone"]'),
        chain: $('[data-hud="chain"]'), hand: $('[data-hud="hand"]'), seat: $('[data-hud="seat"]'),
    };
    const oppLabel = $('[data-g="opplabel"]');
    const oppRow = $('[data-g="opp"]');
    const chainEl = $('[data-g="chain"]');
    const chainBox = $(".dm-chainbox");
    const lendBtn = $('[data-end="L"]');
    const rendBtn = $('[data-end="R"]');
    const msgEl = $('[data-g="msg"]');
    const handEl = $('[data-g="hand"]');
    const primaryEl = $('[data-g="primary"]');
    const navPrev = $('[data-act="sel-prev"]');
    const navNext = $('[data-act="sel-next"]');
    const ov = {
        menu: $('[data-ov="menu"]'), round: $('[data-ov="round"]'),
        over: $('[data-ov="over"]'), cheat: $('[data-ov="cheat"]'),
        pause: $('[data-ov="pause"]'), help: $('[data-ov="help"]'),
    };
    const card = {
        menu: $('[data-card="menu"]'), round: $('[data-card="round"]'),
        over: $('[data-card="over"]'), cheat: $('[data-card="cheat"]'),
    };
    const restartBtn = $("[data-restart]");
    const modesBtn = $("[data-modes]");
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");

    /* ---------- local (non-shared) state ---------- */
    let destroyed = false;
    let sel = -1;
    let cheatOpen = false;
    let helpOpen = false;
    let paused = false;
    const cheats = { reveal: false, peek: false, hint: false };
    let history = [];
    let msgOverride = null;
    let lastChainLen = 0;
    const unsubs = [];

    /* First-run internal guide, shown once per install. */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("dominoHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("dominoHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* Pause-aware timers: the bot and flash messages freeze, and Date.now()
       anchors shift on resume so nothing jumps ahead after unpausing. */
    const timers = new Map();
    let deferredTimers = [];
    let pauseStart = 0, pauseOffset = 0;
    const nowMs = () => Date.now() - pauseOffset;

    const meName = playerName || "You";
    const oppName = () => (online ? "Opponent" : "Bot");
    const mySeat = () => (online && state ? (room.isHost ? state.hostSeat : 1 - state.hostSeat) : 0);
    const priv = () => (online ? Boolean(room.isHost) : true);

    function clearTimer(key) {
        const rec = timers.get(key);
        if (rec) { clearTimeout(rec.id); timers.delete(key); }
        deferredTimers = deferredTimers.filter((t) => t.key !== key);
    }
    function later(key, fn, ms) {
        clearTimer(key);
        if (destroyed) return;
        if (paused) {
            deferredTimers.push({ key, fn, wait: Math.max(0, ms) });
            return;
        }
        const id = setTimeout(() => {
            timers.delete(key);
            if (!destroyed && !paused) fn();
        }, ms);
        timers.set(key, { id, due: nowMs() + ms, fn });
        return id;
    }
    function pauseTimers() {
        const now = nowMs();
        for (const [key, rec] of timers) {
            clearTimeout(rec.id);
            deferredTimers.push({ key, fn: rec.fn, wait: Math.max(0, rec.due - now) });
        }
        timers.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers;
        deferredTimers = [];
        for (const t of queue) later(t.key, t.fn, t.wait);
    }
    function cancelBot() { clearTimer("bot"); }
    function snapshot() {
        if (online || !state) return;
        history.push(clone(state));
        if (history.length > 30) history.shift();
    }
    function flash(text) {
        msgOverride = text;
        render();
        later("flash", () => { msgOverride = null; render(); }, 900);
    }

    /* ---------- actions (host-authoritative when online) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        const t = action.type;
        const privileged = online ? actor === state.hostSeat : actor === 0;
        if (t === "start") {
            if (state.phase !== "menu" || !privileged || !MODES[action.mode]) return;
            cancelBot(); history = [];
            state = deal(action.mode, state.hostSeat);
        } else if (t === "restart") {
            if (state.phase === "menu" || !privileged) return;
            cancelBot(); history = [];
            state = deal(state.mode, state.hostSeat); // same mode, fresh deal
        } else if (t === "menu") {
            if (!privileged) return;
            cancelBot(); history = [];
            state = blank(state.hostSeat);
        } else if (t === "next") {
            if (state.phase !== "round" || !privileged) return;
            cancelBot(); history = [];
            state = deal(state.mode, state.hostSeat, state.round + 1, state.score);
        } else if (t === "play") {
            if (state.phase !== "play" || actor !== state.turn) return;
            const r = place(state, actor, action.tileIdx | 0, String(action.side));
            if (r.err) return;
            let ns = r.s;
            if (!ns.hands[actor].length) ns = finish(ns, actor, "domino");
            else if (ns.mode === "fives" && ns.score[actor] >= TARGET)
                ns = {
                    ...ns, over: true, winner: actor, phase: "over",
                    endInfo: { kind: "target", winner: actor, pips: [sum(ns.hands[0]), sum(ns.hands[1])], gained: r.gained }
                };
            state = ns;
        } else if (t === "draw") {
            if (state.phase !== "play" || actor !== state.turn || state.mode !== "draw" ||
                !state.boneyard.length || playable(state, actor).length) return;
            const r = drawAuto(state, actor);
            let ns = r.s;
            if (r.stuck) ns = { ...pass(ns), last: { by: actor, kind: "drawpass", drew: r.drew } };
            state = ns;
        } else if (t === "pass") {
            if (state.phase !== "play" || actor !== state.turn || playable(state, actor).length) return;
            if (state.mode === "draw" && state.boneyard.length) return;
            state = pass(state);
        } else return;
        sel = -1;
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        if (!online && (action.type === "play" || action.type === "draw" || action.type === "pass")) snapshot();
        applyAction(action, online ? state.hostSeat : 0);
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(clone(state)).catch(console.warn);
        maybeBot();
    }

    /* ---------- bot (AI mode only) ---------- */
    function maybeBot() {
        if (online || destroyed || !state || state.phase !== "play" || state.turn !== 1 || timers.has("bot")) return;
        later("bot", () => { botStep(); }, 650 + Math.random() * 550);
    }
    function botStep() {
        if (!state || state.phase !== "play" || state.turn !== 1) return;
        const moves = playable(state, 1);
        if (moves.length) {
            const m = bestMove(state, 1);
            applyAction({ type: "play", tileIdx: m.tileIdx, side: m.side }, 1);
        } else if (state.mode === "draw" && state.boneyard.length) {
            applyAction({ type: "draw" }, 1); // maybeBot() chains the follow-up play
        } else {
            applyAction({ type: "pass" }, 1);
        }
    }

    /* ---------- cheats ---------- */
    function undo() {
        if (online || !history.length || !state || state.phase === "menu") return;
        cancelBot();
        state = history.pop();
        sel = -1;
        publish();
    }
    function cheatAction(name) {
        if (name === "reveal" || name === "peek" || name === "hint") {
            cheats[name] = !cheats[name];
            render();
            return;
        }
        if (!state || state.phase === "menu") return;
        if (name === "undo") { undo(); return; }
        if (online || state.phase !== "play") return;
        if (name === "skip") {
            if (state.turn !== 1) return;
            cancelBot(); snapshot();
            state = { ...state, turn: 0, passes: 0, last: { by: 1, kind: "skip" } };
            publish();
        } else if (name === "points") {
            if (state.mode !== "fives") return;
            snapshot();
            const score = state.score.slice();
            score[0] += 25;
            let ns = { ...state, score, last: { by: 0, kind: "cheat" } };
            if (score[0] >= TARGET)
                ns = {
                    ...ns, over: true, winner: 0, phase: "over",
                    endInfo: { kind: "target", winner: 0, pips: [sum(ns.hands[0]), sum(ns.hands[1])], gained: 25 }
                };
            state = ns;
            publish();
        } else if (name === "win") {
            snapshot(); cancelBot();
            state = finish({ ...state, last: { by: 0, kind: "cheat" } }, 0, "domino");
            publish();
        }
    }

    /* ---------- selection helpers ---------- */
    const myTurn = () => state && state.phase === "play" && state.turn === mySeat();
    function legalIdxs() {
        if (!myTurn()) return [];
        return [...new Set(playable(state, mySeat()).map((m) => m.tileIdx))];
    }
    function legalSides(k) {
        if (!myTurn()) return [];
        return playable(state, mySeat()).filter((m) => m.tileIdx === k).map((m) => m.side);
    }
    const ambiguous = (sides) => sides.length === 2 && state.leftEnd !== state.rightEnd;

    function tileClick(k) {
        if (!myTurn()) return;
        const sides = legalSides(k);
        if (!sides.length) { flash("No match"); return; }
        if (!ambiguous(sides)) {
            submitAction({ type: "play", tileIdx: k, side: sides.includes("R") ? "R" : sides[0] });
            return;
        }
        sel = sel === k ? -1 : k;
        render();
    }
    function playSelected() {
        if (!myTurn()) return;
        const idxs = legalIdxs();
        if (!idxs.length) return;
        if (sel < 0 || !idxs.includes(sel)) { sel = idxs[0]; render(); }
        const sides = legalSides(sel);
        if (ambiguous(sides)) { render(); return; } // pick a side: L/R buttons or keys
        submitAction({ type: "play", tileIdx: sel, side: sides.includes("R") ? "R" : sides[0] });
    }
    function moveSel(d) {
        const idxs = legalIdxs();
        if (!idxs.length) return;
        const pos = idxs.indexOf(sel);
        sel = pos < 0 ? idxs[d > 0 ? 0 : idxs.length - 1] : idxs[(pos + d + idxs.length) % idxs.length];
        render();
    }
    function chooseSide(side) {
        if (sel < 0 || !myTurn()) return;
        const sides = legalSides(sel);
        if (ambiguous(sides) && sides.includes(side))
            submitAction({ type: "play", tileIdx: sel, side });
    }
    const canDraw = () => myTurn() && !playable(state, mySeat()).length && state.mode === "draw" && state.boneyard.length > 0;
    const canPass = () => myTurn() && !playable(state, mySeat()).length && (state.mode !== "draw" || !state.boneyard.length);

    /* ---------- rendering ---------- */
    function lastMsg(s, my) {
        const l = s.last;
        if (!l) return "";
        const who = l.by === my ? "You" : oppName();
        if (l.kind === "play") return who + " played " + l.a + "|" + l.b + (l.gained ? " (+" + l.gained + ")" : "");
        if (l.kind === "draw") return who + " drew " + l.drew;
        if (l.kind === "drawpass") return who + " drew " + l.drew + " - passed";
        if (l.kind === "pass") return who + " passed";
        if (l.kind === "skip") return "Bot skipped";
        if (l.kind === "cheat") return "Cheat applied";
        return "";
    }
    function endReason(s, my) {
        const e = s.endInfo;
        if (!e) return "";
        const name = (w) => (w == null ? "Nobody" : w === my ? "You" : oppName());
        if (e.kind === "domino") return name(e.winner) + " dominoed" + (e.gained ? " (+" + e.gained + ")" : "");
        if (e.kind === "locked") return "Locked - You " + e.pips[my] + " / " + oppName() + " " + e.pips[1 - my] + " pips";
        if (e.kind === "target") return name(e.winner) + " reached " + TARGET;
        return "";
    }
    function cheatHTML(s) {
        const sw = (label, key) =>
            '<div class="dm-crow"><span>' + label + '</span><button type="button" class="dm-sw" data-cheat="' + key +
            '" aria-pressed="' + cheats[key] + '" aria-label="' + label + '"><span></span></button></div>';
        const btn = (label, key, dis) =>
            '<div class="dm-crow"><span>' + label + '</span><button type="button" class="dm-btn dm-small" data-cheat="' + key +
            '"' + (dis ? " disabled" : "") + ">Use</button></div>";
        const play = s && s.phase === "play";
        let h = "";
        h += '<div class="dm-cheats">';
        h += sw("Reveal opponent hand", "reveal");
        h += sw("Peek boneyard", "peek");
        if (cheats.peek && s && s.boneyard.length)
            h += '<div class="dm-peek">' + s.boneyard.map((t) => tileSVG(t, false, true)).join("") + "</div>";
        h += sw("Best-move hint", "hint");
        h += '<div class="dm-sep">Assists</div>';
        h += btn("Undo last move", "undo", online || !history.length);
        h += btn("Skip bot turn", "skip", online || !play || !s || s.turn === mySeat());
        h += btn("+25 points", "points", online || !play || !s || s.mode !== "fives");
        h += btn("Win this round", "win", online || !play);
        h += "</div>";
        h += '<div class="dm-foot"><span class="dm-note">' +
            (online ? "Assists are disabled in multiplayer." : "Press C or Esc to close") + "</span></div>";
        return h;
    }

    /* ---------- overlays / HUD sync ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = Date.now();
            pauseTimers();
        } else {
            if (pauseStart) pauseOffset += Date.now() - pauseStart;
            pauseStart = 0;
            resumeTimers();
        }
        render();
    }

    function restartGame() {
        helpOpen = false;
        cheatOpen = false;
        if (paused) togglePause(false);
        if (state && state.phase !== "menu" && priv()) submitAction({ type: "restart" });
        else render();
    }

    function openModes() {
        helpOpen = false;
        cheatOpen = false;
        if (paused) togglePause(false);
        if (priv()) submitAction({ type: "menu" });
    }

    /* Overlays suppress each other: help > cheats > pause > result.
       Pause/cheat labels live in spans so the HUD icons are never replaced. */
    function syncUI() {
        const s = state;
        const suppress = cheatOpen || helpOpen || paused;
        restartBtn.disabled = !s || s.phase === "menu" || !priv();
        modesBtn.disabled = !priv();
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", disabled: online });
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        if (cheatsBtn) cheatsBtn.classList.toggle("on", cheatOpen);
        ov.menu.hidden = s ? (s.phase !== "menu" || suppress) : suppress;
        ov.round.hidden = !s || s.phase !== "round" || suppress;
        ov.over.hidden = !s || s.phase !== "over" || suppress;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        ov.cheat.hidden = !cheatOpen || helpOpen;
        if (cheatOpen && !helpOpen) card.cheat.innerHTML = cheatHTML(s);
        ov.help.hidden = !helpOpen;
    }

    function render() {
        const s = state;
        const my = s ? mySeat() : 0;
        const opp = 1 - my;

        if (!s) {
            statusEl.textContent = "Connecting...";
            chips.mode.textContent = "â€”";
            chips.round.hidden = chips.score.hidden = chips.bone.hidden =
                chips.chain.hidden = chips.hand.hidden = chips.seat.hidden = true;
            oppLabel.textContent = ""; oppRow.innerHTML = ""; chainEl.innerHTML = "";
            handEl.innerHTML = ""; primaryEl.innerHTML = ""; msgEl.textContent = "";
            lendBtn.querySelector(".gui-btn-label").textContent = "–";
            rendBtn.querySelector(".gui-btn-label").textContent = "–";
            lendBtn.disabled = rendBtn.disabled = true;
            lendBtn.classList.remove("dm-live"); rendBtn.classList.remove("dm-live");
            navPrev.disabled = navNext.disabled = true;
            card.menu.innerHTML = '<div class="dm-head"><h3>Domino</h3></div>' +
                '<div class="dm-stats"><p class="dm-wait">Waiting for host...</p></div>';
            syncUI();
            return;
        }

        const inGame = s.phase !== "menu";
        const mine = myTurn();
        const idxs = legalIdxs();
        const selSides = sel >= 0 && idxs.includes(sel) ? legalSides(sel) : [];
        const chooseSideNow = mine && selSides.length === 2 && s.leftEnd !== s.rightEnd;
        const hint = cheats.hint && mine ? bestMove(s, my) : null;

        /* status + chips */
        statusEl.textContent =
            s.phase === "menu" ? (priv() ? "Choose a mode" : "Waiting for host...") :
                s.phase === "play" ? (mine ? "Your turn" : online ? "Opponent's turn" : "Bot is thinking...") :
                    s.phase === "round" ? "Round over" :
                        s.winner == null ? "Tie" : s.winner === my ? "You win" : oppName() + " wins";
        chips.mode.textContent = s.mode ? MODES[s.mode] : "â€”";
        chips.round.hidden = !(inGame && s.mode === "fives");
        chips.score.hidden = !(inGame && s.mode === "fives");
        if (inGame && s.mode === "fives") {
            chips.round.textContent = "Round " + s.round;
            chips.score.textContent = "You " + s.score[my] + " / " + s.score[opp];
        }
        chips.bone.hidden = !inGame;
        if (inGame) chips.bone.textContent = "Yard " + s.boneyard.length;
        chips.chain.hidden = !inGame;
        if (inGame) chips.chain.textContent = "Chain " + s.chain.length;
        chips.hand.hidden = !inGame;
        if (inGame) chips.hand.textContent = "Hand " + s.hands[my].length;
        chips.seat.hidden = !(online && inGame);
        if (online && inGame) chips.seat.textContent = "You are P" + (my + 1);

        /* opponent */
        oppLabel.textContent = inGame ? oppName() + " - " + s.hands[opp].length : "";
        oppRow.innerHTML = !inGame ? "" :
            cheats.reveal ? s.hands[opp].map((t) => tileSVG(t, false, true)).join("") :
                s.hands[opp].map(() => '<span class="dm-back"></span>').join("");

        /* chain + ends */
        chainEl.innerHTML = s.chain.length
            ? s.chain.map((e) => tileSVG({ a: e.L, b: e.R }, e.L === e.R, false)).join("")
            : '<span class="dm-empty">â€”</span>';
        if (s.chain.length > lastChainLen) chainBox.scrollLeft = chainBox.scrollWidth;
        lastChainLen = s.chain.length;
        lendBtn.querySelector(".gui-btn-label").textContent = s.leftEnd ?? "–";
        rendBtn.querySelector(".gui-btn-label").textContent = s.rightEnd ?? "–";
        const lLive = chooseSideNow && selSides.includes("L");
        const rLive = chooseSideNow && selSides.includes("R");
        lendBtn.disabled = !lLive; rendBtn.disabled = !rLive;
        lendBtn.classList.toggle("dm-live", lLive);
        rendBtn.classList.toggle("dm-live", rLive);

        /* message */
        msgEl.textContent = msgOverride ??
            (s.phase === "round" || s.phase === "over" ? endReason(s, my) :
                inGame ? lastMsg(s, my) : "");

        /* hand */
        handEl.innerHTML = s.hands[my].map((t, k) => {
            const ok = mine && idxs.includes(k);
            const cls = "dm-cell" + (ok ? " dm-ok" : " dm-dim") +
                (k === sel ? " dm-sel" : "") +
                (hint && hint.tileIdx === k ? " dm-hint" : "");
            const badge = hint && hint.tileIdx === k ? '<i class="dm-hintbadge">' + hint.side + "</i>" : "";
            return '<button type="button" class="' + cls + '" data-k="' + k + '" aria-label="Tile ' + t.a + " " + t.b + '">' +
                tileSVG(t, false, false) + badge + "</button>";
        }).join("");

        /* virtual controls */
        navPrev.disabled = navNext.disabled = !mine || !idxs.length;
        let p = "";
        if (chooseSideNow) {
            p = '<button type="button" class="dm-btn dm-acc" data-side="L">â—€ ' + s.leftEnd + " <kbd>L</kbd></button>" +
                '<button type="button" class="dm-btn dm-acc" data-side="R">' + s.rightEnd + " â–¶ <kbd>E</kbd></button>";
        } else if (mine && idxs.length) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="play">Play <kbd>âŽ</kbd></button>';
        } else if (canDraw()) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="draw">Draw ' + s.boneyard.length + " <kbd>D</kbd></button>";
        } else if (canPass()) {
            p = '<button type="button" class="dm-btn dm-acc" data-act="pass">Pass <kbd>K</kbd></button>';
        } else {
            p = '<button type="button" class="dm-btn" disabled>' + (inGame && s.phase === "play" ? "Wait" : "â€”") + "</button>";
        }
        primaryEl.innerHTML = p;

        /* overlay cards (visibility handled by syncUI) */
        if (s.phase === "menu") {
            card.menu.innerHTML = '<div class="dm-head"><h3>Domino</h3></div>' +
                '<div class="dm-stats"><p>Choose a variant to start.</p></div>' +
                '<div class="dm-foot dm-stack">' + (priv()
                    ? '<button type="button" class="dm-btn dm-acc dm-wide" data-mode="draw">Draw</button>' +
                    '<button type="button" class="dm-btn dm-wide" data-mode="block">Block</button>' +
                    '<button type="button" class="dm-btn dm-wide" data-mode="fives">All Fives - to ' + TARGET + "</button>"
                    : '<p class="dm-wait">Waiting for host...</p>') + "</div>";
        }
        if (s.phase === "round") {
            card.round.innerHTML = '<div class="dm-head"><h3>Round ' + s.round + "</h3></div>" +
                '<div class="dm-stats"><p>' + esc(endReason(s, my)) +
                "</p><p>You " + s.score[my] + " / " + esc(oppName()) + " " + s.score[opp] + "</p></div>" +
                '<div class="dm-foot dm-stack">' + (priv()
                    ? '<button type="button" class="dm-btn dm-acc dm-wide" data-act="next">Next round</button>'
                    : '<p class="dm-wait">Waiting for host...</p>') + "</div>";
        }
        if (s.phase === "over") {
            const tie = s.winner == null;
            const you = !tie && s.winner === my;
            card.over.innerHTML = '<div class="dm-head"><h3 class="' + (tie ? "" : you ? "dm-win" : "dm-lose") + '">' +
                (tie ? "Tie" : you ? "You win" : esc(oppName()) + " wins") + "</h3></div>" +
                '<div class="dm-stats"><p>' + esc(endReason(s, my)) +
                (s.mode === "fives" ? " - final You " + s.score[my] + " / " + esc(oppName()) + " " + s.score[opp] : "") +
                "</p></div>" +
                '<div class="dm-foot dm-stack">' + (priv()
                    ? '<button type="button" class="dm-btn dm-acc dm-wide" data-act="restart">Play again</button>' +
                    '<button type="button" class="dm-btn dm-wide" data-act="modes">Change mode</button>'
                    : '<p class="dm-wait">Waiting for host...</p>') + "</div>";
        }
        syncUI();
    }

    /* ---------- input: mouse / touch ---------- */
    function handleClick(event) {
        const el = event.target.closest(
            "[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close]," +
            "[data-pause],[data-resume],[data-restart],[data-modes],[data-act]," +
            "[data-mode],[data-cheat],[data-k],[data-side],[data-end]"
        );
        if (!el || el.disabled) return;
        /* HUD / modal controls first â€” they keep working while paused. */
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
        if (el.hasAttribute("data-cheats")) {
            if (!online) { cheatOpen = !cheatOpen; render(); }
            return;
        }
        if (el.hasAttribute("data-cheats-close")) { cheatOpen = false; render(); return; }
        if (el.hasAttribute("data-pause")) { togglePause(); return; }
        if (el.hasAttribute("data-resume")) { togglePause(false); return; }
        if (el.hasAttribute("data-restart")) { restartGame(); return; }
        if (el.hasAttribute("data-modes")) { openModes(); return; }
        if (helpOpen || cheatOpen || paused) return;
        if (el.dataset.cheat) { cheatAction(el.dataset.cheat); return; }
        if (el.dataset.mode) { submitAction({ type: "start", mode: el.dataset.mode }); return; }
        const act = el.dataset.act;
        if (act) {
            if (act === "close-cheats") { cheatOpen = false; render(); }
            else if (act === "restart") submitAction({ type: "restart" });
            else if (act === "modes") submitAction({ type: "menu" });
            else if (act === "next") submitAction({ type: "next" });
            else if (act === "sel-prev") moveSel(-1);
            else if (act === "sel-next") moveSel(1);
            else if (act === "play") playSelected();
            else if (act === "draw") { if (canDraw()) submitAction({ type: "draw" }); }
            else if (act === "pass") { if (canPass()) submitAction({ type: "pass" }); }
            return;
        }
        if (el.dataset.side) { chooseSide(el.dataset.side); return; }
        if (el.dataset.end) { chooseSide(el.dataset.end); return; }
        if (el.dataset.k !== undefined) { tileClick(+el.dataset.k); return; }
    }

    /* ---------- input: keyboard ---------- */
    function handleKey(event) {
        if (destroyed || !root.isConnected) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const tag = (event.target.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable) return;
        const code = event.code || "";
        const k = event.key;
        /* priority: help -> cheats -> pause -> escape -> restart -> game actions */
        if (code === "KeyH" || k === "?") {
            if (!event.repeat) toggleHelp();
            event.preventDefault();
            return;
        }
        if (code === "KeyC") {
            if (!event.repeat && !online && !helpOpen) { cheatOpen = !cheatOpen; render(); }
            event.preventDefault();
            return;
        }
        if (code === "KeyP") {
            if (!event.repeat && !online && !helpOpen && !cheatOpen) togglePause();
            event.preventDefault();
            return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else if (paused) togglePause(false);
            else if (sel >= 0) { sel = -1; render(); }
            event.preventDefault();
            return;
        }
        if (code === "KeyR") {
            if (!event.repeat) restartGame();
            event.preventDefault();
            return;
        }
        if (tag === "button") return; /* keep native Enter/Space on HUD buttons */
        if (helpOpen || cheatOpen || paused || !state) return;
        if (code === "KeyN") { if (!event.repeat && priv()) submitAction({ type: "restart" }); return; }
        if (code === "KeyU") { if (!event.repeat) undo(); return; }
        if (state.phase !== "play") return;
        if (k === "ArrowLeft") { moveSel(-1); event.preventDefault(); }
        else if (k === "ArrowRight") { moveSel(1); event.preventDefault(); }
        else if (k === "Enter" || k === " ") { playSelected(); event.preventDefault(); }
        else if (k === "l" || k === "L") chooseSide("L");
        else if (k === "e" || k === "E") chooseSide("R");
        else if (k === "d" || k === "D") { if (canDraw()) submitAction({ type: "draw" }); }
        else if (k === "k" || k === "K") { if (canPass()) submitAction({ type: "pass" }); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- boot ---------- */
    if (online) {
        const offRoom = room.onRoom?.((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") unsubs.push(offRoom);
        if (room.isHost) {
            // random seat assignment: host may be P1 or P2
            state = blank(Math.random() < 0.5 ? 0 : 1);
            publish();
            const offAction = room.onAction?.((action) => applyAction(action, 1 - state.hostSeat));
            if (typeof offAction === "function") unsubs.push(offAction);
        } else {
            const offState = room.onState?.((nextState) => {
                if (!nextState) return;
                state = normalize(nextState);
                sel = -1;
                render();
            });
            if (typeof offState === "function") unsubs.push(offState);
        }
    } else {
        state = blank(0);
        render();
    }
    void roomData;

    return {
        destroy() {
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            cancelBot();
            for (const rec of timers.values()) clearTimeout(rec.id);
            timers.clear();
            deferredTimers = [];
            unsubs.forEach((u) => { try { u(); } catch (e) { console.warn(e); } });
            root.replaceChildren();
        },
    };
}
