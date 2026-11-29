/* ==== GAME: word-guess.js ==== */
/*
  Word Guess - duel tebak kata (vs Bot / multiplayer room).
  Format template baru (ES module):
    1. META di bawah dibaca oleh tools/build-games-manifest.mjs
    2. mount(root, context) berisi seluruh logika game
  Simpan file ini sebagai games/word-guess.js (id META = nama file),
  lalu jalankan: node tools/build-games-manifest.mjs

  Fitur:
  - UI minimalis (kartu putih, garis tipis, satu warna aksen, tanpa emoji).
  - Overlay "How to play" + ringkasan aturan di layar start.
  - Level generator acak ber-seed; tiap kata DIVERIFIKASI bisa diselesaikan
    oleh solver internal dalam 6 salah (kata asli + kategori + hint).
  - Tombol Cheats (offline): reveal letter, peek word, erase miss, new word,
    stun bot. Hasil ditandai "assisted" dan tidak masuk skor terbaik.
  - Virtual letter pad untuk mobile (target sentuh >= 44px) + keyboard fisik
    A-Z, Enter (start), Esc (tutup panel) dan mouse untuk desktop.
  - Giliran pertama dilempar koin (acak) saat vs bot.
  - Posisi pemain (seat P1/P2) diacak tiap game saat multiplayer.
  - Hint kata terbuka otomatis setelah 2 tebakan salah.
*/

import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "word-guess", // harus sama dengan nama file (tanpa .js)
    name: "Word Guess",
    category: "words",
    catLabel: "Word",
    desc: "A turn-based hangman duel. Guess letters, score points, and outscore your rival across five hidden words.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="15" width="11" height="16" rx="3"/><path d="M7 23h5"/><rect x="18.5" y="15" width="11" height="16" rx="3"/><path d="M21.5 23h5"/><rect x="33" y="15" width="11" height="16" rx="3" stroke-dasharray="4 4"/><path d="M38.5 20.5a2.4 2.4 0 1 1 2.4 2.4v1.4"/><circle cx="38.5" cy="26.8" r="1" fill="currentColor" stroke="none"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
    bestKey: "wordGuessBest",
};

/* ---------- pure logic ---------- */
const LIVES = 6; // salah maksimal per kata ( shared antar pemain )
const ROUNDS = 5; // jumlah kata per game
const HINT_AT = 2; // hint terbuka setelah 2 salah
const SOLVE_BONUS = 2; // bonus poin penyelesaian kata
const FREQ = "ETAOINSHRDLUCMFYWGPBVKXQJZ"; // frekuensi huruf Inggris

/* Bank kata: { w: kata, h: hint, c: kategori }.
   Tier kesulitan diturunkan dari panjang kata (4-5 / 6 / 7-8). */
const BANK = [
    { w: "MOON", h: "Earth's night light", c: "space" },
    { w: "STAR", h: "It twinkles at night", c: "space" },
    { w: "LION", h: "King of the jungle", c: "animal" },
    { w: "BEAR", h: "Honey-loving mammal", c: "animal" },
    { w: "WOLF", h: "Pack hunter that howls", c: "animal" },
    { w: "FROG", h: "Pond jumper", c: "animal" },
    { w: "CAKE", h: "Birthday dessert", c: "food" },
    { w: "BOOK", h: "Pages to read", c: "object" },
    { w: "LAMP", h: "Desk light", c: "object" },
    { w: "KITE", h: "Flies on a string", c: "object" },
    { w: "DRUM", h: "Hit it with sticks", c: "music" },
    { w: "SNOW", h: "White winter fall", c: "weather" },
    { w: "LEAF", h: "It falls in autumn", c: "nature" },
    { w: "RAIN", h: "Water from clouds", c: "weather" },
    { w: "GOLD", h: "Yellow precious metal", c: "material" },
    { w: "MILK", h: "White dairy drink", c: "food" },
    { w: "DOOR", h: "Room entrance", c: "object" },
    { w: "RING", h: "Finger jewelry", c: "object" },
    { w: "SHIP", h: "Ocean vessel", c: "travel" },
    { w: "TREE", h: "Tall wooden plant", c: "nature" },
    { w: "TIGER", h: "Striped big cat", c: "animal" },
    { w: "CLOUD", h: "Sky cotton", c: "weather" },
    { w: "BREAD", h: "Baked loaf", c: "food" },
    { w: "CHAIR", h: "Seat with a back", c: "object" },
    { w: "STORM", h: "Wild weather", c: "weather" },
    { w: "PIANO", h: "Keyboard instrument", c: "music" },
    { w: "BEACH", h: "Sandy shore", c: "place" },
    { w: "TRAIN", h: "Rail cars", c: "travel" },
    { w: "APPLE", h: "Red or green fruit", c: "food" },
    { w: "RIVER", h: "Flowing water", c: "nature" },
    { w: "HOUSE", h: "Place to live", c: "place" },
    { w: "STONE", h: "Small rock", c: "nature" },
    { w: "LIGHT", h: "It ends the dark", c: "nature" },
    { w: "DREAM", h: "Sleep movie", c: "mind" },
    { w: "EARTH", h: "Our planet", c: "space" },
    { w: "HONEY", h: "Bee-made sweet", c: "food" },
    { w: "OCEAN", h: "Vast salt water", c: "nature" },
    { w: "PEARL", h: "Gem from an oyster", c: "material" },
    { w: "ROBIN", h: "Red-breasted bird", c: "animal" },
    { w: "TULIP", h: "Cup-shaped flower", c: "nature" },
    { w: "ZEBRA", h: "Striped horse cousin", c: "animal" },
    { w: "PLANET", h: "It orbits a star", c: "space" },
    { w: "GUITAR", h: "Six-string instrument", c: "music" },
    { w: "CASTLE", h: "Fortified royal home", c: "place" },
    { w: "ROCKET", h: "It blasts into space", c: "space" },
    { w: "SILVER", h: "Grey precious metal", c: "material" },
    { w: "WINTER", h: "Coldest season", c: "weather" },
    { w: "BRIDGE", h: "It crosses a river", c: "place" },
    { w: "PUZZLE", h: "Problem made for fun", c: "game" },
    { w: "GALAXY", h: "Island of stars", c: "space" },
    { w: "ENGINE", h: "Motor of a machine", c: "machine" },
    { w: "FLOWER", h: "Blooming plant part", c: "nature" },
    { w: "SHADOW", h: "It follows you in sunlight", c: "nature" },
    { w: "ORANGE", h: "Citrus fruit and a color", c: "food" },
    { w: "MARKET", h: "Place to buy goods", c: "place" },
    { w: "LADDER", h: "Climbing rungs", c: "object" },
    { w: "CANDLE", h: "Wax light source", c: "object" },
    { w: "PIRATE", h: "Sails and plunders", c: "person" },
    { w: "MEADOW", h: "Grassy open field", c: "nature" },
    { w: "BASKET", h: "Woven carrier", c: "object" },
    { w: "TUNNEL", h: "Passage under ground", c: "place" },
    { w: "FROZEN", h: "Turned to ice", c: "weather" },
    { w: "SPIDER", h: "Eight-legged spinner", c: "animal" },
    { w: "VELVET", h: "Soft plush fabric", c: "material" },
    { w: "ANCHOR", h: "It holds a ship", c: "object" },
    { w: "DOMINO", h: "Falling tile game", c: "game" },
    { w: "MOSAIC", h: "Picture made of tiles", c: "art" },
    { w: "MAGNET", h: "It attracts iron", c: "object" },
    { w: "GARDEN", h: "Where plants are grown", c: "place" },
    { w: "POCKET", h: "Small sewn pouch", c: "object" },
    { w: "WALLET", h: "Money holder", c: "object" },
    { w: "JUNGLE", h: "Dense wild forest", c: "nature" },
    { w: "ISLAND", h: "Land ringed by water", c: "place" },
    { w: "SUNSET", h: "Evening sky show", c: "weather" },
    { w: "HARVEST", h: "Gathering the crops", c: "farm" },
    { w: "DOLPHIN", h: "Clever ocean mammal", c: "animal" },
    { w: "THUNDER", h: "Sound after lightning", c: "weather" },
    { w: "COMPASS", h: "It points north", c: "object" },
    { w: "FEATHER", h: "Light bird covering", c: "animal" },
    { w: "LIBRARY", h: "Home of books", c: "place" },
    { w: "JOURNEY", h: "A long trip", c: "travel" },
    { w: "PYRAMID", h: "Pharaoh's tomb", c: "place" },
    { w: "VOLCANO", h: "Mountain that erupts", c: "nature" },
    { w: "CRYSTAL", h: "Clear shining mineral", c: "material" },
    { w: "LANTERN", h: "Portable lamp", c: "object" },
    { w: "ORCHARD", h: "Fruit-tree farm", c: "farm" },
    { w: "WHISTLE", h: "Shrill pipe sound", c: "music" },
    { w: "BLANKET", h: "Warm bed cover", c: "object" },
    { w: "DIAMOND", h: "Hardest gem", c: "material" },
    { w: "GLACIER", h: "Slow river of ice", c: "nature" },
    { w: "HORIZON", h: "Where sky meets land", c: "nature" },
    { w: "KINGDOM", h: "A king's realm", c: "place" },
    { w: "OCTOPUS", h: "Eight-armed swimmer", c: "animal" },
    { w: "PENGUIN", h: "Tuxedo bird that swims", c: "animal" },
    { w: "RAINBOW", h: "Arc of colors", c: "weather" },
    { w: "SUNRISE", h: "Morning sky show", c: "weather" },
    { w: "TREASURE", h: "Hidden riches", c: "object" },
    { w: "UNIVERSE", h: "All of space", c: "space" },
    { w: "MOUNTAIN", h: "Very tall land", c: "nature" },
    { w: "ELEPHANT", h: "Trunk and tusks", c: "animal" },
    { w: "SANDWICH", h: "Filling between bread", c: "food" },
    { w: "COMPUTER", h: "Thinking machine", c: "machine" },
    { w: "DINOSAUR", h: "Ancient giant reptile", c: "animal" },
    { w: "FESTIVAL", h: "Big celebration", c: "event" },
    { w: "HOSPITAL", h: "Place of healing", c: "place" },
    { w: "KANGAROO", h: "Pouch jumper", c: "animal" },
    { w: "MIDNIGHT", h: "Twelve at night", c: "time" },
    { w: "LANGUAGE", h: "Words we speak", c: "mind" },
].filter((r) => /^[A-Z]{4,8}$/.test(r.w) && r.h && r.c);

function tierOf(w) {
    return w.length <= 5 ? 1 : w.length === 6 ? 2 : 3;
}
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

/* Solver internal: strategi pemain kompeten (pola kata + frekuensi kandidat).
   Dipakai untuk MENJAMIN setiap level yang dihasilkan bisa diselesaikan
   dalam batas LIVES tebakan salah. Hasil di-cache per kata. */
const SOLVE_CACHE = new Map();
function isSolvable(word) {
    if (SOLVE_CACHE.has(word)) return SOLVE_CACHE.get(word);
    const g = new Set();
    const wr = new Set();
    const done = () => {
        for (const ch of word) if (!g.has(ch)) return false;
        return true;
    };
    let guard = 0;
    while (!done() && wr.size < LIVES && guard++ < 40) {
        const cands = BANK.filter((r) => {
            const w = r.w;
            if (w.length !== word.length) return false;
            for (let i = 0; i < w.length; i++) {
                const ch = w[i];
                if (g.has(word[i])) {
                    if (ch !== word[i]) return false;
                } else if (g.has(ch) || wr.has(ch)) return false;
            }
            return true;
        }).map((r) => r.w);
        const pool = cands.length ? cands : [word];
        const cnt = {};
        for (const w of pool)
            for (const ch of new Set(w))
                if (!g.has(ch) && !wr.has(ch)) cnt[ch] = (cnt[ch] || 0) + 1;
        let best = null;
        let bestN = -1;
        for (const ch of FREQ)
            if (cnt[ch] && cnt[ch] > bestN) {
                best = ch;
                bestN = cnt[ch];
            }
        if (!best) break;
        if (word.indexOf(best) >= 0) g.add(best);
        else wr.add(best);
    }
    const ok = done();
    SOLVE_CACHE.set(word, ok);
    return ok;
}

/* Level generator acak ber-seed: 5 kata unik, kesulitan menanjak,
   semuanya lolos verifikasi solver (dijamin bisa diselesaikan). */
function generateLevels(seed) {
    const rnd = rng(seed);
    const pools = { 1: [], 2: [], 3: [] };
    for (const rec of BANK) pools[tierOf(rec.w)].push(rec);
    for (const k of [1, 2, 3]) pools[k] = shuffle(pools[k], rnd);
    const pattern = [1, 1, 2, 2, 3];
    const ptr = { 1: 0, 2: 0, 3: 0 };
    const used = new Set();
    const out = [];
    for (const t of pattern) {
        let pick = null;
        while (ptr[t] < pools[t].length) {
            const cand = pools[t][ptr[t]++];
            if (!used.has(cand.w) && isSolvable(cand.w)) {
                pick = cand;
                break;
            }
        }
        if (!pick) {
            const rest = shuffle(
                BANK.filter((r) => !used.has(r.w) && isSolvable(r.w)),
                rnd,
            );
            pick = rest[0];
        }
        used.add(pick.w);
        out.push({ w: pick.w, h: pick.h, c: pick.c });
    }
    return out;
}
function pickFreshWord(words) {
    const used = new Set(words.map((r) => r.w));
    const rest = BANK.filter((r) => !used.has(r.w) && isSolvable(r.w));
    if (!rest.length) return null;
    const rec = rest[Math.floor(Math.random() * rest.length)];
    return { w: rec.w, h: rec.h, c: rec.c };
}
function maskWord(word, guessed) {
    let out = "";
    for (const ch of word) out += guessed.indexOf(ch) >= 0 ? ch : "_";
    return out;
}
function applyGuess(word, guessed, letter) {
    if (word.indexOf(letter) < 0)
        return { wrong: true, solved: false, guessed: guessed.slice() };
    const g2 =
        guessed.indexOf(letter) >= 0 ? guessed.slice() : guessed.concat([letter]);
    let solved = true;
    for (const ch of word)
        if (g2.indexOf(ch) < 0) {
            solved = false;
            break;
        }
    return { wrong: false, solved, guessed: g2 };
}

/* Bot: frekuensi huruf + sedikit "insight", sengaja dibuat bisa dikalahkan.
   stunned (cheat) -> bot dipaksa menebak huruf yang salah. */
function botPickLetter(word, guessed, wrongs, stunned) {
    const used = new Set(guessed.concat(wrongs));
    const avail = [];
    for (const ch of FREQ) if (!used.has(ch)) avail.push(ch);
    if (!avail.length) return null;
    if (stunned) {
        const safe = avail.filter((c) => word.indexOf(c) < 0);
        return safe.length ? safe[safe.length - 1] : avail[avail.length - 1];
    }
    if (Math.random() < 0.08)
        return avail[Math.floor(Math.random() * avail.length)];
    const good = avail.filter((c) => word.indexOf(c) >= 0);
    if (good.length && Math.random() < 0.36)
        return good[Math.floor(Math.random() * good.length)];
    const pool = avail.slice(0, 6);
    return pool[Math.floor(Math.random() * pool.length)];
}
/* ---------- end pure logic ---------- */

export function mount(root, context = {}) {
    const {
        mode = "ai",
        room = null,
        playerName = "Player",
        onExit = () => { },
    } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;

    /* ---------- util lokal ---------- */
    const offs = [];
    let timers = [];
    let timerTick = null;
    let botTimer = null;
    let frozenAt = 0;
    let nagAt = 0;
    let helloSent = false;
    let bestSavedSeed = -1;
    let prev = { seed: -1, phase: "", round: -1, wrongs: 0 };
    let slotSig = "";
    let prevGuessed = [];
    let helpOpen = false, cheatsOpen = false, paused = false, peekOpen = false;
    const track = (off) => {
        if (typeof off === "function") offs.push(off);
    };
    /* Virtual timers: freeze while help/cheats/pause are open, then shift every
       due time by the frozen span so toasts, rounds and the bot never jump. */
    const virtualNow = () => frozenAt || Date.now();
    const frozen = () => !online && (paused || helpOpen || cheatsOpen);
    function ensureTimer() {
        if (timerTick || frozen() || !timers.length) return;
        const next = Math.min.apply(null, timers.map((t) => t.due));
        timerTick = setTimeout(() => {
            timerTick = null;
            if (frozen()) return;
            const now = Date.now();
            const due = timers.filter((t) => t.due <= now);
            timers = timers.filter((t) => t.due > now);
            due.forEach((t) => t.fn());
            ensureTimer();
        }, Math.max(0, next - Date.now()));
    }
    const later = (fn, ms) => {
        const t = { fn, due: virtualNow() + ms };
        timers.push(t);
        ensureTimer();
        return t;
    };
    const cancelLater = (t) => {
        if (!t) return;
        timers = timers.filter((x) => x !== t);
        if (!timers.length && timerTick) {
            clearTimeout(timerTick);
            timerTick = null;
        }
    };
    const clearTimers = () => {
        if (timerTick) {
            clearTimeout(timerTick);
            timerTick = null;
        }
        timers = [];
        botTimer = null;
    };
    function freezeTimers() {
        if (frozenAt) return;
        frozenAt = Date.now();
        if (timerTick) {
            clearTimeout(timerTick);
            timerTick = null;
        }
    }
    function thawTimers() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        timers.forEach((t) => { t.due += shift; });
        nagAt += shift;
        ensureTimer();
    }
    const syncFreeze = () => { if (frozen()) freezeTimers(); else thawTimers(); };
    const cleanName = (n) =>
        String(n || "")
            .replace(/[<>&"']/g, "")
            .trim()
            .slice(0, 18);

    /* Firebase RTDB bisa menghapus array kosong -> normalisasi state masuk. */
    function normalizeState(s) {
        if (!s) return null;
        return {
            v: 1,
            seed: s.seed || 0,
            phase: s.phase || "lobby",
            round: s.round || 0,
            words: s.words || [],
            guessed: s.guessed || [],
            wrongs: s.wrongs || [],
            starter: s.starter || 0,
            turn: s.turn || 0,
            scores: s.scores || [0, 0],
            hostSeat: s.hostSeat || 0,
            names: s.names || ["Player 1", "Player 2"],
            last: s.last || null,
            between: s.between || null,
            botStun: s.botStun || 0,
            cheatsUsed: Boolean(s.cheatsUsed),
            solvedCount: s.solvedCount || 0,
            winner: s.winner === undefined ? null : s.winner,
        };
    }

    /* ---------- shell (UI kit bersama) ---------- */
    const ui = createGameShell(root, {
      prefix: "wg",
      category: context.category || META.category,
      hud: { keys: { level: "round", score: "miss" }, hiddenChips: ["best", "time"] },
      info: [
        { raw: '<span class="gui-chip" data-hud="statuschip"><i class="wg-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
        { raw: '<span class="gui-chip" data-chip-seat hidden>You are <b data-seatno>P1</b></span>' },
        { raw: '<span class="gui-chip wg-seat-chip" data-pchip="0"><i class="wg-dot"></i><span data-name>Player 1</span> <b data-score>0</b></span>' },
        { raw: '<span class="gui-chip wg-seat-chip" data-pchip="1"><i class="wg-dot"></i><span data-name>Player 2</span> <b data-score>0</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const play = mk("div", { class: "wg-play" }, board);
          const main = mk("div", { class: "wg-main" }, play);
          const left = mk("div", { class: "wg-left" }, main);
          const fig = mk("svg", { class: "wg-fig", viewBox: "0 0 220 250", role: "img", "aria-label": "Miss figure" }, left);
          const base = mk("g", { stroke: "#cbd5e1", "stroke-width": "6", "stroke-linecap": "round", fill: "none" }, fig);
          [[20, 238, 130, 238], [50, 238, 50, 18], [50, 18, 152, 18], [50, 62, 92, 18], [152, 18, 152, 44]]
            .forEach(([x1, y1, x2, y2]) => mk("line", { x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2) }, base));
          const parts = mk("g", { stroke: "#0f172a", "stroke-width": "4", "stroke-linecap": "round", fill: "none" }, fig);
          mk("circle", { class: "wg-part", cx: "152", cy: "62", r: "18" }, parts);
          [[152, 80, 152, 140], [152, 96, 122, 122], [152, 96, 182, 122], [152, 140, 128, 186], [152, 140, 176, 186]]
            .forEach(([x1, y1, x2, y2]) => mk("line", { class: "wg-part", x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2) }, parts));
          mk("div", { class: "wg-hintbox", "data-hintbox": "" }, left);
          const right = mk("div", { class: "wg-right" }, main);
          mk("div", { class: "wg-slots", "data-slots": "" }, right);
          mk("div", { class: "wg-last", "data-last": "" }, right);
          mk("div", { class: "wg-keys", "data-keys": "" }, right);
          mk("div", { class: "wg-banner", "data-banner": "", hidden: "" }, play);
          mk("div", { class: "wg-toast", "data-toast": "" }, board);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Word Guess",
          headExtra: '<span class="gui-note">5 rounds · 6 shared misses</span>',
          body: '<p>Take turns guessing the hidden word. A correct letter scores points and keeps your turn; a miss draws the figure and passes the turn. Six shared misses end the round. The category is always shown, and the hint unlocks after two misses.</p>' +
            '<p class="wg-mode" data-start-mode></p><p class="wg-wait" data-start-wait hidden>Waiting for the host to start...</p>',
          primary: "Start game", primaryAction: "start",
          actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
        },
        over: {
          title: '<span data-over-title>Game over</span>',
          body: '<p data-over-reason></p><p class="wg-final" data-over-scores></p>' +
            '<span class="wg-badge" data-over-badge hidden>Assisted run - cheats were used</span>' +
            '<p class="wg-wait" data-over-wait hidden>Waiting for the host to restart...</p>',
          primary: "Play again", primaryAction: "again",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "close-help",
          sections: [
            { title: "Rules", items: [
              "Five rounds. Each round hides one real word, randomly generated and verified to be solvable within six misses.",
              "Turns. A coin toss decides who starts. A correct letter keeps your turn; a miss passes it. The starting player alternates each round.",
              "Scoring. +1 point per revealed letter, +2 bonus for completing the word. Highest total after five rounds wins.",
              "Misses. Six shared misses end the round and reveal the word. Nobody gets the bonus.",
              "Hints. The category is shown from the start; the hint unlocks automatically after two wrong guesses.",
              "Cheats. Offline only. Open the Cheats panel for assists; using them tags the result as assisted.",
            ] },
            { title: "Controls", paragraphs: [
              'Tap the letter pad or type A-Z. <span class="gui-kbd">Enter</span> starts a game, <span class="gui-kbd">Esc</span> closes panels. Hold <span class="gui-kbd">Shift</span> for <span class="gui-kbd">H</span> help, <span class="gui-kbd">C</span> cheats, <span class="gui-kbd">P</span> pause and <span class="gui-kbd">R</span> restart while it is your turn (plain letters are guesses). Press <span class="gui-kbd">?</span> for this guide at any time.',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "close-help",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheat",
          paragraphs: ['<p>Assists for offline play. Using any of them tags the final result as assisted and blocks the best score. The game is frozen while this panel is open.</p>'],
          cardActions: [
            { key: "cheat", value: "reveal", label: "Reveal a letter" },
            { key: "cheat", value: "peek", label: "Peek at the word" },
            { key: "cheat", value: "erase", label: "Erase a miss" },
            { key: "cheat", value: "skip", label: "New word" },
            { key: "cheat", value: "stun", label: "Stun the bot" },
          ],
        },
        peek: {
          title: "Peek",
          closeLabel: "Close now", closeAction: "close-peek",
          body: '<div class="wg-peek-word" data-peek-word></div><p>Memorize it - this panel closes automatically.</p>',
        },
      },
    });

    /* UI-kit alias: tombol overlay memakai data-act lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (["start", "again", "resume", "close-help", "close-cheat", "close-peek"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s, r) => (r || root).querySelector(s);
    const hud = {
        status: $("[data-hud=\"status\"]"), dot: $("[data-dot]"),
        round: $("[data-hud=\"round\"]"), miss: $("[data-hud=\"miss\"]"),
        seat: $("[data-chip-seat]"), seatNo: $("[data-seatno]"),
        chip: [0, 1].map((i) => $('[data-pchip="' + i + '"]')),
        name: [0, 1].map((i) => $('[data-pchip="' + i + '"] [data-name]')),
        score: [0, 1].map((i) => $('[data-pchip="' + i + '"] [data-score]')),
    };
    const slotsEl = $("[data-slots]");
    const keysEl = $("[data-keys]");
    const hintEl = $("[data-hintbox]");
    const lastEl = $("[data-last]");
    const bannerEl = $("[data-banner]");
    const toastEl = $("[data-toast]");
    const figParts = Array.from(root.querySelectorAll(".wg-part"));
    const ovStart = $('[data-ov="start"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const ovCheat = $('[data-ov="cheats"]');
    const ovPeek = $('[data-ov="peek"]');
    const startBtn = $('[data-act="start"]', ovStart);
    const startWait = $("[data-start-wait]");
    const startMode = $("[data-start-mode]");
    const overTitle = $("[data-over-title]");
    const overReason = $("[data-over-reason]");
    const overScores = $("[data-over-scores]");
    const overBadge = $("[data-over-badge]");
    const againBtn = $('[data-act="again"]');
    const overWait = $("[data-over-wait]");
    const peekWord = $("[data-peek-word]");
    const btnHelp = $("[data-help]");
    const btnCheats = $("[data-cheats]");
    const btnPause = $("[data-pause]");
    const btnRestart = $("[data-restart]");

    /* ---------- internal How to play (first run only) ---------- */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("wordGuessHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("wordGuessHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }

    /* ---------- virtual letter pad (mobile + mouse) ---------- */
    const keyBtns = {};
    for (let i = 0; i < 26; i++) {
        const ch = String.fromCharCode(65 + i);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wg-key";
        b.textContent = ch;
        b.setAttribute("data-letter", ch);
        keysEl.appendChild(b);
        keyBtns[ch] = b;
    }

    /* ---------- helpers ---------- */
    function mySeat() {
        if (!online) return 0;
        if (!state) return null;
        return room.isHost ? state.hostSeat : 1 - state.hostSeat;
    }
    const canStart = () => !online || room.isHost;
    function nameFor(seat) {
        if (seat === mySeat()) return "You";
        if (state && state.names && state.names[seat]) return state.names[seat];
        return "Player " + (seat + 1);
    }
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("wg-on");
        later(() => toastEl.classList.remove("wg-on"), 1500);
    }
    function localOverlayOpen() {
        return helpOpen || cheatsOpen || peekOpen || paused;
    }
    function closeLocalOverlays() {
        helpOpen = false;
        cheatsOpen = false;
        peekOpen = false;
        paused = false;
        syncFreeze();
        render();
    }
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
    function announceStart(s) {
        const who = s.turn === mySeat() ? "You start" : nameFor(s.turn) + " starts";
        if (online)
            toast("You are Player " + (mySeat() + 1) + " - " + who + " (coin toss)");
        else toast(who + " (coin toss)");
    }

    /* ---------- render ---------- */
    function render() {
        const s = state;
        const me = mySeat();
        const rec = s && s.words && s.words[s.round] ? s.words[s.round] : null;
        const word = rec ? rec.w : "";
        const playing = Boolean(s && s.phase === "playing");
        const myTurn = playing && me !== null && s.turn === me;
        const revealAll = Boolean(s && (s.phase === "between" || s.phase === "over"));

        /* status + info (HUD) */
        let st = "Ready", dotColor = "#9ca3af";
        if (!s) st = "Connecting...";
        else if (s.phase === "lobby") {
            st = canStart() ? "Ready - press start" : "Waiting for host...";
        } else if (s.phase === "between") {
            st = s.between && s.between.type === "solved" ? "Word solved" : "Round failed";
            dotColor = s.between && s.between.type === "solved" ? "#059669" : "#dc2626";
        } else if (s.phase === "over") {
            st = "Game over";
            dotColor = s.winner === me ? "#059669" : "#dc2626";
        } else if (myTurn) {
            st = "Your turn - pick a letter";
            dotColor = "#4f46e5";
        } else {
            st = online ? "Opponent is thinking..." : s.botStun > 0 ? "Bot is stunned..." : "Bot is thinking...";
            dotColor = "#f59e0b";
        }
        hud.status.textContent = st;
        hud.dot.style.background = dotColor;

        /* chips + skor */
        hud.round.textContent = s && s.phase !== "lobby" ? Math.min(s.round + 1, ROUNDS) + "/" + ROUNDS : "-";
        hud.miss.textContent = s && s.phase !== "lobby" ? s.wrongs.length + "/" + LIVES : "-";
        hud.seat.hidden = !online || !s;
        if (online && me !== null) hud.seatNo.textContent = "P" + (me + 1);
        for (let i = 0; i < 2; i++) {
            hud.name[i].textContent = nameFor(i);
            hud.score[i].textContent = s ? s.scores[i] : 0;
            hud.chip[i].classList.toggle("wg-turn", playing && s.turn === i);
        }

        /* figure */
        figParts.forEach((p, i) =>
            p.classList.toggle("wg-on", Boolean(s && i < s.wrongs.length)),
        );

        /* slots (rebuilt hanya saat berubah, animasi huruf baru) */
        const sig = word + "|" + (s ? s.guessed.join("") : "") + "|" + (s ? s.phase : "");
        if (sig !== slotSig) {
            slotSig = sig;
            slotsEl.innerHTML = "";
            if (word) {
                for (const ch of word) {
                    const d = document.createElement("div");
                    d.className = "wg-slot";
                    const sp = document.createElement("span");
                    sp.textContent = ch;
                    d.appendChild(sp);
                    const known = s.guessed.indexOf(ch) >= 0;
                    if (known) {
                        d.classList.add("wg-in");
                        if (prevGuessed.indexOf(ch) < 0) d.classList.add("wg-new");
                    } else if (revealAll) d.classList.add("wg-reveal");
                    slotsEl.appendChild(d);
                }
            }
            prevGuessed = s ? s.guessed.slice() : [];
        }

        /* hint: kategori selalu tampil, hint terbuka setelah HINT_AT salah */
        if (!rec) {
            hintEl.innerHTML = s ? "Press start to begin." : "Connecting to the room...";
        } else {
            const cat = rec.c.charAt(0).toUpperCase() + rec.c.slice(1);
            const unlocked = s.wrongs.length >= HINT_AT || revealAll;
            hintEl.innerHTML =
                "<div><b>Category:</b> " + cat + " - " + word.length + " letters</div>" +
                (unlocked
                    ? '<div class="wg-unlocked"><b>Hint:</b> ' + rec.h + "</div>"
                    : "<div>Hint unlocks after " + HINT_AT + " misses.</div>");
        }

        /* baris event terakhir */
        let lastTxt = "";
        if (s && s.last) {
            const L = s.last;
            lastTxt = L.hit
                ? nameFor(L.by) + " guessed " + L.letter + " - " + L.count + " letter" + (L.count > 1 ? "s" : "") + (L.cheat ? " (cheat)" : "")
                : "No " + L.letter + " - turn passes";
        } else if (playing) lastTxt = myTurn ? "Pick a letter." : "Waiting for the other player...";
        lastEl.textContent = lastTxt;

        /* keyboard */
        for (const ch in keyBtns) {
            const b = keyBtns[ch];
            const hit = Boolean(s && s.guessed.indexOf(ch) >= 0);
            const miss = Boolean(s && s.wrongs.indexOf(ch) >= 0);
            b.disabled = !myTurn || hit || miss;
            b.classList.toggle("wg-hit", hit);
            b.classList.toggle("wg-miss", miss);
            b.classList.toggle("wg-off", !myTurn && !hit && !miss);
        }

        /* banner antar ronde */
        if (s && s.phase === "between" && s.between) {
            const b = s.between;
            bannerEl.hidden = false;
            bannerEl.innerHTML =
                b.type === "solved"
                    ? "<b>" + nameFor(b.by) + "</b> solved <b>" + b.word + "</b>" + (b.bonus ? " (+" + b.bonus + " bonus)" : "") + " - next round starting..."
                    : "Six misses - the word was <b>" + b.word + "</b> - next round starting...";
        } else bannerEl.hidden = true;

        /* overlays: help > cheats > pause > peek > start/over */
        const covered = helpOpen || cheatsOpen || paused;
        ovStart.hidden = Boolean(s && s.phase !== "lobby") || covered;
        if (s && s.phase === "lobby") {
            startMode.textContent = online
                ? "Online duel - seats and first turn are randomized each game."
                : "You vs Bot - a coin toss decides who starts.";
            startBtn.hidden = !canStart() || !s;
            startWait.hidden = canStart() && Boolean(s);
            startWait.textContent = s ? "Waiting for the host to start..." : "Connecting to the room...";
        }
        ovOver.hidden = !(s && s.phase === "over") || covered;
        if (s && s.phase === "over") {
            overTitle.textContent =
                s.winner === -1 || s.winner === null ? "Draw" : s.winner === me ? "You win" : nameFor(s.winner) + " wins";
            overReason.textContent = s.solvedCount + "/" + ROUNDS + " words were solved this run.";
            overScores.textContent = nameFor(0) + " " + s.scores[0] + " - " + s.scores[1] + " " + nameFor(1);
            overBadge.hidden = !s.cheatsUsed;
            againBtn.hidden = !canStart();
            overWait.hidden = canStart();
            if (META.bestKey && bestSavedSeed !== s.seed) {
                bestSavedSeed = s.seed;
                if (!s.cheatsUsed && me !== null) {
                    try {
                        const old = Number(localStorage.getItem(META.bestKey)) || 0;
                        if (s.scores[me] > old)
                            localStorage.setItem(META.bestKey, String(s.scores[me]));
                    } catch (err) { /* storage tidak tersedia */ }
                }
            }
        }
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        ovCheat.hidden = !cheatsOpen || helpOpen || paused;
        ovPeek.hidden = !peekOpen || helpOpen || cheatsOpen || paused;
        ovHelp.hidden = !helpOpen;

        /* tombol HUD */
        btnHelp.classList.toggle("on", helpOpen);
        btnCheats.disabled = online;
        btnCheats.title = online ? "Cheats are disabled in online rooms" : "Open cheat panel (C)";
        btnCheats.classList.toggle("on", cheatsOpen);
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: online, active: paused });
        btnPause.setAttribute("title", paused ? "Resume (P / Esc)" : "Pause (P / Esc)");
        btnRestart.disabled = !canStart();

        /* pengumuman transisi (berlaku untuk host, guest, dan lokal) */
        if (s) {
            const newRun = prev.seed !== s.seed && s.phase !== "lobby";
            const began = prev.phase === "lobby" && s.phase === "playing";
            if (newRun || began) announceStart(s);
            if (
                playing && prev.seed === s.seed && prev.round === s.round &&
                prev.wrongs < HINT_AT && s.wrongs.length >= HINT_AT
            )
                toast("Hint unlocked");
            prev = { seed: s.seed, phase: s.phase, round: s.round, wrongs: s.wrongs.length };
        }
    }

    /* ---------- publish (host menulis state kanonik) ---------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        syncBot();
    }

    /* ---------- alur ronde ---------- */
    function enterBetween(info) {
        state.phase = "between";
        state.between = Object.assign({ word: state.words[state.round].w }, info);
        later(advanceRound, 2000);
    }
    function advanceRound() {
        if (!state || state.phase !== "between") return;
        if (state.round + 1 >= ROUNDS) {
            state.phase = "over";
            state.winner =
                state.scores[0] === state.scores[1] ? -1 : state.scores[0] > state.scores[1] ? 0 : 1;
        } else {
            state.round++;
            state.starter = 1 - state.starter;
            state.turn = state.starter;
            state.guessed = [];
            state.wrongs = [];
            state.last = null;
            state.between = null;
            state.phase = "playing";
        }
        publish();
    }
    function lobbyState() {
        const hostSeat = online ? (Math.random() < 0.5 ? 0 : 1) : 0;
        const names = ["Player 1", "Player 2"];
        if (online) names[hostSeat] = cleanName(playerName) || "Player " + (hostSeat + 1);
        else {
            names[0] = cleanName(playerName) || "You";
            names[1] = "Bot";
        }
        return normalizeState({ phase: "lobby", hostSeat, names });
    }
    function startGame() {
        clearTimers();
        closeLocalOverlays();
        const seed = (Math.random() * 1e9) | 0;
        const r = rng(seed);
        const words = generateLevels(seed);
        const starter = r() < 0.5 ? 0 : 1; // koin: siapa jalan duluan
        const hostSeat = online ? (r() < 0.5 ? 0 : 1) : 0; // acak posisi pemain
        const names = ["Player 1", "Player 2"];
        if (online) {
            names[hostSeat] = cleanName(playerName) || "Player " + (hostSeat + 1);
            if (state && state.names) {
                const g = 1 - state.hostSeat;
                if (state.names[g]) names[1 - hostSeat] = state.names[g];
            }
        } else {
            names[0] = cleanName(playerName) || "You";
            names[1] = "Bot";
        }
        state = normalizeState({
            seed,
            phase: "playing",
            round: 0,
            words,
            starter,
            turn: starter,
            hostSeat,
            names,
            scores: [0, 0],
        });
        slotSig = "";
        prevGuessed = [];
        publish();
    }

    /* ---------- cheats (offline) ---------- */
    function applyCheat(kind) {
        if (!state || state.phase !== "playing") {
            toast("Start a game first");
            return;
        }
        const rec = state.words[state.round];
        if (kind === "reveal") {
            const rest = [];
            for (const ch of new Set(rec.w))
                if (state.guessed.indexOf(ch) < 0) rest.push(ch);
            if (!rest.length) return;
            const ch = rest[Math.floor(Math.random() * rest.length)];
            const res = applyGuess(rec.w, state.guessed, ch);
            state.guessed = res.guessed;
            state.cheatsUsed = true;
            state.last = { letter: ch, by: state.turn, hit: true, count: rec.w.split(ch).length - 1, cheat: true };
            if (res.solved) enterBetween({ type: "solved", by: state.turn, bonus: 0 });
            publish();
            toast("Cheat: revealed " + ch);
        } else if (kind === "erase") {
            if (!state.wrongs.length) {
                toast("No misses to erase");
                return;
            }
            const ch = state.wrongs.pop();
            state.cheatsUsed = true;
            publish();
            toast("Cheat: erased miss " + ch);
        } else if (kind === "skip") {
            const fresh = pickFreshWord(state.words);
            if (!fresh) {
                toast("No replacement word available");
                return;
            }
            state.words[state.round] = fresh;
            state.guessed = [];
            state.wrongs = [];
            state.last = null;
            state.cheatsUsed = true;
            slotSig = "";
            prevGuessed = [];
            publish();
            toast("Cheat: new word dealt");
        } else if (kind === "stun") {
            state.botStun += 2;
            state.cheatsUsed = true;
            publish();
            toast("Cheat: the bot will miss twice");
        }
    }
    function doPeek() {
        if (!state || state.phase !== "playing") {
            toast("Start a game first");
            return;
        }
        state.cheatsUsed = true;
        publish();
        cheatsOpen = false;
        peekWord.textContent = state.words[state.round].w;
        peekOpen = true;
        syncFreeze();
        render();
        later(() => {
            peekOpen = false;
            syncFreeze();
            render();
        }, 2500);
    }

    /* ---------- reducer kanonik ---------- */
    function applyAction(action, actor) {
        if (!action || typeof action !== "object") return;
        const t = action.type;
        if (t === "hello") {
            if (online && state && actor !== state.hostSeat) {
                const n = cleanName(action.name);
                if (n) {
                    state.names[actor] = n;
                    publish();
                }
            }
            return;
        }
        if (!state) return;
        if (t === "start") {
            if (online && actor !== state.hostSeat) return;
            startGame();
            return;
        }
        if (t === "cheat") {
            if (online) return; // cheat hanya offline
            applyCheat(action.kind);
            return;
        }
        if (t !== "guess") return;
        if (state.phase !== "playing" || actor !== state.turn) return;
        const letter = String(action.letter || "").toUpperCase();
        if (!/^[A-Z]$/.test(letter)) return;
        if (state.guessed.indexOf(letter) >= 0 || state.wrongs.indexOf(letter) >= 0) return;
        const rec = state.words[state.round];
        const res = applyGuess(rec.w, state.guessed, letter);
        if (!online && actor === 1 && state.botStun > 0) state.botStun--;
        if (res.wrong) {
            state.wrongs.push(letter);
            state.last = { letter, by: actor, hit: false };
            if (state.wrongs.length >= LIVES) enterBetween({ type: "fail" });
            else state.turn = 1 - actor;
        } else {
            const count = rec.w.split(letter).length - 1;
            state.guessed = res.guessed;
            state.scores[actor] += count;
            state.last = { letter, by: actor, hit: true, count };
            if (res.solved) {
                state.scores[actor] += SOLVE_BONUS;
                state.solvedCount++;
                enterBetween({ type: "solved", by: actor, bonus: SOLVE_BONUS });
            }
        }
        publish();
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, online ? state.hostSeat : 0);
    }
    function tryGuess(letter) {
        if (!state || state.phase !== "playing") return;
        if (state.turn !== mySeat()) {
            const now = Date.now();
            if (now - nagAt > 1200) {
                nagAt = now;
                toast("Wait for your turn");
            }
            return;
        }
        submitAction({ type: "guess", letter });
    }

    /* ---------- bot (hanya mode ai, dijalankan sisi lokal) ---------- */
    function syncBot() {
        if (botTimer) {
            cancelLater(botTimer);
            botTimer = null;
        }
        if (online || !state || state.phase !== "playing" || state.turn !== 1) return;
        botTimer = later(() => {
            botTimer = null;
            if (!state || state.phase !== "playing" || state.turn !== 1) return;
            if (frozen()) { syncBot(); return; }
            const rec = state.words[state.round];
            const letter = botPickLetter(rec.w, state.guessed, state.wrongs, state.botStun > 0);
            if (letter) applyAction({ type: "guess", letter }, 1);
        }, 800 + Math.random() * 700);
    }

    /* ---------- input: mouse / sentuh (delegasi) ---------- */
    function handleClick(event) {
        const el = event.target.closest("[data-exit],[data-help],[data-cheats],[data-pause],[data-restart],[data-act],[data-letter],[data-cheat]");
        if (!el || !root.contains(el)) return;
        if (el.hasAttribute("data-exit")) { onExit(); return; }
        if (el.disabled) return;
        if (el.hasAttribute("data-help")) { toggleHelp(); return; }
        if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
        if (el.hasAttribute("data-pause")) { setPaused(); return; }
        if (el.hasAttribute("data-restart")) { if (canStart()) submitAction({ type: "start" }); return; }
        const letter = el.getAttribute("data-letter");
        if (letter) {
            if (!localOverlayOpen()) tryGuess(letter);
            return;
        }
        const cheat = el.getAttribute("data-cheat");
        if (cheat) {
            if (online || localOverlayOpen() && cheat !== "peek") return;
            if (cheat === "peek") doPeek();
            else submitAction({ type: "cheat", kind: cheat });
            return;
        }
        const act = el.getAttribute("data-act");
        if (act === "start" || act === "restart" || act === "again") submitAction({ type: "start" });
        else if (act === "resume") setPaused(false);
        else if (act === "help") toggleHelp();
        else if (act === "close-help") toggleHelp(false);
        else if (act === "close-cheat") toggleCheats(false);
        else if (act === "close-peek") { peekOpen = false; syncFreeze(); render(); }
    }

    /* ---------- input: keyboard fisik (desktop) ---------- */
    function handleKey(event) {
        if (!root.isConnected) return;
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
        const t = event.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if ((event.key === "Enter" || event.key === " ") && t && t.closest && t.closest("button")) return;
        const k = event.key, c = event.code;
        const typing = Boolean(state && state.phase === "playing" && mySeat() === state.turn && !localOverlayOpen());
        const shortcut = () => event.shiftKey || !typing;
        /* priority: help → cheats → pause/Esc → restart → game actions */
        if (k === "?" || (c === "KeyH" && shortcut())) { toggleHelp(); event.preventDefault(); return; }
        if (c === "KeyC" && shortcut()) { toggleCheats(); event.preventDefault(); return; }
        if (c === "KeyP" && shortcut()) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (peekOpen) { peekOpen = false; syncFreeze(); render(); }
            else setPaused();
            event.preventDefault(); return;
        }
        if (k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            else if (peekOpen) { peekOpen = false; syncFreeze(); render(); }
            event.preventDefault(); return;
        }
        if (c === "KeyR" && shortcut()) { if (canStart()) submitAction({ type: "start" }); event.preventDefault(); return; }
        if (localOverlayOpen()) {
            if (k === "Enter") {
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (paused) setPaused(false);
                else if (peekOpen) { peekOpen = false; syncFreeze(); render(); }
                event.preventDefault();
            }
            return;
        }
        if (!state) return;
        if ((state.phase === "lobby" || state.phase === "over") && canStart()) {
            if (k === "Enter") { submitAction({ type: "start" }); event.preventDefault(); }
            return;
        }
        if (/^[a-zA-Z]$/.test(k)) { tryGuess(k.toUpperCase()); event.preventDefault(); }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------- wiring mode ---------- */
    if (online) {
        track(room.onRoom((nextRoom) => {
            roomData = nextRoom;
            render();
        }));
        if (room.isHost) {
            state = lobbyState();
            publish();
            // seat guest = kebalikan seat host (posisi diacak tiap game)
            track(room.onAction((action) => applyAction(action, state ? 1 - state.hostSeat : 1)));
        } else {
            track(room.onState((nextState) => {
                state = normalizeState(nextState);
                if (state && !helloSent) {
                    helloSent = true;
                    submitAction({ type: "hello", name: playerName });
                }
                render();
            }));
        }
    } else {
        state = lobbyState();
        render();
    }
    syncFreeze();

    return {
        destroy() {
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            offs.forEach((off) => {
                try {
                    off();
                } catch (err) { /* abaikan */ }
            });
            root.replaceChildren();
        },
    };
}