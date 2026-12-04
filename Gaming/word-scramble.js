/* ==== GAME: word-scramble.js ==== */

/*
  - File game mengikuti template baru: export META + export mount(root, context).
  - id harus sama dengan nama file tanpa .js ("word-scramble").
  - Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
  - Campaign: 100 handcrafted predefined levels (static in-file), endless generator from 101+.
  - Layout mengikuti UI kit bersama: HUD bar + info panel + board + overlay modal.
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- word-scramble (.wsc-) ---- */
.wsc{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.wsc.game-fill>.wsc-board[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;width:100%;padding:16px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.wsc.game-fill>.wsc-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.wsc-play{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2vh,18px);flex:1 1 auto;min-height:0;width:100%;max-width:760px;margin:0 auto}
.wsc-hint{width:min(100%,560px);padding:8px 12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-muted);font-size:11px;line-height:1.5;text-align:center}
.wsc-hint b{color:var(--gui-accent)}
.wsc-hint.wsc-hint-cheat{border-color:var(--gui-amber);color:var(--gui-amber)}
.wsc-bank,.wsc-answer{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:100%}
.wsc-bank.wsc-dim{opacity:.72}
.wsc-tile,.wsc-slot{display:grid;place-items:center;width:clamp(42px,8vw,58px);height:clamp(46px,8.5vw,62px);padding:0;border:1px solid var(--gui-line);border-bottom-width:3px;border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;font-size:clamp(18px,4vw,26px);font-weight:800;line-height:1;text-transform:uppercase;cursor:pointer;touch-action:manipulation;transition:border-color .12s ease,background .12s ease,color .12s ease,transform .12s ease}
.wsc-tile:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent);transform:translateY(-1px)}
.wsc-tile.wsc-used,.wsc-tile:disabled{opacity:.38;cursor:default;transform:none}
.wsc-slot{border-style:dashed;color:var(--gui-muted);background:color-mix(in srgb,var(--gui-surface) 82%,transparent)}
.wsc-slot.wsc-full{border-style:solid;color:var(--gui-accent);background:var(--gui-accent-soft);border-color:var(--gui-accent)}
.wsc-slot.wsc-full:hover:not(:disabled){transform:translateY(-1px)}
.wsc-slot.wsc-slot-ok{border-style:solid;border-color:var(--gui-green);background:color-mix(in srgb,var(--gui-green) 14%,var(--gui-surface));color:var(--gui-green);cursor:default}
.wsc-slot:disabled{cursor:default}
.wsc-toast{min-height:20px;text-align:center;color:var(--gui-muted);font-size:11px;font-weight:700;line-height:1.4}
.wsc-toast.wsc-good{color:var(--gui-green)}
.wsc-toast.wsc-bad{color:var(--gui-red)}
.wsc-keys{max-width:min(100%,620px);text-align:center;color:var(--gui-muted);font-size:10px;line-height:1.5}
.wsc-keys-m{display:none}
.wsc-bar{min-width:72px;padding:4px 8px}
.wsc-bar>i{display:block;height:6px;width:100%;border-radius:3px;background:var(--gui-accent);transition:width .2s linear}
.wsc-bar>i.wsc-low{background:var(--gui-red)}
.wsc-low{color:var(--gui-red)!important}
.wsc-flag{border-color:var(--gui-amber)!important;color:var(--gui-amber)!important;font-weight:800}
.wsc-shake{animation:wscShake .28s ease}
@keyframes wscShake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}
@media (max-width:640px){
.wsc.game-fill>.wsc-board[data-board]{padding:10px}
.wsc-play{gap:10px}
.wsc-tile,.wsc-slot{width:clamp(38px,12vw,48px);height:clamp(42px,13vw,52px);font-size:clamp(16px,5.5vw,22px);border-radius:8px}
.wsc-keys-d{display:none}
.wsc-keys-m{display:inline}
.wsc-bar{min-width:56px}
}
@media (prefers-reduced-motion:reduce){.wsc-tile,.wsc-slot,.wsc-bar>i{transition:none}.wsc-shake{animation:none}}
`;


export const META = {
    id: "word-scramble",
    name: "Word Scramble",
    category: "words",
    catLabel: "Word",
    desc: "Unscramble curated word puzzles across 100 handcrafted levels, then endless generated levels from 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="9" width="11" height="14" rx="3" transform="rotate(-9 10.5 16)"/><rect x="18.5" y="7" width="11" height="14" rx="3" transform="rotate(7 24 14)"/><rect x="32" y="10" width="11" height="14" rx="3" transform="rotate(-5 37.5 17)"/><path d="M14 36c3 4 8 5 12 3"/><path d="M26.5 39l.7-4.4-4.4-.7"/></svg>',
    bg: ["#fef3c7", "#fbbf24"],
    bestKey: "wordScrambleBest",
};

/* ============================================================
   PURE LOGIC
============================================================ */
const CAMPAIGN_LEVELS = 100;
const WRONG_FOR_HINT = 2;
const REVEAL_MS = 1200;
const PROGRESS_KEY = "wordScrambleCampaign_v1";
const PROGRESS_SCHEMA = 1;
const LEGACY_KEYS = ["wordScrambleBest", "wordScrambleProgress", "word-scramble-progress"];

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
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function scrambleWord(word, rnd) {
    const letters = word.split("");
    for (let g = 0; g < 80; g++) {
        const out = shuffle(letters, rnd).join("");
        if (out !== word) return out;
    }
    for (let k = 1; k < word.length; k++) {
        const out = word.slice(k) + word.slice(0, k);
        if (out !== word) return out;
    }
    return letters.reverse().join("");
}
function roundScore(msLeft, timeLimit) {
    const base = 100;
    const sec = Math.max(0, Math.floor(msLeft / 1000));
    const maxSec = Math.max(1, Math.floor(timeLimit / 1000));
    return base + Math.floor(sec * 60 / maxSec);
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "");

/* ---------- 100 handcrafted predefined levels ----------
 * Shape: { id, word, clue, grid, time, attempts }
 * - word: target answer (uppercase)
 * - clue: short hint text
 * - grid: scrambled tile string shown to player
 * - time: time limit in ms
 * - attempts: max wrong submissions before fail (0 = unlimited, timer only)
 */
const LEVELS = [
    { id: 1, word: "LAMP", clue: "A desk light source", grid: "LPMA", time: 30000, attempts: 6 },
    { id: 2, word: "STAR", clue: "A bright point in the night sky", grid: "TRAS", time: 30000, attempts: 6 },
    { id: 3, word: "MOON", clue: "Earth lights it at night", grid: "MONO", time: 30000, attempts: 6 },
    { id: 4, word: "FROG", clue: "A green jumper near ponds", grid: "ORGF", time: 30000, attempts: 6 },
    { id: 5, word: "BOOK", clue: "Pages bound to read", grid: "KBOO", time: 28000, attempts: 6 },
    { id: 6, word: "FISH", clue: "It swims with fins", grid: "SHIF", time: 28000, attempts: 6 },
    { id: 7, word: "CAKE", clue: "A sweet birthday treat", grid: "EKAC", time: 28000, attempts: 6 },
    { id: 8, word: "WIND", clue: "Air moving across your face", grid: "NWDI", time: 28000, attempts: 6 },
    { id: 9, word: "RAIN", clue: "Water falling from clouds", grid: "AINR", time: 28000, attempts: 6 },
    { id: 10, word: "TREE", clue: "Tall plant with leaves and branches", grid: "REET", time: 28000, attempts: 6 },
    { id: 11, word: "MILK", clue: "A white drink from cows", grid: "KIML", time: 26000, attempts: 6 },
    { id: 12, word: "GOLD", clue: "A precious yellow metal", grid: "ODGL", time: 26000, attempts: 6 },
    { id: 13, word: "LEAF", clue: "A green part of a plant", grid: "LFEA", time: 26000, attempts: 6 },
    { id: 14, word: "BIRD", clue: "An animal with feathers and wings", grid: "DBIR", time: 26000, attempts: 6 },
    { id: 15, word: "DOOR", clue: "You open it to enter", grid: "OROD", time: 26000, attempts: 6 },
    { id: 16, word: "SNOW", clue: "Cold white flakes in winter", grid: "WONS", time: 26000, attempts: 6 },
    { id: 17, word: "FIRE", clue: "Hot, bright, and burning", grid: "IERF", time: 26000, attempts: 6 },
    { id: 18, word: "RING", clue: "Jewelry worn on a finger", grid: "GRNI", time: 26000, attempts: 6 },
    { id: 19, word: "SHIP", clue: "A large vessel on water", grid: "PSHI", time: 26000, attempts: 6 },
    { id: 20, word: "BALL", clue: "A round object used in games", grid: "ALLB", time: 26000, attempts: 5 },
    { id: 21, word: "BREAD", clue: "Baked food made from flour", grid: "ERADB", time: 25000, attempts: 5 },
    { id: 22, word: "CHAIR", clue: "A seat for one person", grid: "HIRCA", time: 25000, attempts: 5 },
    { id: 23, word: "CLOUD", clue: "White shape floating in the sky", grid: "DOCUL", time: 25000, attempts: 5 },
    { id: 24, word: "DREAM", clue: "Images you see while sleeping", grid: "RMEDA", time: 25000, attempts: 5 },
    { id: 25, word: "FRUIT", clue: "Sweet food that grows on plants", grid: "FURTI", time: 25000, attempts: 5 },
    { id: 26, word: "GRAPE", clue: "Small fruit grown in bunches", grid: "REPAG", time: 25000, attempts: 5 },
    { id: 27, word: "HEART", clue: "It pumps blood through your body", grid: "AERHT", time: 25000, attempts: 5 },
    { id: 28, word: "HOUSE", clue: "A building where people live", grid: "ESHUO", time: 25000, attempts: 5 },
    { id: 29, word: "JUICE", clue: "A drink squeezed from fruit", grid: "EIJUC", time: 25000, attempts: 5 },
    { id: 30, word: "LIGHT", clue: "What makes things visible", grid: "LHIGT", time: 25000, attempts: 5 },
    { id: 31, word: "MUSIC", clue: "Organized sound you listen to", grid: "CUMIS", time: 24000, attempts: 5 },
    { id: 32, word: "OCEAN", clue: "A vast body of salt water", grid: "NCOAE", time: 24000, attempts: 5 },
    { id: 33, word: "PIANO", clue: "A keyboard musical instrument", grid: "PAONI", time: 24000, attempts: 5 },
    { id: 34, word: "QUEEN", clue: "A female royal ruler", grid: "NUQEE", time: 24000, attempts: 5 },
    { id: 35, word: "RIVER", clue: "Water flowing to the sea", grid: "EVIRR", time: 24000, attempts: 5 },
    { id: 36, word: "SMILE", clue: "A happy facial expression", grid: "MIELS", time: 24000, attempts: 5 },
    { id: 37, word: "STONE", clue: "A small piece of rock", grid: "OTNES", time: 24000, attempts: 5 },
    { id: 38, word: "TIGER", clue: "A large striped wild cat", grid: "IRTEG", time: 24000, attempts: 5 },
    { id: 39, word: "WATER", clue: "Clear liquid essential for life", grid: "TWRAE", time: 24000, attempts: 5 },
    { id: 40, word: "ZEBRA", clue: "A striped African animal", grid: "ZEBAR", time: 24000, attempts: 5 },
    { id: 41, word: "APPLE", clue: "A round fruit, red or green", grid: "EPPAL", time: 23000, attempts: 5 },
    { id: 42, word: "BEACH", clue: "Sandy edge by the sea", grid: "ECBAH", time: 23000, attempts: 5 },
    { id: 43, word: "CLOCK", clue: "It tells you the time", grid: "CLCOK", time: 23000, attempts: 5 },
    { id: 44, word: "DANCE", clue: "Moving rhythmically to music", grid: "EDACN", time: 23000, attempts: 5 },
    { id: 45, word: "EAGLE", clue: "A large powerful bird of prey", grid: "EELGA", time: 23000, attempts: 5 },
    { id: 46, word: "FLAME", clue: "The visible part of fire", grid: "EAMFL", time: 23000, attempts: 5 },
    { id: 47, word: "GHOST", clue: "A spirit in spooky stories", grid: "GTHSO", time: 23000, attempts: 5 },
    { id: 48, word: "HORSE", clue: "A large animal people ride", grid: "RHOSE", time: 23000, attempts: 5 },
    { id: 49, word: "LEMON", clue: "A sour yellow citrus fruit", grid: "OLEMN", time: 23000, attempts: 5 },
    { id: 50, word: "MAGIC", clue: "Mysterious supernatural power", grid: "MCAGI", time: 23000, attempts: 5 },
    { id: 51, word: "NIGHT", clue: "The dark part of the day", grid: "HNITG", time: 22000, attempts: 5 },
    { id: 52, word: "PANDA", clue: "A black and white bear", grid: "PDNAA", time: 22000, attempts: 5 },
    { id: 53, word: "ROBOT", clue: "A machine that can act automatically", grid: "ROOTB", time: 22000, attempts: 5 },
    { id: 54, word: "SHARK", clue: "A sharp-toothed ocean predator", grid: "SKAHR", time: 22000, attempts: 5 },
    { id: 55, word: "TRAIN", clue: "Vehicles linked on railway tracks", grid: "ATNRI", time: 22000, attempts: 5 },
    { id: 56, word: "WHALE", clue: "A huge marine mammal", grid: "AWLHE", time: 22000, attempts: 5 },
    { id: 57, word: "BRAIN", clue: "The organ you think with", grid: "IRBAN", time: 22000, attempts: 5 },
    { id: 58, word: "CROWN", clue: "A royal headpiece", grid: "ROWCN", time: 22000, attempts: 5 },
    { id: 59, word: "DRUMS", clue: "Percussion instruments you hit", grid: "DMSUR", time: 22000, attempts: 5 },
    { id: 60, word: "FROST", clue: "Thin ice on a cold morning", grid: "TOFRS", time: 22000, attempts: 5 },
    { id: 61, word: "GARDEN", clue: "Where flowers and plants grow", grid: "EGANRD", time: 21000, attempts: 4 },
    { id: 62, word: "ISLAND", clue: "Land surrounded by water", grid: "LDNIAS", time: 21000, attempts: 4 },
    { id: 63, word: "JUNGLE", clue: "Dense tropical forest", grid: "GJEULN", time: 21000, attempts: 4 },
    { id: 64, word: "CASTLE", clue: "A fortified royal building", grid: "SACTEL", time: 21000, attempts: 4 },
    { id: 65, word: "DRAGON", clue: "A mythical fire-breathing creature", grid: "ADGONR", time: 21000, attempts: 4 },
    { id: 66, word: "FOREST", clue: "A large area full of trees", grid: "OSREFT", time: 21000, attempts: 4 },
    { id: 67, word: "MARKET", clue: "A place where goods are sold", grid: "MEKRTA", time: 21000, attempts: 4 },
    { id: 68, word: "ORANGE", clue: "A citrus fruit and a color", grid: "NGROEA", time: 21000, attempts: 4 },
    { id: 69, word: "PLANET", clue: "A world orbiting a star", grid: "ETPALN", time: 21000, attempts: 4 },
    { id: 70, word: "ROCKET", clue: "A vehicle that flies into space", grid: "ERCOKT", time: 21000, attempts: 4 },
    { id: 71, word: "SILVER", clue: "A shiny grey precious metal", grid: "RSVLEI", time: 20000, attempts: 4 },
    { id: 72, word: "SUNSET", clue: "When the sun goes below the horizon", grid: "NUSTES", time: 20000, attempts: 4 },
    { id: 73, word: "TURTLE", clue: "A reptile with a hard shell", grid: "LTRETU", time: 20000, attempts: 4 },
    { id: 74, word: "WINDOW", clue: "An opening in a wall for light", grid: "NWODWI", time: 20000, attempts: 4 },
    { id: 75, word: "YELLOW", clue: "The color of lemons and sun", grid: "EWYLOL", time: 20000, attempts: 4 },
    { id: 76, word: "BRIDGE", clue: "A structure crossing over water", grid: "IREBGD", time: 20000, attempts: 4 },
    { id: 77, word: "CAMERA", clue: "A device for taking photos", grid: "CEMARA", time: 20000, attempts: 4 },
    { id: 78, word: "DESERT", clue: "A dry, sandy barren land", grid: "SREDTE", time: 20000, attempts: 4 },
    { id: 79, word: "ENERGY", clue: "Power needed to do work", grid: "NEGYRE", time: 20000, attempts: 4 },
    { id: 80, word: "FLOWER", clue: "A colorful blooming plant part", grid: "FOWLRE", time: 20000, attempts: 4 },
    { id: 81, word: "GUITAR", clue: "A six-string musical instrument", grid: "RAIGUT", time: 19000, attempts: 4 },
    { id: 82, word: "HELMET", clue: "Protective headgear", grid: "LHMETE", time: 19000, attempts: 4 },
    { id: 83, word: "INSECT", clue: "A small creature with six legs", grid: "ETCSNI", time: 19000, attempts: 4 },
    { id: 84, word: "JACKET", clue: "A short coat worn on top", grid: "CTKAJE", time: 19000, attempts: 4 },
    { id: 85, word: "KITTEN", clue: "A young cat", grid: "ITETKN", time: 19000, attempts: 4 },
    { id: 86, word: "LIZARD", clue: "A small scaly reptile", grid: "ADIRZL", time: 19000, attempts: 4 },
    { id: 87, word: "MONKEY", clue: "A playful tree-climbing primate", grid: "NMYKEO", time: 19000, attempts: 4 },
    { id: 88, word: "NAPKIN", clue: "Cloth or paper for wiping", grid: "NNIPAK", time: 19000, attempts: 4 },
    { id: 89, word: "PENCIL", clue: "A tool for writing or drawing", grid: "LCNPEI", time: 19000, attempts: 4 },
    { id: 90, word: "RABBIT", clue: "A long-eared hopping animal", grid: "ABIBTR", time: 19000, attempts: 4 },
    { id: 91, word: "ANCHOR", clue: "It holds a ship in place", grid: "CAORHN", time: 18000, attempts: 4 },
    { id: 92, word: "BASKET", clue: "A woven container", grid: "BEATKS", time: 18000, attempts: 4 },
    { id: 93, word: "CANDLE", clue: "Wax with a wick that burns", grid: "DNCELA", time: 18000, attempts: 4 },
    { id: 94, word: "DOLPHIN", clue: "A smart, playful sea mammal", grid: "HPNLOID", time: 18000, attempts: 4 },
    { id: 95, word: "EMERALD", clue: "A precious green gemstone", grid: "DAERLEM", time: 18000, attempts: 4 },
    { id: 96, word: "FEATHER", clue: "A light covering on birds", grid: "ARFHEET", time: 18000, attempts: 4 },
    { id: 97, word: "GLACIER", clue: "A slow-moving river of ice", grid: "ARGLCEI", time: 18000, attempts: 4 },
    { id: 98, word: "HARVEST", clue: "Gathering crops from fields", grid: "ESVHRTA", time: 18000, attempts: 4 },
    { id: 99, word: "KINGDOM", clue: "A realm ruled by a king", grid: "GOKDMIN", time: 18000, attempts: 4 },
    { id: 100, word: "LANTERN", clue: "A portable light holder", grid: "ELNNATR", time: 18000, attempts: 4 },
];
const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

// Endless 101+: deterministic generator from curated word bank / rules.
// Quality: temporary - playable/fair, deterministic by level number.
const ENDLESS_BANK = [
    ["BALLOON", "A rubber bag filled with air"], ["CAPTAIN", "Leader of a ship or team"], ["COMPASS", "Tool that points north"],
    ["CRYSTAL", "Clear, shiny mineral"], ["DIAMOND", "The hardest gemstone"], ["DOLPHIN", "A smart, playful sea mammal"],
    ["ECLIPSE", "When one celestial body blocks another"], ["FACTORY", "A building where goods are made"],
    ["FANTASY", "Imaginative fiction"], ["GARMENT", "An item of clothing"], ["HARMONY", "Pleasant combination of sounds"],
    ["JOURNEY", "A long trip"], ["KITCHEN", "Room where food is prepared"], ["LEATHER", "Material made from animal hide"],
    ["LIBRARY", "A place full of books"], ["MACHINE", "A device that does work"], ["MYSTERY", "Something unexplained"],
    ["NEPTUNE", "A distant blue planet"], ["OCTOPUS", "Sea creature with eight arms"], ["PACKAGE", "A wrapped parcel"],
    ["PANTHER", "A sleek big cat"], ["PIRATE", "A sea robber"], ["QUARTZ", "A common hard crystal"],
    ["RAINBOW", "Colorful arc in the sky"], ["SAILOR", "Person who works on a ship"], ["THUNDER", "Loud sound after lightning"],
    ["TORNADO", "A spinning destructive wind"], ["TRAFFIC", "Vehicles moving on roads"], ["UMBRELLA", "Keeps you dry in rain"],
    ["VILLAGE", "A small rural community"], ["VOLCANO", "Mountain that can erupt"], ["WEATHER", "Rain, sun, wind conditions"],
    ["WHISPER", "Speaking very quietly"], ["ZOOLOGY", "The study of animals"], ["ANCHOVY", "A small salty fish"],
    ["BLANKET", "A warm bed covering"], ["CABINET", "Storage furniture with doors"], ["DOLPHIN", "Intelligent ocean mammal"],
    ["ENVELOP", "To wrap around completely"], ["FORTUNE", "Luck or great wealth"],
];

function generateEndlessLevel(n) {
    const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
    const tier = num - CAMPAIGN_LEVELS;
    const r = rng(num * 2654435761 ^ 0x9e3779b9);
    const bank = ENDLESS_BANK.filter((e) => e[0].length >= 6);
    const pick = bank[Math.floor(r() * bank.length)];
    const word = clean(pick[0]);
    const clue = pick[1];
    const time = Math.max(14000, 20000 - Math.min(4000, tier * 40));
    const attempts = tier < 30 ? 4 : 3;
    const grid = scrambleWord(word, rng(num * 1103515245 + 12345));
    return { id: num, word, clue, grid, time, attempts, endless: true };
}

function getLevel(n) {
    const num = Math.max(1, Math.floor(n));
    if (num <= CAMPAIGN_LEVELS) return LEVEL_BY_ID[num] || LEVELS[0];
    return generateEndlessLevel(num);
}

function levelLabel(n) {
    const num = Math.max(1, Math.floor(n));
    return num > CAMPAIGN_LEVELS ? `Endless ${num - CAMPAIGN_LEVELS}` : `${num}/${CAMPAIGN_LEVELS}`;
}

function freshProgress() {
    return { schema: PROGRESS_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function loadProgress() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (_) {}
    try {
        const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
        if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
        return {
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
            bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
            bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        };
    } catch (_) {
        return freshProgress();
    }
}
function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schema: PROGRESS_SCHEMA,
            unlocked: Math.max(1, Math.floor(Number(p.unlocked) || 1)),
            bestLevel: Math.max(0, Math.floor(Number(p.bestLevel) || 0)),
            bestScore: Math.max(0, Math.floor(Number(p.bestScore) || 0)),
        }));
    } catch (_) {}
}

/* ============================================================
   MOUNT
============================================================ */
export function mount(root, context = {}) {
    ensureGameStyle(((typeof META !== "undefined" && META.id) || "word-scramble"), GAME_CSS);
    const { onExit = () => { } } = context;

    let progress = loadProgress();
    let state = null;
    let entry = [];
    let helpOpen = true;
    let cheatsOpen = false;
    let paused = false;
    let pauseAt = 0;
    let clockShift = 0;
    let localToast = null;
    let shakeNow = false;
    let timers = [], tick = null;
    let lastKey = "", lastWrongSeen = 0;

    const now = () => Date.now() - clockShift;

    function armTimer(entryTm) {
        entryTm.tm = setTimeout(() => {
            timers = timers.filter((x) => x !== entryTm);
            entryTm.fn();
        }, Math.max(0, entryTm.due - now()));
    }
    const later = (fn, ms) => {
        const entryTm = { fn, due: now() + ms, tm: null };
        timers.push(entryTm);
        if (!paused) armTimer(entryTm);
        return entryTm;
    };
    const clearTimers = () => {
        timers.forEach((t) => { if (t.tm) clearTimeout(t.tm); });
        timers = [];
    };
    function setPaused(on) {
        if (paused === on) return;
        if (on) {
            if (!state || state.phase !== "playing") return;
            pauseAt = Date.now();
            paused = true;
            timers.forEach((t) => { if (t.tm) { clearTimeout(t.tm); t.tm = null; } });
        } else {
            const elapsed = Date.now() - pauseAt;
            clockShift += elapsed;
            if (state && state.deadline && !state.frozen) state.deadline += elapsed;
            paused = false;
            timers.forEach((t) => { if (!t.tm) armTimer(t); });
        }
        render();
    }

    const cur = () => state.level;
    const remaining = () => {
        if (!state || state.phase !== "playing") return 0;
        return state.frozen ? state.frozenLeft : Math.max(0, state.deadline - now());
    };
    const canEdit = () => Boolean(state) && state.phase === "playing" && !helpOpen && !cheatsOpen && !paused;

    const ui = createGameShell(root, {
        prefix: "wsc",
        category: context.category || META.category,
        hud: { keys: { level: "round", score: "score", time: "time" }, hiddenChips: ["best"] },
        info: [
            { raw: '<span class="gui-chip">SOLVED <b data-hud="solved">0</b></span>' },
            { raw: '<span class="gui-chip">WRONG <b data-hud="wrong">0</b></span>' },
            { raw: '<span class="gui-chip wsc-bar"><i data-hud="bar"></i></span>' },
            { raw: '<span class="gui-chip wsc-flag" data-hud="cheat" hidden>CH</span>' },
        ],
        controls: [
            { label: "Delete", attrs: ' data-act="del"' },
            { label: "Clear", attrs: ' data-act="clear"' },
            { label: "Submit", variant: "primary", attrs: ' data-act="submit"' },
            { label: "Reveal", attrs: ' data-act="skip"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const play = mk("div", { class: "wsc-play" }, board);
                mk("div", { class: "wsc-hint", "data-hintbar": "", hidden: "" }, play);
                mk("div", { class: "wsc-bank", "data-bank": "" }, play);
                mk("div", { class: "wsc-answer", "data-answer": "" }, play);
                mk("div", { class: "wsc-toast", "data-toast": "" }, play);
                const keys = mk("div", { class: "wsc-keys" }, play);
                mk("span", { class: "wsc-keys-d", text: "Keyboard: A–Z add · Backspace delete · Enter submit · Esc clear — or click tiles and slots." }, keys);
                mk("span", { class: "wsc-keys-m", text: "Tap letters to build the word, then Submit. Tap a filled slot to remove it." }, keys);
                return {};
            },
        },
        overlays: {
            start: {
                title: "Word Scramble",
                headExtra: '<span class="gui-tag">Singleplayer</span>',
                body: '<p>Unscramble the hidden word before time runs out. 100 handcrafted campaign levels, then endless generated levels from 101+.</p><div data-sc-startinfo></div>',
                primary: "Start game", primaryAction: "start",
                actions: [{ label: "How to play", attrs: ' data-act="howto"' }],
            },
            over: {
                title: '<span data-overtitle></span>',
                body: '<div data-sc-overinfo></div>',
                primary: '<span data-overprimary>Retry</span>', primaryAction: "retry",
                actions: [
                    { label: "Next level", attrs: ' data-act="next" data-nextbtn hidden' },
                    { label: "Exit game", attrs: " data-exit" },
                ],
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    { title: "Rules", items: [
                        "Unscramble the tiles into the hidden word before the timer empties.",
                        "100 handcrafted campaign levels. Clear level 100 to unlock endless generated levels from 101+.",
                        "Score: 100 points + time bonus. Wrong guesses cost only time/attempts.",
                        "After " + WRONG_FOR_HINT + " wrong guesses a hint appears: clue plus the first letter.",
                        "Each level has a time limit and a wrong-guess limit shown in play.",
                        "Reveal shows the answer but does not clear the level; you can retry.",
                    ] },
                    { title: "Controls", items: [
                        "Desktop: type A–Z, Backspace deletes, Enter submits, Esc clears. Mouse: click tiles to add, click a filled slot to remove.",
                        "Mobile: tap the letter buttons, then Submit. No keyboard needed.",
                        "The Cheats button opens helpers (reveal, auto-solve, extra time, freeze, hint). Using them flags the run.",
                        'Keys: <span class="gui-kbd">Shift+H</span> help · <span class="gui-kbd">Shift+C</span> cheats · <span class="gui-kbd">Shift+P</span> pause · <span class="gui-kbd">Shift+R</span> restart level · <span class="gui-kbd">Esc</span> close / clear.',
                    ] },
                ],
                note: "Press H to reopen this guide. Campaign progress is saved in this browser.",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "close",
                paragraphs: ['<p>Using any cheat flags this run and disables best-score saving.</p>'],
                cardActions: [
                    { key: "cheat", value: "reveal", label: "Reveal word" },
                    { key: "cheat", value: "solve", label: "Auto-solve" },
                    { key: "cheat", value: "time", label: "+15 seconds" },
                    { key: "cheat", value: "freeze", label: "Freeze / unfreeze timer", hint: "OFF" },
                    { key: "cheat", value: "hint", label: "Instant hint" },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
        },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => {
        const a = b.dataset.uiAction;
        if (["start", "restart", "howto", "help-close"].includes(a)) b.dataset.act = a;
    });

    const boardEl = root.querySelector("[data-board]");
    const bankEl = root.querySelector("[data-bank]");
    const answerEl = root.querySelector("[data-answer]");
    const hintbarEl = root.querySelector("[data-hintbar]");
    const toastBox = root.querySelector("[data-toast]");
    const ov = {
        start: root.querySelector('[data-ov="start"]'), over: root.querySelector('[data-ov="over"]'),
        help: root.querySelector('[data-ov="help"]'), cheats: root.querySelector('[data-ov="cheats"]'),
        pause: root.querySelector('[data-ov="pause"]'),
    };
    const startInfo = root.querySelector("[data-sc-startinfo]");
    const overInfo = root.querySelector("[data-sc-overinfo]");
    const overTitle = root.querySelector("[data-overtitle]");
    const overPrimary = root.querySelector("[data-overprimary]");
    const nextBtn = root.querySelector("[data-nextbtn]");
    const hud = (sel) => root.querySelector(sel);
    const hudSet = (sel, txt) => { const el = hud(sel); if (el) el.textContent = String(txt); };

    function persistProgress() { saveProgress(progress); }

    function freshState(levelNum) {
        const n = Math.max(1, Math.floor(levelNum || progress.unlocked || 1));
        const level = getLevel(n);
        return {
            phase: "ready", // ready | playing | reveal | failed | cleared
            levelNum: n,
            level,
            score: 0,
            solved: 0,
            wrong: 0,
            deadline: null,
            frozen: false,
            frozenLeft: 0,
            last: null,
            revealWord: null,
            cheated: false,
            cheatReveal: false,
        };
    }

    function resetRun(levelNum) {
        clearTimers();
        state = freshState(levelNum);
        entry = [];
        cheatsOpen = false;
        paused = false;
        pauseAt = 0;
        clockShift = 0;
        localToast = null;
        shakeNow = false;
        lastKey = "";
        lastWrongSeen = 0;
        render();
    }

    function startLevel() {
        if (!state || state.phase !== "ready") return;
        state.deadline = now() + state.level.time;
        state.phase = "playing";
        state.last = { kind: "start" };
        render();
    }

    function finishReveal(nextPhase, last) {
        state.phase = "reveal";
        state.revealWord = state.level.word;
        state.last = last;
        state.deadline = null;
        state.frozen = false;
        render();
        later(() => {
            if (!state || state.phase !== "reveal") return;
            state.phase = nextPhase;
            if (nextPhase === "cleared") {
                const n = state.levelNum;
                if (n >= progress.bestLevel) progress.bestLevel = Math.max(progress.bestLevel, n);
                if (n >= progress.unlocked) progress.unlocked = Math.max(progress.unlocked, n + 1);
                if (!state.cheated && state.score > progress.bestScore) progress.bestScore = state.score;
                persistProgress();
            }
            render();
        }, REVEAL_MS);
    }

    function doSolve() {
        const pts = roundScore(remaining(), state.level.time);
        state.score += pts;
        state.solved += 1;
        finishReveal("cleared", { kind: "solve", pts });
    }

    function failLevel(kind) {
        finishReveal("failed", { kind });
    }

    function applyAction(action) {
        if (!state || !action || typeof action.type !== "string") return;
        const t = action.type;
        if (t === "start") { startLevel(); return; }
        if (t === "restart") { resetRun(state.levelNum); return; }
        if (t === "retry") { resetRun(state.levelNum); startLevel(); return; }
        if (t === "next") {
            const next = state.levelNum + 1;
            resetRun(next);
            startLevel();
            return;
        }

        if (state.phase !== "playing") return;

        if (t === "guess") {
            const v = clean(action.word);
            const w = state.level.word;
            if (v.length !== w.length) return;
            if (v === w) { doSolve(); return; }
            state.wrong += 1;
            state.last = { kind: "wrong", n: state.wrong, guess: v };
            const maxWrong = Number(state.level.attempts) || 0;
            if (maxWrong > 0 && state.wrong >= maxWrong) {
                failLevel("attempts");
                return;
            }
            render();
            return;
        }
        if (t === "skip") {
            failLevel("skip");
            return;
        }
        if (t === "timeout") {
            if (state.frozen || paused) return;
            if (state.deadline && now() < state.deadline - 300) return;
            failLevel("timeout");
            return;
        }
    }
    function submitAction(action) { applyAction(action); }

    function applyCheat(kind) {
        if (paused || !state || state.phase !== "playing") return;
        if (kind === "reveal") {
            state.cheated = true; state.cheatReveal = true;
        } else if (kind === "solve") {
            state.cheated = true;
            applyAction({ type: "guess", word: state.level.word });
            return;
        } else if (kind === "time") {
            state.cheated = true;
            if (state.frozen) state.frozenLeft += 15000;
            else state.deadline += 15000;
        } else if (kind === "freeze") {
            state.cheated = true;
            if (state.frozen) {
                state.deadline = now() + state.frozenLeft;
                state.frozen = false;
            } else {
                state.frozenLeft = remaining();
                state.frozen = true;
            }
        } else if (kind === "hint") {
            state.cheated = true;
            state.wrong = Math.max(state.wrong, WRONG_FOR_HINT);
        }
        render();
    }

    function publish() { localToast = null; render(); }

    function toastFromState() {
        const L = state.last;
        if (!L) {
            if (state.phase === "ready") return { msg: "Press start when you are ready.", mood: "" };
            if (state.phase === "cleared") return { msg: "Level cleared!", mood: "good" };
            if (state.phase === "failed") return { msg: "Try this level again.", mood: "bad" };
            return { msg: "Unscramble the tiles before time runs out.", mood: "" };
        }
        if (L.kind === "start") return { msg: "Go! Unscramble the word.", mood: "good" };
        if (L.kind === "wrong") {
            const base = '"' + esc(L.guess) + '" is not it — try again.';
            return { msg: state.wrong === WRONG_FOR_HINT ? base + " Hint unlocked!" : base, mood: "bad" };
        }
        if (L.kind === "solve") return { msg: "Correct! +" + L.pts + " points", mood: "good" };
        if (L.kind === "skip") return { msg: "Revealed — it was " + state.revealWord + ".", mood: "bad" };
        if (L.kind === "timeout") return { msg: "Time is up — it was " + state.revealWord + ".", mood: "bad" };
        if (L.kind === "attempts") return { msg: "Out of attempts — it was " + state.revealWord + ".", mood: "bad" };
        return { msg: "", mood: "" };
    }

    function syncHUD() {
        if (!state) return;
        const { phase, score, solved, wrong, levelNum } = state;
        hudSet('[data-hud="score"]', String(score));
        hudSet('[data-hud="round"]', levelLabel(levelNum));
        hudSet('[data-hud="solved"]', String(solved));
        const maxWrong = Number(state.level.attempts) || 0;
        hudSet('[data-hud="wrong"]', maxWrong > 0 ? (wrong + "/" + maxWrong) : String(wrong));
        const flag = hud('[data-hud="cheat"]');
        if (flag) { if (state.cheated) flag.removeAttribute("hidden"); else flag.setAttribute("hidden", ""); }
        const pbtn = hud("[data-pause]");
        if (pbtn) ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: phase !== "playing" });
    }

    function render() {
        if (!state) return;
        const { phase, level, wrong } = state;
        const w = level.word;
        const s = level.grid;
        const playing = phase === "playing";
        const reveal = phase === "reveal" || phase === "failed" || phase === "cleared";

        const key = [state.levelNum, phase].join("|");
        if (key !== lastKey) { lastKey = key; entry = []; lastWrongSeen = 0; }

        const shake = playing && (shakeNow || (state.last && state.last.kind === "wrong" && state.last.n !== lastWrongSeen));
        if (state.last && state.last.kind === "wrong") lastWrongSeen = Math.max(lastWrongSeen, state.last.n);
        shakeNow = false;

        const toast = localToast || toastFromState();
        let hintBar = "";
        if (state.cheatReveal && playing) {
            hintBar = `Cheat reveal: the word is <b>${esc(w)}</b>.`;
        } else if (playing && wrong >= WRONG_FOR_HINT) {
            hintBar = `Hint: ${esc(level.clue)} It starts with <b>${esc(w[0])}</b>.`;
        } else if (playing) {
            hintBar = `Clue: ${esc(level.clue)}`;
        }

        const bank = s.split("").map((ch, i) => {
            const used = entry.includes(i);
            return `<button type="button" class="wsc-tile${used ? " wsc-used" : ""}" data-tile="${i}" ${!playing || used ? "disabled" : ""}>${esc(ch)}</button>`;
        }).join("");

        const slots = w.split("").map((_, j) => {
            if (reveal) {
                const rw = state.revealWord || w;
                return `<span class="wsc-slot wsc-slot-ok">${esc(rw[j] || "")}</span>`;
            }
            const filled = j < entry.length;
            return `<button type="button" class="wsc-slot${filled ? " wsc-full" : ""}" data-slot="${j}" ${!playing || !filled ? "disabled" : ""}>${filled ? esc(s[entry[j]]) : ""}</button>`;
        }).join("");

        hintbarEl.hidden = !hintBar;
        hintbarEl.className = "wsc-hint" + (state.cheatReveal && playing ? " wsc-hint-cheat" : "");
        hintbarEl.innerHTML = hintBar;
        bankEl.className = "wsc-bank" + (reveal ? " wsc-dim" : "");
        bankEl.innerHTML = bank;
        answerEl.className = "wsc-answer" + (shake ? " wsc-shake" : "");
        answerEl.innerHTML = slots;
        toastBox.className = "wsc-toast" + (toast.mood ? " wsc-" + toast.mood : "");
        toastBox.textContent = toast.msg;

        root.querySelectorAll('[data-act="del"],[data-act="clear"],[data-act="submit"],[data-act="skip"]').forEach((b) => {
            b.disabled = !playing;
        });

        const activeOv = helpOpen ? "help"
            : cheatsOpen ? "cheats"
                : paused ? "pause"
                    : phase === "ready" ? "start"
                        : (phase === "failed" || phase === "cleared") ? "over"
                            : null;
        ov.start.hidden = activeOv !== "start";
        ov.over.hidden = activeOv !== "over";
        ov.help.hidden = activeOv !== "help";
        ov.cheats.hidden = activeOv !== "cheats";
        ov.pause.hidden = activeOv !== "pause";

        if (!ov.start.hidden) {
            const best = progress.bestScore > 0 ? `<p>Best score: <b>${progress.bestScore}</b> · Best level: <b>${progress.bestLevel}</b></p>` : "";
            startInfo.innerHTML = `<p>Level <b>${levelLabel(state.levelNum)}</b>: unscramble <b>${esc(w.length)}</b> letters in ${Math.ceil(level.time / 1000)}s.</p>${best}<p>Campaign progress is saved in this browser.</p>`;
        }
        if (!ov.over.hidden) {
            const cleared = phase === "cleared";
            const milestone = cleared && state.levelNum === CAMPAIGN_LEVELS;
            overTitle.textContent = cleared ? (milestone ? "Campaign complete!" : "Level cleared!") : "Level failed";
            const nextN = state.levelNum + 1;
            const canNext = cleared;
            const body = cleared
                ? `<p><b>${esc(w)}</b> solved! +${state.last && state.last.pts ? state.last.pts : 0} points.</p><p>Score: <b>${state.score}</b> · Progress: <b>${Math.max(progress.bestLevel, state.levelNum)}</b>${state.levelNum > CAMPAIGN_LEVELS ? " (endless)" : "/" + CAMPAIGN_LEVELS}</p>${state.cheated ? "<p>Cheats were used — best score was not saved.</p>" : ""}${milestone ? "<p>Level 101+ is now unlocked as endless generator.</p>" : ""}`
                : `<p>The word was <b>${esc(w)}</b>.</p><p>${state.last && state.last.kind === "timeout" ? "Time ran out." : state.last && state.last.kind === "attempts" ? "Wrong-guess limit reached." : "Word revealed."} Try again to clear level ${levelLabel(state.levelNum)}.</p>`;
            overInfo.innerHTML = body;
            if (overPrimary) overPrimary.textContent = cleared ? (nextN > CAMPAIGN_LEVELS ? `Start Endless ${nextN - CAMPAIGN_LEVELS}` : `Next Level ${nextN}`) : "Retry";
            const overPrimBtn = ov.over.querySelector('.gui-ov-primary, [data-ui-action="retry"], [data-ui-action="next"]');
            if (overPrimBtn) overPrimBtn.dataset.act = cleared ? "next" : "retry";
            if (nextBtn) {
                nextBtn.hidden = !canNext;
                nextBtn.textContent = "Play again";
                nextBtn.dataset.act = "retry";
            }
        }
        if (!ov.cheats.hidden) {
            const cd = state.phase !== "playing" || paused;
            root.querySelectorAll("[data-cheat]").forEach((b) => { b.disabled = cd; });
            const fbtn = root.querySelector('[data-cheat="freeze"]');
            if (fbtn) {
                const em = fbtn.querySelector("em");
                if (em) em.textContent = state.frozen ? "ON" : "OFF";
                fbtn.classList.toggle("on", Boolean(state.frozen));
            }
        }
        syncHUD();
        updateClock();
    }

    function updateClock() {
        const tEl = hud('[data-hud="time"]');
        const bEl = hud('[data-hud="bar"]');
        if (!tEl || !state) return;
        const timeLimit = state.level.time;
        let ms = 0, label = "—";
        if (state.phase === "ready") ms = timeLimit;
        else if (state.phase === "playing") ms = state.frozen ? state.frozenLeft : Math.max(0, state.deadline - now());
        if (state.phase === "ready" || state.phase === "playing") label = Math.ceil(ms / 1000) + "s";
        tEl.textContent = label;
        const low = state.phase === "playing" && ms <= 6000;
        tEl.classList.toggle("wsc-low", low);
        if (bEl) {
            bEl.style.width = (state.phase === "over" || state.phase === "failed" || state.phase === "cleared" ? 0 : (ms / timeLimit) * 100) + "%";
            bEl.classList.toggle("wsc-low", low);
        }
    }

    function addLetter(ch) {
        if (!canEdit()) return;
        const { word, grid } = state.level;
        if (entry.length >= word.length) return;
        for (let i = 0; i < grid.length; i++) {
            if (grid[i] === ch && !entry.includes(i)) { entry.push(i); render(); return; }
        }
    }
    function submitGuess() {
        if (!canEdit()) return;
        const { word, grid } = state.level;
        if (entry.length < word.length) {
            localToast = { msg: "Use all the letters first.", mood: "bad" };
            shakeNow = true;
            render();
            return;
        }
        submitAction({ type: "guess", word: entry.map((i) => grid[i]).join("") });
    }
    function restartLevel() {
        helpOpen = false; cheatsOpen = false; paused = false;
        submitAction({ type: "restart" });
    }

    function handleClick(event) {
        const el = event.target;
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-cheats]")) { cheatsOpen = !cheatsOpen; render(); return; }
        if (el.closest("[data-close]")) { cheatsOpen = false; render(); return; }
        if (el.closest("[data-pause]")) { if (state && state.phase === "playing") setPaused(!paused); return; }
        if (el.closest("[data-resume]")) { setPaused(false); return; }
        if (el.closest("[data-restart]")) { restartLevel(); return; }
        const cheat = el.closest("[data-cheat]");
        if (cheat) { applyCheat(cheat.dataset.cheat); return; }
        const uiAct = el.closest("[data-ui-action]");
        const act = el.closest("[data-act]") || uiAct;
        if (act) {
            const a = act.dataset.act || act.dataset.uiAction;
            if (a === "howto") { toggleHelp(true); return; }
            if (a === "start") { submitAction({ type: "start" }); return; }
            if (a === "restart") { restartLevel(); return; }
            if (a === "retry") { submitAction({ type: "retry" }); return; }
            if (a === "next") { submitAction({ type: "next" }); return; }
            if (a === "submit") { submitGuess(); return; }
            if (a === "skip") { submitAction({ type: "skip" }); return; }
            if (a === "del") { if (canEdit()) { entry.pop(); render(); } return; }
            if (a === "clear") { if (canEdit()) { entry = []; render(); } return; }
            if (a === "close") { cheatsOpen = false; render(); return; }
            if (a === "help-close") { toggleHelp(false); return; }
            if (a === "resume") { setPaused(false); return; }
            return;
        }
        const tile = el.closest("[data-tile]");
        if (tile && canEdit()) {
            const i = Number(tile.dataset.tile);
            if (!entry.includes(i) && entry.length < state.level.word.length) { entry.push(i); render(); }
            return;
        }
        const slot = el.closest("[data-slot]");
        if (slot && canEdit()) {
            const j = Number(slot.dataset.slot);
            if (j < entry.length) { entry.splice(j, 1); render(); }
            return;
        }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }

    function handleKey(e) {
        if (!root.isConnected || e.defaultPrevented) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.key === "Enter" || e.key === " ") && t && t.closest && t.closest("[data-gui-hud] button")) return;
        const code = e.code || "";
        const typing = canEdit();
        const shortcut = () => e.shiftKey || !typing;

        if ((code === "KeyH" && shortcut()) || e.key === "?") { e.preventDefault(); toggleHelp(); return; }
        if (code === "KeyC" && shortcut()) {
            e.preventDefault();
            if (!helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            return;
        }
        if (code === "KeyP" && shortcut()) {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (state && state.phase === "playing") setPaused(!paused);
            return;
        }
        if (e.key === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (paused) setPaused(false);
            else if (canEdit()) { entry = []; render(); }
            return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        if (code === "KeyR" && shortcut()) { e.preventDefault(); restartLevel(); return; }
        if (!state) return;
        if (state.phase === "ready" && e.key === "Enter") { e.preventDefault(); submitAction({ type: "start" }); return; }
        if ((state.phase === "failed" || state.phase === "cleared") && e.key === "Enter") {
            e.preventDefault();
            submitAction({ type: state.phase === "cleared" ? "next" : "retry" });
            return;
        }
        if (!canEdit()) return;
        if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); addLetter(e.key.toUpperCase()); return; }
        if (e.key === "Backspace") { e.preventDefault(); entry.pop(); render(); return; }
        if (e.key === "Enter") { e.preventDefault(); submitGuess(); return; }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    resetRun(progress.unlocked || 1);

    tick = setInterval(() => {
        if (!state || paused) return;
        updateClock();
        if (state.phase === "playing" && !state.frozen && state.deadline && now() >= state.deadline) {
            applyAction({ type: "timeout" });
        }
    }, 250);

    return {
        destroy() {
            removeGameStyle(((typeof META !== "undefined" && META.id) || "word-scramble"));
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            if (tick) { clearInterval(tick); tick = null; }
            state = null;
            root.replaceChildren();
        },
    };
}
