/* ==== GAME: word-guess.js ==== */
/*
  Word Guess - singleplayer hangman word puzzle.
  Format template baru (ES module):
    1. META di bawah dibaca oleh tools/build-games-manifest.mjs
    2. mount(root, context) berisi seluruh logika game
  Simpan file ini sebagai games/word-guess.js (id META = nama file),
  lalu jalankan: node tools/build-games-manifest.mjs

  Fitur:
  - UI minimalis lewat UI kit bersama (JS/game-ui.js + CSS/game-ui.css).
  - Overlay "How to play" muncul pertama kali saat masuk game.
  - Level generator acak ber-seed; tiap kata DIVERIFIKASI bisa diselesaikan
    oleh solver internal dalam 6 salah (kata asli + kategori + hint).
  - Tombol Cheats (offline): reveal letter, peek word, erase miss, new word.
    Hasil ditandai "assisted" dan tidak masuk skor terbaik.
  - Virtual letter pad untuk mobile (target sentuh >= 44px) + keyboard fisik
    A-Z, Enter (start), Esc (tutup panel) dan mouse untuk desktop.
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- word-guess (.wg-) ---- */
.wg-board[data-board]{position:relative;display:flex;flex-direction:column;min-height:0;padding:14px;overflow:hidden}
.wg-play{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;gap:12px}
.wg-main{display:grid;grid-template-columns:minmax(160px,240px) minmax(0,1fr);gap:16px;align-items:stretch;flex:1 1 auto;min-height:0}
.wg-left,.wg-right{display:flex;flex-direction:column;min-width:0;gap:12px}
.wg-left{align-items:center;justify-content:center;padding:12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft)}
.wg-fig{width:min(100%,220px);height:auto;display:block}
.wg-part{opacity:.08;transition:opacity .18s ease}
.wg-part.wg-on{opacity:1}
.wg-hintbox{width:100%;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-muted);font:600 12px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}
.wg-hintbox b{color:var(--gui-ink)}
.wg-unlocked{margin-top:4px;color:var(--gui-ink)}
.wg-right{justify-content:center;padding:12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface)}
.wg-slots{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;min-height:56px}
.wg-slot{width:clamp(34px,4.5vw,48px);height:clamp(42px,5.2vw,56px);display:grid;place-items:center;border-bottom:3px solid var(--gui-line);color:var(--gui-muted);font:700 clamp(20px,3vw,30px)/1 ui-monospace,SFMono-Regular,Menlo,monospace}
.wg-slot span{opacity:0;transform:translateY(6px);transition:opacity .15s ease,transform .15s ease}
.wg-slot.wg-in{color:var(--gui-ink);border-bottom-color:var(--gui-accent)}
.wg-slot.wg-in span,.wg-slot.wg-reveal span{opacity:1;transform:none}
.wg-slot.wg-reveal{color:var(--gui-red);border-bottom-color:var(--gui-red)}
.wg-slot.wg-new span{animation:wgPop .22s ease}
@keyframes wgPop{0%{transform:translateY(6px) scale(.8);opacity:0}100%{transform:none;opacity:1}}
.wg-last{min-height:20px;text-align:center;color:var(--gui-muted);font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.wg-keys{display:grid;grid-template-columns:repeat(13,minmax(0,1fr));gap:6px;width:100%}
.wg-key{min-height:44px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface-soft);color:var(--gui-ink);font:700 13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;transition:border-color .12s ease,background .12s ease,color .12s ease,transform .08s ease}
.wg-key:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.wg-key:active:not(:disabled){transform:translateY(1px)}
.wg-key:disabled{cursor:default}
.wg-key.wg-hit{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.wg-key.wg-miss{background:transparent;color:var(--gui-muted);opacity:.45}
.wg-key.wg-off{opacity:.7}
.wg-banner{padding:10px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);color:var(--gui-ink);text-align:center;font:600 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.wg-banner b{color:var(--gui-accent)}
.wg-toast{position:absolute;left:50%;bottom:10px;transform:translateX(-50%) translateY(8px);padding:8px 14px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease;z-index:3;box-shadow:var(--gui-shadow)}
.wg-toast.wg-on{opacity:1;transform:translateX(-50%) translateY(0)}
.wg-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.wg-peek-word{padding:14px 16px;margin:0 0 10px;border:1px dashed var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);color:var(--gui-ink);font:700 clamp(24px,5vw,40px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-align:center}
.wg-final{font:700 13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.wg-badge{display:inline-flex;align-items:center;padding:5px 10px;border:1px solid var(--gui-amber);border-radius:999px;color:var(--gui-amber);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;text-transform:uppercase}
@media (max-width:900px){
.wg-main{grid-template-columns:1fr;gap:12px}
.wg-left{flex-direction:row;align-items:center;justify-content:center;gap:12px}
.wg-fig{width:min(38vw,180px)}
.wg-hintbox{flex:1 1 0}
}
@media (max-width:640px){
.wg-board[data-board]{padding:10px}
.wg-left{flex-direction:column}
.wg-fig{width:min(52vw,170px)}
.wg-keys{grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
.wg-key{min-height:42px;font-size:12px}
.wg-slot{width:clamp(28px,8vw,40px);height:clamp(38px,10vw,48px)}
}
@media (prefers-reduced-motion:reduce){
.wg-part,.wg-slot span,.wg-key,.wg-toast{transition:none;animation:none}
}
`;


export const META = {
  id: "word-guess", // harus sama dengan nama file (tanpa .js)
  name: "Word Guess",
  category: "words",
  catLabel: "Word",
  desc: "Guess hidden words letter by letter across five rounds. Use the category and hint, avoid six misses, and chase your best score.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="15" width="11" height="16" rx="3"/><path d="M7 23h5"/><rect x="18.5" y="15" width="11" height="16" rx="3"/><path d="M21.5 23h5"/><rect x="33" y="15" width="11" height="16" rx="3" stroke-dasharray="4 4"/><path d="M38.5 20.5a2.4 2.4 0 1 1 2.4 2.4v1.4"/><circle cx="38.5" cy="26.8" r="1" fill="currentColor" stroke="none"/></svg>',
  bg: ["#e0e7ff", "#a5b4fc"],
  bestKey: "wordGuessBest",
};

/* ---------- pure logic ---------- */
const LIVES = 6; // salah maksimal per kata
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
/* ---------- end pure logic ---------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"word-guess"), GAME_CSS);
  const { onExit = () => {} } = context;
  let state = null;

  /* ---------- util lokal ---------- */
  const offs = [];
  let timers = [];
  let timerTick = null;
  let frozenAt = 0;
  let nagAt = 0;
  let bestSavedSeed = -1;
  let prev = { seed: -1, phase: "", round: -1, wrongs: 0 };
  let slotSig = "";
  let prevGuessed = [];
  let helpOpen = true, cheatsOpen = false, paused = false, peekOpen = false;
  const track = (off) => {
    if (typeof off === "function") offs.push(off);
  };
  /* Virtual timers: freeze while help/cheats/pause are open. */
  const virtualNow = () => frozenAt || Date.now();
  const frozen = () => paused || helpOpen || cheatsOpen || peekOpen;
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
      score: s.score || 0,
      last: s.last || null,
      between: s.between || null,
      cheatsUsed: Boolean(s.cheatsUsed),
      solvedCount: s.solvedCount || 0,
    };
  }

  /* ---------- shell (UI kit bersama) ---------- */
  const ui = createGameShell(root, {
    prefix: "wg",
    category: context.category || META.category,
    hud: { keys: { level: "round", score: "score", best: "best" }, hiddenChips: ["time"] },
    info: [
      { raw: '<span class="gui-chip" data-hud="statuschip"><i class="wg-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
      { raw: '<span class="gui-chip">MISSES <b data-hud="miss">0/6</b></span>' },
      { raw: '<span class="gui-chip">SOLVED <b data-hud="solved">0/5</b></span>' },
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
        mk("div", { class: "wg-keys", "data-keys": "", role: "group", "aria-label": "Letter keyboard" }, right);
        mk("div", { class: "wg-banner", "data-banner": "", hidden: "" }, play);
        mk("div", { class: "wg-toast", "data-toast": "", "aria-live": "polite" }, board);
        return {};
      },
    },
    overlays: {
      start: {
        title: "Word Guess",
        headExtra: '<span class="gui-note">5 rounds · 6 misses</span>',
        body: '<p>Guess the hidden word one letter at a time. A correct letter reveals every matching spot and scores points. Six wrong guesses end the round. The category is always shown, and the hint unlocks after two misses.</p>',
        primary: "Start game", primaryAction: "start",
        actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
      },
      over: {
        title: '<span data-over-title>Game over</span>',
        body: '<p data-over-reason></p><p class="wg-final" data-over-scores></p>' +
          '<span class="wg-badge" data-over-badge hidden>Assisted run - cheats were used</span>',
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
            "Guessing. Pick a letter from the pad or your keyboard. Correct letters reveal every matching spot and score 1 point each.",
            "Scoring. Complete a word for a +2 bonus. Your best score is saved when no cheats are used.",
            "Misses. Six wrong guesses end the round and reveal the word. No completion bonus is awarded.",
            "Hints. The category is shown from the start; the hint unlocks automatically after two wrong guesses.",
            "Cheats. Open the Cheats panel for assists; using them tags the result as assisted and blocks the best score.",
          ] },
          { title: "Controls", paragraphs: [
            'Tap the letter pad or type A-Z. <span class="gui-kbd">Enter</span> starts a game, <span class="gui-kbd">Esc</span> closes panels. Hold <span class="gui-kbd">Shift</span> for <span class="gui-kbd">H</span> help, <span class="gui-kbd">C</span> cheats, <span class="gui-kbd">P</span> pause and <span class="gui-kbd">R</span> restart while a round is active (plain letters are guesses). Press <span class="gui-kbd">?</span> for this guide at any time.',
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
    status: $("[data-hud=\"status\"]"),
    dot: $("[data-dot]"),
    round: $("[data-hud=\"round\"]"),
    score: $("[data-hud=\"score\"]"),
    best: $("[data-hud=\"best\"]"),
    miss: $("[data-hud=\"miss\"]"),
    solved: $("[data-hud=\"solved\"]"),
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
  const overTitle = $("[data-over-title]");
  const overReason = $("[data-over-reason]");
  const overScores = $("[data-over-scores]");
  const overBadge = $("[data-over-badge]");
  const peekWord = $("[data-peek-word]");
  const btnHelp = $("[data-help]");
  const btnCheats = $("[data-cheats]");
  const btnPause = $("[data-pause]");

  /* ---------- best score ---------- */
  let bestScore = 0;
  try { bestScore = Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { bestScore = 0; }

  /* ---------- virtual letter pad ---------- */
  const keyBtns = {};
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "wg-key";
    b.textContent = ch;
    b.setAttribute("data-letter", ch);
    b.setAttribute("aria-label", "Letter " + ch);
    keysEl.appendChild(b);
    keyBtns[ch] = b;
  }

  /* ---------- helpers ---------- */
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
    if (helpOpen) { cheatsOpen = false; paused = false; peekOpen = false; }
    syncFreeze();
    render();
  }
  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) { helpOpen = false; paused = false; peekOpen = false; }
    syncFreeze();
    render();
  }
  function setPaused(on) {
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) { helpOpen = false; cheatsOpen = false; peekOpen = false; }
    syncFreeze();
    render();
  }

  /* ---------- render ---------- */
  function render() {
    const s = state;
    const rec = s && s.words && s.words[s.round] ? s.words[s.round] : null;
    const word = rec ? rec.w : "";
    const playing = Boolean(s && s.phase === "playing");
    const revealAll = Boolean(s && (s.phase === "between" || s.phase === "over"));

    let st = "Ready", dotColor = "#9ca3af";
    if (!s) st = "Ready";
    else if (s.phase === "lobby") st = "Ready - press start";
    else if (s.phase === "between") {
      st = s.between && s.between.type === "solved" ? "Word solved" : "Round failed";
      dotColor = s.between && s.between.type === "solved" ? "#059669" : "#dc2626";
    } else if (s.phase === "over") {
      st = "Game over";
      dotColor = s.solvedCount >= Math.ceil(ROUNDS / 2) ? "#059669" : "#dc2626";
    } else {
      st = "Pick a letter";
      dotColor = "#4f46e5";
    }
    hud.status.textContent = st;
    hud.dot.style.background = dotColor;

    hud.round.textContent = s && s.phase !== "lobby" ? Math.min(s.round + 1, ROUNDS) + "/" + ROUNDS : "-";
    hud.score.textContent = s ? String(s.score) : "0";
    hud.best.textContent = String(bestScore);
    hud.miss.textContent = s && s.phase !== "lobby" ? s.wrongs.length + "/" + LIVES : "0/" + LIVES;
    hud.solved.textContent = (s ? s.solvedCount : 0) + "/" + ROUNDS;

    figParts.forEach((p, i) =>
      p.classList.toggle("wg-on", Boolean(s && i < s.wrongs.length)),
    );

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

    if (!rec) {
      hintEl.innerHTML = "Press start to begin.";
    } else {
      const cat = rec.c.charAt(0).toUpperCase() + rec.c.slice(1);
      const unlocked = s.wrongs.length >= HINT_AT || revealAll;
      hintEl.innerHTML =
        "<div><b>Category:</b> " + cat + " - " + word.length + " letters</div>" +
        (unlocked
          ? '<div class="wg-unlocked"><b>Hint:</b> ' + rec.h + "</div>"
          : "<div>Hint unlocks after " + HINT_AT + " misses.</div>");
    }

    let lastTxt = "";
    if (s && s.last) {
      const L = s.last;
      lastTxt = L.hit
        ? "Good guess: " + L.letter + " - " + L.count + " letter" + (L.count > 1 ? "s" : "") + (L.cheat ? " (cheat)" : "")
        : "No " + L.letter + " in this word";
    } else if (playing) lastTxt = "Pick a letter.";
    lastEl.textContent = lastTxt;

    for (const ch in keyBtns) {
      const b = keyBtns[ch];
      const hit = Boolean(s && s.guessed.indexOf(ch) >= 0);
      const miss = Boolean(s && s.wrongs.indexOf(ch) >= 0);
      b.disabled = !playing || hit || miss;
      b.classList.toggle("wg-hit", hit);
      b.classList.toggle("wg-miss", miss);
      b.classList.toggle("wg-off", !playing && !hit && !miss);
    }

    if (s && s.phase === "between" && s.between) {
      const b = s.between;
      bannerEl.hidden = false;
      bannerEl.innerHTML =
        b.type === "solved"
          ? "Solved <b>" + b.word + "</b>" + (b.bonus ? " (+" + b.bonus + " bonus)" : "") + " - next round starting..."
          : "Six misses - the word was <b>" + b.word + "</b> - next round starting...";
    } else bannerEl.hidden = true;

    const covered = helpOpen || cheatsOpen || paused;
    ovStart.hidden = Boolean(s && s.phase !== "lobby") || covered;
    ovOver.hidden = !(s && s.phase === "over") || covered;
    if (s && s.phase === "over") {
      overTitle.textContent = s.solvedCount === ROUNDS ? "Perfect run" : s.solvedCount > 0 ? "Run complete" : "Game over";
      overReason.textContent = "You solved " + s.solvedCount + "/" + ROUNDS + " words.";
      overScores.textContent = "Score " + s.score + " - Best " + bestScore;
      overBadge.hidden = !s.cheatsUsed;
      if (META.bestKey && bestSavedSeed !== s.seed) {
        bestSavedSeed = s.seed;
        if (!s.cheatsUsed) {
          try {
            const old = Number(localStorage.getItem(META.bestKey)) || 0;
            if (s.score > old) {
              localStorage.setItem(META.bestKey, String(s.score));
              bestScore = s.score;
              hud.best.textContent = String(bestScore);
              overScores.textContent = "Score " + s.score + " - Best " + bestScore;
            }
          } catch (_) { /* storage tidak tersedia */ }
        }
      }
    }
    ovPause.hidden = !paused || helpOpen || cheatsOpen;
    ovCheat.hidden = !cheatsOpen || helpOpen || paused;
    ovPeek.hidden = !peekOpen || helpOpen || cheatsOpen || paused;
    ovHelp.hidden = !helpOpen;

    btnHelp.classList.toggle("on", helpOpen);
    btnCheats.classList.toggle("on", cheatsOpen);
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", active: paused });
    btnPause.setAttribute("title", paused ? "Resume (P / Esc)" : "Pause (P / Esc)");

    if (s) {
      const began = prev.phase === "lobby" && s.phase === "playing";
      const newRun = prev.seed !== s.seed && s.phase !== "lobby";
      if (began || newRun) toast("Round 1 - guess the word");
      if (
        playing && prev.seed === s.seed && prev.round === s.round &&
        prev.wrongs < HINT_AT && s.wrongs.length >= HINT_AT
      ) toast("Hint unlocked");
      prev = { seed: s.seed, phase: s.phase, round: s.round, wrongs: s.wrongs.length };
    }
  }

  /* ---------- state flow ---------- */
  function enterBetween(info) {
    state.phase = "between";
    state.between = Object.assign({ word: state.words[state.round].w }, info);
    later(advanceRound, 2000);
  }
  function advanceRound() {
    if (!state || state.phase !== "between") return;
    if (state.round + 1 >= ROUNDS) {
      state.phase = "over";
    } else {
      state.round++;
      state.guessed = [];
      state.wrongs = [];
      state.last = null;
      state.between = null;
      state.phase = "playing";
    }
    publish();
  }
  function lobbyState() {
    return normalizeState({ phase: "lobby" });
  }
  function startGame() {
    clearTimers();
    closeLocalOverlays();
    const seed = (Math.random() * 1e9) | 0;
    const words = generateLevels(seed);
    state = normalizeState({
      seed,
      phase: "playing",
      round: 0,
      words,
      score: 0,
      solvedCount: 0,
    });
    slotSig = "";
    prevGuessed = [];
    publish();
  }
  function publish() {
    render();
  }

  /* ---------- cheats ---------- */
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
      state.score += rec.w.split(ch).length - 1;
      state.cheatsUsed = true;
      state.last = { letter: ch, hit: true, count: rec.w.split(ch).length - 1, cheat: true };
      if (res.solved) {
        state.score += SOLVE_BONUS;
        state.solvedCount++;
        enterBetween({ type: "solved", bonus: SOLVE_BONUS });
      }
      publish();
      toast("Cheat: revealed " + ch);
    } else if (kind === "erase") {
      if (!state.wrongs.length) { toast("No misses to erase"); return; }
      const ch = state.wrongs.pop();
      state.cheatsUsed = true;
      publish();
      toast("Cheat: erased miss " + ch);
    } else if (kind === "skip") {
      const fresh = pickFreshWord(state.words);
      if (!fresh) { toast("No replacement word available"); return; }
      state.words[state.round] = fresh;
      state.guessed = [];
      state.wrongs = [];
      state.last = null;
      state.cheatsUsed = true;
      slotSig = "";
      prevGuessed = [];
      publish();
      toast("Cheat: new word dealt");
    }
  }
  function doPeek() {
    if (!state || state.phase !== "playing") { toast("Start a game first"); return; }
    state.cheatsUsed = true;
    publish();
    cheatsOpen = false;
    peekOpen = true;
    peekWord.textContent = state.words[state.round].w;
    syncFreeze();
    render();
    later(() => {
      peekOpen = false;
      syncFreeze();
      render();
    }, 2500);
  }

  /* ---------- actions ---------- */
  function tryGuess(letter) {
    if (!state || state.phase !== "playing") return;
    if (localOverlayOpen()) return;
    const l = String(letter || "").toUpperCase();
    if (!/^[A-Z]$/.test(l)) return;
    if (state.guessed.indexOf(l) >= 0 || state.wrongs.indexOf(l) >= 0) return;
    const rec = state.words[state.round];
    const res = applyGuess(rec.w, state.guessed, l);
    if (res.wrong) {
      state.wrongs.push(l);
      state.last = { letter: l, hit: false };
      if (state.wrongs.length >= LIVES) enterBetween({ type: "fail" });
    } else {
      const count = rec.w.split(l).length - 1;
      state.guessed = res.guessed;
      state.score += count;
      state.last = { letter: l, hit: true, count };
      if (res.solved) {
        state.score += SOLVE_BONUS;
        state.solvedCount++;
        enterBetween({ type: "solved", bonus: SOLVE_BONUS });
      }
    }
    publish();
  }

  /* ---------- input ---------- */
  function handleClick(event) {
    const el = event.target.closest("[data-exit],[data-help],[data-cheats],[data-pause],[data-restart],[data-act],[data-letter],[data-cheat]");
    if (!el || !root.contains(el)) return;
    if (el.hasAttribute("data-exit")) { onExit(); return; }
    if (el.disabled) return;
    if (el.hasAttribute("data-help")) { toggleHelp(); return; }
    if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
    if (el.hasAttribute("data-pause")) { setPaused(); return; }
    if (el.hasAttribute("data-restart")) { startGame(); return; }
    const letter = el.getAttribute("data-letter");
    if (letter) { tryGuess(letter); return; }
    const cheat = el.getAttribute("data-cheat");
    if (cheat) {
      if (cheat === "peek") doPeek();
      else applyCheat(cheat);
      return;
    }
    const act = el.getAttribute("data-act");
    if (act === "start" || act === "again") startGame();
    else if (act === "resume") setPaused(false);
    else if (act === "help") toggleHelp();
    else if (act === "close-help") toggleHelp(false);
    else if (act === "close-cheat") toggleCheats(false);
    else if (act === "close-peek") { peekOpen = false; syncFreeze(); render(); }
  }

  function handleKey(event) {
    if (!root.isConnected) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if ((event.key === "Enter" || event.key === " ") && t && t.closest && t.closest("button")) return;
    const k = event.key, c = event.code;
    const typing = Boolean(state && state.phase === "playing" && !localOverlayOpen());
    const shortcut = () => event.shiftKey || !typing;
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
    if (c === "KeyR" && shortcut()) { startGame(); event.preventDefault(); return; }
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
    if ((state.phase === "lobby" || state.phase === "over")) {
      if (k === "Enter") { startGame(); event.preventDefault(); }
      return;
    }
    if (/^[a-zA-Z]$/.test(k)) { tryGuess(k.toUpperCase()); event.preventDefault(); }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);

  state = lobbyState();
  render();
  syncFreeze();

  return {
    destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"word-guess"));
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      clearTimers();
      offs.forEach((off) => { try { off(); } catch (_) { /* abaikan */ } });
      root.replaceChildren();
    },
  };
}
