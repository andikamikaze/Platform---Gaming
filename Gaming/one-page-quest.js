/* ==== GAME: one-page-quest.js ==== */
/*
 * ONE PAGE QUEST — adaptasi digital dari print-and-play karya Léandre Proust
 * (Grammes Édition). Solo roguelike: lempar 5 dadu, bentuk kombinasi ala
 * Yahtzee, kalikan STR x ACC untuk mengalahkan musuh, belanja ke tiga
 * merchant, hadapi 3 act (3 minion + 1 boss tiap act), lalu Endless Mode.
 *
 * Format: ESM — export META + mount(root, context).
 * Setelah menyalin/mengubah file ini jalankan:
 *   node tools/build-games-manifest.mjs
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "one-page-quest", // harus sama dengan nama file (tanpa .js)
    name: "One Page Quest",
    category: "rpg",
    catLabel: "RPG",
    desc: "Solo dice roguelike: roll 5 dice, form Yahtzee-style combos, multiply STR x ACC to beat 3 acts of monsters, then go Endless.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="26" height="26" rx="6"/><circle cx="11" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="23" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="17" cy="18" r="1.7" fill="currentColor" stroke="none"/><circle cx="11" cy="24" r="1.7" fill="currentColor" stroke="none"/><circle cx="23" cy="24" r="1.7" fill="currentColor" stroke="none"/><path d="M31 19l3-3 12 12-3 3z"/><path d="M34 16l-2-2m4 0l3-3"/><path d="M27 31c-2 2-2 5 0 7s5 2 7 0-2-5 0-7-5-2-7 0z" fill="currentColor" fill-opacity=".25"/></svg>',
    bg: ["#fde68a", "#b45309"],
    bestKey: "onePageQuestBest_v2",
};

/* ===================================================================== */
/* Data murni                                                             */
/* ===================================================================== */

const ICON = { str: "⚔", acc: "◎", gold: "🪙" };

const HEROES = [
    { id: "adventurer", name: "Adventurer", desc: "+1 reroll di setiap pertarungan.", perk: { reroll: 1 } },
    { id: "mercenary", name: "Mercenary", desc: "Mulai dengan +25 emas di purse.", perk: { gold: 25 } },
    { id: "hunter", name: "Hunter", desc: "+2 STR pada semua dadu.", perk: { str: 2 } },
    { id: "scholar", name: "Scholar", desc: "+2 ACC pada semua dadu.", perk: { acc: 2 } },
];

/* Nilai tiap wajah dadu: index 1..6 */
const FACE_BASE = [
    null,
    { str: 1, acc: 1, gold: 0 },
    { str: 2, acc: 1, gold: 0 },
    { str: 2, acc: 2, gold: 1 },
    { str: 3, acc: 2, gold: 1 },
    { str: 3, acc: 3, gold: 2 },
    { str: 4, acc: 3, gold: 3 },
];

/* Urutan sesuai papan: Pair, Two Pair, Three of a Kind, Party, Full House, Four, Five */
const COMBOS = [
    { id: "pair", name: "Pair", need: "2 sama", bonus: { str: 2, acc: 2, gold: 1 }, dice: 1 },
    { id: "twoPair", name: "Two Pair", need: "2 pasang", bonus: { str: 4, acc: 4, gold: 2 }, dice: 1 },
    { id: "three", name: "Three of a Kind", need: "3 sama", bonus: { str: 6, acc: 6, gold: 3 }, dice: 1 },
    { id: "party", name: "Party", need: "5 berbeda", bonus: { str: 8, acc: 8, gold: 4 }, dice: 1 },
    { id: "fullHouse", name: "Full House", need: "3 + 2", bonus: { str: 10, acc: 10, gold: 5 }, dice: 1 },
    { id: "four", name: "Four of a Kind", need: "4 sama", bonus: { str: 14, acc: 14, gold: 7 }, dice: 1 },
    { id: "five", name: "Five of a Kind", need: "5 sama", bonus: { str: 20, acc: 20, gold: 10 }, dice: 2 },
];

/* ===================================================================== */
/* Level Campaign — 100 handcrafted + endless 101+                         */
/* ===================================================================== */

const LEVEL_SCHEMA_VERSION = 2;
const PROGRESS_KEY = "onePageQuestProgress_v2";
const LEGACY_KEYS = ["onePageQuestBest"];

const ACT_RULE = {
    1: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.",
    2: "Wajah genap (2,4,6) tidak memberi ACC.",
    3: "Equipment mati fight ini, atau bayar 40 emas untuk mengaktifkannya.",
};

const EVENT_DEFS = {
    none: { name: "Standard", note: "Pertarungan standar." },
    fog: { name: "Fog", note: "Reroll pertama fight ini gratis tapi hasilnya tersembunyi sebelum pilih." },
    blood: { name: "Blood Moon", note: "Wajah ganjil memberi +1 STR bonus." },
    greed: { name: "Greed", note: "Kemenangan memberi +5 emas bonus." },
    haste: { name: "Haste", note: "Mulai dengan +1 reroll." },
    curse: { name: "Curse", note: "Wajah 1 tidak memberi emas." },
    shield: { name: "Shielded", note: "Threshold +10%, tapi Critical Victory memberi chest tambahan." },
    bounty: { name: "Bounty", note: "Critical Victory memberi +15 emas." },
};

/* 100 handcrafted encounters. Setiap 4 level = 1 chapter (3 minion + 1 boss).
 * actRule: 1|2|3 cycles to reuse core mechanics fairly.
 * reward: { gold, chest } bonus hints for UI/logging; core economy still applies.
 * event: key from EVENT_DEFS.
 */
const LEVELS = [
    // Chapter 1 — Sporewood (Act Rule 1)
    { id: 1, act: 1, name: "Spore Lurker", threshold: 25, boss: false, note: "Jamur pengintai.", reward: { gold: 2, chest: false }, event: "none" },
    { id: 2, act: 1, name: "Mycelium Brute", threshold: 50, boss: false, note: "Badan spora yang tebal.", reward: { gold: 3, chest: false }, event: "none" },
    { id: 3, act: 1, name: "Mushroom Herder", threshold: 75, boss: false, note: "Penggembala jamur.", reward: { gold: 4, chest: false }, event: "greed" },
    { id: 4, act: 1, name: "Mushroom Farm Escape", threshold: 150, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 8, chest: true }, event: "none" },
    // Chapter 2 — Siren Reef (Act Rule 2)
    { id: 5, act: 2, name: "Siren's Suitor", threshold: 200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 5, chest: false }, event: "none" },
    { id: 6, act: 2, name: "Coral Songstress", threshold: 300, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 6, chest: false }, event: "haste" },
    { id: 7, act: 2, name: "Reef Chorus", threshold: 400, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 7, chest: false }, event: "none" },
    { id: 8, act: 2, name: "Siren's Irresistible Song", threshold: 600, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 12, chest: true }, event: "bounty" },
    // Chapter 3 — Cinder Lair (Act Rule 3)
    { id: 9, act: 3, name: "Dragon Whelp", threshold: 800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 8, chest: false }, event: "none" },
    { id: 10, act: 3, name: "Hoard Keeper", threshold: 1100, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 9, chest: false }, event: "greed" },
    { id: 11, act: 3, name: "Cinder Wyrm", threshold: 1400, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 10, chest: false }, event: "none" },
    { id: 12, act: 3, name: "Greedy Dragon's Covetousness", threshold: 2000, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 18, chest: true }, event: "shield" },
    // Chapter 4 — Rust Dunes (Act Rule 1)
    { id: 13, act: 1, name: "Sand Skitter", threshold: 2300, boss: false, note: "Kumbang gurun cepat.", reward: { gold: 10, chest: false }, event: "haste" },
    { id: 14, act: 1, name: "Rust Scorpion", threshold: 2600, boss: false, note: "Capit berkarat.", reward: { gold: 11, chest: false }, event: "none" },
    { id: 15, act: 1, name: "Dune Raider", threshold: 2900, boss: false, note: "Perampok badai pasir.", reward: { gold: 12, chest: false }, event: "blood" },
    { id: 16, act: 1, name: "Iron Scarab King", threshold: 3400, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 20, chest: true }, event: "bounty" },
    // Chapter 5 — Frozen Crypt (Act Rule 2)
    { id: 17, act: 2, name: "Frost Ghoul", threshold: 3800, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 12, chest: false }, event: "curse" },
    { id: 18, act: 2, name: "Ice Wraith", threshold: 4200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 13, chest: false }, event: "none" },
    { id: 19, act: 2, name: "Crypt Binder", threshold: 4600, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 14, chest: false }, event: "haste" },
    { id: 20, act: 2, name: "Lich of the Pale Choir", threshold: 5200, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 22, chest: true }, event: "shield" },
    // Chapter 6 — Storm Spire (Act Rule 3)
    { id: 21, act: 3, name: "Spark Imp", threshold: 5700, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 14, chest: false }, event: "none" },
    { id: 22, act: 3, name: "Thunder Acolyte", threshold: 6200, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 15, chest: false }, event: "blood" },
    { id: 23, act: 3, name: "Storm Knight", threshold: 6800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 16, chest: false }, event: "none" },
    { id: 24, act: 3, name: "Tempest Archon", threshold: 7600, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 24, chest: true }, event: "bounty" },
    // Chapter 7 — Ember Mire (Act Rule 1)
    { id: 25, act: 1, name: "Bog Cinder", threshold: 8200, boss: false, note: "Arang hidup di rawa.", reward: { gold: 16, chest: false }, event: "greed" },
    { id: 26, act: 1, name: "Ash Leech", threshold: 8800, boss: false, note: "Menghisap panas.", reward: { gold: 17, chest: false }, event: "none" },
    { id: 27, act: 1, name: "Mire Shaman", threshold: 9400, boss: false, note: "Ritual asap.", reward: { gold: 18, chest: false }, event: "curse" },
    { id: 28, act: 1, name: "The Smoldering Maw", threshold: 10400, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 26, chest: true }, event: "shield" },
    // Chapter 8 — Moonlit Canopy (Act Rule 2)
    { id: 29, act: 2, name: "Night Stalker", threshold: 11200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 18, chest: false }, event: "haste" },
    { id: 30, act: 2, name: "Moonfang Wolf", threshold: 12000, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 19, chest: false }, event: "none" },
    { id: 31, act: 2, name: "Canopy Shade", threshold: 12800, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 20, chest: false }, event: "blood" },
    { id: 32, act: 2, name: "Elder Moon Owl", threshold: 14000, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 28, chest: true }, event: "bounty" },
    // Chapter 9 — Iron Foundry (Act Rule 3)
    { id: 33, act: 3, name: "Scrap Golem", threshold: 15000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 20, chest: false }, event: "none" },
    { id: 34, act: 3, name: "Forge Hammerer", threshold: 16000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 21, chest: false }, event: "greed" },
    { id: 35, act: 3, name: "Molten Sentinel", threshold: 17200, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 22, chest: false }, event: "none" },
    { id: 36, act: 3, name: "The Forgemaster", threshold: 18800, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 30, chest: true }, event: "shield" },
    // Chapter 10 — Crystal Cavern (Act Rule 1)
    { id: 37, act: 1, name: "Shard Bat", threshold: 20000, boss: false, note: "Sayap kristal tajam.", reward: { gold: 22, chest: false }, event: "haste" },
    { id: 38, act: 1, name: "Geode Crawler", threshold: 21200, boss: false, note: "Cangkang berkilau.", reward: { gold: 23, chest: false }, event: "none" },
    { id: 39, act: 1, name: "Prism Stalker", threshold: 22600, boss: false, note: "Membias cahaya.", reward: { gold: 24, chest: false }, event: "blood" },
    { id: 40, act: 1, name: "Crystal Tyrant", threshold: 24400, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 32, chest: true }, event: "bounty" },
    // Chapter 11 — Sunken Temple (Act Rule 2)
    { id: 41, act: 2, name: "Temple Eel", threshold: 25800, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 24, chest: false }, event: "curse" },
    { id: 42, act: 2, name: "Drowned Acolyte", threshold: 27400, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 25, chest: false }, event: "none" },
    { id: 43, act: 2, name: "Tide Oracle", threshold: 29000, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 26, chest: false }, event: "greed" },
    { id: 44, act: 2, name: "The Abyssal Idol", threshold: 31200, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 34, chest: true }, event: "shield" },
    // Chapter 12 — Sky Rampart (Act Rule 3)
    { id: 45, act: 3, name: "Gale Harpy", threshold: 33000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 26, chest: false }, event: "haste" },
    { id: 46, act: 3, name: "Cloud Lancer", threshold: 34800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 27, chest: false }, event: "none" },
    { id: 47, act: 3, name: "Sky Warden", threshold: 36800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 28, chest: false }, event: "blood" },
    { id: 48, act: 3, name: "Stormkeep Commander", threshold: 39400, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 36, chest: true }, event: "bounty" },
    // Chapter 13 — Bone Bazaar (Act Rule 1)
    { id: 49, act: 1, name: "Bone Peddler", threshold: 41400, boss: false, note: "Pedagang tulang licik.", reward: { gold: 28, chest: false }, event: "greed" },
    { id: 50, act: 1, name: "Skull Juggler", threshold: 43600, boss: false, note: "Melempar tengkorak.", reward: { gold: 29, chest: false }, event: "none" },
    { id: 51, act: 1, name: "Marrow Guard", threshold: 45800, boss: false, note: "Penjaga pasar gelap.", reward: { gold: 30, chest: false }, event: "curse" },
    { id: 52, act: 1, name: "The Bone Merchant King", threshold: 48800, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 38, chest: true }, event: "shield" },
    // Chapter 14 — Verdant Labyrinth (Act Rule 2)
    { id: 53, act: 2, name: "Vine Serpent", threshold: 51200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 30, chest: false }, event: "haste" },
    { id: 54, act: 2, name: "Thorn Druid", threshold: 53800, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 31, chest: false }, event: "none" },
    { id: 55, act: 2, name: "Bramble Hydra", threshold: 56400, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 32, chest: false }, event: "blood" },
    { id: 56, act: 2, name: "Heart of the Maze", threshold: 60000, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 40, chest: true }, event: "bounty" },
    // Chapter 15 — Clockwork Citadel (Act Rule 3)
    { id: 57, act: 3, name: "Gear Hound", threshold: 62800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 32, chest: false }, event: "none" },
    { id: 58, act: 3, name: "Brass Duelist", threshold: 65800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 33, chest: false }, event: "greed" },
    { id: 59, act: 3, name: "Automaton Captain", threshold: 69000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 34, chest: false }, event: "none" },
    { id: 60, act: 3, name: "The Grand Mechanism", threshold: 73200, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 42, chest: true }, event: "shield" },
    // Chapter 16 — Shadow Market (Act Rule 1)
    { id: 61, act: 1, name: "Cloak Thief", threshold: 76400, boss: false, note: "Mencuri dari bayangan.", reward: { gold: 34, chest: false }, event: "haste" },
    { id: 62, act: 1, name: "Mask Assassin", threshold: 79800, boss: false, note: "Pisau sunyi.", reward: { gold: 35, chest: false }, event: "none" },
    { id: 63, act: 1, name: "Smuggler Baron", threshold: 83400, boss: false, note: "Koneksi gelap.", reward: { gold: 36, chest: false }, event: "greed" },
    { id: 64, act: 1, name: "The Shadow Broker", threshold: 88200, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 44, chest: true }, event: "bounty" },
    // Chapter 17 — Obsidian Volcano (Act Rule 2)
    { id: 65, act: 2, name: "Lava Slime", threshold: 92000, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 36, chest: false }, event: "blood" },
    { id: 66, act: 2, name: "Basalt Brute", threshold: 96000, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 37, chest: false }, event: "none" },
    { id: 67, act: 2, name: "Magma Channeler", threshold: 100200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 38, chest: false }, event: "curse" },
    { id: 68, act: 2, name: "Volcano Heart", threshold: 105800, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 46, chest: true }, event: "shield" },
    // Chapter 18 — Starfall Ruins (Act Rule 3)
    { id: 69, act: 3, name: "Fallen Starling", threshold: 110200, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 38, chest: false }, event: "haste" },
    { id: 70, act: 3, name: "Meteor Golem", threshold: 114800, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 39, chest: false }, event: "none" },
    { id: 71, act: 3, name: "Void-Touched Knight", threshold: 119600, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 40, chest: false }, event: "blood" },
    { id: 72, act: 3, name: "The Star Eater", threshold: 126200, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 48, chest: true }, event: "bounty" },
    // Chapter 19 — Ivory Sanctum (Act Rule 1)
    { id: 73, act: 1, name: "Sanctum Sentinel", threshold: 131200, boss: false, note: "Patung penjaga hidup.", reward: { gold: 40, chest: false }, event: "none" },
    { id: 74, act: 1, name: "Ivory Priest", threshold: 136600, boss: false, note: "Doa yang membakar.", reward: { gold: 41, chest: false }, event: "greed" },
    { id: 75, act: 1, name: "Radiant Judge", threshold: 142200, boss: false, note: "Vonis cahaya.", reward: { gold: 42, chest: false }, event: "curse" },
    { id: 76, act: 1, name: "The Sanctum Avatar", threshold: 149800, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 50, chest: true }, event: "shield" },
    // Chapter 20 — Abyssal Trench (Act Rule 2)
    { id: 77, act: 2, name: "Trench Lurker", threshold: 155600, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 42, chest: false }, event: "haste" },
    { id: 78, act: 2, name: "Angler Horror", threshold: 161800, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 43, chest: false }, event: "none" },
    { id: 79, act: 2, name: "Pressure Witch", threshold: 168200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 44, chest: false }, event: "blood" },
    { id: 80, act: 2, name: "Leviathan of the Deep", threshold: 177000, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 52, chest: true }, event: "bounty" },
    // Chapter 21 — Gilded Arena (Act Rule 3)
    { id: 81, act: 3, name: "Arena Challenger", threshold: 183600, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 44, chest: false }, event: "none" },
    { id: 82, act: 3, name: "Gilded Gladiator", threshold: 190600, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 45, chest: false }, event: "greed" },
    { id: 83, act: 3, name: "Champion's Echo", threshold: 198000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 46, chest: false }, event: "none" },
    { id: 84, act: 3, name: "The Grand Champion", threshold: 208000, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 54, chest: true }, event: "shield" },
    // Chapter 22 — Twilight Orchard (Act Rule 1)
    { id: 85, act: 1, name: "Rotten Applekin", threshold: 215600, boss: false, note: "Buah busuk mengamuk.", reward: { gold: 46, chest: false }, event: "curse" },
    { id: 86, act: 1, name: "Orchard Wisp", threshold: 223600, boss: false, note: "Cahaya penyesat.", reward: { gold: 47, chest: false }, event: "haste" },
    { id: 87, act: 1, name: "Bark Revenant", threshold: 232000, boss: false, note: "Pohon mati bangkit.", reward: { gold: 48, chest: false }, event: "none" },
    { id: 88, act: 1, name: "The Withered Treant", threshold: 243400, boss: true, note: "Tanpa Critical Victory, turunkan 1 level tiap kombinasi.", reward: { gold: 56, chest: true }, event: "bounty" },
    // Chapter 23 — Phantom Library (Act Rule 2)
    { id: 89, act: 2, name: "Ink Phantom", threshold: 252200, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 48, chest: false }, event: "blood" },
    { id: 90, act: 2, name: "Cursed Tome", threshold: 261400, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 49, chest: false }, event: "none" },
    { id: 91, act: 2, name: "Silent Librarian", threshold: 271000, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 50, chest: false }, event: "greed" },
    { id: 92, act: 2, name: "The Forbidden Author", threshold: 284000, boss: true, note: "Wajah genap tidak memberi ACC.", reward: { gold: 58, chest: true }, event: "shield" },
    // Chapter 24 — Dragon's Throne (Act Rule 3)
    { id: 93, act: 3, name: "Throne Guard Drake", threshold: 294000, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 50, chest: false }, event: "haste" },
    { id: 94, act: 3, name: "Royal Flamecaster", threshold: 304400, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 51, chest: false }, event: "none" },
    { id: 95, act: 3, name: "Ancient Wyrmkin", threshold: 315400, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 52, chest: false }, event: "blood" },
    { id: 96, act: 3, name: "The Dragon Sovereign", threshold: 330200, boss: true, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 60, chest: true }, event: "bounty" },
    // Chapter 25 — Final Gate (Mixed climax)
    { id: 97, act: 1, name: "Gate Sentinel Alpha", threshold: 342000, boss: false, note: "Penjaga gerbang pertama.", reward: { gold: 55, chest: false }, event: "greed" },
    { id: 98, act: 2, name: "Gate Sentinel Beta", threshold: 354400, boss: false, note: "Wajah genap tidak memberi ACC.", reward: { gold: 58, chest: false }, event: "haste" },
    { id: 99, act: 3, name: "Gate Sentinel Omega", threshold: 367400, boss: false, note: "Equipment mati atau bayar 40 emas.", reward: { gold: 62, chest: false }, event: "shield" },
    { id: 100, act: 3, name: "The One-Page Overlord", threshold: 385000, boss: true, note: "Boss final campaign. Semua aturan terasa berat.", reward: { gold: 80, chest: true }, event: "bounty" },
];

const ENDLESS_NAMES = [
    "Void Remnant", "Echo Beast", "Rift Stalker", "Chaos Spawn", "Astral Wraith",
    "Eternal Shade", "Time Fracture", "Star Husk", "Abyss Drifter", "Doom Herald",
];
const ENDLESS_EVENTS = ["none", "greed", "haste", "blood", "curse", "shield", "bounty"];

function getLevelDef(levelNum) {
    const n = Math.max(1, Math.floor(levelNum));
    if (n <= LEVELS.length) return { ...LEVELS[n - 1], levelNum: n, endless: false };
    return generateEndlessLevel(n);
}

function generateEndlessLevel(levelNum) {
    const n = Math.max(101, Math.floor(levelNum));
    const depth = n - 100;
    const cycle = depth - 1;
    const act = (cycle % 3) + 1;
    const boss = n % 4 === 0;
    const base = LEVELS[99].threshold;
    const growth = 1.045 ** depth;
    const bossMult = boss ? 1.18 : 1;
    const threshold = Math.round(base * growth * bossMult / 10) * 10;
    const name = `${ENDLESS_NAMES[cycle % ENDLESS_NAMES.length]} ${depth}${boss ? " — Apex" : ""}`;
    const event = ENDLESS_EVENTS[cycle % ENDLESS_EVENTS.length];
    const reward = { gold: 40 + Math.floor(depth * 0.8) + (boss ? 20 : 0), chest: boss };
    const note = boss
        ? `Endless boss. ${ACT_RULE[act]}`
        : `Endless encounter. ${ACT_RULE[act]}`;
    return { id: n, levelNum: n, act, name, threshold, boss, note, reward, event, endless: true };
}

/* 12 equipment dari Wandering Trader. `fx` dipakai mesin skor. */
const EQUIPMENT = [
    { id: "ancient-ring", name: "Ancient Ring", cost: 15, text: "Efek Equipment Kumulatif menjadi 2x.", fx: "double" },
    { id: "boar-cloak", name: "Boar Cloak", cost: 12, text: "Akhir fight: +2 STR & +1 ACC pada kombinasi.", fx: "cloak" },
    { id: "boar-pauldrons", name: "Boar Pauldrons", cost: 12, text: "Jika kombinasi Pair: +1 Pair level.", fx: "pauldrons" },
    { id: "vulture-headdress", name: "Vulture Headdress", cost: 10, text: "+4 STR per dadu 6 di luar kombinasi.", fx: "headdress" },
    { id: "bear-belt", name: "Bear Belt", cost: 10, text: "+4 STR jika semua dadu kombinasi genap.", fx: "belt" },
    { id: "raven-gloves", name: "Raven Gloves", cost: 8, text: "Tiap kunjungan Scribe: +1 emas saat beli pertama.", fx: "gloves" },
    { id: "vulture-bracers", name: "Vulture Bracers", cost: 8, text: "+1 STR per dadu di luar kombinasi.", fx: "bracers" },
    { id: "tiger-breastplate", name: "Tiger Breastplate", cost: 6, text: "+15 STR jika semua dadu kombinasi ganjil.", fx: "tiger" },
    { id: "serpent-greaves", name: "Serpent Greaves", cost: 6, text: "Dadu 5 boleh dihitung sebagai 6.", fx: "serpent" },
    { id: "boar-boots", name: "Boar Boots", cost: 6, text: "Dengan Full House: +1 Full House level.", fx: "boots" },
    { id: "sylvan-pendant", name: "Sylvan Pendant", cost: 15, text: "+10 ACC jika ≥3 wajah bernilai >5.", fx: "pendant" },
    { id: "wolf-totem", name: "Wolf Totem", cost: 7, text: "+5 emas setiap kali menang fight.", fx: "totem" },
];

/* 12 potion/efek dari Apothecary. Semua dipakai saat fight, sekali pakai. */
const POTIONS = [
    { id: "amplified-vial", name: "Amplified Vial", cost: 9, text: "+1 STR pada semua wajah (permanen).", fx: { faceAll: { str: 1 } } },
    { id: "radiant-brew", name: "Radiant Brew", cost: 6, text: "+2 STR & +2 ACC pada 2 kombinasi terendah.", fx: { lowestCombos: 2, str: 2, acc: 2 } },
    { id: "cloudy-mixture", name: "Cloudy Mixture", cost: 3, text: "Lempar 1 dadu, tambahkan ke ACC fight ini.", fx: { rollAcc: 1 } },
    { id: "superior-philter", name: "Superior Philter", cost: 7, text: "Lempar 2 dadu, dapat emas = totalnya.", fx: { rollGold: 2 } },
    { id: "potent-potion", name: "Potent Potion", cost: 8, text: "+3 STR pada wajah 2, 4, dan 6 (permanen).", fx: { faceEven: { str: 3 } } },
    { id: "fleeting-elixir", name: "Fleeting Elixir", cost: 1, text: "+3 reroll pada fight berikutnya.", fx: { rerolls: 3 } },
    { id: "ancient-fragment", name: "Ancient Fragment", cost: 6, text: "Sisa reroll memberi +10 emas (biasanya +5).", fx: { rerollGold: 10 } },
    { id: "forbidden-enchantment", name: "Forbidden Enchantment", cost: 13, text: "Tiap nilai yang tidak muncul dapat +1 di wajahnya.", fx: { absentFaces: 1 } },
    { id: "ultimate-scroll", name: "Ultimate Scroll", cost: 16, text: "Skor fight ini x2.", fx: { scoreMult: 2 } },
    { id: "forgotten-vellum", name: "Forgotten Vellum", cost: 5, text: "+1 reroll sekarang & +8 emas.", fx: { rerolls: 1, gold: 8 } },
    { id: "primordial-roll", name: "Primordial Roll", cost: 15, text: "Lempar ulang kelima dadu sekali lagi (gratis).", fx: { freeRoll: true } },
    { id: "occult-seal", name: "Occult Seal", cost: 11, text: "+1 STR & +1 ACC pada semua kombinasi (permanen).", fx: { comboAll: { str: 1, acc: 1 } } },
];

/* Legacy 12-fight data replaced by 100 handcrafted LEVELS + endless generator. */

const CHESTS = [
    { id: "swift", name: "Boots of Haste", text: "+1 reroll di semua fight.", fx: { reroll: 1 } },
    { id: "coinpurse", name: "Deep Purse", text: "+5 emas setiap kemenangan.", fx: { winGold: 5 } },
    { id: "iron", name: "Iron Dice", text: "+1 STR di semua wajah.", fx: { faceStr: 1 } },
    { id: "glass", name: "Glass Dice", text: "+1 ACC di semua wajah.", fx: { faceAcc: 1 } },
    { id: "tome", name: "Torn Tome", text: "+1 STR & +1 ACC di semua kombinasi.", fx: { combo: 1 } },
    { id: "lucky", name: "Lucky Coin", text: "+1 emas di semua wajah.", fx: { faceGold: 1 } },
    { id: "focus", name: "Hunter's Focus", text: "+8% pada skor kombinasi.", fx: { mult: 0.08 } },
];

// ACT_RULE defined in Level Campaign section above.

/* ===================================================================== */
/* Util & logika murni                                                    */
/* ===================================================================== */

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const rnd = (n) => 1 + Math.floor(Math.random() * n);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function freshFaces() {
    return FACE_BASE.map((v) => (v ? { ...v } : null));
}
function freshCombos() {
    return COMBOS.map((c) => ({ ...c.bonus }));
}

/* kombinasi terbaik dari dadu yang dipilih; index sesuai COMBOS, atau -1 */
function comboOf(values) {
    if (values.length < 2) return -1;
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (const v of values) if (v >= 1 && v <= 6) c[v]++;
    const groups = c.filter(Boolean).sort((a, b) => b - a);
    if (groups[0] === 5) return 6;
    if (groups[0] === 4) return 5;
    if (groups[0] === 3 && groups[1] === 2) return 4;
    if (groups.length === 5) return 3;
    if (groups[0] === 3) return 2;
    if (groups[0] === 2 && groups[1] === 2) return 1;
    if (groups[0] === 2) return 0;
    return -1;
}

const hasChest = (s, id) => s.chests.includes(id);

function chestFx(s, key) {
    let v = 0;
    for (const id of s.chests) {
        const c = CHESTS.find((x) => x.id === id);
        if (c && c.fx[key] !== undefined) v += c.fx[key];
    }
    return v;
}

/* hitung skor dari dadu yang dipilih (index ke state.dice) */
function compute(state, chosen) {
    const equipOn = !state.equipDisabled;
    const has = (id) => equipOn && state.equipment.includes(id);
    let values = chosen.map((i) => {
        let v = state.dice[i].v;
        if (has("serpent-greaves") && v === 5) v = 6;
        return v;
    });
    const outside = state.dice.map((d, i) => ({ d, i })).filter((o) => !chosen.includes(o.i));
    const combo = comboOf(values);
    const cb = combo >= 0 ? { ...state.combos[combo] } : { str: 0, acc: 0, gold: 0 };

    let str = 0, acc = 0, gold = 0;
    for (const v of values) {
        const f = state.faces[v];
        str += f.str + chestFx(state, "faceStr") + (state.heroData.perk.str || 0);
        if (state.temp && state.temp.event === "blood" && v % 2 === 1) str += 1;
        acc += (state.act === 2 && v % 2 === 0) ? 0 : f.acc + chestFx(state, "faceAcc") + (state.heroData.perk.acc || 0);
        const goldFace = (state.temp && state.temp.event === "curse" && v === 1) ? 0 : f.gold;
        gold += goldFace + chestFx(state, "faceGold");
    }

    if (combo >= 0) {
        str += cb.str + chestFx(state, "combo");
        acc += cb.acc + chestFx(state, "combo");
        gold += cb.gold;
    }
    if (state.temp && state.temp.rollAcc) acc += state.temp.rollAcc;
    if (has("boar-cloak")) { str += 2; acc += 1; }
    if (has("boar-pauldrons") && combo === 0) str += 2;
    if (has("boar-boots") && combo === 4) { str += 10; acc += 10; }
    if (has("vulture-headdress")) {
        for (const o of outside) if (o.d.v === 6) str += 4;
    }
    if (has("vulture-bracers")) str += outside.length;
    if (has("tiger-breastplate") && values.length && values.every((v) => v % 2 === 1)) str += 15;
    if (has("bear-belt") && values.length && values.every((v) => v % 2 === 0)) str += 4;
    if (has("sylvan-pendant")) {
        const strong = state.faces.slice(1).filter((f) => f.str + f.acc > 5).length;
        if (strong >= 3) acc += 10;
    }
    const mult = 1 + chestFx(state, "mult") + (state.temp.scoreMult ? state.temp.scoreMult - 1 : 0);
    if (has("ancient-ring")) { str = Math.round(str * 1.1); acc = Math.round(acc * 1.1); }
    str = Math.max(1, str);
    acc = Math.max(1, acc);
    const score = Math.round(str * acc * mult);
    return { combo, str, acc, gold, score, values };
}

/* ===================================================================== */
/* Modul                                                                  */
/* ===================================================================== */

const GAME_CSS = `
.opq{min-width:0;color:var(--gui-ink)}
.opq [hidden]{display:none!important}
.opq.game-fill>.opq-board[data-board]{position:relative;display:flex;flex:1 1 auto;min-width:0;min-height:0;width:100%;padding:clamp(10px,1.8vh,16px);border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);overflow:hidden}
.opq.game-fill>.opq-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.opq .gui-board-top{z-index:3}
.opq .gui-ov{z-index:4}
.opq .opq-content{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0;width:100%;padding-top:84px;overflow:auto;scrollbar-width:thin}
.opq .opq-inner{display:flex;flex-direction:column;gap:10px;width:100%;max-width:980px;margin:0 auto;min-width:0}
.opq h3{margin:0;font:800 13px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;text-transform:uppercase;color:var(--gui-ink)}
.opq p{margin:0}
.opq .opq-note{font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);overflow-wrap:anywhere}
.opq .opq-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;width:100%}
.opq .opq-card{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface)}
.opq .opq-card b,.opq .opq-item b{font:700 13px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.opq .opq-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.opq .opq-enemy{padding:12px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface)}
.opq .opq-big{font:800 clamp(20px,3vw,28px)/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.opq .opq-warn{padding:8px 10px;border:1px solid color-mix(in srgb,var(--gui-amber) 45%,var(--gui-line));border-radius:8px;background:color-mix(in srgb,var(--gui-amber) 12%,var(--gui-surface));font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.opq .opq-dice{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.opq .opq-die{width:58px;height:58px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:4px;padding:8px;border:2px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);cursor:pointer;user-select:none;touch-action:manipulation;transition:border-color .15s,transform .15s,box-shadow .15s}
.opq .opq-die:hover{border-color:var(--gui-accent);transform:translateY(-1px)}
.opq .opq-die.used{border-color:var(--gui-accent);box-shadow:0 0 0 2px var(--gui-accent-soft);background:color-mix(in srgb,var(--gui-accent) 10%,var(--gui-surface))}
.opq .opq-die.held{border-style:dashed;border-color:var(--gui-amber);background:color-mix(in srgb,var(--gui-amber) 10%,var(--gui-surface))}
.opq .opq-die.assigned{opacity:.45;cursor:default;transform:none}
.opq .opq-die .pip{width:8px;height:8px;border-radius:50%;background:var(--gui-ink);justify-self:center;align-self:center}
.opq .opq-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;min-height:38px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.opq .opq-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent)}
.opq .opq-btn:disabled{opacity:.45;cursor:not-allowed}
.opq .opq-btn.go{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.opq .opq-btn.go:hover:not(:disabled){color:var(--gui-on-primary);opacity:.92}
.opq .opq-btn.ghost{background:transparent}
.opq .opq-btn.small{min-height:32px;padding:6px 10px;font-size:10px}
.opq .opq-win,.opq .opq-lose{padding:12px;border-radius:10px;font:700 12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.opq .opq-win{border:1px solid color-mix(in srgb,var(--gui-green) 45%,var(--gui-line));background:color-mix(in srgb,var(--gui-green) 12%,var(--gui-surface));color:var(--gui-ink)}
.opq .opq-lose{border:1px solid color-mix(in srgb,var(--gui-red) 45%,var(--gui-line));background:color-mix(in srgb,var(--gui-red) 10%,var(--gui-surface));color:var(--gui-ink)}
.opq .opq-tabs{display:flex;gap:8px;flex-wrap:wrap}
.opq .opq-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;width:100%}
.opq .opq-item{display:flex;flex-direction:column;gap:6px;min-width:0;padding:10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.opq .opq-item.owned{border-color:color-mix(in srgb,var(--gui-green) 45%,var(--gui-line));background:color-mix(in srgb,var(--gui-green) 8%,var(--gui-surface))}
.opq .opq-log{max-height:140px;overflow:auto;padding:10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.opq .opq-log>div+div{margin-top:4px;padding-top:4px;border-top:1px dashed var(--gui-line)}
@media (max-width:640px){.opq .opq-die{width:52px;height:52px;padding:7px}.opq .opq-grid,.opq .opq-list{grid-template-columns:1fr}.opq .opq-big{font-size:22px}}
@media (prefers-reduced-motion:reduce){.opq *{animation:none!important;transition-duration:.01ms!important}}
`;

export function mount(root, context = {}) {
    const { mode = "ai", onExit = () => {} } = context;
    let state = null;
    let best = 0;
    function clearLegacyProgress() {
        try { LEGACY_KEYS.forEach((k) => { if (k !== META.bestKey) localStorage.removeItem(k); }); } catch (_) { /* ignore */ }
    }
    function saveProgress() {
        if (!state) return;
        try {
            const payload = {
                v: LEVEL_SCHEMA_VERSION,
                levelNum: state.levelNum,
                heroId: state.heroId,
                gold: state.gold,
                faces: state.faces,
                combos: state.combos,
                equipment: state.equipment,
                potions: state.potions,
                chests: state.chests,
                rerollExtra: state.rerollExtra,
                cleared: state.cleared,
                lastScore: state.lastScore,
                phase: state.phase === "end" ? "end" : "fight",
                log: state.log.slice(0, 20),
                won: !!state.won,
            };
            localStorage.setItem(PROGRESS_KEY, JSON.stringify(payload));
        } catch (_) { /* ignore */ }
    }
    function clearProgress() {
        try { localStorage.removeItem(PROGRESS_KEY); } catch (_) { /* ignore */ }
    }
    function loadProgress() {
        try {
            const raw = localStorage.getItem(PROGRESS_KEY);
            if (!raw) return null;
            const p = JSON.parse(raw);
            if (!p || p.v !== LEVEL_SCHEMA_VERSION || !Number.isFinite(p.levelNum)) return null;
            return p;
        } catch (_) { return null; }
    }
    clearLegacyProgress();
    try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (_) { /* ignore */ }

    /* Shell state — game rules in this module remain turn-based and untouched. */
    let paused = false;
    let helpOpen = true; // show How to play on game entry
    let cheatsOpen = false;
    /* No live timers exist, but pause/resume shifts every time anchor consistently. */
    let clockShift = 0, perfShift = 0, pauseAt = 0, perfPauseAt = 0;
    const shiftedNow = () => Date.now() - clockShift;
    const shiftedPerf = () => performance.now() - perfShift;
    void shiftedPerf;

    const ui = createGameShell(root, {
      prefix: "opq",
      category: context.category || META.category,
      hud: {
        values: { act: "—", hero: "—", score: 0, gold: 0 },
      },
      info: [
        { raw: '<span class="gui-chip"><i class="gui-dot on"></i><b data-hud="phase">Setup</b></span>' },
        { raw: '<span class="gui-chip">LEVEL <b data-hud="fight">—</b></span>' },
        { raw: '<span class="gui-chip">ROLLS <b data-hud="rolls">—</b></span>' },
        { raw: '<span class="gui-chip" data-hud="bestwrap">BEST <b data-hud="best">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="endwrap" hidden>ENDLESS <b data-hud="endless">101+</b></span>' },
      ],
      controls: [
        { label: "Roll", icon: "sparkles", attrs: ' data-act="roll" data-rollbtn title="Roll dice (Space)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          return { content: mk("div", { class: "opq-content", "data-content": "" }, board) };
        },
      },
      overlays: {
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          cardActions: [
            { key: "cheatact", value: "gold", label: "+100 gold" },
            { key: "cheatact", value: "reroll", label: "+5 rerolls" },
            { key: "cheatact", value: "combos", label: "+20 STR & ACC on all combos" },
            { key: "cheatact", value: "win", label: "Win current fight" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Click dice to include them in your combo; right-click / Shift-click to hold them for rerolls.",
              '<span class="gui-kbd">Space</span> roll · <span class="gui-kbd">Enter</span> attack / advance.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap dice to pick your combo, tap again to remove. Use the Roll button above the board for rerolls.",
            ] },
            { title: "Rules", items: [
              "Roll 5 dice, pick at least 2, then multiply STR × ACC. Beat the enemy threshold to win.",
              "Win at 2× the threshold for a Critical Victory and a free chest.",
              "Leftover rerolls become gold. At the merchant, assign dice to upgrade faces, combos, equipment and potions.",
              "Clear 100 handcrafted campaign levels. Level 101+ continues as endless generated encounters.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });
    ensureGameStyle(META.id, GAME_CSS);

    const $ = (sel) => root.querySelector(sel);
    const contentEl = $("[data-content]");
    /* Small adapter keeps every screen centered without touching the render functions. */
    const elContent = {
        set innerHTML(html) { contentEl.innerHTML = html ? `<div class="opq-inner">${html}</div>` : ""; },
        get innerHTML() { return contentEl.innerHTML; },
    };
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");
    const rollBtn = $("[data-rollbtn]");
    const ov = {
        pause: $('[data-ov="pause"]'),
        cheats: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const hud = {
        phase: $('[data-hud="phase"]'), hero: $('[data-hud="hero"]'),
        act: $('[data-hud="act"]'), fight: $('[data-hud="fight"]'), rolls: $('[data-hud="rolls"]'),
        gold: $('[data-hud="gold"]'), score: $('[data-hud="score"]'), best: $('[data-hud="best"]'),
        endless: $('[data-hud="endless"]'), endwrap: $('[data-hud="endwrap"]'),
    };

    function saveBest() {
        if (state && state.lastScore > best) {
            best = state.lastScore;
            try { localStorage.setItem(META.bestKey, String(best)); } catch (_) { /* ignore */ }
        }
    }

    function log(msg) {
        state.log.unshift(msg);
        if (state.log.length > 40) state.log.length = 40;
    }

    function newGame(heroId, opts = {}) {
        const carry = opts.carry || null;
        const resume = opts.resume || null;
        const hero = HEROES.find((h) => h.id === heroId) || HEROES[0];
        state = {
            heroId: hero.id,
            heroData: hero,
            gold: resume ? resume.gold : (hero.perk.gold || 0) + (carry ? carry.gold : 0),
            levelNum: resume ? resume.levelNum : (carry ? carry.levelNum : 1),
            faces: resume ? resume.faces : (carry ? carry.faces : freshFaces()),
            combos: resume ? resume.combos : (carry ? carry.combos : freshCombos()),
            equipment: resume ? [...resume.equipment] : (carry ? [...carry.equipment] : []),
            potions: resume ? { ...resume.potions } : (carry ? { ...carry.potions } : {}),
            chests: resume ? [...resume.chests] : (carry ? [...carry.chests] : []),
            rerollExtra: resume ? resume.rerollExtra : ((hero.perk.reroll || 0) + (carry ? carry.rerollExtra : 0)),
            phase: "fight",
            dice: [], rollsLeft: 0, chosen: [], held: [],
            shopDice: [], shopAssign: [], shopTab: "scribe",
            equipDisabled: false,
            log: resume && Array.isArray(resume.log) ? resume.log.slice(0, 20) : [],
            lastScore: resume ? (resume.lastScore || 0) : 0,
            result: null,
            cleared: resume ? (resume.cleared || 0) : (carry ? (carry.cleared || 0) : 0),
            won: false,
            campaignComplete: resume ? !!resume.campaignComplete : false,
        };
        if (resume && resume.phase === "end") { finishRun(!!resume.won, true); return; }
        startFight(!resume);
    }

    function enemyNow() {
        if (!state) return null;
        const e = getLevelDef(state.levelNum);
        if (e.event === "shield") return { ...e, threshold: Math.round(e.threshold * 1.1) };
        return e;
    }

    function eventForLevel(e) {
        return EVENT_DEFS[e.event] || EVENT_DEFS.none;
    }

    function startFight(freshLog = false) {
        const e = enemyNow();
        if (!e) { finishRun(true); return; }
        state.phase = "fight";
        state.act = e.act;
        state.dice = Array.from({ length: 5 }, () => ({ v: rnd(6) }));
        state.held = [false, false, false, false, false];
        state.chosen = [0, 1, 2, 3, 4];
        const ev = eventForLevel(e);
        state.rollsLeft = 2 + state.rerollExtra + chestFx(state, "reroll") + (e.event === "haste" ? 1 : 0);
        state.temp = { scoreMult: 0, rollAcc: 0, rollGold: 0, freeRoll: 0, rerollGold: 0, event: e.event || "none" };
        state.equipDisabled = e.act === 3;
        state.result = null;
        if (freshLog) log(`Level ${e.levelNum}${e.endless ? " [Endless]" : "/100"} — ${e.name} (threshold ${e.threshold}).`);
        if (ev && e.event !== "none") log(`Event: ${ev.name} — ${ev.note}`);
        saveProgress();
    }

    function rollDice(all = false) {
        if (state.rollsLeft <= 0 && !all) return;
        if (!all) state.rollsLeft--;
        state.dice.forEach((d, i) => { if (all || !state.held[i]) d.v = rnd(6); });
        state.result = null;
        render();
    }

    function usePotion(id) {
        if (!state.potions[id]) return;
        const p = POTIONS.find((x) => x.id === id);
        if (!p) return;
        state.potions[id]--;
        if (!state.potions[id]) delete state.potions[id];
        const fx = p.fx;
        if (fx.faceAll) for (let v = 1; v <= 6; v++) for (const k in fx.faceAll) state.faces[v][k] += fx.faceAll[k];
        if (fx.faceEven) for (const v of [2, 4, 6]) for (const k in fx.faceEven) state.faces[v][k] += fx.faceEven[k];
        if (fx.comboAll) for (const c of state.combos) for (const k in fx.comboAll) c[k] += fx.comboAll[k];
        if (fx.lowestCombos) {
            const sorted = state.combos.map((c, i) => ({ c, i })).sort((a, b) => (a.c.str + a.c.acc) - (b.c.str + b.c.acc));
            for (let n = 0; n < fx.lowestCombos; n++) { sorted[n].c.str += fx.str; sorted[n].c.acc += fx.acc; }
        }
        if (fx.rerolls) state.rollsLeft += fx.rerolls;
        if (fx.gold) state.gold += fx.gold;
        if (fx.scoreMult) state.temp.scoreMult = fx.scoreMult;
        if (fx.rerollGold) state.temp.rerollGold = fx.rerollGold;
        if (fx.absentFaces) {
            const seen = new Set(state.dice.map((d) => d.v));
            for (let v = 1; v <= 6; v++) if (!seen.has(v)) state.faces[v].str += fx.absentFaces;
        }
        if (fx.rollAcc) { const r = rnd(6); state.temp.rollAcc += r; log(`${p.name}: dadu ${r} → +${r} ACC.`); }
        if (fx.rollGold) { const r = rnd(6) + rnd(6); state.temp.rollGold += r; log(`${p.name}: dadu ${r} → +${r} emas.`); }
        if (fx.freeRoll) { state.temp.freeRoll++; rollDice(true); return; }
        log(`Pakai ${p.name}.`);
        render();
    }

    function attack() {
        const e = enemyNow();
        if (!e) return;
        if (!state.chosen.length) { log("Pilih minimal 2 dadu untuk kombinasi."); render(); return; }
        const r = compute(state, state.chosen);
        const score = r.score;
        state.lastScore = score;
        saveBest();
        const win = score > e.threshold;
        const critical = win && score >= e.threshold * 2;
        let goldGain = r.gold + state.temp.rollGold + (win ? state.rollsLeft * (state.temp.rerollGold || 5) : 0);
        if (win) goldGain += chestFx(state, "winGold") + (state.equipment.includes("wolf-totem") && !state.equipDisabled ? 5 : 0);
        if (win && e.event === "greed") goldGain += 5;
        if (critical && e.event === "bounty") goldGain += 15;
        if (e.reward && win) goldGain += (e.reward.gold || 0);
        state.gold += goldGain;

        if (win) {
            state.result = { win, critical, score, threshold: e.threshold, gold: goldGain, combo: r.combo, str: r.str, acc: r.acc, levelNum: e.levelNum };
            log(`${critical ? "CRITICAL VICTORY" : "Victory"}! ${score} > ${e.threshold}. +${goldGain} emas.`);
            if (e.act === 1 && !critical) {
                for (const c of state.combos) { c.str = Math.max(0, c.str - 1); c.acc = Math.max(0, c.acc - 1); }
                log("Act Rule 1: tanpa Critical Victory, semua kombinasi turun 1 level.");
            }
            if (critical) grantChest();
            if (critical && e.event === "shield") grantChest();
            state.cleared = Math.max(state.cleared, e.levelNum);
            if (e.levelNum === 100) state.campaignComplete = true;
            openShop(critical, e.boss);
            saveProgress();
        } else {
            const consolation = Math.floor(r.gold / 2);
            state.gold += consolation;
            state.result = { win, critical: false, score, threshold: e.threshold, gold: consolation, combo: r.combo, str: r.str, acc: r.acc, levelNum: e.levelNum };
            log(`Kalah. ${score} ≤ ${e.threshold}. +${consolation} emas konsolasi.`);
            if (e.boss) { finishRun(false); return; }
            saveProgress();
        }
    }

    function grantChest() {
        const pool = CHESTS.filter((c) => !state.chests.includes(c.id));
        if (!pool.length) { state.gold += 30; log("Semua chest sudah didapat → +30 emas."); return; }
        const c = pool[Math.floor(Math.random() * pool.length)];
        state.chests.push(c.id);
        if (c.fx.reroll) state.rerollExtra += c.fx.reroll;
        log(`Chest: ${c.name} — ${c.text}`);
    }

    function openShop(critical, boss) {
        state.phase = "shop";
        state.shopDice = Array.from({ length: 3 + (critical ? 1 : 0) + (boss ? 1 : 0) }, () => rnd(6));
        state.shopAssign = state.shopDice.map(() => null);
        state.shopTab = "scribe";
        state.boughtFirst = false;
        log(`Merchant: ${state.shopDice.length} dadu belanja. Tempel ke slot untuk membeli.`);
        saveProgress();
    }

    function nextFight() {
        saveBest();
        state.levelNum++;
        startFight(true);
        render();
    }

    function finishRun(won = true, silent = false) {
        saveBest();
        state.phase = "end";
        state.won = won;
        if (!silent) log(won ? "Campaign selesai! Kamu bisa lanjut ke Endless 101+." : "Quest berakhir — boss mengalahkanmu.");
        clearProgress();
    }

    function assignDie(i, target) {
        if (state.shopAssign[i]) return false;
        state.shopAssign[i] = target;
        return true;
    }

    function freeDiceOfValue(v, count = 1) {
        const idx = [];
        for (let i = 0; i < state.shopDice.length; i++) {
            if (!state.shopAssign[i] && (v === 0 || state.shopDice[i] === v)) idx.push(i);
            if (idx.length === count) break;
        }
        return idx.length === count ? idx : null;
    }

    function costWithGloves(cost) {
        if (state.equipment.includes("raven-gloves") && !state.boughtFirst) { state.boughtFirst = true; return Math.max(0, cost - 1); }
        return cost;
    }

    function buyFace(v) {
        const idx = freeDiceOfValue(v);
        const base = 5 + v * 3;
        if (!idx || state.gold < base) { log("Gagal: butuh dadu yang cocok & emas cukup."); render(); return; }
        const cost = costWithGloves(base);
        state.shopAssign[idx[0]] = `face${v}`;
        state.gold -= cost;
        state.faces[v].str += 3; state.faces[v].acc += 3; state.faces[v].gold += 1;
        log(`Scribe: wajah ${v} ditingkatkan (−${cost} emas).`);
        render();
    }

    function buyCombo(i) {
        const c = COMBOS[i];
        const idx = freeDiceOfValue(i === 6 ? 0 : i + 1, c.dice);
        const base = 8 + i * 6;
        if (!idx || state.gold < base) { log("Gagal: butuh dadu yang cocok & emas cukup."); render(); return; }
        const cost = costWithGloves(base);
        idx.forEach((n) => { state.shopAssign[n] = `combo${i}`; });
        state.gold -= cost;
        state.combos[i].str += 4; state.combos[i].acc += 4; state.combos[i].gold += 1;
        log(`Apothecary: ${c.name} ditingkatkan (−${cost} emas).`);
        render();
    }

    function buyEquipment(id) {
        const it = EQUIPMENT.find((x) => x.id === id);
        if (!it || state.equipment.includes(id)) return;
        const idx = freeDiceOfValue(0, 2);
        if (!idx || state.gold < it.cost) { log("Gagal: butuh 2 dadu & emas cukup."); render(); return; }
        const cost = costWithGloves(it.cost);
        idx.forEach((n) => { state.shopAssign[n] = `equip:${id}`; });
        state.gold -= cost;
        state.equipment.push(id);
        log(`Trader: ${it.name} dibeli (−${cost} emas).`);
        render();
    }

    function buyPotion(id) {
        const it = POTIONS.find((x) => x.id === id);
        if (!it) return;
        const idx = freeDiceOfValue(0);
        if (!idx || state.gold < it.cost) { log("Gagal: butuh 1 dadu & emas cukup."); render(); return; }
        const cost = costWithGloves(it.cost);
        state.shopAssign[idx[0]] = `potion:${id}`;
        state.gold -= cost;
        state.potions[id] = (state.potions[id] || 0) + 1;
        log(`Apothecary: ${it.name} dibeli (−${cost} emas).`);
        render();
    }

    /* ---------------- render ---------------- */

    /* Update a kit button label/icon without touching its icon markup. */
    function setHudButton(button, { label, icon, active } = {}) {
        if (!button) return;
        if (label !== undefined) {
            const span = button.querySelector(".gui-btn-label");
            if (span) span.textContent = label;
            button.setAttribute("aria-label", label);
        }
        if (icon) {
            const svg = button.querySelector("svg");
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) button.classList.toggle("on", active);
    }

    /* Overlays suppress each other; HUD labels are updated without replacing icons. */
    function syncUI() {
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        setHudButton(pauseBtn, { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        setHudButton(cheatsBtn, { label: cheatsOpen ? "Close cheats" : "Cheats", active: cheatsOpen });
        rollBtn.disabled = !state || state.phase !== "fight" || state.rollsLeft <= 0 || paused || helpOpen || cheatsOpen;
        setHudButton(rollBtn, { label: state && state.phase === "fight" ? `Roll (${state.rollsLeft})` : "Roll" });
    }

    function renderStats() {
        const e = enemyNow();
        hud.phase.textContent = !state ? "Setup" : ({ fight: "Fight", shop: "Merchant", end: "Run over" }[state.phase] || state.phase);
        hud.hero.textContent = state ? state.heroData.name : "—";
        hud.act.textContent = state ? (e && e.act ? e.act : "—") : "—";
        hud.fight.textContent = state ? (state.levelNum > 100 ? `${state.levelNum} (Endless)` : `${state.levelNum}/100`) : "—";
        hud.rolls.textContent = state && state.phase === "fight" ? state.rollsLeft : "—";
        hud.gold.textContent = state ? state.gold : 0;
        hud.score.textContent = state ? state.lastScore : 0;
        hud.best.textContent = best;
        hud.endless.textContent = state && state.levelNum > 100 ? `101+` : "—";
        hud.endwrap.hidden = !state || state.levelNum <= 100;
    }

    function dieHTML(v, cls = "") {
        const P = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
        let pips = "";
        for (let i = 0; i < 9; i++) pips += `<span class="pip" style="${P[v] && P[v].includes(i) ? "" : "visibility:hidden"}"></span>`;
        return `<div class="opq-die${cls ? " " + cls : ""}"${cls && cls.includes("assigned") ? ' aria-disabled="true"' : ""}>${pips}</div>`;
    }

    function renderSetup() {
        elContent.innerHTML = `<h3>Pilih pahlawan</h3>
            <div class="opq-grid">${HEROES.map((h) => `<div class="opq-card"><b>${esc(h.name)}</b><p class="opq-note">${esc(h.desc)}</p><button class="opq-btn go small" data-act="start" data-hero="${h.id}">Mulai</button></div>`).join("")}</div>`;
    }

    function renderFight() {
        const e = enemyNow();
        const r = compute(state, state.chosen);
        const comboName = r.combo >= 0 ? COMBOS[r.combo].name : "—";
        const ev = eventForLevel(e);
        const resultHTML = state.result ? `<div class="${state.result.win ? "opq-win" : "opq-lose"}" style="margin:10px 0">
            ${state.result.win ? (state.result.critical ? "★ CRITICAL VICTORY" : "✔ VICTORY") : "✖ DEFEAT"} — skor ${state.result.score} vs ${state.result.threshold} · +${state.result.gold} emas
            ${state.result.win ? '<button class="opq-btn go" data-act="next">Lanjut →</button>' : (e.boss ? '<button class="opq-btn" data-act="restart">Main lagi</button>' : '<button class="opq-btn go" data-act="retry">Coba lagi</button>')}
        </div>` : "";
        elContent.innerHTML = `
            <div class="opq-row opq-enemy"><div><b>Lv ${e.levelNum}${e.endless ? "+" : ""} · ${esc(e.name)}</b> ${e.boss ? "· BOSS" : "· minion"}<div class="opq-note">${esc(e.note)}${e.event && e.event !== "none" ? ` · Event: ${esc(ev.name)}` : ""}</div></div>
                <div style="margin-left:auto"><span class="opq-note">Threshold</span><div class="opq-big">${e.threshold}</div></div></div>
            ${e.act === 1 ? `<div class="opq-warn">Act Rule 1: ${esc(ACT_RULE[1])}</div>` : ""}
            ${e.act === 2 ? `<div class="opq-warn">Act Rule 2: ${esc(ACT_RULE[2])}</div>` : ""}
            ${e.act === 3 ? `<div class="opq-warn">Act Rule 3: ${esc(ACT_RULE[3])} equipment ${state.equipDisabled ? "MATI fight ini" : "aktif"}. ${state.equipDisabled ? '<button class="opq-btn small" data-act="pay">Bayar 40 emas</button>' : ""}</div>` : ""}
            <h3 style="margin-top:10px">Dadu (klik: pakai / tahan)</h3>
            <div class="opq-dice">${state.dice.map((d, i) => dieHTML(d.v, [state.chosen.includes(i) ? "used" : "", state.held[i] ? "held" : ""].filter(Boolean).join(" "))).join("")}</div>
            <div class="opq-row">
                <span class="opq-note">Klik dadu = pilih untuk kombinasi · klik kanan = tahan untuk reroll · tombol Roll di HUD untuk lempar ulang.</span>
            </div>
            <div class="opq-grid" style="margin-top:10px">
                <div class="opq-card"><h3>Kombinasi</h3><div class="opq-big">${esc(comboName)}</div><div class="opq-note">${r.combo >= 0 ? COMBOS[r.combo].need : "pilih minimal 2 dadu"}</div></div>
                <div class="opq-card"><h3>Skor</h3><div class="opq-big">${r.str} <span style="font-size:1rem">× ${r.acc}</span></div><div class="opq-note">STR × ACC = <b>${r.score}</b> · +${r.gold} 🪙</div></div>
                <div class="opq-card"><h3>Potion</h3><div class="opq-row">${Object.keys(state.potions).length ? Object.entries(state.potions).map(([id, n]) => { const p = POTIONS.find((x) => x.id === id); return `<button class="opq-btn small" data-act="potion" data-id="${id}">${esc(p.name)} ×${n}</button>`; }).join("") : '<span class="opq-note">Tidak ada potion.</span>'}</div></div>
            </div>
            ${resultHTML}
            ${state.result ? "" : '<div style="margin-top:12px"><button class="opq-btn go" data-act="attack">Serang!</button></div>'}
            ${state.chests.length ? `<div class="opq-note" style="margin-top:8px">Chest: ${state.chests.map((id) => esc(CHESTS.find((c) => c.id === id).name)).join(", ")}</div>` : ""}
            <div class="opq-log">${state.log.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`;
    }

    function renderShop() {
        const diceHTML = state.shopDice.map((v, i) => dieHTML(v, state.shopAssign[i] ? "assigned" : "")).join("");
        let body = "";
        if (state.shopTab === "scribe") {
            body = `<p class="opq-note">Tempel dadu dengan nilai yang sama ke wajah itu. +3 STR, +3 ACC, +1 emas per upgrade.</p>
                <div class="opq-list">${[1, 2, 3, 4, 5, 6].map((v) => `<div class="opq-item"><b>Wajah ${v}</b>${ICON.str}${state.faces[v].str} · ${ICON.acc}${state.faces[v].acc} · ${ICON.gold}${state.faces[v].gold}<br><button class="opq-btn small" data-act="buy-face" data-v="${v}">Upgrade (${5 + v * 3} 🪙)</button></div>`).join("")}</div>`;
        } else if (state.shopTab === "apothecary") {
            body = `<p class="opq-note">Tempel dadu bernilai 1–6 ke kombinasi 1–6. Five of a Kind butuh 2 dadu bebas.</p>
                <div class="opq-list">${COMBOS.map((c, i) => `<div class="opq-item"><b>${esc(c.name)}</b>${c.need}<br>${ICON.str}${state.combos[i].str} · ${ICON.acc}${state.combos[i].acc}<br><button class="opq-btn small" data-act="buy-combo" data-i="${i}">Upgrade (${8 + i * 6} 🪙)</button></div>`).join("")}</div>
                <h3 style="margin-top:12px">Potion</h3>
                <div class="opq-list">${POTIONS.map((p) => `<div class="opq-item"><b>${esc(p.name)}</b>${esc(p.text)}<br><button class="opq-btn small" data-act="buy-potion" data-id="${p.id}" ${state.gold < p.cost ? "disabled" : ""}>Beli (${p.cost} 🪙)</button></div>`).join("")}</div>`;
        } else {
            body = `<p class="opq-note">Butuh 2 dadu bebas untuk membeli equipment. Efek langsung aktif.</p>
                <div class="opq-list">${EQUIPMENT.map((it) => `<div class="opq-item ${state.equipment.includes(it.id) ? "owned" : ""}"><b>${esc(it.name)}</b>${esc(it.text)}<br><button class="opq-btn small" data-act="buy-equip" data-id="${it.id}" ${state.equipment.includes(it.id) || state.gold < it.cost ? "disabled" : ""}>${state.equipment.includes(it.id) ? "Dimiliki" : `Beli (${it.cost} 🪙)`}</button></div>`).join("")}</div>`;
        }
        elContent.innerHTML = `<h3>Merchant — ${state.gold} 🪙</h3>
            <div class="opq-dice">${diceHTML}</div>
            <div class="opq-tabs">
                <button class="opq-btn small ${state.shopTab === "scribe" ? "go" : "ghost"}" data-act="tab" data-tab="scribe">Faceless Scribe</button>
                <button class="opq-btn small ${state.shopTab === "apothecary" ? "go" : "ghost"}" data-act="tab" data-tab="apothecary">Apothecary</button>
                <button class="opq-btn small ${state.shopTab === "trader" ? "go" : "ghost"}" data-act="tab" data-tab="trader">Wandering Trader</button>
            </div>
            ${body}
            <div style="margin-top:12px"><button class="opq-btn go" data-act="next">Lanjut fight berikutnya →</button></div>
            <div class="opq-log">${state.log.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`;
    }

    function renderEnd() {
        const cleared = state.cleared || 0;
        const campaignDone = cleared >= 100;
        elContent.innerHTML = `<h3>${state.won ? (campaignDone ? "Campaign 100 Selesai!" : "Run Selesai!") : "Quest Berakhir"}</h3>
            <p>Level ditaklukkan: ${cleared} · Emas: ${state.gold} · Skor terbaik: ${best}</p>
            <p class="opq-note">${state.won ? (campaignDone ? "100 level handcrafted selesai. Lanjutkan ke Endless 101+ dengan build yang sama, atau mulai quest baru." : "Lanjutkan petualanganmu.") : "Kalah melawan boss. Coba pahlawan dan strategi lain."}</p>
            <div class="opq-row">
                ${state.won ? '<button class="opq-btn go" data-act="continue">Lanjut ke 101+</button>' : ""}
                <button class="opq-btn" data-act="restart">Quest baru</button>
            </div>
            <div class="opq-log">${state.log.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`;
    }

    function render() {
        syncUI();
        if (!state) { renderSetup(); return; }
        renderStats();
        if (state.phase === "fight") renderFight();
        else if (state.phase === "shop") renderShop();
        else if (state.phase === "end") renderEnd();
    }

    /* ---------------- overlay controls ---------------- */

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
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) { render(); return; }
        if (next) {
            pauseAt = Date.now();
            perfPauseAt = performance.now();
        } else {
            /* Resume shifts anchors so a paused session never jumps forward. */
            clockShift += Date.now() - pauseAt;
            perfShift += performance.now() - perfPauseAt;
        }
        paused = next;
        render();
    }
    function restartGame() {
        saveBest();
        clearProgress();
        paused = false; helpOpen = false; cheatsOpen = false;
        clockShift = 0; perfShift = 0; pauseAt = 0; perfPauseAt = 0;
        state = null;
        render();
    }
    function runCheat(key) {
        if (!state) return;
        if (key === "gold") { state.gold += 100; log("Cheat: +100 emas."); }
        else if (key === "reroll") { state.rollsLeft += 5; log("Cheat: +5 reroll."); }
        else if (key === "combos") { state.combos.forEach((c) => { c.str += 20; c.acc += 20; }); log("Cheat: semua kombinasi +20 STR & ACC."); }
        else if (key === "win") {
            const e = enemyNow();
            if (e && state.phase === "fight") {
                const score = e.threshold + 1;
                state.lastScore = score;
                saveBest();
                state.result = { win: true, critical: false, score, threshold: e.threshold, gold: 0, combo: -1, str: 0, acc: 0, levelNum: e.levelNum };
                grantChest();
                state.cleared = Math.max(state.cleared, e.levelNum);
                if (e.levelNum === 100) state.campaignComplete = true;
                openShop(false, e.boss);
                log("Cheat: kemenangan instan.");
                saveProgress();
            }
        }
        render();
    }

    /* ---------------- events ---------------- */

    function onClick(ev) {
        const t = ev.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const cheat = t.closest("[data-cheatact]");
        if (cheat) { runCheat(cheat.dataset.cheatact); return; }
        if (paused || helpOpen || cheatsOpen) return;

        const die = t.closest(".opq-die");
        if (die && state && state.phase === "fight") {
            const diceWrap = root.querySelector(".opq-dice");
            const i = [...diceWrap.children].indexOf(die);
            if (i < 0) return;
            if (ev.button === 2 || ev.shiftKey) {
                state.held[i] = !state.held[i];
            } else {
                const at = state.chosen.indexOf(i);
                if (at >= 0) state.chosen.splice(at, 1);
                else state.chosen.push(i);
                state.result = null;
            }
            render();
            return;
        }

        const action = t.closest("[data-act]");
        if (!action) return;
        const act = action.dataset.act;
        if (act === "start") { newGame(action.dataset.hero); render(); return; }
        if (act === "restart") { restartGame(); return; }
        if (act === "continue" || act === "endless") {
            if (!state) return;
            const next = Math.max(101, (state.cleared || 100) + 1);
            newGame(state.heroId, { carry: {
                gold: Math.floor(state.gold / 2), faces: state.faces, combos: state.combos,
                equipment: state.equipment, potions: state.potions, chests: state.chests,
                rerollExtra: state.rerollExtra, cleared: state.cleared || 100, levelNum: next,
            } });
            render(); return;
        }
        if (act === "retry") { startFight(); render(); return; }
        if (act === "roll") { rollDice(); return; }
        if (act === "attack") { attack(); render(); return; }
        if (act === "next") { nextFight(); return; }
        if (act === "pay") {
            if (state.gold >= 40) { state.gold -= 40; state.equipDisabled = false; log("Bayar 40 emas — equipment aktif."); }
            else log("Emas tidak cukup untuk membayar 40.");
            render(); return;
        }
        if (act === "potion") { usePotion(action.dataset.id); return; }
        if (act === "tab") { state.shopTab = action.dataset.tab; render(); return; }
        if (act === "buy-face") { buyFace(Number(action.dataset.v)); return; }
        if (act === "buy-combo") { buyCombo(Number(action.dataset.i)); return; }
        if (act === "buy-equip") { buyEquipment(action.dataset.id); return; }
        if (act === "buy-potion") { buyPotion(action.dataset.id); return; }
    }

    function onContext(ev) {
        if (ev.target.closest(".opq-die") && state && state.phase === "fight" && !paused && !helpOpen && !cheatsOpen) ev.preventDefault();
    }

    function onKeyDown(ev) {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const t = ev.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const code = ev.code;
        /* UI priority: help -> cheats -> pause/Escape -> restart -> game actions. */
        if (code === "KeyH") { toggleHelp(); ev.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) toggleCheats(); ev.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            ev.preventDefault(); return;
        }
        if (code === "KeyR") { restartGame(); ev.preventDefault(); return; }
        if (paused || helpOpen || cheatsOpen || !state) return;
        if (code === "Space") {
            if (state.phase === "fight" && state.rollsLeft > 0) { rollDice(); ev.preventDefault(); }
            return;
        }
        if (code === "Enter") {
            if (state.phase === "fight") {
                if (state.result && !state.result.win) startFight();
                else attack();
                render();
            } else if (state.phase === "shop") { nextFight(); render(); }
            else if (state.phase === "end") restartGame();
            ev.preventDefault();
        }
    }

    root.addEventListener("click", onClick);
    root.addEventListener("contextmenu", onContext);
    document.addEventListener("keydown", onKeyDown);
    const saved = loadProgress();
    if (saved && saved.heroId) {
        try {
            newGame(saved.heroId, { resume: saved });
            helpOpen = false;
            render();
        } catch (_) {
            clearProgress();
            state = null;
            render();
        }
    } else {
        render();
    }

    return {
        destroy() {
            root.removeEventListener("click", onClick);
            root.removeEventListener("contextmenu", onContext);
            document.removeEventListener("keydown", onKeyDown);
            saveBest();
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
