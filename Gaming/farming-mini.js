/* ==== GAME: farming-mini.js ==== */
/* ================================================================== */
/* Farming Mini - open-world farming 2D top-down (terinspirasi Stardew    */
/* Valley). Pemain berkeliling farm: olah tanah, tanam, siram, panen,  */
/* jual di bin. Singleplayer murni: tanpa bot dan tanpa room online.   */
/* Mengikuti template: export META + export mount(root, context).      */
/* Setelah mengubah file ini, jalankan: node tools/build-games-manifest.mjs */
/* ================================================================== */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- farming-mini (.ofa-) ---- */
.game-app.ofa{color:var(--gui-ink);font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.game-app.ofa [hidden]{display:none!important}
/* Board mengisi sisa tinggi; padding-top memberi ruang agar konten tidak
   tertutup gui-board-top overlay. Saat modal terbuka, min-height memberi
   ruang kartu overlay agar tidak meluber. */
.game-app.ofa > .game-panel[data-board]{position:relative;flex:1 1 auto;min-height:320px;width:100%;aspect-ratio:auto;padding:56px 0 0;box-sizing:border-box;border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#b3d49b;user-select:none;-webkit-user-select:none}
.game-app.ofa > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app.ofa [data-board] .gui-board-top{z-index:3}
.game-app.ofa [data-board] .gui-ov{z-index:4}
.ofa-board canvas[data-canvas]{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
.ofa-toast{position:absolute;left:50%;top:60px;z-index:2;transform:translateX(-50%);max-width:80%;padding:6px 12px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface);color:var(--gui-ink);box-shadow:var(--gui-shadow);font-size:11px;font-weight:700;text-align:center;opacity:0;pointer-events:none;transition:opacity .18s}
.ofa-hint{position:absolute;left:10px;bottom:10px;z-index:2;max-width:calc(100% - 20px);padding:5px 10px;border:1px solid var(--gui-line);border-radius:8px;background:color-mix(in srgb,var(--gui-surface) 88%,transparent);color:var(--gui-ink);font-size:11px;font-weight:700;pointer-events:none}
.ofa-dot,.game-app.ofa [data-seeddot]{display:inline-block;flex:none;width:8px;height:8px;border-radius:50%}
.game-app.ofa .ofa-tool svg{flex:none;display:block;width:14px;height:14px}
.game-app.ofa .ofa-tool.sel{border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.game-app.ofa .ofa-seedchip{gap:6px}
.game-app.ofa .ofa-win{color:var(--gui-green)}
.game-app.ofa .ofa-lose{color:var(--gui-red)}
.game-app.ofa .ofa-table{width:100%;border-collapse:collapse;font:500 11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.game-app.ofa .ofa-table th,.game-app.ofa .ofa-table td{padding:5px 7px;border:1px solid var(--gui-line);text-align:left}
.game-app.ofa .ofa-table th{color:var(--gui-muted);font-weight:700}
.game-app.ofa .gui-pad.custom-pad{display:none;align-items:center;justify-content:space-between;gap:12px;margin-top:0;padding:10px 14px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.game-app.ofa.touch .gui-pad.custom-pad{display:flex}
@media (pointer:coarse){.game-app.ofa .gui-pad.custom-pad{display:flex}}
.ofa-touch{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%}
.ofa-stick{position:relative;flex:none;width:96px;height:96px;border:1px solid var(--gui-line);border-radius:50%;background:var(--gui-surface-soft);touch-action:none;user-select:none;-webkit-user-select:none}
.ofa-stick i{position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:var(--gui-accent);opacity:.85}
.ofa-use{flex:none;width:72px;height:72px;border:1px solid var(--gui-accent);border-radius:50%;background:var(--gui-accent);color:var(--gui-on-primary);font:800 11px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.06em;touch-action:none;cursor:pointer}
@media (max-width:640px){
  .ofa-stick{width:84px;height:84px}
  .ofa-use{width:64px;height:64px}
  .ofa-hint,.ofa-toast{font-size:10px}
  .ofa-board canvas[data-canvas]{cursor:default}
}
`;


export const META = {
    id: "farming-mini", // harus sama dengan nama file (tanpa .js)
    name: "Farming Mini",
    category: "simulation",
    catLabel: "Simulation",
    desc: "Jelajahi pertanian open-world 2D secara singleplayer: olah tanah, tanam, siram, panen, lalu jual di bin sebelum musim berakhir.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 40h32"/><path d="M24 40V26"/><path d="M24 26c-7 0-11-4-11-10 7 0 11 4 11 10z"/><path d="M24 22c7 0 11-4 11-10-7 0-11 4-11 10z"/></svg>',
    bg: ["#dcfce7", "#16a34a"],
    bestKey: "openFarmBest",
};

/* ---------------- konstanta & aturan murni (tanpa DOM) ---------------- */
const W = 40, H = 30;                 // ukuran dunia (tile)
const SEASON_MS = 240000;             // panjang musim
const TARGET = 250;                   // koin untuk menang
const START_MONEY = 20;
const CAN_MAX = 6;                    // kapasitas teko air
const WITHER_MS = 4000;               // tenggang kering sebelum layu
const SIM_MS = 100;                   // langkah simulasi tetap
const USE_REACH = 1.85;               // jangkauan pakai alat (tile)
const SELL_REACH = 1.9;
const SPEED_PLAYER = 4.3;             // tile / detik
const PLAYER_COLOR = "#3b82f6";
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SOLID = "TRWHB";                // T pohon, R batu, W air, H rumah, B bin
const CROPS = {
    carrot: { name: "Wortel", cost: 5, growMs: 10000, sell: 12, waterMs: 12000, color: "#f97316" },
    tomato: { name: "Tomat", cost: 10, growMs: 20000, sell: 28, waterMs: 8000, color: "#ef4444" },
    pumpkin: { name: "Labu", cost: 18, growMs: 32000, sell: 55, waterMs: 7000, color: "#f59e0b" },
};
const CROP_IDS = ["carrot", "tomato", "pumpkin"];
const TOOL_IDS = ["hoe", "seed", "can", "hand"];
const CHEAT_IDS = ["coins", "grow", "time", "win", "water", "speed", "freeze"];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function inB(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }

function mulberry32(a) {
    let s = a >>> 0;
    return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* ---------------- generator dunia acak + bukti bisa diselesaikan ---------------- */
function buildWorld(seed) {
    const rnd = mulberry32(seed);
    const ir = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const g = new Array(W * H).fill("G");
    const at = (x, y) => g[y * W + x];
    const set = (x, y, c) => { g[y * W + x] = c; };
    for (let x = 0; x < W; x++) { set(x, 0, "T"); set(x, H - 1, "T"); }
    for (let y = 0; y < H; y++) { set(0, y, "T"); set(W - 1, y, "T"); }
    for (let i = 0; i < 26; i++) { const x = ir(2, W - 3), y = ir(2, H - 3); set(x, y, rnd() < 0.6 ? "T" : "R"); }
    for (let i = 0; i < 30; i++) { const x = ir(2, W - 3), y = ir(2, H - 3); if (at(x, y) === "G") set(x, y, "F"); }
    const left = rnd() < 0.5;
    const cx = left ? 7 + ir(-2, 2) : W - 8 + ir(-2, 2);
    const cy = H - 9 + ir(-3, 3);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x >= 2 && x < W - 2 && y >= 2 && y < H - 2 && dx * dx + dy * dy <= 6.76 * (0.75 + rnd() * 0.5)) set(x, y, "W");
    }
    const hx = 17 + ir(-2, 2), hy = 4 + ir(0, 2);
    const fx0 = Math.max(2, hx - 8), fx1 = Math.min(W - 3, hx + 9);
    const fy0 = Math.max(2, hy + 3), fy1 = Math.min(H - 3, hy + 13);
    for (let y = fy0; y <= fy1; y++) for (let x = fx0; x <= fx1; x++) {
        const c = at(x, y); if (c === "T" || c === "R" || c === "W") set(x, y, "G");
    }
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) set(hx + dx, hy + dy, "H");
    const bx = Math.min(Math.max(hx + ir(-3, 4), fx0 + 1), fx1 - 1);
    const by = hy + 7 + ir(0, 2);
    set(bx, by, "B");
    for (let y = hy + 2; y <= by; y++) for (let k = 0; k < 2; k++) {
        const x = hx + k, c = at(x, y); if (c === "G" || c === "F") set(x, y, "D");
    }
    for (let x = Math.min(hx, bx); x <= Math.max(hx + 1, bx); x++) {
        const c = at(x, by + 1); if (c === "G" || c === "F") set(x, by + 1, "D");
    }
    const sa = [hx - 3, hy + 4], sb = [hx + 5, hy + 4];
    for (let s = 0; s < 2; s++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = (s ? sb : sa)[0] + dx, y = (s ? sb : sa)[1] + dy;
        if (x >= 1 && x < W - 1 && y >= 1 && y < H - 1 && at(x, y) !== "H" && at(x, y) !== "B") set(x, y, "G");
    }
    return { g: g, sa: sa, sb: sb, bin: [bx, by], house: [hx, hy] };
}

function validateWorld(b) {
    const g = b.g;
    const seen = new Uint8Array(W * H);
    const q = [b.sa[1] * W + b.sa[0]];
    seen[q[0]] = 1;
    let qi = 0, till = 0, pond = 0, waterAdj = false, binAdj = false;
    while (qi < q.length) {
        const cur = q[qi++]; const x = cur % W, y = (cur / W) | 0;
        const c = g[cur];
        if (c === "G" || c === "F") till++;
        for (let d = 0; d < 4; d++) {
            const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
            if (!inB(nx, ny)) continue;
            const ni = ny * W + nx, nc = g[ni];
            if (nc === "W") waterAdj = true;
            if (nc === "B") binAdj = true;
            if (!seen[ni] && SOLID.indexOf(nc) < 0) { seen[ni] = 1; q.push(ni); }
        }
    }
    for (let i = 0; i < W * H; i++) if (g[i] === "W") pond++;
    if (!seen[b.sb[1] * W + b.sb[0]]) return false;
    return pond >= 6 && waterAdj && binAdj && till >= 60;
}

function fallbackWorld() {
    const g = new Array(W * H).fill("G");
    for (let x = 0; x < W; x++) { g[x] = "T"; g[(H - 1) * W + x] = "T"; }
    for (let y = 0; y < H; y++) { g[y * W] = "T"; g[y * W + W - 1] = "T"; }
    for (let y = H - 9; y <= H - 6; y++) for (let x = 5; x <= 8; x++) g[y * W + x] = "W";
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) g[(5 + dy) * W + 18 + dx] = "H";
    g[12 * W + 20] = "B";
    for (let y = 7; y <= 13; y++) { g[y * W + 18] = "D"; g[y * W + 19] = "D"; }
    return { g: g, sa: [15, 9], sb: [23, 9], bin: [20, 12], house: [18, 5] };
}

/* Dunia acak selalu diverifikasi: spawn terhubung, kolam & bin terjangkau,
   cukup lahan garap. Jika 50 percobaan gagal, pakai layout fallback pasti valid. */
function generateWorld(seed) {
    for (let attempt = 1; attempt <= 50; attempt++) {
        const used = (seed * 7919 + attempt * 104729) >>> 0;
        const b = buildWorld(used);
        if (validateWorld(b)) {
            return { tiles: b.g.join(""), sa: b.sa, sb: b.sb, bin: b.bin, house: b.house, ok: true, attempts: attempt, used: used };
        }
    }
    const b = fallbackWorld();
    return { tiles: b.g.join(""), sa: b.sa, sb: b.sb, bin: b.bin, house: b.house, ok: true, attempts: 51, used: seed >>> 0 };
}

/* Bukti ekonomi: strategi wortel sempurna (9 petak, overhead jalan 8 dtk/siklus)
   mencapai target jauh sebelum musim habis -> dunia selalu bisa dimenangkan. */
function economySolvable() {
    const c = CROPS.carrot;
    let money = START_MONEY, t = 0;
    while (t <= SEASON_MS && money < TARGET) {
        const n = Math.min(9, Math.floor(money / c.cost));
        if (n <= 0) break;
        money += n * (c.sell - c.cost);
        t += c.growMs + 8000;
    }
    return { ok: money >= TARGET && t <= SEASON_MS * 0.8, money: money, ms: t };
}

/* Tanaman hanya tumbuh saat basah; kering WITHER_MS -> layu. Murni. */
function advanceCrop(pl, dt) {
    if (!pl || pl.st !== "planted") return pl;
    const c = CROPS[pl.crop];
    const water = pl.water - dt;
    if (water <= 0) {
        const dry = (pl.dry || 0) + dt;
        if (dry >= WITHER_MS) return { crop: pl.crop, st: "withered", water: 0, growth: pl.growth, dry: dry };
        return { crop: pl.crop, st: "planted", water: 0, growth: pl.growth, dry: dry };
    }
    const growth = pl.growth + dt;
    if (growth >= c.growMs) return { crop: pl.crop, st: "ripe", water: water, growth: c.growMs, dry: 0 };
    return { crop: pl.crop, st: "planted", water: water, growth: growth, dry: 0 };
}

function cropStage(pl) {
    if (!pl) return 0;
    if (pl.st === "ripe") return 3;
    if (pl.st === "withered") return -1;
    const g = CROPS[pl.crop].growMs;
    if (pl.growth >= g * 0.55) return 2;
    if (pl.growth >= g * 0.25) return 1;
    return 0;
}

/* ==================================================================== */
/* mount                                                                 */
/* ==================================================================== */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"farming-mini"), GAME_CSS);
    const { playerName = "Player", onExit = () => { } } = context;
    let state = null;

    const ECON = economySolvable();
    const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch = (typeof window !== "undefined") && ("ontouchstart" in window || (navigator.maxTouchPoints || 0) > 0);

    function sanitizeName(v) { const s = String(v || "").trim().slice(0, 14); return s || "Player"; }
    function randSeed() { return (Math.random() * 4294967296) >>> 0; }
    function readBest() { try { const v = Number(localStorage.getItem(META.bestKey)); return isFinite(v) && v > 0 ? v : 0; } catch (e) { return 0; } }
    function writeBest(v) { try { localStorage.setItem(META.bestKey, String(v)); } catch (e) { } }
    let best = readBest();

    /* ---------------- state ---------------- */
    function mkPlayer(sp, name) {
        return { x: sp[0] + 0.5, y: sp[1] + 0.5, dir: [0, 1], money: START_MONEY, inv: { carrot: 0, tomato: 0, pumpkin: 0 }, can: CAN_MAX, name: name };
    }
    function newMatch(seed) {
        const w = generateWorld(seed);
        return {
            v: 1, seed: seed, tiles: w.tiles, spawn: w.sa, bin: w.bin, house: w.house,
            worldAttempts: w.attempts, phase: "ready", remain: SEASON_MS, elapsed: 0,
            player: mkPlayer(w.sa, sanitizeName(playerName)),
            plots: {}, cheats: { water: false, speed: false, freeze: false }, cheated: false,
            result: null,
        };
    }
    function startMatch() {
        const name = state ? state.player.name : sanitizeName(playerName);
        state = newMatch(randSeed());
        state.player.name = name;
        state.phase = "play";
        inputs = [{ x: 0, y: 0 }];
        particles = [];
        disp[0].init = false;
        renderHud();
    }

    /* ---------------- DOM ---------------- */
    const ICONS = {
        hoe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L15 9"/><path d="M14 4l6 6-2.5 2.5-6-6z"/></svg>',
        seed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l2 5v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9z"/><path d="M9 4c0 2.5 6 2.5 6 0"/><circle cx="12" cy="14" r="1.3"/></svg>',
        can: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10h9v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M15 13l4.5-5"/><path d="M8 10V8a3 3 0 0 1 6 0v2"/></svg>',
        hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11h14l-1.5 8a2 2 0 0 1-2 1.7H8.5a2 2 0 0 1-2-1.7z"/><path d="M8 11l3-6M16 11l-3-6"/></svg>',
    };
    const sec = (ms) => Math.round(ms / 1000);

    /* "How to play" muncul lebih dulu setiap kali game dibuka. */
    let helpOpen = true, cheatsOpen = false, paused = false;

    const ui = createGameShell(root, {
      prefix: "ofa",
      dataKey: "app",
      category: context.category || META.category,
      hud: { hiddenChips: ["day", "score", "best", "target"] },
      info: [
        { raw: '<span class="gui-chip"><i class="ofa-dot" style="background:#f59e0b"></i>KOIN <b data-hud="money">' + START_MONEY + '</b></span>' },
        { raw: '<span class="gui-chip">WAKTU <b data-hud="time">' + sec(SEASON_MS) + '</b> dtk</span>' },
        { raw: '<span class="gui-chip"><i class="ofa-dot" style="background:#38bdf8"></i>AIR <b data-hud="can">' + CAN_MAX + '</b>/' + CAN_MAX + '</span>' },
        { raw: '<span class="gui-chip" data-hud="inv" hidden></span>' },
        { raw: '<span class="gui-chip"><i class="ofa-dot" style="background:#22c55e"></i>TARGET <b>' + TARGET + '</b></span>' },
        { raw: '<span class="gui-chip"><i class="ofa-dot" data-statusdot></i><span data-status>Siap</span></span>' },
      ],
      controls: [
        { label: "Cangkul", attrs: ' data-tool="hoe" title="Cangkul (1)" aria-label="Cangkul"' },
        { label: "Benih", attrs: ' data-tool="seed" title="Benih (2)" aria-label="Benih"' },
        { label: "Air", attrs: ' data-tool="can" title="Air (3)" aria-label="Air"' },
        { label: "Panen", attrs: ' data-tool="hand" title="Panen (4)" aria-label="Panen"' },
        { label: "Benih", attrs: ' data-act="seedcycle" title="Ganti benih (Tab/Q)" aria-label="Ganti benih" data-seedcycle' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("canvas", { "data-canvas": "", "aria-label": "Dunia Farming Mini" }, board);
          mk("div", { class: "ofa-toast", "data-toast": "", hidden: "" }, board);
          mk("div", { class: "ofa-hint", "data-hint": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        ready: {
          title: "Farming Mini", tag: "SIMULASI",
          body: `<p>Kelilingi farm, olah tanah, tanam, siram, panen &mdash; lalu jual di bin kayu. Raih <b>${TARGET} koin</b> sebelum musim <b>${sec(SEASON_MS)} detik</b> habis.</p><p data-world></p><p data-best></p>`,
          primary: "Mulai", primaryAction: "start", primaryAttrs: ' data-startbtn data-label="Mulai"',
        },
        over: {
          title: '<span data-over-title>Selesai</span>',
          body: '<p data-over-reason></p><p data-over-score></p><p data-best2></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note"></span><button class="gui-btn gui-primary" type="button" data-act="start" data-startbtn data-label="Main lagi · dunia baru">Main lagi · dunia baru</button><button class="gui-btn" type="button" data-exit>Keluar</button></div>',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play", closeLabel: "Tutup", closeAction: "help-close",
          wide: true,
          sections: [
            { title: "Tujuan", paragraphs: [
              `Raih ${TARGET} koin sebelum musim ${sec(SEASON_MS)} detik berakhir. Panen masuk tas &mdash; jual semuanya di <b>bin kayu</b> dekat rumah.`,
              `Tanaman hanya tumbuh saat tanah basah. Kering ${sec(WITHER_MS)} detik = layu. Isi ulang teko di <b>kolam</b>.`,
              "Ini permainan singleplayer: tidak ada bot atau lawan online. Atur ritmemu sendiri sebelum musim habis.",
            ] },
            { title: "Desktop (keyboard & mouse)", items: [
              "WASD / panah: jalan · klik petak: pakai alat · E / Spasi: pakai alat di depan.",
              "1–4: pilih alat · Tab / Q: ganti benih · Enter: mulai.",
              "H: bantuan · C: cheat · P: jeda · R: dunia baru · Esc: tutup panel.",
            ] },
            { title: "Mobile (sentuh)", items: [
              "Stik kiri: jalan · tombol AKSI: pakai alat di depan · ketuk petak: pakai alat di situ.",
              "Ikon alat & pemilih benih ada di bar atas.",
            ] },
            { title: "Alat", items: [
              "<b>Cangkul</b>: rumput jadi petak olah (dan membersihkan tanaman layu).",
              "<b>Benih</b>: tanam di petak kosong (koin dipotong otomatis).",
              `<b>Air</b>: sirami tanaman; pakai di kolam untuk isi ulang (${CAN_MAX} siraman).`,
              "<b>Panen</b>: petik tanaman matang; dekat bin otomatis menjual isi tas.",
            ] },
            { title: "Tanaman", paragraphs: [
              '<table class="ofa-table"><tr><th>Tanaman</th><th>Beli</th><th>Tumbuh</th><th>Jual</th><th>Air tahan</th></tr><tr><td>Wortel</td><td>5</td><td>10 dtk</td><td>12</td><td>12 dtk</td></tr><tr><td>Tomat</td><td>10</td><td>20 dtk</td><td>28</td><td>8 dtk</td></tr><tr><td>Labu</td><td>18</td><td>32 dtk</td><td>55</td><td>7 dtk</td></tr></table>',
              "Dunia dibuat acak tiap main dan selalu diverifikasi bisa dimenangkan.",
            ] },
          ],
          note: "Tekan H untuk membuka lagi",
          primary: "Mengerti", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheat", closeLabel: "Tutup", closeAction: "cheats-close",
          toggles: [
            ["water", "Air tak terbatas"], ["speed", "Lari cepat"], ["freeze", "Bekukan waktu"],
          ].map(([value, label]) => ({ key: "cheat", value, label, attrs: ` data-cstate="${value}"` })),
          cardActions: [
            ["coins", "+100 koin"], ["grow", "Matang instan"], ["time", "+30 detik"], ["win", "Menang instan"],
          ].map(([value, label]) => ({ key: "cheat", value, label })),
          note: "Mempermudah permainan. Permainan ditandai cheat — rekor tidak dicatat.",
          noteAttrs: " data-cheatnote",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const touch = mk("div", { class: "ofa-touch" }, padEl);
          mk("div", { class: "ofa-stick", "data-stick": "", "aria-label": "Stik gerak" }, touch);
          const knob = touch.querySelector(".ofa-stick");
          mk("i", { "data-knob": "" }, knob);
          mk("button", { class: "ofa-use", type: "button", "data-usebtn": "", "aria-label": "Aksi", text: "AKSI" }, touch);
        },
      },
    });

    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-start]").forEach((b) => {
        b.dataset.startbtn = "";
        if (!b.dataset.label) b.dataset.label = b.textContent.trim();
    });
    const pauseIconWrap = document.createElement("span");
    pauseIconWrap.dataset.pauseIcon = "";
    const pauseSvg = root.querySelector('[data-ui-action="pause"] svg');
    if (pauseSvg) { pauseSvg.before(pauseIconWrap); pauseIconWrap.append(pauseSvg); }
    const toolIcons = { hoe: ICONS.hoe, seed: ICONS.seed, can: ICONS.can, hand: ICONS.hand };
    root.querySelectorAll("[data-tool]").forEach((b) => {
        b.classList.add("ofa-tool");
        b.insertAdjacentHTML("afterbegin", toolIcons[b.dataset.tool] || "");
    });
    const seedCycleBtn = root.querySelector("[data-seedcycle]");
    if (seedCycleBtn) {
        seedCycleBtn.classList.add("ofa-seedchip");
        seedCycleBtn.insertAdjacentHTML("afterbegin", '<i data-seeddot></i><span data-seedlabel></span>');
    }
    if (isTouch) ui.app.classList.add("touch");

    const q = (s) => root.querySelector(s);
    const qa = (s) => root.querySelectorAll(s);
    const appEl = q("[data-app]");
    const panelEl = q("[data-board]");
    const canvas = q("[data-canvas]");
    const ctx = canvas.getContext("2d");
    const hudMoney = q('[data-hud="money"]'), hudTime = q('[data-hud="time"]'), hudCan = q('[data-hud="can"]'), hudInv = q('[data-hud="inv"]');
    const statusEl = q("[data-status]"), statusDot = q("[data-statusdot]");
    const toastEl = q("[data-toast]"), hintEl = q("[data-hint]");
    const ovReady = q('[data-ov="ready"]'), ovOver = q('[data-ov="over"]'), ovPause = q('[data-ov="pause"]'), ovHelp = q('[data-ov="help"]'), ovCheats = q('[data-ov="cheats"]');
    const pauseBtn = q("[data-pause]"), pauseLabel = pauseBtn.querySelector(".gui-btn-label"), pauseIcon = q("[data-pause-icon]");
    const overTitle = q("[data-over-title]"), overReason = q("[data-over-reason]"), overScore = q("[data-over-score]");
    const worldEl = q("[data-world]"), bestEl = q("[data-best]"), bestEl2 = q("[data-best2]");
    const seedDot = q("[data-seeddot]"), seedLabel = q("[data-seedlabel]");
    const stickEl = q("[data-stick]"), knobEl = q("[data-knob]"), useBtn = q("[data-usebtn]");
    const cheatNote = q("[data-cheatnote]");
    if (isTouch) appEl.classList.add("ofa-mobile");

    /* ---------------- variabel runtime ---------------- */
    let destroyed = false;
    let raf = 0, lastT = 0, acc = 0, lastHud = 0;
    let inputs = [{ x: 0, y: 0 }];
    let keys = Object.create(null);
    let stick = { x: 0, y: 0, id: null };
    let tool = "hoe", seedSel = "carrot";
    let hoverTile = null;
    let particles = [];
    let disp = [{ x: 0, y: 0, init: false }];
    let toastTimer = 0, toastDue = 0, freezeAt = 0;
    let overlayKey = "";
    let cw = 300, ch = 300, dpr = 1;
    const cam = { x: 0, y: 0, ts: 36 };

    /* ---------------- util state ---------------- */
    function tileCh(x, y) { return inB(x, y) ? state.tiles[y * W + x] : "T"; }
    function setTile(i, c) { state.tiles = state.tiles.slice(0, i) + c + state.tiles.slice(i + 1); }
    function invTotal(p) { return p.inv.carrot + p.inv.tomato + p.inv.pumpkin; }
    function speedFor() { return SPEED_PLAYER * (state.cheats.speed ? 1.55 : 1); }
    function collides(x, y) {
        const r = 0.3;
        const xs = [x - r, x + r], ys = [y - r, y + r];
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
            const tx = Math.floor(xs[a]), ty = Math.floor(ys[b]);
            if (!inB(tx, ty) || SOLID.indexOf(tileCh(tx, ty)) >= 0) return true;
        }
        return false;
    }
    function moveEntity(ent, inp, dt, speed) {
        let dx = inp.x, dy = inp.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.05) return;
        if (len > 1) { dx /= len; dy /= len; }
        if (ent.dir) {
            if (Math.abs(dx) >= Math.abs(dy)) ent.dir = [dx > 0 ? 1 : -1, 0];
            else ent.dir = [0, dy > 0 ? 1 : -1];
        }
        const sp = speed * dt / 1000;
        const nx = ent.x + dx * sp;
        if (!collides(nx, ent.y)) ent.x = nx;
        const ny = ent.y + dy * sp;
        if (!collides(ent.x, ny)) ent.y = ny;
        ent.x = clamp(ent.x, 1.35, W - 1.35);
        ent.y = clamp(ent.y, 1.35, H - 1.35);
    }

    /* ---------------- aksi permainan (singleplayer) ---------------- */
    function doSell() {
        const p = state.player;
        let sum = 0;
        for (let i = 0; i < CROP_IDS.length; i++) { const id = CROP_IDS[i]; sum += p.inv[id] * CROPS[id].sell; p.inv[id] = 0; }
        p.money += sum;
        checkTarget();
        return { ok: true, msg: "+" + sum + " koin", sold: sum };
    }
    function checkTarget() {
        if (state.phase === "play" && state.player.money >= TARGET) endMatch("target");
    }
    function doUse(toolId, seedId, tx, ty) {
        if (!state || state.phase !== "play") return { ok: false, msg: "" };
        const p = state.player;
        const bd = Math.hypot(p.x - (state.bin[0] + 0.5), p.y - (state.bin[1] + 0.5));
        if (bd <= SELL_REACH && invTotal(p) > 0) return doSell();
        if (tx == null || !inB(tx, ty)) return { ok: false, msg: "" };
        const d = Math.hypot(p.x - (tx + 0.5), p.y - (ty + 0.5));
        if (d > USE_REACH) return { ok: false, msg: "Terlalu jauh" };
        if (Math.abs(tx + 0.5 - p.x) >= Math.abs(ty + 0.5 - p.y)) p.dir = [tx + 0.5 > p.x ? 1 : -1, 0];
        else p.dir = [0, ty + 0.5 > p.y ? 1 : -1];
        const i = ty * W + tx, ch = state.tiles[i], pl = state.plots[i];
        if (toolId === "hoe") {
            if (ch === "G" || ch === "F") { setTile(i, "S"); return { ok: true, msg: "Tanah diolah", fx: "till" }; }
            if (ch === "S" && pl && pl.st === "withered") { delete state.plots[i]; return { ok: true, msg: "Tanaman layu dibersihkan", fx: "clear" }; }
            if (ch === "S" && !pl) { setTile(i, "G"); return { ok: true, msg: "" }; }
            return { ok: false, msg: "Tidak bisa diolah di sini" };
        }
        if (toolId === "seed") {
            if (ch !== "S") return { ok: false, msg: "Olah tanah dulu dengan cangkul" };
            if (pl) return { ok: false, msg: "Petak sudah terisi" };
            const c = CROPS[seedId];
            if (!c) return { ok: false, msg: "" };
            if (p.money < c.cost) return { ok: false, msg: "Koin tidak cukup" };
            p.money -= c.cost;
            state.plots[i] = { crop: seedId, st: "planted", water: Math.round(c.waterMs / 2), growth: 0, dry: 0 };
            return { ok: true, msg: "Ditanam: " + c.name, fx: "plant" };
        }
        if (toolId === "can") {
            if (ch === "W") { p.can = CAN_MAX; return { ok: true, msg: "Teko diisi ulang", fx: "refill" }; }
            if (ch === "S" && pl && pl.st === "planted") {
                const god = state.cheats.water;
                if (p.can <= 0 && !god) return { ok: false, msg: "Air habis - isi di kolam" };
                pl.water = CROPS[pl.crop].waterMs; pl.dry = 0;
                if (!god) p.can--;
                return { ok: true, msg: "Disiram", fx: "water" };
            }
            return { ok: false, msg: "Siram petak yang sudah ditanami" };
        }
        if (toolId === "hand") {
            if (!pl) return { ok: false, msg: "Belum ada yang bisa dipanen" };
            if (pl.st === "ripe") { p.inv[pl.crop]++; delete state.plots[i]; return { ok: true, msg: "+1 " + CROPS[pl.crop].name, fx: "harvest", crop: pl.crop }; }
            if (pl.st === "withered") { delete state.plots[i]; return { ok: true, msg: "Dibersihkan", fx: "clear" }; }
            return { ok: false, msg: "Belum matang" };
        }
        return { ok: false, msg: "" };
    }
    function applyCheat(id) {
        if (!state || CHEAT_IDS.indexOf(id) < 0) return;
        state.cheated = true;
        const p = state.player;
        if (id === "coins") { p.money += 100; checkTarget(); }
        else if (id === "grow") {
            for (const k in state.plots) {
                const pl = state.plots[k];
                if (pl.st === "planted") { pl.st = "ripe"; pl.growth = CROPS[pl.crop].growMs; pl.water = CROPS[pl.crop].waterMs; pl.dry = 0; }
            }
        }
        else if (id === "time") state.remain = Math.min(SEASON_MS, state.remain + 30000);
        else if (id === "win") { p.money = Math.max(p.money, TARGET); if (state.phase === "play") endMatch("cheat"); }
        else if (id === "water") { state.cheats.water = !state.cheats.water; if (state.cheats.water) p.can = CAN_MAX; }
        else if (id === "speed") state.cheats.speed = !state.cheats.speed;
        else if (id === "freeze") state.cheats.freeze = !state.cheats.freeze;
        renderHud();
    }
    function endMatch(reason) {
        if (!state || state.phase === "over") return;
        state.phase = "over";
        state.result = { win: reason !== "season", reason: reason };
        if (reason !== "cheat" && !state.cheated) {
            const s = Math.max(1, Math.ceil(state.elapsed / 1000));
            if (!best || s < best) { best = s; writeBest(best); }
        }
        renderHud();
    }
    function seasonEnd() { endMatch("season"); }

    /* ---------------- simulasi ---------------- */
    function simStep(dt) {
        if (!state || state.phase !== "play") return;
        inputs[0] = readLocalInput();
        moveEntity(state.player, inputs[0], dt, speedFor());
        for (const k in state.plots) state.plots[k] = advanceCrop(state.plots[k], dt);
        if (!state.cheats.freeze) { state.remain -= dt; state.elapsed += dt; }
        if (state.remain <= 0) { state.remain = 0; seasonEnd(); }
    }

    /* ---------------- input lokal ---------------- */
    function readLocalInput() {
        let x = stick.x, y = stick.y;
        if (keys.left) x -= 1;
        if (keys.right) x += 1;
        if (keys.up) y -= 1;
        if (keys.down) y += 1;
        const len = Math.hypot(x, y);
        if (len > 1) { x /= len; y /= len; }
        return { x: x, y: y };
    }
    function frontTile() {
        const p = state.player;
        const tx = clamp(Math.floor(p.x + p.dir[0] * 0.9), 0, W - 1);
        const ty = clamp(Math.floor(p.y + p.dir[1] * 0.9), 0, H - 1);
        return [tx, ty];
    }
    function localPos() { return state.player; }
    function submitUseAt(tx, ty) {
        if (!state || state.phase !== "play") return;
        const me = localPos();
        const p = state.player;
        const bd = Math.hypot(me.x - (state.bin[0] + 0.5), me.y - (state.bin[1] + 0.5));
        if (bd <= SELL_REACH && invTotal(p) > 0) {
            const res = submitAction({ type: "use", tool: tool, seed: seedSel, tx: state.bin[0], ty: state.bin[1] });
            if (!res || res.ok) { spawnText(state.bin[0] + 0.5, state.bin[1] + 0.2, res && res.sold ? "+" + res.sold : "Jual!", "#b45309"); }
            else if (res.msg) toast(res.msg);
            return;
        }
        if (Math.hypot(me.x - (tx + 0.5), me.y - (ty + 0.5)) > USE_REACH) { toast("Terlalu jauh - mendekat dulu"); return; }
        const res = submitAction({ type: "use", tool: tool, seed: seedSel, tx: tx, ty: ty });
        if (res && !res.ok) { if (res.msg) toast(res.msg); return; }
        const fxColor = { hoe: "#a9825f", seed: "#65a30d", can: "#38bdf8", hand: "#f59e0b" }[tool];
        spawnPuff(tx + 0.5, ty + 0.5, fxColor);
        if (res && res.ok && res.fx === "harvest") spawnText(tx + 0.5, ty + 0.2, "+1", "#16a34a");
    }
    function frontUse() {
        if (!state || state.phase !== "play") return;
        const t = frontTile();
        submitUseAt(t[0], t[1]);
    }
    function cycleSeed() {
        seedSel = CROP_IDS[(CROP_IDS.indexOf(seedSel) + 1) % CROP_IDS.length];
        renderHud();
    }
    function setTool(id) {
        if (TOOL_IDS.indexOf(id) >= 0) { tool = id; renderHud(); }
    }

    /* ---------------- aksi lokal (singleplayer) ---------------- */
    function submitAction(action) {
        if (!state || !action || typeof action.type !== "string") return null;
        if (action.type === "start") { startMatch(); return null; }
        if (action.type === "cheat") { applyCheat(String(action.id)); return null; }
        if (action.type === "use") {
            const tl = String(action.tool), sd = String(action.seed);
            const tx = action.tx, ty = action.ty;
            if (TOOL_IDS.indexOf(tl) < 0) return null;
            if (tx != null && (!Number.isInteger(tx) || !Number.isInteger(ty) || !inB(tx, ty))) return null;
            return doUse(tl, CROP_IDS.indexOf(sd) >= 0 ? sd : "carrot", tx == null ? null : tx, ty == null ? null : ty);
        }
        return null;
    }

    /* ---------------- partikel (visual lokal) ---------------- */
    function spawnPuff(x, y, color) {
        for (let i = 0; i < 6; i++) {
            const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.2;
            particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 450, max: 450, color: color, r: 0.05 + Math.random() * 0.05 });
        }
    }
    function spawnText(x, y, text, color) {
        particles.push({ x: x, y: y, vx: 0, vy: -1.1, life: 900, max: 900, color: color, text: text });
    }
    function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
            if (p.life <= 0) particles.splice(i, 1);
        }
    }

    /* ---------------- render canvas ---------------- */
    function resize() {
        const r = canvas.getBoundingClientRect();
        cw = Math.max(80, r.width); ch = Math.max(80, r.height);
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cam.ts = clamp(Math.floor(Math.min(cw / 12, ch / 8.5)), 24, 46);
    }
    function rr(x, y, w, h, r) {
        const rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.arcTo(x + w, y, x + w, y + h, rad);
        ctx.arcTo(x + w, y + h, x, y + h, rad);
        ctx.arcTo(x, y + h, x, y, rad);
        ctx.arcTo(x, y, x + w, y, rad);
        ctx.closePath();
    }
    function hash2(x, y) { return ((x * 73856093) ^ (y * 19349663)) >>> 0; }
    function updateDisp(dt) {
        if (!state) return;
        const t = state.player, d = disp[0];
        if (!d.init) { d.x = t.x; d.y = t.y; d.init = true; return; }
        const dist = Math.hypot(t.x - d.x, t.y - d.y);
        if (dist > 3) { d.x = t.x; d.y = t.y; return; }
        const k = 1 - Math.exp(-18 * dt / 1000);
        d.x += (t.x - d.x) * k;
        d.y += (t.y - d.y) * k;
    }
    function drawTile(x, y, now) {
        const ts = cam.ts, px = x * ts - cam.x, py = y * ts - cam.y;
        const i = y * W + x, ch = state.tiles[i];
        const h = hash2(x, y);
        ctx.fillStyle = (h & 1) ? "#b3d49b" : "#abd094";
        ctx.fillRect(px, py, ts + 1, ts + 1);
        if (ch === "F") {
            ctx.fillStyle = "#fdf2f8";
            ctx.beginPath(); ctx.arc(px + ts * 0.3, py + ts * 0.35, ts * 0.05, 0, 7); ctx.fill();
            ctx.fillStyle = "#fde68a";
            ctx.beginPath(); ctx.arc(px + ts * 0.68, py + ts * 0.62, ts * 0.05, 0, 7); ctx.fill();
        } else if (ch === "D") {
            ctx.fillStyle = "#e7dcc3";
            ctx.fillRect(px, py, ts + 1, ts + 1);
            ctx.fillStyle = "#d9cbaa";
            ctx.beginPath(); ctx.arc(px + ts * (0.25 + (h % 3) * 0.2), py + ts * 0.5, ts * 0.035, 0, 7); ctx.fill();
        } else if (ch === "S") {
            const pl = state.plots[i];
            const wet = pl && pl.water > 0 && pl.st !== "withered";
            ctx.fillStyle = wet ? "#9a744a" : "#c8a06b";
            rr(px + 2, py + 2, ts - 4, ts - 4, 5); ctx.fill();
            ctx.strokeStyle = "#00000018"; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(px + 6, py + ts * 0.4); ctx.lineTo(px + ts - 6, py + ts * 0.4);
            ctx.moveTo(px + 6, py + ts * 0.65); ctx.lineTo(px + ts - 6, py + ts * 0.65);
            ctx.stroke();
            if (pl) drawCrop(pl, px, py, now);
        } else if (ch === "W") {
            ctx.fillStyle = "#8fd0ee";
            ctx.fillRect(px, py, ts + 1, ts + 1);
            if (!reducedMotion) {
                const ph = Math.sin(now / 700 + (h % 10)) * ts * 0.06;
                ctx.strokeStyle = "#b8e4f7"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(px + ts * 0.25 + ph, py + ts * 0.35); ctx.lineTo(px + ts * 0.45 + ph, py + ts * 0.35);
                ctx.moveTo(px + ts * 0.55 - ph, py + ts * 0.7); ctx.lineTo(px + ts * 0.75 - ph, py + ts * 0.7);
                ctx.stroke();
            }
        }
    }
    function drawCrop(pl, px, py, now) {
        const ts = cam.ts, cx = px + ts / 2, cy = py + ts / 2, u = ts / 36;
        const st = cropStage(pl), c = CROPS[pl.crop];
        ctx.lineCap = "round";
        if (st === -1) {
            ctx.strokeStyle = "#8d8d86"; ctx.lineWidth = 2 * u;
            ctx.beginPath();
            ctx.moveTo(cx, cy + 7 * u); ctx.lineTo(cx, cy - 4 * u);
            ctx.moveTo(cx, cy + 1 * u); ctx.lineTo(cx - 5 * u, cy - 4 * u);
            ctx.moveTo(cx, cy + 1 * u); ctx.lineTo(cx + 5 * u, cy - 4 * u);
            ctx.stroke();
        } else if (st === 0) {
            ctx.fillStyle = "#e7e5e4";
            ctx.beginPath(); ctx.arc(cx - 3 * u, cy + 2 * u, 1.6 * u, 0, 7); ctx.arc(cx + 3 * u, cy + 3 * u, 1.6 * u, 0, 7); ctx.fill();
        } else if (st === 1) {
            ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 2 * u;
            ctx.beginPath(); ctx.moveTo(cx, cy + 6 * u); ctx.lineTo(cx, cy - 2 * u); ctx.stroke();
            ctx.fillStyle = "#4ade80";
            ctx.beginPath(); ctx.ellipse(cx - 3.4 * u, cy - 2 * u, 3.2 * u, 1.9 * u, -0.5, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(cx + 3.4 * u, cy - 3 * u, 3.2 * u, 1.9 * u, 0.5, 0, 7); ctx.fill();
        } else {
            if (pl.crop === "carrot") {
                ctx.fillStyle = "#4ade80";
                ctx.beginPath(); ctx.ellipse(cx - 4 * u, cy - 4 * u, 4 * u, 2.4 * u, -0.6, 0, 7); ctx.fill();
                ctx.beginPath(); ctx.ellipse(cx + 4 * u, cy - 4 * u, 4 * u, 2.4 * u, 0.6, 0, 7); ctx.fill();
                ctx.fillStyle = c.color;
                ctx.beginPath(); ctx.arc(cx, cy + 2 * u, (st === 3 ? 5.5 : 3.2) * u, 0, 7); ctx.fill();
            } else if (pl.crop === "tomato") {
                ctx.fillStyle = "#3f9d55";
                ctx.beginPath(); ctx.arc(cx, cy, (st === 3 ? 8 : 6) * u, 0, 7); ctx.fill();
                if (st === 3) {
                    ctx.fillStyle = c.color;
                    ctx.beginPath(); ctx.arc(cx - 3.5 * u, cy - 1 * u, 2.4 * u, 0, 7); ctx.fill();
                    ctx.beginPath(); ctx.arc(cx + 3 * u, cy + 2.5 * u, 2.4 * u, 0, 7); ctx.fill();
                    ctx.beginPath(); ctx.arc(cx + 1.5 * u, cy - 4 * u, 2.2 * u, 0, 7); ctx.fill();
                } else {
                    ctx.fillStyle = "#a3c962";
                    ctx.beginPath(); ctx.arc(cx - 2.5 * u, cy, 1.8 * u, 0, 7); ctx.arc(cx + 2.5 * u, cy - 2 * u, 1.8 * u, 0, 7); ctx.fill();
                }
            } else {
                if (st === 3) {
                    ctx.fillStyle = c.color;
                    ctx.beginPath(); ctx.ellipse(cx, cy + 1 * u, 8.5 * u, 6.5 * u, 0, 0, 7); ctx.fill();
                    ctx.strokeStyle = "#c2410c"; ctx.lineWidth = 1.4 * u;
                    ctx.beginPath();
                    ctx.moveTo(cx - 3.5 * u, cy - 4.5 * u); ctx.quadraticCurveTo(cx - 5 * u, cy + 1 * u, cx - 3.5 * u, cy + 6 * u);
                    ctx.moveTo(cx + 3.5 * u, cy - 4.5 * u); ctx.quadraticCurveTo(cx + 5 * u, cy + 1 * u, cx + 3.5 * u, cy + 6 * u);
                    ctx.stroke();
                    ctx.strokeStyle = "#16a34a"; ctx.lineWidth = 2 * u;
                    ctx.beginPath(); ctx.moveTo(cx, cy - 5.5 * u); ctx.lineTo(cx + 2 * u, cy - 8.5 * u); ctx.stroke();
                } else {
                    ctx.fillStyle = "#65a30d";
                    ctx.beginPath(); ctx.arc(cx, cy, 4.5 * u, 0, 7); ctx.fill();
                    ctx.strokeStyle = "#16a34a"; ctx.lineWidth = 1.8 * u;
                    ctx.beginPath(); ctx.moveTo(cx - 6 * u, cy + 5 * u); ctx.quadraticCurveTo(cx, cy + 8 * u, cx + 6 * u, cy + 5 * u); ctx.stroke();
                }
            }
            if (st === 3 && !reducedMotion) {
                ctx.strokeStyle = "rgba(245,158,11," + (0.35 + 0.25 * Math.sin(now / 300)).toFixed(2) + ")";
                ctx.lineWidth = 2;
                rr(px + 2.5, py + 2.5, ts - 5, ts - 5, 5); ctx.stroke();
            }
        }
        if (st >= 0 && st < 3) {
            const gPct = clamp(pl.growth / c.growMs, 0, 1);
            const wPct = clamp(pl.water / c.waterMs, 0, 1);
            ctx.fillStyle = "#ffffff88";
            rr(px + 5, py + 3, ts - 10, 2.6, 1.3); ctx.fill();
            ctx.fillStyle = "#22c55e";
            if (gPct > 0.02) { rr(px + 5, py + 3, (ts - 10) * gPct, 2.6, 1.3); ctx.fill(); }
            ctx.fillStyle = "#ffffff88";
            rr(px + 5, py + ts - 5.6, ts - 10, 2.6, 1.3); ctx.fill();
            ctx.fillStyle = pl.water <= 0 ? "#ef4444" : "#38bdf8";
            if (wPct > 0.02) { rr(px + 5, py + ts - 5.6, (ts - 10) * wPct, 2.6, 1.3); ctx.fill(); }
            if (pl.water <= 0 && !reducedMotion) {
                ctx.strokeStyle = "rgba(239,68,68," + (0.4 + 0.3 * Math.sin(now / 200)).toFixed(2) + ")";
                ctx.lineWidth = 2;
                rr(px + 2, py + 2, ts - 4, ts - 4, 5); ctx.stroke();
            }
        }
    }
    function drawPlayer() {
        const ts = cam.ts, d = disp[0];
        const p = state.player;
        const px = d.x * ts - cam.x, py = d.y * ts - cam.y, u = ts / 36;
        ctx.fillStyle = "rgba(0,0,0,0.12)";
        ctx.beginPath(); ctx.ellipse(px, py + 10 * u, 8 * u, 3.4 * u, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#fbfbf7";
        ctx.strokeStyle = "#00000016"; ctx.lineWidth = 1;
        rr(px - 6.5 * u, py - 4 * u, 13 * u, 15 * u, 5 * u); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f2c9a0";
        ctx.beginPath(); ctx.arc(px, py - 8 * u, 6 * u, 0, 7); ctx.fill();
        ctx.fillStyle = PLAYER_COLOR;
        ctx.beginPath(); ctx.arc(px, py - 9.5 * u, 6.2 * u, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.ellipse(px + p.dir[0] * 4 * u, py - 9 * u + p.dir[1] * 2.5 * u, 5 * u, 2.2 * u, 0, 0, 7); ctx.fill();
        ctx.font = "600 " + Math.max(9, 10 * u) + "px ui-sans-serif,system-ui,sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.85)";
        const label = p.name;
        ctx.strokeText(label, px, py - 20 * u);
        ctx.fillStyle = "#3b4252";
        ctx.fillText(label, px, py - 20 * u);
    }
    function draw(now) {
        ctx.clearRect(0, 0, cw, ch);
        if (!state) {
            ctx.fillStyle = "#f7f5f0"; ctx.fillRect(0, 0, cw, ch);
            ctx.fillStyle = "#7b8794";
            ctx.font = "600 13px ui-sans-serif,system-ui,sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Menyiapkan kebun...", cw / 2, ch / 2);
            return;
        }
        const ts = cam.ts;
        const me = disp[0];
        const wx = W * ts, wy = H * ts;
        cam.x = wx <= cw ? (wx - cw) / 2 : clamp(me.x * ts - cw / 2, 0, wx - cw);
        cam.y = wy <= ch ? (wy - ch) / 2 : clamp(me.y * ts - ch / 2, 0, wy - ch);
        const x0 = Math.max(0, Math.floor(cam.x / ts)), x1 = Math.min(W - 1, Math.ceil((cam.x + cw) / ts));
        const y0 = Math.max(0, Math.floor(cam.y / ts)), y1 = Math.min(H - 1, Math.ceil((cam.y + ch) / ts));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(x, y, now);
        if (state.phase === "play") {
            const t = hoverTile || frontTile();
            const lp = localPos();
            if (t && Math.hypot(lp.x - (t[0] + 0.5), lp.y - (t[1] + 0.5)) <= USE_REACH) {
                ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2;
                rr(t[0] * ts - cam.x + 1.5, t[1] * ts - cam.y + 1.5, ts - 3, ts - 3, 6); ctx.stroke();
            }
        }
        const sprites = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const ch = state.tiles[y * W + x];
            if (ch === "T") sprites.push({ y: y + 0.9, kind: "tree", x: x, ty: y });
            else if (ch === "R") sprites.push({ y: y + 0.8, kind: "rock", x: x, ty: y });
            else if (ch === "B") sprites.push({ y: y + 0.9, kind: "bin", x: x, ty: y });
            else if (ch === "H" && x === state.house[0] && y === state.house[1]) sprites.push({ y: y + 2, kind: "house", x: x, ty: y });
        }
        sprites.push({ y: disp[0].y + 0.3, kind: "player" });
        sprites.sort((a, b) => a.y - b.y);
        for (let n = 0; n < sprites.length; n++) {
            const s = sprites[n];
            if (s.kind === "player") { drawPlayer(); continue; }
            const px = s.x * ts - cam.x, py = s.ty * ts - cam.y, u = ts / 36;
            if (s.kind === "tree") {
                ctx.fillStyle = "rgba(0,0,0,0.10)";
                ctx.beginPath(); ctx.ellipse(px + ts / 2, py + ts * 0.82, ts * 0.3, ts * 0.1, 0, 0, 7); ctx.fill();
                ctx.fillStyle = "#8a6b4f";
                ctx.fillRect(px + ts * 0.44, py + ts * 0.6, ts * 0.12, ts * 0.24);
                ctx.fillStyle = "#79b07f";
                ctx.beginPath(); ctx.arc(px + ts / 2, py + ts * 0.42, ts * 0.38, 0, 7); ctx.fill();
                ctx.fillStyle = "#8cc08e";
                ctx.beginPath(); ctx.arc(px + ts * 0.42, py + ts * 0.34, ts * 0.2, 0, 7); ctx.fill();
            } else if (s.kind === "rock") {
                ctx.fillStyle = "rgba(0,0,0,0.10)";
                ctx.beginPath(); ctx.ellipse(px + ts / 2, py + ts * 0.78, ts * 0.26, ts * 0.09, 0, 0, 7); ctx.fill();
                ctx.fillStyle = "#c6cbd2";
                rr(px + ts * 0.2, py + ts * 0.3, ts * 0.6, ts * 0.48, ts * 0.16); ctx.fill();
                ctx.fillStyle = "#b3b9c2";
                rr(px + ts * 0.3, py + ts * 0.42, ts * 0.28, ts * 0.2, ts * 0.08); ctx.fill();
            } else if (s.kind === "bin") {
                ctx.fillStyle = "rgba(0,0,0,0.12)";
                ctx.beginPath(); ctx.ellipse(px + ts / 2, py + ts * 0.86, ts * 0.34, ts * 0.1, 0, 0, 7); ctx.fill();
                ctx.fillStyle = "#c08a52";
                rr(px + ts * 0.12, py + ts * 0.24, ts * 0.76, ts * 0.6, 4 * u); ctx.fill();
                ctx.fillStyle = "#a9743f";
                rr(px + ts * 0.08, py + ts * 0.16, ts * 0.84, ts * 0.2, 4 * u); ctx.fill();
                ctx.fillStyle = "#5f452c";
                rr(px + ts * 0.26, py + ts * 0.22, ts * 0.48, ts * 0.07, 2 * u); ctx.fill();
                ctx.fillStyle = "#f59e0b";
                ctx.beginPath(); ctx.arc(px + ts * 0.5, py + ts * 0.58, ts * 0.09, 0, 7); ctx.fill();
            } else if (s.kind === "house") {
                const hw = ts * 2, hh = ts * 2;
                ctx.fillStyle = "rgba(0,0,0,0.12)";
                ctx.beginPath(); ctx.ellipse(px + hw / 2, py + hh * 0.96, hw * 0.42, hh * 0.07, 0, 0, 7); ctx.fill();
                ctx.fillStyle = "#f3ead8";
                rr(px + hw * 0.08, py + hh * 0.4, hw * 0.84, hh * 0.55, 5 * u); ctx.fill();
                ctx.fillStyle = "#e2795b";
                rr(px + hw * 0.02, py + hh * 0.06, hw * 0.96, hh * 0.48, 8 * u); ctx.fill();
                ctx.strokeStyle = "#c9603f"; ctx.lineWidth = 2 * u;
                ctx.beginPath(); ctx.moveTo(px + hw * 0.08, py + hh * 0.3); ctx.lineTo(px + hw * 0.92, py + hh * 0.3); ctx.stroke();
                ctx.fillStyle = "#a9825f";
                rr(px + hw * 0.42, py + hh * 0.62, hw * 0.16, hh * 0.33, 3 * u); ctx.fill();
                ctx.fillStyle = "#bfe3f2";
                rr(px + hw * 0.16, py + hh * 0.6, hw * 0.14, hh * 0.14, 2 * u); ctx.fill();
                rr(px + hw * 0.7, py + hh * 0.6, hw * 0.14, hh * 0.14, 2 * u); ctx.fill();
            }
        }
        for (let n = 0; n < particles.length; n++) {
            const p = particles[n];
            const a = clamp(p.life / p.max, 0, 1);
            const px = p.x * ts - cam.x, py = p.y * ts - cam.y;
            if (p.text) {
                ctx.font = "800 " + Math.max(11, 12 * (ts / 36)) + "px ui-sans-serif,system-ui,sans-serif";
                ctx.textAlign = "center";
                ctx.globalAlpha = a;
                ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.9)";
                ctx.strokeText(p.text, px, py);
                ctx.fillStyle = p.color;
                ctx.fillText(p.text, px, py);
                ctx.globalAlpha = 1;
            } else {
                ctx.globalAlpha = a;
                ctx.fillStyle = p.color;
                ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, p.r * ts), 0, 7); ctx.fill();
                ctx.globalAlpha = 1;
            }
        }
    }

    /* ---------------- HUD / overlay ---------------- */
    function isFrozen() { return helpOpen || cheatsOpen || paused; }
    function armToast() {
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastTimer = 0;
            toastEl.style.opacity = "0";
            toastEl.hidden = true;
        }, Math.max(0, toastDue - Date.now()));
    }
    function toast(text, ms) {
        toastEl.textContent = text;
        toastEl.hidden = false;
        toastEl.style.opacity = "1";
        toastDue = Date.now() + (ms || 1900);
        armToast();
    }
    /* Overlay/pause: simulasi dan timer dijeda; anchor wall-clock digeser saat lanjut. */
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
        acc = 0;
        keys = Object.create(null);
        stick.x = 0; stick.y = 0; stick.id = null;
        if (knobEl) knobEl.style.transform = "translate(0,0)";
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        toastDue += shift;
        if (!toastEl.hidden) armToast();
        lastHud += shift; lastT = 0; acc = 0;
    }
    function syncFreeze() { if (isFrozen()) freezeTimers(); else thawTimers(); }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; paused = false; }
        syncFreeze(); renderHud();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze(); renderHud();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze(); renderHud();
    }
    function restartMatch() {
        helpOpen = false; cheatsOpen = false; paused = false;
        syncFreeze();
        submitAction({ type: "start" });
        renderHud();
    }
    function contextHint() {
        if (!state || state.phase !== "play") return "";
        const p = state.player, me = localPos();
        const key = isTouch ? "AKSI" : "E";
        const bd = Math.hypot(me.x - (state.bin[0] + 0.5), me.y - (state.bin[1] + 0.5));
        if (bd <= SELL_REACH && invTotal(p) > 0) {
            let sum = 0;
            for (let i = 0; i < CROP_IDS.length; i++) sum += p.inv[CROP_IDS[i]] * CROPS[CROP_IDS[i]].sell;
            return key + ": Jual panen (+ " + sum + " koin)";
        }
        const t = frontTile();
        const ch = tileCh(t[0], t[1]);
        const pl = state.plots[t[1] * W + t[0]];
        if (ch === "W" && tool === "can") return key + ": Isi ulang teko";
        if (pl && pl.st === "ripe") return key + ": Panen " + CROPS[pl.crop].name;
        if (pl && pl.st === "planted" && pl.water <= 0) return "Kering! Segera siram";
        if (pl && pl.st === "withered") return key + ": Bersihkan tanaman layu";
        if (tool === "seed" && (ch === "G" || ch === "F")) return "Olah tanah dulu dengan cangkul (1)";
        if (tool === "hoe" && (ch === "G" || ch === "F")) return key + ": Olah tanah";
        if (tool === "seed" && ch === "S" && !pl) return key + ": Tanam " + CROPS[seedSel].name + " (" + CROPS[seedSel].cost + ")";
        return "";
    }
    function updateOverlays() {
        const phase = state ? state.phase : "ready";
        ovReady.hidden = helpOpen || cheatsOpen || paused || phase !== "ready";
        ovOver.hidden = helpOpen || cheatsOpen || paused || phase !== "over";
        ovPause.hidden = helpOpen || cheatsOpen || !paused;
        ovHelp.hidden = !helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        if (pauseLabel) pauseLabel.textContent = paused ? "Lanjut" : "Jeda";
        pauseBtn.setAttribute("aria-label", paused ? "Lanjut" : "Jeda");
        pauseBtn.setAttribute("title", paused ? "Lanjut (P)" : "Jeda (P)");
        if (pauseIcon.dataset.state !== String(paused)) {
            pauseIcon.dataset.state = String(paused);
            pauseIcon.innerHTML = iconSVG(paused ? "play" : "pause", { size: 14 });
        }
        /* Overlay mengubah tinggi board — ukur ulang kanvas hanya saat visibility berubah. */
        const nextKey = [ovReady.hidden, ovOver.hidden, ovPause.hidden, ovHelp.hidden, ovCheats.hidden].join("");
        if (nextKey !== overlayKey) { overlayKey = nextKey; resize(); }
    }
    function renderHud() {
        updateOverlays();
        const startBtns = qa("[data-startbtn]");
        for (let i = 0; i < startBtns.length; i++) {
            startBtns[i].disabled = false;
            if (startBtns[i].dataset.label) startBtns[i].textContent = startBtns[i].dataset.label;
        }
        const tools = qa("[data-tool]");
        for (let i = 0; i < tools.length; i++) tools[i].classList.toggle("sel", tools[i].dataset.tool === tool);
        seedDot.style.background = CROPS[seedSel].color;
        seedLabel.textContent = CROPS[seedSel].name + " \u00b7 " + CROPS[seedSel].cost;
        if (!state) {
            statusEl.textContent = "Menghubungkan...";
            return;
        }
        const p = state.player;
        hudMoney.textContent = String(p.money);
        hudTime.textContent = String(Math.max(0, Math.ceil(state.remain / 1000)));
        hudCan.textContent = String(state.cheats.water ? "\u221e" : p.can);
        const invBits = [];
        for (let i = 0; i < CROP_IDS.length; i++) {
            const id = CROP_IDS[i];
            if (p.inv[id] > 0) invBits.push('<i class="ofa-dot" style="background:' + CROPS[id].color + '"></i>' + p.inv[id]);
        }
        hudInv.hidden = invBits.length === 0;
        hudInv.innerHTML = invBits.join("&nbsp;&nbsp;");
        statusEl.textContent = state.phase === "play" ? "Bermain" : (state.phase === "over" ? "Selesai" : "Siap");
        if (statusDot) statusDot.style.background = state.phase === "play" ? "#22c55e" : (state.phase === "over" ? "#ef4444" : "#9ca3af");
        worldEl.textContent = "Dunia #" + state.seed + " \u00b7 lolos uji bisa dimenangkan (uji ke-" + state.worldAttempts + ", simulasi target tercapai " + sec(ECON.ms) + " dtk)";
        const bestText = best ? "Rekor menang tercepat: " + best + " dtk" : "Belum ada rekor kemenangan";
        bestEl.textContent = bestText;
        bestEl2.textContent = bestText;
        const hint = contextHint();
        hintEl.hidden = !hint;
        hintEl.textContent = hint;
        if (state.phase === "over" && state.result) {
            const r = state.result;
            overTitle.textContent = r.win ? "Panen raya! Kamu menang" : "Musim berakhir";
            overTitle.className = r.win ? "ofa-win" : "ofa-lose";
            overReason.textContent =
                r.reason === "cheat" ? "Dimenangkan lewat cheat." :
                    r.win ? "Target " + TARGET + " koin tercapai dalam " + sec(state.elapsed) + " detik." :
                        "Kamu mengumpulkan " + p.money + " dari target " + TARGET + " koin. Coba lagi dengan strategi lain.";
            overScore.textContent = p.name + ": " + p.money + " koin / target " + TARGET + (state.cheated ? " \u00b7 (cheat aktif, rekor tidak dicatat)" : "");
        }
        if (cheatNote) cheatNote.textContent = "Mempermudah permainan. Permainan ditandai cheat - rekor tidak dicatat.";
        const cstates = qa("[data-cstate]");
        for (let i = 0; i < cstates.length; i++) {
            const id = cstates[i].dataset.cstate;
            const on = !!state.cheats[id];
            const em = cstates[i].querySelector("em");
            if (em) em.textContent = on ? "Aktif" : "Mati";
            cstates[i].classList.toggle("on", on);
        }
    }

    /* ---------------- loop utama ---------------- */
    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(100, lastT ? t - lastT : 16);
        lastT = t;
        if (!isFrozen()) {
            if (state && state.phase === "play") {
                acc += dt;
                while (acc >= SIM_MS) { simStep(SIM_MS); acc -= SIM_MS; }
            } else acc = 0;
            updateParticles(dt);
            updateDisp(dt);
        }
        draw(t);
        if (t - lastHud > 150) { lastHud = t; renderHud(); }
    }

    /* ---------------- event: klik / sentuh ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartMatch(); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) {
            submitAction({ type: "cheat", id: cheatBtn.dataset.cheat });
            cheatBtn.blur();
            return;
        }
        if (isFrozen()) return;
        const toolBtn = t.closest("[data-tool]");
        if (toolBtn) { setTool(toolBtn.dataset.tool); toolBtn.blur(); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === "start") { submitAction({ type: "start" }); }
        else if (act === "seedcycle") cycleSeed();
        btn.blur();
    }
    function canvasTile(e) {
        const r = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - r.left + cam.x) / cam.ts);
        const y = Math.floor((e.clientY - r.top + cam.y) / cam.ts);
        return inB(x, y) ? [x, y] : null;
    }
    function onCanvasDown(e) {
        if (e.button != null && e.button !== 0) return;
        if (!state || state.phase !== "play" || isFrozen()) return;
        const t = canvasTile(e);
        if (t) submitUseAt(t[0], t[1]);
    }
    function onCanvasMove(e) {
        if (e.pointerType && e.pointerType !== "mouse") return;
        hoverTile = canvasTile(e);
    }
    function onCanvasLeave() { hoverTile = null; }
    function onPanelContext(e) { e.preventDefault(); }
    function stickSet(e) {
        const r = stickEl.getBoundingClientRect();
        let dx = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.38);
        let dy = (e.clientY - (r.top + r.height / 2)) / (r.height * 0.38);
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        stick.x = dx; stick.y = dy;
        knobEl.style.transform = "translate(" + (dx * 30) + "px," + (dy * 30) + "px)";
    }
    function onStickDown(e) {
        e.preventDefault();
        if (isFrozen()) return;
        stick.id = e.pointerId;
        if (stickEl.setPointerCapture) { try { stickEl.setPointerCapture(e.pointerId); } catch (err) { } }
        stickSet(e);
    }
    function onStickMove(e) { if (stick.id === e.pointerId) stickSet(e); }
    function onStickUp(e) {
        if (stick.id !== e.pointerId) return;
        stick.id = null; stick.x = 0; stick.y = 0;
        knobEl.style.transform = "translate(0,0)";
    }
    function onUseDown(e) { e.preventDefault(); if (!isFrozen()) frontUse(); }

    /* ---------------- event: keyboard ---------------- */
    const MOVE_KEYS = {
        ArrowLeft: "left", KeyA: "left",
        ArrowRight: "right", KeyD: "right",
        ArrowUp: "up", KeyW: "up",
        ArrowDown: "down", KeyS: "down",
    };
    function onKey(e) {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
        if (e.repeat && !MOVE_KEYS[e.code]) return;
        /* Prioritas: help → cheats → pause → Escape → aksi game. */
        if (e.code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (e.code === "Escape" || e.code === "Enter" || e.code === "NumpadEnter" || e.code === "KeyP") { toggleHelp(false); e.preventDefault(); }
            return;
        }
        if (e.code === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (e.code === "Escape" || e.code === "Enter" || e.code === "NumpadEnter" || e.code === "KeyP") { toggleCheats(false); e.preventDefault(); }
            return;
        }
        if (e.code === "KeyP") { togglePause(); e.preventDefault(); return; }
        if (e.code === "Escape") { if (paused) togglePause(false); e.preventDefault(); return; }
        if (e.code === "KeyR") { restartMatch(); e.preventDefault(); return; }
        if (isFrozen()) return;
        const mv = MOVE_KEYS[e.code];
        if (mv) { keys[mv] = true; e.preventDefault(); return; }
        if (e.code === "Space" || e.code === "KeyE") { e.preventDefault(); frontUse(); return; }
        if (e.code === "Tab" || e.code === "KeyQ") { e.preventDefault(); cycleSeed(); return; }
        if (e.code >= "Digit1" && e.code <= "Digit4") { setTool(TOOL_IDS[Number(e.code.slice(5)) - 1]); return; }
        if (e.code === "Enter" || e.code === "NumpadEnter") {
            if (state && state.phase !== "play") submitAction({ type: "start" });
            e.preventDefault();
        }
    }
    function onKeyUp(e) {
        const mv = MOVE_KEYS[e.code];
        if (mv) keys[mv] = false;
    }
    function onBlur() { keys = Object.create(null); stick.x = 0; stick.y = 0; stick.id = null; if (knobEl) knobEl.style.transform = "translate(0,0)"; }

    root.addEventListener("click", handleClick);
    canvas.addEventListener("pointerdown", onCanvasDown);
    canvas.addEventListener("pointermove", onCanvasMove);
    canvas.addEventListener("pointerleave", onCanvasLeave);
    panelEl.addEventListener("contextmenu", onPanelContext);
    stickEl.addEventListener("pointerdown", onStickDown);
    stickEl.addEventListener("pointermove", onStickMove);
    stickEl.addEventListener("pointerup", onStickUp);
    stickEl.addEventListener("pointercancel", onStickUp);
    useBtn.addEventListener("pointerdown", onUseDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    let resizeObs = null;
    if (typeof ResizeObserver === "function") {
        resizeObs = new ResizeObserver(resize);
        resizeObs.observe(panelEl);
    } else {
        window.addEventListener("resize", resize);
    }
    resize();

    /* ---------------- state awal (singleplayer) ---------------- */
    state = newMatch(randSeed());
    syncFreeze();
    renderHud();
    raf = requestAnimationFrame(frame);

    /* ---------------- destroy ---------------- */
    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"farming-mini"));
            destroyed = true;
            cancelAnimationFrame(raf);
            clearTimeout(toastTimer);
            root.removeEventListener("click", handleClick);
            canvas.removeEventListener("pointerdown", onCanvasDown);
            canvas.removeEventListener("pointermove", onCanvasMove);
            canvas.removeEventListener("pointerleave", onCanvasLeave);
            panelEl.removeEventListener("contextmenu", onPanelContext);
            stickEl.removeEventListener("pointerdown", onStickDown);
            stickEl.removeEventListener("pointermove", onStickMove);
            stickEl.removeEventListener("pointerup", onStickUp);
            stickEl.removeEventListener("pointercancel", onStickUp);
            useBtn.removeEventListener("pointerdown", onUseDown);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            window.removeEventListener("resize", resize);
            if (resizeObs) resizeObs.disconnect();
            root.replaceChildren();
        },
    };
}