/* ================================================================ */
/* games/zombie-survival.js — Zombie Survival (roguelite, template v2) */
/*                                                                    */
/* - META + mount(root, context) sesuai template baru.                */
/* - Level generator acak per wave, dijamin terhubung (BFS + koridor).*/
/* - Draft skill roguelite: semua skill bisa di-stack tanpa batas.    */
/* - Drop senjata & item, boss zombie dengan serangan telegraph.      */
/* - Zombie punya animasi wind-up -> strike (bukan damage instan),    */
/*   plus knockback saat terpukul bat/senjata.                        */
/* - Coin toss acak "siapa jalan dulu" (player vs horde bot), dan     */
/*   posisi/slot pemain diacak saat multiplayer.                      */
/* - Cheat overlay, virtual controls (mobile), mouse aim (desktop).   */
/*                                                                    */
/* Setelah menyalin file ini: node tools/build-games-manifest.mjs     */
/* ================================================================ */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- zombie-survival (.zs-) ---- */
.zs{--ink:#1c1917;--mut:#78716c;--line:#e7e5e4;--acc:#65a30d;color:var(--ink);width:100%;max-width:900px;margin:0 auto;padding:0 12px calc(12px + env(safe-area-inset-bottom));box-sizing:border-box}
.zs.game-fill{display:flex;flex-direction:column}
.zs *{box-sizing:border-box}
.zs [hidden]{display:none!important}
.zs button{font-family:inherit}
.zs-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--mut);border:1px solid var(--line);background:#fff;border-radius:999px;padding:5px 9px;font-weight:600;line-height:1.4;white-space:nowrap}
.zs-chip b{color:var(--ink);font-weight:800;font-variant-numeric:tabular-nums}
.zs .game-status-dot{width:8px;height:8px;border-radius:50%;background:#a8a29e;display:inline-block;flex:none}
.zs .game-status-dot.live{background:#65a30d;box-shadow:0 0 0 3px #65a30d22}
.zs .game-status-dot.warn{background:#f59e0b}
.zs .game-status-dot.bad{background:#ef4444}
.zs-hp{width:60px;height:6px;border-radius:3px;background:#e7e5e4;overflow:hidden;display:inline-block}
.zs-hp i{display:block;height:100%;border-radius:3px;background:#10b981;transition:width .15s}
.zs .sub{font-size:12.5px;color:var(--mut);margin:0 0 12px;line-height:1.5}
.zs-btnrow{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:0 auto}
.zs-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.zs-arena{position:relative;width:100%;flex:1 1 auto;min-height:0;aspect-ratio:5/4;padding:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#161a15;line-height:0;user-select:none;-webkit-user-select:none}
.zs-board{display:block;width:100%;height:100%;cursor:crosshair;touch-action:none}
.zs-boss{position:absolute;top:10px;left:50%;transform:translateX(-50%);width:min(70%,340px);z-index:3;line-height:1.2}
.zs-boss .nm{font-size:9.5px;font-weight:800;letter-spacing:.16em;color:#e9d5ff;text-align:center;text-shadow:0 1px 2px #000;margin-bottom:3px}
.zs-boss .bar{height:7px;border-radius:4px;background:#ffffff22;border:1px solid #ffffff33;overflow:hidden}
.zs-boss .bar i{display:block;height:100%;background:#a78bfa;transition:width .15s}
.zs-toasts{position:absolute;left:10px;bottom:10px;display:flex;flex-direction:column;gap:5px;z-index:4;pointer-events:none;line-height:1.3;max-width:calc(100% - 20px)}
.zs-toast{background:#ffffffee;border:1px solid var(--line);border-radius:9px;font-size:11px;font-weight:600;padding:5px 10px;box-shadow:0 3px 10px rgba(0,0,0,.08);max-width:270px;color:var(--ink)}
.zs-draft{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:6px}
@media(max-width:420px){.zs-draft{grid-template-columns:1fr}}
.zs-skill{padding:12px 8px;text-align:center}
.zs-skill .ic{font-size:22px;line-height:1.2}
.zs-skill h4{margin:5px 0 2px;font-size:12.5px;font-weight:800}
.zs-skill p{margin:0;font-size:10.5px;color:var(--mut);line-height:1.35}
.zs-skill .rar{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;margin-top:4px}
.zs-skill .lv{display:inline-block;margin-top:6px;font-size:9.5px;font-weight:700;color:var(--mut);border:1px solid var(--line);border-radius:999px;padding:1px 7px}
.zs-skill.picked{border-color:var(--acc);background:#f7fee7}
.zs-skill.dim{opacity:.45;pointer-events:none}
.zs-cheat-item{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-size:11.5px;font-weight:600}
.zs-tgl{border:1px solid var(--line);border-radius:999px;font-size:10px;font-weight:800;min-height:44px;padding:4px 12px;cursor:pointer;background:#f5f5f4;color:var(--mut)}
.zs-tgl.on{background:var(--acc);border-color:var(--acc);color:#fff}
.zs-mini{border:1px solid var(--line);background:#fff;border-radius:10px;font-size:11.5px;font-weight:700;min-height:44px;padding:7px 10px;cursor:pointer;text-align:left;color:var(--ink)}
.zs-mini:hover{border-color:var(--acc);background:#f7fee7}
.zs-pad{display:none;grid-template-columns:repeat(3,46px);grid-template-rows:repeat(2,46px);gap:5px}
.zs-acts{display:none;align-items:center;gap:8px}
.zs.touch .zs-pad{display:grid}
.zs.touch .zs-acts{display:flex}
@media (pointer:coarse){.zs .zs-pad{display:grid}.zs .zs-acts{display:flex}}
.zs-dbtn{width:46px;height:46px;border-radius:10px;border:1px solid var(--line);background:#fff;font-size:16px;color:var(--ink);cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;padding:0;line-height:1}
.zs-dbtn:active{background:#f7fee7;border-color:var(--acc)}
.zs-hit{width:66px;height:66px;border-radius:50%;background:var(--acc);border:none;color:#fff;font-weight:800;font-size:13px;letter-spacing:.04em;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
.zs-hit:active{transform:scale(.94)}
.zs-dashb{width:54px;height:54px;border-radius:50%;border:1.5px solid var(--ink);background:#fff;color:var(--ink);font-weight:800;font-size:10px;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none}
.zs-dashb.cool{opacity:.4}
.zs :focus-visible,.zs button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.zs *{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
.zs.game-fill > .zs-arena{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.zs.game-fill > .zs-arena:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
@media (max-width:640px){.zs{padding-left:8px;padding-right:8px}.zs .gui-body{scrollbar-width:none}.zs .gui-body::-webkit-scrollbar{display:none}.zs .gui-foot{position:static;margin:0;padding:10px 0 0;border-top:1px solid var(--line)}.zs .gui-note{display:none}}
`;


export const META = {
    id: "zombie-survival", // harus sama dengan nama file (tanpa .js)
    name: "Zombie Survival",
    category: "action",
    catLabel: "Action",
    desc: "Roguelite arena: dodge telegraphed attacks, draft endless skill combos, grab weapon drops and survive 5 waves.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="16" r="9"/><path d="M24 25v11"/><path d="M14 30l10-4 10 4"/><path d="M17 12l-3-3M31 12l3-3"/><path d="M20 15h.01M28 15h.01"/><path d="M20 19h8"/></svg>',
    bg: ["#d9f99d", "#a3e635"],
    bestKey: "zombieSurvivalBest",
};

/* ---------------- pure helpers (diexport lewat _test) ---------------- */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* satu langkah chase lurus (dipakai saat line-of-sight bersih) */
function chaseStep(zx, zy, px, py, spd, dt) {
    const dx = px - zx, dy = py - zy;
    const d = hyp(dx, dy);
    if (d < 0.0001) return { x: zx, y: zy };
    return { x: zx + (dx / d) * spd * dt, y: zy + (dy / d) * spd * dt };
}

/* apakah (tx,ty) di dalam busur ayunan menghadap f? */
function inSwingArc(px, py, f, tx, ty, radius, halfDeg) {
    const dx = tx - px, dy = ty - py;
    if (dx * dx + dy * dy > radius * radius) return false;
    let a = Math.atan2(dy, dx) - f;
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return Math.abs(a) <= (halfDeg * Math.PI) / 180;
}

/* ---------------- arena & level generator ---------------- */
const W = 600, H = 480, CELL = 40, COLS = W / CELL, ROWS = H / CELL;
const PADS = [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]];
const PAD_NAMES = ["NW", "NE", "SW", "SE"];

/* Generator level acak yang PASTI bisa diselesaikan:
   - ring pinggir & pad spawn selalu terbuka,
   - flood-fill dari tengah; pad/ring yang terputus disambung koridor L,
   - kantong ruang tertutup ditutup jadi obstacle.
   Hasil: semua sel terbuka saling terhubung => zombie (flow-field BFS)
   selalu bisa mencapai pemain, wave tidak mungkin soft-lock. */
function generateLevel(seed) {
    const rnd = mulberry32(seed);
    const open = new Uint8Array(COLS * ROWS).fill(1);
    const idx = (c, r) => r * COLS + c;
    const cc = COLS >> 1, cr = ROWS >> 1;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
        const nearCenter = Math.abs(c - cc) <= 1 && Math.abs(r - cr) <= 1;
        const pad = PADS.some(([pc, pr]) => pc === c && pr === r);
        if (!border && !nearCenter && !pad && rnd() < 0.17) open[idx(c, r)] = 0;
    }
    const bfs = () => {
        const d = new Int16Array(COLS * ROWS).fill(-1);
        const q = [idx(cc, cr)]; d[q[0]] = 0;
        for (let h = 0; h < q.length; h++) {
            const i = q[h], c = i % COLS, r = (i / COLS) | 0;
            const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (const [dc, dr] of nb) {
                const nc = c + dc, nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
                const ni = idx(nc, nr);
                if (open[ni] && d[ni] < 0) { d[ni] = d[i] + 1; q.push(ni); }
            }
        }
        return d;
    };
    const carve = (c, r) => {
        let x = cc, y = cr;
        while (x !== c) { open[idx(x, y)] = 1; x += Math.sign(c - x); }
        while (y !== r) { open[idx(x, y)] = 1; y += Math.sign(r - y); }
        open[idx(c, r)] = 1;
    };
    let d = bfs();
    for (const [pc, pr] of PADS) if (d[idx(pc, pr)] < 0) carve(pc, pr);
    d = bfs();
    for (let c = 0; c < COLS; c++) for (const r of [0, ROWS - 1]) if (open[idx(c, r)] && d[idx(c, r)] < 0) carve(c, r);
    for (let r = 0; r < ROWS; r++) for (const c of [0, COLS - 1]) if (open[idx(c, r)] && d[idx(c, r)] < 0) carve(c, r);
    d = bfs();
    for (let i = 0; i < open.length; i++) if (open[i] && d[i] < 0) open[i] = 0;
    const cells = [];
    for (let i = 0; i < open.length; i++) if (!open[i]) cells.push(i);
    return { cells, open: Array.from(open) };
}

/* ---------------- data game ---------------- */
const PLAYER_BASE = { hp: 100, spd: 190, r: 12, dashCd: 2, dashDur: 0.16 };
const TOTAL_WAVES = 5;
const WAVE_HEAL = 12;

const WEAPONS = {
    bat: { name: "Bat", kind: "melee", dmg: 16, cd: 0.45, range: 46, half: 55, kb: 180, color: "#fbbf24", glyph: "B" },
    katana: { name: "Katana", kind: "melee", dmg: 22, cd: 0.30, range: 58, half: 62, kb: 150, color: "#e2e8f0", glyph: "K" },
    hammer: { name: "War Hammer", kind: "melee", dmg: 40, cd: 0.85, range: 52, half: 75, kb: 340, color: "#94a3b8", glyph: "H" },
    spear: { name: "Spear", kind: "melee", dmg: 26, cd: 0.50, range: 86, half: 22, kb: 230, color: "#fb923c", glyph: "S" },
    pistol: { name: "Pistol", kind: "gun", dmg: 14, cd: 0.26, speed: 430, ammo: 48, spread: 0.05, kb: 120, color: "#60a5fa", glyph: "P" },
    shotgun: { name: "Shotgun", kind: "gun", dmg: 9, cd: 0.85, speed: 400, ammo: 20, spread: 0.30, pellets: 5, kb: 260, color: "#f472b6", glyph: "G" },
    smg: { name: "SMG", kind: "gun", dmg: 7, cd: 0.11, speed: 460, ammo: 110, spread: 0.14, kb: 80, color: "#34d399", glyph: "M" },
    rifle: { name: "Rail Rifle", kind: "gun", dmg: 34, cd: 0.70, speed: 560, ammo: 14, spread: 0.01, pierce: 3, kb: 200, color: "#a78bfa", glyph: "R" },
};
const WEAPON_KEYS = Object.keys(WEAPONS);

const RARITY = {
    common: { w: 6, c: "#a8a29e", label: "Common" },
    rare: { w: 3, c: "#38bdf8", label: "Rare" },
    epic: { w: 1.2, c: "#a78bfa", label: "Epic" },
};

/* Semua skill repeatable: stack tanpa batas, kombinasi tak terbatas. */
const SKILLS = [
    { id: "power", name: "Brutal Swings", icon: "\u2694\uFE0F", rarity: "common", desc: "+18% damage (stacks)." },
    { id: "swift", name: "Swift Feet", icon: "\u{1F45F}", rarity: "common", desc: "+8% move speed (stacks)." },
    { id: "wide", name: "Wide Arc", icon: "\u{1F319}", rarity: "common", desc: "+10\u00B0 swing arc & +5 reach." },
    { id: "vital", name: "Vitality", icon: "\u2764\uFE0F", rarity: "common", desc: "+20 max HP and heal 20." },
    { id: "frenzy", name: "Frenzy", icon: "\u{1F525}", rarity: "common", desc: "Attack cooldown \u00D70.90." },
    { id: "force", name: "Heavy Hands", icon: "\u{1F4A2}", rarity: "common", desc: "+35% knockback force." },
    { id: "magnet", name: "Magnet", icon: "\u{1F9F2}", rarity: "common", desc: "+50% pickup radius." },
    { id: "lucky", name: "Scavenger", icon: "\u{1F340}", rarity: "common", desc: "+10% loot drop chance." },
    { id: "dash", name: "Quickstep", icon: "\u{1F4A8}", rarity: "common", desc: "Dash cooldown \u00D70.85." },
    { id: "gold", name: "Bounty", icon: "\u{1FA99}", rarity: "common", desc: "+25% score gain." },
    { id: "vamp", name: "Vampirism", icon: "\u{1FA78}", rarity: "rare", desc: "+2 HP per kill." },
    { id: "crit", name: "Deadeye", icon: "\u{1F3AF}", rarity: "rare", desc: "+8% crit chance (\u00D72 damage)." },
    { id: "thorns", name: "Thorns", icon: "\u{1F335}", rarity: "rare", desc: "Attackers take 5 damage." },
    { id: "burn", name: "Ember Edge", icon: "\u{1F525}", rarity: "rare", desc: "Hits burn: +3 dps for 2s." },
    { id: "frost", name: "Frost Bite", icon: "\u2744\uFE0F", rarity: "rare", desc: "Hits slow +15% (max 60%)." },
    { id: "regen", name: "Adrenaline", icon: "\u{1F489}", rarity: "rare", desc: "+0.6 HP/s regen." },
    { id: "boom", name: "Corpse Bomb", icon: "\u{1F4A3}", rarity: "epic", desc: "Kills explode: 12 AoE damage." },
    { id: "wind", name: "Second Wind", icon: "\u{1F607}", rarity: "epic", desc: "+1 revive per run." },
    { id: "orbit", name: "Orbit Blade", icon: "\u{1F5E1}\uFE0F", rarity: "epic", desc: "+1 orbiting blade." },
];
const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

function computeStats(sk) {
    const n = (k) => sk[k] || 0;
    return {
        dmgMul: Math.pow(1.18, n("power")),
        spdMul: Math.min(2.2, Math.pow(1.08, n("swift"))),
        arcAdd: 10 * n("wide"),
        rangeAdd: 5 * n("wide"),
        maxHp: PLAYER_BASE.hp + 20 * n("vital"),
        cdMul: Math.max(0.25, Math.pow(0.9, n("frenzy"))),
        vamp: 2 * n("vamp"),
        crit: Math.min(1, 0.08 * n("crit")),
        thorns: 5 * n("thorns"),
        kbMul: 1 + 0.35 * n("force"),
        pickup: 30 * (1 + 0.5 * n("magnet")),
        boom: 12 * n("boom"),
        boomR: 40 + 4 * n("boom"),
        burnDps: 3 * n("burn"),
        slow: Math.min(0.6, 0.15 * n("frost")),
        revives: n("wind"),
        orbits: n("orbit"),
        dropBonus: 0.1 * n("lucky"),
        dashCd: Math.max(0.5, PLAYER_BASE.dashCd * Math.pow(0.85, n("dash"))),
        regen: 0.6 * n("regen"),
        scoreMul: 1 + 0.25 * n("gold"),
    };
}

/* draft 3 skill unik, bobot rarity */
function pickDraft(rnd) {
    const pool = SKILLS.slice();
    const out = [];
    while (out.length < 3 && pool.length) {
        let tot = 0;
        for (const s of pool) tot += RARITY[s.rarity].w;
        let roll = rnd() * tot;
        let i = 0;
        for (; i < pool.length; i++) { roll -= RARITY[pool[i].rarity].w; if (roll <= 0) break; }
        i = Math.min(i, pool.length - 1);
        out.push(pool[i].id);
        pool.splice(i, 1);
    }
    return out;
}

const WAVES = [
    { count: 5, hp: 30, spd: 56, mix: { walker: 1 }, boss: false },
    { count: 7, hp: 34, spd: 60, mix: { walker: 0.7, runner: 0.3 }, boss: false },
    { count: 9, hp: 38, spd: 64, mix: { walker: 0.55, runner: 0.3, brute: 0.15 }, boss: false },
    { count: 11, hp: 44, spd: 68, mix: { walker: 0.45, runner: 0.35, brute: 0.2 }, boss: false },
    { count: 8, hp: 46, spd: 70, mix: { walker: 0.5, runner: 0.3, brute: 0.2 }, boss: true },
];

const ZTYPES = {
    walker: { r: 12, hpMul: 1, spdMul: 1, dmg: 9, fill: "#8fae4e", stroke: "#3f5222", score: 10, windup: 0.5, kbRes: 1 },
    runner: { r: 10, hpMul: 0.6, spdMul: 1.55, dmg: 7, fill: "#c9cf4a", stroke: "#5c5f1d", score: 12, windup: 0.34, kbRes: 1.15 },
    brute: { r: 17, hpMul: 2.4, spdMul: 0.68, dmg: 14, fill: "#5f7a3d", stroke: "#2c3a1c", score: 18, windup: 0.65, kbRes: 0.5 },
    boss: { r: 24, hpMul: 1, spdMul: 1, dmg: 22, fill: "#8b5cf6", stroke: "#ddd6fe", score: 250, windup: 0.7, kbRes: 0.85 },
};
const BOSS_HP = 380;

const ITEM_TYPES = [
    { id: "gem", w: 32 },
    { id: "medkit", w: 22 },
    { id: "ammo", w: 16 },
    { id: "coffee", w: 12 },
    { id: "shield", w: 10 },
    { id: "nuke", w: 5 },
];

/* ---------------- campaign (100 handcrafted + endless 101+) ---------------- */
const CAMPAIGN_KEY = "zombieSurvivalCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_TOTAL = 100;
const LEGACY_BEST_KEY = "zombieSurvivalBest";

function makeWaveSpec(count, hp, spd, mix, boss, eliteChance, pace) {
    return {
        count: Math.max(1, count | 0),
        hp: Math.max(10, hp | 0),
        spd: Math.max(30, spd | 0),
        mix: Object.assign({}, mix),
        boss: !!boss,
        eliteChance: Math.max(0, Math.min(0.6, eliteChance || 0)),
        pace: Math.max(0.28, pace || 0.6),
    };
}

function buildCampaignLevels() {
    const levels = [];
    const push = (id, name, arenaSeed, waves, target, note) => {
        levels.push({ id, name, arenaSeed: arenaSeed >>> 0, waves, target, note: note || "" });
    };
    for (let i = 1; i <= CAMPAIGN_TOTAL; i++) {
        const t = (i - 1) / 99; // 0..1
        const band =
            i <= 10 ? 0 : i <= 20 ? 1 : i <= 30 ? 2 : i <= 40 ? 3 : i <= 50 ? 4 :
            i <= 60 ? 5 : i <= 70 ? 6 : i <= 80 ? 7 : i <= 90 ? 8 : 9;
        const boss = i === 20 || i === 40 || i === 60 || i === 80 || i === 100;
        const baseCount = 4 + Math.floor(i * 0.10) + (boss ? 2 : 0);
        const count = Math.min(18, baseCount);
        const hp = Math.round(24 + i * 0.55 + (boss ? 8 : 0));
        const spd = Math.round(48 + i * 0.42 + (band >= 5 ? 4 : 0));
        const eliteChance = i < 15 ? 0 : Math.min(0.35, 0.04 + (i - 15) * 0.0035);

        let mix;
        if (i <= 10) mix = { walker: 1 };
        else if (i <= 20) mix = { walker: 0.72, runner: 0.28 };
        else if (i <= 35) mix = { walker: 0.58, runner: 0.27, brute: 0.15 };
        else if (i <= 55) mix = { walker: 0.45, runner: 0.35, brute: 0.20 };
        else if (i <= 75) mix = { walker: 0.38, runner: 0.36, brute: 0.26 };
        else mix = { walker: 0.30, runner: 0.38, brute: 0.32 };

        // Handcrafted curve tweaks for specific milestones/variety.
        let name = "Outbreak " + i;
        let arenaSeed = (0xC0DE000 + i * 1013 + band * 77) >>> 0;
        let pace = Math.max(0.34, 0.72 - i * 0.0028);
        let target = { type: "clear", kills: count + (boss ? 1 : 0) };

        if (i === 1) { name = "First Bite"; mix = { walker: 1 }; }
        else if (i === 2) { name = "Dead Alley"; }
        else if (i === 3) { name = "Cornered"; pace = 0.66; }
        else if (i === 5) { name = "Supply Run"; mix = { walker: 0.85, runner: 0.15 }; }
        else if (i === 10) { name = "Night Shift"; pace = 0.58; }
        else if (i === 15) { name = "Fast Lanes"; mix = { walker: 0.45, runner: 0.55 }; pace = 0.5; }
        else if (i === 20) { name = "Abomination Gate"; }
        else if (i === 25) { name = "Heavy Steps"; mix = { walker: 0.35, runner: 0.2, brute: 0.45 }; }
        else if (i === 30) { name = "Crossfire"; pace = 0.46; }
        else if (i === 33) { name = "Broken Blockade"; arenaSeed = (arenaSeed ^ 0x33AA55) >>> 0; }
        else if (i === 40) { name = "Boss Yard"; }
        else if (i === 50) { name = "Halfway Hell"; mix = { walker: 0.34, runner: 0.36, brute: 0.30 }; pace = 0.42; }
        else if (i === 60) { name = "Warlord Pit"; }
        else if (i === 66) { name = "No Safe Corner"; arenaSeed = (arenaSeed ^ 0x66CC99) >>> 0; pace = 0.4; }
        else if (i === 75) { name = "Riot Swarm"; mix = { walker: 0.25, runner: 0.45, brute: 0.30 }; }
        else if (i === 80) { name = "Tyrant Block"; }
        else if (i === 90) { name = "Last District"; pace = 0.36; }
        else if (i === 99) { name = "The Brink"; mix = { walker: 0.22, runner: 0.4, brute: 0.38 }; pace = 0.34; }
        else if (i === 100) { name = "The Abomination's Hold"; }

        // Slight handcrafted variation so levels are not a flat formula.
        const countVar = (i % 5 === 0) ? 1 : (i % 7 === 0 ? -1 : 0);
        const hpVar = (i % 4 === 0) ? 4 : (i % 3 === 0 ? -2 : 0);
        const spdVar = (i % 6 === 0) ? 4 : (i % 5 === 0 ? -3 : 0);
        const finalCount = Math.max(4, Math.min(20, count + countVar + (boss ? 1 : 0)));
        const finalHp = Math.max(20, hp + hpVar);
        const finalSpd = Math.max(45, Math.min(112, spd + spdVar));

        const wave = makeWaveSpec(finalCount, finalHp, finalSpd, mix, boss, eliteChance, pace);
        // Add a short prelude wave for some later levels to preserve roguelite rhythm.
        const waves = [];
        if (i >= 35 && i % 10 !== 0 && i % 3 === 0) {
            const preCount = Math.max(3, Math.floor(finalCount * 0.45));
            waves.push(makeWaveSpec(preCount, Math.max(20, finalHp - 8), Math.max(45, finalSpd - 6), { walker: Math.max(0.2, (mix.walker || 0) + 0.15), runner: mix.runner || 0, brute: Math.max(0, (mix.brute || 0) - 0.1) }, false, Math.max(0, eliteChance - 0.05), Math.min(0.9, pace + 0.08)));
        }
        waves.push(wave);
        if (boss && i !== 100) {
            // Boss scenarios: one extra pressure wave feel by slightly increasing boss wave count is already in wave.
        }
        const killTarget = waves.reduce((a, w) => a + w.count + (w.boss ? 1 : 0), 0);
        target = { type: "clear", kills: killTarget };

        push(i, name, arenaSeed, waves, target, "band-" + band);
    }
    return levels;
}

const LEVELS = buildCampaignLevels();

function loadCampaign() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY));
        if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
            return {
                schemaVersion: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, raw.unlocked | 0)),
                bestLevel: Math.max(0, raw.bestLevel | 0),
                bestScore: Math.max(0, raw.bestScore | 0),
            };
        }
    } catch (e) { /* ignore */ }
    // Old best key is intentionally ignored to reset legacy random/progress.
    return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}
function saveCampaign(c) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schemaVersion: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, c.unlocked | 0),
            bestLevel: Math.max(0, c.bestLevel | 0),
            bestScore: Math.max(0, c.bestScore | 0),
        }));
    } catch (e) { /* ignore */ }
}

function generateEndlessLevel(levelNum) {
    const n = Math.max(CAMPAIGN_TOTAL + 1, levelNum | 0);
    const tier = n - CAMPAIGN_TOTAL;
    const r = mulberry32((n * 2654435761) >>> 0);
    const boss = n % 10 === 0;
    const count = Math.min(24, 12 + Math.floor(tier * 0.35) + ((r() * 3) | 0) + (boss ? 2 : 0));
    const hp = Math.min(140, Math.round(72 + tier * 1.4 + r() * 10));
    const spd = Math.min(128, Math.round(86 + tier * 0.7 + r() * 8));
    const eliteChance = Math.min(0.45, 0.18 + tier * 0.002);
    const pace = Math.max(0.26, 0.42 - tier * 0.0015);
    const roll = r();
    const mix = roll < 0.33
        ? { walker: 0.28, runner: 0.42, brute: 0.30 }
        : roll < 0.66
            ? { walker: 0.22, runner: 0.34, brute: 0.44 }
            : { walker: 0.18, runner: 0.46, brute: 0.36 };
    const waves = [];
    const pre = 1 + ((tier / 25) | 0) > 1 ? 1 : (n % 3 === 0 ? 1 : 0);
    if (pre) {
        const preCount = Math.max(4, Math.floor(count * 0.45));
        waves.push(makeWaveSpec(preCount, Math.max(28, hp - 14), Math.max(50, spd - 10), { walker: 0.4, runner: 0.35, brute: 0.25 }, false, Math.max(0.05, eliteChance - 0.08), Math.min(0.8, pace + 0.1)));
    }
    waves.push(makeWaveSpec(count, hp, spd, mix, boss, eliteChance, pace));
    const killTarget = waves.reduce((a, w) => a + w.count + (w.boss ? 1 : 0), 0);
    return {
        id: n,
        name: boss ? "Endless Boss " + tier : "Endless Swarm " + tier,
        arenaSeed: ((n * 1103515245 + 12345) >>> 0),
        waves,
        target: { type: "clear", kills: killTarget },
        endless: true,
    };
}

function getLevelDef(levelNum) {
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_TOTAL) return LEVELS[n - 1];
    return generateEndlessLevel(n);
}

function totalWavesForLevel(levelDef) {
    return levelDef && Array.isArray(levelDef.waves) ? levelDef.waves.length : 1;
}

export const _test = {
    clamp, chaseStep, inSwingArc, mulberry32, generateLevel, computeStats, pickDraft,
    WAVES, WEAPONS, SKILLS, ZTYPES, TOTAL_WAVES, W, H, CELL, COLS, ROWS, PADS,
    LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, getLevelDef, generateEndlessLevel, makeWaveSpec, totalWavesForLevel,
};

/* ================================================================ */
/* mount — sesuai template baru                                      */
/* ================================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"zombie-survival"), GAME_CSS);
    const { onExit = () => { } } = context;

    const NS = "http://www.w3.org/2000/svg";
    const PALETTES = [
        { body: "#3b82f6", edge: "#bfdbfe", hood: "#1d4ed8", name: "Blue" },
        { body: "#f97316", edge: "#fed7aa", hood: "#c2410c", name: "Orange" },
    ];

    /* ---------------- shell (minimal UI) ---------------- */
    const CHEAT_TOGGLES = [["god", "God mode"], ["onehit", "One-hit kills"], ["ammo", "Infinite ammo"], ["slowmo", "Slow motion \u00D70.5"], ["freeze", "Freeze zombies"]];
    const CHEAT_ACTIONS = [["heal", "Full heal (team)"], ["score", "+500 score"], ["skip", "Clear current wave"], ["boss", "Spawn boss"], ["weapon", "Cycle weapon"], ["skill", "+1 random skill"], ["level", "Reroll layout"]];
    const ui = createGameShell(root, {
      prefix: "zs",
      boardClass: "zs-arena",
      category: META.category,
      hud: { hiddenChips: ["combo"] },
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "zs-board", "data-el": "board", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet" }, board);
          const world = mk("g", { "data-el": "world" }, svg);
          mk("rect", { x: 0, y: 0, width: W, height: H, fill: "#171b16" }, world);
          mk("rect", { x: 1, y: 1, width: W - 2, height: H - 2, rx: 10, fill: "none", stroke: "#ffffff12", "stroke-width": 2 }, world);
          for (const ref of ["dots", "obst", "items", "rings", "shots", "zombies", "swings", "players", "pops"]) mk("g", { "data-el": ref }, world);
          mk("circle", { "data-el": "aim", r: 6, fill: "none", stroke: "#a3e635", "stroke-width": 1.5, opacity: 0 }, world);
          mk("text", { "data-el": "banner", x: W / 2, y: 218, "font-size": 30, "font-weight": 800, "letter-spacing": 4, fill: "#fff", "text-anchor": "middle", opacity: 0, "font-family": "inherit" }, svg);
          mk("text", { "data-el": "bannerSub", x: W / 2, y: 246, "font-size": 12.5, fill: "#d6d3d1", "text-anchor": "middle", opacity: 0, "font-family": "inherit" }, svg);
          const boss = mk("div", { class: "zs-boss", "data-el": "boss", hidden: "" }, board);
          mk("div", { class: "nm", text: "THE ABOMINATION" }, boss);
          const bar = mk("div", { class: "bar" }, boss);
          const bossFill = mk("i", { "data-el": "bossFill", style: "width:100%" }, bar);
          mk("div", { class: "zs-toasts", "data-el": "toasts" }, board);
          return { svg, boss, bossFill };
        },
      },
      overlays: {
        start: {
          title: "Zombie Survival",
          body: `<p class="sub">Campaign 100 level: setiap level adalah skenario arena/wave terkurasi dengan objective clear. Bersihkan wave, ambil draft skill (stack tanpa batas), lalu lanjut ke level berikutnya. Level 100 adalah milestone boss, level 101+ masuk endless generator deterministik.</p><p class="sub" data-el="startProg"></p>`,
          actions: [
            { label: "Start / Continue", variant: "gui-primary", attrs: ' data-act="start"' },
            { label: "Level 1", variant: "ghost", attrs: ' data-act="start1"' },
            { label: "How to play", variant: "ghost", attrs: ' data-act="help"' },
          ],
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        draft: {
          title: "Choose a skill",
          wide: true,
          body: '<p class="sub" data-el="draftSub">Wave cleared!</p><div class="gui-grid" data-el="draftCards"></div>',
          footHTML: '<div class="gui-foot"><p class="sub" style="margin:0" data-el="draftWait"></p></div>',
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", paragraphs: [
              "Campaign mode: 100 handcrafted levels. Setiap level adalah skenario arena/wave terkurasi (objective: clear). Level 100 adalah milestone boss; level 101+ lanjut ke endless generator deterministik (seeded).",
            ] },
            { title: "Desktop controls", items: [
              '<span class="gui-kbd">WASD</span> / <span class="gui-kbd">\u2190\u2191\u2192\u2193</span> move · mouse to aim',
              '<span class="gui-kbd">Click</span> / <span class="gui-kbd">Space</span> attack (hold to auto-attack)',
              '<span class="gui-kbd">Shift</span> / right-click dash (brief invulnerability)',
              '<span class="gui-kbd">1\u20133</span> pick skill · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile controls", items: [
              "D-pad to move · <b>HIT</b> to attack (auto-aims at the nearest zombie) · <b>DASH</b> to dodge.",
            ] },
            { title: "Combat", items: [
              "Zombies raise their arms and show a red <b>!</b> before striking — step away or dash during the wind-up.",
              "Your hits knock zombies back and interrupt their wind-ups.",
              "The boss telegraphs a <b>stomp ring</b> and a <b>charge lane</b>, and summons minions. Keep moving.",
            ] },
            { title: "Roguelite draft", items: [
              "After each cleared wave/level pick 1 of 3 skills. Every skill stacks without limit — combine burn + frost + corpse bombs + orbit blades…",
            ] },
            { title: "Loot", items: [
              "Weapons: Katana, War Hammer, Spear, Pistol, Shotgun, SMG, Rail Rifle (guns use ammo; empty guns revert to the bat).",
              "Items: medkit, ammo box, gem (score), coffee (speed), shield (blocks 2 hits), nuke (clears the screen).",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Using cheats marks the run — best score won't be saved."],
          toggles: CHEAT_TOGGLES.map(([key, label]) => ({ key: "cheat-t", value: key, label })),
          cardActions: CHEAT_ACTIONS.map(([key, label]) => ({ key: "cheat-a", value: key, label })),
          note: "Press C to toggle cheats",
        },
        over: {
          title: '<span data-el="ovTitle">Game over</span>',
          body: '<p class="sub" data-el="ovSub"></p><div class="gui-stats" data-el="ovStats"></div><p class="sub" style="margin:0" data-el="ovCheat"></p>',
          primary: "Play again", primaryAction: "start",
          actions: [{ label: "Exit game", attrs: " data-exit" }],
        },
      },
      pad: {
        build(padEl, { mk }) {
          const controls = mk("div", { class: "zs-controls" }, padEl);
          const dpad = mk("div", { class: "zs-pad", "data-el": "pad" }, controls);
          for (const [dir, glyph, col, row, label] of [
            ["up", "\u25B2", 2, 1, "Up"],
            ["left", "\u25C0", 1, 2, "Left"],
            ["down", "\u25BC", 2, 2, "Down"],
            ["right", "\u25B6", 3, 2, "Right"],
          ]) {
            mk("button", {
              class: "zs-dbtn", type: "button", "data-dir": dir,
              style: `grid-column:${col};grid-row:${row}`,
              "aria-label": label, text: glyph,
            }, dpad);
          }
          const acts = mk("div", { class: "zs-acts" }, controls);
          mk("button", { class: "zs-dashb", type: "button", "data-act": "dash", "data-el": "dashBtn", "aria-label": "Dash", text: "DASH" }, acts);
          mk("button", { class: "zs-hit", type: "button", "data-act": "hit", "data-el": "hitBtn", "aria-label": "Attack", text: "HIT" }, acts);
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelectorAll("[data-gui-hud] [data-hud]").forEach((n) => { n.dataset.el = n.dataset.hud; });
    const hudElAlias = { cheats: "cheatBtn", pause: "pauseBtn", restart: "restartBtn" };
    root.querySelectorAll("[data-gui-hud] [data-ui-action]").forEach((b) => {
        const alias = hudElAlias[b.dataset.uiAction];
        if (alias) b.dataset.el = alias;
    });
    const R = {};
    for (const el of root.querySelectorAll("[data-el]")) R[el.dataset.el] = el;
    const OV = {};
    for (const el of root.querySelectorAll("[data-ov]")) OV[el.dataset.ov] = el;
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");
    const vis = (el, on) => (on ? el.removeAttribute("hidden") : el.setAttribute("hidden", ""));
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };

    /* ---------------- state ---------------- */
    let sim = null;
    let view = null;
    let curV = null;
    let rng = Math.random;
    let navOpen = new Uint8Array(COLS * ROWS).fill(1);
    let field = new Int16Array(COLS * ROWS).fill(-1);
    let fieldT = 0;
    const cheats = { god: false, onehit: false, ammo: false, slowmo: false, freeze: false };
    let helpOpen = true, cheatsOpen = false, overlayAutoPaused = false, pauseStamp = 0;
    let campaign = loadCampaign();
    let best = campaign.bestScore || 0;
    try { void localStorage.getItem(LEGACY_BEST_KEY); } catch (e) { /* ignore */ }
    let mounted = true, raf = 0, lastT = 0;
    let attackHeldMouse = false, attackHeldKey = false, attackHeldTouch = false;
    const keys = { up: false, down: false, left: false, right: false };
    const padPointers = new Map();
    let aimPos = null, aimMode = "auto";
    const zEls = new Map(), pEls = new Map(), iEls = new Map(), sEls = new Map();
    const popEls = new Map(), ringEls = new Map(), swingEls = new Map();
    let obstSig = "", draftSig = "", toastSig = "";
    let toastList = [];
    let audio = null, muted = false;
    const sfxLast = {};

    /* ---------------- audio (synth kecil, tanpa aset) ---------------- */
    function sfx(kind) {
        if (muted) return;
        const now = performance.now();
        if (sfxLast[kind] && now - sfxLast[kind] < 60) return;
        sfxLast[kind] = now;
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === "suspended") audio.resume();
            const P = {
                hit: [220, 0.06, "square", 0.05], kill: [160, 0.12, "sawtooth", 0.05],
                hurt: [110, 0.18, "sawtooth", 0.07], pick: [520, 0.09, "sine", 0.06],
                dash: [340, 0.08, "sine", 0.05], wave: [440, 0.25, "triangle", 0.06],
                boss: [80, 0.4, "sawtooth", 0.08], click: [600, 0.04, "sine", 0.04],
                win: [660, 0.5, "triangle", 0.07], lose: [90, 0.6, "sawtooth", 0.07],
                shot: [300, 0.05, "square", 0.035],
            };
            const [f, d, w, v] = P[kind] || P.click;
            const t = audio.currentTime;
            const o = audio.createOscillator(), g = audio.createGain();
            o.connect(g); g.connect(audio.destination);
            o.type = w;
            o.frequency.setValueAtTime(f, t);
            o.frequency.exponentialRampToValueAtTime(Math.max(40, f * 0.5), t + d);
            g.gain.setValueAtTime(v, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + d);
            o.start(t); o.stop(t + d);
        } catch (e) { }
    }

    /* ---------------- element builders ---------------- */
    function buildWeapon(g, key) {
        g.innerHTML = "";
        const w = WEAPONS[key];
        const ln = (x1, y1, x2, y2, c, sw) => mk("line", { x1, y1, x2, y2, stroke: c, "stroke-width": sw, "stroke-linecap": "round" }, g);
        const rc = (x, y, ww, hh, c, rx) => mk("rect", { x, y, width: ww, height: hh, rx: rx || 1.5, fill: c }, g);
        if (key === "bat") { ln(6, 0, 12, 0, "#92400e", 5); ln(10, 0, w.range - 6, 0, "#fbbf24", 5); }
        else if (key === "katana") { ln(6, 0, 12, 0, "#334155", 4); ln(12, -4, 12, 4, "#94a3b8", 3); ln(12, 0, w.range - 4, 0, "#e2e8f0", 3); }
        else if (key === "hammer") { ln(6, 0, w.range - 14, 0, "#78716c", 4); rc(w.range - 18, -8, 11, 16, "#94a3b8", 2); }
        else if (key === "spear") { ln(4, 0, w.range - 10, 0, "#a16207", 3); mk("path", { d: "M" + (w.range - 10) + " -4 L" + w.range + " 0 L" + (w.range - 10) + " 4 Z", fill: "#fb923c" }, g); }
        else if (key === "pistol") { rc(8, -2.5, 14, 5, "#334155"); rc(9, 1, 4, 6, "#1e293b", 1); mk("circle", { cx: 23, cy: 0, r: 1.6, fill: w.color }, g); }
        else if (key === "shotgun") { rc(7, -2.5, 24, 5, "#475569"); rc(15, -3.5, 7, 7, "#92400e", 1); mk("circle", { cx: 32, cy: 0, r: 1.6, fill: w.color }, g); }
        else if (key === "smg") { rc(7, -2.5, 18, 5, "#334155"); rc(12, 2, 4, 7, "#1e293b", 1); mk("circle", { cx: 26, cy: 0, r: 1.6, fill: w.color }, g); }
        else if (key === "rifle") { rc(6, -2, 30, 4, "#4c1d95"); mk("circle", { cx: 14, cy: -4, r: 2, fill: "#a78bfa" }, g); mk("circle", { cx: 37, cy: 0, r: 1.6, fill: w.color }, g); }
    }

    function makePlayerEl(p) {
        const pal = PALETTES[p.color];
        const g = mk("g", {});
        mk("ellipse", { cx: 0, cy: 11, rx: 11, ry: 3.5, fill: "#000", opacity: 0.3 }, g);
        g._shield = mk("circle", { r: 17, fill: "none", stroke: "#38bdf8", "stroke-width": 2, "stroke-dasharray": "4 3", hidden: "" }, g);
        g._body = mk("circle", { r: PLAYER_BASE.r, fill: pal.body, stroke: pal.edge, "stroke-width": 2 }, g);
        g._hood = mk("path", { d: "M -10 -5 A 11 11 0 0 1 10 -5", fill: "none", stroke: pal.hood, "stroke-width": 5, "stroke-linecap": "round" }, g);
        g._eyes = mk("g", {}, g);
        mk("circle", { cx: -3.5, cy: -1, r: 1.9, fill: "#0b1020" }, g._eyes);
        mk("circle", { cx: 3.5, cy: -1, r: 1.9, fill: "#0b1020" }, g._eyes);
        g._down = mk("g", { hidden: "", stroke: "#0b1020", "stroke-width": 1.8, "stroke-linecap": "round" }, g);
        mk("path", { d: "M-5.5 -3 L-1.5 1 M-1.5 -3 L-5.5 1 M1.5 -3 L5.5 1 M5.5 -3 L1.5 1", fill: "none" }, g._down);
        g._wpn = mk("g", {}, g);
        g._wkey = null;
        g._label = mk("text", { y: -20, "font-size": 8.5, "font-weight": 700, fill: "#ffffffcc", "text-anchor": "middle", "font-family": "inherit" }, g);
        return g;
    }

    function makeZombieEl(z) {
        const t = ZTYPES[z.type], r = z.r;
        const g = mk("g", {});
        mk("ellipse", { cx: 0, cy: r * 0.8, rx: r * 0.9, ry: r * 0.3, fill: "#000", opacity: 0.28 }, g);
        if (z.type === "boss") {
            g._ring = mk("circle", { r: 1, fill: "#ef444418", stroke: "#ef4444", "stroke-width": 2, "stroke-dasharray": "5 4", hidden: "" }, g);
            g._line = mk("rect", { x: 0, y: -13, width: 240, height: 26, rx: 6, fill: "#ef444422", stroke: "#ef444455", "stroke-width": 1, hidden: "" }, g);
        }
        const rot = mk("g", {}, g);
        g._rot = rot;
        g._arms = mk("g", {}, rot);
        mk("line", { x1: r * 0.35, y1: -r * 0.7, x2: r + 8, y2: -r * 0.45, stroke: t.fill, "stroke-width": 4.5, "stroke-linecap": "round" }, g._arms);
        mk("line", { x1: r * 0.35, y1: r * 0.7, x2: r + 8, y2: r * 0.45, stroke: t.fill, "stroke-width": 4.5, "stroke-linecap": "round" }, g._arms);
        mk("rect", { x: -r, y: -r, width: r * 2, height: r * 2, rx: r * 0.55, fill: t.fill, stroke: z.elite ? "#fbbf24" : t.stroke, "stroke-width": 2 }, rot);
        mk("path", { d: "M" + (-r * 0.5) + " " + (-r * 0.6) + " l4 3 l-3 4", fill: "none", stroke: t.stroke, "stroke-width": 1.3, opacity: 0.7 }, rot);
        if (z.type === "boss") {
            mk("path", { d: "M" + (-r * 0.5) + " " + (-r) + " l-4 -8 l9 4 Z M" + (-r * 0.5) + " " + r + " l-4 8 l9 -4 Z", fill: "#ddd6fe" }, rot);
            mk("circle", { cx: r * 0.45, cy: -r * 0.32, r: 4.5, fill: "#f0abfc", opacity: 0.35 }, rot);
            mk("circle", { cx: r * 0.45, cy: r * 0.32, r: 4.5, fill: "#f0abfc", opacity: 0.35 }, rot);
            mk("circle", { cx: r * 0.45, cy: -r * 0.32, r: 2.6, fill: "#f0abfc" }, rot);
            mk("circle", { cx: r * 0.45, cy: r * 0.32, r: 2.6, fill: "#f0abfc" }, rot);
        } else {
            mk("circle", { cx: r * 0.45, cy: -r * 0.32, r: 2, fill: "#101410" }, rot);
            mk("path", { d: "M" + (r * 0.45 - 2.4) + " " + (r * 0.32 - 2.4) + " l4.8 4.8 M" + (r * 0.45 + 2.4) + " " + (r * 0.32 - 2.4) + " l-4.8 4.8", stroke: "#101410", "stroke-width": 1.5, "stroke-linecap": "round" }, rot);
        }
        mk("path", { d: "M" + r * 0.72 + " " + (-r * 0.18) + " L" + r * 0.88 + " 0 L" + r * 0.72 + " " + r * 0.18, fill: "none", stroke: "#101410", "stroke-width": 1.4 }, rot);
        g._flash = mk("rect", { x: -r, y: -r, width: r * 2, height: r * 2, rx: r * 0.55, fill: "#fff", opacity: 0 }, rot);
        if (z.type !== "boss") {
            g._bar = mk("g", { hidden: "" }, g);
            mk("rect", { x: -12, y: -r - 12, width: 24, height: 4, rx: 2, fill: "#ffffff22" }, g._bar);
            g._barF = mk("rect", { x: -11, y: -r - 11, width: 22, height: 2, rx: 1, fill: "#f87171" }, g._bar);
        }
        g._bang = mk("text", { x: 0, y: -r - 15, "font-size": 15, "font-weight": 800, fill: "#f87171", "text-anchor": "middle", hidden: "", "font-family": "inherit" }, g);
        g._bang.textContent = "!";
        g._burn = mk("circle", { cx: -r - 5, cy: -r - 5, r: 2.5, fill: "#fb923c", hidden: "" }, g);
        g._slow = mk("circle", { cx: r + 5, cy: -r - 5, r: 2.5, fill: "#60a5fa", hidden: "" }, g);
        return g;
    }

    function makeItemEl(it) {
        const g = mk("g", {});
        mk("ellipse", { cx: 0, cy: 9, rx: 8, ry: 2.5, fill: "#000", opacity: 0.25 }, g);
        const b = mk("g", {}, g);
        if (it.type === "weapon") {
            const w = WEAPONS[it.wkey] || WEAPONS.bat;
            mk("circle", { r: 13, fill: "none", stroke: w.color, "stroke-width": 1.5, opacity: 0.4 }, b);
            mk("rect", { x: -9, y: -8, width: 18, height: 16, rx: 3, fill: "#1e293b", stroke: w.color, "stroke-width": 1.5 }, b);
            const tx = mk("text", { y: 3.5, "font-size": 9, "font-weight": 800, fill: "#fff", "text-anchor": "middle", "font-family": "inherit" }, b);
            tx.textContent = w.glyph;
        } else if (it.type === "medkit") {
            mk("rect", { x: -8, y: -6, width: 16, height: 13, rx: 3, fill: "#fafaf9", stroke: "#d6d3d1" }, b);
            mk("rect", { x: -1.5, y: -3.5, width: 3, height: 8, fill: "#ef4444" }, b);
            mk("rect", { x: -4, y: -1, width: 8, height: 3, fill: "#ef4444" }, b);
        } else if (it.type === "ammo") {
            mk("rect", { x: -7, y: -5, width: 14, height: 11, rx: 2, fill: "#fbbf24", stroke: "#92400e" }, b);
            mk("path", { d: "M-3.5 -2 v5 M0 -2 v5 M3.5 -2 v5", stroke: "#92400e", "stroke-width": 1.6 }, b);
        } else if (it.type === "gem") {
            mk("path", { d: "M0 -8 L7 0 L0 8 L-7 0 Z", fill: "#22d3ee", stroke: "#a5f3fc", "stroke-width": 1.5 }, b);
        } else if (it.type === "nuke") {
            mk("circle", { r: 8, fill: "#ef4444", stroke: "#fecaca", "stroke-width": 1.5 }, b);
            mk("circle", { r: 2.5, fill: "#fecaca" }, b);
            mk("path", { d: "M0 -8 V-3 M6.9 4 L2.6 1.5 M-6.9 4 L-2.6 1.5", stroke: "#fecaca", "stroke-width": 2 }, b);
        } else if (it.type === "shield") {
            mk("path", { d: "M0 -8 L7 -5 V1 Q7 6 0 9 Q-7 6 -7 1 V-5 Z", fill: "#60a5fa", stroke: "#dbeafe", "stroke-width": 1.5 }, b);
        } else if (it.type === "coffee") {
            mk("rect", { x: -6, y: -4, width: 11, height: 10, rx: 2, fill: "#a16207", stroke: "#713f12" }, b);
            mk("path", { d: "M5 -2 Q9 0 5 4", fill: "none", stroke: "#713f12", "stroke-width": 1.6 }, b);
            mk("path", { d: "M-3 -7 q1.5 -2 0 -4 M1 -7 q1.5 -2 0 -4", fill: "none", stroke: "#d6d3d1", "stroke-width": 1.2 }, b);
        }
        return g;
    }

    function makeShotEl(s) {
        return mk("line", { x1: -6, y1: 0, x2: 6, y2: 0, stroke: s.c, "stroke-width": s.pierce ? 3 : 2.5, "stroke-linecap": "round" });
    }
    function makePopEl(p) {
        const t = mk("text", { "font-size": p.size, "font-weight": 800, fill: p.c, "text-anchor": "middle", "font-family": "inherit", style: "paint-order:stroke;stroke:#00000088;stroke-width:2.5px" });
        t.textContent = p.txt;
        return t;
    }
    function makeRingEl(r) {
        return mk("circle", { fill: r.fill ? r.c : "none", "fill-opacity": 0.12, stroke: r.c, "stroke-width": r.w });
    }

    /* ---------------- fisika dunia ---------------- */
    function collideWorld(e) {
        const c0 = clamp(((e.x - e.r) / CELL) | 0, 0, COLS - 1);
        const c1 = clamp(((e.x + e.r) / CELL) | 0, 0, COLS - 1);
        const r0 = clamp(((e.y - e.r) / CELL) | 0, 0, ROWS - 1);
        const r1 = clamp(((e.y + e.r) / CELL) | 0, 0, ROWS - 1);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
            if (navOpen[r * COLS + c]) continue;
            const rx = c * CELL + 3, ry = r * CELL + 3, rw = CELL - 6;
            const nx = clamp(e.x, rx, rx + rw), ny = clamp(e.y, ry, ry + rw);
            const dx = e.x - nx, dy = e.y - ny, d2 = dx * dx + dy * dy;
            if (d2 >= e.r * e.r) continue;
            if (d2 > 1e-6) { const d = Math.sqrt(d2); e.x = nx + (dx / d) * e.r; e.y = ny + (dy / d) * e.r; }
            else {
                const l = e.x - rx, rr = rx + rw - e.x, t = e.y - ry, b = ry + rw - e.y;
                const m = Math.min(l, rr, t, b);
                if (m === l) e.x = rx - e.r; else if (m === rr) e.x = rx + rw + e.r;
                else if (m === t) e.y = ry - e.r; else e.y = ry + rw + e.r;
            }
        }
        e.x = clamp(e.x, e.r + 2, W - e.r - 2);
        e.y = clamp(e.y, e.r + 2, H - e.r - 2);
    }
    function los(ax, ay, bx, by) {
        const d = hyp(bx - ax, by - ay), steps = Math.ceil(d / 10);
        for (let i = 1; i < steps; i++) {
            const x = ax + ((bx - ax) * i) / steps, y = ay + ((by - ay) * i) / steps;
            const c = clamp((x / CELL) | 0, 0, COLS - 1), r = clamp((y / CELL) | 0, 0, ROWS - 1);
            if (!navOpen[r * COLS + c]) return false;
        }
        return true;
    }
    function buildField() {
        field.fill(-1);
        const q = [];
        for (const p of sim.players) {
            if (!p.alive) continue;
            const c = clamp((p.x / CELL) | 0, 0, COLS - 1), r = clamp((p.y / CELL) | 0, 0, ROWS - 1);
            const i = r * COLS + c;
            if (field[i] < 0) { field[i] = 0; q.push(i); }
        }
        for (let h = 0; h < q.length; h++) {
            const i = q[h], c = i % COLS, r = (i / COLS) | 0;
            for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nc = c + dc, nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
                const ni = nr * COLS + nc;
                if (navOpen[ni] && field[ni] < 0) { field[ni] = field[i] + 1; q.push(ni); }
            }
        }
    }
    function steer(z, tgt) {
        const dx = tgt.x - z.x, dy = tgt.y - z.y, d = hyp(dx, dy) || 1;
        if (los(z.x, z.y, tgt.x, tgt.y)) return { x: dx / d, y: dy / d };
        const c = clamp((z.x / CELL) | 0, 0, COLS - 1), r = clamp((z.y / CELL) | 0, 0, ROWS - 1);
        let bestD = field[r * COLS + c], bc = c, br = r;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nc = c + dc, nr = r + dr;
            if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
            const ni = nr * COLS + nc;
            if (navOpen[ni] && field[ni] >= 0 && (bestD < 0 || field[ni] < bestD)) { bestD = field[ni]; bc = nc; br = nr; }
        }
        const tx = bc * CELL + CELL / 2, ty = br * CELL + CELL / 2;
        const td = hyp(tx - z.x, ty - z.y) || 1;
        return { x: (tx - z.x) / td, y: (ty - z.y) / td };
    }
    function setNav(level) { navOpen = Uint8Array.from(level.open); fieldT = 0; }

    /* ---------------- fx / toast ---------------- */
    function ring(x, y, c, r0, r1, dur, w, fill) {
        sim.rings.push({ id: sim.nextId++, x, y, c, r0, r1, dur, w, fill: !!fill, t: 0 });
    }
    function pop(x, y, txt, c, size) {
        sim.pops.push({ id: sim.nextId++, x, y, txt, c, size: size || 11, t: 0 });
    }
    function toast(txt) {
        toastList.push({ txt, t: 2.6 });
        if (toastList.length > 4) toastList.shift();
    }
    function ageFx(v, dt) {
        for (const p of v.pops) p.t += dt;
        v.pops = v.pops.filter((p) => p.t < 0.6);
        for (const r of v.rings) r.t += dt;
        v.rings = v.rings.filter((r) => r.t < r.dur);
    }

    /* ---------------- lifecycle ---------------- */
    function makePlayer(id, owner, corner, color) {
        const [pc, pr] = PADS[corner];
        return {
            id, owner, corner, color, name: owner === 0 ? "P1" : "P2",
            x: pc * CELL + CELL / 2, y: pr * CELL + CELL / 2, face: -Math.PI / 2,
            hp: PLAYER_BASE.hp, maxHp: PLAYER_BASE.hp, alive: true,
            weapon: "bat", ammo: 0, cd: 0, swingT: 0, dashCd: 0, dashT: 0, dashDx: 0, dashDy: 0,
            inv: 0, shield: 0, coffee: 0, skills: {}, stats: computeStats({}),
            input: { mx: 0, my: 0, aim: -Math.PI / 2, atk: false, aimMode: "auto" },
        };
    }
    function resetSim() {
        sim = {
            phase: "menu", paused: false, seed: (Math.random() * 1e9) | 0,
            levelNum: 1, levelDef: getLevelDef(1), waveIndex: 0, wave: 0,
            kills: 0, score: 0, time: 0, cheated: false,
            banner: null, toss: null, freezeP: 0, freezeZ: 0, waveT: 0,
            players: [makePlayer(0, 0, 0, 0)], zombies: [], items: [], shots: [],
            pops: [], rings: [], draft: null, spawnQueue: [],
            level: generateLevel((Math.random() * 1e9) | 0),
            assign: [], over: null, bossId: null, shake: 0, nextId: 1,
        };
        setNav(sim.level);
        view = sim;
    }
    function startRun(levelNum) {
        const startLevel = Math.max(1, (levelNum | 0) || (sim && sim.phase !== "menu" ? sim.levelNum : 0) || campaign.unlocked || 1);
        const seed = (Math.random() * 1e9) | 0;
        rng = mulberry32(seed);
        for (const k in cheats) cheats[k] = false;
        helpOpen = false; cheatsOpen = false; overlayAutoPaused = false;
        pauseStamp = 0;
        const corner = (rng() * 4) | 0;
        sim.seed = seed; sim.phase = "fight"; sim.paused = false;
        sim.levelNum = startLevel;
        sim.levelDef = getLevelDef(startLevel);
        sim.waveIndex = 0;
        sim.wave = 0; sim.kills = 0; sim.score = 0; sim.time = 0; sim.cheated = false;
        sim.zombies = []; sim.items = []; sim.shots = []; sim.pops = []; sim.rings = [];
        sim.draft = null; sim.spawnQueue = []; sim.over = null; sim.bossId = null; sim.shake = 0;
        sim.toss = null; sim.freezeP = 0; sim.freezeZ = 0;
        sim.players = [makePlayer(0, 0, corner, 0)];
        sim.assign = [];
        sfx("click");
        beginWave(0);
    }
    function pickType(mix, rnd) {
        let roll = rnd(), acc = 0;
        for (const k in mix) { acc += mix[k]; if (roll <= acc) return k; }
        return "walker";
    }
    function beginWave(waveIndex) {
        sim.waveIndex = Math.max(0, waveIndex | 0);
        sim.wave = sim.waveIndex + 1;
        const def = sim.levelDef || getLevelDef(sim.levelNum || 1);
        sim.levelDef = def;
        const cfg = def.waves[Math.min(sim.waveIndex, def.waves.length - 1)];
        sim.activeWaveCfg = cfg;
        sim.level = generateLevel(((def.arenaSeed ^ ((sim.waveIndex + 1) * 0x9e3779b9)) >>> 0));
        setNav(sim.level);
        sim.zombies = []; sim.items = []; sim.shots = []; sim.spawnQueue = [];
        for (const p of sim.players) {
            const [pc, pr] = PADS[p.corner];
            p.x = pc * CELL + CELL / 2; p.y = pr * CELL + CELL / 2;
            p.inv = 1; p.cd = 0; p.dashT = 0;
            if (!p.alive) { p.alive = true; p.hp = Math.round(p.maxHp * 0.45); toast("You're back up"); }
            else if (sim.waveIndex > 0 || sim.levelNum > 1) p.hp = Math.min(p.maxHp, p.hp + WAVE_HEAL);
        }
        let delay = 1.2;
        for (let i = 0; i < cfg.count; i++) {
            const elite = (cfg.eliteChance || 0) > 0 && rng() < cfg.eliteChance;
            sim.spawnQueue.push({ at: delay, type: pickType(cfg.mix, rng), elite });
            delay += (cfg.pace || 0.55) + rng() * (cfg.pace || 0.55) * 0.6;
        }
        if (cfg.boss) sim.spawnQueue.push({ at: delay + 0.8, type: "boss", elite: false });
        sim.waveT = 0; sim.phase = "fight";
        const totalW = totalWavesForLevel(def);
        const waveLabel = totalW > 1 ? ("WAVE " + (sim.waveIndex + 1) + "/" + totalW) : "LEVEL " + sim.levelNum;
        const bossTxt = cfg.boss ? " \u00B7 BOSS" : "";
        sim.banner = { txt: waveLabel + bossTxt, sub: cfg.boss ? "Defeat The Abomination" : def.name, t: 2.2, dur: 2.2 };
        sfx("wave");
    }
    function spawnZombie(type, elite, atX, atY) {
        const t = ZTYPES[type], cfg = sim.activeWaveCfg || WAVES[0];
        let x, y;
        if (atX != null) { x = atX; y = atY; }
        else {
            let tries = 0;
            do {
                const side = (rng() * 4) | 0;
                if (side === 0) { x = 20 + rng() * (W - 40); y = 20; }
                else if (side === 1) { x = W - 20; y = 20 + rng() * (H - 40); }
                else if (side === 2) { x = 20 + rng() * (W - 40); y = H - 20; }
                else { x = 20; y = 20 + rng() * (H - 40); }
                tries++;
            } while (tries < 30 && sim.players.some((p) => p.alive && hyp(p.x - x, p.y - y) < 130));
        }
        const hp = type === "boss" ? BOSS_HP + 70 * (sim.players.length - 1) : Math.round(cfg.hp * t.hpMul * (elite ? 1.7 : 1));
        const z = {
            id: sim.nextId++, type, elite: !!elite, x, y, r: t.r + (elite ? 2 : 0),
            hp, maxHp: hp, spd: (type === "boss" ? 46 : cfg.spd * t.spdMul) * (elite ? 1.08 : 1) * (0.9 + rng() * 0.2),
            dmg: t.dmg + (elite ? 2 : 0), st: "rise", t: 0, dir: 0,
            kx: 0, ky: 0, stun: 0, hitT: 0, atkCd: 0, orbitCd: 0,
            burnT: 0, burnDps: 0, slowT: 0, slowPct: 0,
            didHit: false, chargeHit: false, lastHit: 0,
            stompCd: 5, chargeCd: 8, summonCd: 6, dead: false,
        };
        if (type === "boss" && sim.bossId == null) sim.bossId = z.id;
        sim.zombies.push(z);
        collideWorld(z);
        ring(z.x, z.y, "#a3e635", 4, z.r + 10, 0.4, 2);
    }
    function spawnItem(type, x, y, wkey) {
        const it = { id: sim.nextId++, type, x: x + (rng() - 0.5) * 12, y: y + (rng() - 0.5) * 12, t: 0, r: 8, wkey: wkey || null };
        collideWorld(it);
        sim.items.push(it);
    }
    function dropLoot(z) {
        const p = playerById(z.lastHit) || sim.players[0];
        if (z.type === "boss") {
            spawnItem("nuke", z.x - 20, z.y); spawnItem("medkit", z.x + 20, z.y);
            spawnItem("gem", z.x, z.y - 20); spawnItem("gem", z.x, z.y + 20);
            return;
        }
        const chance = Math.min(0.85, 0.22 + (p ? p.stats.dropBonus : 0)) + (z.elite ? 1 : 0);
        if (rng() >= chance) return;
        if (rng() < 0.3) {
            const key = WEAPON_KEYS[1 + ((rng() * (WEAPON_KEYS.length - 1)) | 0)];
            spawnItem("weapon", z.x, z.y, key);
        } else {
            let tot = 0; for (const it of ITEM_TYPES) tot += it.w;
            let roll = rng() * tot, pick = ITEM_TYPES[0].id;
            for (const it of ITEM_TYPES) { roll -= it.w; if (roll <= 0) { pick = it.id; break; } }
            spawnItem(pick, z.x, z.y);
        }
    }

    /* ---------------- query kecil ---------------- */
    function playerById(id) { return sim.players.find((p) => p.id === id) || null; }
    function myPlayerSim() { return sim ? sim.players[0] || null : null; }
    function nearestZombie(x, y, maxD) {
        let bz = null, bd = maxD;
        for (const z of sim.zombies) { if (z.dead) continue; const d = hyp(z.x - x, z.y - y); if (d < bd) { bd = d; bz = z; } }
        return bz;
    }
    function nearestAlivePlayer(x, y) {
        let bp = null, bd = 1e9;
        for (const p of sim.players) { if (!p.alive) continue; const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; bp = p; } }
        return bp;
    }

    /* ---------------- combat ---------------- */
    function hitZombie(z, base, dirx, diry, kb, attacker, opts) {
        if (z.dead) return;
        opts = opts || {};
        let dmg = base * (attacker ? attacker.stats.dmgMul : 1);
        let crit = false;
        if (opts.canCrit && attacker && rng() < attacker.stats.crit) { dmg *= 2; crit = true; }
        if (cheats.onehit) dmg = 99999;
        dmg = Math.max(1, Math.round(dmg));
        z.hp -= dmg; z.hitT = 0.12;
        if (attacker) z.lastHit = attacker.id;
        const km = (attacker ? attacker.stats.kbMul : 1) * ZTYPES[z.type].kbRes;
        z.kx += dirx * kb * km; z.ky += diry * kb * km;
        if (z.type !== "boss") {
            z.stun = Math.max(z.stun, 0.12);
            if (z.st === "windup") { z.st = "chase"; z.atkCd = Math.max(z.atkCd, 0.3); }
        }
        if (opts.proc !== false && attacker) {
            if (attacker.stats.burnDps > 0) { z.burnT = 2; z.burnDps = Math.max(z.burnDps, attacker.stats.burnDps); }
            if (attacker.stats.slow > 0) { z.slowT = 1.2; z.slowPct = Math.max(z.slowPct, attacker.stats.slow); }
        }
        pop(z.x, z.y - z.r - 6, String(dmg) + (crit ? "!" : ""), crit ? "#fb923c" : "#ffffff", crit ? 14 : 11);
        if (z.hp <= 0) killZombie(z, attacker);
    }
    function killZombie(z, attacker) {
        if (z.dead) return;
        z.dead = true;
        const p = attacker || playerById(z.lastHit);
        const mul = p ? p.stats.scoreMul : 1;
        sim.score += Math.round(ZTYPES[z.type].score * (z.elite ? 1.5 : 1) * mul);
        sim.kills++;
        if (p && p.alive && p.stats.vamp > 0) p.hp = Math.min(p.maxHp, p.hp + p.stats.vamp);
        ring(z.x, z.y, "#a3e635", 4, z.r + 14, 0.35, 3);
        if (z.type === "boss") {
            ring(z.x, z.y, "#a78bfa", 10, 90, 0.6, 5);
            sim.shake = Math.max(sim.shake, 0.35);
            if (sim.bossId === z.id) sim.bossId = null;
            sfx("boss"); toast("Boss down!");
        } else sfx("kill");
        dropLoot(z);
        if (p && p.stats.boom > 0) explode(z.x, z.y, p.stats.boom, p.stats.boomR, p);
    }
    function explode(x, y, dmg, r, attacker) {
        ring(x, y, "#fb923c", 8, Math.min(r, 160), 0.4, 4, true);
        for (const z of sim.zombies) {
            if (z.dead) continue;
            const d = hyp(z.x - x, z.y - y);
            if (d < r + z.r) {
                const dd = d || 1;
                hitZombie(z, dmg, (z.x - x) / dd, (z.y - y) / dd, 120, attacker, { canCrit: false, proc: false });
            }
        }
    }
    function damagePlayer(p, dmg, sx, sy, kb) {
        if (!p.alive || p.inv > 0) return;
        if (cheats.god) { if (rng() < 0.3) pop(p.x, p.y - 18, "IMMUNE", "#a3e635", 9); return; }
        if (p.shield > 0) { p.shield--; p.inv = 0.3; pop(p.x, p.y - 18, "BLOCK", "#38bdf8", 10); sfx("click"); return; }
        p.hp -= dmg; p.inv = 0.4;
        sim.shake = Math.max(sim.shake, 0.25);
        pop(p.x, p.y - 18, "-" + dmg, "#f87171", 12);
        ring(p.x, p.y, "#f87171", 4, 20, 0.3, 2.5);
        sfx("hurt");
        const d = hyp(p.x - sx, p.y - sy) || 1;
        p.x += ((p.x - sx) / d) * kb; p.y += ((p.y - sy) / d) * kb;
        collideWorld(p);
        if (p.hp <= 0) {
            if (p.stats.revives > 0) {
                p.skills.wind = (p.skills.wind || 1) - 1;
                p.stats = computeStats(p.skills);
                p.hp = Math.round(p.maxHp * 0.5); p.inv = 2;
                pop(p.x, p.y - 24, "SECOND WIND", "#a3e635", 12);
                ring(p.x, p.y, "#a3e635", 8, 50, 0.5, 3);
                toast(p.name + " got a second wind!");
            } else {
                p.hp = 0; p.alive = false;
                toast(p.name + " is down!");
                if (!sim.players.some((q) => q.alive)) gameOver(false, "The zombies got you.");
            }
        }
    }
    function tryDash(p) {
        if (!sim || !p || !p.alive || p.dashCd > 0 || sim.phase !== "fight" || sim.freezeP > 0) return;
        p.dashCd = p.stats.dashCd; p.dashT = PLAYER_BASE.dashDur;
        p.inv = Math.max(p.inv, 0.22);
        let dx = p.input.mx, dy = p.input.my;
        const d = hyp(dx, dy);
        if (d < 0.01) { dx = Math.cos(p.face); dy = Math.sin(p.face); } else { dx /= d; dy /= d; }
        p.dashDx = dx; p.dashDy = dy;
        sfx("dash");
    }
    function doAttack(p) {
        const w = WEAPONS[p.weapon];
        p.cd = Math.max(0.08, w.cd * p.stats.cdMul);
        p.swingT = w.kind === "melee" ? 0.16 : 0.1;
        if (p.input.aimMode !== "mouse") {
            const tz = nearestZombie(p.x, p.y, w.kind === "melee" ? w.range + p.stats.rangeAdd + 28 : 340);
            if (tz) p.face = Math.atan2(tz.y - p.y, tz.x - p.x);
        }
        if (w.kind === "melee") {
            const range = w.range + p.stats.rangeAdd, half = w.half + p.stats.arcAdd;
            let hit = false;
            for (const z of sim.zombies) {
                if (z.dead) continue;
                if (inSwingArc(p.x, p.y, p.face, z.x, z.y, range + z.r, half)) {
                    const d = hyp(z.x - p.x, z.y - p.y) || 1;
                    hitZombie(z, w.dmg, (z.x - p.x) / d, (z.y - p.y) / d, w.kb, p, { canCrit: true });
                    hit = true;
                }
            }
            if (hit) sfx("hit");
        } else {
            const n = w.pellets || 1;
            for (let i = 0; i < n; i++) {
                const a = p.face + (n > 1 ? (i / (n - 1) - 0.5) * w.spread * 2 : (rng() - 0.5) * w.spread * 2);
                sim.shots.push({
                    id: sim.nextId++, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16,
                    vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed,
                    dmg: w.dmg, pierce: w.pierce || 0, owner: p.id, life: 1.1, hits: [], c: w.color, kb: w.kb, dead: false,
                });
            }
            ring(p.x + Math.cos(p.face) * 20, p.y + Math.sin(p.face) * 20, "#fde68a", 1, 7, 0.12, 2);
            sfx("shot");
            if (!cheats.ammo) {
                p.ammo--;
                if (p.ammo <= 0) { p.weapon = "bat"; p.ammo = 0; toast(p.name + " ran out of ammo \u2014 back to the bat"); }
            }
        }
    }
    function pickupItem(p, it) {
        if (it.type === "weapon") {
            p.weapon = it.wkey; p.ammo = WEAPONS[it.wkey].ammo || 0;
            toast(p.name + " picked up " + WEAPONS[it.wkey].name);
            ring(p.x, p.y, WEAPONS[it.wkey].color, 6, 26, 0.4, 2.5);
        } else if (it.type === "medkit") {
            p.hp = Math.min(p.maxHp, p.hp + 30);
            pop(p.x, p.y - 18, "+30", "#4ade80", 12);
        } else if (it.type === "ammo") {
            const w = WEAPONS[p.weapon];
            if (w.kind === "gun") { p.ammo = Math.min(Math.round((w.ammo || 0) * 1.5), p.ammo + Math.ceil((w.ammo || 0) * 0.5)); pop(p.x, p.y - 18, "+AMMO", "#fbbf24", 10); }
            else { const v = Math.round(15 * p.stats.scoreMul); sim.score += v; pop(p.x, p.y - 18, "+" + v, "#fbbf24", 10); }
        } else if (it.type === "gem") {
            const v = Math.round(40 * p.stats.scoreMul); sim.score += v;
            pop(p.x, p.y - 18, "+" + v, "#22d3ee", 11);
        } else if (it.type === "nuke") {
            explode(it.x, it.y, 140, 9999, p);
            ring(it.x, it.y, "#ef4444", 20, 240, 0.6, 6, true);
            sim.shake = 0.5; toast("NUKE!"); sfx("boss");
        } else if (it.type === "shield") {
            p.shield = Math.min(4, p.shield + 2);
            pop(p.x, p.y - 18, "SHIELD", "#38bdf8", 10);
        } else if (it.type === "coffee") {
            p.coffee = 6;
            pop(p.x, p.y - 18, "SPEED!", "#a16207", 10);
        }
        sfx("pick");
    }

    /* ---------------- draft & flow ---------------- */
    function openDraft(nextAction) {
        sim.phase = "draft";
        sim.draft = { options: pickDraft(rng), picks: {}, timer: 25, nextAction: nextAction || { type: "nextWave" } };
        sfx("wave");
    }
    function completeDraft() {
        for (const p of sim.players) {
            const id = sim.draft.picks[p.owner];
            if (!id) continue;
            p.skills[id] = (p.skills[id] || 0) + 1;
            p.stats = computeStats(p.skills);
            p.maxHp = p.stats.maxHp;
            if (id === "vital") p.hp = Math.min(p.maxHp, p.hp + 20);
            toast(p.name + ": " + SKILL_BY_ID[id].name + " Lv" + p.skills[id]);
        }
        const action = sim.draft && sim.draft.nextAction ? sim.draft.nextAction : { type: "nextWave" };
        sim.draft = null;
        if (action.type === "nextLevel") {
            advanceToLevel(action.levelNum);
        } else {
            beginWave(sim.waveIndex + 1);
        }
    }
    function persistCampaignProgress(clearedLevel) {
        const cleared = Math.max(0, clearedLevel | 0);
        if (cleared >= campaign.unlocked) campaign.unlocked = Math.min(9999, cleared + 1);
        if (cleared > campaign.bestLevel) campaign.bestLevel = cleared;
        if (!sim.cheated && sim.score > campaign.bestScore) campaign.bestScore = sim.score;
        saveCampaign(campaign);
        // Legacy key intentionally not written.
    }
    function advanceToLevel(levelNum) {
        sim.levelNum = Math.max(1, levelNum | 0);
        sim.levelDef = getLevelDef(sim.levelNum);
        sim.waveIndex = 0;
        beginWave(0);
    }
    function gameOver(win, reason) {
        sim.phase = "over";
        const skills = sim.players.reduce((a, p) => a + Object.values(p.skills).reduce((x, y) => x + y, 0), 0);
        sim.over = { win, reason, score: sim.score, kills: sim.kills, wave: Math.max(0, sim.levelNum - (win ? 0 : 1)), levelNum: sim.levelNum, skills, cheated: sim.cheated };
        if (!sim.cheated && sim.score > campaign.bestScore) {
            campaign.bestScore = sim.score;
            saveCampaign(campaign);
        }
        best = campaign.bestScore;
        sim.banner = null;
        sfx(win ? "win" : "lose");
    }

    /* ---------------- update (host / solo) ---------------- */
    function updatePlayers(dt) {
        for (const p of sim.players) {
            if (!p.alive) continue;
            p.cd = Math.max(0, p.cd - dt);
            p.dashCd = Math.max(0, p.dashCd - dt);
            p.inv = Math.max(0, p.inv - dt);
            p.swingT = Math.max(0, p.swingT - dt);
            p.coffee = Math.max(0, p.coffee - dt);
            if (p.stats.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.stats.regen * dt);
            if (sim.freezeP > 0) continue;
            const inp = p.input;
            let mx = clamp(inp.mx, -1, 1), my = clamp(inp.my, -1, 1);
            const ml = hyp(mx, my);
            if (ml > 1) { mx /= ml; my /= ml; }
            if (p.dashT > 0) {
                p.dashT -= dt;
                const ds = PLAYER_BASE.spd * p.stats.spdMul * 3.2 * dt;
                p.x += p.dashDx * ds; p.y += p.dashDy * ds;
                ring(p.x, p.y, PALETTES[p.color].body, 2, 10, 0.22, 1.5);
            } else if (ml > 0.01) {
                const sp = PLAYER_BASE.spd * p.stats.spdMul * (p.coffee > 0 ? 1.35 : 1);
                p.x += mx * sp * dt; p.y += my * sp * dt;
            }
            collideWorld(p);
            if (inp.aimMode === "mouse" && Number.isFinite(inp.aim)) p.face = inp.aim;
            else if (ml > 0.01) p.face = Math.atan2(my, mx);
            if (inp.atk && p.cd <= 0) doAttack(p);
        }
    }
    function updateZombies(dt) {
        const frozen = sim.freezeZ > 0 || cheats.freeze;
        for (const z of sim.zombies) {
            if (z.dead || frozen) continue;
            z.hitT = Math.max(0, z.hitT - dt);
            z.orbitCd -= dt; z.atkCd -= dt; z.stun -= dt;
            if (z.burnT > 0) {
                z.burnT -= dt; z.hp -= z.burnDps * dt;
                if (z.hp <= 0) { killZombie(z, playerById(z.lastHit)); continue; }
            }
            if (z.slowT > 0) z.slowT -= dt;
            if (Math.abs(z.kx) > 1 || Math.abs(z.ky) > 1) {
                z.x += z.kx * dt; z.y += z.ky * dt;
                const f = Math.exp(-dt * 9); z.kx *= f; z.ky *= f;
                collideWorld(z);
            }
            if (z.stun > 0) continue;
            const tgt = nearestAlivePlayer(z.x, z.y);
            if (!tgt) continue;
            const d = hyp(tgt.x - z.x, tgt.y - z.y);
            const slowMul = z.slowT > 0 ? 1 - z.slowPct : 1;
            if (z.st === "rise") {
                z.t += dt; if (z.t >= 0.5) { z.st = "chase"; z.t = 0; }
            } else if (z.st === "chase") {
                if (z.type === "boss") {
                    z.stompCd -= dt; z.chargeCd -= dt; z.summonCd -= dt;
                    if (z.stompCd <= 0 && d < 170) { z.st = "stompTele"; z.t = 0; z.stompCd = 8 + rng() * 3; continue; }
                    if (z.chargeCd <= 0 && d > 120) { z.st = "chargeTele"; z.t = 0; z.dir = Math.atan2(tgt.y - z.y, tgt.x - z.x); z.chargeCd = 11 + rng() * 4; continue; }
                    if (z.summonCd <= 0 && sim.zombies.length < 16) {
                        z.summonCd = 9;
                        spawnZombie("walker", false, z.x - 30, z.y);
                        spawnZombie("walker", false, z.x + 30, z.y);
                        ring(z.x, z.y, "#a78bfa", 10, 60, 0.5, 3);
                        sfx("boss");
                    }
                }
                if (d < z.r + tgt.r + 13 && z.atkCd <= 0) {
                    z.st = "windup"; z.t = 0; z.dir = Math.atan2(tgt.y - z.y, tgt.x - z.x);
                    continue;
                }
                const dir = steer(z, tgt);
                z.x += dir.x * z.spd * slowMul * dt;
                z.y += dir.y * z.spd * slowMul * dt;
                z.dir = Math.atan2(dir.y, dir.x);
                collideWorld(z);
                for (const p of sim.players) {
                    if (!p.alive) continue;
                    const pd = hyp(z.x - p.x, z.y - p.y), min = z.r + p.r;
                    if (pd < min && pd > 0.01) {
                        z.x = p.x + ((z.x - p.x) / pd) * min;
                        z.y = p.y + ((z.y - p.y) / pd) * min;
                        collideWorld(z);
                    }
                }
            } else if (z.st === "windup") {
                z.t += dt;
                if (z.t >= ZTYPES[z.type].windup) { z.st = "strike"; z.t = 0; z.didHit = false; }
            } else if (z.st === "strike") {
                z.t += dt;
                const ls = (z.type === "boss" ? 340 : 280) * dt;
                z.x += Math.cos(z.dir) * ls; z.y += Math.sin(z.dir) * ls;
                collideWorld(z);
                if (!z.didHit && z.t >= 0.05) {
                    for (const p of sim.players) {
                        if (!p.alive) continue;
                        if (hyp(p.x - z.x, p.y - z.y) < z.r + p.r + 7) {
                            damagePlayer(p, z.dmg, z.x, z.y, 26);
                            if (p.stats.thorns > 0 && !z.dead) {
                                const td = hyp(z.x - p.x, z.y - p.y) || 1;
                                hitZombie(z, p.stats.thorns, (z.x - p.x) / td, (z.y - p.y) / td, 80, p, { canCrit: false, proc: false });
                            }
                        }
                    }
                    z.didHit = true;
                }
                if (z.t >= 0.14) { z.st = "recover"; z.t = 0; z.atkCd = 0.9; }
            } else if (z.st === "recover") {
                z.t += dt; if (z.t >= 0.55) { z.st = "chase"; z.t = 0; }
            } else if (z.st === "stompTele") {
                z.t += dt;
                if (z.t >= 0.8) {
                    for (const p of sim.players) {
                        if (p.alive && hyp(p.x - z.x, p.y - z.y) < 95 + p.r) damagePlayer(p, 25, z.x, z.y, 70);
                    }
                    ring(z.x, z.y, "#ef4444", 20, 95, 0.35, 5, true);
                    sim.shake = 0.4; sfx("boss");
                    z.st = "recover"; z.t = 0;
                }
            } else if (z.st === "chargeTele") {
                z.t += dt;
                if (z.t >= 0.6) { z.st = "charge"; z.t = 0; z.chargeHit = false; }
            } else if (z.st === "charge") {
                z.t += dt;
                const ox = z.x, oy = z.y;
                z.x += Math.cos(z.dir) * 330 * dt; z.y += Math.sin(z.dir) * 330 * dt;
                collideWorld(z);
                if (!z.chargeHit) {
                    for (const p of sim.players) {
                        if (p.alive && hyp(p.x - z.x, p.y - z.y) < z.r + p.r + 4) { damagePlayer(p, 20, z.x, z.y, 50); z.chargeHit = true; }
                    }
                }
                if (z.t >= 0.55 || hyp(z.x - ox, z.y - oy) < 330 * dt * 0.3) { z.st = "recover"; z.t = 0; sim.shake = Math.max(sim.shake, 0.15); }
            }
        }
        /* separasi antar zombie supaya tidak menumpuk */
        for (let i = 0; i < sim.zombies.length; i++) {
            const a = sim.zombies[i];
            if (a.dead) continue;
            for (let j = i + 1; j < sim.zombies.length; j++) {
                const b = sim.zombies[j];
                if (b.dead) continue;
                const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
                if (d2 > 0.01 && d2 < min * min) {
                    const d = Math.sqrt(d2), push = (min - d) / 2, ux = dx / d, uy = dy / d;
                    a.x -= ux * push; a.y -= uy * push;
                    b.x += ux * push; b.y += uy * push;
                    collideWorld(a); collideWorld(b);
                }
            }
        }
    }
    function updateOrbits() {
        for (const p of sim.players) {
            if (!p.alive || p.stats.orbits <= 0) continue;
            const n = p.stats.orbits;
            for (let i = 0; i < n; i++) {
                const a = sim.time * 3.2 + (i * TAU) / n;
                const bx = p.x + Math.cos(a) * 34, by = p.y + Math.sin(a) * 34;
                for (const z of sim.zombies) {
                    if (z.dead || z.orbitCd > 0) continue;
                    if (hyp(z.x - bx, z.y - by) < z.r + 8) {
                        z.orbitCd = 0.4;
                        const d = hyp(z.x - p.x, z.y - p.y) || 1;
                        hitZombie(z, 10, (z.x - p.x) / d, (z.y - p.y) / d, 90, p, { canCrit: false, proc: false });
                    }
                }
            }
        }
    }
    function updateShots(dt) {
        for (const s of sim.shots) {
            if (s.dead) continue;
            s.life -= dt;
            if (s.life <= 0) { s.dead = true; continue; }
            for (let step = 0; step < 2 && !s.dead; step++) {
                s.x += (s.vx * dt) / 2; s.y += (s.vy * dt) / 2;
                if (s.x < 4 || s.x > W - 4 || s.y < 4 || s.y > H - 4) { s.dead = true; break; }
                const c = clamp((s.x / CELL) | 0, 0, COLS - 1), r = clamp((s.y / CELL) | 0, 0, ROWS - 1);
                if (!navOpen[r * COLS + c]) { s.dead = true; ring(s.x, s.y, "#d6d3d1", 1, 6, 0.15, 1.5); break; }
                for (const z of sim.zombies) {
                    if (z.dead || s.hits.indexOf(z.id) >= 0) continue;
                    if (hyp(z.x - s.x, z.y - s.y) < z.r + 4) {
                        s.hits.push(z.id);
                        const vd = hyp(s.vx, s.vy) || 1;
                        hitZombie(z, s.dmg, s.vx / vd, s.vy / vd, s.kb, playerById(s.owner), { canCrit: true });
                        if (s.pierce > 0) s.pierce--; else s.dead = true;
                        break;
                    }
                }
            }
        }
        sim.shots = sim.shots.filter((s) => !s.dead);
    }
    function updateItems(dt) {
        for (const it of sim.items) {
            it.t += dt;
            if (it.t > 22) { it.dead = true; continue; }
            for (const p of sim.players) {
                if (!p.alive) continue;
                const d = hyp(p.x - it.x, p.y - it.y);
                if (d < p.stats.pickup && d > p.r + 11) {
                    const pull = 260 * dt * (1.3 - d / p.stats.pickup);
                    it.x += ((p.x - it.x) / d) * pull; it.y += ((p.y - it.y) / d) * pull;
                }
                if (d < p.r + 11) { pickupItem(p, it); it.dead = true; break; }
            }
        }
        sim.items = sim.items.filter((it) => !it.dead);
    }
    function update(dt) {
        sim.time += dt;
        if (sim.shake > 0) sim.shake = Math.max(0, sim.shake - dt);
        if (sim.banner) { sim.banner.t -= dt; if (sim.banner.t <= 0) sim.banner = null; }
        ageFx(sim, dt);
        if (sim.phase === "toss") {
            sim.toss.t -= dt;
            if (sim.toss.t <= 0) beginWave(0);
            return;
        }
        if (sim.phase === "draft") {
            sim.draft.timer -= dt;
            if (sim.draft.timer <= 0) {
                for (const p of sim.players) {
                    if (sim.draft.picks[p.owner] == null) sim.draft.picks[p.owner] = sim.draft.options[(rng() * sim.draft.options.length) | 0];
                }
                completeDraft();
            }
            return;
        }
        if (sim.phase !== "fight") return;
        sim.waveT += dt;
        sim.freezeP = Math.max(0, sim.freezeP - dt);
        sim.freezeZ = Math.max(0, sim.freezeZ - dt);
        while (sim.spawnQueue.length && sim.spawnQueue[0].at <= sim.waveT) {
            const s = sim.spawnQueue.shift();
            spawnZombie(s.type, s.elite);
        }
        fieldT -= dt;
        if (fieldT <= 0) { buildField(); fieldT = 0.3; }
        updatePlayers(dt);
        updateZombies(dt);
        if (sim.phase !== "fight") return;
        updateOrbits();
        updateShots(dt);
        updateItems(dt);
        sim.zombies = sim.zombies.filter((z) => !z.dead);
        if (!sim.zombies.length && !sim.spawnQueue.length) {
            sim.score += 100;
            const def = sim.levelDef || getLevelDef(sim.levelNum);
            const lastWave = sim.waveIndex >= totalWavesForLevel(def) - 1;
            if (!lastWave) {
                toast("Wave cleared! Draft a skill.");
                openDraft({ type: "nextWave" });
            } else {
                const cleared = sim.levelNum;
                persistCampaignProgress(cleared);
                if (cleared === CAMPAIGN_TOTAL) {
                    toast("Level 100 cleared! Endless mode unlocked (101+).");
                } else if (cleared > CAMPAIGN_TOTAL) {
                    toast("Endless level " + cleared + " cleared!");
                } else {
                    toast("Level " + cleared + " cleared!");
                }
                openDraft({ type: "nextLevel", levelNum: cleared + 1 });
            }
        }
    }

    function submitAction(action) {
        if (!sim || !action || typeof action !== "object") return;
        const p = sim.players[0];
        if (action.type === "pick") {
            if (sim.phase !== "draft" || !sim.draft || !p) return;
            const id = action.id;
            if (sim.draft.options.indexOf(id) < 0 || sim.draft.picks[p.owner] != null) return;
            sim.draft.picks[p.owner] = id;
            completeDraft();
        }
    }

    function requestDash() { if (sim) tryDash(myPlayerSim()); }
    function syncLocalInput() {
        let mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let my = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        const atk = attackHeldMouse || attackHeldKey || attackHeldTouch;
        const me = sim ? sim.players[0] : null;
        let aim = me ? me.face : -Math.PI / 2, am = aimMode;
        if (am === "mouse" && aimPos && me) aim = Math.atan2(aimPos.y - me.y, aimPos.x - me.x);
        else am = "auto";
        if (me) me.input = { mx, my, aim, atk, aimMode: am };
    }

    /* ---------------- render ---------------- */
    const orbEls = new Map();
    function reconcile(list, map, layer, make, upd) {
        const seen = new Set();
        for (const e of list) {
            seen.add(e.id);
            let el = map.get(e.id);
            if (!el) { el = make(e); map.set(e.id, el); layer.appendChild(el); }
            upd(el, e);
        }
        for (const [id, el] of map) {
            if (!seen.has(id)) { el.remove(); map.delete(id); }
        }
    }
    function updZombie(el, z) {
        let sc = 1, op = 1;
        if (z.st === "rise") { const k = clamp(z.t / 0.5, 0, 1); sc = 0.3 + 0.7 * k; op = k; }
        el.setAttribute("transform", "translate(" + z.x.toFixed(1) + " " + z.y.toFixed(1) + ") scale(" + sc.toFixed(2) + ")");
        el.setAttribute("opacity", op.toFixed(2));
        const wob = z.st === "chase" ? Math.sin(curV.time * 7 + z.id) * 4 : 0;
        const lean = z.st === "strike" ? " scale(1.15 0.9)" : "";
        el._rot.setAttribute("transform", "rotate(" + ((z.dir * 180) / Math.PI + wob).toFixed(1) + ")" + lean);
        const tele = z.st === "windup" || z.st === "stompTele" || z.st === "chargeTele";
        el._arms.setAttribute("transform", tele ? "rotate(-16) scale(1.22)" : "");
        el._flash.setAttribute("opacity", z.hitT > 0 ? 0.75 : 0);
        vis(el._bang, tele);
        if (el._bar) {
            const dmgd = z.hp < z.maxHp;
            vis(el._bar, dmgd);
            if (dmgd) el._barF.setAttribute("width", (clamp(z.hp / z.maxHp, 0, 1) * 22).toFixed(1));
        }
        vis(el._burn, z.burnT > 0);
        vis(el._slow, z.slowT > 0);
        if (el._ring) {
            if (z.st === "stompTele") { vis(el._ring, true); el._ring.setAttribute("r", (95 * clamp(z.t / 0.8, 0, 1)).toFixed(1)); }
            else vis(el._ring, false);
            if (z.st === "chargeTele") { vis(el._line, true); el._line.setAttribute("transform", "rotate(" + ((z.dir * 180) / Math.PI).toFixed(1) + ")"); }
            else vis(el._line, false);
        }
    }
    function updPlayer(el, p) {
        const pal = PALETTES[p.color];
        el.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ")");
        el.setAttribute("opacity", p.alive ? (p.inv > 0 ? (0.55 + 0.35 * Math.sin(curV.time * 24)).toFixed(2) : 1) : 0.5);
        el._body.setAttribute("fill", p.alive ? pal.body : "#57534e");
        el._hood.setAttribute("stroke", p.alive ? pal.hood : "#44403c");
        el._eyes.setAttribute("transform", "translate(" + (Math.cos(p.face) * 2).toFixed(1) + " " + (Math.sin(p.face) * 2).toFixed(1) + ")");
        vis(el._down, !p.alive);
        vis(el._eyes, p.alive);
        vis(el._shield, p.shield > 0);
        if (el._wkey !== p.weapon) { el._wkey = p.weapon; buildWeapon(el._wpn, p.weapon); }
        const w = WEAPONS[p.weapon];
        let ang = p.face;
        if (p.swingT > 0 && w.kind === "melee") {
            const half = ((w.half + p.stats.arcAdd) * Math.PI) / 180;
            const k = 1 - p.swingT / 0.16;
            ang = p.face - half + 2 * half * k;
        }
        vis(el._wpn, p.alive);
        el._wpn.setAttribute("transform", "rotate(" + ((ang * 180) / Math.PI).toFixed(1) + ")");
        el._label.textContent = "YOU";
    }
    function updItem(el, it) {
        el.setAttribute("transform", "translate(" + it.x.toFixed(1) + " " + (it.y + Math.sin(it.t * 3) * 2.5).toFixed(1) + ")");
        el.setAttribute("opacity", it.t > 19 ? (Math.sin(it.t * 12) > 0 ? 1 : 0.25) : 1);
    }
    function updShot(el, s) {
        el.setAttribute("transform", "translate(" + s.x.toFixed(1) + " " + s.y.toFixed(1) + ") rotate(" + ((Math.atan2(s.vy, s.vx) * 180) / Math.PI).toFixed(1) + ")");
    }
    function updPop(el, p) {
        const k = p.t / 0.6;
        el.setAttribute("x", p.x.toFixed(1));
        el.setAttribute("y", (p.y - 24 * k).toFixed(1));
        el.setAttribute("opacity", (1 - k).toFixed(2));
    }
    function updRing(el, r) {
        const k = r.t / r.dur;
        el.setAttribute("cx", r.x.toFixed(1));
        el.setAttribute("cy", r.y.toFixed(1));
        el.setAttribute("r", (r.r0 + (r.r1 - r.r0) * k).toFixed(1));
        el.setAttribute("opacity", (0.9 * (1 - k)).toFixed(2));
        el.setAttribute("stroke-width", (r.w * (1 - k) + 0.5).toFixed(1));
        if (r.fill) el.setAttribute("fill-opacity", (0.15 * (1 - k)).toFixed(2));
    }
    function updSwing(el, p) {
        const w = WEAPONS[p.weapon];
        const range = w.range + p.stats.rangeAdd;
        const half = ((w.half + p.stats.arcAdd) * Math.PI) / 180;
        const a0 = p.face - half, a1 = p.face + half;
        const x0 = p.x + Math.cos(a0) * range, y0 = p.y + Math.sin(a0) * range;
        const x1 = p.x + Math.cos(a1) * range, y1 = p.y + Math.sin(a1) * range;
        const large = half * 2 > Math.PI ? 1 : 0;
        el.setAttribute("d", "M" + p.x.toFixed(1) + " " + p.y.toFixed(1) + " L" + x0.toFixed(1) + " " + y0.toFixed(1) + " A" + range + " " + range + " 0 " + large + " 1 " + x1.toFixed(1) + " " + y1.toFixed(1) + " Z");
        el.setAttribute("opacity", ((p.swingT / 0.16) * 0.9).toFixed(2));
    }
    function makeBlade() {
        return mk("path", { d: "M0 -7 L3 0 L0 7 L-3 0 Z", fill: "#e2e8f0", stroke: "#94a3b8", "stroke-width": 1 });
    }
    function updBlade(el, b) {
        el.setAttribute("transform", "translate(" + b.x.toFixed(1) + " " + b.y.toFixed(1) + ") rotate(" + (((b.a * 180) / Math.PI) + 45).toFixed(1) + ")");
    }
    function render(v) {
        curV = v;
        if (!v) { syncOverlays(null); return; }
        const sig = v.level.cells.join(",");
        if (sig !== obstSig) {
            obstSig = sig;
            let h = "";
            for (const i of v.level.cells) {
                const c = i % COLS, r = (i / COLS) | 0;
                h += '<rect x="' + (c * CELL + 3) + '" y="' + (r * CELL + 3) + '" width="' + (CELL - 6) + '" height="' + (CELL - 6) + '" rx="7" fill="#262b24" stroke="#3a4136" stroke-width="1.5"/>';
                h += '<rect x="' + (c * CELL + 7) + '" y="' + (r * CELL + 7) + '" width="' + (CELL - 14) + '" height="4" rx="2" fill="#ffffff08"/>';
            }
            R.obst.innerHTML = h;
        }
        const sh = v.shake > 0 ? v.shake * 14 : 0;
        R.world.setAttribute("transform", sh ? "translate(" + ((Math.random() - 0.5) * sh).toFixed(1) + " " + ((Math.random() - 0.5) * sh).toFixed(1) + ")" : "");
        reconcile(v.zombies, zEls, R.zombies, makeZombieEl, updZombie);
        reconcile(v.players, pEls, R.players, makePlayerEl, updPlayer);
        reconcile(v.items, iEls, R.items, makeItemEl, updItem);
        reconcile(v.shots, sEls, R.shots, makeShotEl, updShot);
        reconcile(v.pops, popEls, R.pops, makePopEl, updPop);
        reconcile(v.rings, ringEls, R.rings, makeRingEl, updRing);
        const swingers = v.players.filter((p) => p.alive && p.swingT > 0 && WEAPONS[p.weapon].kind === "melee");
        reconcile(swingers, swingEls, R.swings, function () {
            return mk("path", { fill: "#fef3c7", "fill-opacity": 0.22, stroke: "#fde68a", "stroke-width": 2.5, "stroke-linecap": "round" });
        }, updSwing);
        const blades = [];
        for (const p of v.players) {
            if (!p.alive || p.stats.orbits <= 0) continue;
            for (let i = 0; i < p.stats.orbits; i++) {
                const a = v.time * 3.2 + (i * TAU) / p.stats.orbits;
                blades.push({ id: p.id + "_" + i, x: p.x + Math.cos(a) * 34, y: p.y + Math.sin(a) * 34, a });
            }
        }
        reconcile(blades, orbEls, R.players, makeBlade, updBlade);
        if (v.banner) {
            const k = clamp(v.banner.t / 0.4, 0, 1);
            R.banner.textContent = v.banner.txt;
            R.banner.setAttribute("opacity", k.toFixed(2));
            R.bannerSub.textContent = v.banner.sub || "";
            R.bannerSub.setAttribute("opacity", k.toFixed(2));
        } else {
            R.banner.setAttribute("opacity", 0);
            R.bannerSub.setAttribute("opacity", 0);
        }
        const me = v.players[0];
        if (aimPos && aimMode === "mouse" && me && me.alive && v.phase === "fight") {
            R.aim.setAttribute("cx", aimPos.x.toFixed(1));
            R.aim.setAttribute("cy", aimPos.y.toFixed(1));
            R.aim.setAttribute("opacity", 0.8);
        } else R.aim.setAttribute("opacity", 0);
        const boss = v.bossId != null ? v.zombies.find((z) => z.id === v.bossId) : null;
        if (boss) { vis(R.boss, true); R.bossFill.style.width = (clamp(boss.hp / boss.maxHp, 0, 1) * 100).toFixed(1) + "%"; }
        else vis(R.boss, false);
        updateHud(v);
        syncOverlays(v);
    }

    /* ---------------- HUD & overlays ---------------- */
    function updateHud(v) {
        R.level.textContent = String(v.levelNum || 1);
        R.lives.textContent = String(v.players.filter((p) => p.alive).length);
        R.score.textContent = String(v.score);
        const me = v.players[0];
        R.hp.style.width = (100 * clamp((me?.hp || 0) / (me?.maxHp || 1), 0, 1)).toFixed(0) + "%";

        if (me) {
            const cool = me.dashCd > 0;
            R.dashBtn.classList.toggle("cool", cool);
            R.dashBtn.textContent = cool ? me.dashCd.toFixed(1) : "DASH";
        }
    }
    /* ikon + label diperbarui lewat span, bukan textContent (iconSVG tidak boleh hilang) */
    function setIconBtn(btn, icon, label, title) {
        if (!btn) return;
        if (btn.dataset.icon !== icon) {
            btn.dataset.icon = icon;
            btn.innerHTML = iconSVG(icon, { size: 14 }) + '<span class="zs-btn-label">' + label + '</span>';
        } else {
            const span = btn.querySelector(".zs-btn-label");
            if (span && span.textContent !== label) span.textContent = label;
        }
        btn.setAttribute("aria-label", label);
        if (title) btn.setAttribute("title", title);
    }
    function anyOverlay() { return helpOpen || cheatsOpen; }
    function syncOverlays(v) {
        const phase = v ? v.phase : "wait";
        const blocked = anyOverlay();
        
        vis(OV.start, !!v && phase === "menu" && !blocked && !v.paused);
        vis(OV.pause, !!v && v.paused && !blocked && (phase === "fight" || phase === "toss" || phase === "draft"));
        vis(OV.draft, !!v && phase === "draft" && !blocked);
        vis(OV.over, !!v && phase === "over" && !blocked);
        vis(OV.help, helpOpen);
        vis(OV.cheats, cheatsOpen);
        if (R.startProg) R.startProg.textContent = "Progress: unlocked level " + (campaign.unlocked || 1) + " / " + CAMPAIGN_TOTAL + " · Best score " + (campaign.bestScore || 0) + " · Best level " + (campaign.bestLevel || 0);
        
        
        
        
        
        if (!v) return;

        setIconBtn(R.pauseBtn, v.paused ? "play" : "pause", v.paused ? "Resume" : "Pause", v.paused ? "Resume (P)" : "Pause (P)");
        if (phase === "draft" && v.draft) {
            const sig = v.draft.options.join(",") + "|" + JSON.stringify(v.draft.picks) + "|" + v.wave;
            if (sig !== draftSig) {
                draftSig = sig;
                const me = v.players[0];
                const myPick = v.draft.picks[0];
                R.draftCards.innerHTML = v.draft.options.map((id, i) => {
                    const s = SKILL_BY_ID[id];
                    const lv = me ? (me.skills[id] || 0) : 0;
                    const picked = myPick === id;
                    const dim = myPick != null && !picked;
                    return '<button type="button" class="zs-skill gui-choice' + (picked ? " picked" : "") + (dim ? " dim" : "") + '" data-pick="' + id + '">' +
                        '<div class="ic">' + s.icon + '</div>' +
                        '<div class="rar" style="color:' + RARITY[s.rarity].c + '">' + RARITY[s.rarity].label + '</div>' +
                        '<h4>' + s.name + '</h4><p>' + s.desc + '</p>' +
                        '<span class="lv">' + (lv ? "Lv " + lv + " \u2192 " + (lv + 1) : "New") + ' \u00B7 key ' + (i + 1) + '</span></button>';
                }).join("");
            }
            const owners = v.players.map((p) => p.owner);
            const done = owners.filter((o) => v.draft.picks[o] != null).length;
            R.draftWait.textContent = v.players.length > 1 && done < owners.length ? "Picked " + done + "/" + owners.length + " \u2014 waiting for partner\u2026" : "";
            const def = v.levelDef || getLevelDef(v.levelNum || 1);
            const nextAction = v.draft.nextAction || { type: "nextWave" };
            const nextLabel = nextAction.type === "nextLevel"
                ? ("Lanjut ke level " + nextAction.levelNum + (nextAction.levelNum > CAMPAIGN_TOTAL ? " (Endless)" : ""))
                : ("Lanjut wave " + ((v.waveIndex || 0) + 2) + "/" + totalWavesForLevel(def));
            R.draftSub.textContent = "Level " + (v.levelNum || 1) + " · " + (def.name || "Scenario") + " cleared step. " + nextLabel + ". Auto-pick in " + Math.max(0, Math.ceil(v.draft.timer)) + "s.";
        }
        if (phase === "over" && v.over) {
            R.ovTitle.textContent = v.over.win ? "You win!" : "Game over";
            R.ovTitle.style.color = v.over.win ? "#65a30d" : "#dc2626";
            R.ovSub.textContent = v.over.reason;
            R.ovStats.innerHTML = [
                ["Score", v.over.score], ["Best", best], ["Kills", v.over.kills],
                ["Level", (v.over.levelNum || 1) + (v.over.levelNum > CAMPAIGN_TOTAL ? " (Endless)" : "")], ["Skills", v.over.skills],
            ].map((kv) => '<div class="zs-stat"><b>' + kv[1] + '</b><span>' + kv[0] + '</span></div>').join("");
            R.ovCheat.textContent = v.over.cheated ? "Cheats were used \u2014 score not saved to best." : "";
            
        }
    }

    /* ---------------- panel, cheat, pause ---------------- */
    function syncCheatGrid() {
        for (const b of root.querySelectorAll("[data-cheat-t]")) {
            const on = cheats[b.dataset.cheatT];
            b.classList.toggle("on", on);
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }
    function markCheated() {
        if (sim && !sim.cheated) { sim.cheated = true; toast("Cheats enabled \u2014 best score disabled"); }
    }
    function cheatAction(id) {
        if (!sim || sim.phase === "menu" || sim.phase === "over") { toast("Start a run first"); return; }
        markCheated();
        const me = myPlayerSim();
        if (id === "heal") { for (const p of sim.players) if (p.alive) p.hp = p.maxHp; toast("Team healed"); }
        else if (id === "score") { sim.score += 500; toast("+500 score"); }
        else if (id === "skip") {
            if (sim.phase !== "fight") { toast("Only during a wave"); return; }
            sim.spawnQueue.length = 0;
            for (const z of sim.zombies.slice()) killZombie(z, me);
            toast("Wave cleared");
        }
        else if (id === "boss") {
            if (sim.phase !== "fight") { toast("Only during a wave"); return; }
            if (sim.bossId != null) toast("Boss already active");
            else { spawnZombie("boss", false); toast("Boss spawned"); }
        }
        else if (id === "weapon") {
            if (me) {
                const i = (WEAPON_KEYS.indexOf(me.weapon) + 1) % WEAPON_KEYS.length;
                me.weapon = WEAPON_KEYS[i]; me.ammo = WEAPONS[me.weapon].ammo || 0;
                toast("Weapon: " + WEAPONS[me.weapon].name);
            }
        }
        else if (id === "skill") {
            if (me) {
                const s = SKILLS[(Math.random() * SKILLS.length) | 0];
                me.skills[s.id] = (me.skills[s.id] || 0) + 1;
                me.stats = computeStats(me.skills);
                me.maxHp = me.stats.maxHp;
                if (s.id === "vital") me.hp = Math.min(me.maxHp, me.hp + 20);
                toast(s.name + " Lv" + me.skills[s.id]);
            }
        }
        else if (id === "level") {
            sim.level = generateLevel((Math.random() * 1e9) | 0);
            setNav(sim.level);
            for (const p of sim.players) collideWorld(p);
            for (const z of sim.zombies) collideWorld(z);
            toast("Layout rerolled");
        }
        sfx("click");
    }
    /* Pause: tik/timer/bot berhenti; penanda waktu di-geser saat resume. */
    function setPaused(on) {
        if (!sim || sim.paused === on) return;
        if (on) {
            pauseStamp = performance.now();
            sim.paused = true;
        } else {
            if (pauseStamp) {
                const d = performance.now() - pauseStamp;
                pauseStamp = 0;
            }
            sim.paused = false;
            overlayAutoPaused = false;
        }
    }
    function syncOverlayPause() {
        if (!sim) return;
        const live = sim.phase === "fight" || sim.phase === "toss" || sim.phase === "draft";
        if (anyOverlay() && !sim.paused && live) { setPaused(true); overlayAutoPaused = true; }
        else if (!anyOverlay() && overlayAutoPaused) setPaused(false);
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncOverlayPause();
        sfx("click");
        render(view);
    }
    function toggleCheats(on) {
        
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        if (cheatsOpen) syncCheatGrid();
        syncOverlayPause();
        sfx("click");
        render(view);
    }
    function closeOverlays() {
        if (helpOpen) toggleHelp(false);
        else if (cheatsOpen) toggleCheats(false);
    }
    function togglePause() {
        if (anyOverlay()) { closeOverlays(); return; }
        if (!sim) return;
        if (sim.phase !== "fight" && sim.phase !== "toss" && sim.phase !== "draft") return;
        setPaused(!sim.paused);
    }

    /* ---------------- input ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) {
            if (!sim || sim.phase === "menu") { startRun(); setPaused(true); }
            else togglePause();
            return;
        }
        if (t.closest("[data-restart]")) { closeOverlays(); startRun(); return; }
        const pick = t.closest("[data-pick]");
        if (pick) { submitAction({ type: "pick", id: pick.dataset.pick }); return; }
        const ct = t.closest("[data-cheat-t]");
        if (ct) {
            const id = ct.dataset.cheatT;
            cheats[id] = !cheats[id];
            if (cheats[id]) markCheated();
            syncCheatGrid(); sfx("click");
            return;
        }
        const ca = t.closest("[data-cheat-a]");
        if (ca) { cheatAction(ca.dataset.cheatA); return; }
        const act = t.closest("[data-act]");
        if (!act) return;
        const a = act.dataset.act;
        if (a === "start") { startRun(campaign.unlocked || 1); }
        else if (a === "start1") { startRun(1); }
        else if (a === "resume") { if (sim) setPaused(false); }
        else if (a === "help") toggleHelp(true);
        else if (a === "cheats") toggleCheats();
        else if (a === "closepanel") closeOverlays();
        else if (a === "mute") {
            muted = !muted;
            if (R.sndBtn) setIconBtn(R.sndBtn, muted ? "volumeX" : "volume", muted ? "Muted" : "Sound", "Sound");
        }
        else if (a === "touch") { root.querySelector(".zs").classList.toggle("touch"); }
    }
    function boardPos(e) {
        const svg = R.board;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const m = svg.getScreenCTM();
        if (!m) return null;
        const p = pt.matrixTransform(m.inverse());
        return { x: p.x, y: p.y };
    }
    function onKeyDown(e) {
        if (!mounted) return;
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const c = e.code;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(c) >= 0) e.preventDefault();
        /* prioritas: help -> cheats -> pause / Escape -> aksi game */
        if (c === "KeyH") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!e.repeat && !helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") { if (!e.repeat) togglePause(); e.preventDefault(); return; }
        if (anyOverlay()) return;
        if (c === "KeyR") { if (!e.repeat) startRun(); e.preventDefault(); return; }
        if (c === "ArrowUp" || c === "KeyW") keys.up = true;
        else if (c === "ArrowDown" || c === "KeyS") keys.down = true;
        else if (c === "ArrowLeft" || c === "KeyA") keys.left = true;
        else if (c === "ArrowRight" || c === "KeyD") keys.right = true;
        else if (c === "Space") attackHeldKey = true;
        else if (c === "ShiftLeft" || c === "ShiftRight") { if (!e.repeat) requestDash(); }
        else if (c === "Enter") { if (!e.repeat && sim && (sim.phase === "menu" || sim.phase === "over")) startRun(); }
        else if (c === "Digit1" || c === "Digit2" || c === "Digit3") {
            if (view && view.phase === "draft" && view.draft) {
                const id = view.draft.options[Number(c.slice(5)) - 1];
                if (id) submitAction({ type: "pick", id });
            }
        }
    }
    function onKeyUp(e) {
        const c = e.code;
        if (c === "ArrowUp" || c === "KeyW") keys.up = false;
        else if (c === "ArrowDown" || c === "KeyS") keys.down = false;
        else if (c === "ArrowLeft" || c === "KeyA") keys.left = false;
        else if (c === "ArrowRight" || c === "KeyD") keys.right = false;
        else if (c === "Space") attackHeldKey = false;
    }
    function onBlur() {
        keys.up = keys.down = keys.left = keys.right = false;
        attackHeldMouse = attackHeldKey = attackHeldTouch = false;
    }
    function onVis() {
        if (document.hidden && sim && !sim.paused && sim.phase === "fight") {
            setPaused(true);
        }
    }
    function onBoardMove(e) {
        if (e.pointerType === "mouse") { aimPos = boardPos(e); aimMode = "mouse"; }
    }
    function onBoardDown(e) {
        if (e.pointerType !== "mouse") return;
        e.preventDefault();
        if (e.button === 2) requestDash();
        else attackHeldMouse = true;
    }
    function onBoardLeave() { aimPos = null; }
    function onWinPointerUp() { attackHeldMouse = false; }
    function onCtx(e) { e.preventDefault(); }
    function onPadDown(e) {
        const b = e.target.closest("button[data-dir]");
        if (!b) return;
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (err) { }
        padPointers.set(e.pointerId, b.dataset.dir);
        keys[b.dataset.dir] = true;
    }
    function onPadUp(e) {
        const dir = padPointers.get(e.pointerId);
        if (dir) { keys[dir] = false; padPointers.delete(e.pointerId); }
    }
    function onHitDown(e) {
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { }
        attackHeldTouch = true;
    }
    function onHitUp() { attackHeldTouch = false; }
    function onDashDown(e) { e.preventDefault(); requestDash(); }
    function ageToasts(dt) {
        if (!toastList.length) {
            if (toastSig !== "") { toastSig = ""; R.toasts.innerHTML = ""; }
            return;
        }
        for (const t of toastList) t.t -= dt;
        toastList = toastList.filter((t) => t.t > 0);
        const sig = toastList.map((t) => t.txt).join("|");
        if (sig !== toastSig) {
            toastSig = sig;
            R.toasts.innerHTML = toastList.map((t) => '<div class="zs-toast">' + t.txt + "</div>").join("");
        }
    }

    /* ---------------- loop ---------------- */
    function tick(t) {
        if (!mounted) return;
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;
        const frozen = anyOverlay() || (!!sim && sim.paused);
        if (!frozen) syncLocalInput();
        if (sim) {
            if (!frozen && (sim.phase === "fight" || sim.phase === "draft")) {
                update(dt * (cheats.slowmo ? 0.5 : 1));
            }
            render(sim);
        }
        if (!frozen) ageToasts(dt);
    }

    /* ---------------- init ---------------- */
    function buildDots() {
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
            mk("circle", { cx: c * CELL + CELL / 2, cy: r * CELL + CELL / 2, r: 1.3, fill: "#ffffff06" }, R.dots);
        }
    }
    buildDots();
    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointerup", onWinPointerUp);
    R.board.addEventListener("pointermove", onBoardMove);
    R.board.addEventListener("pointerdown", onBoardDown);
    R.board.addEventListener("pointerleave", onBoardLeave);
    R.board.parentNode.addEventListener("contextmenu", onCtx);
    R.pad.addEventListener("pointerdown", onPadDown);
    R.pad.addEventListener("pointerup", onPadUp);
    R.pad.addEventListener("pointercancel", onPadUp);
    R.pad.addEventListener("lostpointercapture", onPadUp);
    R.hitBtn.addEventListener("pointerdown", onHitDown);
    R.hitBtn.addEventListener("pointerup", onHitUp);
    R.hitBtn.addEventListener("pointercancel", onHitUp);
    R.hitBtn.addEventListener("lostpointercapture", onHitUp);
    R.dashBtn.addEventListener("pointerdown", onDashDown);
    resetSim();
    render(view);
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"zombie-survival"));
            mounted = false;
            if (raf) cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("blur", onBlur);
            window.removeEventListener("pointerup", onWinPointerUp);
            try { if (audio) audio.close(); } catch (e) { }
            root.replaceChildren();
        },
    };
}