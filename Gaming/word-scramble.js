/* ==== GAME: word-scramble.js ==== */

/*
  - File game mengikuti template baru: export META + export mount(root, context).
  - id harus sama dengan nama file tanpa .js ("word-scramble").
  - Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
  - Mode:
      mode "ai"   -> solo vs Bot (giliran jalan diundi, cheat tersedia).
      mode "room" -> multiplayer online (host authoritative; posisi P1/P2
                     dan giliran pertama diundi acak setiap match).
  - Layout mengikuti sistem Airplane Combat: HUD bar + board fill + overlay modal.
*/

import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "word-scramble",
    name: "Word Scramble",
    category: "words",
    catLabel: "Word",
    desc: "Unscramble the tiles before the clock runs out. Face a bot or a friend across eight random, always-solvable levels.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="9" width="11" height="14" rx="3" transform="rotate(-9 10.5 16)"/><rect x="18.5" y="7" width="11" height="14" rx="3" transform="rotate(7 24 14)"/><rect x="32" y="10" width="11" height="14" rx="3" transform="rotate(-5 37.5 17)"/><path d="M14 36c3 4 8 5 12 3"/><path d="M26.5 39l.7-4.4-4.4-.7"/></svg>',
    bg: ["#fef3c7", "#fbbf24"],
    bestKey: "wordScrambleBest",
};

/* ============================================================
   PURE LOGIC
============================================================ */
const ROUNDS = 8;
const TIME_MS = 25000;
const SKIPS = 2;
const REVEAL_MS = 1200;
const WRONG_FOR_HINT = 2;

/* [word, hint] — dibucket berdasarkan panjang untuk difficulty ramp */
const POOL = {
    short: [
        ["LAMP", "It gives light on a desk."],
        ["MOON", "It glows in the night sky."],
        ["STAR", "A bright point in the sky."],
        ["FROG", "A green animal that hops."],
        ["MILK", "A white drink from cows."],
        ["GOLD", "A precious yellow metal."],
        ["WIND", "Moving air you can feel."],
        ["LEAF", "A green part of a tree."],
        ["MANGO", "A sweet tropical fruit with a flat seed."],
        ["CLOUD", "White or grey, floating in the sky."],
        ["STONE", "A small piece of rock."],
        ["BRAVE", "Showing courage."],
        ["LEMON", "A sour yellow citrus fruit."],
        ["NIGHT", "The dark part of the day."],
        ["PIANO", "A large keyboard instrument."],
        ["RIVER", "Water flowing toward the sea."],
        ["BEACH", "The sandy edge of the sea."],
        ["CHAIR", "A seat for one person."],
        ["DREAM", "Images while you sleep."],
        ["FROST", "Thin ice on a cold morning."],
        ["GRAPE", "Small fruit grown in bunches."],
        ["HOUSE", "A building people live in."],
        ["LIGHT", "What lets you see."],
        ["MUSIC", "Organized sound."],
        ["OCEAN", "A vast body of salt water."],
        ["PEARL", "A gem from an oyster."],
        ["STORM", "Violent weather with wind and rain."],
        ["SUGAR", "Sweet white crystals."],
        ["WATER", "H2O."],
        ["ZEBRA", "A striped African animal."],
        ["BREAD", "Baked food made from flour."],
        ["CANDY", "A sweet treat."],
        ["WITCH", "A woman with magic powers."],
    ],
    mid: [
        ["SUNSET", "When the sun goes down."],
        ["GARDEN", "Where flowers are grown."],
        ["ORCHID", "An elegant exotic flower."],
        ["JUNGLE", "Dense tropical forest."],
        ["ROCKET", "It flies to space."],
        ["PLANET", "Earth is one."],
        ["WINTER", "The coldest season."],
        ["MARKET", "Where goods are sold."],
        ["CASTLE", "A fortified royal home."],
        ["DRAGON", "A fire-breathing legend."],
        ["FOREST", "Many trees together."],
        ["ISLAND", "Land surrounded by water."],
        ["SILVER", "A shiny grey metal."],
        ["TUNNEL", "A passage underground."],
        ["WALLET", "It holds your cards and cash."],
        ["PUZZLE", "A problem to solve."],
    ],
    long: [
        ["BALCONY", "A platform outside an upper window."],
        ["CRYSTAL", "Clear like quartz."],
        ["DIAMOND", "The hardest gem."],
        ["EMPEROR", "Ruler of an empire."],
        ["GIRAFFE", "The tallest animal."],
        ["HARVEST", "Gathering the crops."],
        ["ICEBERG", "Floating ice, mostly hidden."],
        ["LIBRARY", "A home for books."],
        ["MYSTERY", "Something unexplained."],
        ["OCTOPUS", "Eight-armed sea creature."],
        ["PILGRIM", "A traveler to a holy place."],
        ["THUNDER", "The sound after lightning."],
        ["VOLCANO", "A mountain that erupts."],
    ],
};
const ALL_WORDS = new Set([...POOL.short, ...POOL.mid, ...POOL.long].map((p) => p[0]));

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
        const t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
    return a;
}
/* Scramble dijamin: permutasi huruf (selalu solvable), berbeda dari kata asli,
   dan bukan kata lain di pool (tidak ambigu). Fallback: rotasi huruf. */
function scramble(word, rnd) {
    const letters = word.split("");
    for (let g = 0; g < 60; g++) {
        const out = shuffle(letters, rnd).join("");
        if (out !== word && !ALL_WORDS.has(out)) return out;
    }
    for (let k = 1; k < word.length; k++) {
        const out = word.slice(k) + word.slice(0, k);
        if (out !== word && !ALL_WORDS.has(out)) return out;
    }
    return letters.reverse().join("");
}
/* Random level generator: 3 kata pendek, 3 sedang, 2 panjang (makin sulit). */
function pickLevel(rnd) {
    const plan = [["short", 3], ["mid", 3], ["long", 2]];
    const out = [];
    for (const [bucket, n] of plan) {
        for (const [w, hint] of shuffle(POOL[bucket], rnd).slice(0, n)) {
            out.push({ w, hint, s: scramble(w, rnd) });
        }
    }
    return out;
}
function roundScore(msLeft) {
    return 100 + Math.max(0, Math.floor(msLeft / 1000)) * 4;
}
function botPlan(len) {
    const p = len <= 4 ? 0.8 : len === 5 ? 0.74 : len === 6 ? 0.58 : 0.44;
    const delay = Math.min(20000, 4000 + Math.random() * (len >= 6 ? 14000 : 11000));
    return { p, delay };
}
const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "");

/* ============================================================
   MOUNT
============================================================ */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || Boolean(room.isHost); // AI mode bertindak sebagai "host" lokal
    const vsBot = !online;
    let roomData = room?.room || null;

    let state = null;
    let entry = [];            // index tile yang dipakai untuk jawaban (UI lokal)
    let helpOpen = false;      // modal How to play (internal, first-run)
    let cheatsOpen = false;    // modal Cheats
    let paused = false;        // local pause: timer + bot + reveal ikut berhenti
    let pauseAt = 0;           // Date.now() saat pause dimulai
    let clockShift = 0;        // akumulasi durasi pause (virtual clock)
    let localToast = null;     // feedback lokal (mis. jawaban belum lengkap)
    let shakeNow = false;
    let timers = [], botTm = null, tick = null;
    let lastKey = "", lastWrongSeen = 0;
    const offs = [];

    /* Virtual clock: semua deadline & timer memakai now() agar pause tidak meloncat. */
    const now = () => Date.now() - clockShift;

    function armTimer(entryTm) {
        entryTm.tm = setTimeout(() => {
            timers = timers.filter((x) => x !== entryTm);
            if (entryTm === botTm) botTm = null;
            entryTm.fn();
        }, Math.max(0, entryTm.due - now()));
    }
    const later = (fn, ms) => {
        const entryTm = { fn, due: now() + ms, tm: null };
        timers.push(entryTm);
        if (!paused) armTimer(entryTm);
        return entryTm;
    };
    const clearTimers = () => {
        timers.forEach((t) => { if (t.tm) clearTimeout(t.tm); });
        timers = [];
        botTm = null;
    };
    function cancelBot() {
        if (!botTm) return;
        timers = timers.filter((t) => t !== botTm);
        if (botTm.tm) clearTimeout(botTm.tm);
        botTm = null;
    }
    function setPaused(on) {
        if (paused === on) return;
        if (on) {
            if (!state || state.phase !== "playing") return;
            pauseAt = Date.now();
            paused = true;
            timers.forEach((t) => { if (t.tm) { clearTimeout(t.tm); t.tm = null; } });
        } else {
            const elapsed = Date.now() - pauseAt;
            clockShift += elapsed;
            if (state && state.deadline && !state.frozen) state.deadline += elapsed;
            paused = false;
            timers.forEach((t) => { if (!t.tm) armTimer(t); });
        }
        render();
    }

    const mySeat = () =>
        !online ? 0 : room.isHost ? (state ? state.hostSeat : 0) : state ? 1 - state.hostSeat : 1;
    const cur = () => state.words[Math.min(state.idx, ROUNDS - 1)];
    const remaining = () =>
        !state || state.phase !== "playing"
            ? 0
            : state.frozen
                ? state.frozenLeft
                : Math.max(0, state.deadline - now());
    const canEdit = () =>
        Boolean(state) && state.phase === "playing" && state.turn === mySeat() && !helpOpen && !cheatsOpen && !paused;

    /* ---------- first-run internal help ---------- */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("wordScrambleHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("wordScrambleHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wsc",
      category: context.category || META.category,
      hud: { keys: { level: "round", score: "s0", time: "time" }, hiddenChips: ["best"] },
      info: [
        { raw: '<span class="gui-chip wsc-chip">P1 <span class="wsc-name" data-hud="name0">You</span></span>' },
        { raw: '<span class="gui-chip wsc-chip">P2 <span class="wsc-name" data-hud="name1">Bot</span> <b data-hud="s1">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="turn">Coin flip on start</span>' },
        { raw: '<span class="gui-chip">SKIP <b data-hud="skipn">' + SKIPS + '</b></span>' },
        { raw: '<span class="gui-chip wsc-dots" data-hud="dots"></span>' },
        { raw: '<span class="gui-chip wsc-bar"><i data-hud="bar"></i></span>' },
        { raw: '<span class="gui-chip wsc-flag" data-hud="cheat" hidden>CH</span>' },
      ],
      controls: [
        { label: "Delete", attrs: ' data-act="del"' },
        { label: "Clear", attrs: ' data-act="clear"' },
        { label: "Submit", variant: "primary", attrs: ' data-act="submit"' },
        { label: "Skip", attrs: ' data-act="skip" data-skiplabel' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wsc-play" }, board);
          mk("div", { class: "wsc-hint", "data-hintbar": "", hidden: "" }, play);
          mk("div", { class: "wsc-bank", "data-bank": "" }, play);
          mk("div", { class: "wsc-answer", "data-answer": "" }, play);
          mk("div", { class: "wsc-toast", "data-toast": "" }, play);
          const keys = mk("div", { class: "wsc-keys" }, play);
          mk("span", { class: "wsc-keys-d", text: "Keyboard: A–Z add · Backspace delete · Enter submit · Esc clear — or click tiles and slots." }, keys);
          mk("span", { class: "wsc-keys-m", text: "Tap letters to build the word, then Submit. Tap a filled slot to remove it." }, keys);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Word Scramble",
          headExtra: '<span class="gui-tag" data-sc-tag>' + (online ? "Online" : "VS Bot") + '</span>',
          body: '<p>The tiles hide a real word with its letters mixed up. Build the answer from the letter buttons (or type it) and submit before the 25-second clock empties. Eight rounds, turns alternate, faster solves earn more points.</p><div data-sc-startinfo></div>',
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "How to play", attrs: ' data-act="howto"' }],
        },
        over: {
          title: '<span data-overtitle></span>',
          body: '<div data-sc-overinfo></div>',
          primary: "Play again", primaryAction: "restart",
          actions: [{ label: "Exit game", attrs: " data-exit" }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Rules", items: [
              "Unscramble the tiles into the hidden word before the 25-second timer empties.",
              "Turns alternate; a coin flip decides who starts. Each side plays 4 of the 8 rounds.",
              "Score: 100 points + 4 per second left. Wrong guesses cost only time.",
              "After " + WRONG_FOR_HINT + " wrong guesses a hint appears: a clue plus the first letter.",
              "Each player has " + SKIPS + " skips. Skipping reveals the word but scores 0.",
              "Every level is generated from a real word and is always solvable; words get longer in later rounds.",
            ] },
            { title: "Controls", items: [
              "Desktop: type A–Z, Backspace deletes, Enter submits, Esc clears. Mouse: click tiles to add, click a filled slot to remove.",
              "Mobile: tap the letter buttons, then Submit. No keyboard needed.",
              (vsBot
                ? "The Cheats button opens helpers (reveal, auto-solve, extra time, freeze, skips, hint). Using them flags the run."
                : "Cheats are disabled in online matches for fairness."),
              'Keys: <span class="gui-kbd">Shift+H</span> help · <span class="gui-kbd">Shift+C</span> cheats · <span class="gui-kbd">Shift+P</span> pause · <span class="gui-kbd">Shift+R</span> restart · <span class="gui-kbd">Esc</span> close / clear. On your turn plain letters A–Z build the word.',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          paragraphs: ['<p>Solo mode only. Using any cheat flags this run and disables best-score saving.</p>'],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Reveal word" },
            { key: "cheat", value: "solve", label: "Auto-solve" },
            { key: "cheat", value: "time", label: "+15 seconds" },
            { key: "cheat", value: "freeze", label: "Freeze / unfreeze timer", hint: "OFF" },
            { key: "cheat", value: "skips", label: "Unlimited skips" },
            { key: "cheat", value: "hint", label: "Instant hint" },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
    });

    /* UI-kit alias: tombol overlay memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (["start", "restart", "howto", "help-close"].includes(a)) b.dataset.act = a;
    });

    const boardEl = root.querySelector("[data-board]");
    const bankEl = root.querySelector("[data-bank]");
    const answerEl = root.querySelector("[data-answer]");
    const hintbarEl = root.querySelector("[data-hintbar]");
    const toastBox = root.querySelector("[data-toast]");
    const skipLabel = root.querySelector("[data-skiplabel] .gui-btn-label");
    const ov = {
      start: root.querySelector('[data-ov="start"]'), over: root.querySelector('[data-ov="over"]'),
      help: root.querySelector('[data-ov="help"]'), cheats: root.querySelector('[data-ov="cheats"]'),
      pause: root.querySelector('[data-ov="pause"]'),
    };
    const startInfo = root.querySelector("[data-sc-startinfo]");
    const overInfo = root.querySelector("[data-sc-overinfo]");
    const overTitle = root.querySelector("[data-overtitle]");
    const hud = (sel) => root.querySelector(sel);
    const hudSet = (sel, txt) => { const el = hud(sel); if (el) el.textContent = String(txt); };

    /* ---------- state factory ---------- */
    function freshState(names, hostSeat) {
        const r = rng((Math.random() * 1e9) | 0);
        return {
            phase: "ready", // ready | playing | reveal | over
            words: pickLevel(r),
            idx: 0, first: 0, turn: 0,
            hostSeat, names,
            scores: [0, 0], solved: [0, 0], skips: [SKIPS, SKIPS],
            wrong: 0, deadline: null, frozen: false, frozenLeft: 0,
            last: null, revealWord: null, results: [],
            cheated: false, cheatReveal: false,
        };
    }
    function resetGame() {
        clearTimers();
        const old = state;
        // Random posisi: host bisa menjadi P1 atau P2 setiap match (online).
        const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;
        let names;
        if (!online) {
            names = old ? old.names : [playerName || "You", "Bot"];
        } else {
            const hName = old ? old.names[old.hostSeat] : playerName || "Host";
            const gName = old ? old.names[1 - old.hostSeat] : "Guest";
            names = [null, null];
            names[hostSeat] = hName;
            names[1 - hostSeat] = gName;
        }
        state = freshState(names, hostSeat);
        entry = [];
        cheatsOpen = false;
        paused = false;
        localToast = null;
        publish();
    }

    /* ---------- best score (solo, tanpa cheat) ---------- */
    function bestScore() {
        try { return Number(localStorage.getItem(META.bestKey)) || 0; } catch (e) { return 0; }
    }
    function saveBest() {
        if (online || !state || state.cheated || !META.bestKey) return;
        try {
            if (state.scores[0] > bestScore()) localStorage.setItem(META.bestKey, String(state.scores[0]));
        } catch (e) { }
    }

    /* ---------- round flow (host-authoritative) ---------- */
    function doSolve(seat) {
        const pts = roundScore(remaining());
        state.scores[seat] += pts;
        state.solved[seat]++;
        state.results[state.idx] = { seat, kind: "ok", pts };
        toReveal({ kind: "solve", seat, pts });
    }
    function toReveal(last) {
        state.phase = "reveal";
        state.revealWord = cur().w;
        state.last = last;
        state.deadline = null;
        state.frozen = false;
        publish();
        later(advance, REVEAL_MS);
    }
    function advance() {
        if (!state || state.phase !== "reveal") return;
        state.idx++;
        state.revealWord = null;
        state.last = null;
        state.wrong = 0;
        state.cheatReveal = false;
        if (state.idx >= ROUNDS) {
            state.phase = "over";
            state.deadline = null;
            saveBest();
            publish();
            return;
        }
        state.turn = (state.first + state.idx) % 2;
        state.deadline = now() + TIME_MS;
        state.phase = "playing";
        publish();
    }

    /* ---------- actions ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        if (actor !== 0 && actor !== 1) return;
        const t = action.type;

        if (t === "hello") {
            if (online && actor !== state.hostSeat) {
                state.names[actor] = String(action.name || "Guest").slice(0, 18) || "Guest";
                publish();
            }
            return;
        }
        if (t === "start") {
            if (state.phase !== "ready") return;
            // Random siapa yang jalan duluan (coin flip) setiap match.
            state.first = Math.random() < 0.5 ? 0 : 1;
            state.turn = state.first;
            state.deadline = now() + TIME_MS;
            state.phase = "playing";
            state.last = { kind: "coin", seat: state.first };
            publish();
            return;
        }
        if (t === "restart") { resetGame(); return; }

        if (state.phase !== "playing") return;

        if (t === "guess") {
            if (actor !== state.turn) return;
            const v = clean(action.word);
            const { w } = cur();
            if (v.length !== w.length) return;
            if (v === w) { doSolve(actor); return; }
            state.wrong++;
            state.last = { kind: "wrong", seat: actor, n: state.wrong, guess: v };
            publish();
            return;
        }
        if (t === "skip") {
            if (actor !== state.turn || state.skips[actor] <= 0) return;
            state.skips[actor]--;
            state.results[state.idx] = { seat: actor, kind: "skip", pts: 0 };
            toReveal({ kind: "skip", seat: actor });
            return;
        }
        if (t === "timeout") {
            if (state.frozen || paused) return;
            if (state.deadline && now() < state.deadline - 300) return;
            state.results[state.idx] = { seat: state.turn, kind: "miss", pts: 0 };
            toReveal({ kind: "timeout", seat: state.turn });
            return;
        }
        if (t === "botfail") {
            if (!vsBot || actor !== 1 || state.turn !== 1) return;
            state.results[state.idx] = { seat: 1, kind: "miss", pts: 0 };
            toReveal({ kind: "botfail", seat: 1 });
            return;
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------- bot (hanya mode AI, dijadwalkan sisi "host") ---------- */
    function scheduleBot() {
        cancelBot();
        if (paused || !vsBot || !state || state.phase !== "playing" || state.turn !== 1 || state.frozen) return;
        const { w } = cur();
        const plan = botPlan(w.length);
        botTm = later(() => {
            botTm = null;
            if (!state || state.phase !== "playing" || state.turn !== 1 || paused) return;
            if (Math.random() < plan.p) applyAction({ type: "guess", word: w }, 1);
            else applyAction({ type: "botfail" }, 1);
        }, plan.delay);
    }

    /* ---------- cheats (solo saja; menandai run sebagai cheated) ---------- */
    function applyCheat(kind) {
        if (online || paused || !state || state.phase !== "playing") return;
        const me = mySeat();
        if (kind === "reveal") {
            state.cheated = true; state.cheatReveal = true;
        } else if (kind === "solve") {
            if (state.turn !== me) return;
            state.cheated = true;
            applyAction({ type: "guess", word: cur().w }, me);
            return;
        } else if (kind === "time") {
            state.cheated = true;
            if (state.frozen) state.frozenLeft += 15000;
            else state.deadline += 15000;
        } else if (kind === "freeze") {
            state.cheated = true;
            if (state.frozen) {
                state.deadline = now() + state.frozenLeft;
                state.frozen = false;
            } else {
                state.frozenLeft = remaining();
                state.frozen = true;
                cancelBot();
            }
        } else if (kind === "skips") {
            state.cheated = true; state.skips[me] = 99;
        } else if (kind === "hint") {
            state.cheated = true; state.wrong = Math.max(state.wrong, WRONG_FOR_HINT);
        }
        publish();
    }

    /* ---------- rendering ---------- */
    function publish() {
        localToast = null;
        render();
        scheduleBot();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function toastFromState(me) {
        const L = state.last;
        const nm = (seat) => (seat === me ? "You" : esc(state.names[seat]));
        if (!L) {
            if (state.phase === "ready") return { msg: "Press start when you are ready.", mood: "" };
            if (state.phase === "over") return { msg: "Match complete.", mood: "" };
            return {
                msg: state.turn === me ? "Your turn — unscramble the tiles." : vsBot ? "Bot is thinking…" : esc(state.names[state.turn]) + " is thinking…",
                mood: "",
            };
        }
        if (L.kind === "coin") return { msg: "Coin flip: " + (L.seat === me ? "you start!" : nm(L.seat) + " starts!"), mood: "good" };
        if (L.kind === "wrong") {
            const base = L.seat === me ? '"' + esc(L.guess) + '" is not it — try again.' : nm(L.seat) + " missed (attempt " + L.n + ").";
            return { msg: state.wrong === WRONG_FOR_HINT ? base + " Hint unlocked!" : base, mood: "bad" };
        }
        if (L.kind === "solve") return { msg: nm(L.seat) + " solved it! +" + L.pts + " points", mood: "good" };
        if (L.kind === "skip") return { msg: nm(L.seat) + " skipped — it was " + state.revealWord + ".", mood: "bad" };
        if (L.kind === "timeout") return { msg: "Time is up — it was " + state.revealWord + ".", mood: "bad" };
        if (L.kind === "botfail") return { msg: "Bot gave up — it was " + state.revealWord + ".", mood: "bad" };
        return { msg: "", mood: "" };
    }

    function syncHUD(me, turnLabel, botThinking) {
        if (!state) {
            hudSet('[data-hud="s0"]', "0");
            hudSet('[data-hud="s1"]', "0");
            hudSet('[data-hud="name0"]', "P1");
            hudSet('[data-hud="name1"]', "P2");
            hudSet('[data-hud="round"]', "—/8");
            hudSet('[data-hud="turn"]', "Waiting…");
            hudSet('[data-hud="time"]', "—");
            const bar = hud('[data-hud="bar"]');
            if (bar) bar.style.width = "100%";
            const dotsEl = hud('[data-hud="dots"]');
            if (dotsEl) dotsEl.innerHTML = "";
            hud('[data-hud="cheat"]')?.setAttribute("hidden", "");
            return;
        }
        const { phase, scores, skips, results, idx } = state;
        hudSet('[data-hud="s0"]', String(scores[0]));
        hudSet('[data-hud="s1"]', String(scores[1]));
        hudSet('[data-hud="name0"]', me === 0 ? "You" : String(state.names[0] || "P1"));
        hudSet('[data-hud="name1"]', me === 1 ? "You" : String(state.names[1] || "P2"));
        hudSet('[data-hud="round"]', Math.min(idx + 1, ROUNDS) + "/" + ROUNDS);
        hudSet('[data-hud="turn"]', turnLabel);
        hudSet('[data-hud="skipn"]', String(skips[me]));
        hud('[data-hud="turn"]')?.classList.toggle("wsc-pulse", Boolean(botThinking));
        const dotHtml = Array.from({ length: ROUNDS }, (_, i) => {
            const r = results[i];
            let cls = "wsc-dot";
            if (r) cls += r.kind === "ok" ? " wsc-ok" : r.kind === "skip" ? " wsc-skip" : " wsc-miss";
            if (i === idx && phase !== "over") cls += " wsc-now";
            return `<i class="${cls}"></i>`;
        }).join("");
        const dotsEl = hud('[data-hud="dots"]');
        if (dotsEl) dotsEl.innerHTML = dotHtml;
        const flag = hud('[data-hud="cheat"]');
        if (flag) { if (state.cheated) flag.removeAttribute("hidden"); else flag.setAttribute("hidden", ""); }
        const pbtn = hud("[data-pause]");
        if (pbtn) {
            ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: phase !== "playing" });
        }
    }

    function render() {
        if (!state) {
            syncHUD(null, "Waiting…", false);
            hintbarEl.hidden = false;
            hintbarEl.textContent = "Waiting for host…";
            bankEl.innerHTML = "";
            answerEl.innerHTML = "";
            return;
        }
        const me = mySeat();
        const { phase, idx, turn, names, skips, wrong } = state;
        const results = state.results || [];
        const { w, hint, s } = cur();
        const myTurn = phase === "playing" && turn === me;
        const reveal = phase === "reveal" || phase === "over";

        const key = [idx, turn, phase, state.hostSeat].join("|");
        if (key !== lastKey) { lastKey = key; entry = []; lastWrongSeen = 0; }

        const shake =
            myTurn && (shakeNow || (state.last && state.last.kind === "wrong" && state.last.seat === me && state.last.n !== lastWrongSeen));
        if (state.last && state.last.kind === "wrong") lastWrongSeen = Math.max(lastWrongSeen, state.last.n);
        shakeNow = false;

        const toast = localToast || toastFromState(me);
        const botThinking = vsBot && phase === "playing" && turn === 1;
        const turnLabel =
            phase === "ready" ? "Coin flip on start"
                : phase === "reveal" ? "Round over"
                    : phase === "over" ? "Match over"
                        : myTurn ? "Your turn"
                            : botThinking ? "Bot thinking…"
                                : esc(names[turn]) + "'s turn";

        let hintBar = "";
        if (state.cheatReveal && phase === "playing") {
            hintBar = `Cheat reveal: the word is <b>${w}</b>.`;
        } else if (phase === "playing" && wrong >= WRONG_FOR_HINT) {
            hintBar = `Hint: ${esc(hint)} It starts with <b>${w[0]}</b>.`;
        }

        const bank = s.split("").map((ch, i) => {
            const used = entry.includes(i);
            return `<button type="button" class="wsc-tile${used ? " wsc-used" : ""}" data-tile="${i}" ${!myTurn || used || reveal ? "disabled" : ""}>${ch}</button>`;
        }).join("");

        const slots = w.split("").map((_, j) => {
            if (reveal) {
                const rw = state.revealWord || w;
                return `<span class="wsc-slot wsc-slot-ok">${rw[j]}</span>`;
            }
            const filled = j < entry.length;
            return `<button type="button" class="wsc-slot${filled ? " wsc-full" : ""}" data-slot="${j}" ${!myTurn || !filled ? "disabled" : ""}>${filled ? s[entry[j]] : ""}</button>`;
        }).join("");

        const dis = myTurn ? "" : "disabled";
        const skipDis = !myTurn || skips[me] <= 0 ? "disabled" : "";

        hintbarEl.hidden = !hintBar;
        hintbarEl.className = "wsc-hint" + (state.cheatReveal && phase === "playing" ? " wsc-hint-cheat" : "");
        hintbarEl.innerHTML = hintBar;
        bankEl.className = "wsc-bank" + (reveal ? " wsc-dim" : "");
        bankEl.innerHTML = bank;
        answerEl.className = "wsc-answer" + (shake ? " wsc-shake" : "");
        answerEl.innerHTML = slots;
        toastBox.className = "wsc-toast" + (toast.mood ? " wsc-" + toast.mood : "");
        toastBox.textContent = toast.msg;
        if (skipLabel) skipLabel.textContent = "Skip (" + skips[me] + ")";
        root.querySelectorAll('[data-act="del"],[data-act="clear"],[data-act="submit"]').forEach((b) => { b.disabled = dis === "disabled"; });
        root.querySelector('[data-act="skip"]').disabled = skipDis === "disabled";
        ui.setButton("cheats", { disabled: !vsBot });
        const activeOv = helpOpen ? "help"
            : cheatsOpen ? "cheats"
                : paused ? "pause"
                    : phase === "ready" ? "start"
                        : phase === "over" ? "over"
                            : null;
        ov.start.hidden = activeOv !== "start";
        ov.over.hidden = activeOv !== "over";
        ov.help.hidden = activeOv !== "help";
        ov.cheats.hidden = activeOv !== "cheats";
        ov.pause.hidden = activeOv !== "pause";
        if (!ov.start.hidden) {
          startInfo.innerHTML = online
            ? "<p>You are <b>P" + (me + 1) + "</b> this match. Seats and the opening turn are drawn at random; either player can press start.</p>"
            : "<p>A coin flip decides whether you or the bot moves first.</p>" +
              (bestScore() > 0 ? "<p>Best score: <b>" + bestScore() + "</b></p>" : "");
        }
        if (!ov.over.hidden) {
          const a = state.scores[0], b = state.scores[1];
          overTitle.textContent = a === b ? "It's a draw" : (a > b ? 0 : 1) === me ? "You win!" : vsBot ? "Bot wins" : state.names[a > b ? 0 : 1] + " wins";
          overInfo.innerHTML = "<p>" + state.names[0] + " <b>" + a + "</b> — <b>" + b + "</b> " + state.names[1] + ".<br/>" +
            "You solved " + state.solved[me] + " of " + (ROUNDS / 2) + " turns.</p>" +
            (state.cheated ? "<p>Cheats were used — best score was not saved.</p>" : !online && bestScore() > 0 ? "<p>Best score: <b>" + bestScore() + "</b></p>" : "");
        }
        if (!ov.cheats.hidden) {
          const cd = state.phase !== "playing" || paused;
          root.querySelectorAll("[data-cheat]").forEach((b) => {
            b.disabled = cd || (b.dataset.cheat === "solve" && state.turn !== me);
          });
          const fbtn = root.querySelector('[data-cheat="freeze"]');
          if (fbtn) {
            const em = fbtn.querySelector("em");
            if (em) em.textContent = state.frozen ? "ON" : "OFF";
            fbtn.classList.toggle("on", Boolean(state.frozen));
          }
        }
        syncHUD(me, turnLabel, botThinking);
        updateClock();
    }

    function updateClock() {
        const tEl = hud('[data-hud="time"]');
        const bEl = hud('[data-hud="bar"]');
        if (!tEl || !state) return;
        let ms = 0, label = "—";
        if (state.phase === "ready") ms = TIME_MS;
        else if (state.phase === "playing") ms = state.frozen ? state.frozenLeft : Math.max(0, state.deadline - now());
        if (state.phase === "ready" || state.phase === "playing") {
            label = Math.ceil(ms / 1000) + "s";
        }
        tEl.textContent = label;
        const low = state.phase === "playing" && ms <= 6000;
        tEl.classList.toggle("wsc-low", low);
        if (bEl) {
            bEl.style.width = (state.phase === "over" ? 0 : (ms / TIME_MS) * 100) + "%";
            bEl.classList.toggle("wsc-low", low);
        }
    }

    /* ---------- input: mouse + virtual buttons ---------- */
    function addLetter(ch) {
        if (!canEdit()) return;
        const { w, s } = cur();
        if (entry.length >= w.length) return;
        for (let i = 0; i < s.length; i++) {
            if (s[i] === ch && !entry.includes(i)) { entry.push(i); render(); return; }
        }
    }
    function submitGuess() {
        if (!canEdit()) return;
        const { w, s } = cur();
        if (entry.length < w.length) {
            localToast = { msg: "Use all the letters first.", mood: "bad" };
            shakeNow = true;
            render();
            return;
        }
        submitAction({ type: "guess", word: entry.map((i) => s[i]).join("") });
    }
    function restartGame() {
        helpOpen = false;
        cheatsOpen = false;
        paused = false;
        submitAction({ type: "restart" });
    }
    function handleClick(event) {
        const el = event.target;
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-cheats]")) { if (vsBot) { cheatsOpen = !cheatsOpen; render(); } return; }
        if (el.closest("[data-close]")) { cheatsOpen = false; render(); return; }
        if (el.closest("[data-pause]")) { if (state && state.phase === "playing") setPaused(!paused); return; }
        if (el.closest("[data-resume]")) { setPaused(false); return; }
        if (el.closest("[data-restart]")) { restartGame(); return; }
        const cheat = el.closest("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        const act = el.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "howto") { toggleHelp(true); return; }
            if (a === "cheats") { if (vsBot) { cheatsOpen = true; render(); } return; }
            if (a === "close") { cheatsOpen = false; render(); return; }
            if (a === "start") { submitAction({ type: "start" }); return; }
            if (a === "restart") { restartGame(); return; }
            if (a === "submit") { submitGuess(); return; }
            if (a === "skip") { submitAction({ type: "skip" }); return; }
            if (a === "del") { if (canEdit()) { entry.pop(); render(); } return; }
            if (a === "clear") { if (canEdit()) { entry = []; render(); } return; }
            return;
        }
        const tile = el.closest("[data-tile]");
        if (tile && canEdit()) {
            const i = Number(tile.dataset.tile);
            if (!entry.includes(i) && entry.length < cur().w.length) { entry.push(i); render(); }
            return;
        }
        const slot = el.closest("[data-slot]");
        if (slot && canEdit()) {
            const j = Number(slot.dataset.slot);
            if (j < entry.length) { entry.splice(j, 1); render(); }
            return;
        }
    }

    /* ---------- first-run help toggle ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }

    /* ---------- input: keyboard fisik (desktop) ---------- */
    function handleKey(e) {
        if (!root.isConnected || e.defaultPrevented) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.key === "Enter" || e.key === " ") && t && t.closest && t.closest("[data-gui-hud] button")) return;
        const code = e.code || "";

        /* Huruf adalah input game saat giliran sendiri; Shift (atau di luar
           kondisi mengetik) mengubah H/C/P/R menjadi shortcut HUD. */
        const typing = canEdit();
        const shortcut = () => e.shiftKey || !typing;

        /* Priority: help → cheats → pause → Escape → game actions */
        if ((code === "KeyH" && shortcut()) || e.key === "?") { e.preventDefault(); toggleHelp(); return; }
        if (code === "KeyC" && shortcut()) {
            e.preventDefault();
            if (vsBot && !helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            return;
        }
        if (code === "KeyP" && shortcut()) {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (state && state.phase === "playing") setPaused(!paused);
            return;
        }
        if (e.key === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) setPaused(false);
            else if (canEdit()) { entry = []; render(); }
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (code === "KeyR" && shortcut()) { e.preventDefault(); restartGame(); return; }
        if (!state) return;
        if (state.phase === "ready" && e.key === "Enter") { e.preventDefault(); submitAction({ type: "start" }); return; }
        if (state.phase === "over" && e.key === "Enter") { e.preventDefault(); restartGame(); return; }
        if (!canEdit()) return;
        if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); addLetter(e.key.toUpperCase()); return; }
        if (e.key === "Backspace") { e.preventDefault(); entry.pop(); render(); return; }
        if (e.key === "Enter") { e.preventDefault(); submitGuess(); return; }
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    const sub = (fn) => { const off = fn(); if (typeof off === "function") offs.push(off); };

    if (online) {
        sub(() => room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            resetGame(); // bikin state awal (seat acak) lalu publish
            sub(() => room.onAction((action) => applyAction(action, 1 - state.hostSeat)));
        } else {
            sub(() => room.onState((nextState) => { state = nextState; render(); }));
            room.sendAction({ type: "hello", name: playerName }).catch(console.warn);
            render(); // tampilan menunggu sampai state host tiba
        }
    } else {
        resetGame();
    }

    tick = setInterval(() => {
        if (!state || paused) return;
        updateClock();
        // Hanya host/AI yang menegakkan timeout (authoritative).
        if (isHost && state.phase === "playing" && !state.frozen && state.deadline && now() >= state.deadline) {
            applyAction({ type: "timeout" }, state.turn);
        }
    }, 250);

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            if (tick) { clearInterval(tick); tick = null; }
            offs.forEach((off) => { try { off(); } catch (e) { } });
            state = null;
            root.replaceChildren();
        },
    };
}
