/* ==== GAME: word-chain.js ==== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/*
  WORD CHAIN — singleplayer word linking game.
  - Format template baru: export META + export mount(root, context).
  - Pemain membangun rantai 8 kata; tiap kata harus nyambung huruf terakhir->pertama.
  - Level acak DIJAMIN punya solusi 8 kata (DFS saat generate).
*/

export const META = {
    id: "word-chain",
    name: "Word Chain",
    category: "words",
    catLabel: "Word",
    desc: "Link words head-to-tail and complete the 8-word chain before time or links run out.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="17" width="12" height="15" rx="3"/><rect x="32" y="17" width="12" height="15" rx="3"/><path d="M16 24.5h3.4"/><circle cx="23" cy="24.5" r="2.1"/><circle cx="28.6" cy="24.5" r="2.1"/><path d="M31.9 24.5h.1"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
    bestKey: "wordChainBest",
};

/* ================= pure logic ================= */

const DEFAULT_CHAIN_TARGET = 8;
const DEFAULT_TURN_MS = 20000;
const DEFAULT_SKIPS = 2;
const MIN_LEN = 3;
const MAX_LEN = 12;
const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "wordChainCampaign_v1";
const LEGACY_BEST_KEY = "wordChainBest";

const DICT = ["ABLE", "ACORN", "ACTOR", "ADAPT", "AFTER", "AGENT", "ANGEL", "ANKLE", "APPLE", "APRON", "ARENA", "ARGUE", "ARISE", "ARMOR", "AROMA", "ARRAY", "ARROW", "ATLAS", "AUDIO", "AVOID", "AWAKE", "AWARD", "BADGE", "BAKER", "BANANA", "BANJO", "BARGE", "BEACH", "BENCH", "BERRY", "BLAZE", "BLISS", "BOARD", "BONUS", "BRAVE", "BREAD", "BRICK", "BROOM", "BUDGE", "BUNCH", "CABIN", "CABLE", "CACTUS", "CANDLE", "CANOE", "CARGO", "CAROL", "CHAIR", "CHALK", "CHARM", "CHESS", "CHIME", "CLOUD", "CLOVER", "COMET", "CORAL", "CRANE", "CRISP", "CRUST", "CUPID", "DAIRY", "DAISY", "DANCE", "DAWN", "DECAY", "DECOR", "DELTA", "DENSE", "DIARY", "DIGIT", "DINNER", "DODGE", "DONOR", "DOUGH", "EAGER", "EAGLE", "EARTH", "ECHO", "EDGE", "ELBOW", "ELDER", "EMPTY", "ENEMY", "ENJOY", "EQUAL", "ERUPT", "ESSAY", "EVENT", "EXTRA", "FABLE", "FAIRY", "FEAST", "FENCE", "FERRY", "FETCH", "FIBER", "FLAME", "FLEET", "FLINT", "FLOAT", "FLOUR", "FLUTE", "FOCUS", "FORGE", "FROST", "FUDGE", "FUNGI", "GARLIC", "GENTLE", "GIANT", "GLASS", "GLOBE", "GRAIN", "GRAPE", "GRAVE", "GRAVY", "GREED", "GRILL", "GROVE", "GROWL", "GUEST", "HALO", "HATCH", "HAVEN", "HAZEL", "HELM", "HINGE", "HONOR", "HORDE", "HOUSE", "HUMID", "HURRY", "ICED", "IDEA", "IDLE", "IGLOO", "IMAGE", "INDEX", "INPUT", "IRIS", "IRON", "IVORY", "JELLY", "JEWEL", "JOLLY", "JUDGE", "JUICE", "JUMBO", "KAYAK", "KETTLE", "KIOSK", "KNEEL", "KNIFE", "KOALA", "LABEL", "LADDER", "LAGOON", "LATTE", "LAUGH", "LAYER", "LEDGE", "LEMON", "LIGHT", "LILAC", "LINEN", "LODGE", "LOGIC", "LOYAL", "LUNCH", "LYRIC", "MANGO", "MAPLE", "MARSH", "MEDAL", "MELON", "MERCY", "MERGE", "MINOR", "MODEL", "MOIST", "MOTEL", "MOUNT", "MOUSE", "MUSIC", "MUSTY", "NAPKIN", "NICHE", "NIGHT", "NOBLE", "NOISE", "NORTH", "NUDGE", "NUMBER", "OASIS", "OBEY", "OCEAN", "OFFER", "OLIVE", "ONION", "ORBIT", "ORGAN", "OTTER", "OUNCE", "OVAL", "OVEN", "OWNER", "PANDA", "PANIC", "PAPER", "PARKA", "PARTY", "PASTA", "PATCH", "PEARL", "PEDAL", "PIANO", "PITCH", "PIVOT", "PIXEL", "PLAZA", "PLUCK", "POUCH", "POUND", "PRIZE", "PULSE", "PUPIL", "PUNCH", "QUAIL", "QUEST", "QUICK", "QUIET", "QUOTA", "QUOTE", "RABBIT", "RADAR", "RALLY", "RANCH", "RAPID", "RATIO", "RAVEN", "REACT", "REBEL", "REIGN", "RELAX", "RELAY", "REPLY", "RHYME", "RIDER", "RIFLE", "RINSE", "ROBIN", "ROBOT", "RODEO", "ROUND", "RUGBY", "RULER", "RUMOR", "SADDLE", "SALSA", "SAUCE", "SCARF", "SCENE", "SCOUT", "SEDAN", "SHACK", "SHELF", "SHINE", "SHRUB", "SIEGE", "SIREN", "SKATE", "SKIRT", "SLICE", "SLOPE", "SMASH", "SNACK", "SNAIL", "SOLAR", "SPARK", "SPICE", "SPIKE", "SPOON", "SQUAD", "STAGE", "STEAM", "STOVE", "SUGAR", "SUITE", "SWAMP", "SWORD", "SYRUP", "TABLE", "TANGO", "TEACH", "TEMPO", "TENOR", "THEFT", "THORN", "TIARA", "TIGER", "TIMBER", "TOAST", "TOKEN", "TOMATO", "TORCH", "TOTAL", "TOWEL", "TOXIC", "TRACK", "TRAIL", "TRIBE", "TRUCE", "TRUCK", "TRUST", "TRUTH", "TULIP", "TUNIC", "TURBO", "TUTOR", "TWIST", "UDDER", "ULCER", "UNCLE", "UNDER", "UNITE", "URBAN", "USUAL", "UTTER", "VAGUE", "VALVE", "VAPOR", "VENOM", "VERSE", "VIGOR", "VIRUS", "VISIT", "VODKA", "VOTER", "VOWEL", "WAFER", "WAGON", "WALTZ", "WATCH", "WATER", "WHISK", "WIDOW", "WINDOW", "WISDOM", "WOMAN", "WORTH", "YACHT", "YIELD", "YOUNG", "YOUTH", "XENON", "XYLEM", "ZEBRA", "ZONE", "ZOOM"];

const LEVELS = [
    { id: 1, start: "APPLE", theme: "Fruit Start", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 2, start: "TIGER", theme: "Wild Cat", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 3, start: "MUSIC", theme: "Sound Wave", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 4, start: "BREAD", theme: "Bakery", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 5, start: "LEMON", theme: "Citrus", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 6, start: "OCEAN", theme: "Deep Blue", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 7, start: "SUGAR", theme: "Sweet", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 8, start: "NIGHT", theme: "After Dark", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 9, start: "ABLE", theme: "Ready", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 10, start: "HOUSE", theme: "Home", chainTarget: 8, turnMs: 20000, skips: 2 },
    { id: 11, start: "CLOUD", theme: "Sky High", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 12, start: "PIANO", theme: "Keys", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 13, start: "ACORN", theme: "Oak Nut", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 14, start: "LIGHT", theme: "Bright", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 15, start: "ACTOR", theme: "Stage Star", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 16, start: "ADAPT", theme: "Change", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 17, start: "AFTER", theme: "Later", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 18, start: "AGENT", theme: "Spy", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 19, start: "FLAME", theme: "Fire", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 20, start: "BRAVE", theme: "Courage", chainTarget: 8, turnMs: 19000, skips: 2 },
    { id: 21, start: "ANGEL", theme: "Heaven", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 22, start: "FROST", theme: "Cold", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 23, start: "CORAL", theme: "Reef", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 24, start: "ANKLE", theme: "Joint", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 25, start: "TRAIL", theme: "Path", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 26, start: "SPARK", theme: "Ignite", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 27, start: "APRON", theme: "Kitchen", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 28, start: "PEARL", theme: "Treasure", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 29, start: "ARENA", theme: "Stadium", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 30, start: "CRANE", theme: "Lift", chainTarget: 8, turnMs: 18000, skips: 2 },
    { id: 31, start: "SWORD", theme: "Blade", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 32, start: "MAPLE", theme: "Forest", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 33, start: "ROBIN", theme: "Bird", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 34, start: "ARGUE", theme: "Debate", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 35, start: "ARISE", theme: "Wake Up", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 36, start: "ARMOR", theme: "Shield", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 37, start: "AROMA", theme: "Scent", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 38, start: "QUEST", theme: "Adventure", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 39, start: "FAIRY", theme: "Magic", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 40, start: "SHINE", theme: "Glow", chainTarget: 8, turnMs: 17000, skips: 2 },
    { id: 41, start: "ARRAY", theme: "Order", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 42, start: "OLIVE", theme: "Grove", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 43, start: "NOBLE", theme: "Honor", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 44, start: "SPICE", theme: "Flavor", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 45, start: "ROBOT", theme: "Machine", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 46, start: "GRAPE", theme: "Vine", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 47, start: "ARROW", theme: "Aim", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 48, start: "ATLAS", theme: "World Map", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 49, start: "RANCH", theme: "Country", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 50, start: "CHESS", theme: "Strategy", chainTarget: 8, turnMs: 16000, skips: 2 },
    { id: 51, start: "AUDIO", theme: "Sound", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 52, start: "BEACH", theme: "Coast", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 53, start: "AVOID", theme: "Dodge", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 54, start: "DANCE", theme: "Rhythm", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 55, start: "EAGLE", theme: "Soar", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 56, start: "FERRY", theme: "Crossing", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 57, start: "GIANT", theme: "Huge", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 58, start: "AWAKE", theme: "Alert", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 59, start: "IVORY", theme: "Rare", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 60, start: "JEWEL", theme: "Gem", chainTarget: 9, turnMs: 16000, skips: 1 },
    { id: 61, start: "KNIFE", theme: "Sharp", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 62, start: "LODGE", theme: "Cabin", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 63, start: "MANGO", theme: "Tropical", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 64, start: "NORTH", theme: "Compass", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 65, start: "ORBIT", theme: "Space", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 66, start: "PANDA", theme: "Bamboo", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 67, start: "QUAIL", theme: "Bird", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 68, start: "RADAR", theme: "Signal", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 69, start: "SALSA", theme: "Dance", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 70, start: "TABLE", theme: "Dining", chainTarget: 9, turnMs: 15000, skips: 1 },
    { id: 71, start: "UNCLE", theme: "Family", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 72, start: "VAPOR", theme: "Mist", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 73, start: "WAGON", theme: "Wheels", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 74, start: "YACHT", theme: "Sail", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 75, start: "ZEBRA", theme: "Stripes", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 76, start: "AWARD", theme: "Trophy", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 77, start: "BLISS", theme: "Joy", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 78, start: "BADGE", theme: "Emblem", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 79, start: "DELTA", theme: "River Mouth", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 80, start: "BAKER", theme: "Oven", chainTarget: 9, turnMs: 14000, skips: 1 },
    { id: 81, start: "FLUTE", theme: "Melody", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 82, start: "GRAIN", theme: "Field", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 83, start: "HAVEN", theme: "Safe", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 84, start: "INDEX", theme: "List", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 85, start: "JUMBO", theme: "Big", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 86, start: "KOALA", theme: "Australia", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 87, start: "LILAC", theme: "Purple", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 88, start: "MERCY", theme: "Kind", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 89, start: "BANANA", theme: "Tropical", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 90, start: "BANJO", theme: "Strings", chainTarget: 10, turnMs: 14000, skips: 1 },
    { id: 91, start: "PRIZE", theme: "Winner", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 92, start: "QUOTA", theme: "Limit", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 93, start: "BARGE", theme: "Canal", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 94, start: "SOLAR", theme: "Sun", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 95, start: "TULIP", theme: "Spring", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 96, start: "URBAN", theme: "City", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 97, start: "BENCH", theme: "Park Seat", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 98, start: "WALTZ", theme: "Dance", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 99, start: "XENON", theme: "Element", chainTarget: 10, turnMs: 12000, skips: 1 },
    { id: 100, start: "YOUTH", theme: "Energy", chainTarget: 10, turnMs: 12000, skips: 1 },
];

const DICT_SET = new Set(DICT);
const BY_FIRST = {};
for (const w of DICT) {
    const k = w.charAt(0);
    (BY_FIRST[k] = BY_FIRST[k] || []).push(w);
}

const lastLetter = (w) => w.charAt(w.length - 1);
const linkOk = (prev, next) => lastLetter(prev) === next.charAt(0);
const sanitize = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, MAX_LEN);
const randOf = (a) => a[Math.floor(Math.random() * a.length)];

function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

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

function canFinish(chain, target) {
    target = target || DEFAULT_CHAIN_TARGET;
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

function bestNext(chain, target) {
    const cands = candidates(chain);
    if (!cands.length) return null;
    for (const w of cands) if (canFinish(chain.concat(w), target)) return w;
    return cands[0];
}

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
    const tier = n - CAMPAIGN_LEVELS;
    const chainTarget = tier >= 40 ? 11 : tier >= 15 ? 10 : 9;
    const turnMs = Math.max(11000, 14000 - Math.floor(tier / 10) * 300);
    const skips = tier >= 30 ? 0 : 1;
    // Deterministic start pick by level number; all DICT words are solvable for these targets.
    const start = DICT[Math.abs((n * 1103515245 + 12345) >>> 0) % DICT.length];
    return { id: n, start, theme: "Endless " + tier, chainTarget, turnMs, skips, endless: true };
}

function getLevel(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) {
        const L = LEVELS[n - 1];
        return { ...L, endless: false };
    }
    return generateEndlessLevel(n);
}

function hintFor(chain, misses) {
    const w = bestNext(chain);
    if (!w) return "No valid link exists from here.";
    const reveal = Math.max(1, Math.min(misses, w.length - 1));
    return "Hint: " + w.slice(0, reveal) + "\u2022".repeat(w.length - reveal) + "  (" + w.length + " letters)";
}

const GAME_CSS = `
.wc .wc-board{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-height:0;padding:14px;background:var(--gui-surface-soft);border:1px solid var(--gui-line);border-radius:14px;overflow:hidden}
.wc.game-fill>.wc-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.wc.game-fill>.wc-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.wc .wc-board:has(.gui-board-top){padding-top:76px}
.wc .wc-play{display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;max-width:720px;max-height:100%;margin:auto;overflow:auto;padding:2px}
.wc .wc-chain{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;min-height:44px;width:100%}
.wc .wc-empty{font-size:13px;color:var(--gui-muted)}
.wc .wc-tile{padding:8px 12px;border-radius:8px;background:var(--gui-surface);border:1px solid var(--gui-line);font:inherit;font-size:14px;font-weight:700;letter-spacing:.12em;color:var(--gui-ink)}
.wc .wc-tile.first{background:var(--gui-accent-soft);border-color:color-mix(in srgb,var(--gui-accent) 35%,var(--gui-line));color:var(--gui-accent)}
.wc .wc-tile.last{border-color:var(--gui-accent)}
.wc .wc-tile.last b{color:var(--gui-accent);text-decoration:underline;text-underline-offset:3px}
.wc button.wc-tile{cursor:pointer;min-height:44px}
.wc button.wc-tile:hover{background:var(--gui-accent-soft)}
.wc .wc-sep{display:grid;place-items:center;width:14px;height:14px;color:color-mix(in srgb,var(--gui-muted) 55%,transparent)}
.wc .wc-sep svg{width:12px;height:12px}
.wc .wc-next{align-self:center;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--gui-accent);background:var(--gui-accent-soft);border-radius:999px;padding:6px 12px}
.wc .wc-form{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:100%}
.wc .wc-in{flex:0 1 240px;min-width:0;background:var(--gui-surface);border:1px solid var(--gui-line);border-radius:8px;color:var(--gui-ink);font:inherit;font-size:16px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;text-align:center;padding:10px 14px;min-height:44px;transition:border-color .15s,box-shadow .15s}
.wc .wc-in::placeholder{letter-spacing:normal;font-weight:500;text-transform:none;color:var(--gui-muted)}
.wc .wc-in:focus{outline:none;border-color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.wc .wc-in:disabled{opacity:.55}
.wc .wc-msg{min-height:18px;text-align:center;font-size:13px;font-weight:600;color:var(--gui-muted)}
.wc .wc-msg.good{color:var(--gui-green)}
.wc .wc-msg.bad{color:var(--gui-red)}
.wc .wc-msg.cheat{color:var(--gui-amber)}
.wc .wc-hint{align-self:center;font-size:13px;font-weight:700;letter-spacing:.08em;color:var(--gui-amber);background:color-mix(in srgb,var(--gui-amber) 12%,var(--gui-surface));border:1px solid color-mix(in srgb,var(--gui-amber) 35%,var(--gui-line));border-radius:8px;padding:8px 12px}
.wc .wc-kb{display:flex;flex-direction:column;gap:8px;width:min(480px,100%);margin:0 auto}
.wc .wc-kbrow{display:flex;gap:8px}
.wc .wc-key{flex:1;min-width:0;height:clamp(40px,9vw,46px);display:grid;place-items:center;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:14px;font-weight:700;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}
.wc .wc-key:active:not(:disabled){background:var(--gui-accent-soft);border-color:color-mix(in srgb,var(--gui-accent) 35%,var(--gui-line))}
.wc .wc-key:disabled{opacity:.4;cursor:default}
.wc .wc-key.wc-wide{flex:1.7}
.wc .wc-key.wc-go{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.wc .wc-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);flex:none}
.wc .wc-dot.live{background:var(--gui-green);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.wc .wc-dot.warn{background:var(--gui-amber)}
.wc .wc-tag{font-size:9px;font-weight:800;letter-spacing:.06em;color:var(--gui-accent);font-style:normal}
.wc .wc-sub{font-weight:600;color:var(--gui-muted)}
.wc .wc-clock{gap:8px}
.wc .wc-track{width:54px;height:4px;border-radius:999px;background:var(--gui-line);overflow:hidden;display:inline-block}
.wc .wc-track i{display:block;height:100%;width:100%;border-radius:999px;background:var(--gui-accent);transition:width .1s linear}
.wc .wc-clock.low .wc-track i{background:var(--gui-red)}
.wc .wc-clock.low b{color:var(--gui-red)}
.wc .wc-clock.paused .wc-track i{background:var(--gui-amber)}
.wc .wc-clock b{min-width:40px;text-align:right;font-variant-numeric:tabular-nums}
.wc .wc-ovsub{margin:0 0 12px;font-size:13.5px;line-height:1.55;color:var(--gui-muted)}
.wc .wc-rules{margin:0 0 12px;padding-left:18px;display:grid;gap:8px;font-size:13px;line-height:1.5;color:var(--gui-muted)}
.wc .wc-note{font-size:11px;line-height:1.5;color:var(--gui-muted)}
.wc .wc-recap{font-size:12.5px;font-weight:700;letter-spacing:.06em;line-height:1.7;color:var(--gui-ink);background:var(--gui-surface-soft);border:1px solid var(--gui-line);border-radius:8px;padding:10px 12px;word-break:break-word;margin-bottom:12px}
.wc .wc-win{color:var(--gui-green)}
.wc .wc-lose{color:var(--gui-red)}
@media (pointer:coarse){.wc .wc-key{min-height:44px}}
@media (max-width:560px){.wc .wc-tile{font-size:12.5px;padding:6px 9px}.wc .wc-board{padding:10px}.wc .wc-board:has(.gui-board-top){padding-top:68px}}
`;

/* ================= mount ================= */

export function mount(root, context = {}) {
    const { onExit = () => { } } = context;
    let state = null;
    let destroyed = false;

    const CHEVRON = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 1.5l5 4.5-5 4.5"/></svg>';
    const BACK_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9L3 12l6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';

    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    let kbOpen = coarse;
    let helpOpen = true; // How to play muncul terlebih dahulu saat masuk game
    let cheatsOpen = false, paused = false;
    let frozenAt = 0;
    let reveal = null;
    let hintCache = { key: "", text: "" };
    function loadCampaign() {
        try {
            const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
            if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
                return {
                    schemaVersion: CAMPAIGN_SCHEMA,
                    unlocked: Math.max(1, Math.min(9999, Number(raw.unlocked) || 1)),
                    bestScore: Math.max(0, Number(raw.bestScore) || 0),
                    bestLevel: Math.max(0, Number(raw.bestLevel) || 0),
                };
            }
        } catch (e) { /* abaikan */ }
        // Versioned reset: ignore legacy wordChainBest progress for campaign
        return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0 };
    }
    function saveCampaign(p) {
        try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(p)); } catch (e) { /* abaikan */ }
    }
    let campaign = loadCampaign();
    let best = campaign.bestScore;

    ensureGameStyle(META.id, GAME_CSS);

    /* ---------- shell ---------- */
    const ui = createGameShell(root, {
        prefix: "wc",
        category: context.category || META.category,
        hud: { hiddenChips: ["time", "score"] },
        info: [
            { raw: '<span class="gui-chip"><i class="wc-dot" data-dot></i><b data-hud="status">Ready</b></span>' },
            { raw: '<span class="gui-chip" data-chip="level"><span class="gui-chip-label">LEVEL</span> <b data-hud="level">1</b></span>' },
            { raw: '<span class="gui-chip" data-chip="progress"><span class="gui-chip-label">CHAIN</span> <b data-hud="progress">0/8</b></span>' },
            { raw: '<span class="gui-chip" data-chip="score"><span class="gui-chip-label">SCORE</span> <b data-hud="score">0</b></span>' },
            { raw: '<span class="gui-chip" data-chip="skips"><span class="gui-chip-label">SKIPS</span> <b data-hud="skips">2</b></span>' },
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
                mk("button", { class: "gui-btn gui-btn-small gui-primary", type: "button", "data-act": "add", text: "Add" }, form);
                mk("button", { class: "gui-btn gui-btn-small", type: "button", "data-act": "skip", text: "Skip (2)" }, form);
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
                body: '<p class="wc-ovsub">Campaign mode: clear 100 handcrafted word-chain levels, then continue into endless generated levels from 101+.</p>' +
                    '<ul class="wc-rules"><li>Link words head-to-tail. Each word must start with the last letter of the previous word.</li>' +
                    '<li>Reach the target chain length before time or valid links run out. Later levels get harder.</li>' +
                    '<li>10 points per letter. A skip auto-plays a word for +5 and uses a skip.</li>' +
                    '<li>Two wrong tries reveal a letter hint. Cheats flag the round and do not save best score.</li></ul>',
                primary: "Start game", primaryAction: "start",
                actions: [{ label: "Full guide", attrs: ' data-act="help"' }],
            },
            over: {
                title: '<span data-result-title>Round over</span>',
                body: '<p class="wc-ovsub" data-result-sub></p><div class="wc-recap" data-recap></div><p class="wc-note" data-overbest></p>',
                primary: "Next level", primaryAction: "next",
                actions: [{ label: "Replay level", attrs: ' data-act="replay"' }, { label: "How to play", attrs: ' data-act="help"' }],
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
                        "Clear 100 handcrafted campaign levels, then continue in endless generated levels from 101+.",
                        "Build the chain to the target length to win the level. Your word must start with the last letter of the previous word.",
                        "Built-in list of 359 words, at least 3 letters, no repeats. Later levels have tighter time/skip limits.",
                        "10 points per letter. Skip auto-plays a valid word for +5 and uses a skip.",
                        "Run out of time, or face a link with no valid word, and the round ends.",
                        "Miss twice on a turn and letters of a safe word start to reveal.",
                    ] },
                    { title: "Controls", items: [
                        'Desktop: just type — letters go to the input. <span class="gui-kbd">Enter</span> adds the word, <span class="gui-kbd">Backspace</span> deletes, <span class="gui-kbd">Esc</span> closes panels. Click the last tile to seed its final letter.',
                        'Shortcuts: <span class="gui-kbd">H</span> help, <span class="gui-kbd">C</span> cheats, <span class="gui-kbd">P</span> pause, <span class="gui-kbd">R</span> new round, <span class="gui-kbd">Esc</span> closes the top panel.',
                        "Mobile: tap the on-screen keys; toggle them with the Keys button.",
                    ] },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "helpclose",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheatclose",
                paragraphs: ['<p class="wc-note">Cheats are for practice. Using one flags the round and stops best-score saving.</p>'],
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
        if (["start", "resume", "helpclose", "cheatclose", "next", "replay"].includes(a)) b.dataset.act = a;
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-hud='status']"), statusDot = $("[data-dot]");
    const hud = {
        level: $('[data-hud="level"]'), levelChip: $('[data-chip="level"]'),
        progress: $('[data-hud="progress"]'),
        score: $('[data-hud="score"]'),
        skips: $('[data-hud="skips"]'),
        bestChip: $('[data-chip="best"]'), best: $('[data-hud="best"]'),
        clock: $("[data-clock]"), bar: $("[data-bar]"), time: $("[data-time]"),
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
    const helpBtn = $("[data-help]");

    /* ---------- state ---------- */
    function freshState() {
        return {
            phase: "intro", round: 0, level: null, levelNum: campaign.unlocked || 1,
            chain: [], chainTarget: DEFAULT_CHAIN_TARGET, turnMs: DEFAULT_TURN_MS,
            deadline: 0, frozen: false, frozenLeft: DEFAULT_TURN_MS,
            score: 0, skips: DEFAULT_SKIPS, misses: 0,
            cheated: false, won: false, endReason: "",
            event: { kind: "info", text: "Campaign ready. Press Start game to begin level " + (campaign.unlocked || 1) + "." },
        };
    }

    function startRound(levelNum) {
        const n = Math.max(1, levelNum || state.levelNum || campaign.unlocked || 1);
        const level = getLevel(n);
        state.round += 1;
        state.levelNum = n;
        state.level = level;
        state.chain = [level.start];
        state.chainTarget = level.chainTarget || DEFAULT_CHAIN_TARGET;
        state.turnMs = level.turnMs || DEFAULT_TURN_MS;
        state.score = 0;
        state.skips = Math.max(0, Number(level.skips) || 0);
        state.misses = 0;
        state.frozen = false;
        state.frozenLeft = state.turnMs;
        state.deadline = Date.now() + state.turnMs;
        state.phase = "playing";
        state.won = false;
        state.endReason = "";
        state.cheated = false;
        const tag = n <= CAMPAIGN_LEVELS ? "Level " + n : "Endless " + n;
        state.event = { kind: "info", text: tag + (level.theme ? " — " + level.theme : "") + ". Build the chain to " + state.chainTarget + " words." };
        reveal = null;
        hintCache = { key: "", text: "" };
        inEl.value = "";
    }

    function afterMove() {
        if (state.chain.length >= state.chainTarget) { finish("complete"); return; }
        state.misses = 0;
        if (state.frozen) state.frozenLeft = state.turnMs;
        else state.deadline = Date.now() + state.turnMs;
        if (!candidates(state.chain).length) finish("stuck");
    }

    function finish(reason) {
        state.phase = "over";
        state.endReason = reason;
        state.frozen = false;
        state.won = reason === "complete";
        const n = state.levelNum || 1;
        let text;
        if (reason === "complete") {
            const nextN = n + 1;
            text = "Level " + n + " complete! You scored " + state.score + " points." + (nextN <= CAMPAIGN_LEVELS ? " Level " + nextN + " unlocked." : " Endless level " + nextN + " is ready.");
        } else if (reason === "timeout") {
            text = "Time's up on level " + n + " — the round ended at " + state.score + " points.";
        } else {
            text = "No valid link left on level " + n + " — the round ended at " + state.score + " points.";
        }
        state.event = { kind: state.won ? "good" : "bad", text };
        if (state.won && !state.cheated) {
            if (state.score > campaign.bestScore) campaign.bestScore = state.score;
            if (n > campaign.bestLevel) campaign.bestLevel = n;
            if (n + 1 > campaign.unlocked) campaign.unlocked = n + 1;
            best = campaign.bestScore;
            saveCampaign(campaign);
        }
    }

    function applyCheat(kind) {
        if (state.phase !== "playing") return;
        state.cheated = true;
        if (kind === "reveal") {
            const w = bestNext(state.chain, state.chainTarget);
            reveal = w ? { round: state.round, len: state.chain.length, word: w } : null;
            state.event = { kind: "cheat", text: w ? "Cheat used: a word was revealed." : "No valid word to reveal." };
        } else if (kind === "autoplay") {
            const w = bestNext(state.chain, state.chainTarget);
            if (!w) { state.event = { kind: "bad", text: "No valid word to auto-play." }; return; }
            state.chain.push(w);
            state.event = { kind: "cheat", text: "Cheat used: auto-played " + w + " (+0)." };
            afterMove();
        } else if (kind === "time") {
            if (state.frozen) state.frozenLeft += 15000;
            else state.deadline += 15000;
            state.event = { kind: "cheat", text: "Cheat used: +15 seconds." };
        } else if (kind === "freeze") {
            if (!state.frozen) {
                state.frozen = true;
                state.frozenLeft = Math.max(0, state.deadline - Date.now());
                state.event = { kind: "cheat", text: "Cheat used: timer frozen." };
            } else {
                state.frozen = false;
                state.deadline = Date.now() + Math.max(500, state.frozenLeft);
                state.event = { kind: "cheat", text: "Cheat used: timer resumed." };
            }
        } else if (kind === "skips") {
            state.skips += 2;
            state.event = { kind: "cheat", text: "Cheat used: +2 skips." };
        }
    }

    /* ---------- local pause / freeze ---------- */
    const localFrozen = () => paused || helpOpen || cheatsOpen;
    function freezeLocal() {
        if (frozenAt || !state) return;
        frozenAt = Date.now();
    }
    function thawLocal() {
        if (!frozenAt) return;
        const shift = Date.now() - frozenAt;
        frozenAt = 0;
        if (state && state.phase === "playing" && !state.frozen) state.deadline += shift;
    }
    const syncFreeze = () => { if (localFrozen()) freezeLocal(); else thawLocal(); };

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze();
        render();
    }
    function setPaused(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze();
        render();
    }

    /* ---------- rendering ---------- */
    function syncHudButtons() {
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        if (helpBtn) helpBtn.setAttribute("aria-expanded", String(helpOpen));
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
        const playing = state.phase === "playing";

        statusEl.textContent = !playing ? (state.phase === "intro" ? "Ready" : "Round over") : "Your turn";
        statusDot.className = "wc-dot" + (playing ? " live" : "");

        if (hud.level) hud.level.textContent = state.level ? String(state.level.id) : "—";
        if (hud.levelChip) hud.levelChip.hidden = !state.level;
        hud.progress.textContent = state.chain.length + "/" + CHAIN_TARGET;
        hud.score.textContent = String(state.score);
        hud.skips.textContent = String(state.skips);
        if (hud.bestChip) hud.bestChip.hidden = false;
        if (hud.best) hud.best.textContent = String(best);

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

        inEl.disabled = !playing;
        addBtn.disabled = !playing;
        skipBtn.disabled = !playing || state.skips <= 0;
        skipBtn.textContent = "Skip (" + state.skips + ")";
        inEl.placeholder = playing ? "Type a word…" : "—";

        const ev = state.event || { kind: "info", text: "" };
        msgEl.textContent = ev.text;
        msgEl.className = "wc-msg " + ev.kind;

        let hintText = "";
        if (playing && reveal && reveal.round === state.round && reveal.len === state.chain.length) {
            hintText = "Cheat word: " + reveal.word;
        } else if (playing && state.misses >= 2) {
            const key = state.chain.join(",") + "|" + state.misses;
            if (hintCache.key !== key) hintCache = { key, text: hintFor(state.chain, state.misses) };
            hintText = hintCache.text;
        }
        hintEl.hidden = !hintText;
        hintEl.textContent = hintText;

        kbEl.hidden = !kbOpen;
        kbBtn.setAttribute("aria-pressed", String(kbOpen));
        kbEl.querySelectorAll("button").forEach((b) => { b.disabled = !playing; });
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
            resultTitle.textContent = state.won ? "Chain complete" : "Round over";
            resultTitle.className = state.won ? "wc-win" : "wc-lose";
            resultSub.textContent = ev.text + (state.cheated ? " (cheats were used)" : "");
            recapEl.textContent = state.chain.join(" \u2192 ");
            overBest.textContent = best > 0 ? "Best on this device: " + best : "";
        }
        if (state.level) startLevel.textContent = String(state.level.id);

        updateClock();
    }

    /* ---------- actions ---------- */
    function submitWord() {
        if (state.phase !== "playing") return;
        const word = sanitize(inEl.value);
        if (!word) return;
        const v = canPlay(state.chain, word);
        if (!v.ok) {
            state.misses += 1;
            state.event = { kind: "bad", text: missText(state.chain, word, v.reason) };
            inEl.value = word;
            inEl.select();
            render();
            return;
        }
        state.chain.push(word);
        state.score += word.length * 10;
        state.misses = 0;
        state.event = { kind: "good", text: "Played " + word + " (+" + word.length * 10 + ")." };
        inEl.value = "";
        afterMove();
        render();
    }

    function doSkip() {
        if (state.phase !== "playing" || state.skips <= 0) return;
        const cands = candidates(state.chain);
        if (!cands.length) { state.event = { kind: "bad", text: "No link available to skip to." }; render(); return; }
        const w = randOf(cands);
        state.skips -= 1;
        state.chain.push(w);
        state.score += 5;
        state.misses = 0;
        state.event = { kind: "good", text: "Skipped to " + w + " (+5)." };
        inEl.value = "";
        afterMove();
        render();
    }

    function useCheat(kind) {
        if (state.phase !== "playing") return;
        applyCheat(kind);
        render();
    }

    function pressKey(k) {
        if (state.phase !== "playing") return;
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
        if (t.closest("[data-restart]")) { closeAllPanels(); startRound(state.levelNum); render(); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { useCheat(cheatBtn.dataset.cheat); return; }
        const keyBtn = t.closest("[data-key]");
        if (keyBtn) { pressKey(keyBtn.dataset.key); return; }
        const actBtn = t.closest("[data-act]");
        if (actBtn) {
            const act = actBtn.dataset.act;
            if (act === "start") { closeAllPanels(); startRound(campaign.unlocked || 1); render(); }
            else if (act === "next") { closeAllPanels(); startRound(state.won ? (state.levelNum + 1) : state.levelNum); render(); }
            else if (act === "replay") { closeAllPanels(); startRound(state.levelNum || campaign.unlocked || 1); render(); }
            else if (act === "add") submitWord();
            else if (act === "skip") doSkip();
            else if (act === "help") toggleHelp();
            else if (act === "helpclose") toggleHelp(false);
            else if (act === "cheats") toggleCheats();
            else if (act === "cheatclose") toggleCheats(false);
            else if (act === "resume") setPaused(false);
            else if (act === "kb") { kbOpen = !kbOpen; render(); }
            else if (act === "seed") {
                if (state.phase === "playing") {
                    inEl.value = lastLetter(state.chain[state.chain.length - 1]);
                    inEl.focus();
                }
            }
            return;
        }
        if (t.classList && t.classList.contains("gui-ov") && !t.hidden) {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
        }
    }

    function handleKeydown(e) {
        if (destroyed) return;
        const onInput = e.target === inEl;
        const onButton = e.target && e.target.closest && e.target.closest("button");
        const typing = onInput || Boolean(state.phase === "playing" && !localFrozen());
        const shortcut = () => e.shiftKey || !typing;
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
            startRound(state.phase === "intro" ? (campaign.unlocked || 1) : (state.levelNum || campaign.unlocked || 1));
            render();
            e.preventDefault(); return;
        }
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
                if (state.phase === "playing") submitWord();
                else {
                    closeAllPanels();
                    if (state.phase === "over") startRound(state.won ? state.levelNum + 1 : state.levelNum);
                    else startRound(campaign.unlocked || 1);
                    render();
                }
            }
            return;
        }
        if (state.phase !== "playing") return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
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

    /* ---------- clock ---------- */
    function clockTick() {
        if (destroyed) return;
        updateClock();
        if (state.phase !== "playing" || localFrozen()) return;
        if (!state.frozen && Date.now() >= state.deadline) {
            finish("timeout");
            render();
        }
    }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", handleKeydown);
    root.addEventListener("input", handleInput);
    const clockTimer = setInterval(clockTick, 100);

    state = freshState();
    syncFreeze();
    render();

    return {
        destroy() {
            destroyed = true;
            clearInterval(clockTimer);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", handleKeydown);
            root.removeEventListener("input", handleInput);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
