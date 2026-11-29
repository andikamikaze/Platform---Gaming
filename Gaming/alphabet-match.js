/* ==== games/alphabet-match.js ==== */
/*
 * Alphabet Match — turn-based letter ↔ picture matching.
 * Template module: export mount(root, context).
 * Register its metadata + module path in GAMES inside app.js.
 *
 * Modes:
 *   "ai"   → vs Bot. Random coin toss decides who goes first.
 *   "room" → 2 players. Host randomly assigns seats (P1/P2) at start.
 *
 * Rules: pick a letter, then its picture. Correct = +1 and go again.
 * Wrong = turn passes. Highest score after all fixed levels wins.
 * Levels are fixed (always solvable); only picture display order is
 * shuffled once by the host and stored in state so both clients agree.
 *
 * Controls: tap/click tiles (no virtual buttons on mobile).
 * Desktop: Tab / Arrow keys + Enter/Space, Esc = deselect,
 * C = cheat overlay, R = restart. Hover a picture to see its name.
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "alphabet-match",
    name: "Alphabet Match",
    category: "educational",
    catLabel: "Educational",
    desc: "Pair each letter with the picture whose word starts with it.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="15" height="15" rx="4"/><rect x="26" y="26" width="15" height="15" rx="4"/><path d="M14 14.5h1.5v-4M32.5 36.5h4M30 32.5l5 8"/><path d="M27 14l6 6m0-6l-6 6"/></svg>`,
    bg: ["#a7f3d0", "#10b981"],
};

/* ---------- static data: 26 letters, inline SVG only (no emoji) ---------- */
const ICONS = {
    apple: '<circle cx="24" cy="28" r="13"/><path d="M24 15c1-5 5-7 8-7-1 5-4 7-8 7z"/><path d="M24 15c-1-4-3-5-5-6"/>',
    ball: '<circle cx="24" cy="24" r="14"/><path d="M10 15c8 6 20 12 28 2M14 38c4-9 10-16 22-15M24 10v28"/>',
    cat: '<path d="M12 20l3-10 7 6M36 20l-3-10-7 6"/><circle cx="24" cy="27" r="12"/><circle cx="19" cy="26" r="1.6"/><circle cx="29" cy="26" r="1.6"/><path d="M22 31c1 1.4 3 1.4 4 0"/><path d="M24 29v3"/>',
    dog: '<path d="M12 14v14l6 8h12l6-8V14l-7 7H19z"/><circle cx="20" cy="25" r="1.6"/><circle cx="28" cy="25" r="1.6"/><path d="M24 30v3m-3 3c2 1.4 4 1.4 6 0"/>',
    egg: '<path d="M24 8c8 0 13 12 13 20a13 13 0 0 1-26 0c0-8 5-20 13-20z"/>',
    fish: '<path d="M8 24c6-8 14-11 22-8l8-6-2 9 2 9-8-6c-8 3-16 0-22-8z"/><circle cx="15" cy="22" r="1.4"/>',
    gift: '<rect x="10" y="20" width="28" height="18" rx="3"/><path d="M10 27h28M24 20v18"/><path d="M24 20c-8 0-10-8-5-9s5 9 5 9zm0 0c8 0 10-8 5-9s-5 9-5 9z"/>',
    hat: '<path d="M14 34c0-12 4-22 10-22s10 10 10 22"/><path d="M8 35h32"/>',
    icecream: '<path d="M16 18h16l-8 22z"/><path d="M16 18a8 8 0 0 1 16 0"/>',
    juice: '<path d="M15 14h18l-3 26H18z"/><path d="M17 22h14"/><path d="M30 8l4 4"/>',
    key: '<circle cx="17" cy="17" r="7"/><path d="M22 22l14 14m-5-1l4-4m-9 3l4-4"/>',
    lemon: '<ellipse cx="24" cy="24" rx="10" ry="14" transform="rotate(30 24 24)"/><path d="M36 12l3-3m0 6l3-1"/>',
    moon: '<path d="M30 8a14 14 0 1 0 10 24A16 16 0 0 1 30 8z"/>',
    nest: '<path d="M10 26c0 8 6 13 14 13s14-5 14-13c-4-3-9-5-14-5s-10 2-14 5z"/><path d="M14 27c6 2 14 2 20 0"/><circle cx="24" cy="20" r="4"/>',
    orange: '<circle cx="24" cy="24" r="13"/><path d="M24 11v-3"/><circle cx="24" cy="24" r="6"/>',
    pig: '<circle cx="24" cy="26" r="12"/><path d="M14 20l-5-4v8"/><path d="M34 20l5-4v8"/><ellipse cx="24" cy="28" rx="4" ry="3"/><circle cx="22.6" cy="28" r=".8"/><circle cx="25.4" cy="28" r=".8"/><circle cx="20" cy="23" r="1.2"/><circle cx="28" cy="23" r="1.2"/>',
    queen: '<path d="M12 34l-3-18 8 7 7-13 7 13 8-7-3 18z"/><path d="M12 34h24"/><circle cx="24" cy="12" r="2"/>',
    ring: '<circle cx="24" cy="28" r="10"/><path d="M20 12l4-4 4 4-4 6z"/>',
    sun: '<circle cx="24" cy="24" r="8"/><path d="M24 8v5m0 22v5M8 24h5m22 0h5M12 12l3.5 3.5m17 17l3.5 3.5m0-24l-3.5 3.5m-17 17L12 36"/>',
    tree: '<path d="M24 8l9 14h-5l8 13H12l8-13h-5z"/><path d="M24 35v6"/>',
    umbrella: '<path d="M8 24a16 16 0 0 1 32 0z"/><path d="M24 24v12a4 4 0 0 0 8 0"/>',
    violin: '<path d="M20 40l-4-4 4-4"/><path d="M20 32L34 10l4 4-16 22z"/><path d="M17 33c2 2 6 3 9 2"/>',
    water: '<path d="M24 8s10 12 10 19a10 10 0 0 1-20 0C14 20 24 8 24 8z"/><path d="M19 27a5 5 0 0 0 4 6"/>',
    xylophone: '<rect x="8" y="10" width="7" height="26" rx="2"/><rect x="17" y="12" width="7" height="22" rx="2"/><rect x="26" y="14" width="7" height="18" rx="2"/><rect x="35" y="16" width="7" height="14" rx="2"/><path d="M12 43l22-9"/><circle cx="36" cy="33" r="2.5"/>',
    yoyo: '<circle cx="24" cy="30" r="11"/><circle cx="24" cy="30" r="3.5"/><path d="M24 19c0-7 5-9 11-11"/>',
    zebra: '<path d="M14 12c0-4 20-4 20 0v18l-4 8h-3l2-8h-10l2 8h-3l-4-8z"/><path d="M18 18h12M18 24h12"/>',
};
const WORDS = {
    A: "apple", B: "ball", C: "cat", D: "dog", E: "egg", F: "fish",
    G: "gift", H: "hat", I: "icecream", J: "juice", K: "key", L: "lemon",
    M: "moon", N: "nest", O: "orange", P: "pig", Q: "queen", R: "ring",
    S: "sun", T: "tree", U: "umbrella", V: "violin", W: "water",
    X: "xylophone", Y: "yoyo", Z: "zebra",
};
const LABEL = {
    apple: "Apple", ball: "Ball", cat: "Cat", dog: "Dog", egg: "Egg", fish: "Fish",
    gift: "Gift", hat: "Hat", icecream: "Ice cream", juice: "Juice", key: "Key",
    lemon: "Lemon", moon: "Moon", nest: "Nest", orange: "Orange", pig: "Pig",
    queen: "Queen", ring: "Ring", sun: "Sun", tree: "Tree", umbrella: "Umbrella",
    violin: "Violin", water: "Water", xylophone: "Xylophone", yoyo: "Yo-yo", zebra: "Zebra",
};
const LETTER_OF = Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [w, l]));

/* Fixed, always-solvable levels (no random level generator). */
const LEVELS = ["ABCDEF", "GHIJKL", "MNOPQR", "STUVWX", "YZ"];

const BOT_ACCURACY = 0.72; /* chance the bot picks the right picture */

function shuffle(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const levelLetters = (i) => LEVELS[i].split("");
const levelWords = (i) => levelLetters(i).map((l) => WORDS[l]);
const iconSvg = (w) =>
    '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ICONS[w] + "</svg>";

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* local-only UI flags (never published) */
    let destroyed = false;
    let botTimer = 0;
    let cheatsOpen = false;
    let reveal = false;
    let lastPulse = 0;
    let didFocus = false;
    let helpOpen = false, paused = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("alphabetMatchHelpSeen") === "1"; } catch (err) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("alphabetMatchHelpSeen", "1"); } catch (err) { /* storage blocked */ }
    }
    const unsubs = [];

    const $ = (s) => root.querySelector(s);
    const me = (playerName || "Player").trim() || "Player";

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function togglePause(on) {
        if (online && !room.isHost) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { clearTimeout(botTimer); botTimer = 0; }
        else scheduleBot();
        render();
    }

    /* Random seat assignment (multiplayer): host flips a coin once,
       stores it in state, both clients derive their seat from it. */
    function mySeat() {
        if (!online) return 0;
        if (!state) return 0;
        return room.isHost ? state.seats.host : state.seats.guest;
    }
    function seatNames() {
        if (!online) return [me, "Bot"];
        const n = ["Opponent", "Opponent"];
        n[mySeat()] = me;
        return n;
    }

    function initialState() {
        const seats = online
            ? (Math.random() < 0.5 ? { host: 0, guest: 1 } : { host: 1, guest: 0 })
            : { host: 0, guest: 1 };
        return {
            v: 1,
            seats,
            turn: Math.random() < 0.5 ? 0 : 1, /* random first turn (coin toss) */
            level: 0,
            order: shuffle(levelWords(0)), /* display order only, host-owned */
            matched: [],
            sel: null,
            scores: [0, 0],
            misses: [0, 0],
            phase: "play", /* play | over */
            pulse: { n: 0, kind: "", word: "", letter: "" },
            freeze: false, /* cheat: bot always misses */
        };
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "am",
      category: context.category || META.category,
      hud: { values: { round: 1, score: 0 }, hiddenChips: ["lives", "time"] },
      info: [
        { raw: '<span class="gui-chip game-status"><i class="game-status-dot"></i><span data-status aria-live="polite">Ready</span></span>' },
        { raw: '<span class="gui-chip" data-sub></span>' },
        { raw: '<span class="gui-chip" data-scores></span>' },
        { raw: '<span class="gui-chip" data-levelinfo></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "am-wrap" }, board);
          const tiles = mk("div", { class: "am-board", "data-tiles": "" }, wrap);
          return { tiles };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="overTitle"></span>',
          body: '<p data-el="overSub"></p>',
          primary: "Play again", primaryAction: "restart",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheats-close",
          toggles: [
            { key: "cheatact", value: "reveal", label: "Reveal picture names" },
            ...(online ? [] : [{ key: "cheatact", value: "freeze", label: "Bot always misses" }]),
          ],
          cardActions: [
            { key: "cheatact", value: "pair", label: "Match one pair (+1 you)" },
            { key: "cheatact", value: "clear", label: "Clear this level" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Pair every letter with the picture whose word starts with it.",
              "A correct match scores a point and you go again; a wrong one passes the turn.",
              "Highest score after all five levels wins.",
            ] },
            { title: "Desktop", items: [
              "Click a letter, then its picture. Hover a picture to see its name.",
              '<span class="gui-kbd">Tab</span> / arrows to move, <span class="gui-kbd">Enter</span> or <span class="gui-kbd">Space</span> to select, <span class="gui-kbd">Esc</span> to deselect.',
              '<span class="gui-kbd">C</span> cheats · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">H</span> help.',
            ] },
            { title: "Mobile", items: [
              "Tap a letter, then tap the matching picture.",
              "No virtual buttons are needed — the tiles are the controls.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = "cheat-" + b.dataset.cheatact; });
    const helpBtn = root.querySelector('[data-ui-action="help"]');
    if (helpBtn) helpBtn.dataset.help = "";
    const pauseBtn = root.querySelector('[data-ui-action="pause"]');
    if (pauseBtn) pauseBtn.dataset.pauseBtn = "";
    const restartBtn = root.querySelector('[data-ui-action="restart"]');
    if (restartBtn) restartBtn.dataset.restartBtn = "";
    const tilesEl = root.querySelector("[data-tiles]");
    const ov = {
      over: root.querySelector('[data-ov="over"]'),
      cheat: root.querySelector('[data-ov="cheat"]'),
      pause: root.querySelector('[data-ov="pause"]'),
      help: root.querySelector('[data-ov="help"]'),
    };
    const overTitleEl = root.querySelector('[data-el="overTitle"]');
    const overSubEl = root.querySelector('[data-el="overSub"]');

    /* ---------------- render ---------------- */
    function statusText() {
        if (!state) return "Connecting…";
        const names = seatNames();
        if (state.phase === "over") {
            const [a, b] = state.scores;
            if (a === b) return "Draw";
            const w = a > b ? 0 : 1;
            return w === mySeat() ? "You win" : names[w] + " wins";
        }
        if (state.turn === mySeat()) {
            return state.sel
                ? "Your turn — find the picture for \u201C" + state.sel + "\u201D"
                : "Your turn — pick a letter";
        }
        return online ? names[state.turn] + " is choosing…" : "Bot is thinking…";
    }

    function render() {
        const sub = $("[data-sub]");
        const status = $("[data-status]");
        const scoresEl = $("[data-scores]"), levelInfoEl = $("[data-levelinfo]");
        if (!tilesEl) return;

        status.textContent = statusText();
        ui.setChip("round", state ? state.level + 1 : 1);
        ui.setChip("score", state ? state.scores[mySeat()] : 0);
        const outerRestart = root.querySelector('[data-ui-action="restart"]');
        if (outerRestart) outerRestart.disabled = online && !room.isHost;
        if (pauseBtn) {
            pauseBtn.disabled = online && !room.isHost;
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: want });
                pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
                pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
            }
        }

        if (!state) {
            sub.textContent = "Waiting for the host to start…";
            if (scoresEl) scoresEl.innerHTML = "";
            if (levelInfoEl) levelInfoEl.innerHTML = "";
            tilesEl.innerHTML = '<div class="am-waiting">Waiting for host…</div>';
            ov.over.hidden = true; ov.cheat.hidden = true; ov.pause.hidden = true; ov.help.hidden = !helpOpen;
            return;
        }

        const letters = levelLetters(state.level);
        const matched = new Set(state.matched);
        const names = seatNames();
        const seat = mySeat();
        const myTurn = state.phase === "play" && state.turn === seat;
        const fresh = state.pulse.n !== lastPulse;
        lastPulse = state.pulse.n;

        sub.textContent = state.phase === "over"
            ? "All 26 letters matched."
            : "Level " + (state.level + 1) + " of " + LEVELS.length + " · " + letters.join(" ");

        /* keep keyboard focus across re-renders */
        const ae = document.activeElement;
        const keepKey = ae && root.contains(ae) && ae.dataset ? ae.dataset.key : null;

        const scoresHtml =
            '<div class="am-scores">' +
            [0, 1].map((s) =>
                '<div class="am-score' + (state.phase === "play" && state.turn === s ? " on" : "") + '">' +
                '<span class="am-who">P' + (s + 1) + " · " + names[s] + (s === seat ? " (You)" : "") + "</span>" +
                "<b>" + state.scores[s] + "</b>" +
                '<span class="am-mini">' + state.misses[s] + " miss" + (state.misses[s] === 1 ? "" : "es") + "</span></div>"
            ).join("") + "</div>";

        if (scoresEl) scoresEl.innerHTML = scoresHtml;
        if (levelInfoEl) levelInfoEl.innerHTML = "<span>Level " + (state.level + 1) + "/" + LEVELS.length + "</span><b>" +
            state.matched.length + "/" + letters.length + "</b><span>pairs</span>";

        const lettersHtml = letters.map((L, i) => {
            const done = matched.has(WORDS[L]);
            const sel = state.sel === L && !done;
            const pop = fresh && state.pulse.kind === "match" && state.pulse.letter === L;
            return '<button type="button" class="am-tile' + (done ? " done" : "") + (sel ? " sel" : "") + (pop ? " pop" : "") +
                '" data-act="letter" data-letter="' + L + '" data-key="l' + i + '" data-col="0" data-row="' + i +
                '" aria-label="Letter ' + L + '"' + (done ? " disabled" : "") + ">" +
                '<span class="am-big">' + L + '</span><span class="am-sub">' + (done ? LABEL[WORDS[L]] : "") + "</span></button>";
        }).join("");

        const picsHtml = state.order.map((w, i) => {
            const done = matched.has(w);
            const err = fresh && state.pulse.kind === "miss" && state.pulse.word === w;
            const pop = fresh && state.pulse.kind === "match" && state.pulse.word === w;
            return '<button type="button" class="am-tile' + (done ? " done" : "") + (err ? " err" : "") + (pop ? " pop" : "") +
                '" data-act="pic" data-word="' + w + '" data-key="p' + i + '" data-col="1" data-row="' + i +
                '" title="' + LABEL[w] + '" aria-label="' + LABEL[w] + '"' + (done ? " disabled" : "") + ">" +
                iconSvg(w) + '<span class="am-name">' + LABEL[w] + "</span></button>";
        }).join("");

        tilesEl.className = "am-board" + (myTurn ? "" : " wait") + (reveal ? " reveal" : "");
        tilesEl.innerHTML = '<div class="am-col">' + lettersHtml + "</div>" + '<div class="am-col">' + picsHtml + "</div>";

        /* overlays (kit-generated, siblings of the board content) */
        const overVisible = state.phase === "over" && !helpOpen && !paused;
        ov.over.hidden = !overVisible;
        if (overVisible) {
            const [a, b] = state.scores;
            overTitleEl.textContent = a === b ? "It’s a draw" : (a > b ? 0 : 1) === seat ? "You win!" : names[a > b ? 0 : 1] + " wins";
            overSubEl.textContent = "Final score " + a + "–" + b + " · Misses " + state.misses[0] + "–" + state.misses[1] +
                (online && !room.isHost ? " · Only the host can restart." : "");
            const rb = ov.over.querySelector('[data-ui-action="restart"]');
            if (rb) rb.disabled = online && !room.isHost;
        }
        const cheatVisible = cheatsOpen && !helpOpen && !paused;
        ov.cheat.hidden = !cheatVisible;
        if (cheatVisible) {
            const over = state.phase === "over";
            const setToggle = (value, on) => {
                const b = root.querySelector('[data-cheatact="' + value + '"]');
                if (!b) return;
                b.classList.toggle("on", on);
                b.setAttribute("aria-pressed", String(on));
                const em = b.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
            };
            setToggle("reveal", reveal);
            setToggle("freeze", Boolean(state.freeze));
            const pair = root.querySelector('[data-cheatact="pair"]');
            const clear = root.querySelector('[data-cheatact="clear"]');
            if (pair) pair.disabled = over;
            if (clear) clear.disabled = over;
        }
        ov.help.hidden = !helpOpen;
        ov.pause.hidden = !paused;

        /* restore / initial focus for keyboard users */
        const focusEl = (key) => {
            const el = key && root.querySelector('[data-key="' + key + '"]');
            if (el && !el.disabled) { el.focus({ preventScroll: true }); return true; }
            return false;
        };
        if (!focusEl(keepKey)) {
            const first = root.querySelector('.am-tile[data-col="0"]:not(:disabled)');
            const active = document.activeElement;
            if (first && (!didFocus ? active === document.body || root.contains(active) : keepKey)) {
                first.focus({ preventScroll: true });
            }
        }
        didFocus = true;
    }

    function publish() {
        render();
        /* Only the host writes canonical state to Firebase. */
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        scheduleBot();
    }

    /* ---------------- game logic (host-authoritative) ---------------- */
    function maybeAdvance() {
        const letters = levelLetters(state.level);
        if (state.matched.length < letters.length) return;
        if (state.level < LEVELS.length - 1) {
            state.level++;
            state.order = shuffle(levelWords(state.level));
            state.matched = [];
            state.sel = null;
        } else {
            state.phase = "over";
            state.sel = null;
        }
    }

    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        const t = action.type;

        if (t === "restart") {
            if (online && actor !== state.seats.host) return; /* host only */
            cheatsOpen = false;
            state = initialState(); /* new coin toss + new seats */
            publish();
            return;
        }
        if (t === "cheat-freeze") {
            if (online) return; /* bot cheat is AI-mode only */
            state.freeze = !state.freeze;
            publish();
            return;
        }
        if (state.phase !== "play") return;

        if (t === "cheat-pair" || t === "cheat-clear") {
            if (!online && actor !== 0) return; /* humans only */
            const remaining = levelLetters(state.level).filter((L) => !state.matched.includes(WORDS[L]));
            if (!remaining.length) return;
            const take = t === "cheat-pair" ? remaining.slice(0, 1) : remaining;
            for (const L of take) { state.matched.push(WORDS[L]); state.scores[actor]++; }
            const last = take[take.length - 1];
            state.sel = null;
            state.pulse = { n: state.pulse.n + 1, kind: "match", word: WORDS[last], letter: last };
            maybeAdvance();
            publish();
            return;
        }

        if (actor !== state.turn) return; /* validate: only the player on turn */

        if (t === "clear") {
            state.sel = null;
            publish();
            return;
        }
        if (t === "pick-letter") {
            const L = action.letter;
            if (!levelLetters(state.level).includes(L) || state.matched.includes(WORDS[L])) return;
            state.sel = state.sel === L ? null : L; /* tap again to deselect */
            publish();
            return;
        }
        if (t === "pick-pic") {
            const w = action.word;
            if (!state.sel || !state.order.includes(w) || state.matched.includes(w)) return;
            if (LETTER_OF[w] === state.sel) {
                state.matched.push(w);
                state.scores[actor]++;
                state.pulse = { n: state.pulse.n + 1, kind: "match", word: w, letter: state.sel };
                state.sel = null;
                maybeAdvance(); /* correct match = go again */
            } else {
                state.misses[actor]++;
                state.pulse = { n: state.pulse.n + 1, kind: "miss", word: w, letter: state.sel };
                state.sel = null;
                state.turn = 1 - state.turn; /* wrong = turn passes */
            }
            publish();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------------- bot (AI mode only) ---------------- */
    function scheduleBot() {
        clearTimeout(botTimer);
        if (online || destroyed || paused || !state) return;
        if (state.phase !== "play" || state.turn !== 1) return;
        botTimer = setTimeout(botStep, 650 + Math.random() * 450);
    }
    function botStep() {
        if (destroyed || !state || state.phase !== "play" || state.turn !== 1) return;
        const remaining = levelLetters(state.level).filter((L) => !state.matched.includes(WORDS[L]));
        if (!remaining.length) return;
        if (!state.sel) {
            applyAction({ type: "pick-letter", letter: pick(remaining) }, 1);
            return;
        }
        const correct = WORDS[state.sel];
        const wrong = state.order.filter((w) => w !== correct && !state.matched.includes(w));
        const useCorrect = !state.freeze && (wrong.length === 0 || Math.random() < BOT_ACCURACY);
        applyAction({ type: "pick-pic", word: useCorrect ? correct : pick(wrong) }, 1);
    }

    /* ---------------- input: mouse / touch (no virtual buttons) ---------------- */
    function handleClick(event) {
        if (event.target.closest && event.target.closest("[data-help]")) { toggleHelp(); return; }
        const el = event.target.closest ? event.target.closest("[data-exit],[data-act]") : null;
        if (!el || el.disabled) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        switch (el.dataset.act) {
            case "restart": submitAction({ type: "restart" }); break;
            case "cheats": cheatsOpen = !cheatsOpen; render(); break;
            case "cheats-close": cheatsOpen = false; render(); break;
            case "help-close": toggleHelp(false); break;
            case "pause": togglePause(); break;
            case "resume": togglePause(false); break;
            case "cheat-reveal": reveal = !reveal; render(); break;
            case "cheat-pair": submitAction({ type: "cheat-pair" }); break;
            case "cheat-clear": submitAction({ type: "cheat-clear" }); break;
            case "cheat-freeze": submitAction({ type: "cheat-freeze" }); break;
            case "letter": submitAction({ type: "pick-letter", letter: el.dataset.letter }); break;
            case "pic": submitAction({ type: "pick-pic", word: el.dataset.word }); break;
        }
    }

    /* ---------------- input: keyboard (desktop) ---------------- */
    function focusTile(col, row) {
        const el = root.querySelector('[data-key="' + (col === 0 ? "l" : "p") + row + '"]');
        if (el && !el.disabled) { el.focus({ preventScroll: true }); return true; }
        return false;
    }
    function handleKey(event) {
        if (destroyed || !state) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;

        if (helpOpen) {
            if (event.key === "Escape" || event.key === "h" || event.key === "H" || event.key === "Enter") toggleHelp(false);
            return;
        }
        if (paused) {
            if (event.key === "p" || event.key === "P" || event.key === "Escape" || event.key === "Enter") togglePause(false);
            return;
        }

        if (event.key === "Escape") {
            if (cheatsOpen) { cheatsOpen = false; render(); event.preventDefault(); }
            else if (state.sel && state.turn === mySeat()) submitAction({ type: "clear" });
            return;
        }
        const inRoot = root.contains(document.activeElement);
        if ((event.key === "h" || event.key === "H") && inRoot) { toggleHelp(); event.preventDefault(); return; }
        if ((event.key === "p" || event.key === "P") && inRoot) { togglePause(); event.preventDefault(); return; }
        if ((event.key === "c" || event.key === "C") && (inRoot || cheatsOpen)) {
            cheatsOpen = !cheatsOpen; render(); event.preventDefault(); return;
        }
        if ((event.key === "r" || event.key === "R") && inRoot) {
            if (!online || room.isHost) submitAction({ type: "restart" });
            event.preventDefault(); return;
        }
        if (!inRoot) return;
        const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        const d = dirs[event.key];
        if (!d) return; /* Enter/Space activate focused buttons natively */
        event.preventDefault();
        const cur = document.activeElement.closest ? document.activeElement.closest(".am-tile") : null;
        if (!cur) { focusTile(0, 0); return; }
        const col = Math.min(1, Math.max(0, +cur.dataset.col + d[0]));
        const rows = col === 0 ? levelLetters(state.level).length : state.order.length;
        let row = (+cur.dataset.row + d[1] + rows) % rows;
        for (let i = 0; i < rows; i++) {           /* skip locked tiles */
            if (focusTile(col, row)) return;
            row = (row + (d[1] || 1) + rows) % rows;
        }
        for (let i = 0; i < rows; i++) {           /* fall back to other column */
            if (focusTile(1 - col, i)) return;
        }
    }

    /* ---------------- wiring ---------------- */
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    if (online) {
        unsubs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = initialState();
            publish();
            /* remote actions always come from the guest's assigned seat */
            unsubs.push(room.onAction((action) => applyAction(action, state ? state.seats.guest : 1)));
        } else {
            unsubs.push(room.onState((nextState) => { if (nextState) { state = nextState; render(); } }));
        }
    } else {
        state = initialState();
        publish(); /* renders + schedules the bot if it won the coin toss */
    }

    return {
        destroy() {
            destroyed = true;
            clearTimeout(botTimer);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            for (const u of unsubs) if (typeof u === "function") u();
            root.replaceChildren();
        },
    };
}