/* ==== GAME: word-guess.js ==== */
/*
  Word Guess - campaign hangman word puzzle (ES module).
  100 handcrafted predefined levels + endless generator from level 101+.
  Level data lives in this file (LEVELS). Progress is versioned/reset.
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
@media (max-width:900px){.wg-main{grid-template-columns:1fr;gap:12px}.wg-left{flex-direction:row;align-items:center;justify-content:center;gap:12px}.wg-fig{width:min(38vw,180px)}.wg-hintbox{flex:1 1 0}}
@media (max-width:640px){.wg-board[data-board]{padding:10px}.wg-left{flex-direction:column}.wg-fig{width:min(52vw,170px)}.wg-keys{grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.wg-key{min-height:42px;font-size:12px}.wg-slot{width:clamp(28px,8vw,40px);height:clamp(38px,10vw,48px)}}
@media (prefers-reduced-motion:reduce){.wg-part,.wg-slot span,.wg-key,.wg-toast{transition:none;animation:none}}
`;

export const META = {
  id: "word-guess",
  name: "Word Guess",
  category: "words",
  catLabel: "Word",
  desc: "Guess hidden words letter by letter across 100 handcrafted campaign levels. Use the category and hint, avoid six misses, then tackle endless levels from 101+.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="15" width="11" height="16" rx="3"/><path d="M7 23h5"/><rect x="18.5" y="15" width="11" height="16" rx="3"/><path d="M21.5 23h5"/><rect x="33" y="15" width="11" height="16" rx="3" stroke-dasharray="4 4"/><path d="M38.5 20.5a2.4 2.4 0 1 1 2.4 2.4v1.4"/><circle cx="38.5" cy="26.8" r="1" fill="currentColor" stroke="none"/></svg>',
  bg: ["#e0e7ff", "#a5b4fc"],
  bestKey: "wordGuessCampaignV1Best",
};

/* ---------- campaign constants ---------- */
const CAMPAIGN_LEVELS = 100;
const LIVES = 6;
const HINT_AT = 2;
const SOLVE_BONUS = 2;
const FREQ = "ETAOINSHRDLUCMFYWGPBVKXQJZ";
const PROGRESS_KEY = "wordGuessCampaignV1";
const PROGRESS_SCHEMA = 1;

/* ---------- 100 handcrafted predefined levels ---------- */
/* Shape: { id, w: word, h: hint/clue, c: category, attempts } */
const LEVELS = [
  { id: 1, w: "MOON", h: "Earth's night light", c: "space", attempts: 6 },
  { id: 2, w: "STAR", h: "It twinkles at night", c: "space", attempts: 6 },
  { id: 3, w: "BOOK", h: "Pages to read", c: "object", attempts: 6 },
  { id: 4, w: "CAKE", h: "Birthday dessert", c: "food", attempts: 6 },
  { id: 5, w: "RAIN", h: "Water from clouds", c: "weather", attempts: 6 },
  { id: 6, w: "TREE", h: "Tall wooden plant", c: "nature", attempts: 6 },
  { id: 7, w: "SHIP", h: "Ocean vessel", c: "travel", attempts: 6 },
  { id: 8, w: "LION", h: "King of the jungle", c: "animal", attempts: 6 },
  { id: 9, w: "GOLD", h: "Yellow precious metal", c: "material", attempts: 6 },
  { id: 10, w: "MILK", h: "White dairy drink", c: "food", attempts: 6 },
  { id: 11, w: "DOOR", h: "Room entrance", c: "object", attempts: 6 },
  { id: 12, w: "RING", h: "Finger jewelry", c: "object", attempts: 6 },
  { id: 13, w: "SNOW", h: "White winter fall", c: "weather", attempts: 6 },
  { id: 14, w: "LEAF", h: "It falls in autumn", c: "nature", attempts: 6 },
  { id: 15, w: "LAMP", h: "Desk light", c: "object", attempts: 6 },
  { id: 16, w: "KITE", h: "Flies on a string", c: "object", attempts: 6 },
  { id: 17, w: "DRUM", h: "Hit it with sticks", c: "music", attempts: 6 },
  { id: 18, w: "FROG", h: "Pond jumper", c: "animal", attempts: 6 },
  { id: 19, w: "BEAR", h: "Honey-loving mammal", c: "animal", attempts: 6 },
  { id: 20, w: "WOLF", h: "Pack hunter that howls", c: "animal", attempts: 6 },
  { id: 21, w: "APPLE", h: "Red or green fruit", c: "food", attempts: 6 },
  { id: 22, w: "HOUSE", h: "Place to live", c: "place", attempts: 6 },
  { id: 23, w: "RIVER", h: "Flowing water", c: "nature", attempts: 6 },
  { id: 24, w: "BREAD", h: "Baked loaf", c: "food", attempts: 6 },
  { id: 25, w: "CHAIR", h: "Seat with a back", c: "object", attempts: 6 },
  { id: 26, w: "STORM", h: "Wild weather", c: "weather", attempts: 6 },
  { id: 27, w: "PIANO", h: "Keyboard instrument", c: "music", attempts: 6 },
  { id: 28, w: "BEACH", h: "Sandy shore", c: "place", attempts: 6 },
  { id: 29, w: "TRAIN", h: "Rail cars", c: "travel", attempts: 6 },
  { id: 30, w: "TIGER", h: "Striped big cat", c: "animal", attempts: 6 },
  { id: 31, w: "CLOUD", h: "Sky cotton", c: "weather", attempts: 6 },
  { id: 32, w: "STONE", h: "Small rock", c: "nature", attempts: 6 },
  { id: 33, w: "LIGHT", h: "It ends the dark", c: "nature", attempts: 6 },
  { id: 34, w: "DREAM", h: "Sleep movie", c: "mind", attempts: 6 },
  { id: 35, w: "EARTH", h: "Our planet", c: "space", attempts: 6 },
  { id: 36, w: "HONEY", h: "Bee-made sweet", c: "food", attempts: 6 },
  { id: 37, w: "OCEAN", h: "Vast salt water", c: "nature", attempts: 6 },
  { id: 38, w: "PEARL", h: "Gem from an oyster", c: "material", attempts: 6 },
  { id: 39, w: "ROBIN", h: "Red-breasted bird", c: "animal", attempts: 6 },
  { id: 40, w: "TULIP", h: "Cup-shaped flower", c: "nature", attempts: 6 },
  { id: 41, w: "ZEBRA", h: "Striped horse cousin", c: "animal", attempts: 6 },
  { id: 42, w: "HEART", h: "It beats in your chest", c: "body", attempts: 6 },
  { id: 43, w: "CLOCK", h: "It tells the time", c: "object", attempts: 6 },
  { id: 44, w: "SMILE", h: "Happy face expression", c: "mind", attempts: 6 },
  { id: 45, w: "GRAPE", h: "Small purple fruit", c: "food", attempts: 6 },
  { id: 46, w: "BRUSH", h: "Painting tool", c: "object", attempts: 6 },
  { id: 47, w: "FLAME", h: "Fire tongue", c: "nature", attempts: 6 },
  { id: 48, w: "SHELL", h: "Beach treasure casing", c: "nature", attempts: 6 },
  { id: 49, w: "CROWN", h: "Royal headwear", c: "object", attempts: 6 },
  { id: 50, w: "SWORD", h: "Knight's blade", c: "object", attempts: 6 },
  { id: 51, w: "PLANET", h: "It orbits a star", c: "space", attempts: 6 },
  { id: 52, w: "GUITAR", h: "Six-string instrument", c: "music", attempts: 6 },
  { id: 53, w: "CASTLE", h: "Fortified royal home", c: "place", attempts: 6 },
  { id: 54, w: "ROCKET", h: "It blasts into space", c: "space", attempts: 6 },
  { id: 55, w: "SILVER", h: "Grey precious metal", c: "material", attempts: 6 },
  { id: 56, w: "WINTER", h: "Coldest season", c: "weather", attempts: 6 },
  { id: 57, w: "BRIDGE", h: "It crosses a river", c: "place", attempts: 6 },
  { id: 58, w: "PUZZLE", h: "Problem made for fun", c: "game", attempts: 6 },
  { id: 59, w: "GALAXY", h: "Island of stars", c: "space", attempts: 6 },
  { id: 60, w: "ENGINE", h: "Motor of a machine", c: "machine", attempts: 6 },
  { id: 61, w: "FLOWER", h: "Blooming plant part", c: "nature", attempts: 6 },
  { id: 62, w: "SHADOW", h: "It follows you in sunlight", c: "nature", attempts: 6 },
  { id: 63, w: "ORANGE", h: "Citrus fruit and a color", c: "food", attempts: 6 },
  { id: 64, w: "MARKET", h: "Place to buy goods", c: "place", attempts: 6 },
  { id: 65, w: "LADDER", h: "Climbing rungs", c: "object", attempts: 6 },
  { id: 66, w: "CANDLE", h: "Wax light source", c: "object", attempts: 6 },
  { id: 67, w: "PIRATE", h: "Sails and plunders", c: "person", attempts: 6 },
  { id: 68, w: "MEADOW", h: "Grassy open field", c: "nature", attempts: 6 },
  { id: 69, w: "BASKET", h: "Woven carrier", c: "object", attempts: 6 },
  { id: 70, w: "TUNNEL", h: "Passage under ground", c: "place", attempts: 6 },
  { id: 71, w: "FROZEN", h: "Turned to ice", c: "weather", attempts: 6 },
  { id: 72, w: "SPIDER", h: "Eight-legged spinner", c: "animal", attempts: 6 },
  { id: 73, w: "VELVET", h: "Soft plush fabric", c: "material", attempts: 6 },
  { id: 74, w: "ANCHOR", h: "It holds a ship", c: "object", attempts: 6 },
  { id: 75, w: "DOMINO", h: "Falling tile game", c: "game", attempts: 6 },
  { id: 76, w: "MOSAIC", h: "Picture made of tiles", c: "art", attempts: 6 },
  { id: 77, w: "MAGNET", h: "It attracts iron", c: "object", attempts: 6 },
  { id: 78, w: "GARDEN", h: "Where plants are grown", c: "place", attempts: 6 },
  { id: 79, w: "POCKET", h: "Small sewn pouch", c: "object", attempts: 6 },
  { id: 80, w: "WALLET", h: "Money holder", c: "object", attempts: 6 },
  { id: 81, w: "JUNGLE", h: "Dense wild forest", c: "nature", attempts: 6 },
  { id: 82, w: "ISLAND", h: "Land ringed by water", c: "place", attempts: 6 },
  { id: 83, w: "SUNSET", h: "Evening sky show", c: "weather", attempts: 6 },
  { id: 84, w: "HARVEST", h: "Gathering the crops", c: "farm", attempts: 6 },
  { id: 85, w: "DOLPHIN", h: "Clever ocean mammal", c: "animal", attempts: 6 },
  { id: 86, w: "THUNDER", h: "Sound after lightning", c: "weather", attempts: 6 },
  { id: 87, w: "COMPASS", h: "It points north", c: "object", attempts: 6 },
  { id: 88, w: "FEATHER", h: "Light bird covering", c: "animal", attempts: 6 },
  { id: 89, w: "LIBRARY", h: "Home of books", c: "place", attempts: 6 },
  { id: 90, w: "JOURNEY", h: "A long trip", c: "travel", attempts: 6 },
  { id: 91, w: "PYRAMID", h: "Pharaoh's tomb", c: "place", attempts: 6 },
  { id: 92, w: "VOLCANO", h: "Mountain that erupts", c: "nature", attempts: 6 },
  { id: 93, w: "CRYSTAL", h: "Clear shining mineral", c: "material", attempts: 6 },
  { id: 94, w: "LANTERN", h: "Portable lamp", c: "object", attempts: 6 },
  { id: 95, w: "ORCHARD", h: "Fruit-tree farm", c: "farm", attempts: 6 },
  { id: 96, w: "WHISTLE", h: "Shrill pipe sound", c: "music", attempts: 6 },
  { id: 97, w: "BLANKET", h: "Warm bed cover", c: "object", attempts: 6 },
  { id: 98, w: "DIAMOND", h: "Hardest gem", c: "material", attempts: 6 },
  { id: 99, w: "GLACIER", h: "Slow river of ice", c: "nature", attempts: 6 },
  { id: 100, w: "RAINBOW", h: "Arc of colors", c: "weather", attempts: 6 },
];

/* ---------- word bank for 101+ generator (includes LEVELS + extras) ---------- */
const EXTRA_BANK = [
  { w: "HORIZON", h: "Where sky meets land", c: "nature" },
  { w: "KINGDOM", h: "A king's realm", c: "place" },
  { w: "OCTOPUS", h: "Eight-armed swimmer", c: "animal" },
  { w: "PENGUIN", h: "Tuxedo bird that swims", c: "animal" },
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
];
const BANK = [
  ...LEVELS.map(({ w, h, c }) => ({ w, h, c })),
  ...EXTRA_BANK,
].filter((r, i, a) => /^[A-Z]{4,8}$/.test(r.w) && r.h && r.c && a.findIndex((x) => x.w === r.w) === i);

/* ---------- pure logic ---------- */
function tierOf(w) { return w.length <= 5 ? 1 : w.length === 6 ? 2 : 3; }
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
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

const SOLVE_CACHE = new Map();
function isSolvable(word, attempts = LIVES) {
  const key = word + "|" + attempts;
  if (SOLVE_CACHE.has(key)) return SOLVE_CACHE.get(key);
  const g = new Set(), wr = new Set();
  const done = () => { for (const ch of word) if (!g.has(ch)) return false; return true; };
  let guard = 0;
  while (!done() && wr.size < attempts && guard++ < 40) {
    const cands = BANK.filter((r) => {
      if (r.w.length !== word.length) return false;
      for (let i = 0; i < r.w.length; i++) {
        const ch = r.w[i];
        if (g.has(word[i])) { if (ch !== word[i]) return false; }
        else if (g.has(ch) || wr.has(ch)) return false;
      }
      return true;
    }).map((r) => r.w);
    const pool = cands.length ? cands : [word];
    const cnt = {};
    for (const w of pool) for (const ch of new Set(w)) if (!g.has(ch) && !wr.has(ch)) cnt[ch] = (cnt[ch] || 0) + 1;
    let best = null, bestN = -1;
    for (const ch of FREQ) if (cnt[ch] && cnt[ch] > bestN) { best = ch; bestN = cnt[ch]; }
    if (!best) break;
    if (word.indexOf(best) >= 0) g.add(best); else wr.add(best);
  }
  const ok = done();
  SOLVE_CACHE.set(key, ok);
  return ok;
}

function generateEndlessLevel(n) {
  // Endless 101+: deterministic seeded pick from bank by difficulty tier; fair/solvable.
  const rnd = rng(((n * 1103515245 + 12345) >>> 0));
  const tier = n % 9 === 0 ? 3 : n % 4 === 0 ? 2 : n % 3 === 0 ? 2 : 1;
  const pool = shuffle(BANK.filter((r) => tierOf(r.w) === tier && isSolvable(r.w, LIVES)), rnd);
  const pick = pool[(n - CAMPAIGN_LEVELS - 1) % Math.max(1, pool.length)] || BANK[n % BANK.length];
  return { id: n, w: pick.w, h: pick.h, c: pick.c, attempts: LIVES, endless: true };
}

function getLevel(n) {
  if (n <= CAMPAIGN_LEVELS) return LEVELS[n - 1] || LEVELS[0];
  return generateEndlessLevel(n);
}

function pickFreshWord(excludeWord, attempts = LIVES) {
  const rest = BANK.filter((r) => r.w !== excludeWord && isSolvable(r.w, attempts));
  if (!rest.length) return null;
  const rec = rest[Math.floor(Math.random() * rest.length)];
  return { w: rec.w, h: rec.h, c: rec.c, attempts };
}

function maskWord(word, guessed) {
  let out = ""; for (const ch of word) out += guessed.indexOf(ch) >= 0 ? ch : "_"; return out;
}
function applyGuess(word, guessed, letter) {
  if (word.indexOf(letter) < 0) return { wrong: true, solved: false, guessed: guessed.slice() };
  const g2 = guessed.indexOf(letter) >= 0 ? guessed.slice() : guessed.concat([letter]);
  let solved = true; for (const ch of word) if (g2.indexOf(ch) < 0) { solved = false; break; }
  return { wrong: false, solved, guessed: g2 };
}
function countHits(word, letter) { let n = 0; for (const ch of word) if (ch === letter) n++; return n; }

/* ---------- progress (versioned, resets old progress) ---------- */
function freshProgress() {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 1, solved: {}, seenHelp: false };
}
function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.min(9999, Number(raw.unlocked) || 1));
    return {
      schema: PROGRESS_SCHEMA,
      unlocked,
      bestScore: Math.max(0, Number(raw.bestScore) || 0),
      bestLevel: Math.max(1, Number(raw.bestLevel) || 1),
      solved: raw.solved && typeof raw.solved === "object" ? raw.solved : {},
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch (_) { return freshProgress(); }
}
function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...p, schema: PROGRESS_SCHEMA })); } catch (_) {}
}
/* ---------- end pure logic ---------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META !== "undefined" && META.id) || "word-guess"), GAME_CSS);
  const { onExit = () => {} } = context;
  let state = null;
  let progress = loadProgress();

  const offs = [];
  let timers = [];
  let timerTick = null;
  let frozenAt = 0;
  let bestSavedLevel = -1;
  let prev = { levelNum: -1, phase: "", wrongs: 0 };
  let slotSig = "";
  let prevGuessed = [];
  let helpOpen = !progress.seenHelp, cheatsOpen = false, paused = false, peekOpen = false;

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
  const later = (fn, ms) => { const t = { fn, due: virtualNow() + ms }; timers.push(t); ensureTimer(); return t; };
  const clearTimers = () => { if (timerTick) { clearTimeout(timerTick); timerTick = null; } timers = []; };
  function freezeTimers() { if (frozenAt) return; frozenAt = Date.now(); if (timerTick) { clearTimeout(timerTick); timerTick = null; } }
  function thawTimers() { if (!frozenAt) return; const shift = Date.now() - frozenAt; frozenAt = 0; timers.forEach((t) => { t.due += shift; }); ensureTimer(); }
  const syncFreeze = () => { if (frozen()) freezeTimers(); else thawTimers(); };

  function normalizeState(s) {
    if (!s) return null;
    return {
      v: 2,
      phase: s.phase || "lobby",
      levelNum: Math.max(1, Number(s.levelNum) || 1),
      word: s.word || null, // {w,h,c,attempts}
      guessed: Array.isArray(s.guessed) ? s.guessed.slice() : [],
      wrongs: Array.isArray(s.wrongs) ? s.wrongs.slice() : [],
      score: Number(s.score) || 0,
      last: s.last || null,
      between: s.between || null,
      cheatsUsed: Boolean(s.cheatsUsed),
    };
  }

  const ui = createGameShell(root, {
    prefix: "wg",
    category: context.category || META.category,
    hud: { keys: { level: "level", score: "score", best: "best" }, hiddenChips: ["time"] },
    info: [
      { raw: '<span class="gui-chip" data-hud="statuschip"><i class="wg-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
      { raw: '<span class="gui-chip">MISSES <b data-hud="miss">0/6</b></span>' },
      { raw: '<span class="gui-chip">CLEARED <b data-hud="cleared">0/100</b></span>' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const play = mk("div", { class: "wg-play" }, board);
        const main = mk("div", { class: "wg-main" }, play);
        const left = mk("div", { class: "wg-left" }, main);
        const fig = mk("svg", { class: "wg-fig", viewBox: "0 0 220 250", role: "img", "aria-label": "Miss figure" }, left);
        const base = mk("g", { stroke: "#cbd5e1", "stroke-width": "6", "stroke-linecap": "round", fill: "none" }, fig);
        [[20,238,130,238],[50,238,50,18],[50,18,152,18],[50,62,92,18],[152,18,152,44]].forEach(([x1,y1,x2,y2]) => mk("line", { x1:String(x1), y1:String(y1), x2:String(x2), y2:String(y2) }, base));
        const parts = mk("g", { stroke: "#0f172a", "stroke-width": "4", "stroke-linecap": "round", fill: "none" }, fig);
        mk("circle", { class: "wg-part", cx: "152", cy: "62", r: "18" }, parts);
        [[152,80,152,140],[152,96,122,122],[152,96,182,122],[152,140,128,186],[152,140,176,186]].forEach(([x1,y1,x2,y2]) => mk("line", { class: "wg-part", x1:String(x1), y1:String(y1), x2:String(x2), y2:String(y2) }, parts));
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
        headExtra: '<span class="gui-note">100 levels + endless</span>',
        body: '<p>Guess the hidden word one letter at a time across 100 handcrafted campaign levels. Correct letters reveal every matching spot. Six wrong guesses fail the level - retry anytime. Level 101+ is endless generated from the word bank.</p>',
        primary: "Start campaign", primaryAction: "start",
        actions: [{ label: "How to play", variant: "ghost", attrs: ' data-act="help"' }],
      },
      over: {
        title: '<span data-over-title>Level complete</span>',
        body: '<p data-over-reason></p><p class="wg-final" data-over-scores></p><span class="wg-badge" data-over-badge hidden>Assisted - cheats were used</span>',
        primary: "Next level", primaryAction: "next",
        actions: [{ label: "Retry", variant: "ghost", attrs: ' data-act="retry"' }],
      },
      pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "close-help",
        sections: [
          { title: "Rules", items: [
            "Campaign: 100 handcrafted levels, then endless generated levels from 101+.",
            "Guessing: pick a letter from the pad or keyboard. Correct letters reveal every matching spot and score 1 point each.",
            "Scoring: complete a word for a +2 bonus. Best score is saved when no cheats are used.",
            "Misses: six wrong guesses fail the level and reveal the word. Retry the same level anytime.",
            "Hints: category is shown from the start; hint unlocks after two wrong guesses.",
            "Cheats: assists tag the result as assisted and block best score saving for that clear.",
          ] },
          { title: "Controls", paragraphs: ['Tap the letter pad or type A-Z. <span class="gui-kbd">Enter</span> starts/continues, <span class="gui-kbd">Esc</span> closes panels. Hold <span class="gui-kbd">Shift</span> for <span class="gui-kbd">H</span> help, <span class="gui-kbd">C</span> cheats, <span class="gui-kbd">P</span> pause, <span class="gui-kbd">R</span> restart level while playing. Press <span class="gui-kbd">?</span> for this guide.'] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "close-help",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "close-cheat",
        paragraphs: ['<p>Assists for offline play. Using any of them tags the clear as assisted and blocks best score saving. The game is frozen while this panel is open.</p>'],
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

  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    if (["start", "next", "retry", "resume", "close-help", "close-cheat", "close-peek"].includes(a)) b.dataset.act = a;
  });

  const $ = (s, r) => (r || root).querySelector(s);
  const hud = {
    status: $("[data-hud=\"status\"]"), dot: $("[data-dot]"),
    level: $("[data-hud=\"level\"]"), score: $("[data-hud=\"score\"]"), best: $("[data-hud=\"best\"]"),
    miss: $("[data-hud=\"miss\"]"), cleared: $("[data-hud=\"cleared\"]"),
  };
  const slotsEl = $("[data-slots]"), keysEl = $("[data-keys]"), hintEl = $("[data-hintbox]"), lastEl = $("[data-last]"), bannerEl = $("[data-banner]"), toastEl = $("[data-toast]");
  const figParts = Array.from(root.querySelectorAll(".wg-part"));
  const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]'), ovPause = $('[data-ov="pause"]'), ovHelp = $('[data-ov="help"]'), ovCheat = $('[data-ov="cheats"]'), ovPeek = $('[data-ov="peek"]');
  const overTitle = $("[data-over-title]"), overReason = $("[data-over-reason]"), overScores = $("[data-over-scores]"), overBadge = $("[data-over-badge]"), peekWord = $("[data-peek-word]");
  const btnHelp = $("[data-help]"), btnCheats = $("[data-cheats]"), btnPause = $("[data-pause]");

  let bestScore = Math.max(0, Number(progress.bestScore) || 0);
  const keyBtns = {};
  for (let i = 0; i < 26; i++) {
    const ch = String.fromCharCode(65 + i);
    const b = document.createElement("button");
    b.type = "button"; b.className = "wg-key"; b.textContent = ch;
    b.setAttribute("data-letter", ch); b.setAttribute("aria-label", "Letter " + ch);
    keysEl.appendChild(b); keyBtns[ch] = b;
  }

  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("wg-on"); later(() => toastEl.classList.remove("wg-on"), 1500); }
  function localOverlayOpen() { return helpOpen || cheatsOpen || peekOpen || paused; }
  function closeLocalOverlays() { helpOpen = false; cheatsOpen = false; peekOpen = false; paused = false; syncFreeze(); render(); }
  function toggleHelp(on) { helpOpen = typeof on === "boolean" ? on : !helpOpen; if (helpOpen) { cheatsOpen = false; paused = false; peekOpen = false; progress.seenHelp = true; saveProgress(progress); } syncFreeze(); render(); }
  function toggleCheats(on) { cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen; if (cheatsOpen) { helpOpen = false; paused = false; peekOpen = false; } syncFreeze(); render(); }
  function setPaused(on) { paused = typeof on === "boolean" ? on : !paused; if (paused) { helpOpen = false; cheatsOpen = false; peekOpen = false; } syncFreeze(); render(); }

  function currentLevelData() { return state && state.word ? state.word : null; }
  function levelAttempts() { const w = currentLevelData(); return Math.max(1, Number(w && w.attempts) || LIVES); }
  function clearedCount() { return Object.keys(progress.solved || {}).filter((k) => Number(k) <= CAMPAIGN_LEVELS).length; }

  function render() {
    const s = state;
    const rec = currentLevelData();
    const word = rec ? rec.w : "";
    const playing = Boolean(s && s.phase === "playing");
    const revealAll = Boolean(s && (s.phase === "between" || s.phase === "over"));
    const attempts = levelAttempts();

    let st = "Ready", dotColor = "#9ca3af";
    if (!s || s.phase === "lobby") st = "Ready - press start";
    else if (s.phase === "between") { st = s.between && s.between.type === "solved" ? "Word solved" : "Level failed"; dotColor = s.between && s.between.type === "solved" ? "#059669" : "#dc2626"; }
    else if (s.phase === "over") { st = "Campaign milestone"; dotColor = "#059669"; }
    else { st = "Pick a letter"; dotColor = "#4f46e5"; }
    hud.status.textContent = st; hud.dot.style.background = dotColor;
    hud.level.textContent = s && s.phase !== "lobby" ? String(s.levelNum) : String(progress.unlocked || 1);
    hud.score.textContent = s ? String(s.score) : "0";
    hud.best.textContent = String(bestScore);
    hud.miss.textContent = s && s.phase !== "lobby" ? s.wrongs.length + "/" + attempts : "0/" + LIVES;
    hud.cleared.textContent = clearedCount() + "/" + CAMPAIGN_LEVELS;

    figParts.forEach((p, i) => p.classList.toggle("wg-on", Boolean(s && i < s.wrongs.length)));

    const sig = word + "|" + (s ? s.guessed.join("") : "") + "|" + (s ? s.phase : "") + "|" + (s ? s.levelNum : 0);
    if (sig !== slotSig) {
      slotSig = sig; slotsEl.innerHTML = "";
      if (word) {
        for (const ch of word) {
          const d = document.createElement("div"); d.className = "wg-slot";
          const sp = document.createElement("span"); sp.textContent = ch; d.appendChild(sp);
          const known = s.guessed.indexOf(ch) >= 0;
          if (known) { d.classList.add("wg-in"); if (prevGuessed.indexOf(ch) < 0) d.classList.add("wg-new"); }
          else if (revealAll) d.classList.add("wg-reveal");
          slotsEl.appendChild(d);
        }
      }
      prevGuessed = s ? s.guessed.slice() : [];
    }

    if (!rec) hintEl.innerHTML = "Press start to begin.";
    else {
      const cat = rec.c.charAt(0).toUpperCase() + rec.c.slice(1);
      const unlocked = s.wrongs.length >= HINT_AT || revealAll;
      hintEl.innerHTML = "<div><b>Category:</b> " + cat + " - " + word.length + " letters</div>" + (unlocked ? '<div class="wg-unlocked"><b>Hint:</b> ' + rec.h + "</div>" : "<div>Hint unlocks after " + HINT_AT + " misses.</div>");
    }

    let lastTxt = "";
    if (s && s.last) { const L = s.last; lastTxt = L.hit ? "Good guess: " + L.letter + " - " + L.count + " letter" + (L.count > 1 ? "s" : "") + (L.cheat ? " (cheat)" : "") : "No " + L.letter + " in this word"; }
    else if (playing) lastTxt = "Pick a letter.";
    lastEl.textContent = lastTxt;

    for (const ch in keyBtns) {
      const b = keyBtns[ch]; const hit = Boolean(s && s.guessed.indexOf(ch) >= 0); const miss = Boolean(s && s.wrongs.indexOf(ch) >= 0);
      b.disabled = !playing || hit || miss; b.classList.toggle("wg-hit", hit); b.classList.toggle("wg-miss", miss); b.classList.toggle("wg-off", !playing && !hit && !miss);
    }

    if (s && s.phase === "between" && s.between) {
      const b = s.between; bannerEl.hidden = false;
      if (b.type === "solved") bannerEl.innerHTML = "Solved <b>" + b.word + "</b>" + (b.bonus ? " (+" + b.bonus + " bonus)" : "") + " - level cleared!";
      else bannerEl.innerHTML = "Out of misses - the word was <b>" + b.word + "</b>. Retry this level.";
    } else bannerEl.hidden = true;

    const covered = helpOpen || cheatsOpen || paused;
    ovStart.hidden = Boolean(s && s.phase !== "lobby") || covered;
    ovOver.hidden = !(s && s.phase === "between") || covered;
    if (s && s.phase === "between" && s.between) {
      const solved = s.between.type === "solved";
      overTitle.textContent = solved ? (s.levelNum === CAMPAIGN_LEVELS ? "Campaign complete!" : s.levelNum > CAMPAIGN_LEVELS ? "Endless cleared!" : "Level cleared") : "Level failed";
      overReason.textContent = solved ? "You solved level " + s.levelNum + " (" + s.between.word + ")." : "The word was " + s.between.word + ". You can retry this level.";
      overScores.textContent = "Score " + s.score + " - Best " + bestScore + " - Unlocked " + Math.min(progress.unlocked || 1, CAMPAIGN_LEVELS) + "/" + CAMPAIGN_LEVELS;
      overBadge.hidden = !s.cheatsUsed;
      const nextBtn = ovOver.querySelector('[data-act="next"]');
      const retryBtn = ovOver.querySelector('[data-act="retry"]');
      if (nextBtn) { nextBtn.textContent = solved ? (s.levelNum >= 9999 ? "Continue" : "Next level") : "Retry"; nextBtn.dataset.act = solved ? "next" : "retry"; }
      if (retryBtn) { retryBtn.hidden = !solved; retryBtn.textContent = "Replay"; retryBtn.dataset.act = "retry"; }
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
      if (s.phase === "playing" && prev.levelNum !== s.levelNum) toast("Level " + s.levelNum + (s.levelNum > CAMPAIGN_LEVELS ? " - Endless" : ""));
      if (playing && prev.levelNum === s.levelNum && prev.wrongs < HINT_AT && s.wrongs.length >= HINT_AT) toast("Hint unlocked");
      prev = { levelNum: s.levelNum, phase: s.phase, wrongs: s.wrongs.length };
    }
  }

  function persistBest() {
    if (!state) return;
    if (state.cheatsUsed) return;
    if (state.score > bestScore) {
      bestScore = state.score;
      progress.bestScore = bestScore;
      try { localStorage.setItem(META.bestKey, String(bestScore)); } catch (_) {}
    }
    progress.bestLevel = Math.max(progress.bestLevel || 1, state.levelNum);
    saveProgress(progress);
  }

  function loadLevel(levelNum, keepScore) {
    clearTimers();
    closeLocalOverlays();
    const n = Math.max(1, Math.floor(levelNum));
    const data = getLevel(n);
    const attempts = Math.max(1, Number(data.attempts) || LIVES);
    state = normalizeState({
      phase: "playing",
      levelNum: n,
      word: { w: data.w, h: data.h, c: data.c, attempts },
      guessed: [],
      wrongs: [],
      score: keepScore ? (state ? state.score : 0) : 0,
      last: null,
      between: null,
      cheatsUsed: false,
    });
    slotSig = ""; prevGuessed = [];
    render();
  }

  function startCampaign() {
    progress = loadProgress(); // respect versioned reset
    bestScore = Math.max(0, Number(progress.bestScore) || 0);
    loadLevel(progress.unlocked || 1, false);
  }

  function retryLevel() {
    if (!state) { startCampaign(); return; }
    loadLevel(state.levelNum, false);
  }

  function nextLevel() {
    if (!state) { startCampaign(); return; }
    const n = state.levelNum + 1;
    loadLevel(n, false);
  }

  function enterBetween(info) {
    state.phase = "between";
    state.between = Object.assign({ word: state.word.w }, info);
    if (info.type === "solved") {
      progress.solved[String(state.levelNum)] = true;
      progress.unlocked = Math.max(progress.unlocked || 1, state.levelNum + 1);
      progress.bestLevel = Math.max(progress.bestLevel || 1, state.levelNum + 1);
      persistBest();
      saveProgress(progress);
    } else {
      saveProgress(progress);
    }
    render();
  }

  function tryGuess(letter) {
    if (!state || state.phase !== "playing") return;
    if (localOverlayOpen()) return;
    const l = String(letter || "").toUpperCase();
    if (!/^[A-Z]$/.test(l)) return;
    if (state.guessed.indexOf(l) >= 0 || state.wrongs.indexOf(l) >= 0) return;
    const rec = state.word;
    const res = applyGuess(rec.w, state.guessed, l);
    const attempts = Math.max(1, Number(rec.attempts) || LIVES);
    if (res.wrong) {
      state.wrongs.push(l);
      state.last = { letter: l, hit: false };
      if (state.wrongs.length >= attempts) enterBetween({ type: "fail" });
    } else {
      const count = countHits(rec.w, l);
      state.guessed = res.guessed;
      state.score += count;
      state.last = { letter: l, hit: true, count };
      if (res.solved) { state.score += SOLVE_BONUS; enterBetween({ type: "solved", bonus: SOLVE_BONUS }); }
    }
    render();
  }

  function applyCheat(kind) {
    if (!state || state.phase !== "playing") { toast("Start a level first"); return; }
    const rec = state.word;
    const attempts = Math.max(1, Number(rec.attempts) || LIVES);
    if (kind === "reveal") {
      const rest = []; for (const ch of new Set(rec.w)) if (state.guessed.indexOf(ch) < 0) rest.push(ch);
      if (!rest.length) return;
      const ch = rest[Math.floor(Math.random() * rest.length)];
      const res = applyGuess(rec.w, state.guessed, ch);
      state.guessed = res.guessed; state.score += countHits(rec.w, ch); state.cheatsUsed = true;
      state.last = { letter: ch, hit: true, count: countHits(rec.w, ch), cheat: true };
      if (res.solved) { state.score += SOLVE_BONUS; enterBetween({ type: "solved", bonus: SOLVE_BONUS }); }
      render(); toast("Cheat: revealed " + ch);
    } else if (kind === "erase") {
      if (!state.wrongs.length) { toast("No misses to erase"); return; }
      const ch = state.wrongs.pop(); state.cheatsUsed = true; render(); toast("Cheat: erased miss " + ch);
    } else if (kind === "skip") {
      const fresh = pickFreshWord(rec.w, attempts);
      if (!fresh) { toast("No replacement word available"); return; }
      state.word = { w: fresh.w, h: fresh.h, c: fresh.c, attempts };
      state.guessed = []; state.wrongs = []; state.last = null; state.cheatsUsed = true;
      slotSig = ""; prevGuessed = []; render(); toast("Cheat: new word dealt");
    }
  }
  function doPeek() {
    if (!state || state.phase !== "playing") { toast("Start a level first"); return; }
    state.cheatsUsed = true; render();
    cheatsOpen = false; peekOpen = true; peekWord.textContent = state.word.w;
    syncFreeze(); render();
    later(() => { peekOpen = false; syncFreeze(); render(); }, 2500);
  }

  function handleClick(event) {
    const el = event.target.closest("[data-exit],[data-help],[data-cheats],[data-pause],[data-restart],[data-act],[data-letter],[data-cheat]");
    if (!el || !root.contains(el)) return;
    if (el.hasAttribute("data-exit")) { onExit(); return; }
    if (el.disabled) return;
    if (el.hasAttribute("data-help")) { toggleHelp(); return; }
    if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
    if (el.hasAttribute("data-pause")) { setPaused(); return; }
    if (el.hasAttribute("data-restart")) { retryLevel(); return; }
    const letter = el.getAttribute("data-letter");
    if (letter) { tryGuess(letter); return; }
    const cheat = el.getAttribute("data-cheat");
    if (cheat) { if (cheat === "peek") doPeek(); else applyCheat(cheat); return; }
    const act = el.getAttribute("data-act");
    if (act === "start") startCampaign();
    else if (act === "next") nextLevel();
    else if (act === "retry") retryLevel();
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
      if (helpOpen) toggleHelp(false); else if (cheatsOpen) toggleCheats(false); else if (peekOpen) { peekOpen = false; syncFreeze(); render(); } else setPaused();
      event.preventDefault(); return;
    }
    if (k === "Escape") {
      if (helpOpen) toggleHelp(false); else if (cheatsOpen) toggleCheats(false); else if (paused) setPaused(false); else if (peekOpen) { peekOpen = false; syncFreeze(); render(); }
      event.preventDefault(); return;
    }
    if (c === "KeyR" && shortcut()) { retryLevel(); event.preventDefault(); return; }
    if (localOverlayOpen()) {
      if (k === "Enter") { if (helpOpen) toggleHelp(false); else if (cheatsOpen) toggleCheats(false); else if (paused) setPaused(false); else if (peekOpen) { peekOpen = false; syncFreeze(); render(); } event.preventDefault(); }
      return;
    }
    if (!state) return;
    if (state.phase === "lobby") { if (k === "Enter") { startCampaign(); event.preventDefault(); } return; }
    if (state.phase === "between") { if (k === "Enter") { if (state.between && state.between.type === "solved") nextLevel(); else retryLevel(); event.preventDefault(); } return; }
    if (/^[a-zA-Z]$/.test(k)) { tryGuess(k.toUpperCase()); event.preventDefault(); }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);

  state = normalizeState({ phase: "lobby", levelNum: progress.unlocked || 1, word: null, score: 0 });
  render(); syncFreeze();

  return {
    destroy() {
      removeGameStyle(((typeof META !== "undefined" && META.id) || "word-guess"));
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      clearTimers();
      offs.forEach((off) => { try { off(); } catch (_) {} });
      root.replaceChildren();
    },
  };
}
