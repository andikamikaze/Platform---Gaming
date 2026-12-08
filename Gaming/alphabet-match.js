/* ==== games/alphabet-match.js ==== */
/*
 * Alphabet Match — single-player letter + picture matching (campaign).
 * Template module: export mount(root, context).
 * Register its metadata + module path in GAMES inside app.js.
 *
 * Rules: pick a letter, then its picture. Correct = +1 point.
 * Wrong = one miss, pick another letter. Match all pairs in a level to advance.
 * Levels 1-100 are fixed handcrafted sets (always solvable); level 101+ is
 * deterministic endless generator from the same letter-picture rule pool.
 * Only the picture display order is shuffled for each level.
 *
 * Controls: tap/click tiles (no virtual buttons on mobile).
 * Desktop: Tab / Arrow keys + Enter/Space, Esc = deselect,
 * C = cheat overlay, R = restart. Hover a picture to see its name.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- alphabet-match (.alm-) ---- */
.game-app[data-alm] > .game-panel[data-board]{position:relative;display:flex;flex:1 1 auto;flex-direction:column;min-height:0;overflow:hidden;padding:72px 12px 12px}
.game-app[data-alm] .gui-board-top{z-index:3}
.game-app[data-alm] [data-board] .gui-ov{z-index:4}
.game-app[data-alm] > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.alm-wrap{display:flex;flex:1 1 auto;align-items:flex-start;justify-content:center;min-height:0;width:100%;overflow:auto}
.alm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(6px,1.2vw,12px);width:100%;max-width:720px;margin:0 auto}
.alm-col{display:grid;grid-auto-rows:minmax(48px,auto);gap:8px;min-width:0}
.alm-tile{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:600 13px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;touch-action:manipulation;transition:border-color .15s,background .15s}
.alm-tile:not(:disabled):hover{border-color:var(--gui-accent);background:var(--gui-surface-soft)}
.alm-tile.sel{border-color:var(--gui-accent);background:var(--gui-accent-soft);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.alm-tile.done{opacity:.55;cursor:default}
.alm-tile.err{border-color:var(--gui-red);color:var(--gui-red)}
.alm-tile.pop{animation:almPop .3s ease-out}
@keyframes almPop{0%{transform:scale(.9)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
.alm-big{min-width:1ch;text-align:center;font-size:18px;font-weight:800}
.alm-sub,.alm-name{font-size:11px;color:var(--gui-muted)}
.alm-tile svg{flex:none;width:24px;height:24px;color:var(--gui-ink)}
.alm-grid.reveal .alm-name{color:var(--gui-accent)}
.alm-scores{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
.alm-score{display:inline-flex;align-items:baseline;gap:5px;padding:2px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface-soft);white-space:nowrap}
.alm-score.on{border-color:var(--gui-accent)}
.alm-who,.alm-mini{font:600 10px/1.4 ui-monospace,monospace;color:var(--gui-muted)}
.alm-mini{font-size:9px}
.alm-score b{color:var(--gui-ink);font-size:12px;font-variant-numeric:tabular-nums}
.alm-waiting{padding:32px;text-align:center;color:var(--gui-muted)}
@media (max-width:640px){
  .game-app[data-alm] > .game-panel[data-board]{padding:68px 8px 8px}
  .game-app[data-alm] > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,560px)}
}
`;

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
const ALL_LETTERS = Object.keys(WORDS);

/* ---------- campaign progress (versioned; legacy keys cleaned) ---------- */
const PROGRESS_KEY = "alphabetMatchCampaign_v1";
const LEGACY_PROGRESS_KEYS = ["alphabetMatchBest", "alphabetMatchProgress", "alphabet-match-best"];

function clearLegacyProgress() {
    try {
        for (const k of LEGACY_PROGRESS_KEYS) localStorage.removeItem(k);
    } catch (_) { /* ignore */ }
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { bestLevel: 1 };
        const p = JSON.parse(raw);
        const bestLevel = Number.isFinite(p && p.bestLevel) ? Math.max(1, Math.floor(p.bestLevel)) : 1;
        return { bestLevel };
    } catch (_) {
        return { bestLevel: 1 };
    }
}

function saveProgress(bestLevel) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({ v: 1, bestLevel: Math.max(1, Math.floor(bestLevel)) }));
    } catch (_) { /* ignore */ }
}

/* ---------- 100 handcrafted predefined levels (static, in-file) ---------- */
/* Each level is a curated set of letter-picture pairs. Difficulty ramps by set
   size and by mixing less-adjacent letters. Level 101+ uses seeded generator. */
const LEVELS = [
    { letters: "AB" },      // 1  intro: 2 familiar letters
    { letters: "CD" },      // 2
    { letters: "EF" },      // 3
    { letters: "GH" },      // 4
    { letters: "IJ" },      // 5
    { letters: "KL" },      // 6
    { letters: "MN" },      // 7
    { letters: "OP" },      // 8
    { letters: "QR" },      // 9
    { letters: "ST" },      // 10
    { letters: "UV" },      // 11
    { letters: "WX" },      // 12
    { letters: "YZ" },      // 13 end of alphabet pairs
    { letters: "ACE" },     // 14 3-pair sets begin (spaced)
    { letters: "BDF" },     // 15
    { letters: "GHI" },     // 16
    { letters: "JKL" },     // 17
    { letters: "MNO" },     // 18
    { letters: "PQR" },     // 19
    { letters: "STU" },     // 20
    { letters: "VWX" },     // 21
    { letters: "YZA" },     // 22 wrap-around
    { letters: "CFL" },     // 23 mixed
    { letters: "DIO" },     // 24
    { letters: "EHR" },     // 25
    { letters: "KNT" },     // 26
    { letters: "MPU" },     // 27
    { letters: "QSW" },     // 28
    { letters: "BGJ" },     // 29
    { letters: "AXY" },     // 30
    { letters: "ABCD" },    // 31 4-pair sets begin
    { letters: "EFGH" },    // 32
    { letters: "IJKL" },    // 33
    { letters: "MNOP" },    // 34
    { letters: "QRST" },    // 35
    { letters: "UVWX" },    // 36
    { letters: "YZAB" },    // 37
    { letters: "CDEF" },    // 38
    { letters: "GHIJ" },    // 39
    { letters: "KLMN" },    // 40
    { letters: "OPQR" },    // 41
    { letters: "STUV" },    // 42
    { letters: "WXYZ" },    // 43
    { letters: "AEIM" },    // 44 spaced mix
    { letters: "BFJN" },    // 45
    { letters: "CGKO" },    // 46
    { letters: "DHLP" },    // 47
    { letters: "QTXZ" },    // 48
    { letters: "RSUY" },    // 49
    { letters: "AJKW" },    // 50
    { letters: "ABCDE" },   // 51 5-pair sets begin
    { letters: "FGHIJ" },   // 52
    { letters: "KLMNO" },   // 53
    { letters: "PQRST" },   // 54
    { letters: "UVWXY" },   // 55
    { letters: "ZABCD" },   // 56
    { letters: "EFGHK" },   // 57
    { letters: "IJLMN" },   // 58
    { letters: "OPQRV" },   // 59
    { letters: "STUWX" },   // 60
    { letters: "ACFHO" },   // 61 mixed
    { letters: "BDGIQ" },   // 62
    { letters: "EJLRT" },   // 63
    { letters: "KMPSU" },   // 64
    { letters: "NVWYZ" },   // 65
    { letters: "AHMUX" },   // 66
    { letters: "BINSY" },   // 67
    { letters: "CJOTZ" },   // 68
    { letters: "DEKPW" },   // 69
    { letters: "FGLQR" },   // 70
    { letters: "ABCDEF" },  // 71 6-pair sets begin
    { letters: "GHIJKL" },  // 72
    { letters: "MNOPQR" },  // 73
    { letters: "STUVWX" },  // 74
    { letters: "YZABCD" },  // 75
    { letters: "EFGHIJ" },  // 76
    { letters: "KLMNOP" },  // 77
    { letters: "QRSTUV" },  // 78
    { letters: "WXYZAB" },  // 79
    { letters: "CDEFGH" },  // 80
    { letters: "AEGIKM" },  // 81 spaced mix
    { letters: "BFHJLN" },  // 82
    { letters: "CGKOSW" },  // 83
    { letters: "DHLPVX" },  // 84
    { letters: "EIMQTY" },  // 85
    { letters: "FJNRUZ" },  // 86
    { letters: "ADGJMP" },  // 87
    { letters: "BEHKNS" },  // 88
    { letters: "CFILOR" },  // 89
    { letters: "QTUVWZ" },  // 90
    { letters: "ABCDEFG" }, // 91 7-pair sets
    { letters: "HIJKLMN" }, // 92
    { letters: "OPQRSTU" }, // 93
    { letters: "VWXYZAB" }, // 94
    { letters: "CDEFGHI" }, // 95
    { letters: "ABCDEFGH" },// 96 8-pair sets (finale)
    { letters: "IJKLMNOP" }, // 97
    { letters: "QRSTUVWX" }, // 98
    { letters: "YZABCDEF" }, // 99
    { letters: "ADGJMQTW" }, // 100 mixed 8-pair finale
];

/* ---------- deterministic endless generator for level 101+ ---------- */
function seededRandom(seed) {
    let t = (seed >>> 0) || 1;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), t | 1);
        r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function pickN(arr, n, rnd) {
    const pool = arr.slice();
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, Math.max(1, Math.min(n, pool.length)));
}

function generateEndlessLevel(levelNum) {
    // Deterministic per levelNum: same level number => same curated-feeling set.
    const rnd = seededRandom((levelNum * 2654435761) ^ 0xA53C9E);
    // Gradually increase size: 6..10 pairs, cycling with slight variation.
    const base = 6 + ((levelNum - 101) % 5); // 6..10
    const bonus = ((levelNum - 101) % 7 === 0) ? 1 : 0;
    const count = Math.min(12, base + bonus);
    const letters = pickN(ALL_LETTERS, count, rnd).sort().join("");
    return { letters, endless: true };
}

function getLevelDef(levelNum) {
    if (levelNum >= 1 && levelNum <= LEVELS.length) return LEVELS[levelNum - 1];
    return generateEndlessLevel(levelNum);
}

function levelLetters(levelNum) {
    return getLevelDef(levelNum).letters.split("");
}
function levelWords(levelNum) {
    return levelLetters(levelNum).map((l) => WORDS[l]);
}

function shuffle(a) {
    const arr = a.slice();
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
const iconSvg = (w) =>
    '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ICONS[w] + "</svg>";

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"alphabet-match"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    /* local-only UI flags */
    let destroyed = false;
    let cheatsOpen = false;
    let reveal = false;
    let lastPulse = 0;
    let didFocus = false;
    let helpOpen = true, paused = false; /* panduan internal otomatis setiap kali masuk game */

    const $ = (s) => root.querySelector(s);

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        render();
    }
    function focusHelp() {
        const primary = ov.help && ov.help.querySelector(".gui-primary");
        if (primary && !ov.help.contains(document.activeElement)) primary.focus({ preventScroll: true });
    }

    function initialState() {
        const progress = loadProgress();
        return {
            v: 2,
            levelNum: 1,
            order: shuffle(levelWords(1)), /* urutan tampil gambar saja */
            matched: [],
            sel: null,
            score: 0,
            misses: 0,
            phase: "play", /* play | over */
            pulse: { n: 0, kind: "", word: "", letter: "" },
            bestLevel: progress.bestLevel || 1,
        };
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "alm",
      boardClass: "alm-arena",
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
          const wrap = mk("div", { class: "alm-wrap" }, board);
          const tiles = mk("div", { class: "alm-grid", "data-tiles": "" }, wrap);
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
          ],
          cardActions: [
            { key: "cheatact", value: "pair", label: "Match one pair (+1 score)" },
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
              "A correct match scores a point; a wrong one counts as a miss.",
              "Clear each level to advance. Levels 1-100 are handcrafted; level 101+ is endless.",
            ] },
            { title: "Desktop", items: [
              "Click a letter, then its picture. Hover a picture to see its name.",
              '<span class="gui-kbd">Tab</span> / arrows to move, <span class="gui-kbd">Enter</span> or <span class="gui-kbd">Space</span> to select, <span class="gui-kbd">Esc</span> to deselect.',
              '<span class="gui-kbd">C</span> cheats • <span class="gui-kbd">R</span> restart • <span class="gui-kbd">P</span> pause • <span class="gui-kbd">H</span> help.',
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
        if (!state) return "Ready";
        if (state.phase === "over") return "Level complete!";
        return state.sel
            ? "Find the picture for \u201C" + state.sel + "\u201D"
            : "Pick a letter";
    }

    function render() {
        const sub = $("[data-sub]");
        const status = $("[data-status]");
        const scoresEl = $("[data-scores]"), levelInfoEl = $("[data-levelinfo]");
        if (!tilesEl) return;

        status.textContent = statusText();
        ui.setChip("round", state ? state.levelNum : 1);
        ui.setChip("score", state ? state.score : 0);
        if (pauseBtn) {
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: want });
                pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
                pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
            }
        }

        const letters = levelLetters(state.levelNum);
        const matched = new Set(state.matched);
        const fresh = state.pulse.n !== lastPulse;
        lastPulse = state.pulse.n;

        const totalLabel = state.levelNum <= LEVELS.length ? ("/" + LEVELS.length) : " (Endless)";
        sub.textContent = state.phase === "over"
            ? "All pairs matched."
            : "Level " + state.levelNum + totalLabel + " • " + letters.join(" ");

        /* keep keyboard focus across re-renders */
        const ae = document.activeElement;
        const keepKey = ae && root.contains(ae) && ae.dataset ? ae.dataset.key : null;

        const scoresHtml =
            '<div class="alm-scores"><div class="alm-score">' +
            '<span class="alm-who">Score</span><b>' + state.score + "</b>" +
            '<span class="alm-mini">' + state.misses + " miss" + (state.misses === 1 ? "" : "es") + "</span>" +
            "</div></div>";

        if (scoresEl) scoresEl.innerHTML = scoresHtml;
        if (levelInfoEl) levelInfoEl.innerHTML = "<span>Level " + state.levelNum + totalLabel + "</span><b>" +
            state.matched.length + "/" + letters.length + "</b><span>pairs</span>";

        const lettersHtml = letters.map((L, i) => {
            const done = matched.has(WORDS[L]);
            const sel = state.sel === L && !done;
            const pop = fresh && state.pulse.kind === "match" && state.pulse.letter === L;
            return '<button type="button" class="alm-tile' + (done ? " done" : "") + (sel ? " sel" : "") + (pop ? " pop" : "") +
                '" data-act="letter" data-letter="' + L + '" data-key="l' + i + '" data-col="0" data-row="' + i +
                '" aria-label="Letter ' + L + '"' + (done ? " disabled" : "") + ">" +
                '<span class="alm-big">' + L + '</span><span class="alm-sub">' + (done ? LABEL[WORDS[L]] : "") + "</span></button>";
        }).join("");

        const picsHtml = state.order.map((w, i) => {
            const done = matched.has(w);
            const err = fresh && state.pulse.kind === "miss" && state.pulse.word === w;
            const pop = fresh && state.pulse.kind === "match" && state.pulse.word === w;
            return '<button type="button" class="alm-tile' + (done ? " done" : "") + (err ? " err" : "") + (pop ? " pop" : "") +
                '" data-act="pic" data-word="' + w + '" data-key="p' + i + '" data-col="1" data-row="' + i +
                '" title="' + LABEL[w] + '" aria-label="' + LABEL[w] + '"' + (done ? " disabled" : "") + ">" +
                iconSvg(w) + '<span class="alm-name">' + LABEL[w] + "</span></button>";
        }).join("");

        tilesEl.className = "alm-grid" + (reveal ? " reveal" : "");
        tilesEl.innerHTML = '<div class="alm-col">' + lettersHtml + "</div>" + '<div class="alm-col">' + picsHtml + "</div>";

        /* overlays (kit-generated, siblings of the board content) */
        const overVisible = state.phase === "over" && !helpOpen && !paused;
        ov.over.hidden = !overVisible;
        if (overVisible) {
            overTitleEl.textContent = "Level complete!";
            overSubEl.textContent = "Score " + state.score + " • Misses " + state.misses;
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
            const pair = root.querySelector('[data-cheatact="pair"]');
            const clear = root.querySelector('[data-cheatact="clear"]');
            if (pair) pair.disabled = over;
            if (clear) clear.disabled = over;
        }
        ov.help.hidden = !helpOpen;
        ov.pause.hidden = !paused || helpOpen;

        /* seluruh fokus keyboard berada di dalam modal panduan */
        if (helpOpen) { focusHelp(); return; }

        /* restore / initial focus for keyboard users */
        const focusEl = (key) => {
            const el = key && root.querySelector('[data-key="' + key + '"]');
            if (el && !el.disabled) { el.focus({ preventScroll: true }); return true; }
            return false;
        };
        if (!focusEl(keepKey)) {
            const first = root.querySelector('.alm-tile[data-col="0"]:not(:disabled)');
            const active = document.activeElement;
            if (first && (!didFocus ? active === document.body || root.contains(active) : keepKey)) {
                first.focus({ preventScroll: true });
            }
        }
        didFocus = true;
    }

    function publish() {
        render();
    }

    /* ---------------- game logic (lokal, single player) ---------------- */
    function persistProgress() {
        const reached = Math.max(state.bestLevel || 1, state.levelNum);
        state.bestLevel = reached;
        saveProgress(reached);
    }

    function maybeAdvance() {
        const letters = levelLetters(state.levelNum);
        if (state.matched.length < letters.length) return;
        // Level cleared: advance to next level (101+ is endless generator).
        const next = state.levelNum + 1;
        state.bestLevel = Math.max(state.bestLevel || 1, next);
        saveProgress(state.bestLevel);
        state.levelNum = next;
        state.order = shuffle(levelWords(state.levelNum));
        state.matched = [];
        state.sel = null;
        // phase stays "play" (endless after 100)
    }

    function applyAction(action) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        const t = action.type;

        if (t === "restart") {
            cheatsOpen = false;
            const best = (state && state.bestLevel) || loadProgress().bestLevel || 1;
            state = initialState();
            state.bestLevel = Math.max(state.bestLevel, best);
            publish();
            return;
        }
        if (state.phase !== "play") return;

        if (t === "cheat-pair" || t === "cheat-clear") {
            const remaining = levelLetters(state.levelNum).filter((L) => !state.matched.includes(WORDS[L]));
            if (!remaining.length) return;
            const take = t === "cheat-pair" ? remaining.slice(0, 1) : remaining;
            for (const L of take) { state.matched.push(WORDS[L]); state.score++; }
            const last = take[take.length - 1];
            state.sel = null;
            state.pulse = { n: state.pulse.n + 1, kind: "match", word: WORDS[last], letter: last };
            maybeAdvance();
            publish();
            return;
        }

        if (t === "clear") {
            state.sel = null;
            publish();
            return;
        }
        if (t === "pick-letter") {
            const L = action.letter;
            if (!levelLetters(state.levelNum).includes(L) || state.matched.includes(WORDS[L])) return;
            state.sel = state.sel === L ? null : L; /* tap again to deselect */
            publish();
            return;
        }
        if (t === "pick-pic") {
            const w = action.word;
            if (!state.sel || !state.order.includes(w) || state.matched.includes(w)) return;
            if (LETTER_OF[w] === state.sel) {
                state.matched.push(w);
                state.score++;
                state.pulse = { n: state.pulse.n + 1, kind: "match", word: w, letter: state.sel };
                state.sel = null;
                maybeAdvance();
            } else {
                state.misses++;
                state.pulse = { n: state.pulse.n + 1, kind: "miss", word: w, letter: state.sel };
                state.sel = null;
            }
            publish();
        }
    }

    function submitAction(action) {
        applyAction(action);
    }

    /* ---------------- input: mouse / touch (no virtual buttons) ---------------- */
    function handleClick(event) {
        if (event.target.closest && event.target.closest("[data-help]")) { toggleHelp(); return; }
        const el = event.target.closest ? event.target.closest("[data-exit],[data-act]") : null;
        if (!el || el.disabled) return;
        if (helpOpen && !(el.closest && el.closest('[data-ov="help"]'))) return; /* modal panduan menahan input */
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
            else if (state.sel) submitAction({ type: "clear" });
            return;
        }
        const inRoot = root.contains(document.activeElement);
        if ((event.key === "h" || event.key === "H") && inRoot) { toggleHelp(); event.preventDefault(); return; }
        if ((event.key === "p" || event.key === "P") && inRoot) { togglePause(); event.preventDefault(); return; }
        if ((event.key === "c" || event.key === "C") && (inRoot || cheatsOpen)) {
            cheatsOpen = !cheatsOpen; render(); event.preventDefault(); return;
        }
        if ((event.key === "r" || event.key === "R") && inRoot) {
            submitAction({ type: "restart" });
            event.preventDefault(); return;
        }
        if (!inRoot) return;
        const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        const d = dirs[event.key];
        if (!d) return; /* Enter/Space activate focused buttons natively */
        event.preventDefault();
        const cur = document.activeElement.closest ? document.activeElement.closest(".alm-tile") : null;
        if (!cur) { focusTile(0, 0); return; }
        const col = Math.min(1, Math.max(0, +cur.dataset.col + d[0]));
        const rows = col === 0 ? levelLetters(state.levelNum).length : state.order.length;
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

    clearLegacyProgress();
    state = initialState();
    publish();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"alphabet-match"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}
