/*
  shape-sorter.js — Shape Sorter (kategori: kids)
  Mengikuti template: export const META + export function mount(root, context).
  Setelah menambah/mengubah file ini, jalankan: node tools/build-games-manifest.mjs

  Mode:
  - mode "ai"   : race melawan bot (giliran pertama diacak tiap match).
  - mode "room" : multiplayer host-authoritative (kursi P1/P2 diacak tiap match).
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
.shs{--ink:var(--gui-ink);--mut:var(--gui-muted);--acc:var(--gui-accent);--line:var(--gui-line);--card:var(--gui-surface);--bg:var(--gui-surface-soft,var(--gui-surface));--good:var(--gui-green);--bad:var(--gui-red)}
.shs,.shs *{box-sizing:border-box}
.shs [hidden]{display:none!important}
.shs .shs-board{position:relative;display:flex;flex-direction:column;min-height:340px;padding-top:56px;overflow:hidden;aspect-ratio:14/9}
.shs.game-fill > .shs-board{aspect-ratio:auto;flex:1 1 auto}
.shs .shs-svg{display:block;flex:1 1 auto;min-height:0;width:100%;height:auto;user-select:none;-webkit-user-select:none;font-family:inherit}
.shs .shs-bin{cursor:pointer;touch-action:manipulation}
.shs .shs-bin .shs-bin-bg{fill:var(--card);stroke:var(--line);stroke-width:1.5;transition:stroke .16s ease,fill .16s ease}
.shs .shs-bin:hover .shs-bin-bg{stroke:var(--acc);fill:color-mix(in srgb,var(--acc) 6%,var(--card))}
.shs .shs-bin.shs-locked{cursor:default}
.shs .shs-bin.shs-locked:hover .shs-bin-bg{stroke:var(--line);fill:var(--card)}
.shs .shs-bin.shs-good .shs-bin-bg{fill:color-mix(in srgb,var(--good) 12%,var(--card));stroke:var(--good);animation:shsFlash .55s ease}
.shs .shs-bin.shs-bad .shs-bin-bg{fill:color-mix(in srgb,var(--bad) 10%,var(--card));stroke:var(--bad);animation:shsFlash .55s ease}
.shs .shs-item{animation:shsIn .35s ease both}
.shs .shs-ghost{animation:shsGhost .55s cubic-bezier(.45,.05,.7,.4) both;pointer-events:none}
.shs .shs-ring{animation:shsRing 1.1s linear infinite}
.shs .shs-toast{position:absolute;left:50%;top:60px;z-index:2;transform:translateX(-50%) translateY(-6px);opacity:0;pointer-events:none;
  background:var(--ink);color:var(--gui-surface,#fff);font-size:12px;font-weight:700;border-radius:9px;padding:6px 12px;transition:opacity .2s ease,transform .2s ease;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis}
.shs .shs-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.shs .shs-hint{margin:0 2px 6px;font-size:12px;color:var(--mut);font-weight:600;text-align:center;min-height:18px;line-height:1.45}
.shs .shs-hint b{color:var(--acc)}
.shs .shs-vbar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.shs .shs-vbtn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:56px;
  background:var(--card);border:1px solid var(--line);border-radius:12px;cursor:pointer;font-family:inherit;
  touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:border-color .16s ease,transform .05s ease;padding:6px 4px}
.shs .shs-vbtn:hover{border-color:var(--acc)}
.shs .shs-vbtn:active{transform:translateY(1px)}
.shs .shs-vbtn.shs-vlock{opacity:.55}
.shs .shs-vkey{font-size:9.5px;font-weight:800;color:var(--mut);letter-spacing:.5px}
.shs .shs-vlabel{font-size:12.5px;font-weight:800;color:var(--ink);letter-spacing:.5px;display:flex;align-items:center;gap:5px;justify-content:center;flex-wrap:wrap}
.shs .shs-vdot{width:11px;height:11px;border-radius:50%;display:inline-block;flex:none}
.shs .shs-hearts{display:inline-flex;gap:1px;align-items:center}
.shs .shs-live{border-color:var(--acc)!important;color:var(--acc)!important}
.shs .shs-live b{color:var(--acc)}
.shs .shs-coin{background:color-mix(in srgb,var(--acc) 10%,var(--card));border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:700;color:var(--acc);margin:8px 0}
.shs .shs-leg{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--mut);padding:4px 0;line-height:1.4}
.shs .shs-leg b{color:var(--ink)}
.shs .shs-leg-ic{flex:0 0 74px;text-align:center;font-size:11px;font-weight:800;color:var(--acc);background:color-mix(in srgb,var(--acc) 10%,var(--card));border-radius:8px;padding:5px 2px;letter-spacing:1px}
.shs .shs-note{font-size:11px;color:var(--mut);line-height:1.45}
.shs .shs-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}
.shs .shs-stat{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--mut)}
.shs .shs-stat b{display:block;font-size:16px;color:var(--ink);margin-bottom:2px}
.shs.shs-shake [data-board],.shs .shs-shake{animation:shsShake .4s ease}
@keyframes shsIn{from{transform:translateY(-14px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes shsGhost{0%{transform:translate(0,0);opacity:1}40%{transform:translate(calc(var(--dx)*.5),-26px);opacity:1}100%{transform:translate(var(--dx),var(--dy));opacity:0}}
@keyframes shsFlash{0%{stroke-width:1.5}40%{stroke-width:4}100%{stroke-width:1.5}}
@keyframes shsShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-7px)}55%{transform:translateX(6px)}80%{transform:translateX(-3px)}}
@keyframes shsRing{to{stroke-dashoffset:-26}}
@media (max-width:560px){
  .shs .shs-vbar{gap:4px}
  .shs .shs-stats{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){.shs *{animation:none!important;transition-duration:.01ms!important}}
`;

export const META = {
    id: "shape-sorter", // harus sama dengan nama file (tanpa .js)
    name: "Shape Sorter",
    category: "kids",
    catLabel: "Kids",
    desc: "Race a rival: solve each shape puzzle and tap the matching bin. First to 8 points wins — wrong picks cost hearts!",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="14" r="8"/><rect x="29" y="6" width="16" height="16" rx="3"/><path d="M13 44l9-15 9 15z"/><path stroke-width="2.5" d="M38 31l2 5.3 5.6 .2 -4.4 3.5 1.5 5.4 -4.7 -3.1 -4.7 3.1 1.5 -5.4 -4.4 -3.5 5.6 -.2z"/></svg>',
    bg: ["#fbcfe8", "#f9a8d4"],
    bestKey: "shapeSorterBestStreak",
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    /* roleIndex: 0 = host / pemain lokal, 1 = guest / bot (basis template).
       Kursi pertandingan (P1/P2) diacak oleh host di state.seats. */
    const roleIndex = online && !room.isHost ? 1 : 0;
    let roomData = (room && room.room) || null;
    let state = null;
    let helpOpen = false, cheatsOpen = false, paused = false;

    /* ================= aturan murni ================= */
    const SHAPES = ["circle", "square", "triangle", "star"];
    const GLYPH = { circle: "\u25CF", square: "\u25A0", triangle: "\u25B2", star: "\u2605" };
    const COLORS = [
        { name: "RED", hex: "#ef4444" },
        { name: "ORANGE", hex: "#f97316" },
        { name: "YELLOW", hex: "#eab308" },
        { name: "GREEN", hex: "#22c55e" },
        { name: "BLUE", hex: "#3b82f6" },
        { name: "PURPLE", hex: "#8b5cf6" },
    ];
    const NUM_WORD = ["ONE", "TWO", "THREE", "FOUR"];
    const TARGET = 8;      /* poin untuk menang */
    const HEARTS = 3;      /* nyawa awal tiap pemain */
    const LEVEL_STEP = 6;  /* tiap 6 puzzle = naik level (variasi bertambah, generator 101+) */
    const BOT_ACC = 0.78;  /* akurasi bot normal */
    const BOT_ACC_DIZZY = 0.12; /* saat cheat "Clumsy bot" aktif */

    /* ---------- campaign: 100 handcrafted predefined + 101+ endless ---------- */
    const CAMPAIGN_LEVELS = 100;
    const PROGRESS_KEY = "shapeSorterCampaign_v1";
    const PROGRESS_SCHEMA = 1;

    const KIND_META = {
        shape: { label: "SHAPES", prompt: "MATCH THE SHAPE", hint: "Tap the bin with the same shape." },
        color: { label: "COLORS", prompt: "MATCH THE COLOR", hint: "Tap the bin with the same color." },
        word: { label: "WORDS", prompt: "FIND ITS NAME", hint: "Look at the shape, then tap its name." },
        count: { label: "COUNTING", prompt: "COUNT THE SHAPES", hint: "Count the shapes, then tap that number." },
        pattern: { label: "PATTERNS", prompt: "FINISH THE PATTERN", hint: "What comes next? Tap the missing shape." },
        odd: { label: "ODD ONE", prompt: "SPOT THE ODD ONE", hint: "Three are the same \u2014 tap the different one." },
    };
    const POOL_L1 = ["shape", "color"];
    const POOL_L2 = ["shape", "color", "word", "count"];
    const POOL_L3 = ["shape", "color", "word", "count", "pattern", "odd"];

    /* ---------- LEVELS data builders (handcrafted entries) ---------- */
    const COLOR = Object.fromEntries(COLORS.map((c) => [c.name, c.hex]));
    function mkShape(id, answerShape, colorName, timer) {
        const bins = SHAPES.map((s) => ({ type: "shape", value: s, label: s.toUpperCase() }));
        const answer = SHAPES.indexOf(answerShape);
        const color = COLOR[colorName];
        const meta = KIND_META.shape;
        return { id, kind: "shape", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { shape: answerShape, color }, ghost: { shape: answerShape, color } };
    }
    function mkColor(id, itemShape, colorName, timer) {
        const binColors = ["RED", "BLUE", "GREEN", "YELLOW"];
        // ensure answer color is in bins; pick 4 distinct colors
        let picks = binColors.slice();
        if (picks.indexOf(colorName) < 0) picks[3] = colorName;
        // for variety, rotate based on id
        const all4 = [["RED","BLUE","GREEN","YELLOW"],["RED","ORANGE","GREEN","PURPLE"],["BLUE","YELLOW","GREEN","PURPLE"],["RED","BLUE","YELLOW","PURPLE"],["ORANGE","BLUE","GREEN","YELLOW"],["RED","ORANGE","BLUE","GREEN"]][id % 6];
        picks = all4.indexOf(colorName) >= 0 ? all4 : [colorName, "RED", "BLUE", "GREEN"].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4);
        while (picks.length < 4) { for (const c of ["RED","ORANGE","YELLOW","GREEN","BLUE","PURPLE"]) if (picks.indexOf(c) < 0) { picks.push(c); break; } }
        picks = picks.slice(0, 4);
        const bins = picks.map((n) => ({ type: "color", value: COLOR[n], label: n }));
        const answer = picks.indexOf(colorName);
        const meta = KIND_META.color;
        return { id, kind: "color", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { shape: itemShape, color: COLOR[colorName] }, ghost: { shape: itemShape, color: COLOR[colorName] } };
    }
    function mkWord(id, shape, colorName, timer) {
        const bins = SHAPES.map((s) => ({ type: "word", value: s, label: s.toUpperCase() }));
        const answer = SHAPES.indexOf(shape);
        const color = COLOR[colorName] || "#334155";
        const meta = KIND_META.word;
        return { id, kind: "word", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { shape, color }, ghost: { shape, color } };
    }
    function mkCount(id, n, shape, colorName, timer) {
        const bins = [1, 2, 3, 4].map((k) => ({ type: "count", value: k, label: String(k), sub: NUM_WORD[k - 1] }));
        const answer = n - 1;
        const color = COLOR[colorName];
        const meta = KIND_META.count;
        return { id, kind: "count", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { n, shape, color }, ghost: { shape, color } };
    }
    function mkPattern(id, seq, next, timer) {
        const bins = SHAPES.map((s) => ({ type: "shape", value: s, label: s.toUpperCase() }));
        const answer = SHAPES.indexOf(next);
        const meta = KIND_META.pattern;
        return { id, kind: "pattern", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { seq: seq.slice() }, ghost: { shape: next, color: "#334155" } };
    }
    function mkOdd(id, cells, oddShape, colorName, timer) {
        const bins = SHAPES.map((s) => ({ type: "shape", value: s, label: s.toUpperCase() }));
        const answer = SHAPES.indexOf(oddShape);
        const color = COLOR[colorName];
        const meta = KIND_META.odd;
        return { id, kind: "odd", level: Math.ceil(id / 10), label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: timer || 0, bins, answer, item: { cells: cells.slice(), color }, ghost: { shape: oddShape, color } };
    }

    /* 100 handcrafted predefined campaign levels (static, in-file).
       L1-10 shapes, L11-20 colors, L21-30 words, L31-40 counting,
       L41-50 patterns, L51-60 odd-one-out, L61-100 mixed progression.
       101+ uses endless generator. */
    const LEVELS = [
        // 1-10: Shape matching (easy, clear colors)
        mkShape(1, "circle", "RED", 0),
        mkShape(2, "square", "BLUE", 0),
        mkShape(3, "triangle", "GREEN", 0),
        mkShape(4, "star", "YELLOW", 0),
        mkShape(5, "circle", "PURPLE", 0),
        mkShape(6, "square", "ORANGE", 0),
        mkShape(7, "triangle", "BLUE", 0),
        mkShape(8, "star", "RED", 0),
        mkShape(9, "circle", "GREEN", 0),
        mkShape(10, "triangle", "ORANGE", 0),
        // 11-20: Color matching
        mkColor(11, "circle", "RED", 0),
        mkColor(12, "square", "BLUE", 0),
        mkColor(13, "triangle", "GREEN", 0),
        mkColor(14, "star", "YELLOW", 0),
        mkColor(15, "circle", "PURPLE", 0),
        mkColor(16, "square", "ORANGE", 0),
        mkColor(17, "triangle", "RED", 0),
        mkColor(18, "star", "BLUE", 0),
        mkColor(19, "circle", "GREEN", 0),
        mkColor(20, "square", "YELLOW", 0),
        // 21-30: Word matching (shape names)
        mkWord(21, "circle", "RED", 0),
        mkWord(22, "square", "BLUE", 0),
        mkWord(23, "triangle", "GREEN", 0),
        mkWord(24, "star", "PURPLE", 0),
        mkWord(25, "circle", "ORANGE", 0),
        mkWord(26, "triangle", "YELLOW", 0),
        mkWord(27, "square", "RED", 0),
        mkWord(28, "star", "BLUE", 0),
        mkWord(29, "circle", "GREEN", 0),
        mkWord(30, "triangle", "PURPLE", 0),
        // 31-40: Counting
        mkCount(31, 1, "circle", "RED", 0),
        mkCount(32, 2, "square", "BLUE", 0),
        mkCount(33, 3, "triangle", "GREEN", 0),
        mkCount(34, 4, "star", "YELLOW", 0),
        mkCount(35, 2, "circle", "PURPLE", 0),
        mkCount(36, 3, "star", "ORANGE", 0),
        mkCount(37, 1, "triangle", "BLUE", 0),
        mkCount(38, 4, "square", "RED", 0),
        mkCount(39, 2, "star", "GREEN", 0),
        mkCount(40, 3, "circle", "YELLOW", 0),
        // 41-50: Patterns (ABAB / ABC)
        mkPattern(41, ["circle","square","circle","square","circle"], "square", 0),
        mkPattern(42, ["triangle","star","triangle","star","triangle"], "star", 0),
        mkPattern(43, ["square","circle","square","circle","square"], "circle", 0),
        mkPattern(44, ["star","triangle","star","triangle","star"], "triangle", 0),
        mkPattern(45, ["circle","triangle","square","circle","triangle"], "square", 0),
        mkPattern(46, ["star","circle","star","circle","star"], "circle", 0),
        mkPattern(47, ["square","triangle","star","square","triangle"], "star", 0),
        mkPattern(48, ["circle","star","circle","star","circle"], "star", 0),
        mkPattern(49, ["triangle","circle","square","triangle","circle"], "square", 0),
        mkPattern(50, ["square","star","triangle","square","star"], "triangle", 0),
        // 51-60: Odd one out
        mkOdd(51, ["circle","circle","circle","square"], "square", "RED", 0),
        mkOdd(52, ["triangle","triangle","star","triangle"], "star", "BLUE", 0),
        mkOdd(53, ["square","circle","square","square"], "circle", "GREEN", 0),
        mkOdd(54, ["star","star","triangle","star"], "triangle", "YELLOW", 0),
        mkOdd(55, ["circle","square","circle","circle"], "square", "PURPLE", 0),
        mkOdd(56, ["triangle","triangle","triangle","circle"], "circle", "ORANGE", 0),
        mkOdd(57, ["star","square","star","star"], "square", "RED", 0),
        mkOdd(58, ["circle","circle","star","circle"], "star", "BLUE", 0),
        mkOdd(59, ["square","triangle","square","square"], "triangle", "GREEN", 0),
        mkOdd(60, ["star","star","star","circle"], "circle", "YELLOW", 0),
        // 61-70: Mixed - easy revisit
        mkShape(61, "star", "PURPLE", 0),
        mkColor(62, "triangle", "ORANGE", 0),
        mkWord(63, "square", "GREEN", 0),
        mkCount(64, 4, "circle", "BLUE", 0),
        mkPattern(65, ["circle","square","circle","square","circle"], "square", 0),
        mkOdd(66, ["triangle","circle","triangle","triangle"], "circle", "PURPLE", 0),
        mkShape(67, "circle", "YELLOW", 0),
        mkColor(68, "star", "RED", 0),
        mkWord(69, "triangle", "ORANGE", 0),
        mkCount(70, 1, "star", "GREEN", 0),
        // 71-80: Mixed - medium
        mkPattern(71, ["star","square","star","square","star"], "square", 0),
        mkOdd(72, ["circle","circle","triangle","circle"], "triangle", "BLUE", 0),
        mkWord(73, "star", "RED", 0),
        mkCount(74, 3, "square", "PURPLE", 0),
        mkColor(75, "circle", "YELLOW", 0),
        mkPattern(76, ["triangle","circle","star","triangle","circle"], "star", 0),
        mkShape(77, "square", "GREEN", 0),
        mkOdd(78, ["square","star","square","square"], "star", "ORANGE", 0),
        mkCount(79, 2, "triangle", "RED", 0),
        mkWord(80, "circle", "BLUE", 0),
        // 81-90: Mixed - harder
        mkPattern(81, ["square","triangle","circle","square","triangle"], "circle", 0),
        mkOdd(82, ["star","triangle","star","star"], "triangle", "PURPLE", 0),
        mkCount(83, 4, "triangle", "ORANGE", 0),
        mkWord(84, "square", "YELLOW", 0),
        mkColor(85, "star", "PURPLE", 0),
        mkShape(86, "triangle", "RED", 0),
        mkPattern(87, ["circle","star","triangle","circle","star"], "triangle", 0),
        mkOdd(88, ["circle","square","circle","circle"], "square", "GREEN", 0),
        mkCount(89, 3, "star", "BLUE", 0),
        mkWord(90, "circle", "PURPLE", 0),
        // 91-100: Mixed - milestone finish
        mkPattern(91, ["star","circle","square","star","circle"], "square", 0),
        mkOdd(92, ["triangle","triangle","square","triangle"], "square", "RED", 0),
        mkCount(93, 4, "circle", "GREEN", 0),
        mkWord(94, "star", "ORANGE", 0),
        mkColor(95, "square", "BLUE", 0),
        mkShape(96, "star", "YELLOW", 0),
        mkPattern(97, ["triangle","square","star","triangle","square"], "star", 0),
        mkOdd(98, ["circle","star","circle","circle"], "star", "PURPLE", 0),
        mkCount(99, 2, "square", "ORANGE", 0),
        mkWord(100, "triangle", "RED", 0),
    ];

    /* mulberry32 — PRNG deterministik kecil (dipakai bersama antar klien) */
    function mulberry32(a) {
        return function () {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const ri = (rnd, n) => Math.floor(rnd() * n) % n;
    function shuffle(arr, rnd) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = ri(rnd, i + 1);
            const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    }

    /* ---------- campaign 1-100 handcrafted, 101+ endless generator ----------
       Levels 1-100: static LEVELS data (handcrafted, deterministic).
       Levels 101+:   procedural generator, deterministic per seed, solvable by construction. */
    let gen = null;
    function stream(seed) {
        if (!gen || gen.seed !== seed) {
            // Prefill 0..99 with handcrafted levels; 100+ generated on demand.
            gen = { seed: seed, rnd: mulberry32(seed), list: LEVELS.slice() };
        }
        return gen;
    }
    function puzzleAt(seed, index) {
        if (index < CAMPAIGN_LEVELS) return LEVELS[index];
        const g = stream(seed);
        while (g.list.length <= index) g.list.push(buildNext(g));
        return g.list[index];
    }
    function campaignLevelNum(index) { return index + 1; }
    function isEndlessIndex(index) { return index >= CAMPAIGN_LEVELS; }
    function shapeBins(rnd) {
        return shuffle(SHAPES, rnd).map((s) => ({ type: "shape", value: s, label: s.toUpperCase() }));
    }
    function buildNext(g) {
        const rnd = g.rnd;
        const i = g.list.length;
        const campaignLvl = i + 1; // 101+
        const tier = Math.floor(i / LEVEL_STEP) + 1;
        const pool = tier >= 3 ? POOL_L3 : tier === 2 ? POOL_L2 : POOL_L1;
        let kind = pool[ri(rnd, pool.length)];
        if (i >= 2 && g.list[i - 1] && g.list[i - 2] && g.list[i - 1].kind === kind && g.list[i - 2].kind === kind) {
            kind = pool[(pool.indexOf(kind) + 1 + ri(rnd, pool.length - 1)) % pool.length];
        }
        const meta = KIND_META[kind];
        let bins, answer, item, ghost;

        if (kind === "shape") {
            bins = shapeBins(rnd);
            answer = ri(rnd, 4);
            const color = COLORS[ri(rnd, COLORS.length)].hex;
            item = { shape: bins[answer].value, color: color };
            ghost = { shape: item.shape, color: color };
        } else if (kind === "color") {
            bins = shuffle(COLORS, rnd).slice(0, 4).map((c) => ({ type: "color", value: c.hex, label: c.name }));
            answer = ri(rnd, 4);
            item = { shape: SHAPES[ri(rnd, SHAPES.length)], color: bins[answer].value };
            ghost = { shape: item.shape, color: item.color };
        } else if (kind === "word") {
            bins = shuffle(SHAPES, rnd).map((s) => ({ type: "word", value: s, label: s.toUpperCase() }));
            answer = ri(rnd, 4);
            item = { shape: bins[answer].value, color: "#334155" };
            ghost = { shape: item.shape, color: item.color };
        } else if (kind === "count") {
            bins = [1, 2, 3, 4].map((n) => ({ type: "count", value: n, label: String(n), sub: NUM_WORD[n - 1] }));
            const n = 1 + ri(rnd, 4);
            answer = n - 1;
            const color = COLORS[ri(rnd, COLORS.length)].hex;
            item = { n: n, shape: SHAPES[ri(rnd, SHAPES.length)], color: color };
            ghost = { shape: item.shape, color: color };
        } else if (kind === "pattern") {
            const picks = shuffle(SHAPES, rnd);
            const period = rnd() < 0.5 ? 2 : 3;
            const unit = picks.slice(0, period);
            const seq = [];
            for (let k = 0; k < 5; k++) seq.push(unit[k % period]);
            const next = unit[5 % period];
            bins = shapeBins(rnd);
            answer = bins.findIndex((b) => b.value === next);
            item = { seq: seq };
            ghost = { shape: next, color: "#334155" };
        } else { /* odd one out */
            const picks = shuffle(SHAPES, rnd);
            const common = picks[0], odd = picks[1];
            const cells = [common, common, common, odd];
            const oddPos = ri(rnd, 4);
            const tmp = cells[3]; cells[3] = cells[oddPos]; cells[oddPos] = tmp;
            bins = shapeBins(rnd);
            answer = bins.findIndex((b) => b.value === odd);
            const color = COLORS[ri(rnd, COLORS.length)].hex;
            item = { cells: cells, color: color };
            ghost = { shape: odd, color: color };
        }
        return { id: campaignLvl, kind: kind, level: campaignLvl, label: meta.label, prompt: meta.prompt, hint: meta.hint, timer: 0, bins: bins, answer: answer, item: item, ghost: ghost, endless: true };
    }

    /* ================= util presentasi ================= */
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const cleanName = (s) => (String(s || "").trim().slice(0, 18) || "Player");
    const HEART_D = "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";
    const heartIcon = (filled) => '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="' + HEART_D + '" fill="' + (filled ? "#f87171" : "#dbe2ec") + '"/></svg>';

    function shapeNode(shape, color) {
        if (shape === "circle") return '<circle r="21" fill="' + color + '"/>';
        if (shape === "square") return '<rect x="-19" y="-19" width="38" height="38" rx="8" fill="' + color + '"/>';
        if (shape === "triangle") return '<path d="M0 -20 L20 15 L-20 15 Z" fill="' + color + '" stroke="' + color + '" stroke-width="7" stroke-linejoin="round"/>';
        return '<path d="M0 -24 L6.5 -8.9 L22.8 -7.4 L10.5 3.4 L14.1 19.4 L0 11 L-14.1 19.4 L-10.5 3.4 L-22.8 -7.4 L-6.5 -8.9 Z" fill="' + color + '" stroke="' + color + '" stroke-width="5" stroke-linejoin="round"/>';
    }
    function shapeOutline(shape) {
        if (shape === "circle") return '<circle r="16"/>';
        if (shape === "square") return '<rect x="-14" y="-14" width="28" height="28" rx="5"/>';
        if (shape === "triangle") return '<path d="M0 -16 L15 12 L-15 12 Z"/>';
        return '<path d="M0 -16 L4.3 -5.9 L15.2 -4.9 L7 2.3 L9.4 12.9 L0 7.3 L-9.4 12.9 L-7 2.3 L-15.2 -4.9 L-4.3 -5.9 Z"/>';
    }

    /* geometri papan (viewBox 560 x 360) */
    const BIN_W = 124, BIN_H = 112, BIN_GAP = 12, BIN_X0 = 14, BIN_Y = 232;
    const BIN_CX = [0, 1, 2, 3].map((i) => BIN_X0 + i * (BIN_W + BIN_GAP) + BIN_W / 2);
    const ITEM_X = 280, ITEM_Y = 124;

    function binSvg(bin, i, locked, revealed) {
        const x = BIN_X0 + i * (BIN_W + BIN_GAP);
        const cx = BIN_CX[i];
        let s = '<g class="shs-bin' + (locked ? " shs-locked" : "") + '" data-bin="' + i + '">';
        s += '<rect class="shs-bin-bg" x="' + x + '" y="' + BIN_Y + '" width="' + BIN_W + '" height="' + BIN_H + '" rx="16"/>';
        s += '<circle cx="' + (x + 17) + '" cy="' + (BIN_Y + 17) + '" r="9" fill="#f1f5f9" stroke="#e2e8f0"/>';
        s += '<text x="' + (x + 17) + '" y="' + (BIN_Y + 21) + '" font-size="10" font-weight="700" text-anchor="middle" fill="#64748b">' + (i + 1) + "</text>";
        if (bin.type === "shape") {
            s += '<g transform="translate(' + cx + " " + (BIN_Y + 46) + ')" fill="none" stroke="#475569" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">' + shapeOutline(bin.value) + "</g>";
            s += '<text x="' + cx + '" y="' + (BIN_Y + 94) + '" font-size="12.5" font-weight="700" text-anchor="middle" letter-spacing="1" fill="#64748b">' + bin.label + "</text>";
        } else if (bin.type === "color") {
            s += '<circle cx="' + cx + '" cy="' + (BIN_Y + 46) + '" r="17" fill="' + bin.value + '"/>';
            s += '<text x="' + cx + '" y="' + (BIN_Y + 94) + '" font-size="12.5" font-weight="700" text-anchor="middle" letter-spacing="1" fill="#64748b">' + bin.label + "</text>";
        } else if (bin.type === "word") {
            s += '<text x="' + cx + '" y="' + (BIN_Y + 62) + '" font-size="19" font-weight="800" text-anchor="middle" letter-spacing="1" fill="#1e293b">' + bin.label + "</text>";
        } else { /* count */
            s += '<text x="' + cx + '" y="' + (BIN_Y + 56) + '" font-size="30" font-weight="800" text-anchor="middle" fill="#1e293b">' + bin.value + "</text>";
            const n = bin.value;
            for (let k = 0; k < n; k++) {
                s += '<circle cx="' + (cx + (k - (n - 1) / 2) * 11) + '" cy="' + (BIN_Y + 72) + '" r="3.2" fill="#94a3b8"/>';
            }
            s += '<text x="' + cx + '" y="' + (BIN_Y + 94) + '" font-size="11" font-weight="700" text-anchor="middle" letter-spacing="1" fill="#64748b">' + bin.sub + "</text>";
        }
        if (revealed) {
            s += '<rect class="shs-ring" x="' + (x - 4) + '" y="' + (BIN_Y - 4) + '" width="' + (BIN_W + 8) + '" height="' + (BIN_H + 8) + '" rx="20" fill="none" stroke="#6366f1" stroke-width="2.5" stroke-dasharray="7 6"/>';
        }
        s += "</g>";
        return s;
    }

    function itemSvg(p) {
        let inner = "";
        const it = p.item;
        if (p.kind === "count") {
            for (let k = 0; k < it.n; k++) {
                inner += '<g transform="translate(' + (ITEM_X + (k - (it.n - 1) / 2) * 58) + " " + ITEM_Y + ') scale(1.05)">' + shapeNode(it.shape, it.color) + "</g>";
            }
        } else if (p.kind === "pattern") {
            const w = 62, gap = 8, x0 = ITEM_X - (6 * w + 5 * gap) / 2, y = ITEM_Y - w / 2;
            for (let k = 0; k < 6; k++) {
                const x = x0 + k * (w + gap);
                if (k < 5) {
                    inner += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>';
                    inner += '<g transform="translate(' + (x + w / 2) + " " + (y + w / 2) + ') scale(.82)">' + shapeNode(it.seq[k], "#334155") + "</g>";
                } else {
                    inner += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '" rx="12" fill="#eef2ff" stroke="#6366f1" stroke-width="1.5" stroke-dasharray="5 5"/>';
                    inner += '<text x="' + (x + w / 2) + '" y="' + (y + w / 2 + 9) + '" font-size="26" font-weight="800" text-anchor="middle" fill="#6366f1">?</text>';
                }
            }
        } else if (p.kind === "odd") {
            const w = 78, gap = 12, x0 = ITEM_X - (4 * w + 3 * gap) / 2, y = ITEM_Y - w / 2;
            for (let k = 0; k < 4; k++) {
                const x = x0 + k * (w + gap);
                inner += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + w + '" rx="14" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>';
                inner += '<g transform="translate(' + (x + w / 2) + " " + (y + w / 2) + ') scale(1.05)">' + shapeNode(it.cells[k], it.color) + "</g>";
            }
        } else {
            inner = '<g transform="translate(' + ITEM_X + " " + ITEM_Y + ') scale(1.8)">' + shapeNode(it.shape, it.color) + "</g>";
        }
        return '<g class="shs-item">' + inner + "</g>";
    }

    function boardSvg(st) {
        const playing = st && st.phase === "playing";
        const p = st && st.phase !== "lobby" ? puzzleAt(st.seed, st.qi) : null;
        const mySeat = st ? st.seats[roleIndex] : 0;
        const myTurn = playing && st.turn === mySeat;
        const bins = p ? p.bins : shapeBins(mulberry32(7));
        let s = "";
        const prompt = playing ? p.prompt : st && st.phase === "over" ? "MATCH COMPLETE" : "SHAPE SORTER";
        s += '<text x="280" y="38" font-size="15" font-weight="800" text-anchor="middle" letter-spacing="3" fill="#94a3b8">' + prompt + "</text>";
        s += '<line x1="70" y1="206" x2="490" y2="206" stroke="#e2e8f0" stroke-width="1.5"/>';
        if (p) s += itemSvg(p);
        else s += '<g transform="translate(280 124) scale(1.6)" opacity=".35">' + shapeNode("star", "#c7d2fe") + "</g>";
        for (let i = 0; i < 4; i++) {
            s += binSvg(bins[i], i, !myTurn, Boolean(playing && cheats.reveal && p && i === p.answer));
        }
        return s;
    }

    /* ================= state & aturan main ================= */
    function freshMatch(names, matchNo, phase) {
        return {
            phase: phase,                 /* lobby | playing | over */
            seed: (Math.random() * 0x7fffffff) | 0,
            qi: 0,
            target: TARGET,
            scores: [0, 0],
            hearts: [HEARTS, HEARTS],
            tries: [0, 0],
            hits: [0, 0],
            seats: Math.random() < 0.5 ? [0, 1] : [1, 0], /* acak posisi P1/P2 */
            first: Math.random() < 0.5 ? 0 : 1,           /* acak jalan duluan  */
            turn: 0,
            names: names,
            winner: null,
            reason: "",
            result: null,
            matchNo: matchNo,
        };
    }
    function beginMatch(st) { st.turn = st.first; st.phase = "playing"; }

    const CHEATS = [
        { key: "reveal", label: "Reveal answer", desc: "Draw a dashed ring around the correct bin.", toggle: true, online: true },
        { key: "auto", label: "Auto-play my turn", desc: "Automatically pick the right bin on your turn.", toggle: true, online: true },
        { key: "shield", label: "Heart shield", desc: "Your wrong picks never cost a heart.", toggle: true, online: false },
        { key: "dizzy", label: "Clumsy bot", desc: "Bot accuracy drops to about 12%.", toggle: true, online: false },
        { key: "heart", label: "+1 heart", desc: "Instantly gain a heart (max 5).", toggle: false, online: false },
        { key: "skip", label: "Skip puzzle", desc: "Jump to the next puzzle, no penalty.", toggle: false, online: false },
    ];
    const cheats = { reveal: false, auto: false, shield: false, dizzy: false };
    let cheatUsed = false;

    let best = 0, streak = 0;
    let campaign = { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestStreak: 0 };
    function freshCampaign() { return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestStreak: 0 }; }
    function loadCampaign() {
        try {
            const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
            if (raw.schema !== PROGRESS_SCHEMA) return freshCampaign();
            return {
                schema: PROGRESS_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
                bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
                bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
            };
        } catch (err) { return freshCampaign(); }
    }
    function saveCampaign() {
        try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(campaign)); } catch (err) { /* abaikan */ }
    }
    function writeBest() {
        campaign.bestStreak = best;
        saveCampaign();
    }
    function recordCampaignProgress(qi) {
        const lvl = qi + 1;
        if (lvl > campaign.bestLevel) campaign.bestLevel = lvl;
        if (lvl + 1 > campaign.unlocked) campaign.unlocked = Math.min(lvl + 1, CAMPAIGN_LEVELS + 9999);
        saveCampaign();
    }
    campaign = loadCampaign();
    best = campaign.bestStreak || 0;
    // Old progress key (shapeSorterBestStreak) intentionally not read - campaign reset/versioned.

    /* ================= shell (UI kit) ================= */
    const legendRowsKit = [
        ["● ■", "Shapes", "Tap the bin with the same shape."],
        ["●●●", "Colors", "Tap the bin with the same color."],
        ["Aa", "Words", "Look at the shape, tap its name."],
        ["123", "Counting", "Count the shapes, tap that number."],
        ["A B A ?", "Patterns", "Tap the shape that comes next."],
        ["●●▲●", "Odd one out", "Three are the same — tap the different one."],
    ].map((r) => '<div class="shs-leg"><span class="shs-leg-ic">' + r[0] + '</span><span><b>' + r[1] + "</b> — " + r[2] + "</span></div>").join("");

    createGameShell(root, {
      prefix: "shs",
      category: context.category || META.category,
      hud: { hiddenChips: ["round", "score", "best", "turn"] },
      info: [
        { raw: '<span class="gui-chip">P1 <b data-hud="p1">0</b></span>' },
        { raw: '<span class="gui-chip">P2 <b data-hud="p2">0</b></span>' },
        { raw: '<span class="gui-chip">♥ <span class="shs-hearts" data-hud="hearts"></span></span>' },
        { raw: '<span class="gui-chip">LV <b data-hud="level">1</b> · #<b data-hud="qi">1</b></span>' },
        { raw: '<span class="gui-chip shs-live" data-chip="turn">TURN <b data-hud="turn">READY</b></span>' },
        { raw: '<span class="gui-chip">TYPE <b data-hud="kind">READY</b></span>' },
        { raw: '<span class="gui-chip">BEST <b data-hud="best">0</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("svg", { class: "shs-svg", viewBox: "0 0 560 360", "data-svg": "", "aria-hidden": "true" }, board);
          mk("div", { class: "shs-toast", "data-toast": "" }, board);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Shape Sorter",
          headExtra: '<span class="gui-tag">100 LEVELS</span>',
          body: `<p>A puzzle appears at the top. Send it to the right bin before your rival does!</p>
            <ul><li><b>100 handcrafted levels</b>, then <b>endless 101+</b> generated rounds.</li>
              <li>You and your rival <b>take turns</b> solving puzzles.</li>
              <li>Correct = <b>+1 point</b>. Wrong = <b>&minus;1 heart</b> (${HEARTS} hearts each).</li>
              <li>First to <b>${TARGET} points</b> wins a match. Lose all hearts and you're out.</li></ul>
            <div class="shs-coin" data-startcoin></div>`,
          note: "Keys 1–4 pick a bin · 100 handcrafted + endless 101+",
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: [
              "Take turns with your rival. A correct bin gives +1 point; a wrong bin costs 1 heart. First to " + TARGET + " points wins a match — run out of hearts and you lose. Every match re-rolls who starts and who is P1 / P2.",
              "Campaign: <b>100 handcrafted levels</b> in order, then <b>endless 101+</b> generated rounds. Your campaign progress is saved automatically.",
            ] },
            { title: "Puzzle types", paragraphs: [legendRowsKit] },
            { title: "Controls", paragraphs: [
              '<b>Mouse:</b> click a bin or a big button. <b>Touch:</b> use the buttons under the board. <b>Keys:</b> 1–4 pick a bin, H help, C cheats, P pause, R restart, Esc close, Enter start / rematch.',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat menu",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ['<p class="shs-note">Practice helpers. Using any cheat marks this match as assisted (win streak will not count).</p><div data-cheatnote></div>'],
          toggles: CHEATS.filter((c) => c.toggle).map((c) => ({ key: "cheat", value: c.key, label: c.label })),
          cardActions: CHEATS.filter((c) => !c.toggle).map((c) => ({ key: "cheat", value: c.key, label: c.label }))
            .concat([{ key: "cheatact", value: "cheats-off", label: "Turn all off" }]),
        },
        over: {
          title: '<span data-overtitle>Match complete</span>',
          headExtra: '<span class="gui-tag">BEST <b data-overbest>0</b></span>',
          body: '<p data-overreason></p><div class="shs-stats" data-overstats></div><p class="shs-note" data-overstreak></p><p class="shs-note">Seats and first turn are re-rolled every match.</p>',
          note: "R for a quick rematch",
          primary: "Play again", primaryAction: "restart",
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      },
      pad: {
        build(padEl, { mk }) {
          mk("p", { class: "shs-hint", "data-hint": "" }, padEl);
          mk("div", { class: "shs-vbar", "data-vbar": "" }, padEl);
        },
      },
    });

    /* UI-kit alias: tombol standar & aksi cheat memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-cheatact]").forEach((b) => { b.dataset.act = b.dataset.cheatact; });
    root.querySelectorAll("[data-cheat-close]").forEach((b) => { b.dataset.closeCheats = ""; });

    /* ================= refs ================= */
    const $ = (s) => root.querySelector(s);
    const board = $("[data-board]");
    const svgEl = $("[data-svg]");
    const vbarEl = $("[data-vbar]");
    const hintEl = $("[data-hint]");
    const toastEl = $("[data-toast]");
    const hud = {
        p1: $("[data-hud='p1']"),
        p2: $("[data-hud='p2']"),
        hearts: $("[data-hud='hearts']"),
        level: $("[data-hud='level']"),
        qi: $("[data-hud='qi']"),
        turn: $("[data-hud='turn']"),
        turnChip: $("[data-chip='turn']"),
        kind: $("[data-hud='kind']"),
        best: $("[data-hud='best']"),
    };
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");
    const ov = {
        start: $('[data-ov="start"]'),
        help: $('[data-ov="help"]'),
        cheats: $('[data-ov="cheats"]'),
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
    };

    /* ================= UI lokal ================= */
    let prevResultN = 0, prevPhase = "";
    let botTimer = null, autoTimer = null, toastTimer = null;
    const ghostTimers = [];
    const offs = [];

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1500);
    }
    function replay(el, cls) {
        el.classList.remove(cls);
        void el.getBoundingClientRect();
        el.classList.add(cls);
    }
    function mySeatNow() { return state ? state.seats[roleIndex] : 0; }
    function seatName(seat) {
        /* names[] diindeks berdasarkan role (0 host/lokal, 1 guest/bot) */
        return state.names[state.seats[0] === seat ? 0 : 1];
    }

    function virtualHtml(p, myTurn) {
        const bins = p ? p.bins : shapeBins(mulberry32(7));
        return bins.map((b, i) => {
            let label = esc(b.label);
            if (b.type === "shape") label = '<span aria-hidden="true">' + GLYPH[b.value] + "</span>" + label;
            if (b.type === "color") label = '<span class="shs-vdot" style="background:' + b.value + '"></span>' + label;
            if (b.type === "word") label = "Aa " + label;
            return '<button class="shs-vbtn' + (myTurn ? "" : " shs-vlock") + '" type="button" data-vbin="' + i + '" aria-label="Bin ' + (i + 1) + ": " + esc(b.label) + '">' +
                '<span class="shs-vkey">KEY ' + (i + 1) + '</span><span class="shs-vlabel">' + label + "</span></button>";
        }).join("");
    }

    function renderCheats() {
        CHEATS.forEach((c) => {
            const btn = root.querySelector('[data-cheat="' + c.key + '"]');
            if (!btn) return;
            const locked = online && !c.online;
            btn.disabled = locked;
            btn.classList.toggle("on", Boolean(c.toggle && cheats[c.key]));
            const em = btn.querySelector("em");
            if (em) em.textContent = c.toggle ? (cheats[c.key] ? "ON" : "OFF") : "RUN";
            btn.setAttribute("aria-pressed", c.toggle ? String(Boolean(cheats[c.key])) : "false");
        });
        $("[data-cheatnote]").textContent = online
            ? "Online match: only Reveal & Auto-play are allowed; state cheats are locked."
            : "Offline match: all cheats available. Shield & Clumsy bot affect only this device.";
    }

    function syncOverlays() {
        const lobby = Boolean(state && state.phase === "lobby");
        const over = Boolean(state && state.phase === "over");
        ov.start.hidden = !lobby || helpOpen || cheatsOpen || paused;
        ov.over.hidden = !over || helpOpen || cheatsOpen || paused;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen;
        ov.help.hidden = !helpOpen;
    }
    function syncHudButtons() {
        const active = Object.keys(cheats).filter((k) => cheats[k]).length;
        cheatsBtn.classList.toggle("on", active > 0);
        const cl = cheatsBtn.querySelector(".gui-btn-label");
        if (cl) cl.textContent = active ? "Cheats " + active : "Cheats";
        const pl = pauseBtn.querySelector(".gui-btn-label");
        if (pl) pl.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
        pauseBtn.setAttribute("aria-pressed", String(paused));
    }

    function render() {
        if (!state) {
            hud.p1.textContent = "0";
            hud.p2.textContent = "0";
            hud.hearts.innerHTML = "";
            hud.level.textContent = "0";
            hud.qi.textContent = "0";
            hud.turn.textContent = "WAIT";
            hud.kind.textContent = "READY";
            hud.best.textContent = String(best);
            hud.turnChip.classList.remove("shs-live");
            svgEl.innerHTML = '<text x="280" y="180" font-size="16" font-weight="700" text-anchor="middle" fill="#94a3b8">Waiting for host\u2026</text>';
            vbarEl.innerHTML = "";
            hintEl.textContent = "";
            syncOverlays();
            syncHudButtons();
            renderCheats();
            return;
        }
        const mySeat = mySeatNow();
        const playing = state.phase === "playing";
        const over = state.phase === "over";
        const p = state.phase !== "lobby" ? puzzleAt(state.seed, state.qi) : null;
        if (p) recordCampaignProgress(state.qi);
        const myTurn = playing && state.turn === mySeat;
        const oppSeat = 1 - mySeat;

        /* transisi fase: lempar koin & streak */
        if (prevPhase !== "playing" && playing) {
            toast("\u{1F3B2} " + seatName(state.first) + " goes first!");
        }
        if (prevPhase !== "over" && over) {
            if (!cheatUsed) {
                if (state.winner === mySeat) { streak++; if (streak > best) { best = streak; writeBest(); } }
                else streak = 0;
            }
        }
        prevPhase = state.phase;

        /* HUD — semua info di satu bar atas papan */
        hud.p1.textContent = state.scores[0] + " / " + state.target;
        hud.p2.textContent = state.scores[1] + " / " + state.target;
        let hh = "";
        const myHearts = state.hearts[mySeat];
        for (let i = 0; i < Math.max(HEARTS, myHearts); i++) hh += heartIcon(i < myHearts);
        hud.hearts.innerHTML = hh;
        const lvlNum = p ? (state.qi + 1) : 0;
        hud.level.textContent = lvlNum > 0 ? (lvlNum > CAMPAIGN_LEVELS ? lvlNum + "+" : lvlNum + "/" + CAMPAIGN_LEVELS) : "0";
        hud.qi.textContent = p ? state.qi + 1 : "0";
        hud.kind.textContent = p ? p.label : "READY";
        hud.best.textContent = String(best);
        hud.turn.textContent = playing
            ? (myTurn ? "YOU" : online ? seatName(oppSeat) : "RIVAL")
            : over ? "DONE" : "READY";
        hud.turnChip.classList.toggle("shs-live", myTurn);

        /* papan + tombol virtual + hint */
        svgEl.innerHTML = boardSvg(state);
        vbarEl.innerHTML = virtualHtml(p, myTurn);
        if (playing) {
            hintEl.innerHTML = esc(p.hint) + (cheats.reveal ? ' \u00B7 Answer: <b>' + esc(p.bins[p.answer].label) + "</b>" : "");
        } else {
            hintEl.textContent = "Click a bin, use the big buttons, or press keys 1\u20134.";
        }

        /* overlay */
        if (state.phase === "lobby") {
            $('[data-startcoin]').textContent = "\u{1F3B2} Coin flip: " + seatName(state.first) + " goes first \u00B7 you are P" + (mySeat + 1) + " this match.";
        }
        if (over) {
            const won = state.winner === mySeat;
            $("[data-overtitle]").textContent = won ? "You win! \u{1F389}" : seatName(state.winner) + " wins";
            $("[data-overreason]").textContent = state.reason === "hearts"
                ? seatName(1 - state.winner) + " ran out of hearts."
                : seatName(state.winner) + " reached " + state.target + " points first.";
            $("[data-overstats]").innerHTML = [0, 1].map((seat) => {
                const acc = state.tries[seat] ? Math.round((state.hits[seat] / state.tries[seat]) * 100) + "%" : "\u2014";
                return '<div class="shs-stat"><b>' + esc(seatName(seat)) + (seat === mySeat ? " (you)" : "") + "</b>" +
                    state.scores[seat] + " pts \u00B7 " + acc + " accuracy \u00B7 " + state.hearts[seat] + " \u2665 left</div>";
            }).join("");
            const campInfo = "Campaign: level " + Math.min(campaign.unlocked, CAMPAIGN_LEVELS + 9999) + (campaign.unlocked > CAMPAIGN_LEVELS ? "+ endless" : "/" + CAMPAIGN_LEVELS) + " unlocked";
            $("[data-overstreak]").textContent = "Win streak: " + streak + " \u00B7 Best: " + best + (cheatUsed ? " (assisted match \u2014 not counted)" : "") + " \u00B7 " + campInfo;
            $("[data-overbest]").textContent = String(best);
        }
        syncOverlays();
        syncHudButtons();
        renderCheats();

        /* efek hasil langkah terakhir (kosmetik, tidak menahan logika) */
        if (state.result && state.result.n !== prevResultN) {
            prevResultN = state.result.n;
            animateResult(state.result);
        }
        syncTimers();
    }

    function animateResult(res) {
        if (res.bin >= 0) {
            const binEl = svgEl.querySelector('[data-bin="' + res.bin + '"]');
            if (binEl) binEl.classList.add(res.ok ? "shs-good" : "shs-bad");
        }
        if (res.skip) { toast("Puzzle skipped"); return; }
        if (!res.ok) {
            replay(board, "shs-shake");
            toast(res.shielded ? "Shield saved a heart!" : "Miss! \u22121 \u2665");
            return;
        }
        toast("+1 " + seatName(res.seat));
        const g = puzzleAt(state.seed, res.qi).ghost;
        const dx = BIN_CX[res.bin] - ITEM_X, dy = BIN_Y + 46 - ITEM_Y;
        const ghost = document.createElementNS("http://www.w3.org/2000/svg", "g");
        ghost.setAttribute("class", "shs-ghost");
        ghost.setAttribute("style", "--dx:" + dx + "px;--dy:" + dy + "px");
        ghost.innerHTML = '<g transform="translate(' + ITEM_X + " " + ITEM_Y + ') scale(1.5)">' + shapeNode(g.shape, g.color) + "</g>";
        svgEl.appendChild(ghost);
        ghostTimers.push(setTimeout(() => { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 800));
    }

    /* ================= alur state (host-authoritative) ================= */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(action, role) {
        if (!state || !action) return;
        const t = action.type;
        if (t === "hello") {
            if (role === 1) { state.names[1] = cleanName(action.name); publish(); }
            return;
        }
        if (t === "start") {
            if (state.phase === "lobby") { beginMatch(state); publish(); }
            return;
        }
        if (t === "restart") {
            const next = freshMatch(state.names, state.matchNo + 1, "playing");
            beginMatch(next);
            state = next;
            prevResultN = 0;
            cheatUsed = false;
            publish();
            return;
        }
        if (t === "heart") { /* cheat lokal (offline) */
            if (!online && state.phase === "playing") {
                const seat = state.seats[role];
                state.hearts[seat] = Math.min(5, state.hearts[seat] + 1);
                publish();
            }
            return;
        }
        if (t === "skip") { /* cheat lokal (offline) */
            if (!online && state.phase === "playing") {
                const seat = state.seats[role];
                state.result = { n: (state.result ? state.result.n + 1 : 1), seat: seat, ok: true, bin: -1, qi: state.qi, skip: true };
                state.qi++;
                publish();
            }
            return;
        }
        if (t === "pick") {
            if (state.phase !== "playing") return;
            const seat = state.seats[role];
            if (state.turn !== seat) return;
            const bin = action.bin | 0;
            if (bin < 0 || bin > 3) return;
            const p = puzzleAt(state.seed, state.qi);
            const ok = bin === p.answer;
            const shielded = !ok && !online && role === 0 && cheats.shield;
            state.tries[seat]++;
            if (ok) { state.scores[seat]++; state.hits[seat]++; }
            else if (!shielded) state.hearts[seat]--;
            state.result = { n: (state.result ? state.result.n + 1 : 1), seat: seat, ok: ok, bin: bin, qi: state.qi, shielded: shielded };
            recordCampaignProgress(state.qi);
            if (ok && state.scores[seat] >= state.target) {
                state.phase = "over"; state.winner = seat; state.reason = "target";
            } else if (!ok && state.hearts[seat] <= 0) {
                state.phase = "over"; state.winner = 1 - seat; state.reason = "hearts";
            } else {
                state.qi++;
                state.turn = 1 - state.turn;
            }
            publish();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, roleIndex);
    }

    /* ---------- bot & auto-play (timer lokal) ---------- */
    function syncTimers() {
        clearTimeout(botTimer); botTimer = null;
        clearTimeout(autoTimer); autoTimer = null;
        if (!state || state.phase !== "playing") return;
        const blocked = helpOpen || cheatsOpen || paused; /* jeda bot & auto saat overlay / pause */
        if (!online && state.turn === state.seats[1] && !blocked) {
            botTimer = setTimeout(botMove, 900 + Math.random() * 900);
        }
        if (cheats.auto && state.turn === mySeatNow() && !blocked) {
            autoTimer = setTimeout(autoMove, 620);
        }
    }
    function botMove() {
        if (!state || state.phase !== "playing" || paused || helpOpen || cheatsOpen || state.turn !== state.seats[1]) return;
        const p = puzzleAt(state.seed, state.qi);
        const acc = cheats.dizzy ? BOT_ACC_DIZZY : BOT_ACC;
        let bin = p.answer;
        if (Math.random() >= acc) {
            const wrong = [0, 1, 2, 3].filter((i) => i !== p.answer);
            bin = wrong[(Math.random() * wrong.length) | 0];
        }
        applyAction({ type: "pick", bin: bin }, 1);
    }
    function autoMove() {
        if (!state || state.phase !== "playing" || paused || helpOpen || cheatsOpen || state.turn !== mySeatNow()) return;
        const p = puzzleAt(state.seed, state.qi);
        submitAction({ type: "pick", bin: p.answer });
    }

    /* ================= input ================= */
    function tryPick(i) {
        if (!state || state.phase !== "playing" || paused || helpOpen || cheatsOpen) return;
        if (state.turn !== mySeatNow()) { toast("Wait for your turn"); return; }
        submitAction({ type: "pick", bin: i });
    }
    function useCheat(key) {
        const def = CHEATS.find((c) => c.key === key);
        if (!def) return;
        if (online && !def.online) { toast("Locked in online play"); return; }
        if (def.toggle) {
            cheats[key] = !cheats[key];
            if (cheats[key]) cheatUsed = true;
            toast(def.label + (cheats[key] ? " ON" : " OFF"));
            render();
            return;
        }
        if (!state || state.phase !== "playing") { toast("Start a match first"); return; }
        cheatUsed = true;
        if (key === "heart") { submitAction({ type: "heart" }); toast("+1 \u2665"); }
        if (key === "skip") submitAction({ type: "skip" });
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function togglePause(on) {
        /* murni UI: tidak mengubah state permainan / state room.
           syncTimers() di render() menjadwalkan ulang bot & auto dengan delay segar. */
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) cheatsOpen = false;
        render();
    }
    function restartMatch() {
        paused = false;
        helpOpen = false;
        cheatsOpen = false;
        submitAction({ type: "restart" });
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close-cheats]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartMatch(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            const a = act.dataset.act;
            if (a === "start") submitAction({ type: "start" });
            else if (a === "restart") restartMatch();
            else if (a === "help") toggleHelp(true);
            else if (a === "cheats-off") {
                cheats.reveal = cheats.auto = cheats.shield = cheats.dizzy = false;
                toast("All cheats off");
                render();
            }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) { useCheat(ch.dataset.cheat); return; }
        const vb = t.closest("[data-vbin]");
        if (vb) { tryPick(parseInt(vb.dataset.vbin, 10)); return; }
        const bin = t.closest("[data-bin]");
        if (bin) tryPick(parseInt(bin.dataset.bin, 10));
    }
    function handleKey(event) {
        if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
        const tag = (event.target && event.target.tagName) || "";
        if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
        const k = event.key;
        /* prioritas: help → cheats → pause → Escape → aksi game */
        if (k === "h" || k === "H") { toggleHelp(); event.preventDefault(); return; }
        if (k === "c" || k === "C") { if (!helpOpen) toggleCheats(); event.preventDefault(); return; }
        if (k === "p" || k === "P") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            event.preventDefault();
            return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            return;
        }
        if (k === "r" || k === "R") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else restartMatch();
            event.preventDefault();
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (k === "Enter" && state) {
            if (state.phase === "lobby") submitAction({ type: "start" });
            else if (state.phase === "over") restartMatch();
            return;
        }
        const i = ["1", "2", "3", "4"].indexOf(k);
        if (i >= 0) tryPick(i);
    }
    function handleAnimEnd(event) {
        const t = event.target;
        if (!t || !t.classList) return;
        if (t.classList.contains("shs-ghost")) { if (t.parentNode) t.parentNode.removeChild(t); return; }
        if (event.animationName === "shsFlash") {
            const binG = t.closest ? t.closest(".shs-bin") : null;
            if (binG) binG.classList.remove("shs-good", "shs-bad");
        } else if (event.animationName === "shsShake") t.classList.remove("shs-shake");
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("animationend", handleAnimEnd);
    document.addEventListener("keydown", handleKey);

    /* ================= boot ================= */
    if (online) {
        const offRoom = room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof offRoom === "function") offs.push(offRoom);
        if (room.isHost) {
            state = freshMatch([cleanName(playerName), "Player 2"], 1, "lobby");
            publish();
            const offAction = room.onAction((action) => applyAction(action, 1));
            if (typeof offAction === "function") offs.push(offAction);
        } else {
            state = null;
            render();
            const offState = room.onState((nextState) => { state = nextState; render(); });
            if (typeof offState === "function") offs.push(offState);
            submitAction({ type: "hello", name: playerName });
        }
    } else {
        state = freshMatch([cleanName(playerName), "Robo"], 1, "lobby");
        render();
    }

    return {
        destroy() {
            removeGameStyle(META.id);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("animationend", handleAnimEnd);
            document.removeEventListener("keydown", handleKey);
            clearTimeout(botTimer);
            clearTimeout(autoTimer);
            clearTimeout(toastTimer);
            ghostTimers.forEach(clearTimeout);
            offs.forEach((off) => { try { off(); } catch (err) { /* abaikan */ } });
            root.replaceChildren();
        },
    };
}