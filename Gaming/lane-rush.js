/* ==== GAME: lane-rush.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- lane-rush (.lr-) ---- */
.game-app.lr{color:var(--gui-ink);font-variant-numeric:tabular-nums}
.game-app.lr.game-fill>.lr-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:320px;aspect-ratio:480/640;width:min(100%,480px);margin-inline:auto;padding:56px 0 0;box-sizing:border-box;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0d1322}
.lr [data-board] .gui-board-top{z-index:3}
.lr [data-board] .gui-ov{z-index:4}
.game-app.lr.game-fill>.lr-board[data-board][data-tracks="2"]{aspect-ratio:960/640;width:min(100%,960px)}
.game-app.lr.game-fill>.lr-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto;width:min(100%,560px)}
.game-app.lr.game-fill>.lr-board[data-board][data-tracks="2"]:has(.gui-ov:not([hidden])){width:min(100%,960px)}
.lr .lr-svg{display:block;width:100%;height:100%;max-height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.lr .lr-board:has(.gui-ov:not([hidden])) .lr-svg{position:absolute;inset:0;width:100%;height:100%;opacity:.28;pointer-events:none}
.lr .lr-go{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);padding:10px 28px;border:1px solid rgba(99,102,241,.45);border-radius:14px;background:rgba(15,23,42,.72);color:#e0e7ff;font:800 42px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.08em;pointer-events:none;z-index:2;text-shadow:0 2px 18px rgba(99,102,241,.45)}
.lr .lr-go::before{content:"GO!"}
.lr .gui-info .lr-bar{display:inline-flex;align-items:center;width:58px;height:6px;margin-left:4px;border-radius:3px;background:var(--gui-line);overflow:hidden;vertical-align:middle}
.lr .gui-info .lr-bar i{display:block;height:100%;width:100%;background:var(--gui-green);transition:width .12s linear,background .12s linear}
.lr .lr-label{margin:0 0 6px;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;color:var(--gui-muted);text-transform:uppercase}
.lr .lr-seg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.lr .lr-seg [data-seg]{min-height:44px;padding:8px 10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 11px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
.lr .lr-seg [data-seg]:hover{border-color:var(--gui-accent)}
.lr .lr-seg [data-seg].on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.lr .lr-seg [data-seg]:disabled{opacity:.45;cursor:not-allowed}
.lr .lr-rides{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.lr .lr-ride{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:44px;padding:8px 6px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);cursor:pointer;transition:border-color .15s,background .15s,transform .15s}
.lr .lr-ride:hover{border-color:var(--gui-accent);transform:translateY(-1px)}
.lr .lr-ride.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.lr .lr-ride svg{display:block;width:44px;height:72px;flex:none}
.lr .lr-ride-name{font:700 11px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink);text-align:center}
.lr .lr-stat{display:block;width:100%;height:4px;border-radius:2px;background:var(--gui-line);overflow:hidden}
.lr .lr-stat i{display:block;height:100%;border-radius:2px}
.lr .lr-sub{margin:8px 0 0;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);text-align:center}
.lr .lr-count{font:800 64px/1 ui-sans-serif,system-ui,sans-serif;color:var(--gui-accent);text-align:center;font-variant-numeric:tabular-nums}
.lr .lr-first{text-align:center;margin-top:8px}
.lr .lr-level-row{display:flex;align-items:center;gap:8px}
.lr .lr-level-row [data-level-nav]{min-width:44px;min-height:44px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:700 18px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.lr .lr-level-row [data-level-nav]:hover{border-color:var(--gui-accent)}
.lr .lr-level-row [data-level-nav]:disabled{opacity:.4;cursor:not-allowed}
.lr .lr-level-card{flex:1;min-width:0;padding:10px 12px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);text-align:center}
.lr .lr-level-card b{display:block;font:800 14px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--gui-ink)}
.lr .lr-level-card small{display:block;margin-top:4px;font:600 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.lr [data-ov="count"] .gui-card,.lr [data-ov="pause"] .gui-card{width:min(360px,100%)}
.lr [data-ov="count"] .gui-body{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:140px}
.lr [data-ov="setup"] .gui-body{display:flex;flex-direction:column;gap:14px}
.lr [data-ov="setup"] .gui-actions{margin-top:2px}
.lr [data-ov="setup"] .gui-primary{min-width:160px}
.lr [data-title].win{color:var(--gui-green)}
.lr [data-title].lose{color:var(--gui-red)}
@media (max-width:640px){
  .game-app.lr.game-fill>.lr-board[data-board]{width:100%;max-width:100%;border-radius:10px}
  .game-app.lr.game-fill>.lr-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px);width:100%}
  .lr .lr-rides{grid-template-columns:repeat(3,minmax(0,1fr))}
  .lr .lr-ride svg{width:38px;height:62px}
  .lr .lr-count{font-size:56px}
  .lr .lr-go{font-size:34px;padding:8px 22px}
}
@media (max-width:420px){
  .lr .lr-rides{grid-template-columns:repeat(2,minmax(0,1fr))}
}
`;

/* Lane Rush — sprint 4 jalur campaign 100 level + endless 101+.
   Mode: Solo, Duel vs Bot, Duel vs Pemain (room), traffic searah / 2 arah.
   Generator dijamin solvable (jalur aman random-walk maks 1 lajur/baris).
   Tabrakan = fisika knockback + durabilitas berkurang (bukan instant crash). */

export const META = {
    id: "lane-rush", // harus sama dengan nama file (tanpa .js)
    name: "Lane Rush",
    category: "racing",
    catLabel: "Racing",
    desc: "Sprint 4 jalur campaign 100 level: salip traffic, capai target waktu, lanjut endless dari 101+.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="18" y="5" width="12" height="30" rx="5"/><path d="M21 12h6M21 28h6"/><path d="M14 13v8M34 13v8M14 27v8M34 27v8"/><path d="M20 40v4M28 40v4"/></svg>',
    bg: ["#312e81", "#4338ca"],
    bestKey: "laneRushBest",
};

/* ================= konstanta & data murni (tanpa DOM) ================= */
const LANES = 4, DEFAULT_DIST = 2000, PX_PER_M = 10;
const SPEED0 = 220, SPEED_MAX = 520;
const ROAD_X = 60, LANE_W = 90, TRACK_W = 480, BOARD_H = 640;
const SPAWN_AHEAD = 80, DROP_BEHIND = 18, BASE_CY = 556;
const SVGNS = "http://www.w3.org/2000/svg";
const PUB_MS = 100; /* laju publish state host ke Firebase */

const CAMPAIGN_LEVELS = 100;
const CAMPAIGN_KEY = "laneRushCampaign_v1";
const LEGACY_BEST_KEY = "laneRushBest";

function loadCampaignProgress() {
    try {
        const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "{}");
        if (raw && raw.schema === 1) {
            return {
                schema: 1,
                unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(raw.unlocked, 10) || 1)),
                bestTimes: raw.bestTimes && typeof raw.bestTimes === "object" ? raw.bestTimes : {},
            };
        }
    } catch (_) {}
    return { schema: 1, unlocked: 1, bestTimes: {} };
}
function saveCampaignProgress(p) {
    try {
        localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
            schema: 1,
            unlocked: Math.max(1, p.unlocked | 0),
            bestTimes: p.bestTimes && typeof p.bestTimes === "object" ? p.bestTimes : {},
        }));
    } catch (_) {}
}

/* ---------- campaign: 100 handcrafted predefined + 101+ endless ---------- */
/* Racing mechanic (approved): track/lintasan + target waktu/posisi/lawan terkurasi.
   Data shape: track data, lawan, target waktu, cuaca/obstacle. */
const TRACK_NAMES = [
    "City Warmup","Harbor Dash","Sunset Strip","Market Mile","Blue Bridge",
    "Neon Run","Coast Line","Downtown Sprint","Tunnel Rush","Ridge Road",
    "Desert Drift","Canyon Pass","Rainy Mile","Fog Harbor","Night Circuit",
    "Cargo Route","Expressway","Mountain Cut","River Bend","Metro Loop",
];
const WEATHERS = ["clear","clear","clear","rain","fog","night"];
function handcraftedLevel(i) {
    const n = i + 1;
    const tier = Math.floor(i / 10); // 0-9
    const inTier = i % 10;
    const twoWay = tier >= 3 ? (inTier % 3 === 0 || tier >= 7) : (tier === 2 && inTier >= 7);
    const dist = 1600 + tier * 60 + (inTier % 5) * 40; // 1600..~2200
    const baseTarget = dist / 170 + tier * 2.2 + inTier * 0.35; // seconds
    const targetTime = Math.round((baseTarget + (twoWay ? 4 : 0)) * 10) / 10;
    const density = Math.round((0.82 + tier * 0.045 + inTier * 0.008 + (twoWay ? 0.08 : 0)) * 100) / 100;
    const speedMod = Math.round((1 + tier * 0.012 + inTier * 0.002) * 100) / 100;
    const weather = tier < 2 ? "clear" : WEATHERS[(tier + inTier) % WEATHERS.length];
    const obstacle = tier >= 5 ? (inTier % 4 === 0 ? "heavy" : inTier % 4 === 2 ? "trucks" : "normal") : "normal";
    const opp = (tier === 0 && inTier < 4) ? "none" : (tier >= 8 ? "bot-fast" : tier >= 4 ? "bot" : "bot-easy");
    const seed = ((n * 1103515245 + 12345) >>> 0);
    const name = TRACK_NAMES[i % TRACK_NAMES.length] + " " + n;
    return { id: n, name, dist, targetTime, twoWay, seed, density, speedMod, weather, obstacle, opp };
}
const LEVELS = Array.from({ length: CAMPAIGN_LEVELS }, (_, i) => handcraftedLevel(i));

function generateEndlessLevel(n) {
    const i = Math.max(0, n - 101);
    const tier = 10 + Math.floor(i / 15);
    const inTier = i % 15;
    const twoWay = i % 2 === 0 || tier > 12;
    const dist = 1800 + (i % 12) * 50;
    const density = Math.min(1.55, 1.15 + i * 0.004);
    const speedMod = Math.min(1.25, 1.1 + i * 0.0015);
    const targetTime = Math.round((dist / 165 + 18 + i * 0.25 + (twoWay ? 4 : 0)) * 10) / 10;
    const weather = WEATHERS[(i + 3) % WEATHERS.length];
    const obstacle = i % 3 === 0 ? "heavy" : i % 3 === 1 ? "trucks" : "normal";
    const opp = i % 5 === 0 ? "none" : "bot-fast";
    const seed = ((n * 1664525 + 1013904223) >>> 0);
    return { id: n, name: `Endless ${n}`, dist, targetTime, twoWay, seed, density, speedMod, weather, obstacle, opp, endless: true };
}
function getLevelDef(n) {
    const levelNum = Math.max(1, n | 0);
    if (levelNum <= CAMPAIGN_LEVELS) return LEVELS[levelNum - 1];
    return generateEndlessLevel(levelNum);
}
function isEndlessLevel(n) { return (n | 0) > CAMPAIGN_LEVELS; }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const laneX = (i) => ROAD_X + LANE_W / 2 + i * LANE_W;
const speedAt = (d, dist = DEFAULT_DIST) => SPEED0 + (SPEED_MAX - SPEED0) * Math.min(1, d / Math.max(1, dist));
const rowSpacing = (d, dist = DEFAULT_DIST) => 55 - 25 * Math.min(1, d / Math.max(1, dist));
const overlap = (a, b) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* kendaraan player (dipilih lewat pop-up sebelum mulai) */
const RIDES = [
    { id: "hatch", name: "Hatchback", hp: 100, top: 1.00, handle: 150, w: 42, h: 70, col: "#6366f1" },
    { id: "sport", name: "GT Sport", hp: 75, top: 1.14, handle: 110, w: 42, h: 66, col: "#ef4444" },
    { id: "muscle", name: "Muscle", hp: 110, top: 1.08, handle: 160, w: 44, h: 74, col: "#f59e0b" },
    { id: "suv", name: "SUV", hp: 150, top: 0.93, handle: 180, w: 46, h: 80, col: "#10b981" },
    { id: "van", name: "Van", hp: 130, top: 0.90, handle: 190, w: 46, h: 84, col: "#94a3b8" },
];
const rideOf = (p) => RIDES.find((r) => r.id === p.vehicle) || RIDES[0];

/* variasi mobil musuh: ukuran, kecepatan, massa berbeda */
const TRAFFIC = [
    { id: "sedan", w: 42, h: 70, f: [0.55, 0.78], mass: 1.0, wt: 26 },
    { id: "taxi", w: 42, h: 70, f: [0.55, 0.75], mass: 1.0, wt: 12, col: "#fbbf24" },
    { id: "sport", w: 42, h: 64, f: [0.72, 0.92], mass: 0.9, wt: 10 },
    { id: "pickup", w: 44, h: 80, f: [0.50, 0.68], mass: 1.25, wt: 12 },
    { id: "van", w: 46, h: 86, f: [0.48, 0.65], mass: 1.4, wt: 12 },
    { id: "truck", w: 48, h: 112, f: [0.42, 0.58], mass: 1.9, wt: 10 },
    { id: "bus", w: 48, h: 132, f: [0.40, 0.55], mass: 2.3, wt: 8 },
    { id: "police", w: 44, h: 74, f: [0.68, 0.88], mass: 1.1, wt: 6, col: "#e5e7eb" },
];
const TYPE_TOTAL = TRAFFIC.reduce((s, t) => s + t.wt, 0);
function pickType(r, obstacle) {
    let total = 0;
    const weights = TRAFFIC.map((t) => {
        let w = t.wt;
        if (obstacle === "heavy" && t.mass >= 1.4) w *= 1.8;
        if (obstacle === "trucks" && (t.id === "truck" || t.id === "bus")) w *= 2.2;
        if (obstacle === "heavy" && t.mass < 1) w *= 0.8;
        total += w;
        return w;
    });
    let x = r() * total;
    for (let i = 0; i < TRAFFIC.length; i++) { x -= weights[i]; if (x < 0) return TRAFFIC[i]; }
    return TRAFFIC[0];
}
const PALETTE = ["#f87171", "#fb923c", "#fbbf24", "#a3e635", "#34d399", "#22d3ee", "#60a5fa", "#a78bfa", "#f472b6", "#94a3b8"];

/* ================= pembangun SVG ================= */
function playerSvg(ride) {
    const { w, h, col } = ride, x = -w / 2, y = -h / 2;
    return `<rect x="${x - 3}" y="${y + h - 10}" width="${w + 6}" height="6" rx="3" fill="#111827" opacity=".85"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${col}"/>
<rect x="-7" y="${y + 6}" width="5" height="${h - 12}" rx="2.5" fill="#fff" opacity=".8"/>
<rect x="2" y="${y + 6}" width="5" height="${h - 12}" rx="2.5" fill="#fff" opacity=".8"/>
<rect x="${x + 5}" y="${y + 9}" width="${w - 10}" height="12" rx="3" fill="#0b1020" opacity=".65"/>
<rect x="${x + 5}" y="${y + h - 18}" width="${w - 10}" height="9" rx="3" fill="#0b1020" opacity=".5"/>
<rect x="${x + 3}" y="${y + 2}" width="8" height="4" rx="2" fill="#fef3c7"/><rect x="${x + w - 11}" y="${y + 2}" width="8" height="4" rx="2" fill="#fef3c7"/>
<rect x="${x + 3}" y="${y + h - 6}" width="8" height="4" rx="2" fill="#ef4444"/><rect x="${x + w - 11}" y="${y + h - 6}" width="8" height="4" rx="2" fill="#ef4444"/>`;
}

function trafficSvg(t, col) {
    const { w, h } = t, x = -w / 2, y = -h / 2, glass = "#0b1020";
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${col}"/>`;
    if (t.id === "truck") {
        s += `<rect x="${x + 2}" y="${y + 24}" width="${w - 4}" height="${h - 28}" rx="6" fill="#cbd5e1"/>`;
        s += `<rect x="${x + 5}" y="${y + 8}" width="${w - 10}" height="10" rx="3" fill="${glass}" opacity=".6"/>`;
        s += `<rect x="${x + 2}" y="${y + 22}" width="${w - 4}" height="3" fill="#0b1020" opacity=".35"/>`;
    } else if (t.id === "bus") {
        for (let i = 0; i < 5; i++) s += `<rect x="${x + 5}" y="${y + 12 + i * 22}" width="${w - 10}" height="12" rx="3" fill="${glass}" opacity=".5"/>`;
    } else if (t.id === "pickup") {
        s += `<rect x="${x + 5}" y="${y + 10}" width="${w - 10}" height="11" rx="3" fill="${glass}" opacity=".6"/>`;
        s += `<rect x="${x + 4}" y="${y + 30}" width="${w - 8}" height="${h - 38}" rx="4" fill="#0b1020" opacity=".28"/>`;
    } else if (t.id === "van") {
        s += `<rect x="${x + 5}" y="${y + 9}" width="${w - 10}" height="12" rx="3" fill="${glass}" opacity=".6"/>`;
        s += `<rect x="${x + 6}" y="${y + 28}" width="${w - 12}" height="${h - 40}" rx="4" fill="#fff" opacity=".14"/>`;
    } else {
        s += `<rect x="${x + 5}" y="${y + 10}" width="${w - 10}" height="12" rx="3" fill="${glass}" opacity=".6"/>`;
        s += `<rect x="${x + 5}" y="${y + h - 19}" width="${w - 10}" height="9" rx="3" fill="${glass}" opacity=".45"/>`;
        s += `<rect x="-2.5" y="${y + 26}" width="5" height="${Math.max(6, h - 52)}" rx="2.5" fill="#fff" opacity=".18"/>`;
    }
    if (t.id === "taxi") s += `<rect x="-7" y="-4" width="14" height="9" rx="2" fill="#111827"/><rect x="-5" y="-2" width="10" height="5" rx="1" fill="#fde68a"/>`;
    if (t.id === "police") s += `<rect x="${x}" y="${y + h * 0.55}" width="${w}" height="9" fill="#111827" opacity=".8"/><rect x="-10" y="${y + 24}" width="20" height="7" rx="2" fill="#111827"/><rect x="-8" y="${y + 25.5}" width="7" height="4" rx="1" fill="#ef4444"/><rect x="1" y="${y + 25.5}" width="7" height="4" rx="1" fill="#3b82f6"/>`;
    s += `<rect x="${x + 3}" y="${y + 2}" width="8" height="4" rx="2" fill="#fef9c3"/><rect x="${x + w - 11}" y="${y + 2}" width="8" height="4" rx="2" fill="#fef9c3"/>`;
    s += `<rect x="${x + 3}" y="${y + h - 6}" width="8" height="4" rx="2" fill="#ef4444"/><rect x="${x + w - 11}" y="${y + h - 6}" width="8" height="4" rx="2" fill="#ef4444"/>`;
    return s;
}

function scenerySvg(twoWay) {
    let s = `<rect x="0" y="0" width="480" height="640" fill="#0d1322"/>`;
    s += `<rect x="60" y="0" width="360" height="640" fill="#1f2937"/>`;
    s += `<rect x="64" y="0" width="3" height="640" fill="#cbd5e1" opacity=".5"/>`;
    s += `<rect x="413" y="0" width="3" height="640" fill="#cbd5e1" opacity=".5"/>`;
    if (twoWay) {
        s += `<rect x="236" y="0" width="3" height="640" fill="#f59e0b" opacity=".55"/>`;
        s += `<rect x="242" y="0" width="3" height="640" fill="#f59e0b" opacity=".55"/>`;
    }
    return s;
}
function dashesSvg(twoWay) {
    let s = "";
    (twoWay ? [150, 330] : [150, 240, 330]).forEach((x) => {
        for (let y = -80; y < 640; y += 80)
            s += `<rect x="${x - 2}" y="${y}" width="4" height="34" rx="2" fill="#94a3b8" opacity=".3"/>`;
    });
    return s;
}
function postsSvg() {
    let s = "";
    for (let y = -160; y < 640; y += 160)
        [30, 444].forEach((x) => {
            s += `<rect x="${x}" y="${y}" width="6" height="16" rx="2" fill="#334155"/>`;
            s += `<rect x="${x}" y="${y}" width="6" height="5" rx="1.5" fill="#f59e0b" opacity=".8"/>`;
        });
    return s;
}
function finishSvg() {
    let s = "";
    for (let row = 0; row < 2; row++)
        for (let i = 0; i < 18; i++)
            s += `<rect x="${60 + i * 20}" y="${row * 10 - 10}" width="20" height="10" fill="${(i + row) % 2 ? "#111827" : "#e5e7eb"}"/>`;
    return s;
}

/* ============================ mount ============================ */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"lane-rush"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const canCheat = !online; /* cheat hanya offline (solo / vs bot) */
    let roomData = room?.room || null;
    let state = null;

    const unsubs = [];
    let gens = [null, null];        /* generator baris per track (host/lokal saja) */
    let botCd = [0, 0];
    let raf = 0, last = 0, lastPub = 0, goT = 0;
    let paused = false, cheatOpen = false, helpOpen = true; /* "How to play" muncul lebih dulu setiap kali masuk game */
    let pausedAt = 0, clockShift = 0; /* penanda waktu digeser saat resume dari jeda */
    const cheats = { god: false, ghost: false, slow: false, auto: false };
    const fx = [
        { shake: 0, flash: 0, prevHp: null },
        { shake: 0, flash: 0, prevHp: null },
    ];
    const held = { up: false, down: false };
    let lastThr = 0;
    const padTimers = {};
    let refs = [], carEls = [], builtKey = "";
    let best = null;
    try { best = Number(localStorage.getItem(META.bestKey)) || null; } catch (e) { }
    const clockNow = () => performance.now() - clockShift;

    /* ---------------- UI (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "lr",
      category: context.category || META.category,
      hud: { hiddenChips: ["lap", "time", "pos", "pen"] },
      info: [
        { raw: '<span class="gui-chip">LEVEL <b data-levelchip>1</b></span>' },
        { raw: '<span class="gui-chip">STATUS <b data-status>Siap</b></span>' },
        { raw: '<span class="gui-chip">WAKTU <b data-time>0.0</b>s</span>' },
        { raw: '<span class="gui-chip">TARGET <b data-target>–</b>s</span>' },
        { raw: '<span class="gui-chip low" data-bestchip hidden>TB <b data-best>–</b>s</span>' },
        { raw: '<span class="gui-chip" data-mode>Solo</span>' },
        { raw: '<span class="gui-chip">JARAK <b data-hud-dist>0</b>m</span>' },
        { raw: '<span class="gui-chip">HP <span class="lr-bar"><i data-hud-hp></i></span></span>' },
        { raw: '<span class="gui-chip low" data-hud="first">FIRST —</span>' },
      ],
      controls: [
        { icon: "arrowLeft", attrs: ' data-steer="-1" aria-label="Lajur kiri" title="Lajur kiri (A / ←)"' },
        { icon: "arrowRight", attrs: ' data-steer="1" aria-label="Lajur kanan" title="Lajur kanan (D / →)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "lr-svg", "data-svg": "", viewBox: "0 0 480 640", preserveAspectRatio: "xMidYMid meet", "aria-hidden": "true" }, board);
          mk("div", { class: "lr-go", "data-go": "", hidden: "" }, board);
          return { svg };
        },
      },
      overlays: {
        setup: {
          title: "Lane Rush Campaign",
          wide: true,
          body: '<div data-levelrow>' +
                '<div class="lr-label">Level</div>' +
                '<div class="lr-level-row">' +
                '<button type="button" data-level-nav="-1" aria-label="Level sebelumnya">‹</button>' +
                '<div class="lr-level-card"><b data-levelname>Level 1</b><small data-levelmeta>Target —</small></div>' +
                '<button type="button" data-level-nav="1" aria-label="Level berikutnya">›</button>' +
                '</div></div>' +
                '<div data-moderow>' +
                '<div class="lr-label">Mode</div>' +
                '<div class="lr-seg">' +
                '<button type="button" data-seg data-set="mode" data-val="solo">Solo</button>' +
                '<button type="button" data-seg data-set="mode" data-val="bot">vs Bot</button></div></div>' +
                '<div><div class="lr-label">Lalu lintas (kurasi level)</div><div class="lr-seg">' +
                '<button type="button" data-seg data-set="traffic" data-val="1" disabled>Searah</button>' +
                '<button type="button" data-seg data-set="traffic" data-val="2" disabled>2 Arah</button></div></div>' +
                '<div><div class="lr-label">Kendaraan</div><div class="lr-rides">' +
                RIDES.map((r) => {
                  const spd = Math.round(((r.top - 0.85) / 0.3) * 100);
                  const arm = Math.round((r.hp / 150) * 100);
                  const agl = Math.round(((200 - r.handle) / 100) * 100);
                  return `<button type="button" class="lr-ride" data-ride="${r.id}">` +
                    `<svg viewBox="-26 -46 52 92" aria-hidden="true">${playerSvg(r)}</svg>` +
                    `<span class="lr-ride-name">${r.name}</span>` +
                    `<span class="lr-stat"><i style="width:${spd}%;background:#6366f1"></i></span>` +
                    `<span class="lr-stat"><i style="width:${arm}%;background:#34d399"></i></span>` +
                    `<span class="lr-stat"><i style="width:${agl}%;background:#f59e0b"></i></span>` +
                    `</button>`;
                }).join("") +
                '</div></div>' +
                '<p class="lr-sub" data-opp hidden></p>' +
                '<div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="start" data-startbtn><span class="gui-btn-label">Mulai</span></button></div>',
        },
        count: {
          title: "Countdown",
          body: '<div class="lr-count" data-count>3</div><div class="lr-label lr-first" data-first></div>',
        },
        done: {
          title: '<span data-title>Selesai</span>',
          body: '<p class="lr-sub" data-reason></p><p class="lr-sub" data-waitnote hidden>Menunggu host untuk rematch…</p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions">' +
                    '<button class="gui-btn gui-primary" type="button" data-act="again" data-againbtn><span class="gui-btn-label">Main lagi</span></button>' +
                    '<button class="gui-btn ghost" type="button" data-act="tosetup" data-setupbtn><span class="gui-btn-label">Kendaraan</span></button>' +
                    '</div></div>',
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheat: {
          title: "Cheat",
          closeLabel: "Tutup", closeAction: "cheat-close",
          toggles: [["god", "Kebal"], ["ghost", "Tembus mobil"], ["slow", "Traffic lambat"], ["auto", "Auto-pilot"]]
            .map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [["repair", "Repair"], ["jump", "+250 m"], ["win", "Finis"]]
            .map(([value, label]) => ({ key: "cheat-act", value, label })),
        },
        help: {
          title: "Cara bermain",
          closeLabel: "Tutup", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">A</span>/<span class="gui-kbd">←</span> dan <span class="gui-kbd">D</span>/<span class="gui-kbd">→</span> — pindah lajur',
              '<span class="gui-kbd">W</span>/<span class="gui-kbd">↑</span> gas, <span class="gui-kbd">S</span>/<span class="gui-kbd">↓</span> rem; klik papan juga mengarahkan setir',
              '<span class="gui-kbd">Spasi</span> mulai / main lagi · <span class="gui-kbd">H</span> bantuan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">R</span> ulang',
            ] },
            { title: "Mobile", items: [
              "Tombol panah di bawah papan untuk pindah lajur, gas dan rem.",
              "Ketuk papan untuk mengarahkan mobil ke lajur yang disentuh",
            ] },
            { title: "Aturan", items: [
              "Campaign 100 level handcrafted: selesaikan jarak, kejar target waktu, lalu lanjut endless dari level 101+.",
              "Setiap baris dijamin punya minimal satu lajur aman, tetapi lajur aman bisa bergeser.",
              "Tabrakan memantulkan mobil dan mengurangi HP — bukan langsung kalah.",
              "Mode vs Bot atau vs Pemain: yang lebih dulu finis menang; leak coin toss menentukan start.",
              "Terbaik (TB) hanya dicatat di mode Solo dan tampil di layar hasil.",
            ] },
          ],
          primary: "Mengerti", primaryAction: "help-close",
        },
      },
      pad: { dpad: true },
    });

    /* UI-kit aliases: aksi HUD & pad memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const padAlias = { u: "up", d: "down", l: "left", r: "right" };
    root.querySelectorAll("[data-pad]").forEach((b) => { b.dataset.pad = padAlias[b.dataset.pad] || b.dataset.pad; });
    const hudElAlias = { cheats: "cheatbtn", pause: "pausebtn", restart: "restartbtn" };
    root.querySelectorAll("[data-gui-hud] [data-ui-action]").forEach((b) => {
      const alias = hudElAlias[b.dataset.uiAction];
      if (alias) b.dataset.el = alias;
    });


    const $ = (s) => root.querySelector(s);
    const svgEl = $("[data-svg]");
    const levelChipEl = $("[data-levelchip]");
    const statusEl = $("[data-status]");
    const timeEl = $("[data-time]");
    const targetEl = $("[data-target]");
    const bestChip = $("[data-bestchip]");
    const bestEl = $("[data-best]");
    const modeEl = $("[data-mode]");
    const hudDistEl = $("[data-hud-dist]");
    const hudHpEl = $("[data-hud-hp]");
    const hudFirstEl = $('[data-hud="first"]');
    const cheatBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const restartBtn = $("[data-restart]");
    const ovSetup = $('[data-ov="setup"]');
    const ovCount = $('[data-ov="count"]');
    const ovDone = $('[data-ov="done"]');
    const ovPause = $('[data-ov="pause"]');
    const ovCheat = $('[data-ov="cheat"]');
    const ovHelp = $('[data-ov="help"]');
    const countEl = $("[data-count]");
    const firstEl = $("[data-first]");
    const goEl = $("[data-go]");
    const titleEl = $("[data-title]");
    const reasonEl = $("[data-reason]");
    const againBtn = $("[data-againbtn]");
    const setupBtn = $("[data-setupbtn]");
    const waitNote = $("[data-waitnote]");
    const startBtn = $("[data-startbtn]");
    const modeRow = $("[data-moderow]");
    const oppEl = $("[data-opp]");
    const levelNameEl = $("[data-levelname]");
    const levelMetaEl = $("[data-levelmeta]");
    const padEls = {
        left: $('[data-pad="left"]'), right: $('[data-pad="right"]'),
        up: $('[data-pad="up"]'), down: $('[data-pad="down"]'),
    };

    /* ---------------- state (serializable utk Firebase) ---------------- */
    let campaignProgress = loadCampaignProgress();
    saveCampaignProgress(campaignProgress);

    function applyLevelToState(s, levelNum) {
        const n = Math.max(1, levelNum | 0);
        const def = getLevelDef(n);
        s.levelNum = n;
        s.levelName = def.name;
        s.dist = def.dist || DEFAULT_DIST;
        s.targetTime = def.targetTime || 0;
        s.twoWay = !!def.twoWay;
        s.seed = def.seed >>> 0;
        s.density = def.density || 1;
        s.speedMod = def.speedMod || 1;
        s.weather = def.weather || "clear";
        s.obstacle = def.obstacle || "normal";
        s.levelOpp = def.opp || "none";
        s.endless = !!def.endless || n > CAMPAIGN_LEVELS;
        // For local modes, level suggests opponent; preserve solo/bot toggle by keeping duel choice unless online.
        if (!online) {
            if (s.duel) s.bot = true;
            else s.bot = false;
        }
        return def;
    }

    function freshState(prev) {
        const duel = online ? true : Boolean(prev?.duel);
        const levelNum = Math.max(1, (prev?.levelNum | 0) || campaignProgress.unlocked || 1);
        const players = [];
        for (let i = 0; i < (duel ? 2 : 1); i++) {
            const veh = prev?.players?.[i]?.vehicle ?? (!online && i === 0 ? RIDES[0].id : null);
            players.push({
                vehicle: veh, input: { lane: 1, thr: 0 },
                d: 0, v: 0, thr: 1, lane: 1, xf: laneX(1), lt: 9999,
                x: laneX(1), py: BASE_CY, ang: 0, kx: 0, kvx: 0, sv: 0,
                hp: 100, maxHp: 100, inv: 0, slow: 0,
                wreck: false, wreckT: 0, finished: false, finishT: 0, unlockAt: 0,
            });
        }
        const s = {
            phase: "setup", seed: (Math.random() * 1e9) >>> 0,
            duel, twoWay: false, bot: duel && !online,
            sides: duel ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0], /* posisi track diacak */
            first: Math.random() < 0.5 ? 0 : 1,                          /* siapa start duluan diacak */
            stag: 400 + Math.floor(Math.random() * 500),
            cd: 0, t: 0, winner: null, players, cars: [[], []],
            levelNum, dist: DEFAULT_DIST, targetTime: 0, density: 1, speedMod: 1,
            weather: "clear", obstacle: "normal", levelName: "", levelOpp: "none", endless: false,
        };
        applyLevelToState(s, levelNum);
        return s;
    }

    function makeGen(seed, startLane) {
        return { rng: mulberry32(seed), nextD: 70, path: startLane, id: 1 };
    }

    function startRace(levelNum) {
        const s = state;
        if (levelNum != null) applyLevelToState(s, levelNum);
        else applyLevelToState(s, s.levelNum || 1);
        const def = getLevelDef(s.levelNum);
        if (!s.players[0].vehicle) s.players[0].vehicle = RIDES[0].id;
        if (s.duel && !s.players[1]) {
            s.players.push({
                vehicle: null, input: { lane: 1, thr: 0 },
                d: 0, v: 0, thr: 1, lane: 1, xf: laneX(1), lt: 9999,
                x: laneX(1), py: BASE_CY, ang: 0, kx: 0, kvx: 0, sv: 0,
                hp: 100, maxHp: 100, inv: 0, slow: 0,
                wreck: false, wreckT: 0, finished: false, finishT: 0, unlockAt: 0,
            });
        }
        if (s.duel && !s.players[1].vehicle)
            s.players[1].vehicle = s.bot ? RIDES[((s.levelNum || 1) + 2) % RIDES.length].id : RIDES[0].id;
        const rng = mulberry32(((def.seed >>> 0) ^ ((s.levelNum * 2654435761) >>> 0)) >>> 0);
        s.seed = def.seed >>> 0;
        s.sides = s.duel ? (rng() < 0.5 ? [0, 1] : [1, 0]) : [0];
        s.first = rng() < 0.5 ? 0 : 1;
        s.stag = 400 + Math.floor(rng() * 500);
        s.phase = "countdown"; s.cd = 3.0; s.t = 0; s.winner = null; s.cars = [[], []];
        const sl = s.twoWay ? 2 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2);
        s.players.forEach((p, i) => {
            const r = rideOf(p);
            Object.assign(p, {
                d: s.duel && i === s.first ? 6 : 0, v: 0, thr: 1,
                lane: sl, xf: laneX(sl), lt: 9999, x: laneX(sl), py: BASE_CY, ang: 0,
                kx: 0, kvx: 0, sv: 0, hp: r.hp, maxHp: r.hp, inv: 0, slow: 0,
                wreck: false, wreckT: 0, finished: false, finishT: 0,
                unlockAt: s.duel ? (i === s.first ? 0 : s.stag) : 0,
            });
            p.input = { lane: sl, thr: 0 };
        });
        /* seed sama untuk kedua track -> pola traffic identik, duel adil */
        gens = [makeGen(s.seed, sl), s.duel ? makeGen(s.seed, sl) : null];
        botCd = [0, 0]; goT = 0; paused = false;
        held.up = held.down = false; lastThr = 0;
        fx.forEach((f) => { f.shake = 0; f.flash = 0; f.prevHp = null; });
        buildBoard();
    }

    /* ---------------- generator baris: DIJAMIN ada jalur lolos ---------------- */
    function spawnRows(g, p, i) {
        const s = state;
        const dist = s.dist || DEFAULT_DIST;
        while (g.nextD - p.d < SPAWN_AHEAD && g.nextD < dist - 20) {
            const prog = g.nextD / dist, r = g.rng;
            const roll = r();
            const step = roll < 0.3 ? -1 : roll < 0.6 ? 0 : 1;
            g.path = clamp(g.path + step, s.twoWay ? 2 : 0, LANES - 1); /* jalur aman geser maks 1 */
            const dens = clamp(s.density || 1, 0.7, 1.7);
            const maxCars = s.twoWay ? 2 : prog < 0.25 ? 1 : prog < 0.65 ? 2 : 3; /* tak pernah 4 */
            const n = Math.min(1 + Math.floor(r() * maxCars * (0.85 + dens * 0.2)), maxCars);
            const others = [0, 1, 2, 3].filter((l) => l !== g.path);
            for (let k = others.length - 1; k > 0; k--) {
                const j = Math.floor(r() * (k + 1));
                [others[k], others[j]] = [others[j], others[k]];
            }
            let lanes = others.slice(0, n);
            if (s.twoWay) {
                const on = lanes.filter((l) => l < 2);
                if (on.length > 1) lanes = lanes.filter((l) => l >= 2).concat(on.slice(0, 1));
            }
            for (const l of lanes) {
                const t = pickType(r, s.obstacle);
                s.cars[i].push({
                    id: g.id++, lane: l, d: g.nextD + (r() * 6 - 3),
                    f: t.f[0] + r() * (t.f[1] - t.f[0]),
                    t: TRAFFIC.indexOf(t), dir: s.twoWay && l < 2 ? -1 : 1,
                    col: t.col || PALETTE[Math.floor(r() * PALETTE.length)],
                    v: 0, hx: 0, hit: null,
                });
            }
            g.nextD += rowSpacing(g.nextD, dist) * (s.twoWay ? 1.2 : 1) / dens;
        }
    }

    /* ---------------- simulasi ---------------- */
    function setLane(i, l) {
        const p = state.players[i];
        l = clamp(l, 0, LANES - 1);
        p.input.lane = l;
        if (l === p.lane) return;
        p.xf = p.x - p.kx; p.lane = l; p.lt = 0;
    }

    function stepTraffic(i, dt, spd) {
        const arr = state.cars[i];
        const buckets = Array.from({ length: 8 }, () => []);
        for (const c of arr) if (!c.hit) buckets[c.lane * 2 + (c.dir > 0 ? 1 : 0)].push(c);
        for (let b = 0; b < 8; b++) {
            const q = buckets[b], dir = b % 2 ? 1 : -1;
            q.sort((a, c) => (dir > 0 ? c.d - a.d : a.d - c.d));
            for (let j = 0; j < q.length; j++) {
                const c = q[j];
                let v = c.f * spd * dir;
                if (j > 0) {
                    const a = q[j - 1];
                    const minGap = (TRAFFIC[a.t].h + TRAFFIC[c.t].h) / (2 * PX_PER_M) + 3;
                    if (Math.abs(a.d - c.d) < minGap) v = dir > 0 ? Math.min(v, a.v) : Math.max(v, a.v);
                }
                c.v = v; c.d += (v / PX_PER_M) * dt;
            }
        }
        for (const c of arr) {
            if (!c.hit) continue;
            c.hit.t += dt;
            c.hit.vx *= Math.pow(0.05, dt);
            c.hx = clamp((c.hx || 0) + c.hit.vx * dt, -70, 70);
            c.v *= Math.pow(0.2, dt);
            c.d += (c.v / PX_PER_M) * dt;
        }
    }

    function trafficRect(c, p) {
        const t = TRAFFIC[c.t];
        const cy = BASE_CY - (c.d - p.d) * PX_PER_M;
        const cx = laneX(c.lane) + (c.hx || 0);
        return { x: cx - t.w / 2 + 3, y: cy - t.h / 2 + 3, w: t.w - 6, h: t.h - 6 };
    }

    /* fisika tabrakan: impulse + spin + damage durabilitas (bukan instant crash) */
    function hitCar(i, p, c) {
        const t = TRAFFIC[c.t];
        const rel = Math.abs(p.v - c.v / PX_PER_M);
        const god = canCheat && cheats.god && i === playerIndex;
        const dmg = god ? 0 : clamp(Math.round(rel * t.mass * 1.2), 6, 45);
        p.hp = Math.max(0, p.hp - dmg);
        const sign = p.x >= laneX(c.lane) ? 1 : -1;
        p.kvx += sign * clamp(80 + rel * 6, 80, 280);
        p.sv += sign * clamp(120 + rel * 8, 120, 520);
        p.slow = 650; p.inv = 850;
        c.hit = { t: 0, vx: -sign * clamp(60 + rel * 4, 60, 240), vr: sign * (160 + rel * 6) };
        c.v *= 0.35;
        fx[i].shake = Math.min(16, 5 + rel * 0.35);
        fx[i].flash = 1;
        if (p.hp <= 0) { p.wreck = true; p.wreckT = 0.95; p.sv = sign * 560; fx[i].shake = 18; }
    }

    /* AI bot / auto-pilot: cari lajur dengan time-to-collision terbesar */
    function botThink(i, dt, perfect) {
        botCd[i] -= dt;
        if (botCd[i] > 0) return;
        botCd[i] = perfect ? 0.09 : 0.16 + Math.random() * 0.14;
        const s = state, p = s.players[i];
        const threat = (lane) => {
            let m = 1e9;
            for (const c of s.cars[i]) {
                if (c.hit || c.lane !== lane) continue;
                const gap = c.d - p.d;
                if (gap < -4) continue;
                const closing = c.dir < 0 ? p.v + Math.abs(c.v) / PX_PER_M : Math.max(0.1, p.v - c.v / PX_PER_M);
                const ttc = gap / closing;
                m = Math.min(m, c.dir < 0 ? ttc * 0.5 : ttc);
            }
            return m;
        };
        const cur = threat(p.lane);
        if (cur < 2.2 && (perfect || Math.random() > 0.07)) {
            let bl = p.lane, bs = cur;
            for (const l of [p.lane - 1, p.lane + 1]) {
                if (l < 0 || l > 3) continue;
                if (s.twoWay && l < 2 && !perfect) continue;
                const sc = threat(l);
                if (sc > bs + 0.4) { bs = sc; bl = l; }
            }
            if (bl !== p.lane) setLane(i, bl);
        }
        p.input.thr = cur > 3.5 ? 1 : cur < 1.1 ? -1 : 0;
    }

    function idleStep(p, dt) {
        const ride = rideOf(p);
        p.lt += dt * 1000;
        const k = Math.min(1, p.lt / ride.handle), e = 1 - Math.pow(1 - k, 3);
        p.x = clamp(p.xf + (laneX(p.lane) - p.xf) * e, ROAD_X + ride.w / 2 + 2, ROAD_X + 360 - ride.w / 2 - 2);
        p.py = BASE_CY; p.ang = 0; p.v = 0;
    }

    function stepTrack(i, dt) {
        const s = state, p = s.players[i], ride = rideOf(p);
        p.inv = Math.max(0, p.inv - dt * 1000);
        p.slow = Math.max(0, p.slow - dt * 1000);
        if (p.finished) { p.v *= Math.pow(0.1, dt); p.d += p.v * dt; return; }
        if (p.wreck) {
            p.wreckT = Math.max(0, p.wreckT - dt);
            p.v *= Math.pow(0.05, dt); p.d += p.v * dt;
            p.ang += p.sv * dt; p.sv *= Math.pow(0.3, dt);
            return;
        }
        if (s.bot && i === 1) botThink(i, dt, false);
        else if (canCheat && cheats.auto && i === playerIndex) botThink(i, dt, true);
        const locked = s.t < p.unlockAt; /* stagger: yang kalah coin-toss start belakangan */
        const tgt = 1 + 0.32 * p.input.thr; /* gas / rem -> maju / mundur */
        p.thr += (tgt - p.thr) * Math.min(1, dt * 3.5);
        const dist = s.dist || DEFAULT_DIST;
        const speedMod = s.speedMod || 1;
        let spd = speedAt(p.d, dist) * ride.top * p.thr * speedMod * (p.slow > 0 ? 0.55 : 1);
        if (locked) spd = 0;
        p.v = spd / PX_PER_M;
        p.d += p.v * dt;
        p.lt += dt * 1000;
        const k = Math.min(1, p.lt / ride.handle), e = 1 - Math.pow(1 - k, 3);
        p.kvx += (-p.kx * 26 - p.kvx * 7) * dt; /* spring knockback */
        p.kx += p.kvx * dt;
        const baseX = p.xf + (laneX(p.lane) - p.xf) * e;
        p.x = clamp(baseX + p.kx, ROAD_X + ride.w / 2 + 2, ROAD_X + 360 - ride.w / 2 - 2);
        p.py = clamp(BASE_CY - (p.thr - 1) * 130, 470, 594);
        const tilt = clamp((laneX(p.lane) - baseX) * 0.12, -14, 14);
        p.sv += (-(p.ang - tilt) * 30 - p.sv * 6) * dt;
        p.ang += p.sv * dt;
        spawnRows(gens[i], p, i);
        const trafficSpd = speedAt(p.d, dist) * speedMod * (canCheat && cheats.slow && i === playerIndex ? 0.45 : 1);
        stepTraffic(i, dt, trafficSpd);
        if (p.inv <= 0 && !(canCheat && cheats.ghost && i === playerIndex)) {
            const pr = { x: p.x - ride.w / 2 + 3, y: p.py - ride.h / 2 + 3, w: ride.w - 6, h: ride.h - 6 };
            for (const c of s.cars[i]) {
                if (c.hit) continue;
                if (overlap(pr, trafficRect(c, p))) { hitCar(i, p, c); break; }
            }
        }
        const dEff = p.d + (BASE_CY - p.py) / PX_PER_M;
        if (dEff >= dist) { p.finished = true; p.finishT = s.t; p.d = dist; }
        s.cars[i] = s.cars[i].filter((c) => {
            if (c.hit) return c.hit.t < 1.1;
            return c.dir > 0 ? p.d - c.d < DROP_BEHIND : c.d > p.d - 30;
        });
    }

    function done(w) {
        const s = state;
        s.phase = "done"; s.winner = w;
        const p = s.players[playerIndex] || s.players[0];
        const won = s.duel ? w === playerIndex : w === 0;
        if (won && !online) {
            const t = (p.finishT || s.t) / 1000;
            const ln = s.levelNum || 1;
            const prev = campaignProgress.bestTimes[String(ln)];
            if (prev == null || t < prev) campaignProgress.bestTimes[String(ln)] = Math.round(t * 10) / 10;
            if (ln >= campaignProgress.unlocked) campaignProgress.unlocked = ln + 1;
            saveCampaignProgress(campaignProgress);
        }
        if (!s.duel && w === 0) {
            const t = s.players[0].finishT / 1000;
            if (best == null || t < best) {
                best = t;
                try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { }
            }
        }
        if (online && room.isHost) pushState();
        render();
    }

    function checkEnd() {
        const s = state;
        if (s.phase !== "race") return;
        if (!s.duel) {
            const p = s.players[0];
            if (p.finished) done(0);
            else if (p.wreck && p.wreckT <= 0) done(-1);
            return;
        }
        const [a, b] = s.players;
        if (a.finished || b.finished) {
            if (a.finished && b.finished) done(a.finishT <= b.finishT ? 0 : 1);
            else done(a.finished ? 0 : 1);
        } else if ((a.wreck && a.wreckT <= 0) || (b.wreck && b.wreckT <= 0)) {
            done(a.wreck && b.wreck ? -1 : a.wreck ? 1 : 0);
        }
    }

    /* ---------------- papan SVG ---------------- */
    function boardKey(s) {
        return `${s.duel}|${s.twoWay}|${s.seed}|${s.players.map((p) => p.vehicle).join(",")}`;
    }
    function ensureBoard() {
        if (state && boardKey(state) !== builtKey) buildBoard();
    }
    function trackHtml(i) {
        const ride = rideOf(state.players[i]);
        return `<g data-track="${i}">
<g data-world>
${scenerySvg(state.twoWay)}
<g data-posts>${postsSvg()}</g>
<g data-lines>${dashesSvg(state.twoWay)}</g>
<g data-finish visibility="hidden">${finishSvg()}</g>
<g data-cars></g>
<g data-player>${playerSvg(ride)}</g>
</g>
<rect data-flash x="0" y="0" width="480" height="640" fill="#ef4444" opacity="0" pointer-events="none"/>
<rect x="0" y="0" width="480" height="46" fill="#0b0f1a" opacity=".85"/>
<text data-name x="12" y="19" font-size="12" font-weight="700" fill="#e5e7eb"></text>
<text data-ride x="12" y="35" font-size="10" fill="#64748b"></text>
<rect x="170" y="14" width="120" height="8" rx="4" fill="#1e293b"/>
<rect data-hp x="170" y="14" width="120" height="8" rx="4" fill="#34d399"/>
<text data-dist x="468" y="20" text-anchor="end" font-size="13" font-weight="700" fill="#e5e7eb"></text>
<text data-spd x="468" y="36" text-anchor="end" font-size="10" fill="#94a3b8"></text>
</g>`;
    }
    function buildBoard() {
        const s = state, n = s.duel ? 2 : 1;
        svgEl.setAttribute("viewBox", `0 0 ${n * TRACK_W} ${BOARD_H}`);
        if (ui.board) {
            ui.board.dataset.tracks = String(n);
            ui.board.style.aspectRatio = n === 2 ? "960 / 640" : "480 / 640";
        }
        let html = "";
        for (let i = 0; i < n; i++) html += trackHtml(i);
        if (n === 2) html += `<rect x="478" y="0" width="4" height="640" fill="#1e293b"/>`;
        svgEl.innerHTML = html;
        refs = []; carEls = [];
        for (let i = 0; i < n; i++) {
            const g = svgEl.querySelector(`[data-track="${i}"]`);
            refs.push({
                g, world: g.querySelector("[data-world]"),
                posts: g.querySelector("[data-posts]"), lines: g.querySelector("[data-lines]"),
                finish: g.querySelector("[data-finish]"), cars: g.querySelector("[data-cars]"),
                player: g.querySelector("[data-player]"), flash: g.querySelector("[data-flash]"),
                name: g.querySelector("[data-name]"), ride: g.querySelector("[data-ride]"),
                hp: g.querySelector("[data-hp]"), dist: g.querySelector("[data-dist]"),
                spd: g.querySelector("[data-spd]"),
            });
            carEls.push(new Map());
        }
        builtKey = boardKey(s);
    }

    function syncCars(i) {
        const p = state.players[i], list = state.cars[i], map = carEls[i];
        const seen = new Set();
        for (const c of list) {
            seen.add(c.id);
            let g = map.get(c.id);
            if (!g) {
                g = document.createElementNS(SVGNS, "g");
                g.innerHTML = trafficSvg(TRAFFIC[c.t], c.col);
                refs[i].cars.appendChild(g);
                map.set(c.id, g);
            }
            const cy = BASE_CY - (c.d - p.d) * PX_PER_M;
            const cx = laneX(c.lane) + (c.hx || 0);
            let rot = c.dir < 0 ? 180 : 0, op = 1;
            if (c.hit) {
                rot += clamp(c.hit.vr * c.hit.t * 0.4, -200, 200);
                op = Math.max(0, 1 - Math.max(0, c.hit.t - 0.5) / 0.6);
            }
            g.setAttribute("transform", `translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${rot.toFixed(1)})`);
            g.setAttribute("opacity", op.toFixed(2));
        }
        for (const [id, g] of map) if (!seen.has(id)) { g.remove(); map.delete(id); }
    }

    function nameOf(i) {
        if (!online) return i === playerIndex ? (playerName || "Kamu") : "Bot";
        const rp = roomData?.players;
        let n = null;
        if (Array.isArray(rp)) n = rp[i]?.name;
        else if (rp && typeof rp === "object") n = Object.values(rp)[i]?.name;
        return n || (i === playerIndex ? (playerName || "Kamu") : i === 0 ? "Host" : "Guest");
    }

    /* ---------------- kontrol UI: jeda & bantuan ---------------- */
    function setPaused(on) {
        if (!state || online || state.phase === "setup" || state.phase === "done") return;
        const next = Boolean(on);
        if (next === paused) return;
        if (next) pausedAt = performance.now();
        else if (pausedAt) {
            /* geser penanda berbasis performance.now() agar tidak loncat saat lanjut */
            clockShift += performance.now() - pausedAt;
            pausedAt = 0;
        }
        paused = next;
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }

    /* ---------------- render ---------------- */
    function render() {
        if (!state) {
            statusEl.textContent = "Menghubungkan…";
            ovSetup.hidden = true;
            ovCount.hidden = true;
            ovDone.hidden = true;
            ovPause.hidden = true;
            ovCheat.hidden = true;
            ovHelp.hidden = !helpOpen;
            return;
        }
        const s = state;
        ensureBoard();
        statusEl.textContent = paused ? "Jeda"
            : s.phase === "setup" ? "Siap"
                : s.phase === "countdown" ? "Bersedia"
                    : s.phase === "race" ? "Balapan" : "Selesai";
        if (levelChipEl) levelChipEl.textContent = s.endless ? `E${s.levelNum - CAMPAIGN_LEVELS}` : `${s.levelNum}/${CAMPAIGN_LEVELS}`;
        timeEl.textContent = (s.t / 1000).toFixed(1);
        if (targetEl) targetEl.textContent = s.targetTime ? s.targetTime.toFixed(1) : "–";
        modeEl.textContent = (online ? "vs Pemain" : s.duel ? "vs Bot" : "Solo") + (s.twoWay ? " • 2 arah" : "") + ` • ${s.weather || "clear"}`;
        const lvlBest = campaignProgress.bestTimes[String(s.levelNum || 1)];
        bestChip.hidden = !(lvlBest != null);
        if (lvlBest != null) bestEl.textContent = Number(lvlBest).toFixed(1);
        const me = s.players[playerIndex] || s.players[0];
        hudDistEl.textContent = Math.floor(Math.min(s.dist || DEFAULT_DIST, me.d));
        const frac = clamp(me.hp / me.maxHp, 0, 1);
        hudHpEl.style.width = Math.round(frac * 100) + "%";
        hudHpEl.style.background = frac > 0.5 ? "#34d399" : frac > 0.25 ? "#fbbf24" : "#ef4444";
        hudFirstEl.textContent = s.duel
            ? "FIRST " + (s.first === playerIndex ? "Kamu" : nameOf(1 - playerIndex).slice(0, 10))
            : "FIRST —";
        const activeCheats = Object.values(cheats).filter(Boolean).length;
        cheatBtn.hidden = !canCheat;
        cheatBtn.classList.toggle("on", activeCheats > 0);
        const cheatLabel = cheatBtn.querySelector(".gui-btn-label");
        if (cheatLabel) cheatLabel.textContent = activeCheats ? `Cheat ${activeCheats}` : "Cheat";
        pauseBtn.hidden = online;
        pauseBtn.disabled = s.phase === "setup" || s.phase === "done";
        restartBtn.hidden = online && !room.isHost;
        restartBtn.disabled = s.phase === "setup";
        const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = paused ? "Lanjut" : "Jeda";
        pauseBtn.setAttribute("aria-label", paused ? "Lanjut" : "Jeda");
        pauseBtn.title = (paused ? "Lanjut" : "Jeda") + " (P)";
        const uiLock = helpOpen || cheatOpen;
        ovSetup.hidden = uiLock || s.phase !== "setup";
        ovCount.hidden = uiLock || s.phase !== "countdown";
        ovDone.hidden = uiLock || s.phase !== "done";
        ovPause.hidden = uiLock || !paused;
        ovCheat.hidden = helpOpen || !(cheatOpen && canCheat);
        ovHelp.hidden = !helpOpen;
        goEl.hidden = goT <= 0 || uiLock;
        if (goT > 0) goEl.style.opacity = String(Math.min(1, goT / 0.4));
        if (s.phase === "countdown") {
            countEl.textContent = String(Math.max(1, Math.ceil(s.cd)));
            firstEl.textContent = s.duel
                ? (s.first === playerIndex ? "Kamu start duluan" : nameOf(1 - playerIndex) + " start duluan")
                : "";
        }
        if (s.phase === "setup") renderSetup();
        if (s.phase === "done") renderDone();
        for (let i = 0; i < s.players.length; i++) renderTrack(i);
        padEls.up.classList.toggle("on", held.up);
        padEls.down.classList.toggle("on", held.down);
    }

    function renderSetup() {
        const s = state, me = s.players[playerIndex];
        if (levelNameEl) levelNameEl.textContent = s.endless ? `Endless ${s.levelNum}` : `Level ${s.levelNum}: ${s.levelName}`;
        if (levelMetaEl) {
            const lb = campaignProgress.bestTimes[String(s.levelNum || 1)];
            const bestTxt = lb != null ? ` • TB ${Number(lb).toFixed(1)}s` : "";
            levelMetaEl.textContent = `${s.dist}m • target ${s.targetTime.toFixed(1)}s • ${s.twoWay ? "2 arah" : "searah"} • ${s.weather}${bestTxt}`;
        }
        root.querySelectorAll("[data-level-nav]").forEach((b) => {
            const dir = Number(b.dataset.levelNav || 0);
            const next = (s.levelNum || 1) + dir;
            b.disabled = online ? true : (dir < 0 ? next < 1 : next > campaignProgress.unlocked);
        });
        modeRow.hidden = online;
        root.querySelectorAll('[data-set="mode"]').forEach((b) =>
            b.classList.toggle("on", (b.dataset.val === "bot") === s.duel));
        root.querySelectorAll('[data-set="traffic"]').forEach((b) => {
            b.classList.toggle("on", (b.dataset.val === "2") === s.twoWay);
            b.disabled = true; // curated by level
        });
        root.querySelectorAll("[data-ride]").forEach((b) =>
            b.classList.toggle("on", b.dataset.ride === me.vehicle));
        const guest = online && !room.isHost;
        startBtn.disabled = guest;
        const startLabel = startBtn.querySelector(".gui-btn-label");
        if (startLabel) startLabel.textContent = guest
            ? (me.vehicle ? "Siap — menunggu host…" : "Pilih kendaraan")
            : online ? "Mulai balapan" : "Mulai";
        if (online) {
            const other = s.players[1 - playerIndex];
            oppEl.hidden = false;
            oppEl.textContent = "Lawan: " + (other.vehicle ? rideOf(other).name : "belum pilih");
        } else oppEl.hidden = true;
    }

    function renderDone() {
        const s = state;
        const won = s.duel ? s.winner === playerIndex : s.winner === 0;
        let title, cls;
        if (s.winner === -1) { title = s.duel ? "Seri!" : "Hancur!"; cls = "lose"; }
        else if (!s.duel) { title = won ? "Level Clear!" : "Hancur!"; cls = won ? "win" : "lose"; }
        else {
            title = online ? nameOf(s.winner) + " menang!" : won ? "Menang!" : "Kalah!";
            cls = won ? "win" : "lose";
        }
        titleEl.textContent = title;
        titleEl.className = cls;
        const p = s.players[playerIndex] || s.players[0];
        const tSec = ((p.finishT || s.t) / 1000).toFixed(1);
        const distTxt = `${Math.floor(Math.min(s.dist || DEFAULT_DIST, p.d))}/${Math.floor(s.dist || DEFAULT_DIST)} m`;
        const targetTxt = s.targetTime ? ` • target ${s.targetTime.toFixed(1)}s` : "";
        const lvlTxt = s.endless ? `Endless ${s.levelNum}` : `Level ${s.levelNum}/${CAMPAIGN_LEVELS}`;
        if (!s.duel) {
            reasonEl.textContent = won
                ? `${lvlTxt} • ${distTxt} • ${tSec}s${targetTxt} • HP ${Math.round((p.hp / p.maxHp) * 100)}%`
                : `${lvlTxt} • ${distTxt} • ${tSec}s${targetTxt}`;
        } else {
            reasonEl.textContent =
                `${lvlTxt} • ` + s.players.map((pl, i) => `${nameOf(i)} ${Math.floor(Math.min(s.dist || DEFAULT_DIST, pl.d))}m`).join(" • ") +
                ` • ${(s.t / 1000).toFixed(1)}s${targetTxt}`;
        }
        const guest = online && !room.isHost;
        againBtn.hidden = guest;
        setupBtn.hidden = guest;
        waitNote.hidden = !guest;
        const againLabel = againBtn.querySelector(".gui-btn-label");
        if (againLabel) {
            if (online) againLabel.textContent = "Rematch";
            else if (won) againLabel.textContent = s.levelNum >= CAMPAIGN_LEVELS ? "Level Berikutnya" : "Level Berikutnya";
            else againLabel.textContent = "Coba Lagi";
        }
    }

    function renderTrack(i) {
        const s = state, p = s.players[i], R = refs[i], f = fx[i];
        if (!R) return;
        R.g.setAttribute("transform", `translate(${(s.sides[i] || 0) * TRACK_W},0)`);
        R.world.setAttribute("transform",
            `translate(${((Math.random() * 2 - 1) * f.shake).toFixed(1)},${((Math.random() * 2 - 1) * f.shake).toFixed(1)})`);
        const scroll = p.d * PX_PER_M;
        R.lines.setAttribute("transform", `translate(0,${(scroll % 80).toFixed(1)})`);
        R.posts.setAttribute("transform", `translate(0,${(scroll % 160).toFixed(1)})`);
        const fy = BASE_CY - ((s.dist || DEFAULT_DIST) - p.d) * PX_PER_M;
        if (fy > -30 && fy < 680) {
            R.finish.setAttribute("transform", `translate(0,${fy.toFixed(1)})`);
            R.finish.removeAttribute("visibility");
        } else R.finish.setAttribute("visibility", "hidden");
        syncCars(i);
        let op = 1;
        if (p.wreck) op = 0.92;
        else if (p.inv > 0) op = Math.floor(clockNow() / 90) % 2 ? 0.45 : 0.9;
        if (canCheat && cheats.ghost && i === playerIndex) op = Math.min(op, 0.55);
        R.player.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.py.toFixed(1)}) rotate(${p.ang.toFixed(1)})`);
        R.player.setAttribute("opacity", String(op));
        if (f.prevHp != null && p.hp < f.prevHp) { f.shake = Math.max(f.shake, 9); f.flash = 1; }
        f.prevHp = p.hp;
        R.flash.setAttribute("opacity", (f.flash * 0.28).toFixed(2));
        R.name.textContent = (i === playerIndex ? "▸ " : "") + nameOf(i).slice(0, 16);
        R.ride.textContent = rideOf(p).name;
        const frac = p.hp / p.maxHp;
        R.hp.setAttribute("width", String(Math.max(0, 120 * frac)));
        R.hp.setAttribute("fill", frac > 0.5 ? "#34d399" : frac > 0.25 ? "#fbbf24" : "#ef4444");
        R.dist.textContent = Math.floor(Math.min(s.dist || DEFAULT_DIST, p.d)) + " m";
        R.spd.textContent = Math.round(p.v * 3.6) + " km/h";
    }

    /* ---------------- aksi & sinkronisasi room ---------------- */
    function pushState() {
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }
    function publish() {
        render();
        pushState(); /* hanya host yang menulis state kanonik */
    }
    function applyAction(action, actor) {
        const s = state;
        if (!s || !action || typeof action !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        if (!s.players[actor]) return;
        switch (action.type) {
            case "pick":
                if (s.phase !== "setup" || !RIDES.some((r) => r.id === action.vehicle)) return;
                s.players[actor].vehicle = action.vehicle;
                break;
            case "settings":
                if (actor !== 0 || s.phase !== "setup") return;
                if (typeof action.twoWay === "boolean") s.twoWay = action.twoWay;
                if (!online && typeof action.duel === "boolean") s.duel = action.duel;
                state = freshState(s);
                break;
            case "start":
                if (actor !== 0 || s.phase !== "setup") return;
                startRace();
                break;
            case "restart":
                if (actor !== 0 || s.phase === "setup") return;
                startRace();
                break;
            case "next":
                if (actor !== 0 || s.phase !== "done") return;
                {
                    const won = s.duel ? s.winner === playerIndex : s.winner === 0;
                    const nextNum = won ? Math.min((s.levelNum || 1) + 1, campaignProgress.unlocked) : (s.levelNum || 1);
                    if (online) { state = freshState({ ...s, levelNum: nextNum }); }
                    else startRace(nextNum);
                }
                break;
            case "rematch":
                if (actor !== 0 || s.phase !== "done") return;
                state = freshState(s);
                break;
            case "input": {
                if (s.phase !== "race" && s.phase !== "countdown") return;
                if (Number.isInteger(action.lane)) setLane(actor, action.lane);
                if (action.thr === -1 || action.thr === 0 || action.thr === 1)
                    s.players[actor].input.thr = action.thr;
                break;
            }
            default: return;
        }
        publish();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------------- loop ---------------- */
    function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (!state) return;
        if (online && !room.isHost) {
            /* guest: ekstrapolasi ringan di antara snapshot host */
            if (state.phase === "countdown") state.cd = Math.max(0, state.cd - dt);
            if (state.phase === "race") {
                state.t += dt * 1000;
                state.players.forEach((p) => { p.d += p.v * dt * (p.finished || p.wreck ? 0.2 : 1); });
                state.cars.forEach((list) => list.forEach((c) => {
                    c.d += ((c.v || 0) / PX_PER_M) * dt;
                    if (c.hit) c.hit.t += dt;
                }));
            }
        } else if (!paused) {
            if (state.phase === "countdown") {
                state.cd -= dt;
                state.players.forEach((p) => idleStep(p, dt));
                if (state.cd <= 0) { state.phase = "race"; state.t = 0; goT = 0.8; pushState(); }
            } else if (state.phase === "race") {
                state.t += dt * 1000;
                state.players.forEach((p, i) => stepTrack(i, dt));
                checkEnd();
            }
        }
        fx.forEach((f) => { f.shake *= Math.pow(0.001, dt); f.flash = Math.max(0, f.flash - dt * 3); });
        goT = Math.max(0, goT - dt);
        render();
        if (online && room.isHost && (state.phase === "countdown" || state.phase === "race") && now - lastPub > PUB_MS) {
            lastPub = now;
            pushState();
        }
    }

    /* ---------------- input: keyboard, mouse, touch ---------------- */
    function pushThr() {
        const thr = (held.up ? 1 : 0) - (held.down ? 1 : 0);
        if (thr !== lastThr) { lastThr = thr; submitAction({ type: "input", thr }); }
    }
    function steer(dir) {
        if (!state) return;
        const cur = state.players[playerIndex].input.lane;
        submitAction({ type: "input", lane: clamp(cur + dir, 0, LANES - 1) });
    }
    function onKeyDown(e) {
        if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        const k = e.key, lk = k.toLowerCase();
        if (k === " " || k.startsWith("Arrow")) e.preventDefault();
        /* prioritas: bantuan → cheat → jeda → Escape → aksi game */
        if (lk === "h") { e.preventDefault(); if (!e.repeat) toggleHelp(); return; }
        if (lk === "c") {
            e.preventDefault();
            if (!e.repeat && !helpOpen && canCheat) { cheatOpen = !cheatOpen; render(); }
            return;
        }
        if (lk === "p") {
            e.preventDefault();
            if (!e.repeat) {
                if (helpOpen) toggleHelp(false);
                else if (cheatOpen) { cheatOpen = false; render(); }
                else setPaused(!paused);
            }
            return;
        }
        if (k === "Escape") {
            e.preventDefault();
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) { cheatOpen = false; render(); }
            else setPaused(false);
            return;
        }
        if (lk === "r") {
            e.preventDefault();
            if (!e.repeat && !helpOpen && !cheatOpen && state && state.phase !== "setup")
                submitAction({ type: "restart" });
            return;
        }
        if (helpOpen || cheatOpen || paused) return;
        if (lk === "w" || k === "ArrowUp") { held.up = true; pushThr(); return; }
        if (lk === "s" || k === "ArrowDown") { held.down = true; pushThr(); return; }
        if (lk === "a" || k === "ArrowLeft") steer(-1);
        else if (lk === "d" || k === "ArrowRight") steer(1);
        else if (k === " ") {
            if (!state) return;
            if (state.phase === "setup") submitAction({ type: "start" });
            else if (state.phase === "done") submitAction({ type: online ? "rematch" : "next" });
        }
    }
    function onKeyUp(e) {
        const k = e.key, lk = k.toLowerCase();
        if (lk === "w" || k === "ArrowUp") { held.up = false; pushThr(); }
        if (lk === "s" || k === "ArrowDown") { held.down = false; pushThr(); }
    }
    function onBlur() {
        held.up = held.down = false; pushThr();
        Object.keys(padTimers).forEach((k) => { if (padTimers[k]) { clearInterval(padTimers[k]); padTimers[k] = 0; } });
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    /* klik / tap lajur pada papan = setir ke lajur itu (mouse & touch) */
    svgEl.addEventListener("pointerdown", (e) => {
        if (!state || (state.phase !== "race" && state.phase !== "countdown")) return;
        const rect = svgEl.getBoundingClientRect();
        const vbW = state.duel ? TRACK_W * 2 : TRACK_W;
        const scale = Math.min(rect.width / vbW, rect.height / BOARD_H);
        const ox = (rect.width - vbW * scale) / 2;
        const x = (e.clientX - rect.left - ox) / scale;
        const track = Math.floor(x / TRACK_W);
        if (state.duel && track !== state.sides[playerIndex]) return;
        const lx = x - track * TRACK_W;
        submitAction({ type: "input", lane: clamp(Math.floor((lx - ROAD_X) / LANE_W), 0, LANES - 1) });
    });

    /* virtual pad mobile: tahan ◀▶ = pindah lajur berulang, tahan ▲▼ = gas/rem */
    Object.entries(padEls).forEach(([d, el]) => {
        el.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
            if (d === "up" || d === "down") { held[d] = true; pushThr(); }
            else {
                const dir = d === "left" ? -1 : 1;
                steer(dir);
                padTimers[d] = setInterval(() => steer(dir), 240);
            }
        });
        const end = () => {
            if (d === "up" || d === "down") { held[d] = false; pushThr(); }
            if (padTimers[d]) { clearInterval(padTimers[d]); padTimers[d] = 0; }
        };
        el.addEventListener("pointerup", end);
        el.addEventListener("pointercancel", end);
    });

    function applyCheat(kind) {
        if (!canCheat || !state || state.phase !== "race") return;
        const p = state.players[playerIndex];
        if (kind === "repair" && !p.wreck) p.hp = p.maxHp;
        else if (kind === "jump") {
            const dist = state.dist || DEFAULT_DIST;
            p.d = Math.min(dist - 40, p.d + 250);
            state.cars[playerIndex] = state.cars[playerIndex].filter((c) => Math.abs(c.d - p.d) > 25);
            p.inv = 1200;
        } else if (kind === "win") p.d = state.dist || DEFAULT_DIST;
        render();
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheat-close]")) { cheatOpen = false; render(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) {
            if (!helpOpen && canCheat) { cheatOpen = !cheatOpen; render(); }
            return;
        }
        if (t.closest("[data-pause]")) { setPaused(!paused); return; }
        if (t.closest("[data-restart]")) {
            if (!helpOpen && !cheatOpen && state && state.phase !== "setup") submitAction({ type: "restart" });
            return;
        }
        const levelNav = t.closest("[data-level-nav]");
        if (levelNav) {
            if (!online && state && state.phase === "setup") {
                const dir = Number(levelNav.dataset.levelNav || 0);
                const next = clamp((state.levelNum || 1) + dir, 1, campaignProgress.unlocked);
                applyLevelToState(state, next);
                render();
            }
            return;
        }
        const st = t.closest("[data-steer]");
        if (st) { if (!helpOpen && !cheatOpen && !paused) steer(Number(st.dataset.steer)); return; }
        const ride = t.closest("[data-ride]");
        if (ride) { submitAction({ type: "pick", vehicle: ride.dataset.ride }); return; }
        const seg = t.closest("[data-seg]");
        if (seg) {
            if (seg.disabled) return;
            if (seg.dataset.set === "mode") submitAction({ type: "settings", duel: seg.dataset.val === "bot" });
            else submitAction({ type: "settings", twoWay: seg.dataset.val === "2" });
            return;
        }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle && canCheat) {
            const k = cheatToggle.dataset.cheat, on = !cheats[k];
            cheats[k] = on;
            cheatToggle.classList.toggle("on", on);
            cheatToggle.setAttribute("aria-pressed", String(on));
            const em = cheatToggle.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            render();
            return;
        }
        const ca = t.closest("[data-cheat-act]");
        if (ca) { applyCheat(ca.dataset.cheatAct); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const act = btn.dataset.act;
        if (act === "start") submitAction({ type: "start" });
        else if (act === "again") submitAction({ type: online ? "rematch" : "next" });
        else if (act === "tosetup") submitAction({ type: "rematch" });
        else if (act === "restart") { if (state && state.phase !== "setup") submitAction({ type: "restart" }); }
        else if (act === "resume") setPaused(false);
        else if (act === "pause") setPaused(!paused);
        else if (act === "cheat") { if (!helpOpen && canCheat) { cheatOpen = !cheatOpen; render(); } }
    }
    root.addEventListener("click", handleClick);

    /* ---------------- boot ---------------- */
    if (online) {
        const u1 = room.onRoom?.((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof u1 === "function") unsubs.push(u1);
        if (room.isHost) {
            state = freshState(null);
            publish();
            const u2 = room.onAction((action) => applyAction(action, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((nextState) => {
                if (!nextState) return;
                const prevPhase = state?.phase;
                state = nextState;
                if (prevPhase === "countdown" && state.phase === "race") goT = 0.8;
                render();
            });
            if (typeof u3 === "function") unsubs.push(u3);
        }
    } else {
        state = freshState(null);
        render();
    }
    last = performance.now();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"lane-rush"));
            cancelAnimationFrame(raf);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            root.removeEventListener("click", handleClick);
            Object.values(padTimers).forEach((tm) => tm && clearInterval(tm));
            unsubs.forEach((u) => { try { u(); } catch (e) { } });
            root.replaceChildren();
        },
    };
}