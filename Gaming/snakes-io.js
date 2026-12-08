/* ==== games/snakes-io.js ==== */
import { createGameShell } from "../JS/game-ui.js";
/*
  Snakes Io — arena survival (template META + mount).
  - Mode AI  : 1 pemain + 3 bot.
  - Mode room: 2 pemain (host authoritative) + 2 bot.
  - Level 1-100: campaign arena terkurasi (LEVELS statis); 101+: generator endless.
  - Generator tervalidasi (flood-fill connectivity + spawn aman) tetap dipakai untuk 101+.
  - Ular SELALU bergerak maju; input hanya membelokkan (turn-rate terbatas).
*/

export const META = {
    id: "snakes-io", // harus sama dengan nama file (tanpa .js)
    name: "Snakes Io",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Kendalikan ular, makan orb, potong jalur lawan, dan bertahan sampai akhir.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 34c6 0 6-10 12-10s6 10 12 10 6-10 8-10"></path><circle cx="40" cy="22" r="2.5" fill="currentColor" stroke="none"></circle><circle cx="10" cy="14" r="2.5" fill="currentColor" stroke="none"></circle></svg>',
    bg: ["#a7f3d0", "#34d399"],
    bestKey: "snakesIoBest",
};

/* ---------------- campaign: 100 level predefined + endless 101+ ---------------- */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_MAX = 9999;
const CAMPAIGN_KEY = "snakesIoCampaign_v1"; // versioned: reset progres arena acak lama
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = ["snakesIoBest", "snakesIoProgress", "snakesIoLevel"];

/* Modifier AI per level: kecepatan & belok, agresivitas hunt, label UI. */
const MODS = {
    calm: { label: "Santai", speed: 0.92, turn: 0.95, hunt: 0.30 },
    normal: { label: "Normal", speed: 1.00, turn: 1.00, hunt: 0.42 },
    swift: { label: "Gesit", speed: 1.04, turn: 1.03, hunt: 0.52 },
    hunter: { label: "Pemburu", speed: 1.08, turn: 1.05, hunt: 0.62 },
    frenzy: { label: "Frenzy", speed: 1.12, turn: 1.08, hunt: 0.72 },
};

/*
  Level 1-100: skenario arena terkurasi (tidak acak saat main).
  Shape: { id, name, seed, walls, food, target, mod }
  - seed + walls + food : generateLevel() merekonstruksi dinding, 4 spawn, dan orb.
                          Seed sudah divalidasi menghasilkan arena connected + spawn aman.
  - target              : panjang (segmen) yang harus dicapai untuk menang.
  - mod                 : entri MODS (kesulitan AI).
  Level 101+ memakai generateEndlessLevel() dengan seed deterministik dari nomor level.
*/
const LEVELS = [
    { id: 1, name: "Halaman Rumput", seed: 8919, walls: 0, food: 26, target: 24, mod: "calm" },
    { id: 2, name: "Dua Tiang", seed: 16838, walls: 0, food: 26, target: 24, mod: "calm" },
    { id: 3, name: "Sudut Aman", seed: 24757, walls: 1, food: 25, target: 25, mod: "calm" },
    { id: 4, name: "Makan Dulu", seed: 32676, walls: 1, food: 25, target: 26, mod: "calm" },
    { id: 5, name: "Belok Halus", seed: 40595, walls: 1, food: 24, target: 26, mod: "calm" },
    { id: 6, name: "Papan Terbuka", seed: 48514, walls: 2, food: 24, target: 27, mod: "calm" },
    { id: 7, name: "Jebakan Pertama", seed: 56433, walls: 2, food: 24, target: 28, mod: "normal" },
    { id: 8, name: "Tiga Lawan", seed: 64352, walls: 2, food: 23, target: 28, mod: "normal" },
    { id: 9, name: "Gerbang Kecil", seed: 72271, walls: 2, food: 23, target: 29, mod: "normal" },
    { id: 10, name: "Bos Taman", seed: 80190, walls: 3, food: 23, target: 32, mod: "normal" },
    { id: 11, name: "Lorong Sempit", seed: 88109, walls: 2, food: 24, target: 30, mod: "normal" },
    { id: 12, name: "Kayu Tumbang", seed: 96028, walls: 3, food: 23, target: 31, mod: "normal" },
    { id: 13, name: "Lingkar Dalam", seed: 103947, walls: 3, food: 23, target: 31, mod: "normal" },
    { id: 14, name: "Empat Sudut", seed: 111866, walls: 3, food: 23, target: 32, mod: "normal" },
    { id: 15, name: "Arus Cepat", seed: 119785, walls: 3, food: 22, target: 33, mod: "normal" },
    { id: 16, name: "Pagar Bambu", seed: 127704, walls: 3, food: 22, target: 33, mod: "normal" },
    { id: 17, name: "Jalan Tikus", seed: 135623, walls: 4, food: 22, target: 34, mod: "normal" },
    { id: 18, name: "Kubangan", seed: 143542, walls: 4, food: 22, target: 35, mod: "normal" },
    { id: 19, name: "Duri Tersembunyi", seed: 151461, walls: 4, food: 21, target: 35, mod: "normal" },
    { id: 20, name: "Bos Kampung", seed: 159380, walls: 4, food: 21, target: 38, mod: "swift" },
    { id: 21, name: "Rimba Rapat", seed: 167299, walls: 3, food: 22, target: 36, mod: "normal" },
    { id: 22, name: "Akar Melintang", seed: 175218, walls: 4, food: 22, target: 37, mod: "normal" },
    { id: 23, name: "Pohon Rebah", seed: 183137, walls: 4, food: 21, target: 37, mod: "normal" },
    { id: 24, name: "Kabut Hijau", seed: 191056, walls: 4, food: 21, target: 38, mod: "swift" },
    { id: 25, name: "Sarang Lebah", seed: 198975, walls: 4, food: 21, target: 39, mod: "swift" },
    { id: 26, name: "Batu Moss", seed: 206894, walls: 4, food: 21, target: 39, mod: "swift" },
    { id: 27, name: "Sungai Kering", seed: 214813, walls: 5, food: 20, target: 40, mod: "swift" },
    { id: 28, name: "Semak Belukar", seed: 222732, walls: 5, food: 20, target: 41, mod: "swift" },
    { id: 29, name: "Persimpangan", seed: 230651, walls: 5, food: 20, target: 41, mod: "swift" },
    { id: 30, name: "Bos Hutan", seed: 238570, walls: 5, food: 20, target: 44, mod: "swift" },
    { id: 31, name: "Labirin Batu", seed: 246489, walls: 4, food: 21, target: 42, mod: "swift" },
    { id: 32, name: "Dinding Ganda", seed: 254408, walls: 5, food: 20, target: 43, mod: "swift" },
    { id: 33, name: "Lorong Sempit II", seed: 262327, walls: 5, food: 20, target: 43, mod: "swift" },
    { id: 34, name: "Jebakan Ganda", seed: 270246, walls: 5, food: 20, target: 44, mod: "swift" },
    { id: 35, name: "Denah Berputar", seed: 278165, walls: 5, food: 20, target: 45, mod: "swift" },
    { id: 36, name: "Ruang Tengah", seed: 286084, walls: 5, food: 19, target: 45, mod: "swift" },
    { id: 37, name: "Pilar Tinggi", seed: 294003, walls: 6, food: 19, target: 46, mod: "swift" },
    { id: 38, name: "Celah Sempit", seed: 301922, walls: 6, food: 19, target: 47, mod: "swift" },
    { id: 39, name: "Ujung Buntu", seed: 309841, walls: 6, food: 19, target: 47, mod: "hunter" },
    { id: 40, name: "Bos Labirin", seed: 317760, walls: 6, food: 19, target: 50, mod: "hunter" },
    { id: 41, name: "Kota Tua", seed: 325679, walls: 5, food: 20, target: 48, mod: "swift" },
    { id: 42, name: "Gang Sempit", seed: 333598, walls: 5, food: 20, target: 49, mod: "swift" },
    { id: 43, name: "Pasar Ramai", seed: 341517, walls: 6, food: 19, target: 49, mod: "swift" },
    { id: 44, name: "Atap Bocor", seed: 349436, walls: 6, food: 19, target: 50, mod: "hunter" },
    { id: 45, name: "Jembatan Kayu", seed: 357355, walls: 6, food: 19, target: 51, mod: "hunter" },
    { id: 46, name: "Menara Air", seed: 365274, walls: 6, food: 19, target: 51, mod: "hunter" },
    { id: 47, name: "Alun-Alun", seed: 373193, walls: 6, food: 18, target: 52, mod: "hunter" },
    { id: 48, name: "Pos Jaga", seed: 381112, walls: 7, food: 18, target: 53, mod: "hunter" },
    { id: 49, name: "Jalan Pintas", seed: 389031, walls: 7, food: 18, target: 53, mod: "hunter" },
    { id: 50, name: "Bos Kota", seed: 396950, walls: 7, food: 18, target: 56, mod: "hunter" },
    { id: 51, name: "Menara Utama", seed: 404869, walls: 6, food: 19, target: 54, mod: "hunter" },
    { id: 52, name: "Tangga Berliku", seed: 412788, walls: 6, food: 19, target: 55, mod: "hunter" },
    { id: 53, name: "Balkon Tinggi", seed: 420707, walls: 6, food: 19, target: 55, mod: "hunter" },
    { id: 54, name: "Angin Atas", seed: 428626, walls: 6, food: 18, target: 56, mod: "hunter" },
    { id: 55, name: "Puncak Pertama", seed: 436545, walls: 7, food: 18, target: 57, mod: "hunter" },
    { id: 56, name: "Menara Kembar", seed: 444464, walls: 7, food: 18, target: 57, mod: "hunter" },
    { id: 57, name: "Lonceng Darurat", seed: 452383, walls: 7, food: 18, target: 58, mod: "hunter" },
    { id: 58, name: "Jurang Bawah", seed: 460302, walls: 7, food: 18, target: 59, mod: "hunter" },
    { id: 59, name: "Sinyal Merah", seed: 468221, walls: 7, food: 17, target: 59, mod: "frenzy" },
    { id: 60, name: "Bos Menara", seed: 476140, walls: 7, food: 17, target: 62, mod: "frenzy" },
    { id: 61, name: "Benteng Dalam", seed: 484059, walls: 6, food: 18, target: 60, mod: "hunter" },
    { id: 62, name: "Parit Kering", seed: 491978, walls: 7, food: 18, target: 61, mod: "hunter" },
    { id: 63, name: "Gerbang Baja", seed: 499897, walls: 7, food: 18, target: 61, mod: "hunter" },
    { id: 64, name: "Menara Pengawas", seed: 507816, walls: 7, food: 17, target: 62, mod: "hunter" },
    { id: 65, name: "Halaman Sempit", seed: 515735, walls: 7, food: 17, target: 63, mod: "frenzy" },
    { id: 66, name: "Bunker Tersembunyi", seed: 523654, walls: 7, food: 17, target: 63, mod: "frenzy" },
    { id: 67, name: "Jalan Rahasia", seed: 531573, walls: 8, food: 17, target: 64, mod: "frenzy" },
    { id: 68, name: "Alarm Berbunyi", seed: 539492, walls: 8, food: 17, target: 65, mod: "frenzy" },
    { id: 69, name: "Pintu Terakhir", seed: 547411, walls: 8, food: 17, target: 65, mod: "frenzy" },
    { id: 70, name: "Bos Benteng", seed: 555330, walls: 8, food: 17, target: 68, mod: "frenzy" },
    { id: 71, name: "Kegelapan", seed: 563249, walls: 7, food: 18, target: 66, mod: "frenzy" },
    { id: 72, name: "Lorong Buta", seed: 571168, walls: 7, food: 17, target: 67, mod: "frenzy" },
    { id: 73, name: "Bayangan Panjang", seed: 579087, walls: 8, food: 17, target: 67, mod: "frenzy" },
    { id: 74, name: "Lampu Mati", seed: 587006, walls: 8, food: 17, target: 68, mod: "frenzy" },
    { id: 75, name: "Suara di Balik", seed: 594925, walls: 8, food: 17, target: 69, mod: "frenzy" },
    { id: 76, name: "Ruang Hampa", seed: 602844, walls: 8, food: 16, target: 69, mod: "frenzy" },
    { id: 77, name: "Jejak Dingin", seed: 610763, walls: 8, food: 16, target: 70, mod: "frenzy" },
    { id: 78, name: "Pintu Terkunci", seed: 618682, walls: 8, food: 16, target: 71, mod: "frenzy" },
    { id: 79, name: "Napas Terakhir", seed: 626601, walls: 8, food: 16, target: 71, mod: "frenzy" },
    { id: 80, name: "Bos Kegelapan", seed: 634520, walls: 8, food: 16, target: 74, mod: "frenzy" },
    { id: 81, name: "Badai", seed: 642439, walls: 8, food: 17, target: 72, mod: "frenzy" },
    { id: 82, name: "Ombak Tinggi", seed: 650358, walls: 8, food: 17, target: 73, mod: "frenzy" },
    { id: 83, name: "Petir Pertama", seed: 658277, walls: 8, food: 16, target: 73, mod: "frenzy" },
    { id: 84, name: "Arus Bawah", seed: 666196, walls: 8, food: 16, target: 74, mod: "frenzy" },
    { id: 85, name: "Karang Tersembunyi", seed: 674115, walls: 9, food: 16, target: 75, mod: "frenzy" },
    { id: 86, name: "Angin Puyuh", seed: 682034, walls: 9, food: 16, target: 75, mod: "frenzy" },
    { id: 87, name: "Pusaran", seed: 689953, walls: 9, food: 16, target: 76, mod: "frenzy" },
    { id: 88, name: "Tepi Jurang", seed: 697872, walls: 9, food: 16, target: 77, mod: "frenzy" },
    { id: 89, name: "Mata Badai", seed: 705791, walls: 9, food: 15, target: 77, mod: "frenzy" },
    { id: 90, name: "Bos Badai", seed: 713710, walls: 9, food: 15, target: 80, mod: "frenzy" },
    { id: 91, name: "Raja Ular", seed: 721629, walls: 8, food: 16, target: 78, mod: "frenzy" },
    { id: 92, name: "Mahkota Perak", seed: 729548, walls: 8, food: 16, target: 79, mod: "frenzy" },
    { id: 93, name: "Tahta Berlian", seed: 737467, walls: 9, food: 16, target: 79, mod: "frenzy" },
    { id: 94, name: "Pengawal Raja", seed: 745386, walls: 9, food: 15, target: 80, mod: "frenzy" },
    { id: 95, name: "Ujian Terakhir", seed: 753305, walls: 9, food: 15, target: 81, mod: "frenzy" },
    { id: 96, name: "Bayangan Raja", seed: 761224, walls: 9, food: 15, target: 81, mod: "frenzy" },
    { id: 97, name: "Sisa-Sisa", seed: 769143, walls: 10, food: 15, target: 82, mod: "frenzy" },
    { id: 98, name: "Gerbang Emas", seed: 777062, walls: 10, food: 15, target: 83, mod: "frenzy" },
    { id: 99, name: "Hampir Puncak", seed: 784981, walls: 10, food: 15, target: 83, mod: "frenzy" },
    { id: 100, name: "Raja Arena", seed: 792900, walls: 10, food: 15, target: 86, mod: "frenzy" },
];

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_TOTAL + 1, levelNum | 0);
    const tier = n - CAMPAIGN_TOTAL;
    const mods = ["normal", "swift", "hunter", "frenzy"];
    return {
        id: n,
        name: "Arena Tanpa Batas " + tier,
        seed: (n * 2654435761) >>> 0,
        walls: Math.min(10, 4 + Math.floor(tier / 4)),
        food: Math.max(12, 20 - Math.floor(tier / 6)),
        target: Math.min(120, 84 + tier * 2),
        mod: mods[Math.min(3, Math.floor(tier / 5))],
        endless: true,
    };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    return n <= CAMPAIGN_TOTAL ? LEVELS[n - 1] : generateEndlessLevel(n);
}

function levelLabel(levelNum) {
    const n = Math.max(1, levelNum | 0);
    return n > CAMPAIGN_TOTAL ? "E" + (n - CAMPAIGN_TOTAL) : n + "/" + CAMPAIGN_TOTAL;
}

function loadCampaign() {
    try {
        /* Progres arena acak lama dibuang, bukan dimigrasi ke campaign predefined. */
        for (const k of LEGACY_KEYS) localStorage.removeItem(k);
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY));
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            const unlocked = Math.max(1, Math.min(CAMPAIGN_TOTAL + CAMPAIGN_MAX, raw.unlocked | 0));
            const data = {
                schema: CAMPAIGN_SCHEMA,
                unlocked,
                bestLevel: Math.max(0, raw.bestLevel | 0),
                best: Math.max(0, Number(raw.best) || 0),
                current: Math.max(1, Math.min(unlocked, raw.current | 0 || 1)),
            };
            /* bestKey lama sudah dihapus; isi ulang dari campaign agar BEST platform tetap benar. */
            try { localStorage.setItem(META.bestKey, String(data.best)); } catch (e) { /* storage blocked */ }
            return data;
        }
    } catch (e) { /* storage blocked / data lama */ }
    return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, best: 0, current: 1 };
}

function saveCampaign(c) {
    const data = {
        schema: CAMPAIGN_SCHEMA,
        unlocked: Math.max(1, c.unlocked | 0),
        bestLevel: Math.max(0, c.bestLevel | 0),
        best: Math.max(0, Number(c.best) || 0),
        current: Math.max(1, c.current | 0),
    };
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(data)); } catch (e) { /* storage blocked */ }
    /* bestKey lama dipakai platform untuk menampilkan BEST; isi ulang dari campaign. */
    try { localStorage.setItem(META.bestKey, String(data.best)); } catch (e) { /* storage blocked */ }
}

export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = online && Boolean(room.isHost);
    const playerIndex = online && !isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    const campaign = loadCampaign();
    let currentLevel = campaign.current;
    let best = campaign.best;

    /* ---------------- konstanta ---------------- */
    const W = 600, H = 600, B = 6;      // arena & inset dinding
    const G = 30, C = 20;               // grid level generator (30x30 sel 20px)
    const SEG = 4, R = 7;               // jarak sampel path, radius kepala
    const TARGET = 60, MIN_SEG = 10;    // target menang, minimum boost
    const FOOD_N = 22;
    const PUB_MS = 0.16;                // throttle publish state host (~6Hz)
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const segs = (s) => Math.floor(s.len / SEG);
    const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const el = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
    const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const shuffle = (arr, rnd = Math.random) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const uid = Math.random().toString(36).slice(2, 8);
    const finePointer = typeof matchMedia === "function" && matchMedia("(pointer:fine)").matches;

    /* ---------------- shell: HUD + board + overlays ---------------- */
    /* ---------------- shell (UI kit) ---------------- */
    const STYLE_ID = "snk-io-styles";
    const STYLE_CSS = `
.game-app.snk-io{--ink:#18181b;--mut:#71717a;--line:#e4e4e7;--acc:#10b981;--card:#fff}
:root[data-theme="dark"] .game-app.snk-io{--ink:#e4e4e7;--mut:#a1a1aa;--line:#3f3f46;--acc:#34d399;--card:#18181b}
.game-app.snk-io [hidden]{display:none!important}

/* board */
.game-app.snk-io .snk-stage{position:relative;width:100%;aspect-ratio:1/1;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:hidden}
.game-app.snk-io .snk-stage svg.arena{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}

/* board-top overlay (z-3) over canvas, modals above (z-4) */
.game-app.snk-io .gui-board-top{z-index:3}
.game-app.snk-io .gui-ov{z-index:4}

/* info chips in board-top */
.game-app.snk-io .snk-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border:1px solid var(--line);border-radius:999px;background:color-mix(in srgb,var(--card) 92%,transparent);color:var(--mut);white-space:nowrap;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.game-app.snk-io .snk-chip b{color:var(--ink);font-weight:700;font-variant-numeric:tabular-nums}
.game-app.snk-io .snk-chip.cheat{border-color:#f59e0b;color:#b45309}
.game-app.snk-io .snk-status i{width:8px;height:8px;border-radius:50%;background:#a1a1aa;display:inline-block;flex:none}
.game-app.snk-io .snk-status.run i{background:var(--acc)}
.game-app.snk-io .snk-status.end i{background:#e11d48}
.game-app.snk-io .snk-legend{gap:2px}
.game-app.snk-io .snk-leg{display:inline-flex;align-items:center;gap:3px}
.game-app.snk-io .snk-leg span{display:none}
.game-app.snk-io .snk-leg i{width:8px;height:8px;border-radius:50%;display:inline-block}
.game-app.snk-io .snk-leg.dead{opacity:.4;text-decoration:line-through}

/* toast */
.game-app.snk-io .snk-toast{position:absolute;top:12px;left:50%;transform:translateX(-50%);background:var(--ink);color:var(--card);font-size:11.5px;font-weight:600;padding:6px 12px;border-radius:999px;opacity:0;transition:opacity .25s;pointer-events:none;z-index:3;white-space:nowrap;max-width:94%;overflow:hidden;text-overflow:ellipsis}
.game-app.snk-io .snk-toast.show{opacity:1}

/* touch pad */
.game-app.snk-io .snk-pad{display:none;gap:8px;justify-content:center}
.game-app.snk-io .snk-pad button{min-width:56px;min-height:46px;border-radius:12px;border:1px solid var(--line);background:var(--card);cursor:pointer;display:grid;place-items:center;touch-action:none;color:var(--ink)}
.game-app.snk-io .snk-pad button:active{background:color-mix(in srgb,var(--ink) 8%,var(--card))}
.game-app.snk-io .snk-pad button svg{width:20px;height:20px}
.game-app.snk-io .snk-pad .boost{min-width:92px;font-size:11px;font-weight:800;letter-spacing:.5px;color:var(--acc);border-color:var(--acc)}
@media (pointer:coarse),(max-width:640px){.game-app.snk-io .snk-pad{display:flex}}

/* pulse */
@keyframes snk-pulse{0%,100%{opacity:.14}50%{opacity:.4}}
.game-app.snk-io .pulse{animation:snk-pulse 1.7s ease-in-out infinite}

/* overlay text */
.game-app.snk-io .snk-sub{font-size:12.5px;color:var(--mut);line-height:1.6;margin:4px 0 12px}
.game-app.snk-io .snk-note{font-size:10.5px;color:var(--mut)}
.game-app.snk-io .snk-ov-title.win{color:var(--acc)}
.game-app.snk-io .snk-ov-title.lose{color:#e11d48}

/* fill height + mobile */
@media (max-width:640px){
  .game-app.snk-io.game-fill > .snk-stage:not(:has(.gui-ov:not([hidden]))){aspect-ratio:1/1;flex:0 0 auto}
  .game-app.snk-io.game-fill > .snk-stage:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
  .game-app.snk-io .gui-board-top .snk-chip{padding:4px 6px;font-size:9px}
  .game-app.snk-io .gui-board-top .snk-chip[data-chip="rivals"]{display:none}
}
@media (prefers-reduced-motion:reduce){.game-app.snk-io *{animation:none!important;transition:none!important}}
`;
    let styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = STYLE_CSS;

    const shell = createGameShell(root, {
      prefix: "snk-io",
      dataKey: "snk",
      boardClass: "snk-stage",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "score", best: "best" },
        keyAttrs: {},
        values: { level: levelLabel(currentLevel), score: 0, best: best },
      },
      info: [
        { raw: `<span class="snk-chip">PANJANG <b><span data-hud="len">17</span>/<span data-hud="target">${getLevelDef(currentLevel).target}</span></b></span>` },
        { raw: '<span class="snk-chip" data-chip="rivals">LAWAN <b data-hud="rivals">3</b></span>' },
        { raw: '<span class="snk-chip snk-status game-status" data-statuswrap><i></i><span data-status>Siap</span></span>' },
        { raw: '<span class="snk-chip cheat" data-hud="cheatchip" hidden>CHET AKTIF</span>' },
        { raw: '<span class="snk-chip snk-legend" data-el="legend"></span>' },
      ],
      controls: [
        { icon: "mouse", label: "Mouse: aktif", attrs: ' data-mouse aria-label="Mouse steering on" title="Mouse steering (M)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="arena" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-label="Arena Snakes Io">
              <defs><pattern id="snkGrid${uid}" width="${C}" height="${C}" patternUnits="userSpaceOnUse"><rect width="${C}" height="${C}" fill="#fbfcfe"/><circle cx="${C / 2}" cy="${C / 2}" r="1" fill="#e2e8f0"/></pattern></defs>
              <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="10" fill="url(#snkGrid${uid})" stroke="#e4e4e7" stroke-width="2"></rect>
              <rect x="${B}" y="${B}" width="${W - 2 * B}" height="${H - 2 * B}" rx="8" fill="none" stroke="#f87171" stroke-opacity=".38" stroke-width="3"></rect>
              <g data-el="walls"></g><g data-el="foods"></g><g data-el="snakes"></g>
            </svg>`);
          mk("div", { class: "snk-toast", "data-el": "toast" }, board);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Snakes Io",
          tag: "ARENA",
          body: `<p class="snk-sub" data-el="startSub">Makan orb untuk tumbuh, hindari dinding &amp; tubuh lawan. Menang: capai target panjang level atau jadi ular terakhir.</p><p class="snk-note" data-el="levelInfo"></p>`,
          note: "H bantuan · C cheat · P jeda",
          primary: "Mulai level", primaryAction: "start",
          actions: [
            { label: "‹ Level", attrs: ' data-act="prev-level" data-el="prevLevel"' },
            { label: "Level ›", attrs: ' data-act="next-level" data-el="nextLevel"' },
          ],
        },
        over: {
          title: '<span class="snk-ov-title" data-el="ovTitle">Selesai</span>',
          body: '<p class="snk-sub" data-el="ovSub"></p><p class="snk-sub" data-el="guestNote" hidden>Menunggu host memulai ulang…</p><span class="snk-note" data-el="overBest"></span>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="restart" data-el="btnAgain">Main lagi</button><button class="gui-btn" type="button" data-act="next" data-el="btnNext" hidden>Level berikutnya</button></div></div>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "god", label: "Kebal (tembok & tubuh)" },
            { key: "cheat", value: "magnet", label: "Magnet makanan" },
            { key: "cheat", value: "slow", label: "Perlambat bot" },
            { key: "cheat", value: "freeBoost", label: "Boost gratis" },
          ],
          cardActions: [
            { key: "act", value: "grow", label: "+10 panjang" },
            { key: "act", value: "wipe", label: "Habisi bot" },
          ],
          note: "Saat cheat dipakai, skor terbaik tidak disimpan. Nonaktif di multiplayer.",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<kbd>←</kbd>/<kbd>→</kbd> atau <kbd>A</kbd>/<kbd>D</kbd> belok; <kbd>W</kbd>/<kbd>↑</kbd>/<kbd>Shift</kbd>/<kbd>Spasi</kbd> boost.',
              "Mouse mengarahkan (toggle M); klik-tahan arena = boost.",
              '<kbd>H</kbd> bantuan · <kbd>C</kbd> cheat · <kbd>P</kbd> jeda · <kbd>R</kbd> ulang.',
            ] },
            { title: "Mobile", items: ["Tahan tombol ◀ / ▶ / BOOST di bawah arena."] },
            { title: "Rules", items: [
              "Ular selalu melaju — kamu hanya membelokkan, tidak bisa berhenti.",
              "Makan orb kuning (+2) dan oranye (+3, jatuh dari ular yang mati).",
              `Boost membakar panjang (min. ${MIN_SEG}). Tubuh sendiri aman disentuh.`,
              "Kalah: kepala menabrak dinding, balok, atau tubuh ular lain.",
              "Menang: capai target panjang level atau jadi ular terakhir. Level 1-100 campaign, 101+ endless.",
              "Lawan yang mati menjatuhkan makanan — potong jalurnya!",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "snk-pad" }, padEl);
          for (const [hold, label, cls, d] of [
            ["left", "Belok kiri", "", "M15 6l-6 6 6 6"],
            ["boost", "Boost", "boost", ""],
            ["right", "Belok kanan", "", "M9 6l6 6-6 6"],
          ]) {
            const b = mk("button", { type: "button", class: cls, "data-hold": hold, "aria-label": label, text: hold === "boost" ? "BOOST" : "" }, pad);
            if (d) b.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`);
          }
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-mouse] .gui-btn-label")?.setAttribute("data-el", "mouseLabel");
    const svg = $("svg.arena");
    const wallsG = $('[data-el="walls"]'), foodsG = $('[data-el="foods"]'), snakesG = $('[data-el="snakes"]');
    const legendEl = $('[data-el="legend"]'), toastEl = $('[data-el="toast"]');
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]'), ovPause = $('[data-ov="pause"]'), ovCheat = $('[data-ov="cheat"]'), ovHelp = $('[data-ov="help"]');
    const hudEls = { score: $('[data-hud="score"]'), len: $('[data-hud="len"]'), target: $('[data-hud="target"]'), level: $('[data-hud="level"]'), rivals: $('[data-hud="rivals"]'), best: $('[data-hud="best"]') };
    const statusEl = $("[data-status]"), statusWrap = $("[data-statuswrap]");
    const cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]"), mouseBtn = $("[data-mouse]"), restartBtn = $("[data-restart]");
    const mouseLabelEl = $('[data-el="mouseLabel"]'), overBestEl = $('[data-el="overBest"]');
    const levelInfoEl = $('[data-el="levelInfo"]'), prevLevelBtn = $('[data-act="prev-level"]'), nextLevelBtn = $('[data-act="next-level"]');
    const setHidden = (el, h) => { if (h) { if (!el.hasAttribute("hidden")) el.setAttribute("hidden", ""); } else if (el.hasAttribute("hidden")) el.removeAttribute("hidden"); };

    /* ---------------- state lokal (non-network) ---------------- */
    let raf = 0, lastT = 0, pubAcc = 0, destroyed = false;
    let paused = false, pauseBegan = 0, helpOpen = false, cheatOpen = false, cheatsUsed = false;
    const keys = { left: false, right: false, boost: false };
    const mouse = { on: finePointer, has: false, x: 0, y: 0, down: false };
    const cheats = { god: false, magnet: false, slow: false, freeBoost: false };
    let remote = { steer: 0, boost: false, aim: null, ts: 0 };
    let lastSend = 0, lastSig = "";
    let sceneKey = "", snakeEls = [], foodEls = [], legEls = [];
    let hudCache = {}, overKey = "", toastT = 0;
    /* panduan internal: tampil sekali per perangkat */
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("snakesIoHelpSeen") === "1"; } catch (e) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("snakesIoHelpSeen", "1"); } catch (e) { /* storage blocked */ }
    }
    const subs = [];
    const sub = (ret) => { if (typeof ret === "function") subs.push(ret); };

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }
    function setPaused(on) {
        const next = Boolean(on);
        if (online && !isHost) return;
        if (next && (!state || state.status !== "running")) return;
        if (paused === next) return;
        paused = next;
        if (paused) pauseBegan = performance.now();
        else if (pauseBegan) {
            /* geser penanda waktu agar masa jeda tidak terhitung saat lanjut */
            const shift = performance.now() - pauseBegan;
            if (remote.ts) remote.ts += shift;
            if (lastSend) lastSend += shift;
            pauseBegan = 0;
        }
        render();
    }

    const myIdx = () => (online ? (state && state.seats ? state.seats[playerIndex] : playerIndex) : 0);
    const mySnake = () => (state && state.snakes ? state.snakes[myIdx()] || null : null);
    const isMine = (s) => s === mySnake();
    const displayName = (s) => (isMine(s) ? "Kamu" : s.name);

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add("show");
        clearTimeout(toastT);
        toastT = setTimeout(() => toastEl.classList.remove("show"), 2600);
    }

    /* ---------------- level generator (acak & pasti bisa diselesaikan) ----------------
       - Balok 2..5 sel, jarak antar balok & tepi >= 3 sel (60px) -> koridor > diameter belok ular.
       - Flood-fill: seluruh area bebas wajib satu komponen (semua makanan terjangkau).
       - 4 spawn: clearance 2 sel + badan awal muat di salah satu dari 8 arah.
       - Fallback: arena terbuka (selalu valid).
       wallCount/foodCount diisi dari LEVELS (1-100) atau batas level (101+). */
    function generateLevel(seed, level, wallCount, foodCount) {
        const rnd = mulberry32(seed);
        const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        const wantWalls = wallCount == null ? Math.min(1 + level, 8) : Math.max(0, Math.min(wallCount, 10));
        const wantFoods = foodCount == null ? FOOD_N : Math.max(6, Math.min(40, foodCount | 0));
        for (let attempt = 0; attempt < 40; attempt++) {
            const n = wantWalls;
            const rects = [];
            let ok = true;
            for (let i = 0; i < n; i++) {
                let placed = false;
                for (let t = 0; t < 60; t++) {
                    const w = ri(2, 5), h = ri(2, 5);
                    const gx = ri(3, G - 3 - w), gy = ri(3, G - 3 - h);
                    let bad = false;
                    for (const r of rects) {
                        if (gx < r.gx + r.w + 3 && r.gx < gx + w + 3 && gy < r.gy + r.h + 3 && r.gy < gy + h + 3) { bad = true; break; }
                    }
                    if (!bad) { rects.push({ gx, gy, w, h }); placed = true; break; }
                }
                if (!placed) { ok = false; break; }
            }
            if (!ok) continue;

            const blocked = new Uint8Array(G * G);
            for (const r of rects)
                for (let y = r.gy; y < r.gy + r.h; y++)
                    for (let x = r.gx; x < r.gx + r.w; x++) blocked[y * G + x] = 1;

            const free = [];
            for (let i = 0; i < G * G; i++) if (!blocked[i]) free.push(i);
            const seen = new Uint8Array(G * G);
            const stack = [free[0]];
            seen[free[0]] = 1;
            let count = 1;
            while (stack.length) {
                const c = stack.pop(), cx = c % G, cy = (c / G) | 0;
                const nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
                for (const [nx, ny] of nb) {
                    if (nx < 0 || ny < 0 || nx >= G || ny >= G) continue;
                    const ni = ny * G + nx;
                    if (!blocked[ni] && !seen[ni]) { seen[ni] = 1; count++; stack.push(ni); }
                }
            }
            if (count !== free.length || free.length < G * G * 0.55) continue;

            const clear = (x, y, k) => {
                if (x < k || y < k || x > G - 1 - k || y > G - 1 - k) return false;
                for (let dy = -k; dy <= k; dy++)
                    for (let dx = -k; dx <= k; dx++) if (blocked[(y + dy) * G + (x + dx)]) return false;
                return true;
            };

            const mutual = 9 - Math.floor(attempt / 10);
            const cands = [];
            for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (clear(x, y, 2)) cands.push([x, y]);
            shuffle(cands, rnd);
            const spawns = [];
            for (const [x, y] of cands) {
                if (spawns.some((s) => Math.hypot(x - s.gx, y - s.gy) < mutual)) continue;
                const px = x * C + C / 2, py = y * C + C / 2;
                const base = Math.atan2(H / 2 - py, W / 2 - px);
                let ang = null;
                for (const off of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
                    const a = base + off;
                    let good = true;
                    for (let t = 0; t <= 72; t += 4) {
                        const bx = px - Math.cos(a) * t, by = py - Math.sin(a) * t;
                        if (bx < 14 || bx > W - 14 || by < 14 || by > H - 14) { good = false; break; }
                        if (rects.some((r) => bx > r.gx * C - 8 && bx < (r.gx + r.w) * C + 8 && by > r.gy * C - 8 && by < (r.gy + r.h) * C + 8)) { good = false; break; }
                    }
                    if (good) { ang = a; break; }
                }
                if (ang == null) continue;
                spawns.push({ gx: x, gy: y, x: px, y: py, ang });
                if (spawns.length === 4) break;
            }
            if (spawns.length < 4) continue;

            const fc = [];
            for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (clear(x, y, 1)) fc.push([x, y]);
            shuffle(fc, rnd);
            const foods = [];
            for (const [x, y] of fc) {
                if (spawns.some((s) => Math.hypot(x - s.gx, y - s.gy) < 3.5)) continue;
                foods.push({ x: x * C + C / 2, y: y * C + C / 2, v: 1, r: 4.5 });
                if (foods.length === wantFoods) break;
            }
            if (foods.length < wantFoods) continue;

            return { seed, walls: rects.map((r) => [r.gx * C, r.gy * C, r.w * C, r.h * C]), spawns, foods, fallback: false };
        }
        /* fallback: arena terbuka, dijamin bisa diselesaikan */
        const spawns = [
            { x: 150, y: 450, ang: -Math.PI / 4 }, { x: 450, y: 150, ang: (3 * Math.PI) / 4 },
            { x: 150, y: 150, ang: Math.PI / 4 }, { x: 450, y: 450, ang: (-3 * Math.PI) / 4 },
        ];
        const foods = [];
        for (let i = 0; i < wantFoods; i++) foods.push({ x: 40 + rnd() * (W - 80), y: 40 + rnd() * (H - 80), v: 1, r: 4.5 });
        return { seed, walls: [], spawns, foods, fallback: true };
    }

    /* Arena campaign selalu deterministik: LEVELS menyimpan seed + jumlah balok/orb.
       Retry offset hanya jaring pengaman bila seed tidak menghasilkan arena valid. */
    function arenaFor(def, level) {
        if (!def) return generateLevel((Math.random() * 0x7fffffff) | 0, level);
        for (let k = 0; k < 8; k++) {
            const lv = generateLevel((def.seed + k * 0x9e3779b9) >>> 0, level, def.walls, def.food);
            if (!lv.fallback) return lv;
        }
        return generateLevel(def.seed, level, def.walls, def.food);
    }

    /* ---------------- entities ---------------- */
    function makeSnake(id, def, sp, level, mod = MODS.normal) {
        const s = {
            id, name: def.name, color: def.color, ai: def.ai,
            x: sp.x, y: sp.y, ang: sp.ang,
            speed: def.ai ? (96 + Math.min(level, 8) * 2.5) * mod.speed : 106,
            turnRate: def.ai ? (3.0 + Math.min(level, 8) * 0.06) * mod.turn : 3.9,
            len: 17 * SEG, path: [], alive: true, wait: 0,
            boost: false, boostT: 0, aiBoost: false,
            mode: "food", modeT: 1 + Math.random() * 2, prey: null, score: 0,
        };
        const need = Math.floor(s.len / SEG) + 1;
        for (let i = 0; i < need; i++) s.path.push({ x: sp.x - Math.cos(sp.ang) * SEG * i, y: sp.y - Math.sin(sp.ang) * SEG * i });
        return s;
    }

    function inWall(x, y, pad) {
        for (const r of state.walls)
            if (x > r[0] - pad && x < r[0] + r[2] + pad && y > r[1] - pad && y < r[1] + r[3] + pad) return true;
        return false;
    }

    function spawnFood() {
        let x = 0, y = 0;
        for (let t = 0; t < 40; t++) {
            x = B + 26 + Math.random() * (W - 2 * B - 52);
            y = B + 26 + Math.random() * (H - 2 * B - 52);
            if (inWall(x, y, 12)) continue;
            if (state.snakes.some((s) => s.alive && Math.hypot(s.x - x, s.y - y) < 46)) continue;
            break;
        }
        state.foods.push({ x, y, v: 1, r: 4.5 });
    }

    /* ---------------- serialisasi (host -> guest) ---------------- */
    function serialize(st) {
        if (!st) return null;
        return {
            v: 1, seed: st.seed, level: st.level, target: st.target, status: st.status,
            winner: st.winner, reason: st.reason, seats: st.seats, order: st.order,
            walls: st.walls,
            foods: st.foods.map((f) => [Math.round(f.x), Math.round(f.y), f.v]),
            snakes: st.snakes.map((s) => ({
                id: s.id, name: s.name, color: s.color, ai: s.ai, alive: s.alive,
                x: +s.x.toFixed(1), y: +s.y.toFixed(1), ang: +s.ang.toFixed(3),
                len: s.len, wait: +s.wait.toFixed(2), boost: s.boost, score: s.score, speed: s.speed,
                path: s.path.reduce((a, p) => { a.push(Math.round(p.x), Math.round(p.y)); return a; }, []),
            })),
        };
    }
    function deserialize(raw) {
        if (!raw) return null;
        return {
            v: 1, seed: raw.seed, level: raw.level, target: raw.target || TARGET, status: raw.status,
            winner: raw.winner == null ? null : raw.winner, reason: raw.reason || "",
            seats: raw.seats || [0, 1], order: raw.order || [0, 1, 2, 3],
            walls: raw.walls || [],
            foods: (raw.foods || []).map((f) => ({ x: f[0], y: f[1], v: f[2], r: f[2] === 2 ? 4 : 4.5 })),
            snakes: (raw.snakes || []).map((s) => {
                const path = [];
                for (let i = 0; i < s.path.length; i += 2) path.push({ x: s.path[i], y: s.path[i + 1] });
                return Object.assign({}, s, { path, boostT: 0, mode: "food", modeT: 0, prey: null, aiBoost: false, turnRate: 3.9 });
            }),
        };
    }

    /* ---------------- input ---------------- */
    function localInput() {
        const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const boost = keys.boost || mouse.down;
        let aim = null;
        const me = mySnake();
        if (mouse.on && mouse.has && !steer && me && me.alive) aim = Math.atan2(mouse.y - me.y, mouse.x - me.x);
        return { steer, boost, aim };
    }
    function inputFor(s) {
        if (isMine(s)) return localInput();
        if (online && isHost) {
            if (performance.now() - remote.ts > 1500) return { steer: 0, boost: false, aim: null };
            return remote;
        }
        return { steer: 0, boost: false, aim: null };
    }
    function turnToward(s, want, dt) {
        const d = wrap(want - s.ang);
        s.ang += clamp(d, -s.turnRate * dt, s.turnRate * dt);
    }

    /* ---------------- AI ---------------- */
    function dangerAt(s, x, y) {
        const m = B + 18;
        if (x < m || x > W - m || y < m || y > H - m) return true;
        if (inWall(x, y, 14)) return true;
        for (const o of state.snakes) {
            if (o === s || !o.alive) continue;
            const p = o.path;
            for (let i = 0; i < p.length; i += 2) {
                const dx = x - p[i].x, dy = y - p[i].y;
                if (dx * dx + dy * dy < 26 * 26) return true;
            }
        }
        return false;
    }
    function aiSteer(s, dt) {
        s.modeT -= dt;
        if (s.modeT <= 0) {
            let prey = null, bestD = 240 * 240;
            for (const o of state.snakes) {
                if (o === s || !o.alive) continue;
                const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy;
                if (d2 < bestD) { bestD = d2; prey = o; }
            }
            const huntChance = state.huntChance != null ? state.huntChance : Math.min(0.4 + state.level * 0.03, 0.65);
            if (prey && segs(s) > 20 && Math.random() < huntChance) { s.mode = "hunt"; s.modeT = 2.4; s.prey = prey; }
            else { s.mode = "food"; s.modeT = 2 + Math.random() * 2; s.prey = null; }
        }
        let tx = W / 2, ty = H / 2;
        if (s.mode === "hunt" && s.prey && s.prey.alive) {
            tx = clamp(s.prey.x + Math.cos(s.prey.ang) * 85, 40, W - 40);
            ty = clamp(s.prey.y + Math.sin(s.prey.ang) * 85, 40, H - 40);
        } else {
            let bf = null, bd = Infinity;
            for (const f of state.foods) {
                const dx = f.x - s.x, dy = f.y - s.y;
                const d2 = dx * dx + dy * dy - f.v * 500;
                if (d2 < bd) { bd = d2; bf = f; }
            }
            if (bf) { tx = bf.x; ty = bf.y; }
        }
        const want = Math.atan2(ty - s.y, tx - s.x);
        /* probe beberapa arah; pilih yang aman & paling dekat dengan tujuan */
        let chosen = null, bestScore = Infinity;
        for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
            const a = s.ang + off;
            if (dangerAt(s, s.x + Math.cos(a) * 46, s.y + Math.sin(a) * 46)) continue;
            if (dangerAt(s, s.x + Math.cos(a) * 24, s.y + Math.sin(a) * 24)) continue;
            const sc = Math.abs(wrap(a - want));
            if (sc < bestScore) { bestScore = sc; chosen = a; }
        }
        if (chosen == null) chosen = s.ang + Math.PI;
        turnToward(s, chosen, dt);
        s.aiBoost = s.mode === "hunt" && s.prey && s.prey.alive && segs(s) > 26 &&
            Math.hypot(s.prey.x - s.x, s.prey.y - s.y) < 170;
    }

    /* ---------------- makanan, tabrakan, akhir ronde ---------------- */
    function eatFood(s) {
        for (let i = state.foods.length - 1; i >= 0; i--) {
            const f = state.foods[i];
            const dx = s.x - f.x, dy = s.y - f.y, rr = R + f.r + 2;
            if (dx * dx + dy * dy < rr * rr) {
                s.len += (f.v === 2 ? 3 : 2) * SEG;
                s.score += f.v === 2 ? 15 : 10;
                state.foods.splice(i, 1);
                if (f.v === 1) spawnFood();
            }
        }
    }
    function killSnake(s) {
        if (!s.alive) return;
        s.alive = false;
        let dropped = 0;
        for (let i = 8; i < s.path.length && dropped < 14; i += 3) {
            const p = s.path[i];
            if (inWall(p.x, p.y, 8)) continue;
            state.foods.push({ x: clamp(p.x, B + 14, W - B - 14), y: clamp(p.y, B + 14, H - B - 14), v: 2, r: 4 });
            dropped++;
        }
        if (isMine(s)) toast(online ? "Kamu gugur — menonton…" : "Kamu gugur!");
    }
    function checkCollisions() {
        const min = B + R, mx = W - B - R, my = H - B - R;
        for (const s of state.snakes) {
            if (!s.alive || s.wait > 0) continue;
            if (isMine(s) && cheats.god && !online) continue;
            let dead = s.x < min || s.x > mx || s.y < min || s.y > my;
            if (!dead && inWall(s.x, s.y, R - 1)) dead = true;
            if (!dead) {
                outer: for (const o of state.snakes) {
                    if (o === s || !o.alive) continue;
                    const p = o.path;
                    for (let i = 0; i < p.length; i++) {
                        const dx = s.x - p[i].x, dy = s.y - p[i].y;
                        if (dx * dx + dy * dy < 12.2 * 12.2) { dead = true; break outer; }
                    }
                }
            }
            if (dead) killSnake(s);
        }
    }
    function finish(winner, reason) {
        if (!state || state.status !== "running") return;
        state.status = "over";
        state.winner = winner ? winner.id : null;
        state.reason = reason;
        const me = mySnake();
        if (!online) {
            const won = Boolean(me && winner && winner.id === me.id);
            if (!cheatsUsed && me && me.score > campaign.best) campaign.best = me.score;
            if (won) {
                campaign.unlocked = Math.max(campaign.unlocked, Math.min(CAMPAIGN_TOTAL + CAMPAIGN_MAX, state.level + 1));
                campaign.bestLevel = Math.max(campaign.bestLevel, state.level);
                campaign.current = Math.min(campaign.unlocked, state.level + 1);
            }
            best = campaign.best;
            saveCampaign(campaign);
        }
        publish();
    }
    function checkEnd() {
        const st = state;
        if (!st || st.status !== "running") return;
        /* Offline campaign: target panjang adalah misi pemain; bot hanya menang bila pemain gugur. */
        const champ = st.snakes.find((s) => s.alive && segs(s) >= st.target && (online || !s.ai));
        if (champ) return finish(champ, displayName(champ) + " mencapai panjang " + st.target + ".");
        const alive = st.snakes.filter((s) => s.alive);
        const humans = st.snakes.filter((s) => !s.ai);
        if (humans.every((h) => !h.alive)) return finish(alive[0] || null, alive.length ? "Semua pemain gugur." : "Semua ular gugur.");
        if (alive.length <= 1) return finish(alive[0] || null, "Ular terakhir yang bertahan.");
    }

    /* ---------------- mulai / ulang / level ---------------- */
    function startGame(level, keepScore) {
        if (online && !isHost) return;
        const requested = Math.max(1, level | 0 || 1);
        const lvlNum = online ? requested : Math.max(1, Math.min(campaign.unlocked, requested));
        if (!online) {
            currentLevel = lvlNum;
            campaign.current = lvlNum;
            saveCampaign(campaign);
        }
        const def = online ? null : getLevelDef(lvlNum);
        const mod = def ? (MODS[def.mod] || MODS.normal) : MODS.normal;
        const prevScore = keepScore && state && state.snakes && state.snakes[myIdx()] ? state.snakes[myIdx()].score : 0;
        const lv = arenaFor(def, lvlNum);
        const seed = lv.seed;
        const defs = online
            ? [
                { name: "P1", color: "#10b981", ai: false },
                { name: "P2", color: "#0ea5e9", ai: false },
                { name: "Violet", color: "#8b5cf6", ai: true },
                { name: "Rose", color: "#f43f5e", ai: true },
            ]
            : [
                { name: String(playerName || "Kamu"), color: "#10b981", ai: false },
                { name: "Violet", color: "#8b5cf6", ai: true },
                { name: "Azure", color: "#0ea5e9", ai: true },
                { name: "Rose", color: "#f43f5e", ai: true },
            ];
        /* acak: titik spawn tiap ular, urutan jalan duluan, dan kursi pemain (multiplayer) */
        const spotOrder = shuffle([0, 1, 2, 3]);
        const snakes = defs.map((d, i) => makeSnake(i, d, lv.spawns[spotOrder[i]], lvlNum, mod));
        const order = shuffle([0, 1, 2, 3]);
        snakes.forEach((s, i) => { s.wait = order.indexOf(i) * 0.45; });
        const seats = online ? shuffle([0, 1]) : [0];
        snakes[seats[0]].score = prevScore;
        state = {
            v: 1, seed, level: lvlNum, target: def ? def.target : TARGET, status: "running",
            huntChance: Math.min(0.85, mod.hunt + Math.min(0.12, lvlNum * 0.0012)),
            winner: null, reason: "", seats, order,
            walls: lv.walls, foods: lv.foods, snakes,
        };
        remote = { steer: 0, boost: false, aim: null, ts: 0 };
        paused = false; pauseBegan = 0; helpOpen = false; cheatOpen = false;
        sceneKey = "";
        toast("Urutan jalan: " + order.map((i) => displayName(snakes[i])).join(" → "));
        publish();
    }

    /* ---------------- simulasi (host / offline) ---------------- */
    function update(dt) {
        const st = state;
        if (!st || st.status !== "running") return;
        for (const s of st.snakes) {
            if (!s.alive) continue;
            if (s.wait > 0) { s.wait = Math.max(0, s.wait - dt); continue; }
            let boost = false;
            if (s.ai) {
                aiSteer(s, dt);
                boost = s.aiBoost;
            } else {
                const inp = inputFor(s);
                if (inp.steer) s.ang += inp.steer * s.turnRate * dt;
                else if (inp.aim != null) turnToward(s, inp.aim, dt);
                boost = inp.boost;
            }
            s.boost = boost && segs(s) > MIN_SEG;
            const slow = s.ai && cheats.slow && !online ? 0.55 : 1;
            const spd = s.speed * slow * (s.boost ? 1.6 : 1);
            /* GERAK SELALU MAJU — input hanya mengubah sudut, bukan posisi target */
            s.x += Math.cos(s.ang) * spd * dt;
            s.y += Math.sin(s.ang) * spd * dt;
            if (isMine(s) && cheats.god && !online) { s.x = clamp(s.x, B + R, W - B - R); s.y = clamp(s.y, B + R, H - B - R); }
            const h = s.path[0];
            const dx = s.x - h.x, dy = s.y - h.y;
            if (dx * dx + dy * dy >= SEG * SEG) s.path.unshift({ x: s.x, y: s.y });
            if (s.boost && !(isMine(s) && cheats.freeBoost && !online)) {
                s.boostT += dt;
                if (s.boostT >= 0.5) { s.boostT = 0; if (segs(s) > MIN_SEG) s.len -= SEG; }
            } else s.boostT = 0;
            const need = Math.floor(s.len / SEG) + 1;
            while (s.path.length > need) s.path.pop();
            eatFood(s);
        }
        const me = mySnake();
        if (!online && cheats.magnet && me && me.alive) {
            for (const f of st.foods) {
                const dx = me.x - f.x, dy = me.y - f.y, d = Math.hypot(dx, dy);
                if (d > 1 && d < 120) {
                    const nx = f.x + (dx / d) * 170 * dt, ny = f.y + (dy / d) * 170 * dt;
                    if (!inWall(nx, ny, 6)) { f.x = nx; f.y = ny; }
                }
            }
        }
        checkCollisions();
        checkEnd();
    }

    /* prediksi gerak ringan di sisi guest agar mulus di antara snapshot */
    function extrapolate(dt) {
        const st = state;
        if (!st || st.status !== "running") return;
        for (const s of st.snakes) {
            if (!s.alive) continue;
            if (s.wait > 0) { s.wait = Math.max(0, s.wait - dt); continue; }
            const spd = s.speed * (s.boost ? 1.6 : 1);
            s.x += Math.cos(s.ang) * spd * dt;
            s.y += Math.sin(s.ang) * spd * dt;
            const h = s.path[0];
            if (h && (s.x - h.x) ** 2 + (s.y - h.y) ** 2 >= SEG * SEG) s.path.unshift({ x: s.x, y: s.y });
            const need = Math.floor(s.len / SEG) + 1;
            while (s.path.length > need) s.path.pop();
        }
    }

    /* ---------------- render ---------------- */
    function ensureScene() {
        const key = state ? state.seed + "|" + state.level + "|" + state.snakes.length : "empty";
        if (key === sceneKey) return;
        sceneKey = key;
        wallsG.innerHTML = ""; foodsG.innerHTML = ""; snakesG.innerHTML = ""; legendEl.innerHTML = "";
        snakeEls = []; foodEls = []; legEls = [];
        if (!state) return;
        for (const r of state.walls)
            wallsG.appendChild(mk("rect", { x: r[0], y: r[1], width: r[2], height: r[3], rx: 6, fill: "#e4e4e7" }));
        for (const s of state.snakes) {
            const g = mk("g", {});
            const line = mk("polyline", { fill: "none", stroke: s.color, "stroke-width": R * 2 - 1, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: "0.92" });
            const glow = mk("circle", { r: R + 6, fill: s.color, opacity: "0" });
            const ring = mk("circle", { r: R + 5, fill: "none", stroke: s.color, "stroke-width": 1.5, "stroke-dasharray": "3 3", opacity: "0" });
            const head = mk("circle", { r: R + 1, fill: s.color });
            const e1 = mk("circle", { r: 1.7, fill: "#0f172a" });
            const e2 = mk("circle", { r: 1.7, fill: "#0f172a" });
            g.appendChild(line); g.appendChild(glow); g.appendChild(ring); g.appendChild(head); g.appendChild(e1); g.appendChild(e2);
            snakesG.appendChild(g);
            snakeEls.push({ g, line, glow, ring, e1, e2 });
            const leg = document.createElement("span");
            leg.className = "snk-leg";
            leg.innerHTML = '<i style="background:' + s.color + '"></i><span></span>';
            legendEl.appendChild(leg);
            legEls.push(leg);
        }
    }
    function drawFoods() {
        const foods = state ? state.foods : [];
        while (foodEls.length < foods.length) {
            const g = mk("g", {});
            const halo = mk("circle", { opacity: "0.16", class: "pulse" });
            halo.style.animationDelay = (Math.random() * 1.6).toFixed(2) + "s";
            const dot = mk("circle", {});
            g.appendChild(halo); g.appendChild(dot);
            foodsG.appendChild(g);
            foodEls.push({ g, halo, dot });
        }
        while (foodEls.length > foods.length) foodEls.pop().g.remove();
        for (let i = 0; i < foods.length; i++) {
            const f = foods[i], el = foodEls[i];
            const color = f.v === 2 ? "#fb923c" : "#facc15";
            el.g.setAttribute("transform", "translate(" + f.x.toFixed(1) + " " + f.y.toFixed(1) + ")");
            el.dot.setAttribute("r", f.r); el.dot.setAttribute("fill", color);
            el.halo.setAttribute("r", (f.r * 2.4).toFixed(1)); el.halo.setAttribute("fill", color);
        }
    }
    function drawSnakes() {
        if (!state) return;
        for (let i = 0; i < state.snakes.length; i++) {
            const s = state.snakes[i], el = snakeEls[i];
            if (!el) continue;
            if (!s.alive) { el.g.style.display = "none"; continue; }
            if (el.g.style.display === "none") el.g.style.display = "";
            let pts = "";
            for (let j = 0; j < s.path.length; j++) pts += s.path[j].x.toFixed(1) + "," + s.path[j].y.toFixed(1) + " ";
            el.line.setAttribute("points", pts);
            el.g.setAttribute("transform", "translate(" + s.x.toFixed(1) + " " + s.y.toFixed(1) + ")");
            el.g.setAttribute("opacity", s.wait > 0 ? "0.45" : "1");
            const a = s.ang;
            el.e1.setAttribute("cx", (Math.cos(a - 0.6) * 4.4).toFixed(2));
            el.e1.setAttribute("cy", (Math.sin(a - 0.6) * 4.4).toFixed(2));
            el.e2.setAttribute("cx", (Math.cos(a + 0.6) * 4.4).toFixed(2));
            el.e2.setAttribute("cy", (Math.sin(a + 0.6) * 4.4).toFixed(2));
            el.glow.setAttribute("opacity", s.boost ? "0.3" : "0");
            el.ring.setAttribute("opacity", isMine(s) ? "0.55" : "0");
        }
    }
    function setHud(key, val) {
        if (hudCache[key] !== val) { hudCache[key] = val; hudEls[key].textContent = String(val); }
    }
    function updateHud() {
        const me = mySnake();
        setHud("score", me ? me.score : 0);
        setHud("len", me ? segs(me) : 17);
        setHud("target", state ? state.target : getLevelDef(currentLevel).target);
        setHud("level", levelLabel(state ? state.level : currentLevel));
        setHud("rivals", state ? state.snakes.filter((s) => s.ai && s.alive).length : 3);
        setHud("best", best);
        setHidden($('[data-hud="cheatchip"]'), !(cheatsUsed && !online));
        if (state) {
            for (let i = 0; i < state.snakes.length; i++) {
                const s = state.snakes[i], leg = legEls[i];
                if (!leg) continue;
                const label = displayName(s) + (isMine(s) && online ? " (" + s.name + ")" : "");
                const span = leg.querySelector("span");
                if (span.textContent !== label) { span.textContent = label; leg.title = label + (s.alive ? "" : " (gugur)"); }
                leg.classList.toggle("dead", !s.alive);
            }
        }
    }
    function syncUI() {
        const st = state;
        const status = st ? st.status : "lobby";
        const running = status === "running";
        const lobby = !st || status === "lobby";
        const over = status === "over";
        const me = mySnake();
        const iWon = over && me && st.winner === me.id;

        /* overlay saling menekan: help > cheat > pause > start/over */
        setHidden(ovStart, !lobby || cheatOpen || helpOpen);
        if (lobby) {
            const guestWaiting = online && !isHost;
            const lvl = getLevelDef(currentLevel);
            $('[data-el="startSub"]').textContent = guestWaiting
                ? "Menunggu host memulai pertandingan… Kamu akan mendapat ular & posisi acak."
                : "Makan orb untuk tumbuh, hindari dinding & tubuh lawan. Menang: capai panjang " + lvl.target + " atau jadi ular terakhir. Urutan jalan & posisi spawn diacak!";
            if (levelInfoEl) levelInfoEl.textContent = guestWaiting
                ? "Room multiplayer"
                : online
                    ? "Room multiplayer: 2 pemain + 2 bot."
                    : "Level " + currentLevel + (currentLevel > CAMPAIGN_TOTAL ? " (Endless)" : "/" + CAMPAIGN_TOTAL) + " · " + lvl.name + " · Target " + lvl.target + " · " + (MODS[lvl.mod] || MODS.normal).label;
            if (prevLevelBtn) prevLevelBtn.disabled = online || currentLevel <= 1;
            if (nextLevelBtn) nextLevelBtn.disabled = online || currentLevel >= campaign.unlocked;
            setHidden($('[data-act="start"]'), guestWaiting);
        }
        setHidden(ovOver, !over || cheatOpen || helpOpen);
        if (over) {
            const key = st.seed + "|" + st.winner + "|" + st.reason + "|" + (me ? me.score : 0);
            if (key !== overKey) {
                overKey = key;
                const winner = st.snakes.find((s) => s.id === st.winner) || null;
                const title = $('[data-el="ovTitle"]');
                title.textContent = iWon ? "Kamu menang!" : winner ? (online ? displayName(winner) + " menang" : "Kamu kalah") : "Seri";
                title.className = "snk-ov-title " + (iWon ? "win" : "lose");
                $('[data-el="ovSub"]').textContent = st.reason + " Skor: " + (me ? me.score : 0) + ".";
            }
            const nextBtn = $('[data-el="btnNext"]');
            if (nextBtn) nextBtn.textContent = st.level >= CAMPAIGN_TOTAL ? "Mode Endless" : "Level berikutnya";
            setHidden($('[data-el="btnAgain"]'), online && !isHost);
            setHidden($('[data-el="btnNext"]'), !((!online && iWon) || (isHost && st.winner != null)));
            setHidden($('[data-el="guestNote"]'), !(online && !isHost));
            overBestEl.textContent = "Terbaik " + best;
        }
        setHidden(ovPause, !(paused && running && !online) || cheatOpen || helpOpen);
        setHidden(ovHelp, !helpOpen);
        setHidden(ovCheat, !cheatOpen || helpOpen);
        setHidden(cheatsBtn, online);
        setHidden(restartBtn, online && !isHost);
        pauseBtn.disabled = online && !isHost;
        cheatsBtn.classList.toggle("on", cheatsUsed && !online);
        const pLabel = pauseBtn.querySelector(".gui-btn-label");
        const pText = paused ? "Resume" : "Pause";
        if (pLabel && pLabel.textContent !== pText) pLabel.textContent = pText;
        pauseBtn.setAttribute("aria-label", pText);
        const mouseLabel = "Mouse: " + (mouse.on ? "aktif" : "nonaktif");
        if (mouseLabelEl.textContent !== mouseLabel) mouseLabelEl.textContent = mouseLabel;
        mouseBtn.setAttribute("aria-label", "Mouse steering " + (mouse.on ? "on" : "off"));

        let label = "Siap", cls = "snk-chip snk-status game-status";
        if (running) { label = me && !me.alive ? "Menonton" : "Bermain"; cls += " run"; }
        else if (paused) label = "Jeda";
        else if (over) { label = iWon ? "Menang" : "Selesai"; cls += " end"; }
        else if (online && !isHost) label = "Menunggu";
        if (statusEl.textContent !== label) statusEl.textContent = label;
        if (statusWrap.className !== cls) statusWrap.className = cls;
    }
    function render() { ensureScene(); drawFoods(); drawSnakes(); updateHud(); syncUI(); }

    /* ---------------- jaringan (template) ---------------- */
    function publish() {
        render();
        if (online && isHost && room.publishState) room.publishState(serialize(state)).catch(console.warn);
    }
    function publishNow() {
        if (online && isHost && room.publishState) room.publishState(serialize(state)).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (!online || !isHost || actor !== 1 || !action) return;
        if (action.type === "input") {
            remote = {
                steer: clamp(Math.round(action.steer || 0), -1, 1),
                boost: Boolean(action.boost),
                aim: Number.isFinite(action.aim) ? action.aim : null,
                ts: performance.now(),
            };
        }
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }
    function maybeSendInput(t) {
        if (!state || state.status !== "running") return;
        const inp = localInput();
        const sig = inp.steer + "|" + inp.boost;
        const aimMoved = inp.aim != null && t - lastSend > 120;
        if (sig !== lastSig || aimMoved || t - lastSend > 400) {
            lastSig = sig; lastSend = t;
            submitAction({ type: "input", steer: inp.steer, boost: inp.boost, aim: inp.aim == null ? null : +inp.aim.toFixed(3) });
        }
    }

    /* ---------------- loop ---------------- */
    function tick(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;
        const running = state && state.status === "running";
        const frozen = paused || (!online && (helpOpen || cheatOpen));
        if (running && !frozen) {
            if (!online || isHost) update(dt);
            else extrapolate(dt);
        }
        if (online && !isHost) maybeSendInput(t);
        if (online && isHost && running && !frozen) {
            pubAcc += dt;
            if (pubAcc >= PUB_MS) { pubAcc = 0; publishNow(); }
        }
        render();
    }

    /* ---------------- input: keyboard ---------------- */
    const isCtl = (c) =>
        c === "ArrowLeft" || c === "ArrowRight" || c === "KeyA" || c === "KeyD" ||
        c === "ArrowUp" || c === "KeyW" || c === "Space" || c === "ShiftLeft" ||
        c === "ShiftRight" || c === "KeyB";
    function onKeyDown(e) {
        const c = e.code;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(c) >= 0) e.preventDefault();
        if (e.repeat) return;
        /* prioritas: help → cheat → pause/Escape → aksi game → kontrol */
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") {
            if (!helpOpen && !online) { cheatOpen = !cheatOpen; render(); }
            e.preventDefault(); return;
        }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else setPaused(!paused);
            e.preventDefault(); return;
        }
        if (c === "KeyR") {
            if (!helpOpen && !cheatOpen && (!online || isHost)) startGame(state ? state.level : currentLevel, false);
            e.preventDefault(); return;
        }
        if (c === "Enter") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else if (!ovStart.hasAttribute("hidden") && (!online || isHost)) startGame(currentLevel, false);
            else if (!ovOver.hasAttribute("hidden") && (!online || isHost)) startGame(state.level, false);
            e.preventDefault(); return;
        }
        if (c === "KeyM") { mouse.on = !mouse.on; toast("Mouse steer " + (mouse.on ? "aktif" : "nonaktif")); render(); e.preventDefault(); return; }
        if (c === "ArrowLeft" || c === "KeyA") keys.left = true;
        else if (c === "ArrowRight" || c === "KeyD") keys.right = true;
        else if (isCtl(c)) {
            keys.boost = true;
            if (paused && state && state.status === "running") setPaused(false);
        }
    }
    function onKeyUp(e) {
        const c = e.code;
        if (c === "ArrowLeft" || c === "KeyA") keys.left = false;
        else if (c === "ArrowRight" || c === "KeyD") keys.right = false;
        else if (isCtl(c)) keys.boost = false;
    }
    function onVis() {
        if (document.hidden && !online && state && state.status === "running") setPaused(true);
    }
    function onWinPointerUp() { mouse.down = false; }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pointerup", onWinPointerUp);

    /* ---------------- input: mouse di arena (mengarahkan, BUKAN mengejar) ---------------- */
    function svgPoint(e) {
        const m = svg.getScreenCTM();
        if (!m) return null;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        return pt.matrixTransform(m.inverse());
    }
    svg.addEventListener("pointermove", (e) => {
        const p = svgPoint(e);
        if (p) { mouse.x = p.x; mouse.y = p.y; mouse.has = true; }
    });
    svg.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const p = svgPoint(e);
        if (p) { mouse.x = p.x; mouse.y = p.y; mouse.has = true; }
        mouse.down = true;
        if (paused) setPaused(false);
    });
    svg.addEventListener("pointerup", () => { mouse.down = false; });
    svg.addEventListener("pointercancel", () => { mouse.down = false; });

    /* ---------------- input: tombol virtual (mobile) ---------------- */
    root.querySelectorAll("[data-hold]").forEach((b) => {
        const k = b.dataset.hold;
        b.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            try { b.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
            if (paused) setPaused(false);
            keys[k] = true;
        });
        const up = () => { keys[k] = false; };
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
        b.addEventListener("lostpointercapture", up);
    });

    /* ---------------- input: klik & cheat ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { if (!online) { cheatOpen = !cheatOpen; render(); } return; }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-mouse]")) { mouse.on = !mouse.on; toast("Mouse steer " + (mouse.on ? "aktif" : "nonaktif")); render(); return; }
        if (t.closest("[data-restart]")) { if (!online || isHost) startGame(state ? state.level : currentLevel, false); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle && !online) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (cheats[k]) cheatsUsed = true;
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                toast("Cheat " + k + (cheats[k] ? " aktif" : " nonaktif"));
            }
            return;
        }
        const act = t.closest("[data-act]");
        if (!act) return;
        const a = act.dataset.act;
        if (a === "start") startGame(currentLevel, false);
        else if (a === "restart") startGame(state ? state.level : currentLevel, false);
        else if (a === "next") startGame((state ? state.level : currentLevel) + 1, true);
        else if (a === "prev-level" && !online && !state) {
            currentLevel = Math.max(1, currentLevel - 1);
            campaign.current = currentLevel;
            saveCampaign(campaign);
            render();
        } else if (a === "next-level" && !online && !state) {
            currentLevel = Math.min(campaign.unlocked, currentLevel + 1);
            campaign.current = currentLevel;
            saveCampaign(campaign);
            render();
        }
        else if (a === "resume") setPaused(false);
        else if (a === "help") toggleHelp();
        else if (a === "help-close") toggleHelp(false);
        else if (a === "cheat-close" || (a === "cheat" && !online)) { cheatOpen = !cheatOpen; render(); }
        else if (a === "mouse") { mouse.on = !mouse.on; toast("Mouse steer " + (mouse.on ? "aktif" : "nonaktif")); render(); }
        else if (a === "grow" && !online) {
            const me = mySnake();
            if (me && me.alive && state.status === "running") { me.len += 10 * SEG; cheatsUsed = true; toast("+10 panjang"); }
        } else if (a === "wipe" && !online) {
            if (state && state.status === "running") {
                state.snakes.filter((s) => s.ai && s.alive).forEach(killSnake);
                cheatsUsed = true;
                checkEnd();
            }
        }
    }
    function handleChange(event) {
        const cb = event.target.closest("[data-cheat]");
        if (!cb || online) return;
        cheats[cb.dataset.cheat] = cb.checked;
        if (cb.checked) cheatsUsed = true;
        toast("Cheat " + cb.dataset.cheat + (cb.checked ? " aktif" : " nonaktif"));
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);

    /* ---------------- init sesuai template ---------------- */
    if (online) {
        sub(room.onRoom && room.onRoom((nextRoom) => { roomData = nextRoom; syncUI(); }));
        if (isHost) {
            state = { v: 1, seed: 0, level: 1, target: TARGET, status: "lobby", winner: null, reason: "", seats: [0, 1], order: [0, 1, 2, 3], walls: [], foods: [], snakes: [] };
            publish();
            sub(room.onAction && room.onAction((action) => applyAction(action, 1)));
        } else {
            sub(room.onState && room.onState((nextState) => {
                state = deserialize(nextState);
                sceneKey = ""; /* snapshot baru bisa beda level/seed */
                overKey = "";
                render();
            }));
        }
    } else {
        state = null; /* mode AI: mulai lewat overlay start, tanpa room/database */
        render();
    }
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            clearTimeout(toastT);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("pointerup", onWinPointerUp);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            subs.forEach((u) => { try { u(); } catch (e) { /* abaikan */ } });
            document.getElementById(STYLE_ID)?.remove();
            root.replaceChildren();
        },
    };
}