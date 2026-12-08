/* ============================================================
   games/airplane-combat.js  —  SKY ARCADE
   2D side-scrolling air combat (arcade): 100-mission campaign,
   endless generated waves from level 101+.
   Template module:  export function mount(root, context)
   Register metadata + path in GAMES inside app.js.
   ============================================================ */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- airplane-combat (.sa-) ---- */
.sa{--bg:#f8fafc;--surface:#fff;--ink:#334155;--mut:#64748b;--line:#e2e8f0;--acc:#4f46e5;--ok:#0f766e;--warn:#b45309;--danger:#dc2626}
.sa-board{position:relative;width:100%;aspect-ratio:16/9;padding:0;border:0;background:var(--bg);border-radius:12px;overflow:hidden;box-sizing:border-box}
.sa .sa-board[data-board]:has(.gui-board-top){padding-top:52px}
.sa .sa-board[data-board] .gui-board-top{z-index:3}
.sa .sa-board[data-board] .gui-ov{z-index:4}
.sa-canvas{display:block;width:100%;height:100%;max-width:100%;touch-action:none;cursor:crosshair}
.sa .sa-board[data-board]:has(.gui-board-top) .sa-canvas{width:auto;height:100%;max-width:100%;aspect-ratio:16/9;margin:0 auto}
.sa.game-fill > .sa-board:not(:has(.gui-ov:not([hidden]))){aspect-ratio:16/9;flex:0 0 auto}
.sa.game-fill > .sa-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.sa .sa-board:has(.gui-ov:not([hidden])) .sa-canvas{position:absolute;top:50%;left:0;right:0;width:100%;height:auto;max-height:100%;aspect-ratio:16/9;transform:translateY(-50%);margin:0 auto}
.sa .gui-grid{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}
.sa-craft{display:flex;flex-direction:column;align-items:center;width:100%;padding:10px 8px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;text-align:center;transition:border-color .15s,background .15s,transform .15s}
.sa-craft:hover{border-color:var(--gui-accent);transform:translateY(-2px)}
.sa-craft.on{border-color:var(--gui-accent);background:var(--gui-accent-soft)}
.sa-art{display:grid;place-items:center;width:100%;height:58px;margin-bottom:7px;border:1px solid var(--gui-line);border-radius:9px;background:var(--gui-surface-soft);color:var(--gui-accent);overflow:hidden}
.sa-art svg{display:block;width:86px;height:48px;filter:drop-shadow(0 2px 1px rgba(15,23,42,.25))}
.sa-craft.on .sa-art{background:var(--gui-accent-soft);border-color:var(--gui-accent)}
.sa-craft .n{font-size:12px;font-weight:700}
.sa-craft .s{margin-top:2px;font:600 9px/1.5 ui-monospace,monospace;letter-spacing:.06em;color:var(--gui-muted);text-transform:uppercase}
.sa-craft .b{margin-top:1px;font:700 8px/1.4 ui-monospace,monospace;letter-spacing:.04em;color:var(--gui-amber);text-transform:uppercase}
.sa-stat{display:grid;grid-template-columns:26px 1fr;align-items:center;gap:6px;width:100%;margin-top:4px;font:700 8px/1 ui-monospace,monospace;color:var(--gui-muted);text-align:left}
.sa-stat i{position:relative;display:block;height:5px;border-radius:3px;background:var(--gui-line);overflow:hidden}
.sa-stat i::after{content:"";position:absolute;inset:0 auto 0 0;width:var(--v,0%);border-radius:3px;background:var(--gui-accent)}
.sa .gui-card.gui-wide .sa-foes{display:block}
.sa-foe-summary{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.sa-foe-summary span{padding:4px 9px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface-soft);font:700 9px/1.2 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--gui-muted)}
.sa-foe-sep{display:flex;justify-content:space-between;align-items:baseline;margin:12px 0 8px;font:700 10px/1 ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--gui-muted)}
.sa-foe-sep b{color:var(--gui-ink)}
.sa .gui-card.gui-wide .sa-foe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:10px}
.sa-foe{display:flex;flex-direction:column;padding:10px;border:1px solid var(--gui-line);border-top:3px solid var(--foe-col);border-radius:12px;background:var(--gui-surface)}
.sa-foe-art{display:grid;place-items:center;height:58px;margin-bottom:8px;border-radius:9px;background:color-mix(in srgb,var(--foe-col) 12%,#f8fafc);overflow:hidden}
.sa-foe-art svg{display:block;width:100px;height:52px;filter:drop-shadow(0 2px 1px rgba(15,23,42,.18))}
.sa-foe-head{display:flex;justify-content:space-between;align-items:center;gap:6px}
.sa-foe .n{font-size:13px;font-weight:800;color:var(--gui-ink)}
.sa-foe .k{flex:none;padding:2px 6px;border-radius:999px;background:var(--gui-surface-soft);font:700 8px/1.4 ui-monospace,monospace;letter-spacing:.08em;color:var(--foe-col)}
.sa-foe .role{min-height:25px;margin:3px 0 8px;font:500 9px/1.4 ui-monospace,monospace;color:var(--gui-muted)}
.sa .sa-foe .sa-fstat{display:grid;grid-template-columns:28px 1fr;grid-template-rows:auto auto;align-items:center;column-gap:6px;margin-top:5px}
.sa-fstat u{font:700 8px/1 ui-monospace,monospace;letter-spacing:.06em;color:var(--gui-muted);text-decoration:none}
.sa-fstat b{font:700 11px/1.2 ui-monospace,monospace;color:var(--gui-ink);text-align:right;font-variant-numeric:tabular-nums}
.sa-fstat i{grid-column:2;position:relative;display:block;height:4px;margin-top:3px;border-radius:2px;background:var(--gui-line);overflow:hidden}
.sa-fstat i::after{content:"";position:absolute;inset:0 auto 0 0;width:var(--v,0%);border-radius:2px;background:var(--foe-col)}
.sa-ftags{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto;padding-top:9px}
.sa-ftags span{padding:2px 6px;border:1px solid color-mix(in srgb,var(--foe-col) 50%,transparent);border-radius:4px;font:700 8px/1.3 ui-monospace,monospace;letter-spacing:.05em;color:var(--foe-col)}
@media(max-width:640px){.sa-craft{padding:8px}.sa-craft .s{display:none}.sa .sa-board[data-board]:has(.gui-board-top){padding-top:64px}}
`;


const W = 960, H = 540, GROUND = 470;
const BOUND = { x0: 30, x1: W - 46, y0: 42, y1: GROUND - 26 };
const SLOTS = [{ x: 252, y: 300 }, { x: 152, y: 186 }];

export const META = {
    id: "airplane-combat",
    name: "Airplane Combat",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Side-scrolling air combat: weather themes, bullet-hell bosses, flares & power-ups.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 24h29l7-4v8l-7-4"/><path d="M26 24L14 12m12 12L14 36"/><path d="M34 24l6-8"/><path d="M8 24l-3-5h6l3 5-3 5H5z"/><circle cx="24" cy="21" r="2.5" fill="#fde047" stroke="none"/></svg>',
    bg: ["#7dd3fc", "#4338ca"],
    bestKey: "sky-arcade-best",
};

/* Tema cuaca / waktu: gradien langit, celestial, awan, gunung, tanah. */
const THEMES = [
    { name: "CLEAR DAY", top: "#7dd3fc", bot: "#e0f2fe", sun: "#fde047", sunY: 90, star: 0, rain: 0, cloud: "#ffffff", far: "#94a3b8", farCap: "#f8fafc", near: "#64748b", ground: "#86efac", edge: "#4ade80", accent: "#4f46e5", night: 0 },
    { name: "DAWN PATROL", top: "#fbcfe8", bot: "#fed7aa", sun: "#fb923c", sunY: 150, star: 0, rain: 0, cloud: "#fce7f3", far: "#c084fc", farCap: "#fdf4ff", near: "#a855f7", ground: "#fde68a", edge: "#fbbf24", accent: "#db2777", night: 0 },
    { name: "DUSK STRIKE", top: "#6d28d9", bot: "#fb923c", sun: "#f97316", sunY: 210, star: 0.4, rain: 0, cloud: "#fdba74", far: "#7c3aed", farCap: "#ede9fe", near: "#5b21b6", ground: "#a78bfa", edge: "#8b5cf6", accent: "#f59e0b", night: 0 },
    { name: "NIGHT RAID", top: "#0f172a", bot: "#334155", sun: "#e2e8f0", sunY: 80, star: 1, rain: 0, cloud: "#475569", far: "#1e293b", farCap: "#94a3b8", near: "#0b1220", ground: "#1e293b", edge: "#38bdf8", accent: "#38bdf8", night: 1 },
    { name: "STORM FRONT", top: "#475569", bot: "#94a3b8", sun: "#cbd5e1", sunY: 70, star: 0, rain: 1, cloud: "#64748b", far: "#334155", farCap: "#cbd5e1", near: "#1e293b", ground: "#475569", edge: "#94a3b8", accent: "#0ea5e9", night: 0 },
];

const AIRCRAFT = {
    interceptor: { label: "Interceptor", hp: 70, armor: 1, spd: 340, gun: 5, rate: 0.075, special: "swarm", ammo: 10, sDmg: 36, sCd: 0.5, bombs: 1, bombCd: 0.9, glyph: "interceptor" },
    fighter: { label: "Fighter", hp: 95, armor: 3, spd: 285, gun: 6, rate: 0.100, special: "ap", ammo: 6, sDmg: 48, sCd: 0.85, bombs: 1, bombCd: 1.0, glyph: "fighter" },
    striker: { label: "Striker", hp: 120, armor: 5, spd: 240, gun: 7, rate: 0.120, special: "carpet", ammo: 8, sDmg: 48, sCd: 1.5, bombs: 1, bombCd: 0.9, carpet: true, glyph: "striker" },
    heli: { label: "Helicopter", hp: 110, armor: 4, spd: 205, gun: 6, rate: 0.090, special: "rocket", ammo: 14, sDmg: 20, sCd: 0.24, bombs: 2, bombCd: 0.8, glyph: "heli" },
    bomber: { label: "Bomber", hp: 165, armor: 7, spd: 180, gun: 5, rate: 0.180, special: "bigbomb", ammo: 10, sDmg: 62, sCd: 1.00, bombs: 3, bombCd: 1.2, glyph: "bomber", twin: true },
    uav: { label: "UAV", hp: 60, armor: 1, spd: 360, gun: 4, rate: 0.060, special: "drone", ammo: 8, sDmg: 24, sCd: 0.6, bombs: 1, bombCd: 0.7, glyph: "uav" },
    gunship: { label: "Gunship", hp: 200, armor: 9, spd: 155, gun: 9, rate: 0.160, special: "barrage", ammo: 6, sDmg: 14, sCd: 2.4, bombs: 4, bombCd: 1.4, glyph: "gunship", twin: true },
    weasel: { label: "Wild Weasel", hp: 130, armor: 4, spd: 265, gun: 6, rate: 0.110, special: "sead", ammo: 5, sDmg: 0, sCd: 6.0, bombs: 2, bombCd: 1.0, glyph: "weasel" },
    stealth: { label: "Stealth", hp: 80, armor: 2, spd: 330, gun: 5, rate: 0.090, special: "cloak", ammo: 5, sDmg: 0, sCd: 5.5, bombs: 1, bombCd: 0.9, glyph: "stealth" },
};
const CRAFTS = Object.keys(AIRCRAFT);
const SPECIAL_LABEL = {
    swarm: "SWARM", ap: "AP MISSILE", barrage: "MINIGUN", drone: "SEEKER DRONE",
    sead: "SEAD", cloak: "CLOAK", carpet: "CARPET", rocket: "ROCKET POD", bigbomb: "NUKE BOMB",
};

const ENEMY = {
    dart: { air: 1, hp: 20, spd: 270, dmg: 4, score: 60, r: 14, col: "#db2777" },
    wing: { air: 1, hp: 44, spd: 195, dmg: 5, score: 90, r: 16, col: "#dc2626" },
    gunship: { air: 1, hp: 125, spd: 100, dmg: 6, score: 190, r: 22, col: "#b45309" },
    drone: { air: 1, hp: 12, spd: 255, dmg: 9, score: 45, r: 12, col: "#7c3aed", ram: 1 },
    seeker: { air: 1, hp: 30, spd: 430, dmg: 13, score: 120, r: 15, col: "#e11d48", ram: 1 },
    orbiter: { air: 1, hp: 60, spd: 120, dmg: 6, score: 160, r: 17, col: "#0891b2" },
    lancer: { air: 1, hp: 80, spd: 90, dmg: 16, score: 210, r: 19, col: "#be185d" },
    miner: { air: 1, hp: 55, spd: 110, dmg: 8, score: 150, r: 16, col: "#65a30d" },
    ace: { air: 1, hp: 520, spd: 150, dmg: 8, score: 1500, r: 34, col: "#a21caf", boss: 1 },
    flak: { air: 0, hp: 46, spd: 0, dmg: 8, score: 90, r: 18, col: "#a16207" },
    tank: { air: 0, hp: 76, spd: 0, dmg: 12, score: 130, r: 20, col: "#4d7c0f" },
    sam: { air: 0, hp: 58, spd: 0, dmg: 14, score: 160, r: 18, col: "#0284c7" },
    warship: { air: 0, hp: 240, spd: 0, dmg: 11, score: 280, r: 26, col: "#0e7490" },
    cram: { air: 0, hp: 110, spd: 0, dmg: 7, score: 220, r: 19, col: "#c2410c" },
    mortar: { air: 0, hp: 62, spd: 0, dmg: 10, score: 170, r: 18, col: "#78716c" },
    tesla: { air: 0, hp: 90, spd: 0, dmg: 15, score: 230, r: 19, col: "#7c3aed" },
    core: { air: 0, hp: 430, spd: 0, dmg: 0, score: 700, r: 42, col: "#475569" },
    dread: { air: 0, hp: 640, spd: 0, dmg: 12, score: 2200, r: 44, col: "#9f1239", boss: 1 },
};

const CHEAT_TOGGLES = [
    { key: "god", label: "Invincible" },
    { key: "ammo", label: "Infinite ammo" },
    { key: "rapid", label: "Rapid fire" },
    { key: "oneshot", label: "One-shot kill" },
    { key: "slow", label: "Slow enemies" },
    { key: "magnet", label: "Pickup magnet" },
];
const CHEAT_ACTIONS = [
    { key: "heal", label: "Repair hull" },
    { key: "refill", label: "Refill ordnance" },
    { key: "pow", label: "Max gun power" },
    { key: "flare", label: "Refill flares" },
    { key: "score", label: "+2500 score" },
    { key: "clear", label: "Clear wave" },
];

/* ---------------- pure helpers ---------------- */
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function num(v, d) { return typeof v === "number" && isFinite(v) ? v : d; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
function effDamage(dmg, armor) {
    const d = num(dmg, 0);
    if (d <= 0) return 0;
    return Math.max(1, Math.round((d * 10) / (10 + Math.max(0, num(armor, 0)))));
}
function rndOf(s) {
    s.rs = (s.rs + 0x6d2b79f5) | 0;
    let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rr(s, a, b) { return a + rndOf(s) * (b - a); }
function shuffle(arr, s) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rndOf(s) * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
}
function foeCY(f) { return ENEMY[f.kind].air ? f.y : GROUND - (f.kind === "core" || f.kind === "dread" ? 30 : 14); }

/* ============================================================
   CAMPAIGN · 100 handcrafted missions, endless generator 101+
   ------------------------------------------------------------
   LEVELS row shape (static in-file data):
     name   mission name
     theme  THEMES index (weather / time of day)
     pace   spawn gap multiplier (lower = denser)
     speed  world scroll speed
     hp     enemy HP scale in percent (100 = 1x)
     dmg    enemy damage scale in percent (100 = 1x)
     air    ordered air spawn table, "dart*3" = 3 darts
     ground ordered ground spawn table (placed left to right)
     boss   "" | "ace" | "dread" | "ace+dread"
   Mission target: destroy every spawned object (air + ground + boss).
   Level 101+ is generated by levelPlan() from a fixed seed per level.
   ============================================================ */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "skyArcadeCampaign_v2";
const CAMPAIGN_SCHEMA = 2;
const LEGACY_KEYS = ["sky-arcade-best"];

const LEVELS = [
    /* 1-10 · Training Wing */
    { name: "First Sortie", theme: 0, pace: 1.15, speed: 88, hp: 100, dmg: 100, air: "dart*3", ground: "", boss: "" },
    { name: "Coastal Patrol", theme: 0, pace: 1.12, speed: 89, hp: 101, dmg: 101, air: "dart*2 wing*2", ground: "flak", boss: "" },
    { name: "Drone Contact", theme: 1, pace: 1.10, speed: 91, hp: 103, dmg: 101, air: "dart*2 drone wing", ground: "flak", boss: "" },
    { name: "Gunship Alley", theme: 1, pace: 1.08, speed: 92, hp: 104, dmg: 102, air: "wing*2 gunship dart*2", ground: "flak tank", boss: "" },
    { name: "Ace of Dawn", theme: 1, pace: 1.05, speed: 98, hp: 110, dmg: 105, air: "dart*3 wing", ground: "flak", boss: "ace" },
    { name: "Orbit Break", theme: 0, pace: 1.06, speed: 94, hp: 107, dmg: 104, air: "dart*2 orbiter wing*2", ground: "flak tank", boss: "" },
    { name: "Seeker Swarm", theme: 3, pace: 1.04, speed: 96, hp: 108, dmg: 104, air: "drone seeker wing*2 dart*2", ground: "sam", boss: "" },
    { name: "Minefield Run", theme: 3, pace: 1.02, speed: 97, hp: 110, dmg: 105, air: "miner orbiter dart*2 wing", ground: "sam mortar", boss: "" },
    { name: "Crosswind", theme: 4, pace: 1.00, speed: 98, hp: 111, dmg: 106, air: "gunship*2 drone*2 seeker wing*2", ground: "flak tank sam", boss: "" },
    { name: "Iron Dreadnought", theme: 2, pace: 0.98, speed: 102, hp: 117, dmg: 109, air: "wing*2 dart*2 drone", ground: "flak mortar", boss: "dread" },
    /* 11-20 · Storm Squadron */
    { name: "Harbor Strike", theme: 0, pace: 0.98, speed: 101, hp: 114, dmg: 107, air: "dart*3 wing*2 orbiter", ground: "warship flak", boss: "" },
    { name: "Lancer Lock", theme: 2, pace: 0.96, speed: 102, hp: 115, dmg: 108, air: "lancer wing*2 dart*2", ground: "sam tesla", boss: "" },
    { name: "Tesla Grid", theme: 3, pace: 0.95, speed: 103, hp: 117, dmg: 108, air: "drone*3 orbiter*2", ground: "tesla flak", boss: "" },
    { name: "Night Raid", theme: 3, pace: 0.94, speed: 105, hp: 118, dmg: 109, air: "seeker*2 miner gunship wing*2", ground: "mortar cram", boss: "" },
    { name: "Crimson Ace", theme: 1, pace: 0.92, speed: 111, hp: 124, dmg: 112, air: "dart*3 wing*2", ground: "flak tank", boss: "ace" },
    { name: "Mortar Valley", theme: 0, pace: 0.94, speed: 107, hp: 121, dmg: 111, air: "orbiter*2 lancer drone*2", ground: "mortar sam", boss: "" },
    { name: "Carrier Hunt", theme: 2, pace: 0.92, speed: 108, hp: 122, dmg: 111, air: "gunship*2 wing*3", ground: "warship cram", boss: "" },
    { name: "Bunker Line", theme: 4, pace: 0.90, speed: 110, hp: 124, dmg: 112, air: "miner*2 seeker*2 drone*2", ground: "core flak", boss: "" },
    { name: "Thunder Run", theme: 4, pace: 0.88, speed: 111, hp: 125, dmg: 113, air: "lancer orbiter*2 gunship*2 dart*3", ground: "sam tesla tank", boss: "" },
    { name: "Dread at Dusk", theme: 3, pace: 0.88, speed: 115, hp: 131, dmg: 116, air: "dart*2 wing*2 drone", ground: "flak mortar", boss: "dread" },
    /* 21-30 · Desert Front */
    { name: "Sandstorm", theme: 1, pace: 0.90, speed: 114, hp: 128, dmg: 114, air: "dart*4 wing*2", ground: "flak*2", boss: "" },
    { name: "Core Breach", theme: 1, pace: 0.88, speed: 115, hp: 129, dmg: 115, air: "gunship*2 orbiter", ground: "core tank", boss: "" },
    { name: "Scramble", theme: 2, pace: 0.87, speed: 116, hp: 131, dmg: 115, air: "seeker*3 wing*3", ground: "sam*2", boss: "" },
    { name: "Midnight Wing", theme: 3, pace: 0.86, speed: 117, hp: 132, dmg: 116, air: "drone*2 miner lancer", ground: "mortar tesla", boss: "" },
    { name: "Phantom Ace", theme: 2, pace: 0.85, speed: 123, hp: 138, dmg: 119, air: "wing*3 orbiter*2", ground: "tank", boss: "ace" },
    { name: "Canyon Pass", theme: 0, pace: 0.86, speed: 120, hp: 135, dmg: 118, air: "lancer*2 gunship*2 dart*3", ground: "warship sam", boss: "" },
    { name: "SAM Umbrella", theme: 4, pace: 0.84, speed: 121, hp: 136, dmg: 118, air: "orbiter*2 seeker*3", ground: "sam*2 cram", boss: "" },
    { name: "Convoy Ambush", theme: 1, pace: 0.83, speed: 123, hp: 138, dmg: 119, air: "miner*2 gunship*2 wing*3", ground: "tank mortar", boss: "" },
    { name: "Siege of Flak", theme: 2, pace: 0.82, speed: 124, hp: 139, dmg: 120, air: "drone*4 lancer orbiter*2", ground: "flak*2 tesla", boss: "" },
    { name: "Dread Fortress", theme: 3, pace: 0.82, speed: 128, hp: 145, dmg: 123, air: "dart*3 wing*3", ground: "core cram", boss: "dread" },
    /* 31-40 · Arctic Edge */
    { name: "Whiteout", theme: 3, pace: 0.84, speed: 127, hp: 142, dmg: 121, air: "lancer*2 wing*2", ground: "sam tesla", boss: "" },
    { name: "Frozen Gunships", theme: 3, pace: 0.83, speed: 128, hp: 143, dmg: 122, air: "gunship*3 orbiter", ground: "warship", boss: "" },
    { name: "Aurora Strike", theme: 0, pace: 0.82, speed: 129, hp: 145, dmg: 122, air: "dart*4 drone*2 seeker*2", ground: "flak*2 tank", boss: "" },
    { name: "Icebreaker", theme: 4, pace: 0.81, speed: 130, hp: 146, dmg: 123, air: "miner*2 lancer*2 orbiter*2", ground: "mortar cram", boss: "" },
    { name: "Polar Ace", theme: 2, pace: 0.80, speed: 136, hp: 152, dmg: 126, air: "wing*4 drone*2", ground: "sam", boss: "ace" },
    { name: "Blizzard Run", theme: 4, pace: 0.79, speed: 133, hp: 149, dmg: 125, air: "seeker*4 wing*2 gunship", ground: "tesla*2", boss: "" },
    { name: "Tesla Tundra", theme: 3, pace: 0.78, speed: 134, hp: 150, dmg: 125, air: "orbiter*3 lancer", ground: "warship sam", boss: "" },
    { name: "Carrier Grave", theme: 2, pace: 0.77, speed: 136, hp: 152, dmg: 126, air: "gunship*2 miner*2 drone*3", ground: "core flak", boss: "" },
    { name: "Last Light", theme: 1, pace: 0.76, speed: 137, hp: 153, dmg: 127, air: "dart*4 lancer*2 wing*3", ground: "tank mortar sam", boss: "" },
    { name: "Dread Glacier", theme: 3, pace: 0.76, speed: 141, hp: 159, dmg: 130, air: "wing*3 orbiter*2", ground: "flak*2", boss: "dread" },
    /* 41-50 · Jungle Fire */
    { name: "Green Hell", theme: 1, pace: 0.78, speed: 140, hp: 156, dmg: 128, air: "dart*4 drone*2", ground: "flak tank", boss: "" },
    { name: "River Patrol", theme: 0, pace: 0.77, speed: 141, hp: 157, dmg: 129, air: "wing*3 gunship*2", ground: "warship", boss: "" },
    { name: "Orbiter Nest", theme: 4, pace: 0.76, speed: 142, hp: 159, dmg: 129, air: "orbiter*3 seeker*2", ground: "sam*2", boss: "" },
    { name: "Lancer Crossfire", theme: 2, pace: 0.75, speed: 143, hp: 160, dmg: 130, air: "lancer*3 drone*3", ground: "tesla mortar", boss: "" },
    { name: "Ace of Embers", theme: 2, pace: 0.74, speed: 149, hp: 166, dmg: 133, air: "gunship*2 wing*2", ground: "flak tank", boss: "ace" },
    { name: "Minefield Delta", theme: 4, pace: 0.73, speed: 146, hp: 163, dmg: 132, air: "miner*3 drone*2 wing*2", ground: "cram sam", boss: "" },
    { name: "Gunship Column", theme: 1, pace: 0.72, speed: 147, hp: 164, dmg: 132, air: "gunship*3 orbiter*2", ground: "warship tank", boss: "" },
    { name: "Bunker Complex", theme: 0, pace: 0.71, speed: 149, hp: 166, dmg: 133, air: "seeker*4 lancer*2", ground: "core mortar", boss: "" },
    { name: "Monsoon", theme: 4, pace: 0.70, speed: 150, hp: 167, dmg: 134, air: "dart*5 wing*3 drone*2", ground: "flak*2 tesla", boss: "" },
    { name: "Dread Citadel", theme: 3, pace: 0.70, speed: 154, hp: 173, dmg: 137, air: "wing*3 orbiter*2 lancer", ground: "sam*2", boss: "dread" },
    /* 51-60 · Night Wings */
    { name: "Eclipse", theme: 3, pace: 0.72, speed: 153, hp: 170, dmg: 135, air: "dart*4 seeker*2", ground: "flak*2", boss: "" },
    { name: "Seeker Storm", theme: 3, pace: 0.71, speed: 154, hp: 171, dmg: 136, air: "seeker*4 drone*3", ground: "cram", boss: "" },
    { name: "Neon Skyline", theme: 3, pace: 0.70, speed: 155, hp: 173, dmg: 136, air: "orbiter*2 gunship*2 wing*3", ground: "tesla sam", boss: "" },
    { name: "Railgun Ridge", theme: 2, pace: 0.69, speed: 156, hp: 174, dmg: 137, air: "lancer*3 miner*2", ground: "warship mortar", boss: "" },
    { name: "Midnight Ace", theme: 3, pace: 0.68, speed: 162, hp: 180, dmg: 140, air: "wing*3 gunship*2", ground: "sam tesla", boss: "ace" },
    { name: "Blackout", theme: 4, pace: 0.67, speed: 159, hp: 177, dmg: 139, air: "drone*4 wing*3", ground: "flak*3", boss: "" },
    { name: "Drone Hive", theme: 3, pace: 0.66, speed: 160, hp: 178, dmg: 139, air: "miner*3 orbiter*2 gunship*2", ground: "core cram", boss: "" },
    { name: "Carrier Night", theme: 2, pace: 0.65, speed: 162, hp: 180, dmg: 140, air: "seeker*3 lancer*2 wing*3", ground: "warship*2", boss: "" },
    { name: "Starfall", theme: 3, pace: 0.64, speed: 163, hp: 181, dmg: 141, air: "dart*5 drone*3 lancer", ground: "sam*2 mortar", boss: "" },
    { name: "Shadow Dread", theme: 3, pace: 0.66, speed: 167, hp: 187, dmg: 144, air: "wing*4 orbiter*2", ground: "flak*2", boss: "dread" },
    /* 61-70 · Iron Sky */
    { name: "Steel Horizon", theme: 0, pace: 0.68, speed: 166, hp: 184, dmg: 142, air: "dart*5 gunship*2", ground: "flak*2 tank", boss: "" },
    { name: "Heavy Metal", theme: 0, pace: 0.67, speed: 167, hp: 185, dmg: 143, air: "gunship*3 wing*3", ground: "warship sam", boss: "" },
    { name: "Tesla Spires", theme: 3, pace: 0.66, speed: 168, hp: 187, dmg: 143, air: "orbiter*3 drone*2", ground: "tesla*2", boss: "" },
    { name: "Bomber Escort", theme: 2, pace: 0.65, speed: 169, hp: 188, dmg: 144, air: "miner*2 gunship*3", ground: "cram flak", boss: "" },
    { name: "Ace of Spades", theme: 1, pace: 0.64, speed: 175, hp: 194, dmg: 147, air: "wing*4 lancer*2", ground: "tank sam", boss: "ace" },
    { name: "Flak Wall", theme: 0, pace: 0.63, speed: 172, hp: 191, dmg: 146, air: "dart*6 wing*3", ground: "flak*3", boss: "" },
    { name: "Mortar Rain", theme: 4, pace: 0.62, speed: 173, hp: 192, dmg: 146, air: "orbiter*3 seeker*3", ground: "mortar*2", boss: "" },
    { name: "Warship Row", theme: 2, pace: 0.63, speed: 175, hp: 194, dmg: 147, air: "gunship*2 lancer*3", ground: "warship*2", boss: "" },
    { name: "Core Meltdown", theme: 3, pace: 0.62, speed: 176, hp: 195, dmg: 148, air: "drone*4 miner*3", ground: "core tesla", boss: "" },
    { name: "Dread Armada", theme: 2, pace: 0.64, speed: 180, hp: 201, dmg: 151, air: "wing*4 gunship*2", ground: "sam*2", boss: "dread" },
    /* 71-80 · Volcano */
    { name: "Ash Cloud", theme: 2, pace: 0.66, speed: 179, hp: 198, dmg: 149, air: "dart*5 drone*2", ground: "flak*2", boss: "" },
    { name: "Magma Run", theme: 2, pace: 0.65, speed: 180, hp: 199, dmg: 150, air: "seeker*4 gunship*2", ground: "tank mortar", boss: "" },
    { name: "Lancer Inferno", theme: 2, pace: 0.64, speed: 181, hp: 201, dmg: 150, air: "lancer*4 wing*3", ground: "sam*2 tesla", boss: "" },
    { name: "Orbiter Ring", theme: 4, pace: 0.63, speed: 182, hp: 202, dmg: 151, air: "orbiter*4 drone*2", ground: "cram warship", boss: "" },
    { name: "Phoenix Ace", theme: 1, pace: 0.62, speed: 188, hp: 208, dmg: 154, air: "gunship*3 wing*3", ground: "flak*2", boss: "ace" },
    { name: "Ember Storm", theme: 2, pace: 0.61, speed: 185, hp: 205, dmg: 153, air: "dart*6 seeker*3", ground: "mortar*2", boss: "" },
    { name: "Seeker Blitz", theme: 4, pace: 0.60, speed: 186, hp: 206, dmg: 153, air: "drone*5 wing*3", ground: "tesla*2", boss: "" },
    { name: "Bunker Inferno", theme: 2, pace: 0.61, speed: 188, hp: 208, dmg: 154, air: "miner*3 lancer*2 gunship*2", ground: "core cram", boss: "" },
    { name: "Final Approach", theme: 0, pace: 0.60, speed: 189, hp: 209, dmg: 155, air: "wing*4 orbiter*3 lancer*2", ground: "warship sam", boss: "" },
    { name: "Dread Caldera", theme: 2, pace: 0.62, speed: 193, hp: 215, dmg: 158, air: "gunship*3 drone*2", ground: "flak*2", boss: "dread" },
    /* 81-90 · Orbital Siege */
    { name: "Thin Air", theme: 3, pace: 0.64, speed: 192, hp: 212, dmg: 156, air: "dart*6 wing*3", ground: "flak*2 sam", boss: "" },
    { name: "Stratos", theme: 3, pace: 0.63, speed: 193, hp: 213, dmg: 157, air: "gunship*3 orbiter*3", ground: "warship", boss: "" },
    { name: "Ion Storm", theme: 4, pace: 0.62, speed: 194, hp: 215, dmg: 157, air: "lancer*3 drone*3 seeker*2", ground: "tesla*2 cram", boss: "" },
    { name: "Gunship Wall", theme: 0, pace: 0.61, speed: 195, hp: 216, dmg: 158, air: "gunship*4 wing*4", ground: "warship*2", boss: "" },
    { name: "Ghost Ace", theme: 3, pace: 0.60, speed: 201, hp: 222, dmg: 161, air: "wing*4 orbiter*2", ground: "sam*2", boss: "ace" },
    { name: "Meteor Shower", theme: 4, pace: 0.59, speed: 198, hp: 219, dmg: 160, air: "seeker*5 drone*3", ground: "mortar*2 flak", boss: "" },
    { name: "Tesla Array", theme: 3, pace: 0.58, speed: 199, hp: 220, dmg: 160, air: "lancer*3 orbiter*3 miner*2", ground: "tesla*2", boss: "" },
    { name: "Carrier Zero", theme: 0, pace: 0.59, speed: 201, hp: 222, dmg: 161, air: "gunship*3 wing*5", ground: "warship*2 core", boss: "" },
    { name: "Event Horizon", theme: 3, pace: 0.58, speed: 202, hp: 223, dmg: 162, air: "dart*7 drone*4 lancer*2", ground: "sam*3", boss: "" },
    { name: "Dread Star", theme: 3, pace: 0.60, speed: 206, hp: 229, dmg: 165, air: "wing*5 gunship*2", ground: "flak*2", boss: "dread" },
    /* 91-100 · Endgame */
    { name: "Last Squadron", theme: 0, pace: 0.62, speed: 205, hp: 226, dmg: 163, air: "dart*7 wing*4 gunship*2", ground: "flak*2 tank", boss: "" },
    { name: "Overdrive", theme: 4, pace: 0.61, speed: 206, hp: 227, dmg: 164, air: "drone*5 seeker*4", ground: "cram tesla", boss: "" },
    { name: "Bullet Hell", theme: 3, pace: 0.60, speed: 207, hp: 229, dmg: 164, air: "lancer*4 orbiter*3 gunship*3", ground: "sam*2 mortar", boss: "" },
    { name: "Ace Gauntlet", theme: 2, pace: 0.59, speed: 208, hp: 230, dmg: 165, air: "wing*5 drone*4 miner*2", ground: "warship*2", boss: "" },
    { name: "Red Baron", theme: 1, pace: 0.58, speed: 214, hp: 236, dmg: 168, air: "gunship*3 wing*4", ground: "flak*2 sam", boss: "ace" },
    { name: "Ground Zero", theme: 4, pace: 0.57, speed: 211, hp: 233, dmg: 167, air: "dart*8 seeker*4 lancer*2", ground: "tesla*2 cram", boss: "" },
    { name: "Storm of Steel", theme: 2, pace: 0.56, speed: 212, hp: 234, dmg: 167, air: "orbiter*4 gunship*4 drone*4", ground: "warship*2 mortar", boss: "" },
    { name: "No Retreat", theme: 3, pace: 0.57, speed: 214, hp: 236, dmg: 168, air: "wing*6 lancer*3 miner*3", ground: "core sam*2", boss: "" },
    { name: "The Brink", theme: 4, pace: 0.56, speed: 215, hp: 237, dmg: 169, air: "dart*8 drone*5 seeker*5 gunship*3", ground: "flak*3 tesla*2", boss: "" },
    { name: "Sky Fortress", theme: 2, pace: 0.58, speed: 219, hp: 240, dmg: 172, air: "wing*5 gunship*4 orbiter*3 lancer*3", ground: "warship*2 core*2", boss: "ace+dread" },
];

const AIR_GAP = { dart: 1.0, wing: 1.2, drone: 0.95, gunship: 2.6, orbiter: 1.8, seeker: 0.9, miner: 1.8, lancer: 2.6 };

/* "dart*3 wing" -> ["dart","dart","dart","wing"] */
function parseTable(src) {
    const out = [];
    for (const tok of String(src || "").trim().split(/\s+/)) {
        if (!tok) continue;
        const m = tok.match(/^([a-z]+)(?:\*(\d+))?$/);
        if (!m || !ENEMY[m[1]]) continue;
        const n = Math.max(1, Math.min(30, parseInt(m[2] || "1", 10) || 1));
        for (let i = 0; i < n; i++) out.push(m[1]);
    }
    return out;
}

function expandCampaign(def, n) {
    const pace = clamp(num(def.pace, 1), 0.55, 1.4);
    const air = [];
    let t = 0.8;
    for (const kind of parseTable(def.air)) {
        air.push({ t: Math.round(t * 100) / 100, kind });
        t += (AIR_GAP[kind] || 1.2) * pace;
    }
    const ground = [];
    let gx = 560;
    for (const kind of parseTable(def.ground)) {
        ground.push({ kind, x: Math.round(gx) });
        gx += kind === "warship" ? 210 : kind === "core" || kind === "dread" ? 250 : 165;
    }
    const boss = String(def.boss || "");
    if (boss.indexOf("ace") >= 0) air.push({ t: Math.round(Math.max(4, t * 0.55) * 100) / 100, kind: "ace" });
    if (boss.indexOf("dread") >= 0) ground.push({ kind: "dread", x: 1500 });
    air.sort((a, b) => a.t - b.t);
    return {
        air, ground,
        boss: boss.length > 0,
        bossKind: boss.indexOf("dread") >= 0 ? "dread" : "ace",
        theme: clamp(def.theme | 0, 0, THEMES.length - 1),
        total: air.length + ground.length,
        target: air.length + ground.length,
        speed: Math.max(60, num(def.speed, 88)),
        hpScale: Math.max(0.5, num(def.hp, 100) / 100),
        dmgScale: Math.max(0.5, num(def.dmg, 100) / 100),
        mission: def.name || "",
    };
}

/* 1-100 load static LEVELS; 101+ uses the endless generator, seeded per level number so it is reproducible. */
function planForLevel(level) {
    const n = Math.max(1, Math.round(num(level, 1)));
    if (n <= CAMPAIGN_TOTAL) return expandCampaign(LEVELS[n - 1], n);
    return levelPlan(n, 0x5EED);
}

function nextMissionText(n) {
    const level = Math.max(1, n | 0);
    if (level <= CAMPAIGN_TOTAL) return "Next: Mission " + level + " · " + LEVELS[level - 1].name;
    return "Next: Endless " + level;
}

function freshProgress() { return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 }; }
function loadProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
        if (raw && raw.schema === CAMPAIGN_SCHEMA) {
            return {
                schema: CAMPAIGN_SCHEMA,
                unlocked: Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, Math.floor(Number(raw.unlocked)) || 1)),
                bestScore: Math.max(0, Math.floor(Number(raw.bestScore)) || 0),
                bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel)) || 0),
                clears: Math.max(0, Math.floor(Number(raw.clears)) || 0),
            };
        }
    } catch (err) { /* storage blocked or corrupt save */ }
    /* Old random/pre-campaign progress is dropped, not silently reused. */
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (err) { /* ignore */ }
    return freshProgress();
}
function saveProgress(p) {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ ...p, schema: CAMPAIGN_SCHEMA })); } catch (err) { /* ignore */ }
}

/* ---------------- generated, always-completable wave ---------------- */
function levelPlan(level, seed) {
    const L = Math.max(1, Math.round(num(level, 1)));
    const base = Math.min(L, CAMPAIGN_TOTAL);
    const tier = Math.max(0, L - CAMPAIGN_TOTAL);
    const r = rng((seed ^ (L * 0x9e3779b1)) >>> 0);
    const pool = ["dart", "wing"];
    if (L >= 2) pool.push("drone");
    if (L >= 3) pool.push("gunship", "orbiter");
    if (L >= 4) pool.push("seeker", "miner");
    if (L >= 5) pool.push("lancer");
    if (L >= 6) pool.push("dart", "seeker", "orbiter");
    const airCount = Math.min(30, 6 + Math.round(base * 0.16) + Math.floor(tier / 3));
    const air = [];
    let t = 0.8;
    for (let i = 0; i < airCount; i++) {
        const kind = pool[Math.floor(r() * pool.length)];
        air.push({ t: Math.round(t * 100) / 100, kind });
        t += (kind === "gunship" || kind === "lancer" ? 2.4 : 1.0) + r() * 1.5;
    }
    const boss = L % 5 === 0;
    const bossKind = L % 10 === 0 ? "dread" : "ace";
    if (boss) air.push({ t: Math.round(t * 0.5 * 100) / 100, kind: bossKind === "ace" ? "ace" : "dart" });
    air.sort((a, b) => a.t - b.t);
    const ground = [];
    if (L >= 2) {
        const gp = ["flak", "tank"];
        if (L >= 3) gp.push("sam", "mortar");
        if (L >= 4) gp.push("warship", "tesla");
        if (L >= 5) gp.push("cram");
        const gc = Math.min(9, 1 + Math.floor(base * 0.06) + Math.floor(tier / 10));
        for (let i = 0; i < gc; i++) ground.push({ kind: gp[Math.floor(r() * gp.length)], x: Math.round(560 + i * 165 + r() * 90) });
    }
    if (boss && bossKind === "dread") ground.push({ kind: "dread", x: 1240 });
    else if (L % 4 === 0) ground.push({ kind: "core", x: 1240 });
    return {
        air, ground, boss, bossKind,
        theme: Math.floor(r() * THEMES.length),
        total: air.length + ground.length,
        target: air.length + ground.length,
        speed: 88 + base * 1.31 + Math.min(30, tier * 0.4),
        hpScale: 1 + base * 0.014 + Math.min(0.6, tier * 0.01),
        dmgScale: 1 + base * 0.0072 + Math.min(0.4, tier * 0.008),
        mission: "",
    };
}

/* ---------------- state ---------------- */
function makePlayer(i, o) {
    const key = AIRCRAFT[o && o.veh] ? o.veh : "fighter";
    const a = AIRCRAFT[key];
    return {
        i, name: (o && o.name) || "P" + (i + 1), veh: key, ready: false, alive: true,
        x: 70 + i * 58, y: GROUND - 12, vx: 0, vy: 0, tilt: 0, spin: 0,
        hp: a.hp, maxHp: a.hp, ammo: a.ammo, maxAmmo: a.ammo,
        gunCd: 0, spCd: 0, bombCd: 0, barrage: 0, cloak: 0,
        pow: 0, shield: 0, flares: 3, flareCd: 0,
        flash: 0, score: 0, kills: 0, respawn: 0, delay: 0,
    };
}
function makeState(opts) {
    const seed = ((opts && opts.seed) >>> 0) || 1;
    const list = (opts && opts.players) || [{ name: "Player", veh: "fighter" }];
    const s = {
        v: 2, phase: "select", paused: false, t: 0, level: 1, seed, rs: seed | 0,
        scroll: 0, speed: 90, takeoff: 0, takeoffMode: "runway", grace: 0, spawnT: 0,
        first: 0, slots: [], order: [],
        players: list.map((p, i) => makePlayer(i, p)),
        plan: [], foes: [], shots: [], eshots: [], specials: [], drones: [], pickups: [], fx: [],
        parts: [], beams: [], mines: [], flares: [],
        shake: 0, flash: 0, banner: null, bolt: 0, boltT: 0,
        sead: 0,
        left: 0, total: 0, kills: 0, combo: 1, comboT: 0, score: 0, bonus: 0,
        best: num(opts && opts.best, 0), theme: 0, nextId: 1,
        hpScale: 1, dmgScale: 1, boss: false, bossKind: "ace",
        cheats: { god: false, ammo: false, rapid: false, oneshot: false, slow: false, magnet: false },
    };
    s.first = rndOf(s) < 0.5 ? 0 : 1;
    const idx = s.players.map((p) => p.i);
    s.slots = shuffle(idx.slice(), s);
    s.order = shuffle(idx.slice(), s);
    return s;
}
function setVehicle(s, i, key) {
    const p = s.players[i];
    if (!p || !AIRCRAFT[key]) return;
    const a = AIRCRAFT[key];
    p.veh = key; p.maxHp = a.hp; p.hp = a.hp; p.maxAmmo = a.ammo; p.ammo = a.ammo;
}
function startLevel(s, level, runway) {
    const L = Math.max(1, Math.round(num(level, 1)));
    const plan = planForLevel(L);
    s.level = L;
    s.plan = plan.air.map((a) => ({ t: a.t, kind: a.kind }));
    s.foes = []; s.shots = []; s.eshots = []; s.specials = []; s.drones = []; s.pickups = []; s.fx = [];
    s.parts = []; s.beams = []; s.mines = []; s.flares = [];
    s.shake = 0; s.flash = 0; s.bolt = 0; s.boltT = rr(s, 3, 8);
    s.sead = 0;
    s.spawnT = 0; s.theme = plan.theme; s.total = plan.total; s.kills = 0;
    s.combo = 1; s.comboT = 0; s.bonus = 0; s.boss = plan.boss; s.bossKind = plan.bossKind;
    s.speed = plan.speed; s.levelSpeed = plan.speed; s.hpScale = plan.hpScale; s.dmgScale = plan.dmgScale;
    s.takeoff = 0; s.takeoffMode = runway ? "runway" : "ingress";
    s.phase = "takeoff"; s.paused = false;
    s.grace = s.first === 0 ? 2.4 : 0;
    s.banner = {
        txt: L <= CAMPAIGN_TOTAL ? "MISSION " + L : "ENDLESS " + L,
        sub: (plan.mission ? plan.mission.toUpperCase() + " · " : "") + THEMES[plan.theme].name,
        t: 0, life: 2.4, col: THEMES[plan.theme].accent,
    };
    for (const g of plan.ground) spawnGround(s, g.kind, g.x);
    for (const p of s.players) {
        const a = AIRCRAFT[p.veh];
        p.maxHp = a.hp; p.maxAmmo = a.ammo; p.ammo = a.ammo;
        p.hp = L === 1 ? a.hp : clamp(p.hp + a.hp * 0.35, a.hp * 0.4, a.hp);
        p.alive = true; p.respawn = 0; p.gunCd = 0; p.spCd = 0; p.bombCd = 0;
        p.barrage = 0; p.cloak = 0; p.flash = 0; p.shield = 0; p.flares = 3; p.flareCd = 0;
        p.delay = Math.max(0, s.order.indexOf(p.i)) * 0.7;
        p.x = 70; p.y = GROUND - 12; p.vx = 0; p.vy = 0; p.tilt = 0;
    }
    if (s.first === 1) for (let i = 0; i < 2 && s.plan.length; i++) spawnAir(s, s.plan.shift().kind);
    s.left = s.plan.length + s.foes.length;
    return s;
}

/* ---------------- spawning ---------------- */
function spawnAir(s, kind) {
    const d = ENEMY[kind];
    if (!d || !d.air) return null;
    const hp = Math.round(d.hp * s.hpScale);
    const f = {
        id: s.nextId++, kind, x: W + 50 + rr(s, 0, 90), y: rr(s, 80, GROUND - 130),
        base: 0, vx: -d.spd, vy: 0, hp, maxHp: hp, t: rr(s, 0, 6), cd: rr(s, 0.8, 2.2),
        hit: 0, burst: 0, bt: 0, ph: 0, ang: 0, charge: 0, spawnLeft: kind === "ace" ? 6 : 0, dead: false,
    };
    f.base = f.y;
    if (kind === "ace") { f.x = W + 90; f.y = 210; f.base = 210; f.cd = 2.2; }
    if (kind === "orbiter") { f.ax = rr(s, 560, 780); f.ay = rr(s, 120, 300); }
    if (kind === "lancer") { f.base = rr(s, 90, GROUND - 160); f.y = f.base; }
    s.foes.push(f);
    if (d.boss) s.banner = { txt: "WARNING", sub: kind === "ace" ? "ACE INBOUND" : "DREADNOUGHT", t: 0, life: 2.6, col: "#dc2626" };
    return f;
}
function spawnGround(s, kind, x) {
    const d = ENEMY[kind];
    if (!d || d.air) return null;
    const hp = Math.round(d.hp * s.hpScale);
    const f = {
        id: s.nextId++, kind, x: num(x, W + 80), y: GROUND, base: GROUND,
        vx: -s.speed, vy: 0, hp, maxHp: hp, t: rr(s, 0, 6), cd: rr(s, 1.2, 3),
        hit: 0, burst: 0, bt: 0, ph: 0, ang: 0, charge: 0, spawnLeft: kind === "core" ? 4 : kind === "dread" ? 6 : 0, dead: false,
    };
    s.foes.push(f);
    if (d.boss) s.banner = { txt: "WARNING", sub: "DREADNOUGHT", t: 0, life: 2.6, col: "#dc2626" };
    return f;
}
function targetPlayer(s, x, y) {
    let best = null, bd = Infinity;
    for (const p of s.players) {
        if (!p.alive || p.cloak > 0) continue;
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bd) { bd = d; best = p; }
    }
    return best;
}
/* Homing bisa dibelokkan flare terdekat. */
function homingPoint(s, x, y, p) {
    let bf = null, bd = 260 * 260;
    for (const fl of s.flares) {
        const d = (fl.x - x) * (fl.x - x) + (fl.y - y) * (fl.y - y);
        if (d < bd) { bd = d; bf = fl; }
    }
    if (bf) return { x: bf.x, y: bf.y };
    return p ? { x: p.x, y: p.y } : null;
}
function nearestAir(s, x, y) {
    let best = null, bd = Infinity;
    for (const f of s.foes) {
        if (f.dead || !ENEMY[f.kind].air) continue;
        const d = (f.x - x) * (f.x - x) + (f.y - y) * (f.y - y);
        if (d < bd) { bd = d; best = f; }
    }
    return best;
}
function foeById(s, id) {
    if (!id) return null;
    for (const f of s.foes) if (f.id === id && !f.dead) return f;
    return null;
}

/* ---------------- fx / particles / score ---------------- */
function addFx(s, x, y, kind, col, life, r0, txt) {
    if (s.fx.length > 40) s.fx.shift();
    s.fx.push({ x, y, kind, c: col, t: 0, life: num(life, 0.45), r0: num(r0, 8), txt: txt || "" });
}
function addPart(s, x, y, vx, vy, life, col, r, kind) {
    if (s.parts.length > 320) s.parts.shift();
    s.parts.push({ x, y, vx, vy, t: 0, life, c: col, r, k: kind || "spark", g: kind === "debris" ? 300 : kind === "smoke" ? -30 : 0 });
}
function stepFx(s, dt) {
    for (const f of s.fx) f.t += dt;
    s.fx = s.fx.filter((f) => f.t < f.life);
    for (const p of s.parts) {
        p.t += dt; p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
    }
    s.parts = s.parts.filter((p) => p.t < p.life);
}
function boom(s, x, y, r, col, big) {
    addFx(s, x, y, "flash", "#fff7ed", 0.12, r * 0.8);
    addFx(s, x, y, "fire", col || "#f97316", big ? 0.6 : 0.4, r);
    addFx(s, x, y, "ring", "#fde047", 0.45, r * 1.4);
    const n = big ? 26 : 12;
    for (let i = 0; i < n; i++) {
        const a = rr(s, 0, 6.283), v = rr(s, 40, big ? 320 : 200);
        addPart(s, x, y, Math.cos(a) * v, Math.sin(a) * v, rr(s, 0.25, 0.6), i % 3 ? "#fbbf24" : "#f87171", rr(s, 1, 2.6), "spark");
    }
    for (let i = 0; i < (big ? 10 : 5); i++) {
        const a = rr(s, 0, 6.283), v = rr(s, 30, 160);
        addPart(s, x, y, Math.cos(a) * v, Math.sin(a) * v - 40, rr(s, 0.4, 0.9), "#64748b", rr(s, 1.5, 3), "debris");
    }
    for (let i = 0; i < (big ? 8 : 3); i++) addPart(s, x + rr(s, -8, 8), y + rr(s, -8, 8), rr(s, -20, 20), rr(s, -50, -10), rr(s, 0.6, 1.2), "#94a3b8", rr(s, 3, 6), "smoke");
    s.shake = Math.min(18, s.shake + (big ? 12 : r * 0.16));
}
function dropPickup(s, x, y) {
    const r = rndOf(s);
    const kind = r < 0.3 ? "hp" : r < 0.6 ? "ammo" : r < 0.8 ? "gem" : r < 0.92 ? "pow" : "shield";
    s.pickups.push({ kind, x, y, vx: -s.speed * 0.55, vy: 0, t: 0, life: 13 });
}
function killFoe(s, f, own) {
    if (f.dead) return;
    f.dead = true;
    const d = ENEMY[f.kind];
    s.kills++;
    s.combo = Math.min(8, s.combo + 1);
    s.comboT = 2.6;
    const gain = Math.round(d.score * (1 + (s.combo - 1) * 0.2));
    s.score += gain;
    const p = s.players[own];
    if (p) { p.score += gain; p.kills++; }
    const cy = foeCY(f);
    boom(s, f.x, cy, d.boss ? 60 : d.r * 1.5, d.col, !!d.boss);
    addFx(s, f.x, cy - 20, "text", "#334155", 0.8, 0, "+" + gain);
    if (s.combo > 2 && p) addFx(s, p.x, p.y - 26, "combo", "#f59e0b", 0.6, 0, "x" + s.combo);
    if (d.boss) { s.flash = 0.7; s.banner = { txt: "BOSS DOWN", sub: "+" + gain, t: 0, life: 2, col: "#16a34a" }; }
    if (rndOf(s) < (d.boss ? 1 : 0.16)) dropPickup(s, f.x, cy);
    if (d.boss) { dropPickup(s, f.x - 30, cy); dropPickup(s, f.x + 30, cy); }
}
function hurtFoe(s, f, dmg, armor, own) {
    if (f.dead) return;
    const ed = effDamage(dmg, armor);
    f.hp -= ed;
    f.hit = 0.12;
    addPart(s, f.x + rr(s, -6, 6), foeCY(f) + rr(s, -6, 6), rr(s, -60, 60), rr(s, -60, 60), 0.2, "#fde047", 1.6, "spark");
    if (dmg >= 20) addFx(s, f.x, foeCY(f) - 14, "dmg", "#0f172a", 0.5, 0, String(ed));
    if (f.hp <= 0) killFoe(s, f, own);
}
function hurtPlayer(s, p, dmg) {
    if (!p.alive || s.cheats.god) return;
    if (p.shield > 0) {
        p.shield = Math.max(0, p.shield - 1.5);
        addFx(s, p.x, p.y, "ring", "#38bdf8", 0.35, 20);
        return;
    }
    p.hp -= effDamage(dmg, AIRCRAFT[p.veh].armor);
    p.flash = 0.28;
    s.shake = Math.min(14, s.shake + 4);
    addFx(s, p.x, p.y, "ring", "#ef4444", 0.35, 10);
    for (let i = 0; i < 6; i++) addPart(s, p.x, p.y, rr(s, -120, 120), rr(s, -120, 120), 0.3, "#f87171", 1.6, "spark");
    if (p.hp <= 0) {
        p.hp = 0; p.alive = false; p.respawn = 5;
        boom(s, p.x, p.y, 30, "#f97316", true);
        s.flash = Math.max(s.flash, 0.35);
    }
}

/* ---------------- weapons ---------------- */
function fireGun(s, p) {
    const a = AIRCRAFT[p.veh], c = s.cheats;
    const crit = p.cloak > 0 ? 2 : 1;
    const dmg = a.gun * (c.oneshot ? 60 : 1) * crit;
    const offs = p.pow >= 2 ? [-7, 0, 7] : p.pow === 1 ? [-5, 5] : a.twin ? [-6, 6] : [0];
    for (const oy of offs) {
        s.shots.push({ x: p.x + 20, y: p.y + oy, vx: 680, vy: p.pow >= 2 ? oy * 9 : 0, dmg, own: p.i, dead: false, crit: crit > 1 });
    }
    p.gunCd = a.rate / (c.rapid ? 3 : 1);
    addFx(s, p.x + 24, p.y, "muzzle", crit > 1 ? "#a21caf" : "#f59e0b", 0.1, 3);
    addPart(s, p.x + 14, p.y + 4, rr(s, -40, 20), rr(s, 40, 90), 0.4, "#d97706", 1.2, "debris");
}
function fireSpecial(s, p) {
    const a = AIRCRAFT[p.veh], c = s.cheats;
    if (!c.ammo && p.ammo <= 0) return;
    const dmg = a.sDmg * (c.oneshot ? 60 : 1);
    const k = a.special;
    if (k === "swarm") {
        for (let i = 0; i < 6; i++) {
            const tgt = nearestAir(s, p.x, p.y);
            s.specials.push({
                kind: "missile", x: p.x + 10, y: p.y + (i - 2.5) * 6,
                vx: 300, vy: (i - 2.5) * 60, spd: 480, turn: 5.2,
                target: tgt ? tgt.id : 0, dmg: Math.round(dmg / 3), own: p.i,
                life: 4.5, small: true, delay: i * 0.05, dead: false,
            });
        }
    } else if (k === "ap") {
        const tgt = nearestAir(s, p.x, p.y);
        s.specials.push({
            kind: "missile", x: p.x + 12, y: p.y, vx: 260, vy: 0,
            spd: 330, turn: 1.8, target: tgt ? tgt.id : 0, dmg,
            blast: 62, heavy: true, pierce: 2, own: p.i, life: 6, dead: false,
        });
    } else if (k === "rocket") {
        for (let i = 0; i < 3; i++) s.specials.push({ kind: "rocket", x: p.x + 18, y: p.y + (i - 1) * 7, vx: 540, vy: (i - 1) * 26, dmg, own: p.i, life: 3, delay: i * 0.07, dead: false });
    } else if (k === "barrage") {
        p.barrage = 1.4;
        addFx(s, p.x + 22, p.y, "muzzle", "#f59e0b", 0.2, 6);
    } else if (k === "drone") {
        for (let i = 0; i < 2; i++) {
            s.drones.push({ x: p.x - 28, y: p.y + (i ? 22 : -14), t: i, cd: 0.35, life: 8, own: p.i });
            addFx(s, p.x - 28, p.y + (i ? 22 : -14), "ring", "#7c3aed", 0.35, 10);
        }
    } else if (k === "sead") {
        s.sead = 5;
        addFx(s, p.x, p.y, "ring", "#f59e0b", 0.7, 30);
        s.banner = { txt: "SEAD", sub: "GROUND DEFENSES JAMMED", t: 0, life: 1.6, col: "#f59e0b" };
    } else if (k === "cloak") {
        p.cloak = 3.5;
        addFx(s, p.x, p.y, "ring", "#a21caf", 0.6, 24);
    } else {
        const n = a.carpet ? 8 : k === "carpet" ? 3 : 1;
        const big = k === "bigbomb";
        const spread = a.carpet ? 38 : 14;
        for (let i = 0; i < n; i++) {
            const off = i - (n - 1) / 2;
            s.specials.push({
                kind: "bomb", x: p.x + off * spread * 0.4, y: p.y + 14 + (i % 2) * 4,
                vx: 90 + p.vx * 0.35 - off * spread, vy: 12 + (i % 2) * 8,
                grav: 300, dmg, nuke: big,
                radius: big ? 150 : a.carpet ? 52 : k === "carpet" ? 58 : 64,
                own: p.i, life: 8, dead: false,
                t: 0, rot: 0, smokeT: 0, delay: i * 0.06,
            });
        }
    }
    if (!c.ammo) p.ammo--;
    p.spCd = a.sCd / (c.rapid ? 1.8 : 1);
}
function fireBomb(s, p) {
    const a = AIRCRAFT[p.veh];
    const n = Math.max(1, Math.round(num(a.bombs, 1)));
    const dmg = Math.round((a.gun * 2.4 + 8) * (s.cheats.oneshot ? 60 : 1));
    const spread = 11;
    for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        s.specials.push({
            kind: "bomb", x: p.x + k * spread * 0.4, y: p.y + 14 + (i % 2) * 4,
            vx: 70 + p.vx * 0.25 - k * spread, vy: 12 + (i % 2) * 8,
            grav: 320, dmg, radius: n > 1 ? 58 : 64,
            own: p.i, life: 8, dead: false,
            t: 0, rot: 0, smokeT: 0, delay: i * 0.055,
        });
    }
    p.bombCd = num(a.bombCd, 1) / (s.cheats.rapid ? 1.8 : 1);
    addFx(s, p.x, p.y + 10, "muzzle", "#b45309", 0.12, 4);
}
/* Flares: countermeasure pembelok homing. */
function fireFlares(s, p) {
    if (p.flares <= 0 || p.flareCd > 0) return;
    p.flares--; p.flareCd = 0.5;
    for (let i = 0; i < 3; i++) {
        s.flares.push({ x: p.x - 10, y: p.y + 6, vx: -60 + rr(s, -30, 30), vy: 40 + i * 30, t: 0, life: 2.2 });
    }
    addFx(s, p.x - 10, p.y + 6, "muzzle", "#fde047", 0.15, 5);
}
function eShoot(s, x, y, tx, ty, dmg, spd, kind) {
    const dx = tx - x, dy = ty - y, n = Math.hypot(dx, dy) || 1;
    s.eshots.push({ x, y, vx: (dx / n) * spd, vy: (dy / n) * spd, dmg, kind: kind || "bullet", grav: 0, turn: 0, target: -1, life: 6, dead: false });
}
function shellShot(s, f, p, dmg) {
    const x = f.x - 18, y = GROUND - 20;
    const dx = p.x - x, dy = p.y - y, g = 260;
    const tt = Math.max(0.5, Math.abs(dx) / 260);
    s.eshots.push({ x, y, vx: dx / tt, vy: dy / tt - 0.5 * g * tt, dmg, kind: "shell", grav: g, turn: 0, target: -1, life: 6, dead: false });
}
function mortarShot(s, f, p, dmg) {
    const x = f.x, y = GROUND - 24;
    const tx = p.x + rr(s, -30, 30), ty = p.y;
    const g = 300, tt = 1.3;
    s.eshots.push({ x, y, vx: (tx - x) / tt, vy: (ty - y) / tt - 0.5 * g * tt, dmg, kind: "mortar", grav: g, turn: 0, target: -1, life: 6, tx, ty, dead: false });
    addFx(s, x, y, "muzzle", "#78716c", 0.15, 4);
}
function samShot(s, f, p, dmg) {
    s.eshots.push({ x: f.x, y: GROUND - 26, vx: -40, vy: -210, dmg, kind: "sam", grav: 0, turn: 2.1, target: p.i, spd: 235, life: 6.5, dead: false });
    addFx(s, f.x, GROUND - 26, "muzzle", "#0284c7", 0.2, 5);
}
function groundBoom(s, x, dmg, radius, own) {
    boom(s, x, GROUND - 10, radius * 0.5, "#f97316", radius > 100);
    for (const f of s.foes) {
        if (f.dead) continue;
        const d = ENEMY[f.kind];
        const cy = foeCY(f);
        const rr2 = radius + (d.air ? 0 : d.r);
        if (Math.abs(f.x - x) < rr2 && Math.abs(cy - (GROUND - 10)) < radius + 34) hurtFoe(s, f, dmg, d.air ? 2 : 4, own);
    }
}

/* ---------------- per-entity steps ---------------- */
function stepTakeoff(s, dt) {
    s.takeoff += dt;
    const runway = s.takeoffMode === "runway";
    const T = runway ? 3.6 : 1.4;
    let done = true;
    for (const p of s.players) {
        const u = clamp((s.takeoff - p.delay) / T, 0, 1);
        if (u < 1) done = false;
        const slot = SLOTS[s.slots[p.i] || 0] || SLOTS[0];
        if (runway) {
            if (u < 0.62) {
                const k = u / 0.62;
                p.x = lerp(70, 430, k * k); p.y = GROUND - 12;
                p.tilt = -0.2 * clamp((k - 0.72) / 0.28, 0, 1);
                p.vx = 200 + 520 * k; p.vy = 0;
            } else {
                const k = (u - 0.62) / 0.38, e = 1 - Math.pow(1 - k, 2);
                p.x = lerp(430, slot.x, e); p.y = lerp(GROUND - 12, slot.y, e);
                p.tilt = -0.2 * (1 - k); p.vx = lerp(520, 120, k); p.vy = 0;
            }
        } else {
            const e = 1 - Math.pow(1 - u, 2);
            p.x = lerp(-70, slot.x, e); p.y = lerp(slot.y + 40, slot.y, e);
            p.tilt = 0; p.vx = 420 * (1 - u); p.vy = 0;
        }
    }
    if (runway) s.speed = 60 + 340 * clamp(s.takeoff / T, 0, 1);
    s.scroll += s.speed * dt;
    if (done) {
        s.phase = "play";
        s.speed = num(s.levelSpeed, 88 + Math.min(s.level, 12) * 4);
        for (const p of s.players) { p.vx = 0; p.vy = 0; p.tilt = 0; }
    }
}
function stepPlayer(s, p, dt, inp) {
    p.flash = Math.max(0, p.flash - dt);
    p.spin += dt;
    p.barrage = Math.max(0, p.barrage - dt);
    p.cloak = Math.max(0, p.cloak - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.flareCd = Math.max(0, p.flareCd - dt);
    if (p.flares < 3) { p.flareRegen = (p.flareRegen || 0) + dt; if (p.flareRegen > 8) { p.flareRegen = 0; p.flares++; } }
    if (s.phase !== "play") return;
    if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0 && s.players.some((q) => q.alive)) {
            const a = AIRCRAFT[p.veh];
            p.alive = true; p.hp = Math.round(a.hp * 0.6); p.ammo = a.ammo; p.pow = 0;
            p.x = 90; p.y = 200; p.flash = 0.6; p.bombCd = 0; p.barrage = 0; p.cloak = 0;
            addFx(s, p.x, p.y, "ring", "#4f46e5", 0.6, 20);
        }
        return;
    }
    const a = AIRCRAFT[p.veh], spd = a.spd;
    let vx = 0, vy = 0;
    if (inp && inp.aim) {
        const dx = inp.aim.x - p.x, dy = inp.aim.y - p.y, d = Math.hypot(dx, dy);
        if (d > 2) { const k = Math.min(1, (spd * dt) / d); vx = (dx * k) / dt; vy = (dy * k) / dt; }
    } else if (inp) {
        vx = clamp(num(inp.kx, 0), -1, 1) * spd;
        vy = clamp(num(inp.ky, 0), -1, 1) * spd;
        const n = Math.hypot(vx, vy);
        if (n > spd) { vx *= spd / n; vy *= spd / n; }
    }
    p.vx = vx; p.vy = vy;
    p.x = clamp(p.x + vx * dt, BOUND.x0, BOUND.x1);
    p.y = clamp(p.y + vy * dt, BOUND.y0, BOUND.y1);
    p.tilt += (clamp(vy / spd, -1, 1) * 0.32 - p.tilt) * Math.min(1, dt * 10);
    p.gunCd -= dt; p.spCd -= dt; p.bombCd -= dt;
    if (inp && inp.fire && p.gunCd <= 0) fireGun(s, p);
    if (inp && inp.special && p.spCd <= 0) fireSpecial(s, p);
    if (inp && inp.bomb && p.bombCd <= 0) fireBomb(s, p);
    if (inp && inp.flare) fireFlares(s, p);
    if (p.barrage > 0 && p.gunCd <= 0) { fireGun(s, p); p.gunCd = 0.035; }
    /* afterburner / exhaust trail */
    if (Math.hypot(vx, vy) > 60 && rndOf(s) < 0.5) addPart(s, p.x - 22, p.y + rr(s, -2, 2), -80 + rr(s, -20, 20), rr(s, -10, 10), 0.3, p.cloak > 0 ? "#a21caf" : "#fbbf24", 1.6, "flame");
}
function moveFoe(s, f, nx, ny, dt) {
    f.vx = (nx - f.x) / dt; f.vy = (ny - f.y) / dt;
    f.x = nx; f.y = ny;
}
function stepFoe(s, f, dt, combat) {
    const d = ENEMY[f.kind];
    f.t += dt;
    f.hit = Math.max(0, f.hit - dt);
    if (!d.air) {
        f.vx = -s.speed; f.vy = 0;
        f.x += f.vx * dt;
        if (f.x < -90) f.x = W + 90 + rr(s, 0, 260);
        if (!combat || f.x < 30 || f.x > W - 6) return;
        if (s.sead > 0 && !d.boss) return;
        f.cd -= dt;
        const dmg = d.dmg * s.dmgScale;
        if ((f.kind === "tank" || f.kind === "warship") && f.burst > 0) {
            f.bt -= dt;
            if (f.bt <= 0) { const bp = targetPlayer(s, f.x, GROUND - 20); if (bp) shellShot(s, f, bp, dmg); f.burst--; f.bt = 0.22; }
        }
        /* Tesla: charge lalu pulse area. */
        if (f.kind === "tesla") {
            if (f.charge > 0) {
                f.charge -= dt;
                if (f.charge <= 0) {
                    addFx(s, f.x, GROUND - 24, "pulse", "#7c3aed", 0.5, 150);
                    s.shake = Math.min(14, s.shake + 5);
                    for (const p of s.players) if (p.alive && Math.hypot(p.x - f.x, p.y - (GROUND - 24)) < 150) hurtPlayer(s, p, dmg);
                    f.cd = rr(s, 3.4, 4.6);
                }
            } else if (f.cd <= 0) { f.charge = 0.9; addFx(s, f.x, GROUND - 24, "muzzle", "#7c3aed", 0.3, 6); }
            return;
        }
        if (f.cd > 0) return;
        const p = targetPlayer(s, f.x, GROUND - 20);
        if (!p) { f.cd = 1; return; }
        if (f.kind === "flak") { f.cd = rr(s, 1.7, 2.6); eShoot(s, f.x, GROUND - 28, p.x, p.y, dmg, 250, "flak"); }
        else if (f.kind === "mortar") { f.cd = rr(s, 2.6, 3.6); mortarShot(s, f, p, dmg); }
        else if (f.kind === "tank" || f.kind === "warship") { f.cd = rr(s, 3.2, 4.4); f.burst = 3; f.bt = 0; }
        else if (f.kind === "sam") { f.cd = rr(s, 3.0, 4.4); samShot(s, f, p, dmg); }
        else if (f.kind === "cram") {
            f.cd = rr(s, 0.7, 1.1);
            let best = null, bd = 330 * 330;
            for (const sp of s.specials) {
                if (sp.dead || sp.kind === "bomb") continue;
                const dd = (sp.x - f.x) * (sp.x - f.x) + (sp.y - (GROUND - 24)) * (sp.y - (GROUND - 24));
                if (dd < bd) { bd = dd; best = sp; }
            }
            if (best) { best.dead = true; addFx(s, best.x, best.y, "ring", "#fb923c", 0.35, 9); addFx(s, f.x, GROUND - 24, "muzzle", "#fb923c", 0.2, 5); }
            else eShoot(s, f.x, GROUND - 26, p.x, p.y, dmg, 300, "flak");
        }
        else if (f.kind === "core") {
            f.cd = rr(s, 2.2, 3.2);
            for (let i = -1; i <= 1; i++) eShoot(s, f.x, GROUND - 46, p.x + i * 90, p.y, 6 * s.dmgScale, 230, "flak");
            if (f.spawnLeft > 0) { f.spawnLeft--; const a = spawnAir(s, "dart"); if (a) { a.x = f.x; a.y = GROUND - 70; a.base = a.y; } }
        }
        else if (f.kind === "dread") {
            /* Boss darat 4 fase: fan shell, sam ganda, spiral orb, spawn+mine. */
            f.ph = (f.ph + 1) % 4;
            f.cd = f.ph === 2 ? 2.6 : 2.2;
            if (f.ph === 0) { for (let i = -2; i <= 2; i++) shellShot(s, f, { x: p.x + i * 60, y: p.y }, dmg); }
            else if (f.ph === 1) { samShot(s, f, p, dmg); samShot(s, f, p, dmg); }
            else if (f.ph === 2) { f.burst = 14; f.bt = 0; f.ang = rr(s, 0, 6.28); }
            else {
                if (f.spawnLeft > 0) { f.spawnLeft--; const a = spawnAir(s, "drone"); if (a) { a.x = f.x; a.y = GROUND - 80; a.base = a.y; } }
                s.mines.push({ x: f.x, y: GROUND - 60, vx: -s.speed * 0.5, vy: -20, t: 0, life: 10 });
            }
        }
        if (f.kind === "dread" && f.burst > 0) {
            f.bt -= dt;
            if (f.bt <= 0) {
                f.burst--; f.bt = 0.09; f.ang += 0.55;
                eShoot(s, f.x, GROUND - 40, f.x + Math.cos(f.ang) * 100, GROUND - 40 + Math.sin(f.ang) * 100, dmg * 0.7, 200, "orb");
            }
        }
        return;
    }
    const p = targetPlayer(s, f.x, f.y);
    let nx = f.x, ny = f.y;
    if (f.kind === "dart") {
        nx = f.x - d.spd * dt;
        ny = clamp(f.base + Math.sin(f.t * 3.2) * 48, 56, GROUND - 70);
    } else if (f.kind === "wing") {
        const tx = p ? Math.min(p.x + 190, W - 70) : f.x - 200;
        const ty = p ? p.y + Math.sin(f.t * 2.1) * 30 : f.base;
        const dx = tx - f.x, dy = ty - f.y, n = Math.hypot(dx, dy) || 1;
        nx = f.x + (dx / n) * d.spd * dt;
        ny = clamp(f.y + (dy / n) * d.spd * dt, 56, GROUND - 70);
    } else if (f.kind === "gunship") {
        nx = f.x - (f.x > 660 ? d.spd : 14) * dt;
        ny = clamp(f.base + Math.sin(f.t * 1.1) * 54, 70, GROUND - 110);
    } else if (f.kind === "drone") {
        const hp = homingPoint(s, f.x, f.y, p);
        const tx = hp ? hp.x : -80, ty = hp ? hp.y : f.base;
        const dx = tx - f.x, dy = ty - f.y, n = Math.hypot(dx, dy) || 1;
        nx = f.x + (dx / n) * d.spd * dt;
        ny = clamp(f.y + (dy / n) * d.spd * dt, 46, GROUND - 40);
    } else if (f.kind === "seeker") {
        nx = f.x - d.spd * dt; ny = f.base;
    } else if (f.kind === "orbiter") {
        f.ax = num(f.ax, 680); f.ay = num(f.ay, 200);
        nx = f.ax + Math.cos(f.t * 1.4) * 70;
        ny = clamp(f.ay + Math.sin(f.t * 1.4) * 60, 70, GROUND - 90);
    } else if (f.kind === "lancer") {
        nx = f.x - (f.x > 700 ? d.spd : 10) * dt;
        ny = clamp(f.base + Math.sin(f.t * 0.9) * 30, 70, GROUND - 120);
    } else if (f.kind === "miner") {
        nx = f.x - (f.x > 640 ? d.spd : 20) * dt;
        ny = clamp(f.base + Math.sin(f.t * 1.3) * 40, 70, GROUND - 110);
    } else if (f.kind === "ace") {
        const anchor = 720 + Math.sin(f.t * 0.6) * 70;
        nx = f.x + clamp(anchor - f.x, -d.spd * dt, d.spd * dt);
        ny = clamp(210 + Math.sin(f.t * 0.85) * 130, 80, GROUND - 120);
        if (f.ph === 3 && f.burst > 0) nx = f.x - 260 * dt; /* dash */
    }
    if (nx < -80) { nx = W + 60 + rr(s, 0, 170); f.base = rr(s, 80, GROUND - 140); ny = f.base; }
    if (nx > W + 240) { nx = W + 60; ny = clamp(ny, 56, GROUND - 70); }
    moveFoe(s, f, nx, ny, dt);
    if (!combat || !p || f.x < 20 || f.x > W - 4) return;
    const dmg = d.dmg * s.dmgScale;
    if (d.ram) return;
    f.cd -= dt;
    if (f.kind === "gunship") {
        if (f.burst > 0) { f.bt -= dt; if (f.bt <= 0) { f.burst--; f.bt = 0.16; eShoot(s, f.x - 16, f.y, p.x, p.y, dmg, 320, "bullet"); } }
        else if (f.cd <= 0) { f.cd = rr(s, 2.2, 3.0); f.burst = 3; f.bt = 0; }
        return;
    }
    if (f.kind === "orbiter") {
        if (f.cd <= 0) {
            f.cd = rr(s, 2.4, 3.2);
            for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + f.t; eShoot(s, f.x, f.y, f.x + Math.cos(a) * 100, f.y + Math.sin(a) * 100, dmg, 180, "orb"); }
            addFx(s, f.x, f.y, "ring", "#0891b2", 0.3, 18);
        }
        return;
    }
    if (f.kind === "lancer") {
        if (f.charge > 0) {
            f.charge -= dt;
            if (f.charge <= 0) {
                const ang = Math.atan2(p.y - f.y, p.x - f.x);
                s.beams.push({ x: f.x - 14, y: f.y, ang, t: 0, charge: 0, life: 0.5, dmg, len: 900, hit: false });
                s.shake = Math.min(12, s.shake + 4);
            }
        } else if (f.cd <= 0) { f.cd = rr(s, 3.2, 4.2); f.charge = 0.8; f.lockAng = Math.atan2(p.y - f.y, p.x - f.x); }
        return;
    }
    if (f.kind === "miner") {
        if (f.cd <= 0) { f.cd = rr(s, 1.6, 2.4); s.mines.push({ x: f.x, y: f.y + 10, vx: -s.speed * 0.5, vy: 10, t: 0, life: 12 }); }
        return;
    }
    if (f.kind === "ace") {
        if (f.burst > 0) {
            f.bt -= dt;
            if (f.bt <= 0) {
                f.burst--; f.bt = 0.08; f.ang += 0.5;
                eShoot(s, f.x - 20, f.y, f.x - 20 + Math.cos(f.ang) * 100, f.y + Math.sin(f.ang) * 100, dmg * 0.7, 210, "orb");
            }
        }
        if (f.cd <= 0) {
            f.ph = (f.ph + 1) % 4;
            f.cd = f.ph === 2 ? 2.8 : 2.2;
            if (f.ph === 0) { for (let i = -2; i <= 2; i++) eShoot(s, f.x - 26, f.y, p.x + i * 70, p.y + i * 46, dmg, 300, "bullet"); }
            else if (f.ph === 1) {
                for (let i = 0; i < 2; i++) s.eshots.push({ x: f.x - 20, y: f.y + (i ? 14 : -14), vx: -160, vy: i ? 90 : -90, dmg: dmg * 1.4, kind: "sam", grav: 0, turn: 2.4, target: p.i, spd: 250, life: 6, dead: false });
            } else if (f.ph === 2) { f.burst = 16; f.bt = 0; f.ang = rr(s, 0, 6.28); }
            else {
                f.burst = 6; f.bt = 0;
                if (f.spawnLeft > 0) for (let i = 0; i < 2 && f.spawnLeft > 0; i++) { f.spawnLeft--; const a = spawnAir(s, "drone"); if (a) { a.x = f.x - 20; a.y = f.y + (i ? 22 : -22); a.base = a.y; } }
            }
        }
        return;
    }
    if (f.cd <= 0) {
        f.cd = f.kind === "dart" ? rr(s, 1.1, 2.0) : rr(s, 1.0, 1.8);
        eShoot(s, f.x - 16, f.y, p.x, p.y, dmg, f.kind === "dart" ? 350 : 320, "bullet");
    }
}
function stepShots(s, dt) {
    for (const b of s.shots) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x > W + 30 || b.x < -30 || b.y < -30 || b.y > H + 30) b.dead = true;
    }
}
function stepEShots(s, dt) {
    for (const b of s.eshots) {
        b.life -= dt;
        if (b.kind === "sam") {
            const p = s.players[b.target];
            const hp = homingPoint(s, b.x, b.y, p && p.alive ? p : null);
            let ang = Math.atan2(b.vy, b.vx);
            if (hp) {
                const des = Math.atan2(hp.y - b.y, hp.x - b.x);
                let diff = des - ang;
                while (diff > Math.PI) diff -= 2 * Math.PI;
                while (diff < -Math.PI) diff += 2 * Math.PI;
                ang += clamp(diff, -b.turn * dt, b.turn * dt);
            }
            const spd = num(b.spd, 235);
            b.vx = Math.cos(ang) * spd; b.vy = Math.sin(ang) * spd;
            if (rndOf(s) < 0.4) addPart(s, b.x, b.y, rr(s, -10, 10), rr(s, -10, 10), 0.3, "#94a3b8", 1.6, "smoke");
        }
        if (b.kind === "mortar" && rndOf(s) < 0.5) addPart(s, b.x, b.y, 0, -10, 0.3, "#94a3b8", 1.6, "smoke");
        b.vy += num(b.grav, 0) * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        /* Mortar airburst di titik target → shrapnel ring. */
        if (b.kind === "mortar" && b.vy > 0 && b.y >= num(b.ty, b.y)) {
            b.dead = true;
            addFx(s, b.x, b.y, "fire", "#78716c", 0.35, 16);
            for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; eShoot(s, b.x, b.y, b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, b.dmg * 0.6, 200, "shrap"); }
        }
        if (b.life <= 0 || b.x < -40 || b.x > W + 60 || b.y < -60 || b.y > H + 40) {
            if (b.kind === "sam" && b.life <= 0) addFx(s, b.x, b.y, "ring", "#0284c7", 0.35, 8);
            b.dead = true;
        }
    }
}
function stepSpecials(s, dt) {
    for (const sp of s.specials) {
        sp.life -= dt;
        if (sp.delay > 0) { sp.delay -= dt; continue; }
        if (sp.kind === "missile") {
            let tgt = foeById(s, sp.target);
            if (!tgt) { tgt = nearestAir(s, sp.x, sp.y); sp.target = tgt ? tgt.id : 0; }
            let ang = Math.atan2(sp.vy, sp.vx);
            if (tgt) {
                const des = Math.atan2(foeCY(tgt) - sp.y, tgt.x - sp.x);
                let diff = des - ang;
                while (diff > Math.PI) diff -= 2 * Math.PI;
                while (diff < -Math.PI) diff += 2 * Math.PI;
                ang += clamp(diff, -sp.turn * dt, sp.turn * dt);
            }
            sp.vx = Math.cos(ang) * sp.spd; sp.vy = Math.sin(ang) * sp.spd;
            sp.x += sp.vx * dt; sp.y += sp.vy * dt;
            if (rndOf(s) < 0.6) addPart(s, sp.x, sp.y, rr(s, -10, 10), rr(s, -10, 10), 0.3, sp.heavy ? "#fbbf24" : "#c084fc", 1.6, "smoke");
            for (const f of s.foes) {
                if (f.dead) continue;
                const d = ENEMY[f.kind];
                if (Math.hypot(f.x - sp.x, foeCY(f) - sp.y) < d.r + 6) {
                    hurtFoe(s, f, sp.dmg, d.air ? 2 : 4, sp.own);
                    if (sp.pierce > 0) { sp.pierce--; }
                    else {
                        sp.dead = true;
                        boom(s, sp.x, sp.y, sp.heavy ? 22 : 12, sp.heavy ? "#f59e0b" : "#a21caf", false);
                    }
                    if (sp.blast) {
                        addFx(s, sp.x, sp.y, "ring", "#fde047", 0.5, sp.blast * 0.7);
                        for (const q of s.foes) {
                            if (q.dead || q.id === f.id) continue;
                            const qd = ENEMY[q.kind];
                            if (Math.hypot(q.x - sp.x, foeCY(q) - sp.y) < sp.blast) hurtFoe(s, q, Math.round(sp.dmg * 0.6), qd.air ? 2 : 4, sp.own);
                        }
                    }
                    break;
                }
            }
        } else if (sp.kind === "rocket") {
            sp.x += sp.vx * dt; sp.y += sp.vy * dt;
            if (rndOf(s) < 0.6) addPart(s, sp.x, sp.y, -20, rr(s, -8, 8), 0.25, "#94a3b8", 1.4, "smoke");
            for (const f of s.foes) {
                if (f.dead) continue;
                const d = ENEMY[f.kind];
                if (Math.hypot(f.x - sp.x, foeCY(f) - sp.y) < d.r + 8) { sp.dead = true; boom(s, sp.x, sp.y, 14, "#a21caf", false); hurtFoe(s, f, sp.dmg, 3, sp.own); break; }
            }
            if (!sp.dead && sp.y > GROUND - 12) { sp.dead = true; groundBoom(s, sp.x, sp.dmg, 46, sp.own); }
        } else {
            sp.t += dt;
            sp.vy += sp.grav * dt;
            sp.x += sp.vx * dt; sp.y += sp.vy * dt;
            sp.rot += dt * 5;
            sp.smokeT += dt;
            if (sp.smokeT >= 0.07) { sp.smokeT = 0; addPart(s, sp.x, sp.y - 7, 0, -20, 0.35, "#94a3b8", 2.4, "smoke"); }
            if (sp.y > GROUND - 8) {
                sp.dead = true;
                groundBoom(s, sp.x, sp.dmg, sp.radius, sp.own);
                if (sp.nuke) {
                    addFx(s, sp.x, GROUND - 12, "nuke", "#fde047", 1.2, sp.radius * 0.55);
                    s.flash = 0.8; s.shake = 18;
                    for (let i = 0; i < 10; i++) addPart(s, sp.x + rr(s, -60, 60), GROUND - rr(s, 8, 70), rr(s, -30, 30), rr(s, -80, -20), 1.1, "#94a3b8", rr(s, 4, 8), "smoke");
                }
            }
        }
        if (sp.life <= 0 || sp.x > W + 60 || sp.x < -60 || sp.y < -80) sp.dead = true;
    }
}
function stepDrones(s, dt) {
    for (const d of s.drones) {
        d.t += dt; d.life -= dt; d.cd -= dt;
        const p = s.players[d.own];
        if (p && p.alive) {
            const tx = p.x - 34, ty = p.y + 18 + Math.sin(d.t * 2.4) * 10;
            d.x += (tx - d.x) * Math.min(1, dt * 6);
            d.y += (ty - d.y) * Math.min(1, dt * 6);
            if (d.cd <= 0) {
                const tgt = nearestAir(s, d.x, d.y);
                if (tgt) {
                    s.shots.push({ x: d.x + 8, y: d.y, vx: 640, vy: clamp((foeCY(tgt) - d.y) * 1.6, -260, 260), dmg: Math.round(AIRCRAFT[p.veh].sDmg * 0.5), own: d.own, dead: false });
                    addFx(s, d.x + 8, d.y, "muzzle", "#c084fc", 0.1, 2.5);
                    d.cd = 0.42;
                } else d.cd = 0.2;
            }
        } else d.x -= 60 * dt;
        if (d.life <= 0) d.dead = true;
    }
    s.drones = s.drones.filter((d) => !d.dead);
}
function stepPickups(s, dt) {
    for (const u of s.pickups) {
        u.t += dt; u.life -= dt;
        if (s.cheats.magnet) {
            const p = targetPlayer(s, u.x, u.y);
            if (p) { const dx = p.x - u.x, dy = p.y - u.y, n = Math.hypot(dx, dy) || 1; u.vx = (dx / n) * 320; u.vy = (dy / n) * 320; }
        } else u.vy = Math.sin(u.t * 2.4) * 26;
        u.x += u.vx * dt; u.y += u.vy * dt;
        if (u.life <= 0 || u.x < -40) u.dead = true;
    }
}
function stepBeams(s, dt) {
    for (const b of s.beams) {
        b.t += dt;
        if (b.t > b.charge && !b.hit) {
            for (const p of s.players) {
                if (!p.alive) continue;
                const dx = p.x - b.x, dy = p.y - b.y;
                const proj = dx * Math.cos(b.ang) + dy * Math.sin(b.ang);
                const perp = Math.abs(-dx * Math.sin(b.ang) + dy * Math.cos(b.ang));
                if (proj > 0 && proj < b.len && perp < 12) { b.hit = true; hurtPlayer(s, p, b.dmg); addFx(s, p.x, p.y, "fire", "#be185d", 0.3, 14); }
            }
        }
        if (b.t > b.charge + b.life) b.dead = true;
    }
    s.beams = s.beams.filter((b) => !b.dead);
}
function stepMines(s, dt) {
    for (const m of s.mines) {
        m.t += dt; m.life -= dt;
        m.x += m.vx * dt; m.y += m.vy * dt + Math.sin(m.t * 3) * 12 * dt;
        for (const p of s.players) {
            if (!p.alive) continue;
            if (Math.hypot(p.x - m.x, p.y - m.y) < 26) { m.dead = true; boom(s, m.x, m.y, 20, "#65a30d", false); hurtPlayer(s, p, 10 * s.dmgScale); break; }
        }
        if (m.life <= 0 || m.x < -40) m.dead = true;
    }
    s.mines = s.mines.filter((m) => !m.dead);
}
function stepFlares(s, dt) {
    for (const f of s.flares) {
        f.t += dt; f.life -= dt;
        f.vy += 60 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        if (rndOf(s) < 0.7) addPart(s, f.x, f.y, rr(s, -20, 20), rr(s, -20, 20), 0.3, "#fde047", 1.6, "flame");
    }
    s.flares = s.flares.filter((f) => f.life > 0);
}
function collide(s) {
    for (const b of s.shots) {
        if (b.dead) continue;
        for (const m of s.mines) {
            if (m.dead) continue;
            if (Math.hypot(m.x - b.x, m.y - b.y) < 12) { m.dead = true; b.dead = true; boom(s, m.x, m.y, 14, "#65a30d", false); s.score += 30; break; }
        }
        if (b.dead) continue;
        for (const f of s.foes) {
            if (f.dead) continue;
            const d = ENEMY[f.kind];
            if (Math.hypot(f.x - b.x, foeCY(f) - b.y) < d.r) {
                b.dead = true;
                addFx(s, b.x, b.y, "muzzle", b.crit ? "#a21caf" : "#f59e0b", 0.12, 3);
                hurtFoe(s, f, b.dmg, d.boss ? 6 : d.air ? 2 : 4, b.own);
                break;
            }
        }
    }
    for (const b of s.eshots) {
        if (b.dead) continue;
        for (const p of s.players) {
            if (!p.alive) continue;
            if (Math.hypot(p.x - b.x, p.y - b.y) < 15) { b.dead = true; hurtPlayer(s, p, b.dmg); break; }
        }
    }
    for (const f of s.foes) {
        if (f.dead || !ENEMY[f.kind].ram) continue;
        for (const p of s.players) {
            if (!p.alive) continue;
            if (Math.hypot(p.x - f.x, p.y - f.y) < ENEMY[f.kind].r + 13) {
                f.dead = true;
                boom(s, f.x, f.y, 18, ENEMY[f.kind].col, false);
                hurtPlayer(s, p, ENEMY[f.kind].dmg * s.dmgScale);
                break;
            }
        }
    }
    for (const u of s.pickups) {
        if (u.dead) continue;
        for (const p of s.players) {
            if (!p.alive) continue;
            if (Math.hypot(p.x - u.x, p.y - u.y) < 26) {
                u.dead = true;
                if (u.kind === "hp") { p.hp = Math.min(p.maxHp, p.hp + 25); addFx(s, p.x, p.y, "text", "#047857", 0.8, 0, "+HULL"); }
                else if (u.kind === "ammo") { p.ammo = Math.min(p.maxAmmo, p.ammo + Math.ceil(p.maxAmmo * 0.4)); addFx(s, p.x, p.y, "text", "#0284c7", 0.8, 0, "+AMMO"); }
                else if (u.kind === "pow") { p.pow = Math.min(2, p.pow + 1); addFx(s, p.x, p.y, "text", "#dc2626", 0.8, 0, "POWER " + (p.pow + 1)); addFx(s, p.x, p.y, "ring", "#dc2626", 0.4, 18); }
                else if (u.kind === "shield") { p.shield = 6; addFx(s, p.x, p.y, "text", "#0284c7", 0.8, 0, "SHIELD"); addFx(s, p.x, p.y, "ring", "#38bdf8", 0.5, 22); }
                else { s.score += 200; p.score += 200; addFx(s, p.x, p.y, "text", "#b45309", 0.8, 0, "+200"); }
                break;
            }
        }
    }
}
function clearLevel(s) {
    s.phase = "clear";
    let hpFrac = 0;
    for (const p of s.players) hpFrac += p.hp / p.maxHp;
    hpFrac /= Math.max(1, s.players.length);
    s.bonus = 250 + s.level * 60 + Math.round(hpFrac * 150) + (s.boss ? 500 : 0);
    s.score += s.bonus;
    s.best = Math.max(s.best, s.score);
    const c = s.campaign;
    if (c) {
        c.unlocked = Math.max(c.unlocked || 1, Math.min(CAMPAIGN_TOTAL + 9999, s.level + 1));
        c.bestLevel = Math.max(c.bestLevel || 0, s.level);
        c.clears = (c.clears || 0) + 1;
        saveProgress(c);
    }
    s.banner = { txt: s.level <= CAMPAIGN_TOTAL ? "MISSION CLEAR" : "SECTOR CLEAR", sub: "+" + s.bonus + " BONUS", t: 0, life: 2.2, col: "#16a34a" };
    for (const p of s.players) {
        const a = AIRCRAFT[p.veh];
        p.hp = Math.min(p.maxHp, p.hp + Math.round(a.hp * 0.35));
        p.ammo = p.maxAmmo;
    }
}
function checkPhase(s) {
    if (s.phase !== "play") return;
    if (!s.players.some((p) => p.alive)) { s.phase = "over"; s.best = Math.max(s.best, s.score); return; }
    if (!s.plan.length && !s.foes.length) clearLevel(s);
}
function stepWorld(s, dt, inputs) {
    if (!s) return s;
    dt = clamp(num(dt, 0), 0, 0.05);
    if (dt <= 0 || s.paused) return s;
    stepFx(s, dt);
    s.shake = Math.max(0, s.shake - dt * 30);
    s.flash = Math.max(0, s.flash - dt * 2);
    if (s.banner) { s.banner.t += dt; if (s.banner.t > s.banner.life) s.banner = null; }
    if (s.phase === "select" || s.phase === "clear" || s.phase === "over") return s;
    const edt = dt * (s.cheats.slow ? 0.55 : 1);
    s.t += dt;
    if (s.sead > 0) s.sead -= dt;
    /* Storm lightning */
    if (THEMES[s.theme].rain) {
        s.boltT -= dt;
        if (s.boltT <= 0) { s.boltT = rr(s, 4, 9); s.bolt = 0.35; s.flash = Math.max(s.flash, 0.15); }
        s.bolt = Math.max(0, s.bolt - dt);
    }
    if (s.phase === "takeoff") stepTakeoff(s, dt);
    else s.scroll += s.speed * dt;
    for (const p of s.players) stepPlayer(s, p, dt, (inputs && inputs[p.i]) || null);
    if (s.phase === "play") {
        if (s.grace > 0) s.grace -= dt;
        else { s.spawnT += dt; while (s.plan.length && s.spawnT >= s.plan[0].t) spawnAir(s, s.plan.shift().kind); }
    }
    for (const f of s.foes) if (!f.dead) stepFoe(s, f, edt, s.phase === "play");
    stepShots(s, dt);
    stepEShots(s, edt);
    stepSpecials(s, dt);
    stepDrones(s, dt);
    stepPickups(s, dt);
    stepBeams(s, edt);
    stepMines(s, edt);
    stepFlares(s, dt);
    collide(s);
    s.foes = s.foes.filter((f) => !f.dead);
    s.shots = s.shots.filter((b) => !b.dead);
    s.eshots = s.eshots.filter((b) => !b.dead);
    s.specials = s.specials.filter((b) => !b.dead);
    s.pickups = s.pickups.filter((u) => !u.dead);
    if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) s.combo = 1; }
    s.left = s.plan.length + s.foes.length;
    checkPhase(s);
    return s;
}
function pack(s) {
    return JSON.parse(JSON.stringify(s, (k, v) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v)));
}

/* ============================================================
   MODULE
   ============================================================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"airplane-combat"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = false;
    const isHost = true;
    const myIndex = 0;
    let roomData = null;
    let state = null;
    let netAt = 0;
    let cheatsOpen = false;
    let helpOpen = false;
    let enemyOpen = false;
    let raf = null;
    let lastT = 0;
    let lastPub = 0;
    let lastInputSend = 0;
    let lastInputSig = "";
    let gridSig = "";
    const unsubs = [];
    const specialQ = [0, 0];
    const netInput = [null, null];
    const netInputAt = [0, 0];
    const keys = { l: false, r: false, u: false, d: false, fire: false, bomb: false };
    const pad = { l: false, r: false, u: false, d: false, fire: false, bomb: false };
    const aim = { active: false, x: 0, y: 0 };
    const padPointers = new Map();
    let steerPointer = null;
    let mouseFire = false;
    let flareQ = 0;
    const progress = loadProgress();
    let best = progress.bestScore;
    helpOpen = true;

    const ui = createGameShell(root, {
        prefix: "sa",
        category: META.category,
        info: [
            { key: "ammo", label: "ORD" },
            { key: "left", label: "LEFT" },
            { key: "init" },
            { key: "combo", hidden: true },
        ],
        board: { type: "canvas", className: "sa-canvas", width: 960, height: 540 },
        overlays: {
            select: {
                title: "Select aircraft",
                headExtra: '<span class="gui-tag" data-tag="mode">Solo</span>',
                body: '<div class="gui-grid" data-grid></div>',
                noteAttrs: ' data-note="ready"',
                actions: [
                    { label: "View enemy", attrs: ' data-view-enemy' },
                    { label: "Launch", variant: "gui-primary", attrs: ' data-launch' },
                ],
            },
            enemy: {
                title: "Enemy fleet",
                body: '<div class="sa-foes" data-foes></div>',
                closeLabel: "Back to hangar", closeAction: "enemy-close",
                wide: true,
            },
            clear: {
                title: "Level clear",
                headExtra: '<span class="gui-tag" data-tag="clearlv">LV 1</span>',
                stats: [
                    { label: "Bonus", key: "bonus" },
                    { label: "Score", key: "cscore" },
                    { label: "Kills", key: "ckills" },
                ],
                noteAttrs: ' data-note="next"',
                primary: "Next level", primaryAction: "next",
            },
            over: {
                title: "Game over",
                headExtra: '<span class="gui-tag" data-tag="overlv">LV 1</span>',
                stats: [
                    { label: "Score", key: "oscore" },
                    { label: "Best", key: "obest" },
                    { label: "Kills", key: "okills" },
                ],
                noteAttrs: ' data-note="over"',
                primary: "Retry", primaryAction: "retry",
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            cheat: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "close",
                toggles: CHEAT_TOGGLES.map((c) => ({ key: "cheat", value: c.key, label: c.label })),
                cardActions: CHEAT_ACTIONS.map((c) => ({ key: "cheatact", value: c.key, label: c.label })),
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            '<span class="gui-kbd">W A S D</span> / arrows — fly',
                            '<span class="gui-kbd">Space</span> — fire (hold)',
                            '<span class="gui-kbd">X</span> / <span class="gui-kbd">Shift</span> — special weapon',
                            '<span class="gui-kbd">B</span> — drop bombs (unlimited · hold)',
                            '<span class="gui-kbd">V</span> — flares (divert homing missiles & drones)',
                            "Mouse — aim · click — fire · right-click — special",
                            '<span class="gui-kbd">P</span> pause · <span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats',
                        ]
                    },
                    {
                        title: "Mobile", items: [
                            "On-screen D-pad to fly, FIRE, ORD, BOMB and FLR buttons",
                            "Drag on the canvas to aim and fire",
                        ]
                    },
                    {
                        title: "Rules", items: [
                            "Campaign: 100 handcrafted missions, then an endless generator from level 101+.",
                            "Clear a mission by destroying every aircraft and ground target in its wave.",
                            "Difficulty rises with scroll speed, spawn density, enemy HP and enemy damage.",
                            "Pickups: HULL repair, AMMO refill, GEM score, POW gun upgrade (single→double→triple), SHIELD barrier.",
                            "Flares (V) bend SAMs and rammer drones away from you; 3 charges, slow regen.",
                            "Boss every 5th mission (Ace, 4 phases); every 10th a ground Dreadnought. Mission 100 has both.",
                            "New threats: Orbiter radial rings, Lancer charge-laser, Miner floating mines, Mortar airburst, Tesla area pulse.",
                            "Progress unlocks the next mission; Retry resumes from your highest unlocked mission.",
                            "Combos, remaining hull and boss kills grant bonus points. Cheats host-only.",
                        ]
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
        },
        pad: {
            dpad: true,
            actions: [
                { pad: "s", label: "ORD", variant: "spec" },
                { pad: "b", label: "BOMB", variant: "spec" },
                { pad: "v", label: "FLR", variant: "spec" },
                { pad: "f", label: "FIRE", variant: "fire" },
            ],
        },
    });

    const $ = (sel) => root.querySelector(sel);
    const app = $("[data-sa]");
    const board = $("[data-board]");
    const canvas = $("[data-canvas]");
    const ctx = canvas.getContext("2d");
    const grid = $("[data-grid]");
    const launchBtn = $("[data-launch]");
    const ov = {
        select: $('[data-ov="select"]'), clear: $('[data-ov="clear"]'), over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'), cheat: $('[data-ov="cheat"]'), help: $('[data-ov="help"]'), enemy: $('[data-ov="enemy"]'),
    };
    const hud = {
        level: $('[data-hud="level"]'), score: $('[data-hud="score"]'), hp: $('[data-hud="hp"]'),
        ammo: $('[data-hud="ammo"]'), left: $('[data-hud="left"]'), init: $('[data-hud="init"]'),
        combo: $('[data-hud="combo"]'), best: $('[data-hud="best"]'), wave: $('[data-hud="wave"]'),
    };
    const out = {
        bonus: $('[data-out="bonus"]'), cscore: $('[data-out="cscore"]'), ckills: $('[data-out="ckills"]'),
        oscore: $('[data-out="oscore"]'), obest: $('[data-out="obest"]'), okills: $('[data-out="okills"]'),
    };
    const tags = { mode: $('[data-tag="mode"]'), clearlv: $('[data-tag="clearlv"]'), overlv: $('[data-tag="overlv"]') };
    const notes = { ready: $('[data-note="ready"]'), next: $('[data-note="next"]'), over: $('[data-note="over"]') };

    const FOE_LABEL = {
        dart: "Dart", wing: "Heli", gunship: "Gunship", drone: "Drone", seeker: "Seeker",
        orbiter: "Orbiter", lancer: "Lancer", miner: "Miner", ace: "Ace",
        flak: "Flak", tank: "Howitzer", sam: "SAM", warship: "Warship", cram: "C-RAM",
        mortar: "Mortar", tesla: "Tesla", core: "Core", dread: "Dreadnought",
    };
    const FOE_ROLE = {
        dart: "Fast strafing runs", wing: "Escort helicopter · tail chase", gunship: "Armored, 3-round burst",
        drone: "Guided rammer · divertible by flares", seeker: "Fast straight rammer",
        orbiter: "Circles · radial bullet rings", lancer: "Telegraphed charge laser", miner: "Lays floating proximity mines",
        ace: "Air boss · 4 phases incl. spiral & dash",
        flak: "Long-range flak bursts", tank: "Self-propelled · 3-round burst", sam: "Homing missiles",
        warship: "Naval gun · 3-round salvo", cram: "Intercepts missiles & rockets",
        mortar: "Arcing airburst shrapnel", tesla: "Charged area pulse",
        core: "Bunker · launches darts", dread: "Ground boss · 4 phases",
    };
    const FOE_TURRET = {
        flak: { dx: 0, dy: -6, len: 21, w: 3 },
        tank: { dx: 0, dy: -13, len: 26, w: 4 },
        sam: { dx: -6, dy: -14, len: 22, w: 3, tip: "#dc2626" },
        warship: { dx: 4, dy: -13, len: 28, w: 3 },
        cram: { dx: 9, dy: -11, len: 18, w: 2.5 },
        mortar: { dx: 0, dy: -12, len: 20, w: 4 },
        dread: { dx: 0, dy: -22, len: 34, w: 5 },
    };

    /* ---------------- procedural sprite painter ---------------- */
    function shade(col, amt) {
        const n = parseInt(col.slice(1), 16);
        let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
        r = clamp(Math.round(r + amt), 0, 255); g = clamp(Math.round(g + amt), 0, 255); b = clamp(Math.round(b + amt), 0, 255);
        return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }
    function paint(g, kind, col, t) {
        const light = shade(col, 60), dark = shade(col, -50);
        const grad = g.createLinearGradient(0, -12, 0, 12);
        grad.addColorStop(0, light); grad.addColorStop(0.5, col); grad.addColorStop(1, dark);
        g.lineJoin = "round"; g.lineCap = "round";
        const body = (pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = grad; g.fill(); g.strokeStyle = "rgba(15,23,42,.5)"; g.lineWidth = 1; g.stroke(); };
        const canopy = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.284); g.fillStyle = "#dbeafe"; g.fill(); g.strokeStyle = "#0f172a"; g.lineWidth = 0.8; g.stroke(); };
        const flame = (x, y, len) => { g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = "#fbbf24"; g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x - len - Math.sin(t * 40) * 2, y); g.lineTo(x, y + 2); g.closePath(); g.fill(); g.fillStyle = "#fff7ed"; g.beginPath(); g.moveTo(x, y - 1); g.lineTo(x - len * 0.5, y); g.lineTo(x, y + 1); g.closePath(); g.fill(); g.restore(); };
        const rotor = (x, y, r) => { g.save(); g.globalAlpha = 0.5; g.strokeStyle = dark; g.lineWidth = 1.6; const w = r * (0.4 + Math.abs(Math.sin(t * 24)) * 0.6); g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.stroke(); g.globalAlpha = 0.25; g.beginPath(); g.ellipse(x, y, r, 2, 0, 0, 6.284); g.stroke(); g.restore(); };
        switch (kind) {
            case "heli": case "wing":
                body([-14, -3, 8, -4, 15, 0, 8, 4, -14, 3]);
                body([-14, -2, -25, -4, -25, 0, -14, 2]);
                g.strokeStyle = dark; g.lineWidth = 1.4;
                g.beginPath(); g.moveTo(-8, 6); g.lineTo(7, 6); g.moveTo(-6, 3); g.lineTo(-6, 6); g.moveTo(4, 3); g.lineTo(4, 6); g.stroke();
                canopy(6, -1, 4, 2.6); rotor(0, -7, 18); flame(15, 0, 5);
                break;
            case "gunship":
                body([-16, -4, 8, -5, 17, 0, 8, 5, -16, 4]);
                body([-16, -2, -27, -5, -27, 0, -16, 2]);
                body([-2, -4, -8, -10, 2, -10, 4, -4]); body([-2, 4, -8, 10, 2, 10, 4, 4]);
                canopy(8, -1, 4, 2.6); rotor(0, -8, 20);
                g.fillStyle = dark; g.fillRect(2, 6, 8, 2); flame(17, 0, 6);
                break;
            case "bomber": case "dread":
                body([-22, -3, 12, -4, 21, 0, 12, 4, -22, 3]);
                body([0, -2, -14, -12, -6, -12, 4, -2]); body([0, 2, -14, 12, -6, 12, 4, 2]);
                body([-22, -2, -28, -7, -24, -7, -18, -2]); body([-22, 2, -28, 7, -24, 7, -18, 2]);
                canopy(10, -1, 4, 2);
                g.fillStyle = dark; g.beginPath(); g.arc(-8, -5, 2, 0, 6.284); g.arc(-8, 5, 2, 0, 6.284); g.fill();
                flame(-22, 0, 6);
                break;
            case "uav":
                body([-14, -2, 10, -3, 19, 0, 10, 3, -14, 2]);
                body([2, -1, -10, -8, -6, -8, 4, -1]); body([2, 1, -10, 8, -6, 8, 4, 1]);
                canopy(12, 0, 3, 2); flame(-14, 0, 5);
                break;
            case "stealth":
                body([-18, 0, -6, -8, 12, -3, 21, 0, 12, 3, -6, 8]);
                g.strokeStyle = "rgba(15,23,42,.4)"; g.lineWidth = 0.8;
                g.beginPath(); g.moveTo(-6, -8); g.lineTo(2, 0); g.lineTo(-6, 8); g.stroke();
                canopy(10, 0, 3, 1.6); flame(-18, 0, 6);
                break;
            case "striker": case "weasel":
                body([-16, -3, 10, -4, 21, 0, 10, 4, -16, 3]);
                body([2, -2, -6, -13, 0, -13, 6, -2]); body([2, 2, -6, 13, 0, 13, 6, 2]);
                body([-16, -2, -22, -6, -18, -6, -12, -2]); body([-16, 2, -22, 6, -18, 6, -12, 2]);
                canopy(8, -1, 4, 2.2);
                if (kind === "weasel") { g.strokeStyle = "#f59e0b"; g.lineWidth = 1.4; g.beginPath(); g.arc(-4, -8, 5, Math.PI, 0); g.moveTo(-4, -8); g.lineTo(-4, -3); g.stroke(); }
                flame(-16, 0, 6);
                break;
            case "interceptor":
                body([-16, -2, 12, -3, 22, 0, 12, 3, -16, 2]);
                body([0, -1, -10, -9, -4, -9, 4, -1]); body([0, 1, -10, 9, -4, 9, 4, 1]);
                body([-16, -1, -21, -5, -17, -5, -12, -1]); body([-16, 1, -21, 5, -17, 5, -12, 1]);
                canopy(10, -1, 4, 1.8); flame(-16, 0, 8);
                break;
            case "drone":
                body([-10, -3, 6, -2, 12, 0, 6, 2, -10, 3]);
                g.strokeStyle = dark; g.lineWidth = 1.2;
                g.beginPath(); g.moveTo(-6, -3); g.lineTo(-6, -7); g.moveTo(4, -3); g.lineTo(4, -7); g.moveTo(-6, 3); g.lineTo(-6, 7); g.moveTo(4, 3); g.lineTo(4, 7); g.stroke();
                rotor(-6, -7, 6); rotor(4, -7, 6); rotor(-6, 7, 6); rotor(4, 7, 6);
                canopy(6, 0, 2.4, 1.6);
                break;
            case "seeker":
                body([-12, -3, 6, -3, 14, 0, 6, 3, -12, 3]);
                body([-12, -3, -16, -7, -12, -1]); body([-12, 3, -16, 7, -12, 1]);
                canopy(8, 0, 2, 1.4); flame(-12, 0, 9);
                break;
            case "orbiter":
                g.beginPath(); g.ellipse(0, 0, 14, 6, 0, 0, 6.284); g.fillStyle = grad; g.fill(); g.strokeStyle = "rgba(15,23,42,.5)"; g.lineWidth = 1; g.stroke();
                g.beginPath(); g.ellipse(0, -3, 7, 4, 0, Math.PI, 0); g.fillStyle = "#dbeafe"; g.fill(); g.stroke();
                g.save(); g.strokeStyle = light; g.lineWidth = 1.4; g.globalAlpha = 0.8;
                g.beginPath(); g.ellipse(0, 1, 18, 4, 0, 0, 6.284); g.stroke(); g.restore();
                for (let i = 0; i < 4; i++) { const a = t * 3 + i * 1.57; g.fillStyle = "#fde047"; g.beginPath(); g.arc(Math.cos(a) * 18, 1 + Math.sin(a) * 4, 1.4, 0, 6.284); g.fill(); }
                break;
            case "lancer":
                body([-16, -4, 8, -5, 16, 0, 8, 5, -16, 4]);
                body([-4, -4, -10, -10, 0, -10, 4, -4]);
                g.fillStyle = dark; g.fillRect(12, -2, 10, 4);
                g.fillStyle = "#fde047"; g.beginPath(); g.arc(22, 0, 2, 0, 6.284); g.fill();
                canopy(6, -1, 4, 2.2); rotor(-2, -8, 14);
                break;
            case "miner":
                body([-14, -4, 8, -5, 15, 0, 8, 5, -14, 4]);
                g.fillStyle = dark; g.fillRect(-6, 4, 12, 4);
                for (let i = 0; i < 3; i++) { g.fillStyle = "#65a30d"; g.beginPath(); g.arc(-3 + i * 4, 8, 2, 0, 6.284); g.fill(); }
                canopy(7, -1, 3.6, 2.2); rotor(0, -8, 15);
                break;
            case "ace":
                body([-20, -4, 12, -5, 24, 0, 12, 5, -20, 4]);
                body([0, -3, -14, -14, -6, -14, 6, -3]); body([0, 3, -14, 14, -6, 14, 6, 3]);
                body([-20, -3, -27, -9, -22, -9, -15, -3]); body([-20, 3, -27, 9, -22, 9, -15, 3]);
                canopy(12, -1, 5, 2.4);
                g.fillStyle = "#fde047"; g.beginPath();
                for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; const r1 = 4, r2 = 1.8; g.lineTo(-2 + Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(-2 + Math.cos(a + 0.628) * r2, Math.sin(a + 0.628) * r2); }
                g.closePath(); g.fill();
                flame(-20, 0, 9);
                break;
            /* ---- ground ---- */
            case "flak":
                body([-15, 0, -11, -12, 11, -12, 15, 0]);
                g.fillStyle = dark; g.beginPath(); g.arc(0, -12, 4, 0, 6.284); g.fill();
                break;
            case "tank":
                body([-17, 0, -17, -9, 17, -9, 17, 0]);
                body([-9, -9, -5, -18, 9, -18, 13, -9]);
                g.fillStyle = "#dbeafe";
                for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-12 + i * 8, -4, 2.4, 0, 6.284); g.fill(); }
                break;
            case "sam":
                body([-16, 0, -16, -10, 16, -10, 16, 0]);
                body([-12, -10, -6, -24, 0, -24, -2, -10]);
                g.fillStyle = "#dc2626"; g.beginPath(); g.arc(-4, -24, 2.4, 0, 6.284); g.fill();
                g.fillStyle = "#dbeafe"; g.beginPath(); g.arc(8, -5, 2.4, 0, 6.284); g.fill();
                break;
            case "warship":
                body([-32, -8, 32, -8, 24, 0, -24, 0]);
                body([-10, -8, -10, -18, 6, -18, 10, -8]);
                g.fillStyle = dark; g.fillRect(-2, -30, 3, 12); g.fillRect(-6, -32, 11, 3);
                break;
            case "cram":
                body([-16, 0, -16, -9, 16, -9, 16, 0]);
                g.fillStyle = grad; g.beginPath(); g.arc(0, -12, 9, Math.PI, 0); g.closePath(); g.fill(); g.strokeStyle = "rgba(15,23,42,.5)"; g.stroke();
                g.fillStyle = "#dbeafe"; g.beginPath(); g.arc(0, -13, 2, 0, 6.284); g.fill();
                body([8, -9, 8, -15, 18, -15, 18, -9]);
                break;
            case "mortar":
                body([-14, 0, -14, -8, 14, -8, 14, 0]);
                g.fillStyle = dark; g.beginPath(); g.arc(0, -8, 5, Math.PI, 0); g.fill();
                g.fillStyle = "#dbeafe"; g.beginPath(); g.arc(-8, -4, 2.2, 0, 6.284); g.arc(8, -4, 2.2, 0, 6.284); g.fill();
                break;
            case "tesla":
                body([-14, 0, -14, -8, 14, -8, 14, 0]);
                g.fillStyle = dark; g.fillRect(-2, -20, 4, 12);
                g.strokeStyle = "#a78bfa"; g.lineWidth = 1.6;
                for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, -20 - i * 3, 7 - i * 1.6, 2, 0, 0, 6.284); g.stroke(); }
                g.fillStyle = "#fde047"; g.beginPath(); g.arc(0, -28, 2.4 + Math.sin(t * 8) * 0.8, 0, 6.284); g.fill();
                break;
            case "core":
                body([-46, 0, -46, -46, 46, -46, 46, 0]);
                g.fillStyle = "rgba(15,23,42,.55)"; g.fillRect(-32, -34, 26, 18); g.fillRect(6, -34, 26, 18);
                g.fillStyle = dark; g.fillRect(-2, -68, 4, 22);
                g.fillStyle = "#dc2626"; g.beginPath(); g.moveTo(2, -68); g.lineTo(24, -62); g.lineTo(2, -56); g.closePath(); g.fill();
                break;
            default: /* fighter / jet */
                body([-16, -3, 10, -4, 21, 0, 10, 4, -16, 3]);
                body([0, -2, -11, -10, -5, -10, 4, -2]); body([0, 2, -11, 10, -5, 10, 4, 2]);
                body([-16, -2, -22, -6, -18, -6, -12, -2]); body([-16, 2, -22, 6, -18, 6, -12, 2]);
                canopy(8, -1, 4.4, 2.2); flame(-16, 0, 7);
        }
    }
    /* Kartu hangar / intel memakai render prosedural yang sama → dataURL cache. */
    const artCache = new Map();
    function artURL(kind, col, foe) {
        const key = kind + "|" + col + "|" + (foe ? 1 : 0);
        let url = artCache.get(key);
        if (url) return url;
        const c = document.createElement("canvas");
        c.width = 144; c.height = 80;
        const g = c.getContext("2d");
        g.translate(72, foe && !ENEMY[kind].air ? 66 : 40);
        g.scale(1.7, 1.7);
        paint(g, kind, col, 0.3);
        url = c.toDataURL();
        artCache.set(key, url);
        return url;
    }

    /* ---------------- canvas rendering ---------------- */
    function fitCanvas() {
        const rect = board.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cw = Math.max(320, rect.width || 640);
        const ch = cw * (H / W);
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    }
    function ex() { return 0; }
    function wrapX(v, span) { let x = v % span; if (x < 0) x += span; return x; }
    function seg(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    function bar(x, y, w, frac, col) {
        ctx.fillStyle = "rgba(15,23,42,.35)"; ctx.fillRect(x - w / 2, y, w, 3);
        ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * clamp(frac, 0, 1), 3);
    }
    function drawSprite(kind, col, x, y, scale, flip, rot, t) {
        ctx.save();
        ctx.translate(x, y);
        if (rot) ctx.rotate(rot);
        if (flip) ctx.scale(-1, 1);
        ctx.scale(scale, scale);
        paint(ctx, kind, col, t);
        ctx.restore();
    }
    function drawAirport(scroll, th) {
        const bx = (v) => v - scroll;
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = th.near; ctx.fillStyle = th.far;
        const t1 = bx(70);
        if (t1 > -240 && t1 < W + 40) {
            ctx.fillRect(t1, GROUND - 44, 190, 44); ctx.strokeRect(t1, GROUND - 44, 190, 44);
            ctx.fillStyle = th.near;
            for (let i = 0; i < 7; i++) ctx.fillRect(t1 + 12 + i * 25, GROUND - 32, 14, 12);
            ctx.fillStyle = th.far;
        }
        const t2 = bx(320);
        if (t2 > -80 && t2 < W + 40) {
            ctx.fillRect(t2, GROUND - 92, 24, 92); ctx.strokeRect(t2, GROUND - 92, 24, 92);
            ctx.fillRect(t2 - 9, GROUND - 112, 42, 22); ctx.strokeRect(t2 - 9, GROUND - 112, 42, 22);
            ctx.strokeStyle = th.accent; seg(t2 + 12, GROUND - 112, t2 + 12, GROUND - 128);
            ctx.strokeStyle = th.near;
        }
        const t3 = bx(430);
        if (t3 > -180 && t3 < W + 40) {
            ctx.beginPath();
            ctx.moveTo(t3, GROUND); ctx.lineTo(t3, GROUND - 26);
            ctx.quadraticCurveTo(t3 + 65, GROUND - 62, t3 + 130, GROUND - 26);
            ctx.lineTo(t3 + 130, GROUND); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        for (let i = 0; i < 3; i++) {
            const px2 = bx(760 + i * 90);
            if (px2 < -60 || px2 > W + 60) continue;
            ctx.globalAlpha = 0.5;
            drawSprite("fighter", th.near, px2, GROUND - 10, 0.6, false, 0, 0);
            ctx.globalAlpha = 1;
        }
    }
    function drawGroundFoe(f, e, th) {
        ctx.save();
        if (state && state.sead > 0 && !ENEMY[f.kind].boss) ctx.globalAlpha = 0.45;
        const d = ENEMY[f.kind];
        const x = f.x + f.vx * e, y = GROUND;
        const col = f.hit > 0 ? "#0f172a" : d.col;
        const scale = f.kind === "core" || f.kind === "dread" ? 1.0 : f.kind === "warship" ? 0.95 : f.kind === "tank" ? 0.72 : 0.7;
        drawSprite(f.kind, col, x, y - 2, scale, false, 0, f.t);
        const t = FOE_TURRET[f.kind];
        if (t) {
            const p = targetPlayer(state, x, y - 16);
            if (p) {
                const bx2 = x + t.dx, by = y + t.dy;
                const ang = Math.atan2(p.y - by, p.x - bx2);
                const ex2 = bx2 + Math.cos(ang) * t.len, ey2 = by + Math.sin(ang) * t.len;
                ctx.strokeStyle = col; ctx.lineWidth = t.w; ctx.lineCap = "round";
                seg(bx2, by, ex2, ey2);
                ctx.fillStyle = t.tip || col;
                ctx.beginPath(); ctx.arc(ex2, ey2, t.tip ? 2.6 : 2.2, 0, 6.284); ctx.fill();
            }
        }
        /* Tesla charge ring */
        if (f.kind === "tesla" && f.charge > 0) {
            const k = 1 - f.charge / 0.9;
            ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 2; ctx.globalAlpha = 0.7;
            ctx.beginPath(); ctx.arc(x, y - 24, 150 * k, 0, 6.284); ctx.stroke();
            ctx.globalAlpha = 1;
        }
        if (f.kind === "tank" || f.kind === "cram" || f.kind === "mortar" || f.kind === "tesla") bar(x, y - 34, 32, f.hp / f.maxHp, col);
        else if (f.kind === "warship") bar(x, y - 44, 64, f.hp / f.maxHp, col);
        else if (f.kind === "core" || f.kind === "dread") bar(x, y - 76, 92, f.hp / f.maxHp, col);
        else bar(x, y - 38, 30, f.hp / f.maxHp, col);
        ctx.restore();
    }
    function drawAirFoe(f, e) {
        const d = ENEMY[f.kind];
        const x = f.x + f.vx * e, y = f.y + f.vy * e;
        const col = f.hit > 0 ? "#0f172a" : d.col;
        const scale = f.kind === "ace" ? 1.05 : f.kind === "dart" ? 0.58 : f.kind === "gunship" ? 0.78 : f.kind === "drone" ? 0.62 : 0.66;
        const guided = f.kind === "drone" || f.kind === "seeker";
        const rot = guided ? Math.atan2(f.vy, f.vx) : 0;
        const flip = !guided;
        /* Lancer telegraph */
        if (f.kind === "lancer" && f.charge > 0) {
            ctx.save(); ctx.strokeStyle = "#f472b6"; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(f.t * 30); ctx.lineWidth = 1;
            ctx.setLineDash([6, 6]);
            seg(x - 14, y, x - 14 + Math.cos(num(f.lockAng, 0)) * 900, y + Math.sin(num(f.lockAng, 0)) * 900);
            ctx.setLineDash([]); ctx.restore();
        }
        drawSprite(f.kind, col, x, y, scale, flip, rot, f.t);
        if (f.hp < f.maxHp && !d.boss) bar(x, y - d.r - 10, d.r * 2, f.hp / f.maxHp, col);
    }
    function drawPlayer(p, e, th) {
        if (!p.alive) return;
        const x = p.x + p.vx * e, y = p.y + p.vy * e;
        const mine = p.i === myIndex;
        const col = p.flash > 0 ? "#0f172a" : mine ? th.accent : "#0f766e";
        const a = AIRCRAFT[p.veh];
        ctx.save();
        ctx.globalAlpha = p.cloak > 0 ? 0.3 : 1;
        drawSprite(a.glyph, col, x, y, 0.64, false, p.tilt, p.spin);
        ctx.restore();
        if (p.cloak > 0) {
            ctx.strokeStyle = "#a21caf"; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6;
            ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(p.spin * 8) * 2, 0, 6.284); ctx.stroke();
            ctx.globalAlpha = 1;
        }
        if (p.shield > 0) {
            ctx.save(); ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(p.spin * 6);
            ctx.beginPath();
            for (let i = 0; i < 6; i++) { const a2 = i * 1.047 + p.spin; const px = x + Math.cos(a2) * 26, py = y + Math.sin(a2) * 26; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
            ctx.closePath(); ctx.stroke(); ctx.restore();
        }
        if (p.barrage > 0) { ctx.fillStyle = "#f59e0b"; ctx.beginPath(); ctx.arc(x - 26, y, 3, 0, 6.284); ctx.fill(); }
    }
    function drawWorld(s) {
        const e = ex();
        const scroll = s.scroll + (s.phase === "play" ? s.speed * e : 0);
        const th = THEMES[s.theme % THEMES.length];
        ctx.save();
        if (s.shake > 0) ctx.translate(rr(s, -s.shake, s.shake) * 0.4, rr(s, -s.shake, s.shake) * 0.4);
        /* sky gradient */
        const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
        sky.addColorStop(0, th.top); sky.addColorStop(1, th.bot);
        ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, H + 40);
        /* stars */
        if (th.star > 0) {
            ctx.fillStyle = "#e2e8f0";
            for (let i = 0; i < 60; i++) {
                const sx = hash(i * 3.7) * W, sy = hash(i * 9.1) * (GROUND - 120);
                ctx.globalAlpha = th.star * (0.3 + 0.7 * Math.abs(Math.sin(s.t * 1.5 + i)));
                ctx.fillRect(sx, sy, 1.6, 1.6);
            }
            ctx.globalAlpha = 1;
        }
        /* sun / moon glow */
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        const sg = ctx.createRadialGradient(W - 140, th.sunY, 4, W - 140, th.sunY, 70);
        sg.addColorStop(0, th.sun); sg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(W - 140, th.sunY, 70, 0, 6.284); ctx.fill();
        ctx.restore();
        ctx.fillStyle = th.sun; ctx.beginPath(); ctx.arc(W - 140, th.sunY, th.night ? 16 : 22, 0, 6.284); ctx.fill();
        /* clouds parallax */
        for (let L = 0; L < 3; L++) {
            const par = 0.1 + L * 0.12, step = 260 - L * 40, baseY = 70 + L * 60;
            const off = scroll * par;
            ctx.fillStyle = th.cloud; ctx.globalAlpha = 0.5 - L * 0.12;
            for (let i = Math.floor(off / step) - 1; i < Math.floor(off / step) + Math.ceil(W / step) + 2; i++) {
                const cx = i * step - off + hash(i * 7.3 + L) * 80;
                const cy = baseY + hash(i * 3.1 + L) * 40;
                const r = 18 + hash(i * 5.9 + L) * 16;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, 6.284); ctx.arc(cx + r * 0.9, cy + 4, r * 0.7, 0, 6.284); ctx.arc(cx - r * 0.9, cy + 5, r * 0.6, 0, 6.284);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
        /* mountains far with snow caps */
        const mOff = scroll * 0.18, mStep = 150;
        ctx.fillStyle = th.far;
        for (let i = Math.floor(mOff / mStep) - 1; i < Math.floor(mOff / mStep) + Math.ceil(W / mStep) + 2; i++) {
            const mx = i * mStep - mOff, mh = 70 + hash(i * 1.7) * 90, mw = mStep * 0.9;
            ctx.beginPath(); ctx.moveTo(mx, GROUND); ctx.lineTo(mx + mw / 2, GROUND - mh); ctx.lineTo(mx + mw, GROUND); ctx.closePath(); ctx.fill();
            if (mh > 110) { ctx.fillStyle = th.farCap; ctx.beginPath(); ctx.moveTo(mx + mw / 2 - 12, GROUND - mh + 22); ctx.lineTo(mx + mw / 2, GROUND - mh); ctx.lineTo(mx + mw / 2 + 12, GROUND - mh + 22); ctx.closePath(); ctx.fill(); ctx.fillStyle = th.far; }
        }
        /* near hills */
        const nOff = scroll * 0.42, nStep = 90;
        ctx.fillStyle = th.near;
        for (let i = Math.floor(nOff / nStep) - 1; i < Math.floor(nOff / nStep) + Math.ceil(W / nStep) + 2; i++) {
            const nx = i * nStep - nOff, nh = 24 + hash(i * 3.1) * 46, nw = nStep * 0.8;
            ctx.beginPath(); ctx.moveTo(nx, GROUND); ctx.quadraticCurveTo(nx + nw / 2, GROUND - nh * 2, nx + nw, GROUND); ctx.closePath(); ctx.fill();
        }
        /* ground */
        ctx.fillStyle = th.ground; ctx.fillRect(-20, GROUND, W + 40, H - GROUND + 20);
        ctx.strokeStyle = th.edge; ctx.lineWidth = 2; seg(0, GROUND + 0.5, W, GROUND + 0.5);
        ctx.fillStyle = th.edge;
        for (let i = 0; i < 24; i++) {
            const gx = wrapX(i * 60 - scroll, 1440) - 120;
            ctx.fillRect(gx, GROUND + 18 + hash(i * 2.2) * 30, 14 + hash(i) * 12, 2);
        }
        const runway = s.phase === "select" || (s.phase === "takeoff" && s.takeoffMode === "runway");
        if (runway) {
            ctx.fillStyle = th.night ? "#1e293b" : "#e2e8f0"; ctx.fillRect(0, GROUND, W, 30);
            ctx.strokeStyle = th.edge; seg(0, GROUND + 0.5, W, GROUND + 0.5);
            ctx.fillStyle = th.night ? "#38bdf8" : "#cbd5e1";
            for (let i = 0; i < 22; i++) {
                const rx = wrapX(i * 70 - scroll, 1540) - 200;
                ctx.fillRect(rx, GROUND + 14, 34, 2);
                if (th.night) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(rx, GROUND + 4, 2, 0, 6.284); ctx.fill(); ctx.restore(); ctx.fillStyle = "#38bdf8"; }
            }
            drawAirport(scroll, th);
        }
        /* rain */
        if (th.rain) {
            ctx.strokeStyle = "rgba(226,232,240,.5)"; ctx.lineWidth = 1;
            for (let i = 0; i < 60; i++) {
                const rx = wrapX(i * 37 + s.t * 300, W + 80) - 40;
                const ry = wrapX(i * 53 + s.t * 600, H + 40) - 20;
                seg(rx, ry, rx - 6, ry + 14);
            }
            if (s.bolt > 0) {
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 2;
                const bx0 = hash(Math.floor(s.t)) * W;
                ctx.beginPath(); ctx.moveTo(bx0, 0);
                let by = 0, bxx = bx0;
                while (by < GROUND - 60) { by += 40; bxx += rr(s, -30, 30); ctx.lineTo(bxx, by); }
                ctx.stroke(); ctx.restore();
            }
        }
        for (const f of s.foes) if (!ENEMY[f.kind].air) drawGroundFoe(f, e, th);
        /* mines */
        for (const m of s.mines) {
            ctx.save(); ctx.translate(m.x, m.y);
            ctx.fillStyle = "#3f6212"; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.284); ctx.fill();
            ctx.strokeStyle = "#65a30d"; ctx.lineWidth = 1.6;
            for (let i = 0; i < 6; i++) { const a = i * 1.047 + m.t; seg(Math.cos(a) * 8, Math.sin(a) * 8, Math.cos(a) * 12, Math.sin(a) * 12); }
            ctx.fillStyle = Math.sin(m.t * 8) > 0 ? "#fde047" : "#dc2626"; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, 6.284); ctx.fill();
            ctx.restore();
        }
        /* pickups glowing crates */
        for (const u of s.pickups) {
            const x = u.x + u.vx * e, y = u.y + u.vy * e;
            const col = u.kind === "hp" ? "#10b981" : u.kind === "ammo" ? "#0ea5e9" : u.kind === "pow" ? "#ef4444" : u.kind === "shield" ? "#38bdf8" : "#f59e0b";
            ctx.save(); ctx.translate(x, y);
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = 0.3 + 0.2 * Math.sin(u.t * 6);
            ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 6.284); ctx.fill();
            ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
            ctx.rotate(Math.sin(u.t * 2) * 0.2);
            ctx.fillStyle = col; ctx.fillRect(-8, -8, 16, 16);
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.strokeRect(-8, -8, 16, 16);
            ctx.fillStyle = "#fff"; ctx.font = "700 9px ui-monospace,monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(u.kind === "hp" ? "+" : u.kind === "ammo" ? "A" : u.kind === "pow" ? "P" : u.kind === "shield" ? "S" : "$", 0, 1);
            ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
            ctx.restore();
        }
        for (const f of s.foes) if (ENEMY[f.kind].air) drawAirFoe(f, e);
        for (const d of s.drones) {
            drawSprite("uav", "#7c3aed", d.x, d.y, 0.4, false, 0, d.t);
        }
        for (const p of s.players) drawPlayer(p, e, th);
        /* player shots glow tracers */
        ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
        for (const b of s.shots) {
            const x = b.x + b.vx * e, y = b.y + b.vy * e;
            ctx.strokeStyle = b.crit ? "#e879f9" : "#fbbf24"; ctx.lineWidth = b.crit ? 3 : 2.4;
            seg(x - b.vx * 0.014, y - b.vy * 0.014, x, y);
        }
        ctx.restore();
        for (const b of s.eshots) {
            const x = b.x + b.vx * e, y = b.y + b.vy * e;
            if (b.kind === "sam") {
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 3;
                seg(x - b.vx * 0.03, y - b.vy * 0.03, x, y); ctx.restore();
            } else if (b.kind === "orb" || b.kind === "shrap") {
                ctx.save(); ctx.globalCompositeOperation = "lighter";
                ctx.fillStyle = b.kind === "orb" ? "#22d3ee" : "#fbbf24";
                ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 6.284); ctx.fill(); ctx.restore();
            } else {
                ctx.fillStyle = b.kind === "shell" || b.kind === "mortar" ? "#ea580c" : b.kind === "flak" ? "#a16207" : "#dc2626";
                ctx.beginPath(); ctx.arc(x, y, b.kind === "bullet" ? 3 : 4, 0, 6.284); ctx.fill();
            }
        }
        for (const sp of s.specials) {
            const x = sp.x + sp.vx * e, y = sp.y + sp.vy * e;
            if (sp.kind === "bomb") {
                ctx.save(); ctx.translate(x, y); ctx.rotate(sp.rot || 0);
                ctx.fillStyle = "#475569"; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 7.5, 0, 0, 6.284); ctx.fill();
                ctx.fillStyle = "#fb923c"; ctx.beginPath(); ctx.arc(0, -6.5, 1.5, 0, 6.284); ctx.fill();
                ctx.restore();
            } else {
                ctx.save(); ctx.globalCompositeOperation = "lighter";
                ctx.strokeStyle = sp.kind === "rocket" ? "#f87171" : sp.heavy ? "#fbbf24" : "#e879f9";
                ctx.lineWidth = sp.heavy ? 5 : sp.small ? 2 : 3.6;
                seg(x - sp.vx * (sp.heavy ? 0.045 : 0.03), y - sp.vy * (sp.heavy ? 0.045 : 0.03), x, y);
                ctx.fillStyle = "#fff7ed"; ctx.beginPath(); ctx.arc(x, y, sp.heavy ? 3.5 : 2, 0, 6.284); ctx.fill();
                ctx.restore();
            }
        }
        /* beams */
        for (const b of s.beams) {
            const active = b.t > b.charge;
            ctx.save(); ctx.globalCompositeOperation = "lighter";
            const ex2 = b.x + Math.cos(b.ang) * b.len, ey2 = b.y + Math.sin(b.ang) * b.len;
            if (active) {
                ctx.strokeStyle = "#be185d"; ctx.lineWidth = 10; ctx.globalAlpha = 0.6; seg(b.x, b.y, ex2, ey2);
                ctx.strokeStyle = "#fbcfe8"; ctx.lineWidth = 4; ctx.globalAlpha = 1; seg(b.x, b.y, ex2, ey2);
                ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; seg(b.x, b.y, ex2, ey2);
            }
            ctx.restore();
        }
        /* flares */
        for (const f of s.flares) {
            ctx.save(); ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(f.x, f.y, 3 + Math.sin(f.t * 30) * 1, 0, 6.284); ctx.fill();
            ctx.restore();
        }
        /* particles */
        for (const p of s.parts) {
            const k = clamp(p.t / p.life, 0, 1);
            ctx.globalAlpha = 1 - k;
            if (p.k === "smoke") { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + k * 1.9), 0, 6.284); ctx.fill(); }
            else if (p.k === "debris") { ctx.fillStyle = p.c; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
            else { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.5), 0, 6.284); ctx.fill(); ctx.restore(); }
            ctx.globalAlpha = 1;
        }
        /* fx */
        for (const f of s.fx) {
            const k = clamp(f.t / f.life, 0, 1);
            ctx.globalAlpha = 1 - k;
            if (f.kind === "text" || f.kind === "dmg" || f.kind === "combo") {
                ctx.fillStyle = f.c;
                ctx.font = (f.kind === "combo" ? "800 14px" : f.kind === "dmg" ? "700 9px" : "600 11px") + " ui-monospace,monospace";
                ctx.textAlign = "center";
                const sc = f.kind === "combo" ? 1 + (1 - k) * 0.4 : 1;
                ctx.save(); ctx.translate(f.x, f.y - 18 * k); ctx.scale(sc, sc); ctx.fillText(f.txt, 0, 0); ctx.restore();
                ctx.textAlign = "left";
            } else if (f.kind === "muzzle") {
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = f.c;
                ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1 + k), 0, 6.284); ctx.fill(); ctx.restore();
            } else if (f.kind === "flash") {
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = f.c;
                ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (1 + k * 2), 0, 6.284); ctx.fill(); ctx.restore();
            } else if (f.kind === "fire") {
                ctx.save(); ctx.globalCompositeOperation = "lighter";
                ctx.fillStyle = "#f97316"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (0.5 + k), 0, 6.284); ctx.fill();
                ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (0.5 + k) * 0.6, 0, 6.284); ctx.fill();
                ctx.fillStyle = "#fff7ed"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (0.5 + k) * 0.3, 0, 6.284); ctx.fill();
                ctx.restore();
            } else if (f.kind === "pulse") {
                ctx.strokeStyle = f.c; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * k, 0, 6.284); ctx.stroke();
                ctx.strokeStyle = "#fde047"; ctx.lineWidth = 1;
                for (let i = 0; i < 6; i++) { const a = i * 1.047 + k * 4; seg(f.x + Math.cos(a) * f.r0 * k * 0.6, f.y + Math.sin(a) * f.r0 * k * 0.6, f.x + Math.cos(a + 0.3) * f.r0 * k, f.y + Math.sin(a + 0.3) * f.r0 * k); }
            } else if (f.kind === "nuke") {
                const r = f.r0 * (0.45 + k * 2.1);
                const cy = f.y - r * 0.35;
                ctx.save(); ctx.globalCompositeOperation = "lighter";
                ctx.fillStyle = "#f97316"; ctx.beginPath(); ctx.arc(f.x, cy, r, 0, 6.284); ctx.fill();
                ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(f.x, cy, r * 0.68, 0, 6.284); ctx.fill();
                ctx.fillStyle = "#fff7ed"; ctx.beginPath(); ctx.arc(f.x, cy, r * 0.36, 0, 6.284); ctx.fill();
                ctx.restore();
                ctx.fillStyle = "#94a3b8";
                ctx.fillRect(f.x - r * 0.14, cy + r * 0.3 - k * 46, r * 0.28, k * 70);
                ctx.beginPath(); ctx.ellipse(f.x, cy + r * 0.3 - k * 88, r * 0.72, r * 0.3, 0, 0, 6.284); ctx.fill();
            } else {
                ctx.strokeStyle = f.c; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 * (0.5 + k * 1.6), 0, 6.284); ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }
        /* boss bar */
        const boss = s.foes.find((f) => ENEMY[f.kind].boss);
        if (boss) {
            const bw = 320, bx0 = W / 2 - bw / 2;
            ctx.fillStyle = "rgba(15,23,42,.75)"; ctx.fillRect(bx0 - 3, 41, bw + 6, 22);
            const bg = ctx.createLinearGradient(bx0, 0, bx0 + bw, 0);
            bg.addColorStop(0, "#dc2626"); bg.addColorStop(1, "#a21caf");
            ctx.fillStyle = bg; ctx.fillRect(bx0, 44, bw * clamp(boss.hp / boss.maxHp, 0, 1), 10);
            ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) seg(bx0 + bw * i / 4, 44, bx0 + bw * i / 4, 54);
            ctx.fillStyle = "#f8fafc"; ctx.font = "800 9px ui-monospace,monospace"; ctx.textAlign = "center";
            ctx.fillText(FOE_LABEL[boss.kind].toUpperCase() + "  ·  PHASE " + (boss.ph + 1), W / 2, 60);
            ctx.textAlign = "left";
        }
        /* banner */
        if (s.banner) {
            const b = s.banner, k = clamp(b.t / b.life, 0, 1);
            const a = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
            ctx.save(); ctx.globalAlpha = a;
            ctx.fillStyle = "rgba(15,23,42,.6)"; ctx.fillRect(0, H / 2 - 46, W, 76);
            ctx.fillStyle = b.col; ctx.fillRect(0, H / 2 - 46, W, 3); ctx.fillRect(0, H / 2 + 27, W, 3);
            ctx.fillStyle = "#f8fafc"; ctx.font = "900 30px ui-monospace,monospace"; ctx.textAlign = "center";
            ctx.fillText(b.txt, W / 2, H / 2 - 8);
            ctx.fillStyle = b.col; ctx.font = "700 12px ui-monospace,monospace";
            ctx.fillText(b.sub, W / 2, H / 2 + 14);
            ctx.textAlign = "left"; ctx.restore();
        }
        if (s.phase === "takeoff" && s.takeoffMode === "runway") {
            ctx.fillStyle = th.night ? "#94a3b8" : "#64748b"; ctx.font = "600 10px ui-monospace,monospace";
            ctx.fillText("TAKEOFF", 16, H - 18);
        }
        ctx.restore();
        /* low hp vignette */
        const me = s.players[myIndex];
        if (me && me.alive && me.hp / me.maxHp < 0.3) {
            const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
            vg.addColorStop(0, "rgba(220,38,38,0)"); vg.addColorStop(1, "rgba(220,38,38," + (0.25 + 0.15 * Math.sin(s.t * 6)) + ")");
            ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
        }
        /* white flash */
        if (s.flash > 0) { ctx.fillStyle = "rgba(255,247,237," + clamp(s.flash, 0, 0.85) + ")"; ctx.fillRect(0, 0, W, H); }
    }

    /* ---------------- HUD + overlays ---------------- */
    function statRow(label, frac) {
        return '<div class="sa-stat"><span>' + label + '</span><i style="--v:' + Math.round(clamp(frac, 0.08, 1) * 100) + '%"></i></div>';
    }
    function renderGrid(s) {
        const me = s.players[myIndex] || s.players[0];
        const sig = s.players.map((p) => p.veh + ":" + p.ready).join("|") + "|" + myIndex;
        if (sig === gridSig) return;
        gridSig = sig;
        let h = "";
        for (const k of CRAFTS) {
            const a = AIRCRAFT[k];
            const on = me.veh === k;
            h += '<button class="sa-craft' + (on ? " on" : "") + '" type="button" data-veh="' + k + '"' +
                ' aria-pressed="' + (on ? "true" : "false") + '" aria-label="' + a.label + '">' +
                '<img class="sa-art" alt="" src="' + artURL(a.glyph, "#4f46e5", false) + '">' +
                '<div class="n">' + a.label + '</div>' +
                '<div class="s">' + (SPECIAL_LABEL[a.special] || a.special) + " x" + a.ammo + "</div>" +
                '<div class="b">BOMB ∞ x' + (a.bombs || 1) + " · FLR 3</div>" +
                statRow("SPD", a.spd / 360) + statRow("ARM", a.armor / 9) + statRow("PWR", a.gun / 9) +
                "</button>";
        }
        grid.innerHTML = h;
    }
    function renderEnemies() {
        const host = $("[data-foes]");
        if (!host || host.childElementCount) return;
        const ks = Object.keys(ENEMY);
        const max = {
            hp: Math.max(...ks.map((k) => ENEMY[k].hp)),
            spd: Math.max(...ks.map((k) => ENEMY[k].spd || 0)),
            dmg: Math.max(...ks.map((k) => ENEMY[k].dmg)),
            score: Math.max(...ks.map((k) => ENEMY[k].score)),
        };
        const air = ks.filter((k) => ENEMY[k].air);
        const ground = ks.filter((k) => !ENEMY[k].air);
        const bosses = ks.filter((k) => ENEMY[k].boss).length;
        const stat = (label, val, scale, show) =>
            '<div class="sa-fstat"><u>' + label + '</u><b>' + (show ? val : "—") + '</b>' +
            '<i style="--v:' + (show ? Math.max(5, Math.round((val / (scale || 1)) * 100)) : 0) + '%"></i></div>';
        let h = '<div class="sa-foe-summary">' +
            '<span>' + ks.length + ' hostiles</span><span>' + air.length + ' air</span>' +
            '<span>' + ground.length + ' ground</span><span>' + bosses + ' boss</span></div>';
        for (const group of [{ title: "Air threats", list: air }, { title: "Ground threats", list: ground }]) {
            h += '<div class="sa-foe-sep"><b>' + group.title + '</b><span>' + group.list.length + ' types</span></div>' +
                '<div class="sa-foe-grid">';
            for (const k of group.list) {
                const d = ENEMY[k];
                const tags = [
                    d.boss ? "BOSS" : "", d.ram ? "RAM" : "",
                    k === "core" ? "SPAWNER" : "", k === "sam" ? "HOMING" : "",
                    k === "orbiter" ? "RADIAL" : "", k === "lancer" ? "LASER" : "",
                    k === "miner" ? "MINES" : "", k === "tesla" ? "PULSE" : "",
                    k === "mortar" ? "AIRBURST" : "",
                    k === "gunship" && d.air ? "BURST" : "",
                ].filter(Boolean);
                h += '<div class="sa-foe" style="--foe-col:' + d.col + '">' +
                    '<div class="sa-foe-art"><img alt="" src="' + artURL(k, d.col, true) + '"></div>' +
                    '<div class="sa-foe-head"><div class="n">' + (FOE_LABEL[k] || k) + '</div>' +
                    '<span class="k">' + (d.air ? "AIR" : "GROUND") + '</span></div>' +
                    '<div class="role">' + (FOE_ROLE[k] || "") + '</div>' +
                    stat("HP", d.hp, max.hp, true) +
                    stat("SPD", d.spd, max.spd, d.spd > 0) +
                    stat("DMG", d.dmg, max.dmg, d.dmg > 0) +
                    stat("PTS", d.score, max.score, true) +
                    (tags.length ? '<div class="sa-ftags">' + tags.map((t) => '<span>' + t + '</span>').join("") + '</div>' : "") +
                    "</div>";
            }
            h += "</div>";
        }
        host.innerHTML = h;
    }
    function renderCheats(s) {
        for (const c of CHEAT_TOGGLES) {
            const button = root.querySelector(`[data-cheat="${c.key}"]`);
            if (!button) continue;
            const on = !!s.cheats[c.key];
            button.classList.toggle("on", on);
            const em = button.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        }
    }
    function syncUI(s) {
        const me = s.players[myIndex] || s.players[0];
        const frac = clamp(me.hp / me.maxHp, 0, 1);
        const lvLabel = s.level <= CAMPAIGN_TOTAL ? s.level + "/" + CAMPAIGN_TOTAL : s.level + "+";
        hud.level.textContent = lvLabel;
        hud.score.textContent = s.score;
        hud.hp.style.width = Math.round(frac * 100) + "%";
        hud.hp.style.background = frac < 0.3 ? "#dc2626" : "";
        hud.ammo.textContent = s.cheats.ammo ? "INF" : me.ammo;
        hud.left.textContent = s.left;
        hud.init.textContent = "FIRST " + (s.first === 0 ? (online ? "SQUAD" : "YOU") : "BOT");
        hud.combo.closest("[data-chip]")?.toggleAttribute("hidden", s.combo <= 1);
        hud.combo.textContent = "x" + s.combo;
        hud.best.textContent = Math.max(best, s.score);
        hud.wave.textContent = lvLabel;
        tags.mode.textContent = online ? (isHost ? "Host - P1" : "Guest - P2") : "Solo · Campaign";
        tags.clearlv.textContent = "LV " + s.level;
        tags.overlv.textContent = "LV " + s.level;
        out.bonus.textContent = s.bonus;
        out.cscore.textContent = s.score;
        out.ckills.textContent = s.kills;
        out.oscore.textContent = s.score;
        out.obest.textContent = Math.max(best, s.score);
        out.okills.textContent = s.players.reduce((n, p) => n + p.kills, 0);
        notes.ready.textContent = "Mission " + (progress.unlocked || 1) + " · Hangar ready · POW/SHIELD/FLR active";
        notes.next.textContent = nextMissionText(s.level + 1);
        notes.over.textContent = "Best " + Math.max(best, s.score) + " · Retry resumes mission " + (progress.unlocked || 1);
        launchBtn.textContent = online && me.ready ? "Ready" : "Launch";
        ov.select.hidden = s.phase !== "select" || cheatsOpen || helpOpen || enemyOpen;
        ov.clear.hidden = s.phase !== "clear" || cheatsOpen || helpOpen || enemyOpen;
        ov.over.hidden = s.phase !== "over" || cheatsOpen || helpOpen || enemyOpen;
        ov.pause.hidden = !s.paused || cheatsOpen || helpOpen || enemyOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen || enemyOpen;
        ov.help.hidden = !helpOpen;
        ov.enemy.hidden = !enemyOpen || helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        const active = Object.keys(s.cheats).filter((k) => s.cheats[k]).length;
        if (cbtn) {
            cbtn.classList.toggle("on", active > 0);
            const label = cbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = active > 0 ? "Cheats " + active : "Cheats";
        }
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = s.paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", s.paused ? "Resume" : "Pause");
            pbtn.disabled = online && !isHost;
        }
        if (s.score > best) {
            best = s.score;
            progress.bestScore = Math.max(progress.bestScore || 0, best);
            saveProgress(progress);
        }
        renderGrid(s);
        renderCheats(s);
    }
    function render() {
        if (!state) { ctx.fillStyle = "#f8fafc"; ctx.fillRect(0, 0, W, H); return; }
        drawWorld(state);
        syncUI(state);
    }
    function publish() { render(); }

    /* ---------------- actions ---------------- */
    function newMatch() {
        const players = [{ name: playerName || "Player", veh: "fighter" }];
        state = makeState({ seed: (Math.random() * 1e9) | 0, players, best });
        state.campaign = progress;
        gridSig = "";
        specialQ[0] = 0; specialQ[1] = 0;
    }
    function sanitizeInput(o) {
        const src = o && typeof o === "object" ? o : {};
        const a = src.aim && typeof src.aim === "object" ? src.aim : null;
        return {
            kx: clamp(num(src.kx, 0), -1, 1),
            ky: clamp(num(src.ky, 0), -1, 1),
            fire: Boolean(src.fire),
            bomb: Boolean(src.bomb),
            flare: Boolean(src.flare),
            aim: a ? { x: clamp(num(a.x, 0), 0, W), y: clamp(num(a.y, 0), 0, H) } : null,
        };
    }
    function cheatAction(key) {
        if (!state) return;
        if (key === "heal") { for (const p of state.players) { p.hp = p.maxHp; p.alive = true; p.respawn = 0; p.flash = 0.4; } }
        else if (key === "refill") { for (const p of state.players) p.ammo = p.maxAmmo; }
        else if (key === "pow") { for (const p of state.players) p.pow = 2; }
        else if (key === "flare") { for (const p of state.players) p.flares = 3; }
        else if (key === "score") state.score += 2500;
        else if (key === "clear") {
            state.plan.length = 0;
            for (const f of state.foes) killFoe(state, f, myIndex);
            state.foes = [];
            if (state.phase === "play") clearLevel(state);
        }
    }
    function applyAction(action, actor) {
        if (!state || !action || typeof action !== "object") return;
        const i = actor === 1 ? 1 : 0;
        const p = state.players[i];
        const t = String(action.type || "");
        if (t === "input") { if (!p) return; netInput[i] = sanitizeInput(action.input); netInputAt[i] = performance.now(); return; }
        if (t === "special") { if (p) specialQ[i] = 1; return; }
        if (t === "pick") { if (state.phase === "select" && p && AIRCRAFT[action.veh]) setVehicle(state, i, action.veh); }
        else if (t === "ready") {
            if (state.phase === "select" && p) {
                p.ready = action.on !== false;
                if (state.players.every((q) => q.ready)) startLevel(state, progress.unlocked || 1, true);
            }
        } else if (t === "next") { if (state.phase === "clear") startLevel(state, state.level + 1, false); }
        else if (t === "restart") {
            const keep = state.players.map((q) => q.veh);
            newMatch();
            state.players.forEach((q, k) => setVehicle(state, k, keep[k] || "fighter"));
        } else if (t === "pause") { if (isHost) state.paused = !state.paused; }
        else if (t === "cheat") { if (isHost && CHEAT_TOGGLES.some((c) => c.key === action.key)) state.cheats[action.key] = !state.cheats[action.key]; }
        else if (t === "cheatact") { if (isHost) cheatAction(String(action.key || "")); }
        publish();
    }
    function submitAction(action) { applyAction(action, myIndex); }
    function queueSpecial() { specialQ[myIndex] = 1; }

    /* ---------------- input ---------------- */
    function localInput() {
        const kx = (keys.r || pad.r ? 1 : 0) - (keys.l || pad.l ? 1 : 0);
        const ky = (keys.d || pad.d ? 1 : 0) - (keys.u || pad.u ? 1 : 0);
        const useAim = aim.active && kx === 0 && ky === 0;
        const fl = flareQ > 0; flareQ = 0;
        return {
            kx, ky,
            fire: keys.fire || pad.fire || mouseFire,
            bomb: keys.bomb || pad.bomb,
            flare: fl,
            aim: useAim ? { x: aim.x, y: aim.y } : null,
        };
    }
    function gatherInputs() {
        const arr = [null, null];
        const mine = localInput();
        mine.special = specialQ[myIndex] > 0;
        specialQ[myIndex] = 0;
        arr[myIndex] = mine;
        return arr;
    }
    function toLogical(e) {
        const r = canvas.getBoundingClientRect();
        const w = r.width || 1, h = r.height || 1;
        return { x: clamp(((e.clientX - r.left) / w) * W, 0, W), y: clamp(((e.clientY - r.top) / h) * H, 0, H) };
    }
    function prevent(e) { e.preventDefault(); }
    function onCanvasDown(e) {
        const p = toLogical(e);
        if (e.pointerType === "touch") {
            app.classList.add("touch");
            steerPointer = e.pointerId;
            aim.active = true; aim.x = p.x; aim.y = clamp(p.y - 34, 0, H);
        } else {
            aim.active = true; aim.x = p.x; aim.y = p.y;
            if (e.button === 2) queueSpecial(); else mouseFire = true;
        }
        if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
        e.preventDefault();
    }
    function onCanvasMove(e) {
        const p = toLogical(e);
        if (e.pointerType === "touch") {
            if (steerPointer !== e.pointerId) return;
            aim.active = true; aim.x = p.x; aim.y = clamp(p.y - 34, 0, H);
        } else { aim.active = true; aim.x = p.x; aim.y = p.y; }
    }
    function onCanvasUp(e) {
        if (e.pointerType === "touch") { if (steerPointer === e.pointerId) { steerPointer = null; aim.active = false; } }
        else mouseFire = false;
    }
    function onCanvasLeave() { mouseFire = false; }
    function syncPad() {
        const v = new Set(padPointers.values());
        pad.l = v.has("l"); pad.r = v.has("r"); pad.u = v.has("u"); pad.d = v.has("d");
        pad.fire = v.has("f"); pad.bomb = v.has("b");
        if (v.size) aim.active = false;
    }
    function padDown(e) {
        const b = e.target.closest("[data-pad]");
        if (!b) return;
        e.preventDefault();
        app.classList.add("touch");
        if (b.setPointerCapture) { try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
        padPointers.set(e.pointerId, b.dataset.pad);
        b.classList.add("on");
        if (b.dataset.pad === "s") queueSpecial();
        if (b.dataset.pad === "v") flareQ = 1;
        syncPad();
    }
    function padUp(e) {
        const k = padPointers.get(e.pointerId);
        if (!k) return;
        padPointers.delete(e.pointerId);
        if (Array.from(padPointers.values()).indexOf(k) < 0) {
            const b = root.querySelector('[data-pad="' + k + '"]');
            if (b) b.classList.remove("on");
        }
        syncPad();
    }
    function releaseAll() {
        keys.l = keys.r = keys.u = keys.d = keys.fire = keys.bomb = false;
        padPointers.clear();
        syncPad();
        mouseFire = false;
        steerPointer = null;
        const bs = root.querySelectorAll("[data-pad]");
        for (const b of bs) b.classList.remove("on");
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; enemyOpen = false; }
        render();
    }
    function onKeyDown(e) {
        const c = e.code;
        if (c === "ArrowLeft" || c === "KeyA") { keys.l = true; aim.active = false; e.preventDefault(); }
        else if (c === "ArrowRight" || c === "KeyD") { keys.r = true; aim.active = false; e.preventDefault(); }
        else if (c === "ArrowUp" || c === "KeyW") { keys.u = true; aim.active = false; e.preventDefault(); }
        else if (c === "ArrowDown" || c === "KeyS") { keys.d = true; aim.active = false; e.preventDefault(); }
        else if (c === "Space") { keys.fire = true; e.preventDefault(); }
        else if (c === "KeyB") { keys.bomb = true; e.preventDefault(); }
        else if (c === "KeyV") { flareQ = 1; e.preventDefault(); }
        else if (c === "KeyX" || c === "KeyK" || c === "ShiftLeft") { queueSpecial(); e.preventDefault(); }
        else if (c === "KeyC") { if (!helpOpen) { cheatsOpen = !cheatsOpen; render(); } e.preventDefault(); }
        else if (c === "KeyH") { toggleHelp(); e.preventDefault(); }
        else if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (enemyOpen) { enemyOpen = false; render(); }
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else submitAction({ type: "pause" });
            e.preventDefault();
        } else if (c === "Enter") {
            if (!state) return;
            if (helpOpen) toggleHelp(false);
            else if (enemyOpen) { enemyOpen = false; render(); }
            else if (cheatsOpen) { cheatsOpen = false; render(); }
            else if (state.phase === "select") { const me = state.players[myIndex]; submitAction({ type: "ready", on: !(me && me.ready) }); }
            else if (state.phase === "clear") submitAction({ type: "next" });
            else if (state.phase === "over") submitAction({ type: "restart" });
            e.preventDefault();
        }
    }
    function onKeyUp(e) {
        const c = e.code;
        if (c === "ArrowLeft" || c === "KeyA") keys.l = false;
        else if (c === "ArrowRight" || c === "KeyD") keys.r = false;
        else if (c === "ArrowUp" || c === "KeyW") keys.u = false;
        else if (c === "ArrowDown" || c === "KeyS") keys.d = false;
        else if (c === "Space") keys.fire = false;
        else if (c === "KeyB") keys.bomb = false;
    }
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-view-enemy]")) { enemyOpen = true; renderEnemies(); render(); return; }
        if (t.closest("[data-enemy-close]")) { enemyOpen = false; render(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { cheatsOpen = !cheatsOpen; render(); return; }
        if (t.closest("[data-close]")) { cheatsOpen = false; render(); return; }
        if (t.closest("[data-pause]")) { submitAction({ type: "pause" }); return; }
        if (t.closest("[data-resume]")) { if (state && state.paused) submitAction({ type: "pause" }); return; }
        if (t.closest("[data-restart]") || t.closest("[data-retry]")) { submitAction({ type: "restart" }); return; }
        if (t.closest("[data-next]")) { submitAction({ type: "next" }); return; }
        if (t.closest("[data-launch]")) {
            const me = state && state.players[myIndex];
            submitAction({ type: "ready", on: !(me && me.ready) });
            return;
        }
        const cv = t.closest("[data-veh]");
        if (cv) { submitAction({ type: "pick", veh: cv.dataset.veh }); return; }
        const ct = t.closest("[data-cheat]");
        if (ct) { submitAction({ type: "cheat", key: ct.dataset.cheat }); return; }
        const ca = t.closest("[data-cheatact]");
        if (ca) { submitAction({ type: "cheatact", key: ca.dataset.cheatact }); return; }
    }

    /* ---------------- loop ---------------- */
    function frame(ts) {
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = ts;
        const dt = Math.min(0.05, (ts - lastT) / 1000);
        lastT = ts;
        if (!state) { render(); return; }
        stepWorld(state, dt, gatherInputs());
        render();
    }
    function onResize() { fitCanvas(); render(); }

    /* ---------------- wiring ---------------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("pointerdown", padDown);
    root.addEventListener("pointerup", padUp);
    root.addEventListener("pointercancel", padUp);
    canvas.addEventListener("pointerdown", onCanvasDown);
    canvas.addEventListener("pointermove", onCanvasMove);
    canvas.addEventListener("pointerup", onCanvasUp);
    canvas.addEventListener("pointercancel", onCanvasUp);
    canvas.addEventListener("pointerleave", onCanvasLeave);
    canvas.addEventListener("contextmenu", prevent);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    let ro = null;
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(onResize); ro.observe(board); }
    else window.addEventListener("resize", onResize);

    fitCanvas();
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) app.classList.add("touch");
    newMatch();
    render();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"airplane-combat"));
            if (raf) cancelAnimationFrame(raf);
            raf = null;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("pointerdown", padDown);
            root.removeEventListener("pointerup", padUp);
            root.removeEventListener("pointercancel", padUp);
            canvas.removeEventListener("pointerdown", onCanvasDown);
            canvas.removeEventListener("pointermove", onCanvasMove);
            canvas.removeEventListener("pointerup", onCanvasUp);
            canvas.removeEventListener("pointercancel", onCanvasUp);
            canvas.removeEventListener("pointerleave", onCanvasLeave);
            canvas.removeEventListener("contextmenu", prevent);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", releaseAll);
            window.removeEventListener("resize", onResize);
            if (ro) ro.disconnect();
            for (const u of unsubs) { if (typeof u === "function") { try { u(); } catch (err) { /* ignore */ } } }
            unsubs.length = 0;
            state = null;
            root.replaceChildren();
        },
    };
}

export const __test = {
    W, H, GROUND, AIRCRAFT, ENEMY, THEMES, CHEAT_TOGGLES, CHEAT_ACTIONS,
    LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, expandCampaign, planForLevel, parseTable, nextMissionText,
    clamp, effDamage, rng, levelPlan, makeState, setVehicle, startLevel, stepWorld, pack,
};