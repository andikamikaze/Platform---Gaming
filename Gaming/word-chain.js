/* ==== GAME: word-chain.js ==== */

import { createGameShell } from "../JS/game-ui.js";

/*
  WORD CHAIN — turn-based word linking game.
  - Format template baru: export META + export mount(root, context).
  - Mode "ai"  : vs Bot (lokal, tanpa room).
  - Mode "room": 2 pemain, host-authoritative (hanya host menulis state).
  - Level acak DIJAMIN punya solusi 8 kata (DFS saat generate).
  - Giliran & posisi pemain diacak (coin toss + seat shuffle).
*/

export const META = {
    id: "word-chain", // harus sama dengan nama file (tanpa .js)
    name: "Word Chain",
    category: "words",
    catLabel: "Word",
    desc: "Take turns linking words head-to-tail. Complete the 8-word chain and outscore your rival.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="17" width="12" height="15" rx="3"/><rect x="32" y="17" width="12" height="15" rx="3"/><path d="M16 24.5h3.4"/><circle cx="23" cy="24.5" r="2.1"/><circle cx="28.6" cy="24.5" r="2.1"/><path d="M31.9 24.5h.1"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
    bestKey: "wordChainBest",
};

/* ================= pure logic (module scope, dibagikan antar instance) ================= */

const CHAIN_TARGET = 8;   // total kata dalam rantai (termasuk kata awal)
const TURN_MS = 20000;    // waktu per giliran (menggantikan timer global 60s)
const SKIPS = 2;          // skip per pemain per ronde
const MIN_LEN = 3;
const MAX_LEN = 12;

const STARTS = ["APPLE", "TIGER", "MUSIC", "BREAD", "LEMON", "OCEAN", "SUGAR", "NIGHT"];

const DICT = ["ABLE", "ACORN", "ACTOR", "ADAPT", "AFTER", "AGENT", "ANGEL", "ANKLE", "APPLE", "APRON", "ARENA", "ARGUE", "ARISE", "ARMOR", "AROMA", "ARRAY", "ARROW", "ATLAS", "AUDIO", "AVOID", "AWAKE", "AWARD", "BADGE", "BAKER", "BANANA", "BANJO", "BARGE", "BEACH", "BENCH", "BERRY", "BLAZE", "BLISS", "BOARD", "BONUS", "BRAVE", "BREAD", "BRICK", "BROOM", "BUDGE", "BUNCH", "CABIN", "CABLE", "CACTUS", "CANDLE", "CANOE", "CARGO", "CAROL", "CHAIR", "CHALK", "CHARM", "CHESS", "CHIME", "CLOUD", "CLOVER", "COMET", "CORAL", "CRANE", "CRISP", "CRUST", "CUPID", "DAIRY", "DAISY", "DANCE", "DAWN", "DECAY", "DECOR", "DELTA", "DENSE", "DIARY", "DIGIT", "DINNER", "DODGE", "DONOR", "DOUGH", "EAGER", "EAGLE", "EARTH", "ECHO", "EDGE", "ELBOW", "ELDER", "EMPTY", "ENEMY", "ENJOY", "EQUAL", "ERUPT", "ESSAY", "EVENT", "EXTRA", "FABLE", "FAIRY", "FEAST", "FENCE", "FERRY", "FETCH", "FIBER", "FLAME", "FLEET", "FLINT", "FLOAT", "FLOUR", "FLUTE", "FOCUS", "FORGE", "FROST", "FUDGE", "FUNGI", "GARLIC", "GENTLE", "GIANT", "GLASS", "GLOBE", "GRAIN", "GRAPE", "GRAVE", "GRAVY", "GREED", "GRILL", "GROVE", "GROWL", "GUEST", "HALO", "HATCH", "HAVEN", "HAZEL", "HELM", "HINGE", "HONOR", "HORDE", "HOUSE", "HUMID", "HURRY", "ICED", "IDEA", "IDLE", "IGLOO", "IMAGE", "INDEX", "INPUT", "IRIS", "IRON", "IVORY", "JELLY", "JEWEL", "JOLLY", "JUDGE", "JUICE", "JUMBO", "KAYAK", "KETTLE", "KIOSK", "KNEEL", "KNIFE", "KOALA", "LABEL", "LADDER", "LAGOON", "LATTE", "LAUGH", "LAYER", "LEDGE", "LEMON", "LIGHT", "LILAC", "LINEN", "LODGE", "LOGIC", "LOYAL", "LUNCH", "LYRIC", "MANGO", "MAPLE", "MARSH", "MEDAL", "MELON", "MERCY", "MERGE", "MINOR", "MODEL", "MOIST", "MOTEL", "MOUNT", "MOUSE", "MUSIC", "MUSTY", "NAPKIN", "NICHE", "NIGHT", "NOBLE", "NOISE", "NORTH", "NUDGE", "NUMBER", "OASIS", "OBEY", "OCEAN", "OFFER", "OLIVE", "ONION", "ORBIT", "ORGAN", "OTTER", "OUNCE", "OVAL", "OVEN", "OWNER", "PANDA", "PANIC", "PAPER", "PARKA", "PARTY", "PASTA", "PATCH", "PEARL", "PEDAL", "PIANO", "PITCH", "PIVOT", "PIXEL", "PLAZA", "PLUCK", "POUCH", "POUND", "PRIZE", "PULSE", "PUPIL", "PUNCH", "QUAIL", "QUEST", "QUICK", "QUIET", "QUOTA", "QUOTE", "RABBIT", "RADAR", "RALLY", "RANCH", "RAPID", "RATIO", "RAVEN", "REACT", "REBEL", "REIGN", "RELAX", "RELAY", "REPLY", "RHYME", "RIDER", "RIFLE", "RINSE", "ROBIN", "ROBOT", "RODEO", "ROUND", "RUGBY", "RULER", "RUMOR", "SADDLE", "SALSA", "SAUCE", "SCARF", "SCENE", "SCOUT", "SEDAN", "SHACK", "SHELF", "SHINE", "SHRUB", "SIEGE", "SIREN", "SKATE", "SKIRT", "SLICE", "SLOPE", "SMASH", "SNACK", "SNAIL", "SOLAR", "SPARK", "SPICE", "SPIKE", "SPOON", "SQUAD", "STAGE", "STEAM", "STOVE", "SUGAR", "SUITE", "SWAMP", "SWORD", "SYRUP", "TABLE", "TANGO", "TEACH", "TEMPO", "TENOR", "THEFT", "THORN", "TIARA", "TIGER", "TIMBER", "TOAST", "TOKEN", "TOMATO", "TORCH", "TOTAL", "TOWEL", "TOXIC", "TRACK", "TRAIL", "TRIBE", "TRUCE", "TRUCK", "TRUST", "TRUTH", "TULIP", "TUNIC", "TURBO", "TUTOR", "TWIST", "UDDER", "ULCER", "UNCLE", "UNDER", "UNITE", "URBAN", "USUAL", "UTTER", "VAGUE", "VALVE", "VAPOR", "VENOM", "VERSE", "VIGOR", "VIRUS", "VISIT", "VODKA", "VOTER", "VOWEL", "WAFER", "WAGON", "WALTZ", "WATCH", "WATER", "WHISK", "WIDOW", "WINDOW", "WISDOM", "WOMAN", "WORTH", "YACHT", "YIELD", "YOUNG", "YOUTH", "XENON", "XYLEM", "ZEBRA", "ZONE", "ZOOM"];

const DICT_SET = new Set(DICT);
const BY_FIRST = {};
for (const w of DICT) {
    const k = w.charAt(0);
    (BY_FIRST[k] = BY_FIRST[k] || []).push(w);
}

const lastLetter = (w) => w.charAt(w.length - 1);
const linkOk = (prev, next) => lastLetter(prev) === next.charAt(0);
const sanitize = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, MAX_LEN);
const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 16);
const randOf = (a) => a[Math.floor(Math.random() * a.length)];

function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

/* kandidat kata valid untuk lanjutan rantai (belum dipakai, huruf nyambung) */
function candidates(chain) {
    if (!chain.length) return [];
    const used = new Set(chain);
    const list = BY_FIRST[lastLetter(chain[chain.length - 1])] || [];
    return list.filter((w) => !used.has(w));
}

function canPlay(chain, word) {
    if (!word || word.length < MIN_LEN) return { ok: false, reason: "short" };
    const prev = chain[chain.length - 1];
    if (prev && !linkOk(prev, word)) return { ok: false, reason: "link" };
    if (!DICT_SET.has(word)) return { ok: false, reason: "dict" };
    if (chain.indexOf(word) >= 0) return { ok: false, reason: "used" };
    return { ok: true, reason: "" };
}

function missText(chain, word, reason) {
    if (reason === "short") return '"' + word + '" needs at least ' + MIN_LEN + " letters.";
    if (reason === "link") return '"' + word + '" must start with "' + lastLetter(chain[chain.length - 1]) + '".';
    if (reason === "dict") return '"' + word + '" is not in the word list.';
    return '"' + word + '" is already in the chain.';
}

/* DFS dengan budget node: cari rantai penuh dari kata awal (generator level) */
function findPath(start, target) {
    const path = [start];
    const used = new Set(path);
    let budget = 20000;
    const dfs = () => {
        if (path.length >= target) return true;
        if (budget-- <= 0) return false;
        const opts = shuffle((BY_FIRST[lastLetter(path[path.length - 1])] || []).filter((w) => !used.has(w)));
        for (const w of opts) {
            used.add(w); path.push(w);
            if (dfs()) return true;
            path.pop(); used.delete(w);
            if (budget <= 0) return false;
        }
        return false;
    };
    return dfs() ? path : null;
}

/* apakah rantai saat ini masih bisa diselesaikan sampai target? (hint & bot) */
function canFinish(chain, target) {
    target = target || CHAIN_TARGET;
    if (chain.length >= target) return true;
    const path = chain.slice();
    const used = new Set(path);
    let budget = 4000;
    const dfs = () => {
        if (path.length >= target) return true;
        if (budget-- <= 0) return false;
        const opts = (BY_FIRST[lastLetter(path[path.length - 1])] || []).filter((w) => !used.has(w));
        for (const w of opts) {
            used.add(w); path.push(w);
            if (dfs()) return true;
            path.pop(); used.delete(w);
            if (budget <= 0) return false;
        }
        return false;
    };
    return dfs();
}

/* kata terbaik berikutnya: deterministik (alfabetis) + dijamin tidak menemui jalan buntu */
function bestNext(chain) {
    const cands = candidates(chain);
    if (!cands.length) return null;
    for (const w of cands) if (canFinish(chain.concat(w))) return w;
    return cands[0];
}

/* RANDOM LEVEL GENERATOR — hanya menerima kata awal yang terbukti punya solusi penuh */
function generateLevel() {
    const id = 1000 + Math.floor(Math.random() * 9000);
    for (const s of shuffle(STARTS)) if (findPath(s, CHAIN_TARGET)) return { id, start: s };
    for (const s of shuffle(DICT)) if (findPath(s, CHAIN_TARGET)) return { id, start: s };
    return { id, start: "APPLE" }; // fallback yang sudah terbukti solvable
}

/* hint progresif: salah 2x -> 2 huruf terbuka, salah 3x -> 3 huruf, dst. */
function hintFor(chain, misses) {
    const w = bestNext(chain);
    if (!w) return "No valid link exists from here.";
    const reveal = Math.max(1, Math.min(misses, w.length - 1));
    return "Hint: " + w.slice(0, reveal) + "\u2022".repeat(w.length - reveal) + "  (" + w.length + " letters)";
}

/* ================= mount ================= */

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* Ikon gameplay inline (bukan emoji): pemisah rantai & tombol backspace. */
    const CHEVRON = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 1.5l5 4.5-5 4.5"/></svg>';
    const BACK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9L3 12l6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';

    /* Posisi pemain TIDAK fixed: di room, host mengacak seat (state.seats),
       lalu tiap client menurunkan indeksnya sendiri dari state. */
    function myIndex() {
        if (!online) return 0;
        if (!state || !state.seats) return room.isHost ? 0 : 1;
        return room.isHost ? state.seats.host : state.seats.guest;
    }

    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    let kbOpen = coarse;          // keyboard virtual otomatis aktif di perangkat sentuh
    let helpOpen = false, cheatsOpen = false, paused = false;
    let frozenAt = 0;             // penanda waktu saat panel lokal membekukan giliran
    let reveal = null;            // cheat reveal lokal: { round, len, word }
    let hintCache = { key: "", text: "" };
    let prevYourTurn = false;
    let botTimer = null, botToken = "";
    let best = 0;
    try { best = parseInt(localStorage.getItem(META.bestKey), 10) || 0; } catch (e) { /* abaikan */ }

    /* ---------- internal How to play (first run only) ---------- */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("wordChainHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("wordChainHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wc",
      category: context.category || META.category,
      hud: { keys: { score: "progress" }, hiddenChips: ["time"] },
      info: [
        { raw: '<span class="gui-chip"><i class="wc-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip wc-chip" data-pchip="0"><i class="wc-dot" data-pdot="0"></i><b data-pname="0">Player 1</b><em class="wc-tag" data-ptag="0"></em><b data-pscore="0">0</b><span class="wc-sub" data-pskips="0">2 skips</span></span>' },
        { raw: '<span class="gui-chip wc-chip" data-pchip="1"><i class="wc-dot" data-pdot="1"></i><b data-pname="1">Player 2</b><em class="wc-tag" data-ptag="1"></em><b data-pscore="1">0</b><span class="wc-sub" data-pskips="1">2 skips</span></span>' },
        { raw: '<span class="gui-chip wc-clock" data-clock><span class="wc-track"><i data-bar></i></span><b data-time>20s</b></span>' },
      ],
      controls: [
        { label: "Keys", icon: "keyboard", attrs: ' data-act="kb" aria-label="Toggle on-screen keys" title="Toggle on-screen keys" aria-pressed="false"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wc-play" }, board);
          mk("div", { class: "wc-chain", "data-chain": "" }, play);
          mk("span", { class: "wc-next", "data-next": "", hidden: "" }, play);
          const form = mk("div", { class: "wc-form" }, play);
          mk("input", { class: "wc-in", "data-in": "", maxlength: "12", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "Type a word", "aria-label": "Next word" }, form);
          mk("button", { class: "wc-btn wc-primary", type: "button", "data-act": "add", text: "Add" }, form);
          mk("button", { class: "wc-btn", type: "button", "data-act": "skip", text: "Skip (2)" }, form);
          mk("div", { class: "wc-msg", "data-msg": "", "aria-live": "polite" }, play);
          mk("div", { class: "wc-hint", "data-hint": "", hidden: "" }, play);
          const kbd = mk("div", { class: "wc-kb", "data-kb": "", hidden: "" }, play);
          ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].forEach((row, i) => {
            const r = mk("div", { class: "wc-kbrow" }, kbd);
            if (i === 2) {
              const back = mk("button", { type: "button", class: "wc-key wc-wide", "data-key": "back", "aria-label": "Backspace" }, r);
              back.innerHTML = BACK_ICON;
            }
            for (const ch of row) mk("button", { type: "button", class: "wc-key", "data-key": ch, text: ch }, r);
            if (i === 2) mk("button", { type: "button", class: "wc-key wc-wide wc-go", "data-key": "enter", text: "Add" }, r);
          });
          return {};
        },
      },
      overlays: {
        start: {
          title: "Word Chain",
          headExtra: '<span class="gui-note">LV <span data-startlevel>—</span></span>',
          body: '<p class="wc-ovsub">Take turns with your rival. Every word must start with the last letter of the previous one — APPLE leads to ECHO, then OLIVE, and so on.</p>' +
            '<ul class="wc-rules"><li>Grow the shared chain to 8 words; the higher score wins.</li>' +
            '<li>10 points per letter. A skip auto-plays a word for +5 (2 skips each).</li>' +
            '<li>20 seconds per turn. Run out of time or valid links and you lose.</li>' +
            '<li>Stuck? Two wrong tries reveal a letter hint.</li></ul>',
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "Full guide", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-result-title>Round over</span>',
          body: '<p class="wc-ovsub" data-result-sub></p><div class="wc-recap" data-recap></div><p class="wc-note" data-overbest></p>',
          primary: "Play again", primaryAction: "start",
          actions: [{ label: "How to play", attrs: ' data-act="help"' }],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "helpclose",
          sections: [
            { title: "Goal", items: [
              "Build the chain to 8 words together, but finish with more points than your rival.",
              "Your word starts with the last letter of the previous word: APPLE → ECHO → OLIVE.",
              "Built-in list of 359 words, at least 3 letters, no repeats.",
              "Players alternate, 20 seconds each. A coin toss picks who starts; seats are shuffled in multiplayer.",
              "10 points per letter. Skip auto-plays a valid word for +5 and spends one of your 2 skips.",
              "Run out of time, or face a link with no valid word — your rival wins. If the chain completes, the higher score wins.",
              "Miss twice on your turn and letters of a safe word start to reveal.",
            ] },
            { title: "Controls", items: [
              'Desktop: just type — letters go to the input. <span class="gui-kbd">Enter</span> adds the word, <span class="gui-kbd">Backspace</span> deletes, <span class="gui-kbd">Esc</span> closes panels. Click the last tile to seed its final letter.',
              'Shortcuts: hold <span class="gui-kbd">Shift</span> for <span class="gui-kbd">H</span> help, <span class="gui-kbd">C</span> cheats, <span class="gui-kbd">P</span> pause, <span class="gui-kbd">R</span> new round while it is your turn; plain keys work otherwise. <span class="gui-kbd">Esc</span> closes the top panel.',
              "Mobile: tap the on-screen keys; toggle them with the Keys button.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "helpclose",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheatclose",
          paragraphs: ['<p class="wc-note">Cheats are for practice. Using one flags the round for both players and stops best-score saving. Solo rounds pause while this panel is open.</p>'],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Reveal a word", hint: "RUN" },
            { key: "cheat", value: "autoplay", label: "Auto-play", hint: "RUN" },
            { key: "cheat", value: "time", label: "+15 seconds", hint: "RUN" },
            { key: "cheat", value: "freeze", label: "Freeze timer", hint: "OFF" },
            { key: "cheat", value: "skips", label: "+2 skips", hint: "RUN" },
          ],
        },
      },
    });

    /* UI-kit alias: tombol overlay & pause memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (["start", "resume", "helpclose", "cheatclose"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-hud='status']"), statusDot = $("[data-dot]");
    const hud = {
        level: $('[data-hud="level"]'), levelChip: $('[data-chip="level"]'),
        progress: $('[data-hud="progress"]'),
        bestChip: $('[data-chip="best"]'), best: $('[data-hud="best"]'),
        clock: $("[data-clock]"), bar: $("[data-bar]"), time: $("[data-time]"),
        players: [0, 1].map((i) => ({
            chip: $('[data-pchip="' + i + '"]'), dot: $('[data-pdot="' + i + '"]'),
            name: $('[data-pname="' + i + '"]'), tag: $('[data-ptag="' + i + '"]'),
            score: $('[data-pscore="' + i + '"]'), skips: $('[data-pskips="' + i + '"]'),
        })),
    };
    const chainEl = $("[data-chain]"), nextEl = $("[data-next]");
    const inEl = $("[data-in]"), addBtn = $('[data-act="add"]'), skipBtn = $('[data-act="skip"]');
    const msgEl = $("[data-msg]"), hintEl = $("[data-hint]");
    const kbEl = $("[data-kb]"), kbBtn = $('[data-act="kb"]');
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]'), ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]'), ovCheats = $('[data-ov="cheats"]');
    const startLevel = $("[data-startlevel]");
    const resultTitle = $("[data-result-title]"), resultSub = $("[data-result-sub]"), recapEl = $("[data-recap]"), overBest = $("[data-overbest]");
    const freezeBtn = $('[data-cheat="freeze"]');
    const cheatBtns = root.querySelectorAll("[data-cheat]");
    const helpBtn = $("[data-help]"), cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]");

    /* ---------- state ---------- */
    function freshState() {
        // ACAK POSISI: host mengacak seat host/guest -> Player 1 / Player 2.
        const seats = online
            ? (Math.random() < 0.5 ? { host: 0, guest: 1 } : { host: 1, guest: 0 })
            : { host: 0, guest: 1 };
        const names = online ? ["Player 1", "Player 2"] : [cleanName(playerName) || "You", "Bot"];
        if (online) names[seats.host] = cleanName(playerName) || "Host";
        return {
            phase: "intro", round: 0, level: null,
            chain: [], turn: 0, deadline: 0, frozen: false, frozenLeft: TURN_MS,
            scores: [0, 0], skips: [SKIPS, SKIPS], misses: 0,
            names, seats, cheated: false, winner: null, endReason: "",
            event: { kind: "info", text: online ? "Either player can start the round." : "Press Start game to begin." },
        };
    }

    function startRound() {
        stopBot();
        const level = generateLevel();
        state.round += 1;
        state.level = level;
        state.chain = [level.start];
        state.turn = Math.random() < 0.5 ? 0 : 1; // ACAK GILIRAN PERTAMA (coin toss, vs bot & multiplayer)
        state.scores = [0, 0];
        state.skips = [SKIPS, SKIPS];
        state.misses = 0;
        state.frozen = false;
        state.frozenLeft = TURN_MS;
        state.deadline = Date.now() + TURN_MS;
        state.phase = "playing";
        state.winner = null;
        state.endReason = "";
        state.cheated = false;
        state.event = { kind: "info", text: "Level LV-" + level.id + " — coin toss: " + state.names[state.turn] + " goes first." };
        reveal = null;
        hintCache = { key: "", text: "" };
    }

    function afterMove() {
        if (state.chain.length >= CHAIN_TARGET) { finish("complete"); return; }
        state.turn = 1 - state.turn;
        state.misses = 0;
        if (state.frozen) state.frozenLeft = TURN_MS;
        else state.deadline = Date.now() + TURN_MS;
        if (!candidates(state.chain).length) finish("stuck"); // pemain berikutnya buntu -> kalah
    }

    function finish(reason) {
        state.phase = "over";
        state.endReason = reason;
        state.frozen = false;
        stopBot();
        if (reason === "complete") {
            state.winner = state.scores[0] === state.scores[1] ? -1 : (state.scores[0] > state.scores[1] ? 0 : 1);
        } else {
            state.winner = 1 - state.turn;
        }
        const stuckName = state.names[state.turn];
        const winName = state.winner === -1 ? "" : state.names[state.winner];
        let text;
        if (reason === "complete") {
            text = state.winner === -1
                ? "Chain complete — a draw at " + state.scores[0] + " points."
                : "Chain complete — " + winName + " wins " + Math.max(state.scores[0], state.scores[1]) + "\u2013" + Math.min(state.scores[0], state.scores[1]) + ".";
        } else if (reason === "timeout") {
            text = stuckName + " ran out of time — " + winName + " wins.";
        } else {
            text = stuckName + " has no valid link left — " + winName + " wins.";
        }
        state.event = { kind: state.winner === -1 ? "info" : "good", text };
        if (!online && state.winner === 0 && !state.cheated && state.scores[0] > best) {
            best = state.scores[0];
            try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { /* abaikan */ }
        }
    }

    function applyCheat(kind, me) {
        if (state.phase !== "playing") return;
        state.cheated = true;
        const name = state.names[me];
        if (kind === "reveal") {
            state.event = { kind: "cheat", text: name + " used a cheat: Reveal word." };
        } else if (kind === "autoplay") {
            if (me !== state.turn) { state.event = { kind: "bad", text: "Auto-play only works on your turn." }; return; }
            const w = bestNext(state.chain);
            if (!w) return;
            state.chain.push(w);
            state.event = { kind: "cheat", text: name + " auto-played " + w + " (+0)." };
            afterMove();
        } else if (kind === "time") {
            if (state.frozen) state.frozenLeft += 15000;
            else state.deadline += 15000;
            state.event = { kind: "cheat", text: name + " added 15 seconds." };
        } else if (kind === "freeze") {
            if (!state.frozen) {
                state.frozen = true;
                state.frozenLeft = Math.max(0, state.deadline - Date.now());
                state.event = { kind: "cheat", text: "Timer frozen by " + name + "." };
            } else {
                state.frozen = false;
                state.deadline = Date.now() + Math.max(500, state.frozenLeft);
                state.event = { kind: "cheat", text: "Timer resumed by " + name + "." };
            }
        } else if (kind === "skips") {
            state.skips[me] += 2;
            state.event = { kind: "cheat", text: name + " gained 2 extra skips." };
        }
    }

    /* ---------- local pause / freeze (solo only, online stays live) ---------- */
    const localFrozen = () => !online && (paused || helpOpen || cheatsOpen);
    function freezeLocal() {
        if (frozenAt || !state) return;
        frozenAt = Date.now();
        stopBot();
    }
    function thawLocal() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        if (state && state.phase === "playing" && !state.frozen) state.deadline += shift;
        botToken = ""; // jam robot dijadwalkan ulang oleh clockTick
    }
    const syncFreeze = () => { if (localFrozen()) freezeLocal(); else thawLocal(); };

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function setPaused(on) {
        if (online) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze();
        render();
    }

    /* ---------- rendering ---------- */
    function syncHudButtons() {
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: online });
        cheatsBtn.disabled = online;
        cheatsBtn.title = online ? "Cheats are disabled in online rooms" : "Cheats (C)";
        helpBtn.setAttribute("aria-expanded", String(helpOpen));
        const kbLabel = kbBtn.querySelector(".gui-btn-label");
        if (kbLabel) kbLabel.textContent = kbOpen ? "Keys on" : "Keys off";
    }

    function updateClock() {
        if (!state) { hud.time.textContent = "—"; hud.bar.style.width = "0%"; return; }
        const playing = state.phase === "playing";
        const stopped = localFrozen();
        let rem = TURN_MS;
        if (playing) rem = state.frozen ? state.frozenLeft : Math.max(0, state.deadline - (stopped ? frozenAt : Date.now()));
        else if (state.phase === "over") rem = 0;
        hud.time.textContent = playing && (state.frozen || stopped) ? "pause" : Math.ceil(rem / 1000) + "s";
        hud.bar.style.width = Math.max(0, Math.min(100, (rem / TURN_MS) * 100)).toFixed(1) + "%";
        hud.clock.classList.toggle("low", playing && !state.frozen && !stopped && rem <= 5000);
        hud.clock.classList.toggle("paused", playing && (state.frozen || stopped));
    }

    function render() {
        if (destroyed) return;
        syncHudButtons();
        if (!state) { // guest menunggu state pertama dari host
            statusEl.textContent = "Connecting…";
            msgEl.textContent = "Waiting for the host to publish the first state…";
            inEl.disabled = addBtn.disabled = skipBtn.disabled = true;
            ovStart.hidden = ovOver.hidden = ovPause.hidden = ovHelp.hidden = ovCheats.hidden = true;
            updateClock();
            return;
        }
        const me = myIndex();
        const playing = state.phase === "playing";
        const yourTurn = playing && state.turn === me;

        statusEl.textContent = !playing
            ? (state.phase === "intro" ? "Ready" : "Round over")
            : yourTurn ? "Your turn" : online ? state.names[state.turn] + "'s turn" : "Bot is thinking…";
        statusDot.classList.toggle("wc-you", yourTurn);
        statusDot.classList.toggle("wc-wait", playing && !yourTurn);

        hud.level.textContent = state.level ? String(state.level.id) : "—";
        hud.levelChip.hidden = !state.level;
        hud.progress.textContent = state.chain.length + "/" + CHAIN_TARGET;
        hud.bestChip.hidden = online;
        hud.best.textContent = String(best);

        hud.players.forEach((p, i) => {
            p.name.textContent = state.names[i];
            p.tag.textContent = i === me ? "YOU" : (!online && i === 1 ? "BOT" : "");
            p.tag.hidden = !p.tag.textContent;
            p.score.textContent = String(state.scores[i]);
            p.skips.textContent = state.skips[i] + " skips";
            p.chip.classList.toggle("wc-active", playing && state.turn === i);
            p.chip.classList.toggle("wc-turn", playing && state.turn === i);
            p.dot.classList.toggle("wc-you", playing && state.turn === i);
        });

        chainEl.textContent = "";
        if (!state.chain.length) {
            const em = document.createElement("span");
            em.className = "wc-empty";
            em.textContent = "Start a round to deal the first word.";
            chainEl.appendChild(em);
        } else {
            const frag = document.createDocumentFragment();
            state.chain.forEach((w, i) => {
                if (i > 0) {
                    const sep = document.createElement("span");
                    sep.className = "wc-sep";
                    sep.innerHTML = CHEVRON;
                    frag.appendChild(sep);
                }
                const isLast = i === state.chain.length - 1;
                const t = document.createElement(isLast && playing ? "button" : "span");
                if (t.tagName === "BUTTON") t.type = "button";
                t.className = "wc-tile" + (i === 0 ? " first" : "") + (isLast ? " last" : "");
                if (isLast && playing) {
                    t.dataset.act = "seed";
                    t.title = "Click to type from '" + lastLetter(w) + "'";
                    t.append(w.slice(0, -1));
                    const b = document.createElement("b");
                    b.textContent = lastLetter(w);
                    t.appendChild(b);
                } else {
                    t.textContent = w;
                    if (i === 0) t.title = "Start word";
                }
                frag.appendChild(t);
            });
            chainEl.appendChild(frag);
        }

        nextEl.hidden = !state.chain.length;
        if (state.chain.length) nextEl.textContent = 'Next word starts with "' + lastLetter(state.chain[state.chain.length - 1]) + '"';

        inEl.disabled = !yourTurn;
        addBtn.disabled = !yourTurn;
        skipBtn.disabled = !yourTurn || state.skips[me] <= 0;
        skipBtn.textContent = "Skip (" + state.skips[me] + ")";
        inEl.placeholder = yourTurn ? "Type a word…" : playing ? "Waiting…" : "—";

        const ev = state.event || { kind: "info", text: "" };
        msgEl.textContent = ev.text;
        msgEl.className = "wc-msg " + ev.kind;

        let hintText = "";
        if (yourTurn && reveal && reveal.round === state.round && reveal.len === state.chain.length) {
            hintText = "Cheat word: " + reveal.word;
        } else if (yourTurn && state.misses >= 2) {
            const key = state.chain.join(",") + "|" + state.misses;
            if (hintCache.key !== key) hintCache = { key, text: hintFor(state.chain, state.misses) };
            hintText = hintCache.text;
        }
        hintEl.hidden = !hintText;
        hintEl.textContent = hintText;

        kbEl.hidden = !kbOpen;
        kbBtn.setAttribute("aria-pressed", String(kbOpen));
        kbEl.querySelectorAll("button").forEach((b) => { b.disabled = !yourTurn; });
        inEl.setAttribute("inputmode", kbOpen && coarse ? "none" : "text");

        const blocked = helpOpen || cheatsOpen || paused;
        ovStart.hidden = state.phase !== "intro" || blocked;
        ovOver.hidden = state.phase !== "over" || blocked;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen || paused;
        ovHelp.hidden = !helpOpen;
        cheatBtns.forEach((b) => { b.disabled = !playing; });
        const freezeEm = freezeBtn.querySelector("em");
        if (freezeEm) freezeEm.textContent = state.frozen ? "ON" : "OFF";
        freezeBtn.classList.toggle("on", Boolean(state.frozen));

        if (state.phase === "over") {
            resultTitle.textContent = state.winner === -1 ? "Draw" : state.winner === me ? "You win" : state.names[state.winner] + " wins";
            resultTitle.className = state.winner === me ? "wc-win" : state.winner === -1 ? "" : "wc-lose";
            resultSub.textContent = ev.text + (state.cheated ? " (cheats were used)" : "");
            recapEl.textContent = state.chain.join(" \u2192 ");
            overBest.textContent = best > 0 ? "Best on this device: " + best : "";
            startLevel.textContent = state.level ? String(state.level.id) : "—";
        } else if (state.phase === "intro") {
            startLevel.textContent = state.level ? String(state.level.id) : "—";
        }

        updateClock();
        if (yourTurn && !prevYourTurn && !localFrozen() && !coarse) inEl.focus();
        prevYourTurn = yourTurn;
    }

    function publish() {
        render();
        // Hanya host yang menulis state kanonik ke Firebase.
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------- aksi (validasi terpusat di otoritas: host / lokal) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action.type !== "string") return;
        const me = actor === 1 ? 1 : 0;
        switch (action.type) {
            case "hello": {
                if (online) state.names[me] = cleanName(action.name) || state.names[me];
                break;
            }
            case "start": {
                startRound();
                break;
            }
            case "word": {
                if (state.phase !== "playing" || me !== state.turn) return;
                const word = sanitize(action.word);
                if (!word) return;
                const v = canPlay(state.chain, word);
                if (!v.ok) {
                    state.misses += 1; // salah beruntun -> hint muncul di client pemain tsb.
                    state.event = { kind: "bad", text: state.names[me] + ": " + missText(state.chain, word, v.reason) };
                    break;
                }
                state.chain.push(word);
                state.scores[me] += word.length * 10;
                state.misses = 0;
                state.event = { kind: "good", text: state.names[me] + " played " + word + " (+" + word.length * 10 + ")." };
                afterMove();
                break;
            }
            case "skip": {
                if (state.phase !== "playing" || me !== state.turn || state.skips[me] <= 0) return;
                const cands = candidates(state.chain);
                if (!cands.length) { state.event = { kind: "bad", text: "No link available to skip to." }; break; }
                const w = randOf(cands);
                state.skips[me] -= 1;
                state.chain.push(w);
                state.scores[me] += 5;
                state.misses = 0;
                state.event = { kind: "good", text: state.names[me] + " skipped to " + w + " (+5)." };
                afterMove();
                break;
            }
            case "cheat": {
                applyCheat(String(action.cheat || ""), me);
                break;
            }
            case "timeout": { // hanya dipanggil oleh jam otoritas, difilter dari jaringan
                if (state.phase !== "playing") return;
                finish("timeout");
                break;
            }
            default: return;
        }
        publish();
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, myIndex());
    }

    /* ---------- bot (mode ai) ---------- */
    function stopBot() {
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        botToken = "";
    }
    function maybeBot() {
        if (online || !state || state.phase !== "playing" || state.turn !== 1) return;
        const token = state.round + ":" + state.chain.length;
        if (botToken === token) return;
        botToken = token;
        botTimer = setTimeout(() => {
            botTimer = null;
            if (destroyed || !state || state.phase !== "playing" || state.turn !== 1 || botToken !== token) return;
            const cands = candidates(state.chain);
            if (!cands.length) { applyAction({ type: "timeout" }, 1); return; }
            // 80% bot memilih kata yang menjaga rantai tetap solvable; 20% sembrono -> bisa dikalahkan.
            const safe = cands.filter((w) => canFinish(state.chain.concat(w)));
            const pool = safe.length && Math.random() < 0.8 ? safe : cands;
            applyAction({ type: "word", word: randOf(pool) }, 1);
        }, 1400 + Math.random() * 1800);
    }

    /* ---------- jam: render countdown utk semua, timeout hanya di otoritas ---------- */
    function clockTick() {
        if (destroyed) return;
        updateClock();
        if (!state || state.phase !== "playing" || localFrozen()) return;
        const authority = !online || room.isHost;
        if (authority && !state.frozen && Date.now() >= state.deadline) {
            applyAction({ type: "timeout" }, state.turn);
            return;
        }
        if (!online) maybeBot();
    }

    /* ---------- input: mouse, keyboard fisik, keyboard virtual ---------- */
    function submitWord() {
        if (!state || state.phase !== "playing" || state.turn !== myIndex()) return;
        const word = sanitize(inEl.value);
        if (!word) return;
        const v = canPlay(state.chain, word);
        submitAction({ type: "word", word });
        if (v.ok) inEl.value = "";
        else { inEl.value = word; inEl.select(); }
    }

    function useCheat(kind) {
        if (!state || state.phase !== "playing") return;
        if (kind === "reveal") {
            const w = bestNext(state.chain);
            reveal = w ? { round: state.round, len: state.chain.length, word: w } : null;
        }
        submitAction({ type: "cheat", cheat: kind });
        render();
    }

    function pressKey(k) {
        if (!state || state.phase !== "playing" || state.turn !== myIndex()) return;
        if (k === "enter") { submitWord(); return; }
        if (k === "back") inEl.value = inEl.value.slice(0, -1);
        else if (inEl.value.length < MAX_LEN) inEl.value += k;
        if (typeof navigator !== "undefined" && navigator.vibrate) { try { navigator.vibrate(6); } catch (e) { /* abaikan */ } }
    }

    function closeAllPanels() {
        helpOpen = false; cheatsOpen = false; paused = false;
        syncFreeze();
    }

    function handleClick(event) {
        const t = event.target;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-restart]")) { closeAllPanels(); submitAction({ type: "start" }); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { useCheat(cheatBtn.dataset.cheat); return; }
        const keyBtn = t.closest("[data-key]");
        if (keyBtn) { pressKey(keyBtn.dataset.key); return; }
        const actBtn = t.closest("[data-act]");
        if (actBtn) {
            const act = actBtn.dataset.act;
            if (act === "start") { closeAllPanels(); submitAction({ type: "start" }); }
            else if (act === "add") submitWord();
            else if (act === "skip") submitAction({ type: "skip" });
            else if (act === "help") toggleHelp();
            else if (act === "helpclose") toggleHelp(false);
            else if (act === "cheats") toggleCheats();
            else if (act === "cheatclose") toggleCheats(false);
            else if (act === "resume") setPaused(false);
            else if (act === "kb") { kbOpen = !kbOpen; render(); }
            else if (act === "seed") {
                if (state && state.phase === "playing" && state.turn === myIndex()) {
                    inEl.value = lastLetter(state.chain[state.chain.length - 1]);
                    inEl.focus();
                }
            }
            return;
        }
        // klik backdrop overlay menutup panel help/cheats/pause
        if (t.classList && t.classList.contains("wc-ov") && !t.hidden) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
        }
    }

    function handleKeydown(e) {
        if (destroyed) return;
        const onInput = e.target === inEl;
        const onButton = e.target && e.target.closest && e.target.closest("button");
        const typing = onInput || Boolean(state && state.phase === "playing" && state.turn === myIndex() && !localFrozen());
        const shortcut = () => e.shiftKey || !typing;
        // prioritas: help → cheats → pause / Escape → restart → aksi game
        if (e.code === "KeyH" || e.key === "?") {
            if (e.key === "?" || shortcut()) { toggleHelp(); e.preventDefault(); return; }
        }
        if (e.code === "KeyC" && shortcut()) { toggleCheats(); e.preventDefault(); return; }
        if (e.code === "KeyP" && shortcut()) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else setPaused();
            e.preventDefault(); return;
        }
        if (e.key === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault(); return;
        }
        if (e.code === "KeyR" && shortcut()) {
            closeAllPanels();
            submitAction({ type: "start" });
            e.preventDefault(); return;
        }
        if (!state) return;
        if (helpOpen || cheatsOpen || paused) {
            if (e.key === "Enter" || e.key === " ") {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (paused) setPaused(false);
                e.preventDefault();
            }
            return;
        }
        if (e.key === "Enter") {
            if (onInput) { e.preventDefault(); submitWord(); return; }
            if (!onButton) {
                e.preventDefault();
                if (state.phase === "playing" && state.turn === myIndex()) submitWord();
                else if (state.phase !== "playing") { closeAllPanels(); submitAction({ type: "start" }); }
            }
            return;
        }
        if (state.phase !== "playing" || state.turn !== myIndex()) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        // ketik di mana saja -> huruf otomatis masuk ke input (desktop)
        if (/^[a-zA-Z]$/.test(e.key)) {
            if (!onInput) {
                e.preventDefault();
                if (inEl.value.length < MAX_LEN) inEl.value += e.key.toUpperCase();
                inEl.focus();
            }
            return;
        }
        if (e.key === "Backspace" && !onInput && !onButton) {
            e.preventDefault();
            inEl.value = inEl.value.slice(0, -1);
            inEl.focus();
        }
    }

    function handleInput(e) {
        if (e.target === inEl) inEl.value = sanitize(inEl.value);
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", handleKeydown);
    root.addEventListener("input", handleInput);
    const clockTimer = setInterval(clockTick, 100);
    const unsubs = [];
    const track = (u) => { if (typeof u === "function") unsubs.push(u); };

    if (online) {
        track(room.onRoom((nextRoom) => { roomData = nextRoom; if (!destroyed) render(); }));
        if (room.isHost) {
            state = freshState();
            publish();
            // aksi guest dipetakan ke seat guest yang sudah diacak; "timeout" dari jaringan ditolak.
            track(room.onAction((action) => {
                if (destroyed || !state || !action || action.type === "timeout") return;
                applyAction(action, state.seats.guest);
            }));
        } else {
            track(room.onState((nextState) => { if (destroyed) return; state = nextState; render(); }));
            submitAction({ type: "hello", name: playerName });
        }
    } else {
        state = freshState();
        publish();
    }
    syncFreeze();

    return {
        destroy() {
            destroyed = true;
            clearInterval(clockTimer);
            stopBot();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", handleKeydown);
            root.removeEventListener("input", handleInput);
            unsubs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
            root.replaceChildren();
        },
    };
}