/*
 * Guess Who — educational singleplayer game.
 * Deduce the hidden animal from progressive clues. Wrong guesses and extra
 * clues cost a life; solve all six animals before running out of lives.
 *
 * The entire static shell (HUD, info, controls, overlays) comes from the
 * shared UI kit in JS/game-ui.js. This module only supplies data and gameplay.
 */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- guess-who (.gw-) ---- */
.game-app.gw{color:var(--gui-ink)}
.game-app.gw.game-fill>.gw-board[data-board]{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;flex:1 1 auto;min-height:0;aspect-ratio:auto;padding:72px 14px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:auto}
.game-app.gw.game-fill>.gw-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);overflow:hidden}
.game-app.gw [data-board] .gui-board-top{z-index:3}
.game-app.gw [data-board] .gui-ov{z-index:4}
.gw-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:100%;max-width:540px;min-width:0;margin:auto}
.gw-tile{flex:none;display:grid;place-items:center;width:120px;height:120px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface);color:var(--gui-accent);transition:border-color .16s,background .16s,color .16s}
.gw-tile svg{width:64px;height:64px}
.gw-tile.solved{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 16%,var(--gui-surface));color:var(--gui-green)}
.gw-clues{display:flex;flex-direction:column;gap:8px;width:100%;max-width:460px;min-height:96px}
.gw-clue{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font-size:14.5px;line-height:1.45;animation:gwIn .18s ease-out}
.gw-clue .gw-n{flex:0 0 22px;height:22px;display:grid;place-items:center;margin-top:1px;border-radius:999px;background:var(--gui-accent);color:var(--gui-on-primary);font-size:12px;font-weight:800}
.gw-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;justify-content:center;width:100%;max-width:460px}
.gw-opt{min-height:56px;padding:12px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 16.5px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:border-color .16s,background .16s}
.gw-opt:not(:disabled):hover{border-color:var(--gui-accent)}
.gw-opt.good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 22%,var(--gui-surface));color:var(--gui-green)}
.gw-opt.bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 22%,var(--gui-surface));color:var(--gui-red)}
.gw-opt:disabled{cursor:default;opacity:.9}
.gw-feedback{min-height:24px;color:var(--gui-ink);font:800 14px/1.4 ui-sans-serif,system-ui,sans-serif;text-align:center}
.gw-feedback.good{color:var(--gui-green)}
.gw-feedback.bad{color:var(--gui-red)}
@media (max-width:640px){.game-app.gw.game-fill>.gw-board[data-board]{padding-top:64px}}
@keyframes gwIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.gw-clue{animation:none}}
`;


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
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"guess-who"), GAME_CSS);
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
                tile.innerHTML = iconSVG("search");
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
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"guess-who"));
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            clearTimers();
        },
    };
}
