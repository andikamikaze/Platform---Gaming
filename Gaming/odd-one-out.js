/* ================================================================== */
/* GAME: odd-one-out.js  —  new template (export META + mount)         */
/* 1. Save as games/odd-one-out.js (META.id must match the file name). */
/* 2. Regenerate the manifest: node tools/build-games-manifest.mjs     */
/*                                                                    */
/* Odd One Out — minimalist kids duel. 10 turns, 2x3 grid, exactly one */
/* odd picture per turn (color / size / mirror / shape / tilt /        */
/* missing detail). Seeded, validated, always-solvable generator.      */
/* Modes: "ai" = vs bot (local), "room" = 2 players (host-authoritative*/
/* Firebase sync via room.publishState / sendAction). Coin toss picks  */
/* the first player; multiplayer seats are re-randomized every match.  */
/* ================================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "odd-one-out",
    name: "Odd One Out",
    category: "kids",
    catLabel: "Kids",
    desc: "Spot the one picture that is different before the timer runs out. Take turns vs the bot or a friend!",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="15" height="15" rx="3"/><rect x="28" y="5" width="15" height="15" rx="3"/><rect x="5" y="28" width="15" height="15" rx="3"/><circle cx="35.5" cy="35.5" r="7.5"/><path d="M41 41l6 6"/></svg>',
    bg: ["#fed7aa", "#fdba74"],
    bestKey: "oddOneOutBest",
};

/* ---------------- constants ---------------- */

const TURNS = 10;          /* turns per match (5 each) */
const TURN_MS = 15000;     /* ms per turn */
const CELLS = 6;           /* grid: 2 rows x 3 columns */
const BASES = ["fish", "flower", "bug", "star", "rocket"];
const COLORS = ["#f97316", "#22c55e", "#38bdf8", "#ec4899", "#a78bfa", "#facc15"];
const ATTRS = ["color", "size", "flip", "shape", "tilt", "detail"];
const ATTR_FIELD = { color: "color", size: "size", flip: "flip", shape: "shape", tilt: "rot", detail: "detail" };
const FIELDS = ["shape", "color", "size", "flip", "rot", "detail"];

/* bot difficulty: accuracy multiplier + reaction window (ms) */
const DIFF = {
    easy: { acc: 0.62, react: [5200, 10800] },
    normal: { acc: 1.00, react: [2800, 7200] },
    hard: { acc: 1.12, react: [1500, 4200] },
};
const BOT_ACC = { color: 0.85, size: 0.85, flip: 0.66, shape: 0.90, tilt: 0.62, detail: 0.60 };

/* ---------------- seeded RNG + pure, always-solvable round logic ---------------- */

/* mulberry32 - tiny deterministic seeded PRNG */
function mulberry32(seed) {
    let a = seed >>> 0;
    if (!a) a = 0x9e3779b9;
    return function () {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleArr(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1)) % (i + 1);
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
}

/* Attribute schedule per match: all 6 kinds guaranteed + 4 random extras,
   shuffled from the shared gameSeed so every client builds the same list. */
function scheduleFor(gameSeed) {
    const rnd = mulberry32(gameSeed ^ 0x51ed);
    const extra = shuffleArr(ATTRS, rnd).slice(0, TURNS - ATTRS.length);
    return shuffleArr(ATTRS.concat(extra), rnd);
}

function buildRound(seed, attr) {
    const rnd = mulberry32(seed);
    const baseIdx = Math.floor(rnd() * BASES.length) % BASES.length;
    const base = BASES[baseIdx];
    const oddIdx = Math.floor(rnd() * CELLS) % CELLS;
    const colorIdx = Math.floor(rnd() * COLORS.length) % COLORS.length;
    const items = [];
    for (let i = 0; i < CELLS; i++) {
        items.push({ shape: base, color: COLORS[colorIdx], size: 1, flip: false, rot: 0, detail: 0 });
    }
    const odd = items[oddIdx];
    if (attr === "color") {
        const shift = 1 + (Math.floor(rnd() * (COLORS.length - 1)) % (COLORS.length - 1));
        odd.color = COLORS[(colorIdx + shift) % COLORS.length];
    } else if (attr === "size") {
        odd.size = Math.round((0.6 + rnd() * 0.15) * 100) / 100;   /* 25-40% smaller */
    } else if (attr === "flip") {
        odd.flip = true;
    } else if (attr === "shape") {
        const s = 1 + (Math.floor(rnd() * (BASES.length - 1)) % (BASES.length - 1));
        odd.shape = BASES[(baseIdx + s) % BASES.length];
    } else if (attr === "tilt") {
        const deg = Math.round(22 + rnd() * 18);
        odd.rot = rnd() < 0.5 ? -deg : deg;
    } else {
        odd.detail = 1;                                          /* missing detail */
    }
    return { base, attr, items, oddIdx };
}

/* Solvable = the five non-odd items are identical AND the odd item differs
   from them in exactly the round's attribute (and is visibly different). */
function isSolvable(r) {
    if (!r || !Array.isArray(r.items) || r.items.length !== CELLS) return false;
    const idx = r.oddIdx;
    if (!Number.isInteger(idx) || idx < 0 || idx >= CELLS) return false;
    const f = ATTR_FIELD[r.attr];
    if (!f) return false;
    const others = r.items.filter(function (_, i) { return i !== idx; });
    const a = others[0], odd = r.items[idx];
    if (!a || !odd) return false;
    if (!others.every(function (b) { return FIELDS.every(function (k) { return b[k] === a[k]; }); })) return false;
    if (odd[f] === a[f]) return false;
    if (!FIELDS.every(function (k) { return k === f || odd[k] === a[k]; })) return false;
    if (r.attr === "size" && !(odd.size < a.size)) return false;
    if (r.attr === "tilt" && Math.abs(odd.rot) < 15) return false;
    return true;
}

/* Deterministic generator with validation + retry, so every published
   seed reproduces the exact same solvable puzzle on all clients. */
function makeRound(seed, attr) {
    for (let k = 0; k < 8; k++) {
        const r = buildRound((seed + k * 0x9e3779b9) >>> 0, attr);
        if (isSolvable(r)) return r;
    }
    /* guaranteed-solvable fallback (practically unreachable) */
    const items = [];
    for (let i = 0; i < CELLS; i++) {
        items.push({ shape: "fish", color: COLORS[0], size: 1, flip: false, rot: 0, detail: 0 });
    }
    const odd = items[2];
    if (attr === "color") odd.color = COLORS[2];
    else if (attr === "size") odd.size = 0.65;
    else if (attr === "flip") odd.flip = true;
    else if (attr === "shape") odd.shape = "star";
    else if (attr === "tilt") odd.rot = 30;
    else odd.detail = 1;
    return { base: "fish", attr, items, oddIdx: 2 };
}

function randSeed() { return (Math.random() * 0xffffffff) >>> 0; }
function coin() { return Math.random() < 0.5 ? 0 : 1; }

/* ---------------- cute stroke shapes (100x100 box, all left-right
   asymmetric so mirroring is always visible). d=1 removes one detail. ---------------- */

function pen(c, w) {
    return 'fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"';
}
function blob(c, w, op) {
    return 'fill="' + c + '" fill-opacity="' + op + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"';
}

const SHAPES = {
    /* fish: tail left, eye right; detail variant loses the eye */
    fish: function (c, d) {
        return (
            "<path " + blob(c, 5, 0.18) + ' d="M34 40 L10 32 L17 50 L10 68 L34 60 Z"/>' +
            "<ellipse " + blob(c, 5, 0.12) + ' cx="58" cy="50" rx="26" ry="18"/>' +
            (d ? "" : '<circle cx="70" cy="45" r="4.2" fill="' + c + '"/>')
        );
    },
    /* flower: one leaf on the right; detail variant loses the leaf */
    flower: function (c, d) {
        return (
            "<path " + pen(c, 5) + ' d="M50 47 C47 62 53 76 50 93"/>' +
            (d ? "" : "<path " + blob(c, 4, 0.2) + ' d="M52 74 C62 63 77 65 81 77 C72 87 58 84 52 74 Z"/>') +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="50" cy="19" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="65.2" cy="30.1" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="59.4" cy="47.9" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="40.6" cy="47.9" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.18) + ' cx="34.8" cy="30.1" r="9.5"/>' +
            "<circle " + blob(c, 4.5, 0.55) + ' cx="50" cy="35" r="8"/>'
        );
    },
    /* bug: asymmetric spots; detail variant loses the two right spots */
    bug: function (c, d) {
        return (
            "<path " + pen(c, 4) + ' d="M43 18 C40 10 34 7 29 9"/>' +
            "<path " + pen(c, 4) + ' d="M57 18 C60 10 66 7 71 9"/>' +
            "<circle " + blob(c, 5, 0.3) + ' cx="50" cy="26" r="10"/>' +
            "<ellipse " + blob(c, 5, 0.12) + ' cx="50" cy="58" rx="23" ry="27"/>' +
            "<path " + pen(c, 3) + ' d="M50 33 L50 84" opacity=".55"/>' +
            '<circle cx="41" cy="50" r="4.6" fill="' + c + '"/>' +
            '<circle cx="44" cy="68" r="3.6" fill="' + c + '"/>' +
            (d ? "" :
                '<circle cx="60" cy="60" r="5.4" fill="' + c + '"/>' +
                '<circle cx="58" cy="43" r="3.4" fill="' + c + '"/>') +
            "<path " + pen(c, 4) + ' d="M27 48 L17 44 M27 60 L16 60 M28 71 L19 76 M73 48 L83 44 M73 60 L84 60 M72 71 L81 76"/>'
        );
    },
    /* star: tilted + sparkles upper right; detail variant loses sparkles */
    star: function (c, d) {
        return (
            (d ? "" : "<path " + pen(c, 4.5) + ' d="M86 22 L93 15 M78 10 L83 4"/>') +
            "<polygon " + blob(c, 5, 0.15) +
            ' transform="rotate(16 52 48)" points="52,18 59.4,37.9 80.5,38.7 63.9,51.9 69.6,72.3 52,60.5 34.4,72.3 40.1,51.9 23.5,38.7 44.7,37.9"/>'
        );
    },
    /* rocket: tilted, asymmetric flames; detail variant loses the window */
    rocket: function (c, d) {
        return (
            '<g transform="rotate(20 50 52)">' +
            "<path " + pen(c, 4) + ' d="M44 76 C41 87 46 93 44 98"/>' +
            "<path " + pen(c, 4) + ' d="M56 76 C59 84 55 89 57 93"/>' +
            "<path " + blob(c, 4, 0.25) + ' d="M37 54 L24 73 L37 69 Z"/>' +
            "<path " + blob(c, 4, 0.25) + ' d="M63 54 L76 73 L63 69 Z"/>' +
            "<path " + blob(c, 5, 0.12) + ' d="M50 6 C58 18 63 33 63 47 L63 60 C63 69 57 73 50 73 C43 73 37 69 37 60 L37 47 C37 33 42 18 50 6 Z"/>' +
            (d ? "" : "<circle " + pen(c, 4) + ' cx="50" cy="40" r="7.5"/>') +
            "</g>"
        );
    },
};

function cellSvg(it) {
    const sx = (it.flip ? -1 : 1) * it.size;
    const sy = it.size;
    const t = "translate(50 50) rotate(" + (it.rot || 0) + ") scale(" + sx.toFixed(3) + " " + sy.toFixed(3) + ") translate(-50 -50)";
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="' + t + '">' + SHAPES[it.shape](it.color, it.detail) + "</g></svg>";
}

function promptFor(attr) {
    if (attr === "color") return "🎨 One picture has a different color — tap it!";
    if (attr === "size") return "📏 One picture is smaller — tap it!";
    if (attr === "flip") return "🪞 One picture is mirrored — tap it!";
    if (attr === "shape") return "🔷 One picture is a different shape — tap it!";
    if (attr === "tilt") return "🌀 One picture is tilted — tap it!";
    return "🔍 One picture is missing a detail — tap it!";
}

/* ================================================================== */
/* mount                                                              */
/* ================================================================== */

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const vsBot = !online;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* ---------------- shell (UI kit) ---------------- */
    createGameShell(root, {
      prefix: "ooo",
      boardClass: "ooo-panel",
      category: context.category || META.category,
      hud: {
        values: { round: `1/${TURNS}` },
        hiddenChips: ["score", "best", "turn"],
      },
      info: [
        { raw: '<span class="gui-chip game-status" data-statuswrap><i class="game-status-dot"></i><span data-status aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip ooo-seat" data-seat="0"><span class="ooo-seat-name" data-name>Player 1</span><b class="ooo-seat-score" data-score>0</b><span class="ooo-seat-tag" data-tag></span></span>' },
        { raw: '<span class="gui-chip ooo-seat" data-seat="1"><span class="ooo-seat-name" data-name>Player 2</span><b class="ooo-seat-score" data-score>0</b><span class="ooo-seat-tag" data-tag></span></span>' },
        { raw: `<span class="gui-chip ooo-timer-row" data-timer-row><span class="ooo-timer" role="progressbar" aria-label="Time left" aria-valuemin="0" aria-valuemax="${TURN_MS / 1000}" data-timerbar><i class="ooo-timer-fill" data-timer></i></span><span class="ooo-timer-num" data-tnum>${TURN_MS / 1000}</span></span>` },
        { raw: '<span class="gui-chip ooo-meta" data-meta></span>' },
      ],
      controls: [
        { label: "Buttons", icon: "gamepad2", attrs: ' data-act="pad" data-pad-btn' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "ooo-play" }, board);
          mk("div", { class: "ooo-prompt", "data-prompt": "" }, play);
          mk("div", { class: "ooo-grid", "data-grid": "", role: "group", "aria-label": "Six pictures — find the odd one" }, play);
          mk("div", { class: "ooo-msg", "data-msg": "", "aria-live": "polite" }, play);
          return {};
        },
      },
      overlays: {
        intro: {
          title: "Odd One Out",
          body: `<p class="ooo-ov-sub">Each turn shows six pictures and exactly one is different — another color, smaller, mirrored, another shape, tilted, or missing a detail. Tap it before the ${TURN_MS / 1000}-second bar empties!</p>
            <p class="ooo-ov-note" data-intro-note>A coin toss decides who starts.</p>
            <div class="ooo-diffrow" data-diffrow>
              <span class="ooo-difflabel">Bot level</span>
              <button type="button" class="ooo-diffchip" data-act="difficulty" data-val="easy">Easy</button>
              <button type="button" class="ooo-diffchip" data-act="difficulty" data-val="normal">Normal</button>
              <button type="button" class="ooo-diffchip" data-act="difficulty" data-val="hard">Hard</button>
            </div>
            <p class="ooo-ov-wait" data-intro-wait hidden>Waiting for the host to start…</p>`,
          primary: "Start game", primaryAction: "restart", primaryAttrs: ' data-startbtn',
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-help' }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Six pictures appear; exactly one is different. Pick it before the timer empties to score 1 point.",
            ] },
            { title: "Turns", items: [
              `You and your opponent alternate for ${TURNS} turns (${TURNS / 2} each). A coin toss picks who goes first; in multiplayer your Player 1 / Player 2 seat is also random every match.`,
              `Most points after ${TURNS} turns wins. Equal scores = draw.`,
            ] },
            { title: "What can differ", items: [
              "Color · size · mirror · shape · tilt · missing detail. The prompt above the grid always tells you what to look for.",
            ] },
            { title: "Desktop", items: [
              "Hover to aim, click to pick.",
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">6</span> pick directly, arrows or WASD move the ring, <span class="gui-kbd">Enter</span>/<span class="gui-kbd">Space</span> picks.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Tap a picture, or use the number row and D-pad from the Buttons control.",
            ] },
            { title: "Cheats", items: [
              "X-ray vision, timer freeze, +10s, auto-answer and a clumsy bot. Cheated matches are marked assisted.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat menu",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ['<p class="ooo-cheat-note">Using cheats marks this match as assisted. The game keeps running while this menu is open — freeze the timer first if you need a pause.</p>'],
          toggles: [
            { key: "cheat", value: "xray", label: "X-ray vision" },
            { key: "cheat", value: "freeze", label: "Freeze timer" },
            { key: "cheat", value: "weak", label: "Clumsy bot", attrs: " data-weakrow" },
          ],
          cardActions: [
            { key: "cheat", value: "time", label: "+10 seconds" },
            { key: "cheat", value: "auto", label: "Auto-answer" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-ov-title></span>',
          body: '<p class="ooo-ov-sub" data-ov-reason></p><p class="ooo-ov-badge" data-ov-badge hidden>assisted match</p><p class="ooo-ov-wait" data-over-wait hidden>Waiting for the host to start a rematch…</p>',
          primary: "Play again", primaryAction: "restart", primaryAttrs: ' data-againbtn',
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-help' }],
        },
      },
      pad: {
        build(padEl, { mk }) {
          const nums = mk("div", { class: "ooo-nums" }, padEl);
          for (let i = 0; i < 6; i++) mk("button", { type: "button", class: "ooo-vbtn", "data-num": String(i), text: String(i + 1) }, nums);
          const dp = mk("div", { class: "ooo-dpad" }, padEl);
          mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "left", "aria-label": "Move left", text: "◀" }, dp);
          mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "up", "aria-label": "Move up", text: "▲" }, dp);
          mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "down", "aria-label": "Move down", text: "▼" }, dp);
          mk("button", { type: "button", class: "ooo-vbtn", "data-pad": "right", "aria-label": "Move right", text: "▶" }, dp);
          mk("button", { type: "button", class: "ooo-vbtn ooo-pick", "data-pad": "pick", text: "PICK" }, dp);
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi overlay memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (a === "pause") b.dataset.pauseBtn = "";
      if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.act = "restart"; }
      if (a === "help") b.dataset.act = "help";
    });
    root.querySelectorAll("[data-cheat-close]").forEach((b) => { b.dataset.act = "close-cheats"; });
    const roundEl = root.querySelector('[data-hud="round"]');
    const padWrap = root.querySelector("[data-gui-pad]");

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const gridEl = $("[data-grid]");
    const msgEl = $("[data-msg]");
    const promptEl = $("[data-prompt]");
    const metaEl = $("[data-meta]");
    const timerRow = $("[data-timer-row]");
    const timerBar = $("[data-timerbar]");
    const timerFill = $("[data-timer]");
    const tnumEl = $("[data-tnum]");
    const statusEl = $("[data-status]");
    const statusWrap = $("[data-statuswrap]");
    const seatEls = $$("[data-seat]");
    const ovIntro = $('[data-ov="intro"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheats = $('[data-ov="cheats"]');
    const ovPause = $('[data-ov="pause"]');
    const ovOver = $('[data-ov="over"]');
    const introNote = $("[data-intro-note]");
    const introWait = $("[data-intro-wait]");
    const diffRow = $("[data-diffrow]");
    const diffChips = $$('[data-act="difficulty"]');
    const startBtn = $("[data-startbtn]");
    const againBtn = $("[data-againbtn]");
    const overWait = $("[data-over-wait]");
    const ovTitle = $("[data-ov-title]");
    const ovReason = $("[data-ov-reason]");
    const ovBadge = $("[data-ov-badge]");
    const weakRow = $("[data-weakrow]");
    const restartBtn = $('[data-restart-btn]');
    const pauseBtn = $('[data-pause-btn]');
    const padBtn = $('[data-pad-btn]');
    const cheatBtns = {
        xray: $('[data-cheat="xray"]'),
        freeze: $('[data-cheat="freeze"]'),
        weak: $('[data-cheat="weak"]'),
        time: $('[data-cheat="time"]'),
        auto: $('[data-cheat="auto"]'),
    };

    /* ---------------- local UI state (never synced) ---------------- */
    function readBest() {
        try { return Math.max(0, Number(localStorage.getItem(META.bestKey)) || 0); } catch (e) { return 0; }
    }
    function saveBest(v) {
        try { localStorage.setItem(META.bestKey, String(v)); } catch (e) { /* private mode */ }
    }
    const coarse = typeof matchMedia === "function" &&
        (matchMedia("(pointer:coarse)").matches || matchMedia("(max-width:720px)").matches);
    const ui = {
        cursor: 0, xray: false, botWeak: false,
        pad: coarse, botLook: -1, nextLookAt: 0, botPlan: null,
        roundKey: "", gridKey: "", round: null, sched: null, schedKey: "",
        localAssisted: false, best: readBest(), bestSaved: false,
    };

    /* Overlay flags are local UI only — never published to the room. */
    let helpOpen = false, cheatsOpen = false, paused = false;
    let timeHoldAt = 0;   /* Date.now() when pause/help suspended the clock */

    let seenHelp = true;
    try { seenHelp = localStorage.getItem("oddOneOutHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        timeHoldAt = Date.now();
        try { localStorage.setItem("oddOneOutHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    /* Shift every absolute time anchor by the time spent paused / in help,
       so resuming never burns a chunk of the turn or fires the bot at once. */
    function shiftTime(delta) {
        if (!delta || !state) return;
        if (!state.frozen && state.phase === "playing") state.deadline += delta;
        if (state.reveal) state.reveal.until += delta;
        if (ui.botPlan) ui.botPlan.at += delta;
        if (ui.nextLookAt) ui.nextLookAt += delta;
    }
    function updateTimeHold() {
        const held = paused || helpOpen;
        if (held && !timeHoldAt) timeHoldAt = Date.now();
        else if (!held && timeHoldAt) {
            const delta = Date.now() - timeHoldAt;
            timeHoldAt = 0;
            shiftTime(delta);
            lastNow = Date.now();
            if (online && room.isHost) room.publishState(state).catch(console.warn);
        }
    }
    function setPaused(on) {
        if (online && !room.isHost) return;
        paused = typeof on === "boolean" ? on : !paused;
        updateTimeHold();
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        updateTimeHold();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        updateTimeHold();
        render();
    }
    function restartMatch() {
        paused = false; helpOpen = false; cheatsOpen = false;
        updateTimeHold();
        submitAction({ type: "restart" });
    }

    /* ---------------- seats / names ---------------- */
    /* Multiplayer seats are randomized: the host rolls hostSeat every match,
       so "who is Player 1" changes each game. The guest's seat is derived. */
    function mySeat() {
        if (!online) return 0;
        if (!state) return null;
        return room.isHost ? state.hostSeat : 1 - state.hostSeat;
    }
    function guestSeat() { return state ? 1 - state.hostSeat : 1; }
    function isMyTurn() { return !!state && state.phase === "playing" && mySeat() === state.activeSeat; }
    function seatLabel(s) { return "Player " + (s + 1); }
    function displayName(s) {
        if (!state) return seatLabel(s);
        if (vsBot) return s === 0 ? (playerName || "You") : "Bot";
        if (s === mySeat()) return playerName || "You";
        return state.names[s] || seatLabel(s);
    }

    /* ---------------- deterministic round cache ---------------- */
    function currentRound() {
        if (!state) return null;
        const t = Math.min(state.turn, TURNS - 1);
        const key = state.gameSeed + ":" + t + ":" + state.seed;
        if (ui.roundKey !== key) {
            if (ui.schedKey !== state.gameSeed) {
                ui.sched = scheduleFor(state.gameSeed);
                ui.schedKey = state.gameSeed;
            }
            ui.round = makeRound(state.seed, ui.sched[t] || "color");
            ui.roundKey = key;
        }
        return ui.round;
    }

    /* ---------------- canonical state (serializable) ---------------- */
    function buildNames(hostSeat) {
        const names = ["Player 1", "Player 2"];
        if (vsBot) { names[0] = playerName || "You"; names[1] = "Bot"; }
        else { names[hostSeat] = playerName || "Host"; names[1 - hostSeat] = "Guest"; }
        return names;
    }
    function initialState() {
        const hostSeat = online ? coin() : 0;
        return {
            v: 1, phase: "intro", turn: 0, gameSeed: randSeed(), seed: randSeed(),
            firstSeat: coin(), hostSeat, activeSeat: 0, scores: [0, 0],
            names: buildNames(hostSeat), difficulty: "normal",
            deadline: 0, frozen: false, frozenLeft: TURN_MS,
            reveal: null, winner: null, cheated: false,
        };
    }
    function newMatch() {
        const keepDiff = state ? state.difficulty : "normal";
        const hostSeat = online ? coin() : 0;   /* random seats every match */
        const first = coin();                   /* random first player every match */
        state = {
            v: 1, phase: "playing", turn: 0, gameSeed: randSeed(), seed: randSeed(),
            firstSeat: first, hostSeat, activeSeat: first, scores: [0, 0],
            names: buildNames(hostSeat), difficulty: keepDiff,
            deadline: Date.now() + TURN_MS, frozen: false, frozenLeft: TURN_MS,
            reveal: null, winner: null, cheated: false,
        };
        publish();
    }
    function resolve(picked) {
        const rd = currentRound();
        const correct = picked === rd.oddIdx;
        if (correct) state.scores[state.activeSeat] += 1;
        state.phase = "reveal";
        state.reveal = {
            picked, correct, oddIdx: rd.oddIdx, seat: state.activeSeat,
            until: Date.now() + (correct ? 900 : 1600),
        };
        publish();
    }
    function advanceTurn() {
        state.turn += 1;
        state.reveal = null;
        if (state.turn >= TURNS) {
            state.phase = "over";
            state.winner = state.scores[0] === state.scores[1] ? -1 : (state.scores[0] > state.scores[1] ? 0 : 1);
            publish();
            return;
        }
        state.seed = randSeed();
        state.activeSeat = (state.firstSeat + state.turn) % 2;
        state.phase = "playing";
        if (state.frozen) state.frozenLeft = TURN_MS;
        else state.deadline = Date.now() + TURN_MS;
        publish();
    }

    /* ---------------- actions: validate -> mutate -> publish ---------------- */
    function publish() {
        if (destroyed) return;
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function submitAction(action) {
        if (destroyed) return;
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, online ? state.hostSeat : 0);
    }
    function applyAction(action, actor) {
        if (destroyed || !state || !action) return;
        const now = Date.now();
        const t = action.type;
        if (t === "restart") {
            if (online && actor !== state.hostSeat) return;   /* host controls restarts */
            newMatch();
            return;
        }
        if (t === "difficulty") {
            if (online || actor !== 0) return;
            if (["easy", "normal", "hard"].indexOf(action.val) < 0) return;
            state.difficulty = action.val;
            publish();
            return;
        }
        if (t === "pick") {
            if (state.phase !== "playing") return;
            if (actor !== state.activeSeat) return;
            if (action.turn !== state.turn) return;           /* ignore stale clicks */
            const idx = action.idx;
            if (!Number.isInteger(idx) || idx < 0 || idx >= CELLS) return;
            if (!state.frozen && now > state.deadline + 300) return; /* small network grace */
            resolve(idx);
            return;
        }
        if (t === "timeout") {
            if (state.phase !== "playing" || state.frozen) return;
            if (actor !== state.activeSeat || action.turn !== state.turn) return;
            if (now < state.deadline - 80) return;
            resolve(-1);
            return;
        }
        if (t === "cheat") {
            const op = action.op;
            if (op === "freeze") {
                if (state.phase !== "playing") return;
                if (state.frozen) { state.deadline = now + state.frozenLeft; state.frozen = false; }
                else { state.frozenLeft = Math.min(60000, Math.max(0, state.deadline - now)); state.frozen = true; }
                state.cheated = true;
                publish();
                return;
            }
            if (op === "time") {
                if (state.phase !== "playing") return;
                if (state.frozen) state.frozenLeft = Math.min(60000, state.frozenLeft + 10000);
                else state.deadline = Math.min(now + 60000, state.deadline + 10000);
                state.cheated = true;
                publish();
                return;
            }
            if (op === "auto") {
                if (state.phase !== "playing" || actor !== state.activeSeat) return;
                state.cheated = true;
                resolve(currentRound().oddIdx);
                return;
            }
        }
    }
    function submitPick(idx) {
        if (!isMyTurn()) return;
        ui.cursor = idx;
        submitAction({ type: "pick", idx, turn: state.turn });
    }
    function moveCursor(dir) {
        let c = ui.cursor;
        if (dir === "left") c = (c + CELLS - 1) % CELLS;
        else if (dir === "right") c = (c + 1) % CELLS;
        else c = (c + 3) % CELLS;   /* up/down: jump rows (2 rows) */
        ui.cursor = c;
        paintCells();
    }

    /* ---------------- bot (AI mode only, fully local) ---------------- */
    function makeBotPlan() {
        const d = DIFF[state.difficulty] || DIFF.normal;
        const rd = currentRound();
        let p = Math.min(0.95, (BOT_ACC[rd.attr] || 0.7) * d.acc);
        let lo = d.react[0], hi = d.react[1];
        if (ui.botWeak) { p = 0.15; lo = 9000; hi = 13500; }
        const odd = rd.oddIdx;
        let pick = odd;
        if (Math.random() >= p) {
            const others = [];
            for (let i = 0; i < CELLS; i++) if (i !== odd) others.push(i);
            pick = others[Math.floor(Math.random() * others.length)];
        }
        return { at: Date.now() + lo + Math.random() * (hi - lo), pick };
    }

    /* ---------------- rendering ---------------- */
    function renderGrid() {
        const rd = currentRound();
        if (!rd) return;
        gridEl.innerHTML = rd.items.map(function (it, i) {
            return '<button type="button" class="ooo-cell" data-idx="' + i +
                '" aria-label="Picture ' + (i + 1) + ' of 6"><span class="ooo-num">' + (i + 1) + "</span>" +
                cellSvg(it) + "</button>";
        }).join("");
    }
    function paintCells() {
        if (!state) return;
        const mine = isMyTurn();
        const playing = state.phase === "playing";
        gridEl.classList.toggle("ooo-mine", mine);
        const rd = ui.round;
        const cells = gridEl.children;
        for (let i = 0; i < cells.length; i++) {
            const el = cells[i];
            el.classList.toggle("ooo-cursor", playing && mine && ui.cursor === i);
            el.classList.toggle("ooo-xray", playing && ui.xray && !!rd && i === rd.oddIdx);
            el.classList.toggle("ooo-look", playing && ui.botLook === i);
            let good = false, bad = false, rev = false;
            if (state.phase === "reveal" && state.reveal) {
                if (i === state.reveal.oddIdx) { good = state.reveal.correct; rev = !state.reveal.correct; }
                if (!state.reveal.correct && i === state.reveal.picked) bad = true;
            }
            el.classList.toggle("ooo-good", good);
            el.classList.toggle("ooo-bad", bad);
            el.classList.toggle("ooo-reveal", rev);
            el.setAttribute("aria-disabled", mine ? "false" : "true");
        }
    }
    function renderTimer(now) {
        if (!state) return;
        if (state.phase !== "playing") {
            if (state.phase === "intro") {
                timerFill.style.width = "100%";
                tnumEl.textContent = String(TURN_MS / 1000);
                timerRow.classList.remove("ooo-low", "ooo-frozen");
            }
            return;   /* reveal/over: leave the bar as it was */
        }
        const left = state.frozen ? state.frozenLeft : Math.max(0, state.deadline - now);
        const frac = Math.max(0, Math.min(1, left / TURN_MS));
        const secs = Math.ceil(left / 1000);
        timerFill.style.width = (frac * 100).toFixed(1) + "%";
        timerRow.classList.toggle("ooo-low", !state.frozen && left <= 5000);
        timerRow.classList.toggle("ooo-frozen", state.frozen);
        tnumEl.textContent = state.frozen ? "FZ" : String(secs);
        timerBar.setAttribute("aria-valuenow", String(secs));
        timerBar.setAttribute("aria-valuemax", String(Math.max(TURN_MS / 1000, secs)));
    }
    function render() {
        if (destroyed) return;
        const seat = mySeat();
        const guest = online && !room.isHost;

        /* status chip */
        let tone = "wait", status = "Ready";
        if (!state) status = online ? "Syncing…" : "Ready";
        else if (state.phase === "intro") status = guest ? "Waiting for host" : "Ready";
        else if (state.phase === "playing") {
            if (isMyTurn()) { tone = "you"; status = "Your turn"; }
            else if (vsBot) { tone = "bot"; status = "Bot is thinking…"; }
            else { tone = "wait"; status = displayName(state.activeSeat) + "'s turn"; }
        } else if (state.phase === "reveal") {
            const ok = state.reveal && state.reveal.correct;
            tone = ok ? "you" : "bad";
            status = ok ? "Point!" : "Missed";
        } else if (state.phase === "over") { tone = "wait"; status = "Match over"; }
        statusEl.textContent = status;
        statusWrap.dataset.tone = tone;

        /* scoreboard */
        for (let s = 0; s < 2; s++) {
            const el = seatEls[s];
            el.querySelector("[data-name]").textContent = displayName(s) + (s === seat ? " (you)" : "");
            el.querySelector("[data-score]").textContent = String(state ? state.scores[s] : 0);
            const active = !!state && (state.phase === "playing" || state.phase === "reveal") && state.activeSeat === s;
            el.classList.toggle("ooo-active", active);
            el.querySelector("[data-tag]").textContent = active
                ? (s === seat ? "YOUR TURN" : (vsBot && s === 1 ? "BOT'S TURN" : "THEIR TURN"))
                : (s === seat ? "YOU" : (vsBot && s === 1 ? "BOT" : ""));
        }

        /* meta line */
        if (state) {
            if (roundEl) roundEl.textContent = Math.min(state.turn + 1, TURNS) + "/" + TURNS;
            const bits = [];
            if (state.phase !== "intro") bits.push(displayName(state.firstSeat) + " started");
            if (online && seat !== null) bits.push("You are " + seatLabel(seat));
            bits.push("Best " + ui.best + "/" + TURNS);
            if (state.cheated || ui.localAssisted) bits.push("assisted");
            metaEl.textContent = bits.join(" · ");
        } else { metaEl.textContent = ""; if (roundEl) roundEl.textContent = "1/" + TURNS; }

        /* rebuild the grid only when the round identity changes */
        const rd = currentRound();
        if (rd && ui.gridKey !== ui.roundKey) {
            const freshMatch = state.turn === 0 && state.phase === "playing";
            ui.gridKey = ui.roundKey;
            ui.cursor = 0;
            ui.botPlan = null;
            ui.botLook = -1;
            if (freshMatch) ui.localAssisted = ui.xray || (vsBot && ui.botWeak);
            renderGrid();
            if (state.phase === "playing") {
                msgEl.textContent = (isMyTurn() ? "Your turn — " : displayName(state.activeSeat) + "'s turn — ") + "find the odd one!";
            }
        }

        /* prompt + messages */
        if (!state) promptEl.textContent = "";
        else if (state.phase === "intro") promptEl.textContent = "Six pictures, one odd one out.";
        else if (state.phase === "playing") promptEl.textContent = promptFor(rd.attr);
        else if (state.phase === "reveal" && state.reveal) {
            promptEl.textContent = promptFor(rd.attr);
            const rv = state.reveal, who = displayName(rv.seat), me = rv.seat === seat;
            msgEl.textContent = rv.correct
                ? (me ? "Yes! Great spot — +1 point! 🎉" : who + " spotted it — +1 point.")
                : (rv.picked < 0
                    ? (me ? "Time is up! It was the glowing one." : "Time ran out for " + who + ".")
                    : (me ? "Not that one — it was the glowing one." : who + " missed it."));
        } else if (state.phase === "over") { promptEl.textContent = "Match finished."; msgEl.textContent = ""; }

        paintCells();
        renderTimer(Date.now());
        if (paused || helpOpen) timerRow.classList.add("ooo-frozen");

        /* best score, saved once per finished match */
        if (state && state.phase === "over") {
            if (!ui.bestSaved) {
                const my = state.scores[seat === null ? 0 : seat];
                if (my > ui.best) { ui.best = my; saveBest(my); }
                ui.bestSaved = true;
            }
        } else ui.bestSaved = false;

        /* overlays — help > cheats > pause > phase card */
        ovIntro.toggleAttribute("hidden", !(!state || state.phase === "intro") || helpOpen || cheatsOpen || paused);
        ovOver.toggleAttribute("hidden", !(state && state.phase === "over") || helpOpen || cheatsOpen || paused);
        ovHelp.toggleAttribute("hidden", !helpOpen);
        ovCheats.toggleAttribute("hidden", !cheatsOpen || helpOpen);
        ovPause.toggleAttribute("hidden", !paused || helpOpen || cheatsOpen);

        /* intro card */
        diffRow.toggleAttribute("hidden", !vsBot);
        diffChips.forEach(function (ch) { ch.classList.toggle("ooo-sel", !!state && ch.dataset.val === state.difficulty); });
        startBtn.toggleAttribute("hidden", guest);
        introWait.toggleAttribute("hidden", !guest);
        introNote.textContent = online
            ? "Coin toss decides who starts, and your Player 1 / Player 2 seat is random every match."
            : "A coin toss decides whether you or the bot starts.";
        if (state && online && seat !== null && state.phase === "intro") {
            introNote.textContent += " You are " + seatLabel(seat) + ".";
        }

        /* over card */
        if (state && state.phase === "over") {
            const w = state.winner;
            ovTitle.textContent = w === -1 ? "It's a draw!" : (w === seat ? "You win!" : displayName(w) + " wins!");
            ovReason.textContent = displayName(0) + " " + state.scores[0] + " — " + state.scores[1] + " " + displayName(1) +
                ". Your best: " + ui.best + "/" + TURNS + ".";
            ovBadge.toggleAttribute("hidden", !(state.cheated || ui.localAssisted));
            againBtn.toggleAttribute("hidden", guest);
            overWait.toggleAttribute("hidden", !guest);
        }

        /* HUD tools, pad, cheat panel */
        restartBtn.disabled = guest;
        pauseBtn.disabled = online && !room.isHost;
        const wantIcon = paused ? "play" : "pause";
        if (pauseBtn.dataset.iconState !== wantIcon) {
            pauseBtn.dataset.iconState = wantIcon;
            const ico = pauseBtn.querySelector("svg");
            if (ico) ico.outerHTML = iconSVG(wantIcon, { size: 14 });
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
        }
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        padBtn.classList.toggle("on", ui.pad);
        padWrap.toggleAttribute("hidden", !(ui.pad && state && state.phase === "playing"));
        weakRow.toggleAttribute("hidden", !vsBot);
        const setCheatToggle = (key, on) => {
            const b = cheatBtns[key];
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", !!on);
        };
        setCheatToggle("xray", ui.xray);
        setCheatToggle("weak", ui.botWeak);
        setCheatToggle("freeze", state && state.frozen);
        cheatBtns.freeze.disabled = !(state && state.phase === "playing");
        cheatBtns.time.disabled = !(state && state.phase === "playing");
        cheatBtns.auto.disabled = !isMyTurn();
    }

    /* ---------------- single rAF loop: timer, reveal, bot ---------------- */
    let rafId = 0;
    let lastNow = Date.now();
    function loop() {
        if (destroyed) return;
        rafId = requestAnimationFrame(loop);
        const now = Date.now();
        const dt = Math.max(0, now - lastNow);
        lastNow = now;
        if (!state || paused || helpOpen) return;   /* pause + help freeze the whole clock */
        const authority = !online || room.isHost;   /* only the host resolves time */
        if (state.phase === "playing") {
            renderTimer(now);
            if (authority && !state.frozen && now >= state.deadline) {
                applyAction({ type: "timeout", turn: state.turn }, state.activeSeat);
                return;
            }
            if (vsBot && state.activeSeat === 1) {
                if (!ui.botPlan) ui.botPlan = makeBotPlan();
                if (state.frozen) ui.botPlan.at += dt;  /* freeze pauses the bot too */
                if (now >= ui.nextLookAt) {
                    ui.botLook = Math.floor(Math.random() * CELLS);
                    ui.nextLookAt = now + 550 + Math.random() * 450;
                    paintCells();
                }
                if (now >= ui.botPlan.at) {
                    const pick = ui.botPlan.pick;
                    ui.botPlan = null;
                    ui.botLook = -1;
                    applyAction({ type: "pick", idx: pick, turn: state.turn }, 1);
                    return;
                }
            }
        } else if (state.phase === "reveal") {
            if (authority && state.reveal && now >= state.reveal.until) {
                advanceTurn();
                return;
            }
        }
    }

    /* ---------------- input: mouse + touch + virtual pad ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(true); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-restart]")) { restartMatch(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "difficulty") submitAction({ type: "difficulty", val: act.dataset.val });
            else if (a === "close-help") toggleHelp(false);
            else if (a === "close-cheats") toggleCheats(false);
            else if (a === "resume") setPaused(false);
            else if (a === "pad") { ui.pad = !ui.pad; render(); }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) {
            const c = ch.dataset.cheat;
            if (c === "xray") { ui.xray = !ui.xray; if (ui.xray) ui.localAssisted = true; render(); }
            else if (c === "weak") { ui.botWeak = !ui.botWeak; if (ui.botWeak) ui.localAssisted = true; ui.botPlan = null; render(); }
            else if (c === "freeze") submitAction({ type: "cheat", op: "freeze" });
            else if (c === "time") submitAction({ type: "cheat", op: "time" });
            else if (c === "auto") submitAction({ type: "cheat", op: "auto" });
            return;
        }
        if (paused || helpOpen || cheatsOpen) return;
        const pad = t.closest("[data-pad]");
        if (pad) {
            if (!isMyTurn()) return;
            if (pad.dataset.pad === "pick") submitPick(ui.cursor);
            else moveCursor(pad.dataset.pad);
            return;
        }
        const num = t.closest("[data-num]");
        if (num) { submitPick(Number(num.dataset.num)); return; }
        const cell = t.closest(".ooo-cell");
        if (cell) { submitPick(Number(cell.dataset.idx)); return; }
    }
    function handleHover(e) {
        if (paused || helpOpen || cheatsOpen || !isMyTurn()) return;
        const cell = e.target && e.target.closest ? e.target.closest(".ooo-cell") : null;
        if (cell) { ui.cursor = Number(cell.dataset.idx); paintCells(); }
    }

    /* ---------------- input: keyboard ---------------- */
    function handleKey(e) {
        if (destroyed || !root.isConnected) return;
        const tgt = e.target;
        if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable)) return;
        const k = e.key;
        const lower = typeof k === "string" ? k.toLowerCase() : "";
        /* priority: help → cheats → pause / Escape → restart → game actions */
        if (lower === "h" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Escape" || k === "Enter" || k === " ") { toggleHelp(false); e.preventDefault(); }
            return;
        }
        if (lower === "c") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape") { toggleCheats(false); e.preventDefault(); }
            return;
        }
        if (lower === "p") { setPaused(); e.preventDefault(); return; }
        if (k === "Escape") { if (paused) { setPaused(false); e.preventDefault(); } return; }
        if (paused) { if (k === "Enter") { setPaused(false); e.preventDefault(); } return; }
        if (lower === "r") {
            if (!online || room.isHost) { restartMatch(); e.preventDefault(); }
            return;
        }
        const phase = state ? state.phase : "intro";
        if ((k === "Enter" || k === " ") && (phase === "intro" || phase === "over")) {
            if (!online || room.isHost) { restartMatch(); e.preventDefault(); }
            return;
        }
        if (phase !== "playing" || !isMyTurn()) return;
        if (k >= "1" && k <= "6") { submitPick(Number(k) - 1); e.preventDefault(); return; }
        const dirs = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };
        const dir = dirs[k] || dirs[lower];
        if (dir) { moveCursor(dir); e.preventDefault(); return; }
        if (k === "Enter" || k === " ") { submitPick(ui.cursor); e.preventDefault(); }
    }

    /* ---------------- wiring + boot ---------------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("mouseover", handleHover);
    root.addEventListener("focusin", handleHover);
    document.addEventListener("keydown", handleKey);

    let offRoom = null, offState = null, offAction = null;
    if (online) {
        offRoom = room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); });
        if (room.isHost) {
            state = initialState();
            publish();
            /* NOTE: the template hardcodes actor 1 for guest actions. With random
               seats the guest's seat is 1 - hostSeat, so we map it dynamically. */
            offAction = room.onAction((action) => applyAction(action, guestSeat()));
        } else {
            offState = room.onState((nextState) => { if (destroyed || !nextState) return; state = nextState; render(); });
        }
    } else {
        state = initialState();   /* local vs-bot mode: no room/database needed */
    }
    render();
    rafId = requestAnimationFrame(loop);

    return {
        destroy() {
            destroyed = true;
            if (rafId) cancelAnimationFrame(rafId);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("mouseover", handleHover);
            root.removeEventListener("focusin", handleHover);
            document.removeEventListener("keydown", handleKey);
            [offRoom, offState, offAction].forEach(function (off) { if (typeof off === "function") off(); });
            root.replaceChildren();
        },
    };
}