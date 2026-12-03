/* ==== games/alphabet-learning.js ====
   ES-module template: export mount(root, context).
   Daftarkan metadata + path modul ini di GAMES pada app.js.

   Modes: Learn (26 huruf), Challenge (20 benar / 60 dtk),
   VS Bot & Multiplayer race (first to 7, giliran & seat acak).
   11 tipe soal, semuanya dijamin punya tepat satu jawaban benar.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- alphabet-learning (.alx-) ---- */
.game-app[data-alx] > .game-panel[data-board]{position:relative;display:flex;flex-direction:column;overflow:hidden}
.game-app[data-alx] > .game-panel[data-board] .gui-board-top{z-index:3}
.game-app[data-alx] > .game-panel[data-board] .gui-ov{z-index:4}
.game-app[data-alx] > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.alx-wrap{display:flex;flex:1 1 auto;flex-direction:column;justify-content:center;gap:clamp(8px,1.4vw,14px);min-height:0;width:100%;overflow:auto;padding:76px 10px 12px}
.alx-chips{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px}
.alx-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);font:600 10px/1.3 ui-monospace,monospace;color:var(--gui-muted);white-space:nowrap}
.alx-chip b{color:var(--gui-ink);font-weight:800;font-variant-numeric:tabular-nums}
.alx-status i{width:7px;height:7px;border-radius:50%;background:var(--gui-muted);flex:none}
.alx-status.live i{background:var(--gui-green);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.alx-card{flex:none;padding:clamp(12px,2vw,22px);border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);text-align:center}
.alx-tag{display:inline-block;margin-bottom:8px;padding:3px 9px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);font:700 10px/1.4 ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-accent)}
.alx-display{font:800 clamp(46px,10vw,88px)/1.05 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--gui-ink);letter-spacing:.02em;overflow-wrap:anywhere}
.alx-display.word{font-size:clamp(28px,6vw,52px)}
.alx-display.name{font-size:clamp(22px,5vw,42px);text-transform:capitalize}
.alx-prompt{margin-top:6px;font:600 12px/1.4 ui-monospace,monospace;color:var(--gui-muted)}
.alx-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:clamp(6px,1.2vw,12px)}
.alx-opt{display:flex;align-items:center;gap:10px;min-height:62px;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font:700 16px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;touch-action:manipulation;transition:border-color .15s,background .15s,transform .15s}
.alx-opt:not(:disabled):hover{border-color:var(--gui-accent);background:var(--gui-surface-soft);transform:translateY(-1px)}
.alx-opt .num{display:grid;place-items:center;flex:none;width:26px;height:26px;border:1px solid var(--gui-line);border-radius:7px;background:var(--gui-surface-soft);font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted)}
.alx-opt .val{font-weight:800;overflow-wrap:anywhere}
.alx-opt .val.sm{font-size:13px}
.alx-opt.good{border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 14%,var(--gui-surface))}
.alx-opt.bad{border-color:var(--gui-red);background:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface));color:var(--gui-red)}
.alx-opt.hint{border-style:dashed;border-color:var(--gui-amber)}
.alx-opt.dim{opacity:.45;pointer-events:none}
.alx-fb{flex:none;min-height:20px;text-align:center;font:700 12px/1.5 ui-monospace,monospace;color:var(--gui-muted)}
.alx-fb.good{color:var(--gui-green)}
.alx-fb.bad{color:var(--gui-red)}
.alx-vpad{display:flex;justify-content:center;gap:8px}
.alx-mini,.alx-vpad button,.alx-btn{min-height:34px;padding:6px 14px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.alx-mini:hover,.alx-vpad button:hover,.alx-btn:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.alx-btn.primary{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.alx-btn.primary:hover{color:var(--gui-on-primary);opacity:.92}
.alx-vpad button:disabled,.alx-btn:disabled{opacity:.4;cursor:not-allowed}
.alx-trace{display:flex;flex-direction:column;align-items:center;gap:10px}
.alx-tsvg{width:min(280px,70vw);height:auto;aspect-ratio:100/145;touch-action:none;cursor:crosshair;border:1px dashed var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.alx-guide{fill:none;stroke:var(--gui-line);stroke-width:5;stroke-linecap:round;stroke-linejoin:round}
.alx-ink{fill:none;stroke:var(--gui-accent);stroke-width:6;stroke-linecap:round;stroke-linejoin:round}
.alx-tsvg.done .alx-guide{stroke:var(--gui-green)}
.alx-trow{display:flex;align-items:center;gap:8px;width:min(280px,70vw)}
.alx-tbar{flex:1;height:6px;border-radius:3px;background:var(--gui-line);overflow:hidden}
.alx-tbar i{display:block;height:100%;background:var(--gui-accent);transition:width .12s linear}
.alx-tpct{min-width:34px;text-align:right;font:700 10px/1 ui-monospace,monospace;color:var(--gui-muted)}
.alx-gsvg{width:min(190px,55vw);height:auto;aspect-ratio:100/145}
.alx-gstroke{fill:none;stroke:var(--gui-accent);stroke-width:6;stroke-linecap:round;stroke-linejoin:round}
.alx-gnum{opacity:0}
.alx-gnum circle{fill:var(--gui-surface);stroke:var(--gui-accent);stroke-width:1.5}
.alx-gnum text{fill:var(--gui-ink);font:700 8px ui-monospace,monospace;text-anchor:middle;dominant-baseline:central}
@keyframes alxDraw{to{stroke-dashoffset:0}}
@keyframes alxFade{to{opacity:1}}
@media(max-width:640px){
  .alx-wrap{padding-top:96px}
  .alx-opts{grid-template-columns:repeat(2,minmax(0,1fr))}
  .alx-opt{min-height:56px;padding:8px;font-size:14px}
  .alx-card{padding:12px}
}
@media(prefers-reduced-motion:reduce){.alx-opt{transition:none}}
`;


export const META = {
    id: "alphabet-learning",
    name: "Alphabet Learning",
    category: "educational",
    catLabel: "Educational",
    desc: "Learn every letter: match shapes, upper and lower case, A-Z order.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="40" height="32" rx="6" fill="#10b981"/><text x="15" y="32" font-size="19" font-family="inherit" font-weight="800" text-anchor="middle" fill="#fff" stroke="none">A</text><text x="31" y="32" font-size="19" font-family="inherit" font-weight="800" text-anchor="middle" fill="#d1fae5" stroke="none">a</text><path d="M36 6l4 4-4 4" stroke="#fff" stroke-width="3" fill="none"/><path d="M40 10H28" stroke="#fff" stroke-width="3" fill="none"/></svg>`,
    bg: ["#a7f3d0", "#6ee7b7"],
};

/* ---------------- data ---------------- */
const LETTER_NAMES = ["ay", "bee", "see", "dee", "ee", "eff", "gee", "aitch", "eye", "jay", "kay", "ell", "em", "en", "oh", "pee", "cue", "ar", "ess", "tee", "you", "vee", "double-you", "ex", "why", "zee"];
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch, i) => ({ ch, lower: ch.toLowerCase(), name: LETTER_NAMES[i] }));
const VOWELS = "AEIOU";
const CONSONANTS = "BCDFGHJKLMNPQRSTVWXYZ";

/* buah / sayur / hewan / benda — setiap huruf A-Z punya minimal 1 kata */
const WORDS = [
    ["Apple", "fruit"], ["Ant", "animal"], ["Axe", "object"],
    ["Banana", "fruit"], ["Bear", "animal"], ["Bag", "object"],
    ["Carrot", "vegetable"], ["Cat", "animal"], ["Cup", "object"],
    ["Date", "fruit"], ["Dog", "animal"], ["Door", "object"],
    ["Eggplant", "vegetable"], ["Elephant", "animal"], ["Eraser", "object"],
    ["Fig", "fruit"], ["Fox", "animal"], ["Fan", "object"],
    ["Grape", "fruit"], ["Goat", "animal"], ["Glass", "object"],
    ["Hen", "animal"], ["Hammer", "object"], ["Hat", "object"],
    ["Igloo", "object"], ["Iguana", "animal"],
    ["Jacket", "object"], ["Jaguar", "animal"],
    ["Kiwi", "fruit"], ["Koala", "animal"], ["Kite", "object"],
    ["Lemon", "fruit"], ["Lion", "animal"], ["Lamp", "object"],
    ["Mango", "fruit"], ["Monkey", "animal"], ["Mug", "object"],
    ["Nail", "object"], ["Newt", "animal"],
    ["Orange", "fruit"], ["Owl", "animal"], ["Onion", "vegetable"],
    ["Pear", "fruit"], ["Pig", "animal"], ["Pen", "object"],
    ["Quail", "animal"], ["Quilt", "object"],
    ["Rabbit", "animal"], ["Radish", "vegetable"], ["Ring", "object"],
    ["Spinach", "vegetable"], ["Snake", "animal"], ["Spoon", "object"],
    ["Tomato", "fruit"], ["Tiger", "animal"], ["Table", "object"],
    ["Umbrella", "object"], ["Uniform", "object"],
    ["Van", "object"], ["Vulture", "animal"],
    ["Watermelon", "fruit"], ["Whale", "animal"], ["Watch", "object"],
    ["Xylophone", "object"],
    ["Yak", "animal"], ["Yo-yo", "object"],
    ["Zebra", "animal"], ["Zucchini", "vegetable"],
];
const WORDS_BY_LETTER = {};
for (const [w, tag] of WORDS) {
    const k = w[0].toUpperCase();
    (WORDS_BY_LETTER[k] = WORDS_BY_LETTER[k] || []).push({ w, tag });
}

/* urutan goresan huruf kapital (viewBox 0 0 100 145) */
const O_PATH = "M50 15 C22 15 15 40 15 72 C15 105 22 130 50 130 C78 130 85 105 85 72 C85 40 78 15 50 15";
const STROKES = {
    A: ["M15 130 L50 15", "M50 15 L85 130", "M30 88 L70 88"],
    B: ["M25 15 L25 130", "M25 15 H58 Q82 15 82 43 Q82 70 58 70 H25", "M25 70 H62 Q88 70 88 100 Q88 130 62 130 H25"],
    C: ["M82 36 Q70 15 50 15 Q18 15 18 72 Q18 130 50 130 Q70 130 82 109"],
    D: ["M25 15 L25 130", "M25 15 H45 Q85 15 85 72 Q85 130 45 130 H25"],
    E: ["M25 15 L25 130", "M25 15 H76", "M25 72 H66", "M25 130 H76"],
    F: ["M25 15 L25 130", "M25 15 H76", "M25 72 H66"],
    G: ["M82 36 Q70 15 50 15 Q18 15 18 72 Q18 130 50 130 Q80 130 82 106 V86", "M82 86 H56"],
    H: ["M22 15 L22 130", "M78 15 L78 130", "M22 72 H78"],
    I: ["M50 15 L50 130", "M30 15 H70", "M30 130 H70"],
    J: ["M65 15 V104 Q65 130 42 130 Q20 130 20 106"],
    K: ["M25 15 L25 130", "M76 15 L25 76", "M40 62 L78 130"],
    L: ["M25 15 L25 130 H78"],
    M: ["M18 130 L18 15", "M18 15 L50 92", "M50 92 L82 15", "M82 15 L82 130"],
    N: ["M22 130 L22 15", "M22 15 L78 130", "M78 130 L78 15"],
    O: [O_PATH],
    P: ["M25 130 L25 15", "M25 15 H60 Q85 15 85 45 Q85 75 60 75 H25"],
    Q: [O_PATH, "M60 96 L88 132"],
    R: ["M25 130 L25 15", "M25 15 H60 Q85 15 85 45 Q85 75 60 75 H25", "M52 75 L82 130"],
    S: ["M78 32 Q68 15 48 15 Q22 15 22 40 Q22 62 50 70 Q78 78 78 102 Q78 130 50 130 Q28 130 20 112"],
    T: ["M20 15 H80", "M50 15 L50 130"],
    U: ["M22 15 V95 Q22 130 50 130 Q78 130 78 95 V15"],
    V: ["M18 15 L50 130", "M50 130 L82 15"],
    W: ["M12 15 L30 130", "M30 130 L50 42", "M50 42 L70 130", "M70 130 L88 15"],
    X: ["M22 15 L78 130", "M78 15 L22 130"],
    Y: ["M20 15 L50 70", "M80 15 L50 70", "M50 70 L50 130"],
    Z: ["M22 15 H78", "M78 15 L22 130", "M22 130 H78"],
};

/* ---------------- konstanta permainan ---------------- */
const LEARN_TARGET = 26;
const CHALLENGE_TIME = 60;
const CHALLENGE_TARGET = 20;
const RACE_TARGET = 7;
const WRITE_PASS = 0.7;
const TYPES_ALL = ["match", "case", "case2", "next", "prev", "gap", "name", "word", "wordpick", "vowel", "write"];
const TYPES_FAST = TYPES_ALL.filter((t) => t !== "write");

/* ---------------- pure helpers ---------------- */
function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const idx = (ch) => ch.charCodeAt(0) - 65;
const pickOne = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];
function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
const sample = (arr, n, rnd) => shuffle(arr, rnd).slice(0, n);

function distractors(target, rnd) {
    const SIM = { B: "PR", P: "BR", R: "PB", M: "WN", W: "MN", N: "MW", C: "GO", G: "CO", O: "CQ", Q: "OG", E: "F", F: "E", I: "LT", L: "IT", T: "IL", U: "VY", V: "UY", Y: "UV", D: "O", Z: "S", S: "Z" };
    const pool = new Set(SIM[target] || "");
    for (let d = -3; d <= 3; d++) {
        const k = idx(target) + d;
        if (k >= 0 && k < 26) pool.add(ALPHABET[k].ch);
    }
    pool.delete(target);
    const arr = Array.from(pool);
    const out = [];
    while (out.length < 3 && arr.length) out.push(arr.splice(Math.floor(rnd() * arr.length), 1)[0]);
    while (out.length < 3) {
        const c = ALPHABET[Math.floor(rnd() * 26)].ch;
        if (c !== target && out.indexOf(c) < 0) out.push(c);
    }
    return out;
}

/* Generator soal: target di-clamp per tipe agar SELALU bisa diselesaikan
   (next tak pernah A, prev tak pernah Z, gap selalu B..Y),
   opsi dijamin unik dengan tepat satu jawaban benar. */
function makeQuestion(rnd, type, forceTarget) {
    let ti = Number.isInteger(forceTarget) && forceTarget >= 0 && forceTarget < 26
        ? forceTarget : Math.floor(rnd() * 26);
    if (type === "next") ti = Math.max(1, ti);
    if (type === "prev") ti = Math.min(24, ti);
    if (type === "gap") ti = Math.min(24, Math.max(1, ti));
    const t = ALPHABET[ti];
    let display = t.ch, prompt = "", tag = null, kind = null, options = [], answerIndex = 0;
    const letterOptions = () => {
        const opts = distractors(t.ch, rnd);
        answerIndex = Math.floor(rnd() * 4);
        opts.splice(answerIndex, 0, t.ch);
        return opts;
    };
    switch (type) {
        case "match": prompt = "Tap the same letter"; options = letterOptions(); break;
        case "case": prompt = "Tap the small letter"; options = letterOptions().map((c) => c.toLowerCase()); break;
        case "case2": display = t.lower; prompt = "Tap the capital letter"; options = letterOptions(); break;
        case "next": display = ALPHABET[ti - 1].ch + " ?"; prompt = "Tap the next letter"; options = letterOptions(); break;
        case "prev": display = "? " + ALPHABET[ti + 1].ch; prompt = "Tap the letter before"; options = letterOptions(); break;
        case "gap": display = ALPHABET[ti - 1].ch + " _ " + ALPHABET[ti + 1].ch; prompt = "Tap the missing letter"; options = letterOptions(); break;
        case "name": display = t.name; prompt = "Which letter has this name?"; options = letterOptions(); break;
        case "word": {
            const e = pickOne(WORDS_BY_LETTER[t.ch], rnd);
            display = e.w; tag = e.tag; prompt = "Tap the first letter"; options = letterOptions(); break;
        }
        case "wordpick": {
            prompt = "Tap the word that starts here";
            const e = pickOne(WORDS_BY_LETTER[t.ch], rnd);
            const pool = shuffle(WORDS.filter((x) => x[0][0].toUpperCase() !== t.ch), rnd);
            const seen = new Set(); const others = [];
            for (const x of pool) {
                const k = x[0][0].toUpperCase();
                if (seen.has(k)) continue;
                seen.add(k); others.push(x[0]);
                if (others.length === 3) break;
            }
            answerIndex = Math.floor(rnd() * 4);
            options = others; options.splice(answerIndex, 0, e.w); break;
        }
        case "vowel": {
            kind = rnd() < 0.5 ? "vowel" : "consonant";
            display = "?"; prompt = "Tap the " + kind;
            const good = pickOne((kind === "vowel" ? VOWELS : CONSONANTS).split(""), rnd);
            options = sample((kind === "vowel" ? CONSONANTS : VOWELS).split(""), 3, rnd);
            answerIndex = Math.floor(rnd() * 4);
            options.splice(answerIndex, 0, good); break;
        }
        case "write": prompt = "Trace this letter"; options = []; answerIndex = -1; break;
        default: return makeQuestion(rnd, "match", ti);
    }
    return { type, target: t.ch, display, prompt, options, answerIndex, tag, kind };
}

function nextUnlearned(learned, rnd) {
    const open = [];
    for (let i = 0; i < 26; i++) if (!learned[i]) open.push(i);
    if (!open.length) return -1;
    const cut = Math.max(1, Math.ceil(open.length / 3));
    return open[Math.floor(rnd() * cut)];
}

function buildQuestion(mode, learned, rnd) {
    let target = -1;
    if (mode === "learn" && rnd() < 0.75) target = nextUnlearned(learned, rnd);
    if (target < 0) target = Math.floor(rnd() * 26);
    const pool = (mode === "challenge" ? TYPES_FAST : TYPES_ALL).filter((t) => {
        if (t === "next") return target > 0;
        if (t === "prev") return target < 25;
        if (t === "gap") return target > 0 && target < 25;
        return true;
    });
    return makeQuestion(rnd, pool[Math.floor(rnd() * pool.length)], target);
}

function isCorrect(q, choice) { return choice === q.options[q.answerIndex]; }

/* ---------------- mount ---------------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"alphabet-learning"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = false;
    const playerIndex = 0;
    let roomData = null;
    let state = null;

    const unsubs = [];
    let tickTimer = null, advanceTimer = null, botTimer = null, autoTimer = null;
    let renderKey = "", overKey = "", focusIdx = 0;
    let cheatOpen = false, writeOpen = false, soundOn = true, guideLetter = "A";
    /* Panduan selalu muncul lebih dulu setiap kali game dibuka. */
    let helpOpen = true, paused = false;
    const cheats = { reveal: false, auto: false, freeze: false, botweak: false };

    const seatOf = (base) => (state && state.seatSwap ? 1 - base : base);
    const mySeat = () => seatOf(playerIndex);
    const botSeat = () => 1 - mySeat();
    const isRace = () => state && (state.mode === "bot" || state.mode === "versus");

    function initialState(m) {
        return {
            phase: "menu", mode: m, seatSwap: false, first: 0, turn: 0,
            scores: [0, 0], learned: new Array(26).fill(false), wrong: 0,
            timeLeft: CHALLENGE_TIME, seq: 0, q: null, locked: false, last: null,
            winner: null, reason: "",
        };
    }

    /* ---------- shell (UI kit) ---------- */
    const kit = createGameShell(root, {
      prefix: "alx",
      boardClass: "alx-panel alx-board",
      category: context.category || META.category,
      hud: { values: { score: 0 }, hiddenChips: ["round", "lives", "time"] },
      info: [
        { raw: '<span class="gui-chip alx-status" data-statuswrap><i></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip alx-subchip" data-sub></span>' },
        { raw: '<span class="alx-chips" data-chips></span>' },
      ],
      controls: [
        { label: "Restart", icon: "refresh", attrs: ' data-act="restart"' },
        { label: "Write", icon: "pencil", attrs: ' data-act="write"' },
        { label: "Sound", icon: "volume", attrs: ' data-act="sound" data-sound-btn' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "alx-wrap" }, board);
          const card = mk("div", { class: "alx-card" }, wrap);
          mk("span", { class: "alx-tag", "data-tag": "", hidden: "" }, card);
          mk("div", { class: "alx-display", "data-display": "", text: "A" }, card);
          mk("div", { class: "alx-prompt", "data-prompt": "" }, card);
          mk("div", { class: "alx-opts", "data-opts": "" }, wrap);
          mk("div", { class: "alx-trace", "data-trace": "", hidden: "" }, wrap);
          mk("div", { class: "alx-fb", "data-fb": "", "aria-live": "polite" }, wrap);
          const vpad = mk("div", { class: "alx-vpad", "data-vpad": "" }, wrap);
          mk("button", { type: "button", "data-act": "cheat-skip", text: "Skip" }, vpad);
          return { wrap };
        },
      },
      overlays: {
        over: {
          title: '<span data-el="overTitle">Game over</span>',
          body: '<div data-el="overBody"></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "reveal", label: "Reveal answer" },
            { key: "cheat", value: "auto", label: "Auto answer" },
            { key: "cheat", value: "freeze", label: "Freeze time" },
            { key: "cheat", value: "botweak", label: "Bot blunders" },
          ],
          cardActions: [
            { key: "cheatact", value: "cheat-time", label: "Time +15s" },
            { key: "cheatact", value: "cheat-skip", label: "Skip question" },
            { key: "cheatact", value: "cheat-learn", label: "Learn 5 letters" },
            { key: "cheatact", value: "cheat-win", label: "Win now" },
          ],
        },
        write: {
          title: '<span data-el="wletter">Write · A</span>',
          headExtra: `<button class="gui-btn gui-btn-small" type="button" data-act="write-prev" aria-label="Previous letter">${iconSVG("arrowLeft", { size: 14 })}</button>` +
            `<button class="gui-btn gui-btn-small" type="button" data-act="write-next" aria-label="Next letter">${iconSVG("arrowRight", { size: 14 })}</button>`,
          body: '<div data-el="guide"></div><div data-el="practice"></div>',
          actions: [
            { label: "Replay strokes", attrs: ' data-act="write-replay"' },
            { label: "Done", variant: "gui-primary", attrs: ' data-act="write-close"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Learn all 26 letters, or score 20 correct answers in 60 seconds.",
              "Race mode: first player to 7 correct answers wins.",
              "Every question has exactly one correct answer.",
            ] },
            { title: "Desktop", items: [
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">4</span> pick an answer; arrow keys move focus.',
              '<span class="gui-kbd">R</span> restart · <span class="gui-kbd">W</span> write · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">S</span> sound · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">H</span> help.',
            ] },
            { title: "Mobile", items: [
              "Tap an answer card directly; use Skip to pass a question.",
              "The writing pad traces letters with a finger or mouse.",
            ] },
            { title: "Tips", items: [
              "There are 11 question types: matching, case, order, names, words, vowels and tracing.",
              "Cheats are client-side helpers and can be toggled from the control row.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      b.dataset.act = a === "cheats" ? "cheat" : a;
    });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = b.dataset.cheatact; });
    const pauseAlias = root.querySelector('[data-ui-action="pause"]');
    if (pauseAlias) pauseAlias.dataset.pauseBtn = "";

    const $ = (s, r) => (r || root).querySelector(s);
    const subEl = $("[data-sub]"), statusEl = $("[data-status]"), statusWrap = $("[data-statuswrap]");
    const chipsEl = $("[data-chips]"), displayEl = $("[data-display]"), tagEl = $("[data-tag]");
    const promptEl = $("[data-prompt]"), optsEl = $("[data-opts]"), traceEl = $("[data-trace]");
    const fbEl = $("[data-fb]"), vpadEl = $("[data-vpad]");
    const ovOver = $('[data-ov="over"]');
    const ovCheat = $('[data-ov="cheat"]'), ovWrite = $('[data-ov="write"]');
    const ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const overBox = $('[data-el="overBody"]');
    const guideBox = $('[data-el="guide"]'), practiceBox = $('[data-el="practice"]'), wLetterEl = $('[data-el="wletter"]');
    const soundBtn = $("[data-sound-btn]");

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatOpen = false; writeOpen = false; paused = false; }
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            clearTimeout(advanceTimer); advanceTimer = null;
            clearTimeout(botTimer); botTimer = null;
            clearTimeout(autoTimer); autoTimer = null;
        } else if (state && state.phase === "play") {
            scheduleBot(); scheduleAuto();
            if (state.locked) scheduleAdvance(300);
        }
        render();
    }

    /* ---------- suara (ucapkan nama huruf / kata) ---------- */
    function say(text) {
        if (!soundOn || typeof speechSynthesis === "undefined") return;
        try {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = "en-US"; u.rate = 0.95;
            speechSynthesis.cancel(); speechSynthesis.speak(u);
        } catch (_) { /* abaikan */ }
    }

    /* ---------- tracing widget (mouse + jari via pointer events) ---------- */
    function makeTrace(host, letter, opts = {}) {
        host.innerHTML = "";
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 100 145");
        svg.setAttribute("class", "alx-tsvg" + (opts.enabled === false ? " dim" : ""));
        const inkG = document.createElementNS(NS, "g");
        const guidePaths = (STROKES[letter] || STROKES.A).map((d) => {
            const p = document.createElementNS(NS, "path");
            p.setAttribute("d", d); p.setAttribute("class", "alx-guide");
            svg.appendChild(p); return p;
        });
        svg.appendChild(inkG);
        const row = document.createElement("div"); row.className = "alx-trow";
        const bar = document.createElement("div"); bar.className = "alx-tbar";
        const fill = document.createElement("i"); bar.appendChild(fill);
        const pct = document.createElement("span"); pct.className = "alx-tpct"; pct.textContent = "0%";
        const clear = document.createElement("button");
        clear.type = "button"; clear.className = "alx-mini"; clear.textContent = "Clear";
        row.append(bar, pct, clear);
        host.append(svg, row);

        let samples = [], covered = [], cur = null, lastPt = null, passed = false;
        requestAnimationFrame(() => {
            for (const p of guidePaths) {
                const L = p.getTotalLength();
                for (let s = 0; s <= L; s += 6) {
                    const pt = p.getPointAtLength(s);
                    samples.push([pt.x, pt.y]);
                }
            }
            covered = new Array(samples.length).fill(false);
        });
        const toXY = (e) => {
            const m = svg.getScreenCTM(); if (!m) return null;
            const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
            const q = pt.matrixTransform(m.inverse()); return [q.x, q.y];
        };
        const mark = (x, y) => {
            for (let i = 0; i < samples.length; i++) {
                if (covered[i]) continue;
                const dx = samples[i][0] - x, dy = samples[i][1] - y;
                if (dx * dx + dy * dy < 196) covered[i] = true;
            }
        };
        const update = () => {
            const n = covered.filter(Boolean).length;
            const ratio = samples.length ? n / samples.length : 0;
            fill.style.width = Math.round(ratio * 100) + "%";
            pct.textContent = Math.round(ratio * 100) + "%";
            if (!passed && ratio >= (opts.pass || WRITE_PASS)) {
                passed = true; svg.classList.add("done"); pct.textContent = "Done";
                if (opts.onPass) opts.onPass(ratio);
            }
        };
        svg.addEventListener("pointerdown", (e) => {
            if (opts.enabled === false) return;
            e.preventDefault();
            try { svg.setPointerCapture(e.pointerId); } catch (_) { }
            const p = toXY(e); if (!p) return;
            cur = document.createElementNS(NS, "path");
            cur.setAttribute("class", "alx-ink");
            cur.setAttribute("d", "M" + p[0].toFixed(1) + " " + p[1].toFixed(1));
            inkG.appendChild(cur); lastPt = p; mark(p[0], p[1]); update();
        });
        svg.addEventListener("pointermove", (e) => {
            if (!cur) return;
            const p = toXY(e); if (!p) return;
            const dx = p[0] - lastPt[0], dy = p[1] - lastPt[1];
            if (dx * dx + dy * dy < 4) return;
            lastPt = p;
            cur.setAttribute("d", cur.getAttribute("d") + " L" + p[0].toFixed(1) + " " + p[1].toFixed(1));
            mark(p[0], p[1]); update();
        });
        const up = () => { cur = null; };
        svg.addEventListener("pointerup", up);
        svg.addEventListener("pointercancel", up);
        clear.addEventListener("click", () => {
            inkG.innerHTML = ""; covered.fill(false); passed = false;
            svg.classList.remove("done"); update();
        });
    }

    /* ---------- panduan menulis: animasi urutan goresan ---------- */
    function buildGuide() {
        wLetterEl.textContent = "Write · " + guideLetter;
        guideBox.innerHTML = "";
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 100 145");
        svg.setAttribute("class", "alx-gsvg");
        const paths = (STROKES[guideLetter] || STROKES.A).map((d) => {
            const p = document.createElementNS(NS, "path");
            p.setAttribute("d", d); p.setAttribute("class", "alx-gstroke");
            svg.appendChild(p); return p;
        });
        guideBox.appendChild(svg);
        requestAnimationFrame(() => {
            let delay = 0.15;
            paths.forEach((p, i) => {
                const L = p.getTotalLength();
                const dur = Math.max(0.35, L / 150);
                p.style.strokeDasharray = L;
                p.style.strokeDashoffset = L;
                p.style.animation = "alxDraw " + dur + "s linear " + delay + "s forwards";
                const s = p.getPointAtLength(0);
                const g = document.createElementNS(NS, "g");
                g.setAttribute("class", "alx-gnum");
                const cx = Math.min(93, Math.max(7, s.x - 8));
                const cy = Math.min(138, Math.max(7, s.y - 8));
                const c = document.createElementNS(NS, "circle");
                c.setAttribute("cx", cx); c.setAttribute("cy", cy); c.setAttribute("r", 7);
                const tx = document.createElementNS(NS, "text");
                tx.setAttribute("x", cx); tx.setAttribute("y", cy);
                tx.textContent = i + 1;
                g.append(c, tx);
                g.style.animation = "alxFade .3s ease " + delay + "s forwards";
                svg.appendChild(g);
                delay += dur + 0.15;
            });
        });
        makeTrace(practiceBox, guideLetter, { onPass: () => say(guideLetter) });
    }
    function openWrite() {
        guideLetter = state && state.q ? state.q.target : "A";
        writeOpen = true; buildGuide(); render();
    }

    /* ---------- render ---------- */
    const pill = (html, cls) => '<span class="alx-chip' + (cls ? " " + cls : "") + '">' + html + "</span>";
    const seatTag = (s) => "P" + (s + 1) + (s === mySeat() ? " · you" : state.mode === "bot" ? " · bot" : "");

    function buildOver() {
        const key = state.winner + "|" + state.reason + "|" + state.mode;
        if (overKey === key) return;
        overKey = key;
        overBox.innerHTML = "";
        const h = document.createElement("h3");
        h.textContent = state.winner === null ? "Time is up"
            : state.mode === "learn" ? "Alphabet master"
                : state.winner === mySeat() ? "You win"
                    : state.mode === "bot" ? "Bot wins" : "P" + (state.winner + 1) + " wins";
        const p = document.createElement("p"); p.textContent = state.reason;
        overBox.append(h, p);
        if (!online || room.isHost) {
            const again = document.createElement("button");
            again.type = "button"; again.className = "alx-btn primary";
            again.dataset.act = "again"; again.textContent = "Play again";
            overBox.append(again);
        } else {
            const w = document.createElement("p"); w.textContent = "Waiting for host…"; overBox.appendChild(w);
        }
    }

    function buildBoard() {
        focusIdx = 0;
        const q = state && state.q;
        if (!q) {
            displayEl.textContent = "A"; displayEl.className = "alx-display";
            tagEl.hidden = true; promptEl.textContent = "";
            optsEl.innerHTML = ""; traceEl.hidden = true; traceEl.innerHTML = "";
            return;
        }
        displayEl.textContent = q.display;
        displayEl.className = "alx-display" + (q.type === "word" ? " word" : q.type === "name" ? " name" : "");
        tagEl.hidden = !q.tag;
        if (q.tag) tagEl.textContent = q.tag;
        promptEl.textContent = q.prompt;
        if (q.type === "write") {
            optsEl.innerHTML = ""; optsEl.hidden = true;
            traceEl.hidden = false;
            const seq = state.seq;
            makeTrace(traceEl, q.target, {
                enabled: !isRace() || state.turn === mySeat(),
                onPass: (cov) => submitAction({ type: "write", seq, coverage: cov }),
            });
        } else {
            traceEl.hidden = true; traceEl.innerHTML = "";
            optsEl.hidden = false; optsEl.innerHTML = "";
            q.options.forEach((opt, i) => {
                const b = document.createElement("button");
                b.type = "button"; b.className = "alx-opt"; b.dataset.pick = i;
                const num = document.createElement("span"); num.className = "num"; num.textContent = i + 1;
                const val = document.createElement("span"); val.className = "val" + (q.type === "wordpick" ? " sm" : ""); val.textContent = opt;
                b.append(num, val);
                optsEl.appendChild(b);
            });
            if (q.type === "word") say(q.display);
            else if (q.type === "name") say(q.display);
        }
        vpadEl.querySelectorAll("[data-vpick]").forEach((b, i) => {
            const small = b.querySelector("small");
            const hide = q.type === "write";
            b.hidden = hide;
            if (small) small.textContent = hide ? "" : (q.options[i] || "");
        });
    }

    function updateDynamic() {
        const s = state;
        let chips = "", status = "Ready", sub = "", live = false;
        if (!s) {
            status = "Connecting…";
        } else if (s.phase === "menu") {
            chips = pill(online ? "Multiplayer" : "Solo");
        } else {
            const n = s.learned.filter(Boolean).length;
            if (isRace()) {
                chips = pill("Race to " + RACE_TARGET);
                for (let i = 0; i < 2; i++)
                    chips += pill(seatTag(i) + " <b>" + s.scores[i] + "</b>", s.phase === "play" && s.turn === i ? "turn" : "");
                sub = "You are P" + (mySeat() + 1) + " · " + (s.first === mySeat() ? "you move" : "P" + (s.first + 1) + " moves") + " first";
                if (s.phase === "play") {
                    live = s.turn === mySeat() && !s.locked;
                    status = s.locked ? "…" : live ? "Your turn" : s.mode === "bot" ? "Bot thinking" : "P" + (s.turn + 1) + " turn";
                }
            } else if (s.mode === "learn") {
                sub = "Learn mode"; status = "Learned " + n + "/26"; live = s.phase === "play";
            } else {
                chips = pill("Challenge") + pill("Score <b>" + s.scores[0] + "</b>/" + CHALLENGE_TARGET) + pill("Time <b>" + Math.max(0, Math.ceil(s.timeLeft)) + "</b>");
                sub = "Challenge mode"; status = "Time " + Math.max(0, Math.ceil(s.timeLeft)) + "s"; live = s.phase === "play";
            }
            if (s.phase === "over")
                status = s.winner === null ? "Time is up" : s.winner === mySeat() ? "You win" : isRace() ? (s.mode === "bot" ? "Bot wins" : "P" + (s.winner + 1) + " wins") : "Done";
        }
        chipsEl.innerHTML = chips;
        statusEl.textContent = status;
        statusWrap.classList.toggle("live", live);
        if (s) {
            kit.setChip("score", isRace() ? s.scores[mySeat()] : (s.mode === "challenge" ? s.scores[0] : 0));
        }
        subEl.textContent = sub;

        /* opsi: feedback, hint cheat, dim saat terkunci / bukan giliran */
        if (s && s.q && s.q.type !== "write") {
            const last = s.last && s.last.seq === s.seq ? s.last : null;
            Array.from(optsEl.children).forEach((b, i) => {
                let cls = "alx-opt";
                if (last) {
                    if (i === last.index) cls += last.good ? " good" : " bad";
                    if (last.good && i === s.q.answerIndex) cls += " good";
                }
                if (cheats.reveal && s.phase === "play" && !s.locked && (!isRace() || s.turn === mySeat()) && i === s.q.answerIndex) cls += " hint";
                if (s.phase !== "play" || s.locked || (isRace() && s.turn !== mySeat())) cls += " dim";
                b.className = cls;
            });
        }
        const last = s && s.last && s.last.seq === s.seq ? s.last : null;
        if (last && last.skip) { fbEl.textContent = "Skipped"; fbEl.className = "alx-fb"; }
        else if (last && last.good) {
            fbEl.textContent = "Yes · " + s.q.target + " — " + ALPHABET[idx(s.q.target)].name;
            fbEl.className = "alx-fb good";
        } else if (last) {
            fbEl.textContent = s.mode === "learn" ? "Not quite — try again" : "Not quite";
            fbEl.className = "alx-fb bad";
        } else { fbEl.textContent = ""; fbEl.className = "alx-fb"; }

        const panelHidden = helpOpen || paused;
        ovOver.hidden = panelHidden || !(s && s.phase === "over");
        ovCheat.hidden = panelHidden || !cheatOpen;
        ovWrite.hidden = panelHidden || !writeOpen;
        ovHelp.hidden = !helpOpen;
        ovPause.hidden = !paused;
        if (!ovOver.hidden) buildOver();

        if (soundBtn.dataset.iconState !== String(soundOn)) {
            soundBtn.dataset.iconState = String(soundOn);
            const label = soundBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = soundOn ? "Sound" : "Muted";
            const ico = soundBtn.querySelector("svg");
            if (ico) ico.outerHTML = iconSVG(soundOn ? "volume" : "volumeX", { size: 14 });
        }
        soundBtn.classList.toggle("on", soundOn);
        const pauseBtn = $("[data-pause-btn]");
        if (pauseBtn) {
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                kit.setButton("pause", { label: paused ? "Resume" : "Pause", icon: want });
            }
        }
        root.querySelectorAll("[data-cheat]").forEach((b) => {
            const on = cheats[b.dataset.cheat];
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", on);
            b.setAttribute("aria-pressed", String(on));
            if (b.dataset.cheat === "freeze") b.disabled = !s || s.mode !== "challenge";
            if (b.dataset.cheat === "botweak") b.disabled = !s || s.mode !== "bot";
        });
        const dis = (sel, cond) => { const b = root.querySelector(sel); if (b) b.disabled = cond; };
        dis('[data-act="cheat-time"]', !s || s.mode !== "challenge" || s.phase !== "play");
        dis('[data-act="cheat-learn"]', !s || s.mode !== "learn" || s.phase !== "play");
        dis('[data-act="cheat-win"]', !s || s.phase !== "play");
        root.querySelectorAll('[data-act="cheat-skip"]').forEach((b) => {
            b.disabled = !s || s.phase !== "play" || s.locked || (isRace() && s.turn !== mySeat());
        });
    }

    function render() {
        const s = state;
        const key = s ? [s.phase, s.mode, s.seq, s.seatSwap, s.q ? s.q.type : "-"].join("|") : "null";
        if (key !== renderKey) { renderKey = key; buildBoard(); }
        updateDynamic();
    }

    function publish() {
        render();
        if (online && room.isHost) Promise.resolve(state).catch(console.warn);
    }

    /* ---------- timers & bot ---------- */
    function stopAllTimers() {
        if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
        if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; }
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    }
    function startTick() {
        if (tickTimer) clearInterval(tickTimer);
        tickTimer = setInterval(() => {
            if (!state || state.phase !== "play" || state.mode !== "challenge" || cheats.freeze || paused) return;
            state.timeLeft = Math.max(0, state.timeLeft - 0.25);
            if (state.timeLeft <= 0) finish(null);
            else render();
        }, 250);
    }
    function scheduleAdvance(ms) {
        if (advanceTimer) clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => {
            if (!state || state.phase !== "play") return;
            if (isRace()) state.turn = 1 - state.turn;
            state.seq++;
            state.q = buildQuestion(state.mode, state.learned, Math.random);
            state.locked = false; state.last = null;
            publish(); scheduleBot(); scheduleAuto();
        }, ms);
    }
    function scheduleBot() {
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        if (!state || state.mode !== "bot" || state.phase !== "play" || state.locked || state.turn !== botSeat()) return;
        const acc = cheats.botweak ? 0.06 : 0.72;
        const delay = cheats.botweak ? 2600 + Math.random() * 1800 : 1100 + Math.random() * 1500;
        const seq = state.seq;
        botTimer = setTimeout(() => {
            if (!state || state.phase !== "play" || state.seq !== seq || state.locked || state.turn !== botSeat()) return;
            const good = Math.random() < acc;
            if (state.q.type === "write") {
                applyAction({ type: "write", seq, coverage: good ? 1 : 0.2 }, botSeat());
            } else {
                let i = state.q.answerIndex;
                if (!good) {
                    const wrongs = [0, 1, 2, 3].filter((x) => x !== state.q.answerIndex);
                    i = wrongs[Math.floor(Math.random() * wrongs.length)];
                }
                applyAction({ type: "pick", seq, index: i }, botSeat());
            }
        }, delay);
    }
    function scheduleAuto() {
        if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
        if (!cheats.auto || !state || state.phase !== "play" || state.locked || state.turn !== mySeat()) return;
        const seq = state.seq;
        autoTimer = setTimeout(() => {
            if (!state || state.phase !== "play" || state.seq !== seq || state.locked || state.turn !== mySeat()) return;
            if (state.q.type === "write") submitAction({ type: "write", seq, coverage: 1 });
            else submitAction({ type: "pick", seq, index: state.q.answerIndex });
        }, 800);
    }

    /* ---------- alur permainan ---------- */
    function doStart(m) {
        stopAllTimers();
        const race = m === "bot" || m === "versus";
        state = initialState(m);
        state.phase = "play";
        state.seatSwap = race && Math.random() < 0.5;   /* acak posisi P1/P2 */
        state.first = race ? (Math.random() < 0.5 ? 0 : 1) : 0; /* acak giliran pertama */
        state.turn = state.first;
        state.seq = 1;
        state.q = buildQuestion(m, state.learned, Math.random);
        publish();
        if (m === "challenge") startTick();
        scheduleBot(); scheduleAuto();
    }
    function finish(winnerSeat) {
        stopAllTimers();
        state.phase = "over"; state.winner = winnerSeat; state.locked = true;
        const n = state.learned.filter(Boolean).length;
        if (state.mode === "learn") state.reason = "All 26 letters learned · " + state.wrong + " slip" + (state.wrong === 1 ? "" : "s");
        else if (state.mode === "challenge")
            state.reason = winnerSeat === null
                ? state.scores[0] + "/" + CHALLENGE_TARGET + " correct. Time is up."
                : CHALLENGE_TARGET + " correct · " + Math.ceil(state.timeLeft) + "s left";
        else state.reason = "P1 " + state.scores[0] + " — " + state.scores[1] + " P2" + (winnerSeat === mySeat() ? " · you win" : "");
        overKey = "";
        publish();
    }
    function resolve(good, actor, index) {
        state.last = { seq: state.seq, seat: actor, index, good };
        if (good) {
            if (state.mode === "learn") state.learned[idx(state.q.target)] = true;
            else state.scores[actor]++;
            say(ALPHABET[idx(state.q.target)].name);
            state.locked = true;
            const won = state.mode === "learn" ? state.learned.every(Boolean)
                : state.mode === "challenge" ? state.scores[actor] >= CHALLENGE_TARGET
                    : state.scores[actor] >= RACE_TARGET;
            publish();
            if (won) {
                if (advanceTimer) clearTimeout(advanceTimer);
                advanceTimer = setTimeout(() => finish(actor), 650);
            } else scheduleAdvance(750);
        } else {
            state.wrong++;
            if (state.mode === "learn") { publish(); } /* boleh coba lagi */
            else if (state.mode === "challenge") {
                state.timeLeft = Math.max(0, state.timeLeft - 4);
                state.locked = true; publish();
                if (state.timeLeft <= 0) {
                    if (advanceTimer) clearTimeout(advanceTimer);
                    advanceTimer = setTimeout(() => finish(null), 400);
                } else scheduleAdvance(650);
            } else { state.locked = true; publish(); scheduleAdvance(750); }
        }
    }

    function applyAction(action, actor) {
        if (!state || !action) return;
        const hostOnly = online && actor !== seatOf(0);
        switch (action.type) {
            case "again": if (!hostOnly) doStart(state.mode); return;
            case "pick": {
                if (state.phase !== "play" || state.locked || actor !== state.turn) return;
                if (action.seq !== state.seq || !state.q || state.q.type === "write") return;
                const i = action.index;
                if (!Number.isInteger(i) || i < 0 || i > 3) return;
                resolve(isCorrect(state.q, state.q.options[i]), actor, i); break;
            }
            case "write": {
                if (state.phase !== "play" || state.locked || actor !== state.turn) return;
                if (action.seq !== state.seq || !state.q || state.q.type !== "write") return;
                resolve(Number(action.coverage) >= WRITE_PASS, actor, -1); break;
            }
            case "skip": {
                if (state.phase !== "play" || state.locked || actor !== state.turn || action.seq !== state.seq) return;
                state.last = { seq: state.seq, seat: actor, index: -1, good: false, skip: true };
                state.locked = true; publish(); scheduleAdvance(400); break;
            }
            case "cheat-time":
                if (state.mode === "challenge" && state.phase === "play") { state.timeLeft += 15; publish(); }
                return;
            case "cheat-learn": {
                if (state.mode !== "learn" || state.phase !== "play") return;
                let added = 0;
                for (let i = 0; i < 26 && added < 5; i++) if (!state.learned[i]) { state.learned[i] = true; added++; }
                if (state.learned.every(Boolean)) finish(actor); else publish();
                return;
            }
            case "cheat-win": {
                if (state.phase !== "play") return;
                if (state.mode === "learn") state.learned.fill(true);
                else state.scores[actor] = state.mode === "challenge" ? CHALLENGE_TARGET : RACE_TARGET;
                finish(actor); return;
            }
            default: return;
        }
        scheduleBot(); scheduleAuto();
    }

    function submitAction(action) {
        if (online && !room.isHost) { Promise.resolve(action).catch(console.warn); return; }
        applyAction(action, mySeat());
    }

    function pickByIndex(i) {
        if (!state || state.phase !== "play" || state.locked || state.turn !== mySeat()) return;
        if (!state.q || state.q.type === "write") return;
        submitAction({ type: "pick", seq: state.seq, index: i });
    }
    function toggleCheat(name) {
        if (!(name in cheats)) return;
        if (name === "freeze" && (!state || state.mode !== "challenge")) return;
        if (name === "botweak" && (!state || state.mode !== "bot")) return;
        cheats[name] = !cheats[name];
        scheduleAuto(); scheduleBot(); render();
    }

    /* ---------- input: mouse / touch ---------- */
    function handleClick(event) {
        if (event.target.closest("[data-help]")) { toggleHelp(); return; }
        if (event.target.closest("[data-exit]")) { stopAllTimers(); onExit(); return; }
        const pick = event.target.closest("[data-pick],[data-vpick]");
        if (pick) { pickByIndex(Number(pick.dataset.pick ?? pick.dataset.vpick)); return; }
        const ch = event.target.closest("[data-cheat]");
        if (ch) { toggleCheat(ch.dataset.cheat); return; }
        const act = event.target.closest("[data-act]");
        if (!act) return;
        switch (act.dataset.act) {
            case "again": submitAction({ type: "again" }); break;
            case "restart": submitAction({ type: "again" }); break;
            case "help-close": toggleHelp(false); break;
            case "pause": togglePause(); break;
            case "resume": togglePause(false); break;
            case "write": openWrite(); break;
            case "sound": soundOn = !soundOn; if (!soundOn && typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); render(); break;
            case "cheat": cheatOpen = !cheatOpen; render(); break;
            case "cheat-close": cheatOpen = false; render(); break;
            case "cheat-time": submitAction({ type: "cheat-time" }); break;
            case "cheat-skip": if (state && state.phase === "play") submitAction({ type: "skip", seq: state.seq }); break;
            case "cheat-learn": submitAction({ type: "cheat-learn" }); break;
            case "cheat-win": submitAction({ type: "cheat-win" }); break;
            case "write-close": writeOpen = false; render(); break;
            case "write-replay": buildGuide(); break;
            case "write-prev": guideLetter = ALPHABET[(idx(guideLetter) + 25) % 26].ch; buildGuide(); break;
            case "write-next": guideLetter = ALPHABET[(idx(guideLetter) + 1) % 26].ch; buildGuide(); break;
        }
    }

    /* ---------- input: keyboard desktop ---------- */
    function handleKey(e) {
        if (!state || e.metaKey || e.ctrlKey || e.altKey) return;
        const k = e.key;
        if (helpOpen) {
            if (k === "Escape" || k === "h" || k === "H" || k === "Enter") toggleHelp(false);
            return;
        }
        if (paused) {
            if (k === "p" || k === "P" || k === "Escape" || k === "Enter") togglePause(false);
            return;
        }
        if (writeOpen) {
            if (k === "Escape") { writeOpen = false; render(); }
            else if (k === "r" || k === "R") buildGuide();
            else if (k === "ArrowLeft") { e.preventDefault(); guideLetter = ALPHABET[(idx(guideLetter) + 25) % 26].ch; buildGuide(); }
            else if (k === "ArrowRight") { e.preventDefault(); guideLetter = ALPHABET[(idx(guideLetter) + 1) % 26].ch; buildGuide(); }
            return;
        }
        if (cheatOpen) {
            if (k === "Escape" || k === "c" || k === "C") { cheatOpen = false; render(); }
            return;
        }
        if (k >= "1" && k <= "4") { pickByIndex(Number(k) - 1); return; }
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k) && optsEl.children.length) {
            e.preventDefault();
            const step = k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : k === "ArrowUp" ? -2 : 2;
            focusIdx = (focusIdx + step + optsEl.children.length) % optsEl.children.length;
            optsEl.children[focusIdx].focus();
            return;
        }
        if (e.repeat) return;
        if (k === "r" || k === "R") { submitAction({ type: "again" }); }
        else if (k === "c" || k === "C") { cheatOpen = true; render(); }
        else if (k === "w" || k === "W") openWrite();
        else if (k === "s" || k === "S") { soundOn = !soundOn; render(); }
        else if (k === "h" || k === "H") { toggleHelp(); }
        else if (k === "p" || k === "P") { togglePause(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- wiring room / lokal ---------- */
    /* Panduan tampil lebih dulu; setelah ditutup, game Learn langsung berjalan. */
    doStart("learn");

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"alphabet-learning"));
            stopAllTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            unsubs.forEach((fn) => { if (typeof fn === "function") fn(); });
            if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
            root.replaceChildren();
        },
    };
}

/* untuk unit test */
export const __test = { ALPHABET, WORDS, STROKES, rng, distractors, makeQuestion, buildQuestion, isCorrect, nextUnlearned, TYPES_ALL };