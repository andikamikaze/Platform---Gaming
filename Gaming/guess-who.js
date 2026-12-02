/*
 * Guess Who — educational singleplayer game.
 * Deduce the hidden animal from progressive clues. Wrong guesses and extra
 * clues cost a life; solve all six animals before running out of lives.
 *
 * The entire static shell (HUD, info, controls, overlays) comes from the
 * shared UI kit in JS/game-ui.js. This module only supplies data and gameplay.
 */
import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "guess-who",
    name: "Guess Who",
    category: "educational",
    catLabel: "Educational",
    desc: "Singleplayer: read the clues and name the hidden animal - 3 lives only.",
    bg: ["#ddd6fe", "#8b5cf6"],
};

/* ---------- clue bank: name + 3 clues (easy -> dead giveaway) ---------- */
const DECK = [
    {
        name: "Elephant",
        clues: [
            "I am the largest animal on land.",
            "I drink with my long trunk.",
            "My big ears flap to keep me cool.",
        ],
    },
    {
        name: "Penguin",
        clues: [
            "I am a bird, but I cannot fly.",
            "My feathers look like a black-and-white tuxedo.",
            "I waddle across the ice of Antarctica.",
        ],
    },
    {
        name: "Giraffe",
        clues: [
            "I am the tallest animal in the world.",
            "My neck is long but has only 7 bones.",
            "I snack on leaves at the top of trees.",
        ],
    },
    {
        name: "Dolphin",
        clues: [
            "I live in the sea, yet I am not a fish.",
            "I am playful and love to surf the waves.",
            "I breathe air through a blowhole on my head.",
        ],
    },
    {
        name: "Bat",
        clues: [
            "I am the only mammal that can truly fly.",
            "I sleep hanging upside down.",
            "I find my way in the dark using echoes.",
        ],
    },
    {
        name: "Kangaroo",
        clues: [
            "I carry my baby in a pouch.",
            "I move by hopping, not walking.",
            "I come from Australia.",
        ],
    },
    {
        name: "Octopus",
        clues: [
            "I have eight arms and no bones.",
            "When scared, I shoot a cloud of ink.",
            "I can change color to hide.",
        ],
    },
    {
        name: "Cheetah",
        clues: [
            "I am the fastest runner on land.",
            "My golden coat is covered in spots.",
            "I sprint across the African savanna.",
        ],
    },
    {
        name: "Owl",
        clues: [
            "I hunt when the sun goes down.",
            "My head turns almost all the way around.",
            "My silent wings swoop on mice at night.",
        ],
    },
    {
        name: "Camel",
        clues: [
            "I store fat in my hump, not water.",
            "I can close my nostrils in a sandstorm.",
            "I am called the ship of the desert.",
        ],
    },
];
const ROUNDS = 6,
    LIVES = 3;

function shuffleFn(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
function pickRound(i, deck) {
    const target = deck[i];
    const others = shuffleFn(DECK.filter((d) => d.name !== target.name))
        .slice(0, 3)
        .map((d) => d.name);
    return {
        target: target,
        options: shuffleFn([target.name].concat(others)),
    };
}

export const TEST = { ROUNDS, LIVES, DECK, pickRound, shuffleFn };

export function mount(root, context = {}) {
    const { category = META.category, onExit = () => { } } = context;
    /* Singleplayer only: no mode switch, no room wiring and no AI/bot opponent. */

    /* ---------------- shell from the shared UI kit ---------------- */
    const ui = createGameShell(root, {
        prefix: "gw",
        category,
        hud: {
            values: { round: "0/" + ROUNDS, lives: String(LIVES) },
            hiddenChips: ["score", "time"],
        },
        info: [
            { key: "clue", label: "CLUE", value: "1/3" },
            { key: "status", label: "STATUS", value: "Ready" },
        ],
        controls: [
            { label: "More clues", icon: "lightbulb", attrs: ' data-act="more" data-more aria-label="Reveal the next clue" title="Reveal the next clue (M)"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const wrap = mk("div", { class: "gw-wrap" }, board);
                const tile = mk("div", { class: "gw-tile", "data-el": "tile" }, wrap);
                const svg = mk("svg", {
                    viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
                    "stroke-width": "1.8", "stroke-linecap": "round",
                    "stroke-linejoin": "round", "aria-hidden": "true",
                }, tile);
                mk("circle", { cx: 11, cy: 11, r: 7 }, svg);
                mk("path", { d: "M20 20l-4.2-4.2" }, svg);
                mk("path", { d: "M8.5 11h5M11 8.5v5" }, svg);
                return {
                    tile,
                    clues: mk("div", { class: "gw-clues", "data-el": "clues" }, wrap),
                    opts: mk("div", { class: "gw-opts", "data-el": "opts" }, wrap),
                    fb: mk("div", { class: "gw-feedback", "data-el": "fb", role: "status" }, wrap),
                };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Goal",
                        paragraphs: [
                            "Name the hidden animal from the clues it leaves behind. Guess Who is singleplayer — there is no opponent, AI or bot.",
                        ],
                    },
                    {
                        title: "Desktop",
                        items: [
                            'Click an animal name or press <span class="gui-kbd">1</span>-<span class="gui-kbd">4</span> to guess.',
                            'Press <span class="gui-kbd">M</span> or use <b>More clues</b> to reveal another hint.',
                            '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause &middot; <span class="gui-kbd">R</span> restart.',
                        ],
                    },
                    {
                        title: "Mobile",
                        items: [
                            "Tap a name to guess. Use More clues above the board and the HUD icons for help, cheats and pause.",
                        ],
                    },
                    {
                        title: "Rules",
                        items: [
                            "Each round shows one clue about a hidden animal and four possible names.",
                            "A wrong guess costs one life and unlocks another clue; you have " + LIVES + " lives.",
                            "Solve all " + ROUNDS + " animals before running out of lives to win.",
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Start game", primaryAction: "start",
            },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheats-close",
                cardActions: [
                    { key: "cheat", value: "clue", label: "Reveal all clues", hint: "ROUND" },
                    { key: "cheat", value: "answer", label: "Mark the right answer", hint: "ROUND" },
                    { key: "cheat", value: "skip", label: "Solve this animal", hint: "ROUND" },
                    { key: "cheat", value: "life", label: "Restore one life", hint: "SESSION" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            over: {
                title: '<span class="mgp-ov-title" data-ov="title" data-result>Game over</span>',
                body: '<p data-result-reason></p>',
                primary: "Play again", primaryAction: "start",
            },
        },
    });

    /* ---------------- refs ---------------- */
    const $ = (selector) => root.querySelector(selector);
    const { tile, clues, opts, fb } = ui;
    const moreBtn = $('[data-act="more"]'),
        pauseBtn = $('[data-ui-action="pause"]');
    const ovTitle = $("[data-result]"),
        ovReason = $("[data-result-reason]");
    const cheatBtns = {
        clue: $('[data-cheat="clue"]'),
        answer: $('[data-cheat="answer"]'),
        skip: $('[data-cheat="skip"]'),
        life: $('[data-cheat="life"]'),
    };
    /* HUD buttons from the kit use data-ui-action; gameplay uses data-act. */
    root.querySelectorAll("[data-ui-action]").forEach((button) => {
        button.dataset.act = button.dataset.uiAction;
    });

    /* ---------------- state ---------------- */
    let started = false,
        over = false,
        paused = false,
        helpOpen = true, // How to play is always shown first on entry
        cheatOpen = false;
    let deck = DECK.slice(0, ROUNDS),
        roundIdx = 0,
        solved = 0,
        lives = LIVES,
        clueCount = 1,
        lock = false;
    let cur = null;

    /* ---------------- timers (freezable) ---------------- */
    const timers = new Map();
    let timerSeq = 0;
    let wasFrozen = true;

    function armTimer(rec) {
        rec.startedAt = Date.now();
        rec.handle = setTimeout(() => {
            timers.delete(rec.id);
            rec.handle = 0;
            rec.fn();
        }, Math.max(0, rec.remaining));
    }
    function after(ms, fn) {
        const id = ++timerSeq;
        const rec = { id, fn, remaining: ms, startedAt: 0, handle: 0 };
        timers.set(id, rec);
        if (!frozen()) armTimer(rec);
    }
    function clearTimers() {
        for (const rec of timers.values()) if (rec.handle) clearTimeout(rec.handle);
        timers.clear();
    }
    function frozen() { return paused || helpOpen || cheatOpen; }
    /* Cheats panel freezes timers but must still allow its own buttons. */
    function inputLocked() { return paused || helpOpen; }
    function freezeTimers() {
        for (const rec of timers.values()) {
            if (!rec.handle) continue;
            clearTimeout(rec.handle);
            rec.handle = 0;
            rec.remaining = Math.max(0, rec.remaining - (Date.now() - rec.startedAt));
        }
    }
    function resumeTimers() {
        for (const rec of timers.values()) if (!rec.handle) armTimer(rec);
    }
    function syncFreeze() {
        const next = frozen();
        if (next === wasFrozen) return;
        wasFrozen = next;
        if (next) freezeTimers();
        else resumeTimers();
    }

    /* ---------------- UI sync ---------------- */
    function syncUI() {
        ui.setChip("round", String(solved) + "/" + ROUNDS);
        ui.setChip("lives", String(lives));
        ui.setChip("clue", String(clueCount) + "/3");
        ui.setChip("status", frozen() ? "Paused" : !started ? "Ready" : over ? "Over" : "Playing");
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
        });
        if (moreBtn) moreBtn.disabled = clueCount >= 3 || over || !started || frozen();
        const canCheat = started && !over && !inputLocked();
        for (const kind of Object.keys(cheatBtns)) {
            const btn = cheatBtns[kind];
            if (!btn) continue;
            btn.disabled = !canCheat
                || (kind === "clue" && clueCount >= 3)
                || ((kind === "answer" || kind === "skip") && (!cur || lock));
        }
        ui.overlay("over").hidden = !over || helpOpen || cheatOpen || paused;
        ui.overlay("cheat").hidden = !cheatOpen || helpOpen || paused;
        ui.overlay("pause").hidden = !paused || helpOpen || cheatOpen;
        ui.overlay("help").hidden = !helpOpen;
    }

    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        helpOpen = next;
        if (helpOpen) { cheatOpen = false; paused = false; }
        if (!helpOpen && !started) startGame();
        syncFreeze();
        syncUI();
    }
    function toggleCheats(on) {
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        syncUI();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatOpen = false; }
        syncFreeze();
        syncUI();
    }

    /* ---------------- board rendering ---------------- */
    function addClue(index, text) {
        const row = ui.mk("div", { class: "gw-clue" }, clues);
        ui.mk("span", { class: "gw-n", text: String(index + 1) }, row);
        ui.mk("span", { text }, row);
    }

    function startRound() {
        if (over) return;
        lock = false;
        cur = pickRound(roundIdx, deck);
        clueCount = 1;
        tile.classList.remove("solved");
        clues.replaceChildren();
        addClue(0, cur.target.clues[0]);
        fb.textContent = "";
        fb.className = "gw-feedback";
        opts.replaceChildren();
        cur.options.forEach((name, index) => {
            ui.mk("button", {
                type: "button", class: "gw-opt", text: name,
                "data-opt": String(index),
            }, opts);
        });
        syncUI();
    }

    function revealClue() {
        if (clueCount >= 3 || over || !started || inputLocked()) return;
        addClue(clueCount, cur.target.clues[clueCount]);
        clueCount++;
        syncUI();
    }

    function guess(index) {
        if (lock || over || !started || inputLocked() || !cur) return;
        lock = true;
        const chosen = cur.options[index];
        const buttons = Array.from(opts.children);
        buttons.forEach((button) => { button.disabled = true; });
        const good = chosen === cur.target.name;
        if (buttons[index]) buttons[index].classList.add(good ? "good" : "bad");
        if (good) {
            tile.classList.add("solved");
            solved++;
            fb.textContent = "It was a " + cur.target.name + "!";
            fb.className = "gw-feedback good";
            syncUI();
            if (solved >= ROUNDS) {
                after(900, win);
                return;
            }
            roundIdx++;
            after(1100, () => {
                if (started && !over) startRound();
            });
        } else {
            lives--;
            fb.textContent = "Not " + (/^[aeiou]/i.test(chosen) ? "an" : "a") + " " + chosen + "...";
            fb.className = "gw-feedback bad";
            if (lives <= 0) {
                syncUI();
                after(900, lose);
                return;
            }
            revealClue();
            syncUI();
            after(900, () => {
                if (over || !started) return;
                lock = false;
                buttons.forEach((button) => { button.disabled = false; });
                if (buttons[index]) buttons[index].classList.remove("bad");
                syncUI();
            });
        }
    }

    function win() {
        over = true;
        ovTitle.textContent = "Master detective!";
        ovTitle.className = "mgp-ov-title mgp-win";
        ovReason.textContent =
            "All " + ROUNDS + " animals unmasked with " + lives +
            (lives === 1 ? " life" : " lives") + " to spare.";
        syncUI();
    }
    function lose() {
        over = true;
        ovTitle.textContent = "Out of lives";
        ovTitle.className = "mgp-ov-title mgp-lose";
        ovReason.textContent =
            "The animal was a " + cur.target.name + ". You solved " +
            solved + " of " + ROUNDS + " - try again, detective.";
        syncUI();
    }

    /* ---------------- session flow ---------------- */
    function startGame() {
        clearTimers();
        deck = shuffleFn(DECK).slice(0, ROUNDS);
        roundIdx = 0;
        solved = 0;
        lives = LIVES;
        over = false;
        started = true;
        paused = false;
        helpOpen = false;
        cheatOpen = false;
        ovReason.textContent = "";
        syncFreeze();
        startRound();
    }

    function startFromOverlay() {
        if (over || !started) startGame();
        else if (helpOpen) toggleHelp(false);
    }

    function runCheat(kind) {
        if (!started || over || inputLocked() || !cur) return;
        if (kind === "clue") {
            while (clueCount < 3) revealClue();
        } else if (kind === "answer") {
            const index = cur.options.indexOf(cur.target.name);
            if (index >= 0 && opts.children[index]) opts.children[index].classList.add("good");
        } else if (kind === "skip") {
            const index = cur.options.indexOf(cur.target.name);
            if (index >= 0) guess(index);
        } else if (kind === "life") {
            lives = Math.min(LIVES + 2, lives + 1);
            syncUI();
        }
    }

    /* ---------------- events ---------------- */
    function handleClick(event) {
        const target = event.target;
        if (!target || !target.closest) return;
        if (target.closest("[data-exit]")) { onExit(); return; }
        if (target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (target.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (target.closest("[data-resume]")) { togglePause(false); return; }
        const opt = target.closest("[data-opt]");
        if (opt) { guess(Number(opt.dataset.opt)); return; }
        const cheat = target.closest("[data-cheat]");
        if (cheat) { runCheat(cheat.dataset.cheat); return; }
        const action = target.closest("[data-act]");
        if (!action) return;
        switch (action.dataset.act) {
            case "help": toggleHelp(); break;
            case "cheats": toggleCheats(); break;
            case "pause": togglePause(); break;
            case "more": revealClue(); break;
            case "restart": startGame(); break;
            case "start": startFromOverlay(); break;
            default: break;
        }
    }

    function onKey(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (event.key === "h" || event.key === "H") { toggleHelp(); return; }
        if (helpOpen) return;
        if (event.key === "c" || event.key === "C") { toggleCheats(); return; }
        if (cheatOpen) return;
        if (event.key === "p" || event.key === "P") { togglePause(); return; }
        if (paused) return;
        if (event.key === "r" || event.key === "R") { startGame(); return; }
        if (event.key >= "1" && event.key <= "4") guess(Number(event.key) - 1);
        else if (event.key === "m" || event.key === "M" || event.key === "?") revealClue();
        else if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!started || over) startGame();
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    /* First thing after launch: the How to play modal. */
    startRound();
    syncUI();

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            clearTimers();
        },
    };
}
