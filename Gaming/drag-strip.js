/* ============================================================
 * drag-strip.js — Drag Strip 3D (template META + mount)
 * 2D side-scrolling quarter-mile drag race dengan efek 3D, best of 3.
 * Mode: vs bot (AI) atau multiplayer room (host-authoritative).
 * Kontrol: Spasi / klik / tap area permainan (tanpa tombol virtual).
 * ============================================================ */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- drag-strip (.ds-) ---- */
.ds.game-fill{display:flex;flex-direction:column;flex:1 1 auto;width:100%;gap:8px;min-height:0}
.ds.game-fill>.ds-board[data-board]{position:relative;display:flex;flex-direction:column;justify-content:flex-start;flex:1 1 auto;min-height:360px;aspect-ratio:auto;padding:136px 0 10px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);box-sizing:border-box}
.ds.game-fill>.ds-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,560px)}
.ds .gui-board-top{z-index:3}
.ds [data-board] .gui-ov{z-index:4}
.ds .ds-track{position:relative;flex:0 0 auto;width:100%;aspect-ratio:1280/430;touch-action:manipulation;cursor:pointer;background:#fafbfc;overflow:hidden}
.ds .ds-track svg{display:block;width:100%;height:100%}
.ds .ds-banner{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;padding:10px 20px;border:1px solid var(--gui-line);border-radius:12px;background:color-mix(in srgb,var(--gui-surface) 88%,transparent)}
.ds .ds-banner b{display:block;font-size:26px;font-weight:800;letter-spacing:.5px}
.ds .ds-banner span{font-size:12px;color:var(--gui-muted)}
.ds .ds-prog{position:relative;height:6px;margin:8px 14px 10px;border:1px solid var(--gui-line);border-radius:3px;background:var(--gui-surface-soft)}
.ds .ds-prog i{position:absolute;top:-3px;width:10px;height:10px;border:2px solid var(--gui-surface);border-radius:50%;transform:translateX(-50%);box-shadow:0 0 0 1px var(--gui-line)}
.ds .ds-status i{flex:none;width:6px;height:6px;border-radius:50%;background:var(--gui-green)}
.ds .ds-gauges{display:inline-flex;align-items:center;gap:4px}
.ds .ds-gauge{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border:1px solid var(--gui-line);border-radius:999px;background:color-mix(in srgb,var(--gui-surface) 92%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.04);font-size:10px;color:var(--gui-muted);white-space:nowrap}
.ds .ds-gauge svg{width:28px;height:28px;flex:none;display:block}
.ds .ds-gauge-label{font-weight:600;letter-spacing:.04em}
.ds .ds-gauge b{min-width:24px;color:var(--gui-ink);font-weight:700;font-size:11px;text-align:right;font-variant-numeric:tabular-nums}
.ds .ds-gear-display b,.ds .ds-speed b,.ds .ds-opp b{color:var(--gui-ink);font-variant-numeric:tabular-nums}
.ds .ds-gear-num{font-size:13px;line-height:1}
.ds .ds-cheat-flag{border-color:var(--gui-amber);color:var(--gui-amber)}
.ds .ds-veh-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.ds .ds-veh{display:block;padding:10px;border:1px solid var(--gui-line);border-radius:10px;background:var(--gui-surface);color:var(--gui-ink);font:inherit;text-align:left;cursor:pointer}
.ds .ds-veh:hover{border-color:var(--gui-accent)}
.ds .ds-veh.sel{border-color:var(--gui-accent);box-shadow:inset 0 0 0 1px var(--gui-accent)}
.ds .ds-veh:disabled{opacity:.55;cursor:default}
.ds .ds-veh svg{display:block;width:100%;height:44px}
.ds .ds-veh b{font-size:12.5px}
.ds .ds-veh-tag{display:block;margin:1px 0 6px;color:var(--gui-muted);font-size:10px}
.ds .ds-specs{display:flex;flex-wrap:wrap;gap:4px 8px;margin:4px 0 6px;color:var(--gui-muted);font-size:9.5px;font-variant-numeric:tabular-nums}
.ds .ds-spec-item strong{color:var(--gui-ink);font-weight:700}
.ds .ds-veh em{display:block;margin-top:6px;color:var(--gui-muted);font-style:normal;font-size:9.5px;font-variant-numeric:tabular-nums}
.ds .ds-stat{display:flex;align-items:center;gap:6px;margin-top:3px}
.ds .ds-stat i{flex:none;width:46px;color:var(--gui-muted);font-style:normal;font-size:8px;font-weight:700;letter-spacing:.5px}
.ds .ds-stat-track{flex:1;height:4px;border-radius:2px;background:var(--gui-surface-soft);overflow:hidden}
.ds .ds-stat-track span{display:block;height:100%;border-radius:2px;background:var(--gui-accent)}
.ds .ds-over-title{display:block;font-size:22px;font-weight:800;letter-spacing:.5px}
.ds .ds-over-score{display:block;margin:4px 0 10px;color:var(--gui-muted);font-size:13px;font-variant-numeric:tabular-nums}
.ds .ds-log{margin:0 0 6px;padding:0;list-style:none;color:var(--gui-muted);font-size:11.5px;line-height:1.8;font-variant-numeric:tabular-nums}
.ds .ds-log .w{color:var(--gui-green)}
.ds .ds-log .l{color:var(--gui-red)}
.ds .ds-note{margin:10px 0 0;color:var(--gui-muted);font-size:10.5px}
@media (max-width:640px){
.ds.game-fill>.ds-board[data-board]{padding-top:132px;padding-bottom:8px;min-height:300px}
.ds.game-fill>.ds-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,540px)}
.ds .ds-track{aspect-ratio:16/9}
.ds .ds-veh-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.ds .ds-banner b{font-size:19px}
.ds .ds-gauge svg{width:24px;height:24px}
.ds .ds-gauge{padding:2px 6px;gap:4px;font-size:9px}
}
`;


export const META = {
    id: "drag-strip",
    name: "Drag Strip 3D",
    category: "racing",
    catLabel: "Racing",
    desc: "Drag race 3D campaign: 100 level handcrafted, lalu level 101+ endless generator. Kalahkan lawan dan kejar target ET.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 36h40"/><path d="M7 30l4-9h13l6 7h11l3 3v5H7z"/><circle cx="15" cy="36" r="3.5"/><circle cx="36" cy="36" r="3.5"/><path d="M6 14h7M3 20h7"/></svg>',
    bg: ["#e5e7eb", "#94a3b8"],
    bestKey: "dragStripCampaign_v1",
};

const VEHICLES = [
    {
        id: "sedan", name: "Street Sedan", tag: "Seimbang", color: "#3b82f6", body: "sedan",
        gears: 4, base: 9.10, top: 138, launch: 0.40, drop: 0.62, rise: [0.85, 0.55, 0.38, 0.26],
        band: [0.78, 0.88], green: [0.70, 0.92], pen: { good: 0.08, late: 0.25, bog: 0.40 },
        specs: { hp: 280, weight: 3200, drivetrain: "FWD", year: 2024 }
    },
    {
        id: "muscle", name: "Muscle V8", tag: "Tenaga besar", color: "#ef4444", body: "muscle",
        gears: 4, base: 8.95, top: 152, launch: 0.45, drop: 0.58, rise: [1.05, 0.70, 0.50, 0.36],
        band: [0.80, 0.87], green: [0.72, 0.91], pen: { good: 0.10, late: 0.30, bog: 0.50 },
        specs: { hp: 450, weight: 3800, drivetrain: "RWD", year: 1969 }
    },
    {
        id: "hatch", name: "Turbo Hatch", tag: "Mudah dikontrol", color: "#10b981", body: "hatch",
        gears: 5, base: 9.20, top: 141, launch: 0.40, drop: 0.66, rise: [0.95, 0.68, 0.50, 0.38, 0.30],
        band: [0.74, 0.90], green: [0.66, 0.94], pen: { good: 0.06, late: 0.18, bog: 0.30 },
        specs: { hp: 320, weight: 2800, drivetrain: "FWD", year: 2023 }
    },
    {
        id: "dragster", name: "Dragster", tag: "Ekstrem, sulit", color: "#f59e0b", body: "dragster",
        gears: 3, base: 8.90, top: 168, launch: 0.50, drop: 0.55, rise: [1.30, 0.85, 0.55],
        band: [0.82, 0.875], green: [0.76, 0.90], pen: { good: 0.12, late: 0.35, bog: 0.60 },
        specs: { hp: 1100, weight: 2100, drivetrain: "RWD", year: 2024 }
    },
    {
        id: "ev", name: "EV Sprint", tag: "Torsi instan", color: "#8b5cf6", body: "ev",
        gears: 2, base: 9.05, top: 146, launch: 0.55, drop: 0.70, rise: [0.60, 0.34],
        band: [0.76, 0.90], green: [0.68, 0.94], pen: { good: 0.07, late: 0.22, bog: 0.35 },
        specs: { hp: 670, weight: 4400, drivetrain: "AWD", year: 2024 }
    },
    {
        id: "roadster", name: "Roadster 60s", tag: "Santai, lambat", color: "#64748b", body: "roadster",
        gears: 4, base: 9.35, top: 128, launch: 0.38, drop: 0.64, rise: [0.75, 0.50, 0.34, 0.24],
        band: [0.75, 0.89], green: [0.68, 0.93], pen: { good: 0.05, late: 0.15, bog: 0.25 },
        specs: { hp: 180, weight: 2400, drivetrain: "RWD", year: 1965 }
    },
];

const VB_W = 1280, VB_H = 430;
const WORLD = 5300, START = 170, FINISH = 4650, SPAN = FINISH - START;
const NOSE_OFF = 56, CAM_LEAD = 430;
const LANE_TOP = [150, 276], GROUND = [236, 362];
const AMBERS = [600, 1100, 1600], GREEN_BASE = 2100;
const AUTO_SLEEP = 4000, PIN_MS = 400, RESULT_MS = 2400;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function bandsOf(v, wide) {
    return wide ? { band: [0.68, 0.93], green: [0.62, 0.96] } : { band: v.band, green: v.green };
}

function shiftQuality(f, v, wide) {
    const b = bandsOf(v, wide);
    if (f >= b.band[0] && f <= b.band[1]) return "perfect";
    if (f >= b.green[0] && f <= b.green[1]) return "good";
    return f > b.green[1] ? "late" : "bog";
}

/* ================= Campaign: 100 handcrafted + 101+ endless ================= */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "dragStripCampaign_v1";
const OLD_KEYS = ["dragStripBestEt"];

const WEATHER = {
    clear:   { id: "clear",   name: "Cerah",      grip: 1.00, wind: 0.00, sky: ["#87ceeb", "#e0f2fe"] },
    dusk:    { id: "dusk",    name: "Senja",      grip: 1.00, wind: 0.01, sky: ["#fb923c", "#fde68a"] },
    night:   { id: "night",   name: "Malam",      grip: 0.99, wind: 0.01, sky: ["#1e293b", "#334155"] },
    rain:    { id: "rain",    name: "Hujan",      grip: 0.95, wind: 0.02, sky: ["#64748b", "#cbd5e1"] },
    storm:   { id: "storm",   name: "Badai",      grip: 0.92, wind: 0.04, sky: ["#475569", "#94a3b8"] },
    hot:     { id: "hot",     name: "Panas",      grip: 0.98, wind: 0.00, sky: ["#7dd3fc", "#fef08a"] },
    fog:     { id: "fog",     name: "Kabut",      grip: 0.97, wind: 0.01, sky: ["#cbd5e1", "#e2e8f0"] },
};
const OBSTACLE = {
    none:    { id: "none",    name: "Bersih",       launchPenalty: 0.00, rpmDrag: 0.00 },
    cross:   { id: "cross",   name: "Angin Samping", launchPenalty: 0.01, rpmDrag: 0.01 },
    oil:     { id: "oil",     name: "Jalur Licin",   launchPenalty: 0.03, rpmDrag: 0.02 },
    bump:    { id: "bump",    name: "Jalan Bergelombang", launchPenalty: 0.02, rpmDrag: 0.03 },
    traffic: { id: "traffic", name: "Gangguan Trafik", launchPenalty: 0.01, rpmDrag: 0.04 },
};
const TRACKS = {
    city:    { id: "city",    name: "City Strip",     theme: "city" },
    desert:  { id: "desert",  name: "Desert Run",     theme: "desert" },
    coastal: { id: "coastal", name: "Coastal Road",   theme: "coastal" },
    mountain:{ id: "mountain",name: "Mountain Pass",  theme: "mountain" },
    airport: { id: "airport", name: "Airport Runway", theme: "airport" },
    neon:    { id: "neon",    name: "Neon Night",     theme: "neon" },
};

function L(id, name, track, opponent, targetEt, weather, obstacle) {
    return { id, name, track: TRACKS[track], opponent, targetEt, weather: WEATHER[weather], obstacle: OBSTACLE[obstacle] };
}

// 100 handcrafted levels: track/lintasan + lawan + target waktu + cuaca/obstacle
const LEVELS = [
    L(1,"Pemanasan","city","roadster",10.20,"clear","none"),
    L(2,"Start Bersih","city","roadster",10.10,"clear","none"),
    L(3,"Gas Pertama","city","sedan",10.00,"clear","none"),
    L(4,"Belok Angin","coastal","sedan",9.95,"clear","cross"),
    L(5,"Senja Santai","city","sedan",9.90,"dusk","none"),
    L(6,"Hatch Muda","city","hatch",9.92,"clear","none"),
    L(7,"Jalur Licin","city","hatch",9.95,"rain","oil"),
    L(8,"Pantai Pagi","coastal","sedan",9.88,"clear","none"),
    L(9,"Roadster Balik","desert","roadster",9.85,"hot","none"),
    L(10,"Tes Waktu","airport","hatch",9.85,"clear","none"),

    L(11,"Langkah Naik","city","sedan",9.80,"clear","none"),
    L(12,"Angin Pantai","coastal","hatch",9.82,"clear","cross"),
    L(13,"Senja Kota","city","muscle",9.90,"dusk","none"),
    L(14,"Gurun Panas","desert","sedan",9.78,"hot","none"),
    L(15,"Hujan Ringan","city","hatch",9.85,"rain","none"),
    L(16,"Runway 1","airport","sedan",9.75,"clear","none"),
    L(17,"Malam Neon","neon","hatch",9.80,"night","none"),
    L(18,"Muscle Datang","city","muscle",9.85,"clear","none"),
    L(19,"Bergelombang","mountain","sedan",9.82,"clear","bump"),
    L(20,"Target Ketat","airport","hatch",9.72,"clear","none"),

    L(21,"EV Challenge","city","ev",9.78,"clear","none"),
    L(22,"Pantai Licin","coastal","sedan",9.80,"rain","oil"),
    L(23,"Senja Gurun","desert","muscle",9.82,"dusk","none"),
    L(24,"Lalu Lintas","city","hatch",9.76,"clear","traffic"),
    L(25,"Night Sprint","neon","ev",9.75,"night","none"),
    L(26,"Pegunungan","mountain","muscle",9.80,"fog","bump"),
    L(27,"Runway 2","airport","ev",9.72,"clear","none"),
    L(28,"Badai Ringan","coastal","hatch",9.78,"storm","cross"),
    L(29,"Hot Rod","desert","muscle",9.74,"hot","none"),
    L(30,"Cek Presisi","city","sedan",9.68,"clear","none"),

    L(31,"Turbo Rival","city","hatch",9.66,"clear","none"),
    L(32,"Malam Hujan","neon","muscle",9.75,"rain","oil"),
    L(33,"Angin Kencang","coastal","ev",9.70,"clear","cross"),
    L(34,"Bandara Malam","airport","muscle",9.72,"night","none"),
    L(35,"Gurun Licin","desert","hatch",9.70,"hot","oil"),
    L(36,"Tanjakan Palsu","mountain","ev",9.68,"fog","bump"),
    L(37,"Dragster Intip","city","dragster",9.80,"clear","none"),
    L(38,"Neon Rush","neon","hatch",9.64,"night","traffic"),
    L(39,"Senja Basah","city","sedan",9.68,"dusk","oil"),
    L(40,"Target Pro","airport","muscle",9.66,"clear","none"),

    L(41,"Muscle Night","neon","muscle",9.65,"night","none"),
    L(42,"Coastal Storm","coastal","ev",9.70,"storm","cross"),
    L(43,"Desert Drag","desert","dragster",9.72,"hot","none"),
    L(44,"City Bumps","city","hatch",9.62,"clear","bump"),
    L(45,"Fog Run","mountain","sedan",9.66,"fog","none"),
    L(46,"Runway Turbo","airport","hatch",9.60,"clear","none"),
    L(47,"Rain Master","city","ev",9.66,"rain","oil"),
    L(48,"Neon Muscle","neon","muscle",9.62,"night","traffic"),
    L(49,"Hot Pursuit","desert","ev",9.60,"hot","cross"),
    L(50,"Setengah Jalan","airport","dragster",9.65,"clear","none"),

    L(51,"Dragster Lesson","city","dragster",9.62,"clear","none"),
    L(52,"Storm Coast","coastal","muscle",9.64,"storm","cross"),
    L(53,"Night Oil","neon","hatch",9.60,"rain","oil"),
    L(54,"Mountain Air","mountain","ev",9.58,"fog","bump"),
    L(55,"Desert Heat","desert","muscle",9.58,"hot","none"),
    L(56,"Airport Rush","airport","dragster",9.60,"clear","none"),
    L(57,"City Traffic","city","ev",9.56,"clear","traffic"),
    L(58,"Dusk Drift","coastal","muscle",9.58,"dusk","cross"),
    L(59,"Neon Storm","neon","dragster",9.62,"storm","none"),
    L(60,"Pro Target","airport","ev",9.54,"clear","none"),

    L(61,"Dragster City","city","dragster",9.58,"clear","none"),
    L(62,"Wet Runway","airport","muscle",9.58,"rain","oil"),
    L(63,"Fog Mountain","mountain","dragster",9.60,"fog","bump"),
    L(64,"Hot Neon","neon","ev",9.52,"hot","none"),
    L(65,"Coastal Bump","coastal","hatch",9.54,"clear","bump"),
    L(66,"Desert Storm","desert","dragster",9.58,"storm","cross"),
    L(67,"Night Traffic","city","muscle",9.54,"night","traffic"),
    L(68,"Precision EV","airport","ev",9.50,"clear","none"),
    L(69,"Rain Muscle","neon","muscle",9.56,"rain","oil"),
    L(70,"Elite Target","airport","dragster",9.55,"clear","none"),

    L(71,"Dragster Heat","desert","dragster",9.54,"hot","none"),
    L(72,"Storm Runway","airport","ev",9.52,"storm","cross"),
    L(73,"Mountain Night","mountain","muscle",9.54,"night","bump"),
    L(74,"Neon Precision","neon","dragster",9.54,"night","none"),
    L(75,"City Oil","city","ev",9.50,"rain","oil"),
    L(76,"Coastal Elite","coastal","dragster",9.52,"clear","cross"),
    L(77,"Fog Drag","mountain","dragster",9.55,"fog","bump"),
    L(78,"Hot Hatch","desert","hatch",9.48,"hot","none"),
    L(79,"Traffic Night","city","muscle",9.50,"night","traffic"),
    L(80,"Master Run","airport","dragster",9.50,"clear","none"),

    L(81,"Storm Master","coastal","dragster",9.52,"storm","cross"),
    L(82,"Neon Oil","neon","ev",9.48,"rain","oil"),
    L(83,"Desert Elite","desert","dragster",9.50,"hot","none"),
    L(84,"Mountain Storm","mountain","muscle",9.52,"storm","bump"),
    L(85,"Airport Night","airport","dragster",9.48,"night","none"),
    L(86,"City Crosswind","city","ev",9.46,"clear","cross"),
    L(87,"Bumpy Heat","desert","muscle",9.48,"hot","bump"),
    L(88,"Neon Dragster","neon","dragster",9.48,"night","traffic"),
    L(89,"Rain Elite","coastal","ev",9.48,"rain","oil"),
    L(90,"Penultimate Prep","airport","dragster",9.46,"clear","none"),

    L(91,"Finale 1","city","dragster",9.46,"night","none"),
    L(92,"Finale 2","desert","dragster",9.45,"hot","cross"),
    L(93,"Finale 3","coastal","dragster",9.45,"storm","cross"),
    L(94,"Finale 4","mountain","dragster",9.46,"fog","bump"),
    L(95,"Finale 5","neon","dragster",9.44,"night","traffic"),
    L(96,"Finale 6","airport","dragster",9.44,"clear","none"),
    L(97,"Finale 7","city","ev",9.42,"rain","oil"),
    L(98,"Finale 8","desert","dragster",9.43,"storm","cross"),
    L(99,"Finale 9","neon","dragster",9.42,"night","traffic"),
    L(100,"Grand Finale","airport","dragster",9.40,"clear","none"),
];

function cloneLevel(lvl) {
    return JSON.parse(JSON.stringify(lvl));
}

function generateLevel(n) {
    const id = Math.max(CAMPAIGN_LEVELS + 1, n | 0);
    const rng = mulberry32(id * 1103515245 + 12345);
    const trackKeys = Object.keys(TRACKS);
    const weatherKeys = Object.keys(WEATHER);
    const obstacleKeys = Object.keys(OBSTACLE);
    const oppPool = ["hatch", "muscle", "ev", "dragster", "sedan"];
    const track = trackKeys[(rng() * trackKeys.length) | 0];
    const weather = weatherKeys[(rng() * weatherKeys.length) | 0];
    const obstacleRoll = rng();
    const obstacle = obstacleRoll < 0.35 ? "none" : obstacleKeys[1 + ((rng() * (obstacleKeys.length - 1)) | 0)];
    const opp = oppPool[(rng() * oppPool.length) | 0];
    const extra = Math.min(80, id - CAMPAIGN_LEVELS);
    const targetEt = Math.max(8.90, 9.45 - extra * 0.004 - rng() * 0.08);
    const skill = Math.min(0.98, 0.72 + extra * 0.002 + rng() * 0.08);
    return {
        id,
        name: "Endless " + id,
        track: TRACKS[track],
        opponent: { vehicle: opp, skill },
        targetEt: +targetEt.toFixed(2),
        weather: WEATHER[weather],
        obstacle: OBSTACLE[obstacle],
        endless: true,
    };
}

function levelById(n) {
    const id = Math.max(1, n | 0);
    if (id <= CAMPAIGN_LEVELS) return cloneLevel(LEVELS[id - 1]);
    return generateLevel(id);
}

function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestEt: null };
        const p = JSON.parse(raw);
        if (!p || p.schemaVersion !== 1) return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestEt: null };
        return {
            schemaVersion: 1,
            unlocked: Math.max(1, parseInt(p.unlocked, 10) || 1),
            bestLevel: Math.max(0, parseInt(p.bestLevel, 10) || 0),
            bestEt: typeof p.bestEt === "number" && isFinite(p.bestEt) ? p.bestEt : null,
        };
    } catch (_) {
        return { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestEt: null };
    }
}

function saveProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schemaVersion: 1,
            unlocked: Math.max(1, p.unlocked | 0),
            bestLevel: Math.max(0, p.bestLevel | 0),
            bestEt: typeof p.bestEt === "number" && isFinite(p.bestEt) ? p.bestEt : null,
        }));
    } catch (_) { /* storage unavailable */ }
}

function clearOldProgress() {
    try { for (const k of OLD_KEYS) localStorage.removeItem(k); } catch (_) { /* ignore */ }
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    const me = playerIndex, opp = 1 - me;
    const isHost = !online || room.isHost;
    let roomData = room?.room || null;
    let state = null;
    let view = { s: null, recv: 0 };
    let destroyed = false;

    function wheel3DSVG(x, r, ref) {
        return `<g transform="translate(${x},${-r})">
            <ellipse rx="${r}" ry="${r}" fill="#1a1a1a" opacity="0.3"/>
            <circle r="${r}" fill="#2d3748"/>
            <circle r="${r - 1}" fill="#1f2937"/>
            <g${ref ? ` data-el="${ref}"` : ""}>
                <line x1="0" y1="${-(r - 3)}" x2="0" y2="${r - 3}" stroke="#9aa3af" stroke-width="2"/>
                <line x1="${-(r - 3)}" y1="0" x2="${r - 3}" y2="0" stroke="#9aa3af" stroke-width="2"/>
                <line x1="${-(r - 3) * 0.707}" y1="${-(r - 3) * 0.707}" x2="${(r - 3) * 0.707}" y2="${(r - 3) * 0.707}" stroke="#9aa3af" stroke-width="1.5"/>
                <line x1="${(r - 3) * 0.707}" y1="${-(r - 3) * 0.707}" x2="${-(r - 3) * 0.707}" y2="${(r - 3) * 0.707}" stroke="#9aa3af" stroke-width="1.5"/>
            </g>
            <circle r="3" fill="#6b7280"/>
            <circle r="2" fill="#9ca3af"/>
        </g>`;
    }

    function car3DSVG(v, color, p) {
        const B = {
            sedan: {
                body: "M-54,-8 C-54,-16 -50,-20 -40,-21 L-26,-22 L-14,-32 L16,-32 L28,-22 L46,-19 C52,-18 54,-14 54,-8 Z",
                glass: "M-12,-30 L14,-30 L24,-22 L-22,-22 Z",
                detail: `<path d="M-40,-18 L-30,-18 L-30,-14 L-40,-14 Z" fill="#1f2937" opacity="0.6"/>
                         <path d="M30,-16 L40,-16 L40,-12 L30,-12 Z" fill="#fbbf24" opacity="0.8"/>`,
                wf: 34, wr: -34, rf: 9, rr: 9
            },
            muscle: {
                body: "M-56,-8 L-54,-20 L-34,-22 L-24,-30 L2,-30 L12,-22 L50,-18 L56,-8 Z",
                glass: "M-22,-28 L0,-28 L8,-22 L-30,-22 Z",
                detail: `<path d="M-50,-18 L-40,-18 L-40,-14 L-50,-14 Z" fill="#1f2937" opacity="0.6"/>
                         <path d="M40,-16 L50,-16 L50,-12 L40,-12 Z" fill="#ef4444" opacity="0.9"/>
                         <rect x="-20" y="-18" width="40" height="2" fill="#1f2937" opacity="0.4"/>`,
                wf: 36, wr: -36, rf: 9, rr: 10
            },
            hatch: {
                body: "M-46,-8 L-44,-24 L-30,-32 L8,-32 L20,-22 L44,-18 L48,-8 Z",
                glass: "M-28,-30 L6,-30 L16,-22 L-38,-22 Z",
                detail: `<path d="M-36,-22 L-26,-22 L-26,-18 L-36,-18 Z" fill="#1f2937" opacity="0.6"/>
                         <path d="M28,-20 L38,-20 L38,-16 L28,-16 Z" fill="#10b981" opacity="0.8"/>`,
                wf: 30, wr: -30, rf: 8.5, rr: 8.5
            },
            dragster: {
                body: "M-50,-10 L-46,-16 L-10,-16 L2,-22 L14,-22 L20,-16 L58,-12 L58,-8 Z",
                glass: "M2,-21 L12,-21 L16,-16 L-2,-16 Z",
                detail: `<rect x="-52" y="-30" width="16" height="3" rx="1.5" fill="${color}"/>
                         <rect x="-46" y="-27" width="3" height="12" fill="${color}"/>
                         <path d="M50,-14 L58,-14 L58,-10 L50,-10 Z" fill="#f59e0b" opacity="0.9"/>`,
                wf: 44, wr: -38, rf: 6, rr: 13
            },
            ev: {
                body: "M-50,-8 C-52,-20 -40,-30 -16,-31 L10,-31 C30,-30 44,-22 50,-12 L50,-8 Z",
                glass: "M-30,-27 L12,-27 L26,-19 L-38,-19 Z",
                detail: `<path d="M-40,-24 L-30,-24 L-30,-20 L-40,-20 Z" fill="#1f2937" opacity="0.6"/>
                         <path d="M32,-17 L42,-17 L42,-13 L32,-13 Z" fill="#8b5cf6" opacity="0.9"/>
                         <circle cx="0" cy="-26" r="2" fill="#8b5cf6" opacity="0.7"/>`,
                wf: 32, wr: -32, rf: 9, rr: 9
            },
            roadster: {
                body: "M-52,-8 L-50,-16 L-20,-18 L-14,-24 L-2,-24 L4,-18 L44,-14 L52,-8 Z",
                glass: "M-12,-23 L-2,-23 L2,-18 L-16,-18 Z",
                detail: `<path d="M-40,-14 L-30,-14 L-30,-10 L-40,-10 Z" fill="#1f2937" opacity="0.6"/>
                         <path d="M30,-12 L40,-12 L40,-8 L30,-8 Z" fill="#64748b" opacity="0.8"/>`,
                wf: 34, wr: -34, rf: 8.5, rr: 8.5
            },
        }[v.body];

        let s = `<defs>
            <radialGradient id="shadow${p || ''}" cx="50%" cy="50%">
                <stop offset="0%" stop-color="#000" stop-opacity="0.3"/>
                <stop offset="100%" stop-color="#000" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="bodyGrad${p || ''}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${color}" stop-opacity="1"/>
                <stop offset="50%" stop-color="${color}" stop-opacity="0.9"/>
                <stop offset="100%" stop-color="${color}" stop-opacity="0.7"/>
            </linearGradient>
        </defs>`;

        s += `<ellipse cx="0" cy="4" rx="58" ry="6" fill="url(#shadow${p || ''})"/>`;

        if (p) s += `<g data-el="${p}lines" opacity="0" stroke="#c3c9d2" stroke-width="2" stroke-linecap="round">
            <line x1="-62" y1="-18" x2="-84" y2="-18"/>
            <line x1="-60" y1="-10" x2="-92" y2="-10"/>
            <line x1="-58" y1="-2" x2="-100" y2="-2"/>
        </g>`;

        s += `<g${p ? ` data-el="${p}tilt"` : ""}>`;
        s += `<path d="${B.body}" fill="url(#bodyGrad${p || ''})" stroke="#1f2937" stroke-width="1"/>`;
        s += `<path d="${B.glass}" fill="#ffffff" opacity="0.45" stroke="#1f2937" stroke-width="0.5"/>`;
        s += B.detail;
        s += wheel3DSVG(B.wf, B.rf, p ? p + "wf" : "") + wheel3DSVG(B.wr, B.rr, p ? p + "wr" : "");

        if (p) s += `<g data-el="${p}exhaust" opacity="0"></g>`;

        s += `</g>`;

        if (p) s += `<text data-el="${p}lab" x="0" y="-50" font-size="11" font-weight="700" fill="#fff" text-anchor="middle" style="text-shadow: 0 2px 4px rgba(0,0,0,0.5)"></text>`;

        return s;
    }

    function treeSVG(lane) {
        const top = LANE_TOP[lane] + 8, cx = 35;
        let s = `<defs>
            <linearGradient id="treeGrad${lane}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#ffffff"/>
                <stop offset="100%" stop-color="#e5e7eb"/>
            </linearGradient>
        </defs>`;
        s += `<rect x="24" y="${top}" width="22" height="90" rx="5" fill="url(#treeGrad${lane})" stroke="#d1d5db" stroke-width="2"/>`;

        const bulb = (cy, key, color) => `
            <circle data-el="t${lane}${key}" cx="${cx}" cy="${cy}" r="5.5" fill="#e5e7eb" stroke="#9ca3af" stroke-width="2"/>
            <circle cx="${cx}" cy="${cy}" r="3.5" fill="${color}" opacity="0" data-el="t${lane}${key}glow"/>`;

        s += bulb(top + 13, "a1", "#f59e0b") + bulb(top + 29, "a2", "#f59e0b") + bulb(top + 45, "a3", "#f59e0b") + bulb(top + 63, "g", "#10b981") + bulb(top + 79, "r", "#ef4444");
        return s;
    }

    function trackSVG() {
        let s = `<defs>
            <linearGradient id="skyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#87ceeb"/>
                <stop offset="100%" stop-color="#e0f2fe"/>
            </linearGradient>
            <linearGradient id="roadGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#4b5563"/>
                <stop offset="100%" stop-color="#1f2937"/>
            </linearGradient>
            <filter id="blur" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="2"/>
            </filter>
        </defs>`;

        s += `<rect x="0" y="0" width="${VB_W}" height="${VB_H}" fill="url(#skyGrad)"/>`;
        s += `<g data-el="far" filter="url(#blur)">`;
        for (let i = 0; i < 40; i++) {
            const x = i * 160 + ((i * 53) % 70), w = 70 + ((i * 37) % 90), h = 26 + ((i * 29) % 78);
            s += `<rect x="${x}" y="${140 - h}" width="${w}" height="${h}" fill="#cbd5e1" opacity="0.6"/>`;
        }
        s += `</g><line x1="0" y1="140" x2="${VB_W}" y2="140" stroke="#94a3b8" stroke-width="2"/>`;

        s += `<g data-el="mid">`;
        for (let x = 80; x < 3600; x += 460)
            s += `<line x1="${x}" y1="150" x2="${x}" y2="78" stroke="#64748b" stroke-width="4"/>
                  <rect x="${x - 14}" y="72" width="28" height="7" rx="2" fill="#475569"/>`;
        s += `</g>`;

        s += `<rect x="0" y="150" width="${VB_W}" height="102" fill="url(#roadGrad)"/>
              <rect x="0" y="276" width="${VB_W}" height="102" fill="url(#roadGrad)"/>`;

        s += `<g data-el="world">`;
        [242, 368].forEach((y) => {
            for (let x = 0; x < WORLD; x += 64)
                s += `<rect x="${x}" y="${y}" width="30" height="4" rx="2" fill="#fbbf24" opacity="0.8"/>`;
        });

        [[60 / 1320, "60 FT"], [330 / 1320, "330 FT"], [0.5, "1/8 MI"], [1000 / 1320, "1000 FT"]].forEach((m) => {
            const x = (START + m[0] * SPAN).toFixed(1);
            s += `<line x1="${x}" y1="150" x2="${x}" y2="160" stroke="#fbbf24" stroke-width="3"/>
                  <line x1="${x}" y1="276" x2="${x}" y2="286" stroke="#fbbf24" stroke-width="3"/>
                  <text x="${x}" y="146" font-size="10" font-weight="700" fill="#fbbf24" text-anchor="middle">${m[1]}</text>`;
        });

        s += `<rect x="${START - 4}" y="150" width="4" height="102" fill="#ef4444"/>
              <rect x="${START - 4}" y="276" width="4" height="102" fill="#ef4444"/>`;

        s += treeSVG(0) + treeSVG(1);

        [[150, 252], [276, 378]].forEach((seg) => {
            for (let y = seg[0]; y < seg[1]; y += 12)
                for (let c = 0; c < 2; c++) {
                    const on = ((y - seg[0]) / 12 + c) % 2 === 0;
                    s += `<rect x="${FINISH + c * 9}" y="${y}" width="9" height="${Math.min(12, seg[1] - y)}" fill="${on ? "#111827" : "#ffffff"}"/>`;
                }
        });

        s += `<text x="${FINISH + 9}" y="146" font-size="11" font-weight="900" fill="#ef4444" text-anchor="middle">FINISH</text>`;

        for (let x = 200; x < WORLD; x += 300)
            s += `<rect x="${x}" y="386" width="4" height="12" fill="#9ca3af"/>`;

        s += `</g>`;
        s += `<g data-el="carBox0"></g><g data-el="carBox1"></g>`;
        s += `<g data-el="particles0"></g><g data-el="particles1"></g>`;

        return s;
    }

    const statRow = (label, f) =>
        `<span class="ds-stat"><i>${label}</i><span class="ds-stat-track"><span style="width:${Math.round(clamp(f, 0.08, 1) * 100)}%"></span></span></span>`;

    const vehCards = VEHICLES.map((v) =>
        `<button class="ds-veh" type="button" data-veh="${v.id}">
      <svg viewBox="-62 -44 124 50" aria-hidden="true">${car3DSVG(v, v.color, "")}</svg>
      <b>${v.name}</b>
      <span class="ds-veh-tag">${v.tag}</span>
      <div class="ds-specs">
        <span class="ds-spec-item"><strong>${v.specs.hp}</strong> HP</span>
        <span class="ds-spec-item"><strong>${v.specs.weight}</strong> lbs</span>
        <span class="ds-spec-item"><strong>${v.specs.drivetrain}</strong></span>
      </div>
      ${statRow("AKSEL", v.rise[0] / 1.3)}${statRow("KONTROL", (v.band[1] - v.band[0]) / 0.16)}${statRow("TOP", (v.top - 118) / 52)}
      <em>ET ${v.base.toFixed(2)}s · ${v.gears} gigi · ${v.specs.year}</em>
    </button>`).join("");

    const CHEATS = [
        ["autoLaunch", "Auto Launch", "Start otomatis ~0.10s setelah hijau"],
        ["autoShift", "Auto Shift", "Shift otomatis di tengah zona perfect"],
        ["slowRev", "Slow Revs", "RPM naik 45% lebih lambat"],
        ["wideBand", "Wide Band", "Zona perfect diperlebar"],
        ["nitro", "Nitro", "Potong ET 0.35s"],
    ];

    const ui = createGameShell(root, {
        prefix: "ds",
        category: context.category || META.category,
        hud: { hiddenChips: ["lap", "time", "pos", "pen"] },
        info: [
            { key: "level", label: "LVL", value: "1", el: "levelTag" },
            { key: "target", label: "TGT", value: "-", el: "targetTag" },
            { key: "best", label: "BEST", value: "-", el: "bestTag" },
            { raw: '<span class="gui-chip" data-el="weatherTag">Cerah</span>' },
            { raw: '<span class="gui-chip ds-status"><i></i><span data-status>Siap</span></span>' },
            { raw: '<span class="gui-chip ds-cheat-flag" data-el="cheatTag" hidden>CHEAT</span>' },
            { raw: '<div class="ds-gauges"><span class="ds-gauge ds-gauge-rpm"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="none" stroke="#e5e7eb" stroke-width="8"/><circle cx="50" cy="50" r="45" fill="none" stroke="#10b981" stroke-width="8" stroke-dasharray="283" stroke-dashoffset="283" data-el="rpmArc" transform="rotate(-90 50 50)"/><line x1="50" y1="50" x2="50" y2="15" stroke="#ef4444" stroke-width="3" data-el="needle" transform="rotate(0 50 50)"/></svg><span class="ds-gauge-label">RPM</span><b data-el="rpmVal">0</b></span></div>' },
            { raw: '<span class="gui-chip ds-gear-display"><span>GEAR</span><b data-el="gearVal" class="ds-gear-num">–</b></span>' },
            { key: "rt", label: "RT", value: "–", el: "rtVal" },
            { raw: '<span class="gui-chip ds-speed"><span>MPH</span><b data-el="mphVal">0</b></span>' },
            { key: "et", label: "ET", value: "0.00", el: "etVal" },
            { raw: '<span class="gui-chip ds-opp"><span data-el="oppLab">LAWAN</span> <b data-el="oppVal">–</b></span>' },
        ],
        controls: [
            { label: "GO", icon: "play", attrs: ' data-act aria-label="Action" title="Action (Space)"' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                const track = mk("div", { class: "ds-track", "data-track": "", "data-el": "track" }, board);
                mk("svg", { viewBox: `0 0 ${VB_W} ${VB_H}`, preserveAspectRatio: "xMinYMid slice", "data-el": "svg", "aria-hidden": "true" }, track);
                const banner = mk("div", { class: "ds-banner", "data-el": "banner", hidden: "" }, track);
                mk("b", { "data-el": "bTitle" }, banner);
                mk("span", { "data-el": "bSub" }, banner);
                const prog = mk("div", { class: "ds-prog" }, board);
                mk("i", { "data-el": "dotMe" }, prog);
                mk("i", { "data-el": "dotOpp" }, prog);
                return { track };
            },
        },
        overlays: {
            pick: {
                title: "Pilih Kendaraan",
                headExtra: '<span class="gui-tag" data-el="pickWait"></span>',
                body: `<div class="gui-grid ds-veh-grid">${vehCards}</div>`,
            },
            cheat: {
                title: "Cheat",
                closeLabel: "Close", closeAction: "close-cheats",
                toggles: CHEATS.map(([k, name, d]) => ({ key: "cheat", value: k, label: name + " — " + d })),
                note: "Hanya berlaku saat bermain melawan bot.",
            },
            over: {
                title: '<span class="ds-over-title" data-el="overTitle"></span>',
                body: '<span class="ds-over-score" data-el="overScore"></span>' +
                    '<ul class="ds-log" data-el="overLog"></ul>' +
                    '<span class="ds-note" data-el="overBest"></span>',
                actions: [
                    { label: "Level Berikutnya", variant: "gui-primary", attrs: ' data-nextlevel data-el="nextBtn"' },
                    { label: "Coba Lagi", variant: "gui-primary", attrs: ' data-rematch data-el="rematchBtn"' },
                    { label: "Ganti Kendaraan", attrs: ' data-repick data-el="repickBtn"' },
                ],
            },
            pause: {
                title: "Paused",
                primary: "Resume", primaryAction: "resume",
            },
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            '<span class="gui-kbd">Space</span> / klik lintasan: stage → launch → shift → lanjut ronde',
                            '<span class="gui-kbd">H</span> panduan · <span class="gui-kbd">C</span> cheat · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> jeda · <span class="gui-kbd">R</span> ulang',
                        ]
                    },
                    {
                        title: "Mobile", items: [
                            "Tap lintasan atau tombol ACTION di HUD untuk aksi yang sama.",
                        ]
                    },
                    {
                        title: "Aturan", items: [
                            "Mode AI: 100 level campaign handcrafted, lalu level 101+ endless generator.",
                            "Setiap level punya lawan, target ET, cuaca, dan obstacle terkurasi.",
                            "Pilih kendaraan, stage, tunggu hijau, lalu shift di zona RPM yang tepat.",
                            "Menang jika ET-mu lebih cepat dari lawan; kejar target ET untuk tantangan ekstra.",
                            "Mode room: best of 3 seperti sebelumnya. Cheat hanya berlaku saat melawan bot.",
                        ]
                    },
                ],
                note: "Tekan H untuk membuka panduan ini lagi",
                primary: "Got it", primaryAction: "help-close",
            },
        },
    });

    const actLabel = root.querySelector('[data-gui-controls] [data-act] .gui-btn-label');
    if (actLabel) actLabel.dataset.el = "actLabel";

    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-el="svg"]');
    svgEl.innerHTML = trackSVG();
    const E = {};
    root.querySelectorAll("[data-el]").forEach((n) => { E[n.dataset.el] = n; });
    const statusEl = $("[data-status]");
    const trackEl = $("[data-track]");
    const ovPick = $('[data-ov="pick"]'), ovOver = $('[data-ov="over"]');
    const ovCheat = online ? null : $('[data-ov="cheat"]');
    const ovPause = $('[data-ov="pause"]'), ovHelp = $('[data-ov="help"]');
    const cheatsBtn = $('[data-cheats]'), pauseBtn = $('[data-pause]');
    const vehBtns = Array.from(root.querySelectorAll("[data-veh]"));
    const perfNow = () => performance.now();
    let timeShift = 0;
    const now = () => frozen ? freezeAt - timeShift : perfNow() - timeShift;

    const cheats = { autoLaunch: false, autoShift: false, slowRev: false, wideBand: false, nitro: false };
    let cheatsOpen = false, helpOpen = true, paused = false;
    let frozen = false, freezeAt = 0, resultLeft = 0, resultDueAt = 0;
    const isFrozen = () => paused || helpOpen || cheatsOpen;
    let botPlan = null;
    let resultTimer = null, raf = null, lastT = perfNow(), lastPub = 0;
    let carRefs = [null, null], carSig = "";
    let disp = [{ p: 0, rpm: 0, mph: 0 }, { p: 0, rpm: 0, mph: 0 }];
    let wheelDeg = [0, 0];
    let particles = [[], []];
    clearOldProgress();
    let campaignProgress = online ? { schemaVersion: 1, unlocked: 1, bestLevel: 0, bestEt: null } : loadProgress();
    saveProgress(campaignProgress);
    let campaignLevelNum = online ? 1 : Math.max(1, campaignProgress.unlocked | 0);
    let campaignLevel = online ? null : levelById(campaignLevelNum);
    let bestEt = campaignProgress.bestEt, lastLogLen = 0;

    const myName = (playerName || "KAMU").toUpperCase().slice(0, 10);
    const oppName = () => online ? "LAWAN" : (campaignLevel ? (VEHICLES.find(v => v.id === (campaignLevel.opponent.vehicle || campaignLevel.opponent))?.name || "RIVAL").toUpperCase().slice(0, 10) : "TURBO");
    const vehOf = (i, st) => VEHICLES.find((v) => v.id === (st || state).vehicles[i]) || null;
    const anyCheat = () => Object.values(cheats).some(Boolean);
    const wideFor = (i) => !online && i === 0 && cheats.wideBand;
    const winsNeeded = () => online ? 2 : 1;
    const curLevel = () => online ? null : campaignLevel;
    const levelWeather = () => curLevel()?.weather || WEATHER.clear;
    const levelObstacle = () => curLevel()?.obstacle || OBSTACLE.none;

    function createParticle(lane, x, y, type = 'exhaust') {
        return {
            x, y, vx: -2 - Math.random() * 3, vy: -0.5 - Math.random() * 1,
            life: 1, decay: 0.02 + Math.random() * 0.02,
            size: 3 + Math.random() * 3,
            type
        };
    }

    function updateParticles(lane, dt) {
        const p = particles[lane];
        for (let i = p.length - 1; i >= 0; i--) {
            const part = p[i];
            part.x += part.vx * dt / 16;
            part.y += part.vy * dt / 16;
            part.life -= part.decay * dt / 16;
            if (part.life <= 0) p.splice(i, 1);
        }
    }

    function renderParticles(lane) {
        const container = E['particles' + lane];
        if (!container) return;
        const p = particles[lane];
        let svg = '';
        for (const part of p) {
            const opacity = part.life * 0.6;
            const color = part.type === 'exhaust' ? '#9ca3af' : '#fbbf24';
            svg += `<circle cx="${part.x}" cy="${part.y}" r="${part.size * part.life}" fill="${color}" opacity="${opacity}"/>`;
        }
        container.innerHTML = svg;
    }

    function scheduleResult(ms) {
        if (!isHost) return;
        resultDueAt = now() + ms;
        if (resultTimer) clearTimeout(resultTimer);
        resultTimer = setTimeout(() => {
            resultTimer = null; resultDueAt = 0; resultLeft = 0;
            advance();
        }, ms);
    }

    function syncFreeze() {
        const shouldFreeze = isFrozen();
        if (shouldFreeze === frozen) return;
        if (shouldFreeze) {
            freezeAt = perfNow();
            if (resultTimer) {
                clearTimeout(resultTimer); resultTimer = null;
                resultLeft = Math.max(0, resultDueAt - now());
                resultDueAt = 0;
            }
        } else {
            const held = perfNow() - freezeAt;
            if (held > 0) timeShift += held;
            lastT = perfNow();
            if (resultLeft > 0 && state && state.phase === "result") scheduleResult(resultLeft);
            resultLeft = 0;
        }
        frozen = shouldFreeze;
    }

    function setPause(on) {
        paused = Boolean(on);
        if (paused) cheatsOpen = false;
        syncFreeze(); render(0);
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze(); render(0);
    }

    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { paused = false; helpOpen = false; }
        syncFreeze(); render(0);
    }

    function closeTopOverlay() {
        if (helpOpen) { toggleHelp(false); return true; }
        if (cheatsOpen) { toggleCheats(false); return true; }
        if (paused) { setPause(false); return true; }
        return false;
    }

    function restartMatch() {
        if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
        resultDueAt = 0; resultLeft = 0;
        helpOpen = false; cheatsOpen = false; paused = false;
        disp = [{ p: 0, rpm: 0, mph: 0 }, { p: 0, rpm: 0, mph: 0 }];
        wheelDeg = [0, 0]; carSig = ""; particles = [[], []];
        if (online) { submitAction({ type: "rematch" }); syncFreeze(); render(0); return; }
        state = newMatch(state && state.phase !== "pick" ? state.vehicles : null);
        botPlan = null;
        publish(true);
        syncFreeze(); render(0);
    }

    function freshRun() {
        return { launched: false, fs: false, rt: null, gear: 1, rpm: 0, shifts: [], simMs: 0, ts: 1, pin: 0, et: null, p: 0, mph: 0, done: false };
    }

    function roundFields() {
        return {
            first: Math.random() < 0.5 ? 0 : 1,
            stagger: 200 + Math.random() * 140,
            hold: Math.random() * 500,
            staged: [false, false], treeT0: 0, greenAt: [0, 0],
            run: [freshRun(), freshRun()], result: null,
        };
    }

    function oppVehicleId() {
        if (online) return VEHICLES[(Math.random() * VEHICLES.length) | 0].id;
        const o = campaignLevel?.opponent;
        const id = typeof o === "string" ? o : o?.vehicle;
        return VEHICLES.some(v => v.id === id) ? id : "sedan";
    }

    function newMatch(vehicles) {
        const seats = Math.random() < 0.5 ? [0, 1] : [1, 0];
        const oppId = online ? (vehicles ? vehicles[1] : VEHICLES[(Math.random() * VEHICLES.length) | 0].id) : oppVehicleId();
        const myVeh = vehicles ? vehicles[0] : null;
        const vs = [myVeh, oppId];
        return Object.assign({
            v: 2, t: 0,
            phase: myVeh ? "stage" : "pick",
            round: 1, wins: [0, 0], log: [], seats,
            vehicles: vs,
            ready: [!!myVeh, true],
            campaign: !online ? { level: campaignLevelNum, targetEt: campaignLevel?.targetEt ?? null, name: campaignLevel?.name || "", weather: campaignLevel?.weather?.id || "clear", obstacle: campaignLevel?.obstacle?.id || "none" } : null,
        }, roundFields());
    }

    function makeBotPlan() {
        const v = vehOf(1); if (!v) return null;
        const rng = mulberry32((Math.random() * 0x7fffffff) | 0);
        const lvl = curLevel();
        const skill = !online && lvl ? clamp(typeof lvl.opponent === "object" && lvl.opponent.skill ? lvl.opponent.skill : (0.45 + Math.min(0.45, (lvl.id - 1) * 0.004)), 0.2, 0.99) : 0.65;
        const targets = [];
        for (let k = 0; k < v.gears - 1; k++) {
            const roll = rng();
            const perfectChance = 0.25 + skill * 0.55;
            const goodChance = perfectChance + (1 - skill) * 0.35;
            let f;
            if (roll < perfectChance) f = (v.band[0] + v.band[1]) / 2 + (rng() - 0.5) * 0.02;
            else if (roll < goodChance) f = rng() < 0.5 ? v.green[0] + 0.02 + rng() * 0.03 : v.green[1] - 0.02 - rng() * 0.03;
            else if (roll < goodChance + 0.08) f = 0.955 + rng() * 0.04;
            else f = Math.max(0.5, v.green[0] - 0.05 - rng() * 0.07);
            targets.push(Math.min(0.999, f));
        }
        const rtBase = 220 - skill * 90;
        return { rt: Math.max(110, rtBase + rng() * (120 - skill * 60)), targets };
    }

    function publish(force) {
        if (!state) return;
        state.t = now();
        view = { s: state, recv: now() };
        if (online && room.isHost && (force || state.t - lastPub > 90)) {
            lastPub = state.t;
            room.publishState(state).catch(console.warn);
        }
    }

    function etCalc(i) {
        const v = vehOf(i), r = state.run[i];
        let pen = 0;
        for (const q of r.shifts) pen += v.pen[q] || 0;
        const nitro = !online && i === 0 && cheats.nitro ? 0.35 : 0;
        const w = levelWeather(), ob = levelObstacle();
        const envPen = (1 - (w.grip || 1)) * 1.2 + (ob.rpmDrag || 0) * 0.8 + (i === me ? (ob.launchPenalty || 0) * 0.3 : (ob.launchPenalty || 0) * 0.15);
        return Math.max(7.6, v.base + Math.max(0, ((r.rt ?? 150) - 150) / 1000) + pen + envPen - nitro);
    }

    function beginTree() {
        state.treeT0 = now();
        const base = state.treeT0 + GREEN_BASE + state.hold;
        state.greenAt[state.first] = base;
        state.greenAt[1 - state.first] = base + state.stagger;
        botPlan = online ? null : makeBotPlan();
        state.phase = "tree";
        publish(true);
    }

    function doLaunch(i, rt) {
        const r = state.run[i], v = vehOf(i);
        r.launched = true; r.rt = rt; r.rpm = v.launch; r.gear = 1; r.simMs = 0; r.ts = 1; r.pin = 0;
        if (state.phase === "tree") state.phase = "run";
        publish(true);
    }

    function doShift(i, q) {
        const r = state.run[i], v = vehOf(i);
        if (r.shifts.length >= v.gears - 1) return;
        r.shifts.push(q); r.gear += 1; r.rpm = v.drop; r.pin = 0;
        if (r.shifts.length === v.gears - 1) r.et = etCalc(i);
        publish(true);
    }

    function saveCampaignResult(winner) {
        if (online) return;
        const won = winner === me;
        const myEt = state.run[me].et;
        if (typeof myEt === "number" && (bestEt === null || myEt < bestEt)) bestEt = myEt;
        if (won) {
            campaignProgress.bestLevel = Math.max(campaignProgress.bestLevel || 0, campaignLevelNum);
            campaignProgress.unlocked = Math.max(campaignProgress.unlocked || 1, campaignLevelNum + 1);
        }
        if (typeof bestEt === "number") campaignProgress.bestEt = bestEt;
        saveProgress(campaignProgress);
    }

    function endRound(winner, reason) {
        state.result = { winner, reason, ets: [state.run[0].et, state.run[1].et] };
        state.wins[winner] += 1;
        state.log.push({ r: state.round, e: [state.run[0].et, state.run[1].et], w: winner, fs: reason === "fs" ? 1 - winner : null });
        saveCampaignResult(winner);
        state.phase = "result";
        publish(true);
        scheduleResult(RESULT_MS);
    }

    function falseStart(i) {
        state.run[i].fs = true;
        endRound(1 - i, "fs");
    }

    function finishRound() {
        endRound(state.run[0].et <= state.run[1].et ? 0 : 1, "et");
    }

    function advance() {
        if (!state || state.phase !== "result") return;
        if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
        const need = winsNeeded();
        if (state.wins[0] >= need || state.wins[1] >= need) state.phase = "over";
        else { state.round += 1; Object.assign(state, roundFields()); state.phase = "stage"; }
        publish(true);
    }

    function applyAction(a, actor) {
        if (!state || !a || typeof a.type !== "string") return;
        if (actor !== 0 && actor !== 1) return;
        const r = state.run[actor];
        switch (a.type) {
            case "pick": {
                if (state.phase !== "pick" || state.ready[actor]) return;
                if (!VEHICLES.some((v) => v.id === a.vehicle)) return;
                state.vehicles[actor] = a.vehicle; state.ready[actor] = true;
                if (state.ready[0] && state.ready[1]) state.phase = "stage";
                publish(true); break;
            }
            case "stage": {
                if (state.phase !== "stage" || state.staged[actor]) return;
                state.staged[actor] = true;
                if (!online) state.staged[1] = true;
                if (state.staged[0] && state.staged[1]) beginTree(); else publish(true);
                break;
            }
            case "launch": {
                if ((state.phase !== "tree" && state.phase !== "run") || r.launched || r.fs) return;
                const rt = now() - state.greenAt[actor];
                if (rt < 0) falseStart(actor); else doLaunch(actor, rt);
                break;
            }
            case "shift": {
                const v = vehOf(actor);
                if (state.phase !== "run" || !r.launched || r.done || !v) return;
                if (r.shifts.length >= v.gears - 1) return;
                doShift(actor, shiftQuality(r.rpm, v, wideFor(actor)));
                break;
            }
            case "next": if (state.phase === "result") advance(); break;
            case "nextlevel": {
                if (state.phase !== "over" || online) break;
                if (state.wins[me] >= winsNeeded()) campaignLevelNum = Math.max(1, campaignLevelNum + 1);
                campaignLevel = levelById(campaignLevelNum);
                state = newMatch(state.vehicles);
                publish(true);
                break;
            }
            case "rematch": if (state.phase === "over") {
                if (!online) campaignLevel = levelById(campaignLevelNum);
                state = newMatch(state.vehicles);
                publish(true);
            } break;
            case "repick": if (state.phase === "over") {
                if (!online) campaignLevel = levelById(campaignLevelNum);
                state = newMatch(null);
                publish(true);
            } break;
        }
    }

    function submitAction(a) {
        if (online && !room.isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, playerIndex);
    }

    function contextAction() {
        const s = view.s;
        if (!s) return;
        const r = s.run[me];
        if (s.phase === "stage") submitAction({ type: "stage" });
        else if (s.phase === "tree" || (s.phase === "run" && !r.launched && !r.fs)) submitAction({ type: "launch" });
        else if (s.phase === "run") submitAction({ type: "shift" });
        else if (s.phase === "result") submitAction({ type: "next" });
        else if (s.phase === "over") {
            if (!online && s.wins[me] >= winsNeeded()) submitAction({ type: "nextlevel" });
            else submitAction({ type: "rematch" });
        }
    }

    function stepRunner(i, dt) {
        const r = state.run[i], v = vehOf(i);
        if (!r.launched || r.fs || r.done || !v) return;
        if (r.et !== null) r.ts += (3.2 - r.ts) * Math.min(1, dt / 420);
        const sdt = dt * r.ts;
        r.simMs += sdt;
        const w = levelWeather(), ob = levelObstacle();
        const envMul = (w.grip || 1) * (1 - (ob.rpmDrag || 0) * 0.3);
        const mul = (!online && i === 0 && cheats.slowRev ? 0.55 : 1) * envMul;
        if (r.shifts.length < v.gears - 1) {
            r.rpm = Math.min(1, r.rpm + (v.rise[r.gear - 1] * mul * sdt) / 1000);
            if (r.rpm >= 1) { r.pin += sdt; if (r.pin >= PIN_MS) doShift(i, "late"); }
            else r.pin = 0;
        } else {
            r.rpm = Math.min(1, r.rpm + (v.rise[v.gears - 1] * mul * sdt) / 1000);
        }
        const est = r.et !== null ? r.et : etCalc(i);
        r.p = Math.min(1, r.simMs / (est * 1000));
        const topAdj = Math.max(70, v.top - (est - v.base) * 8);
        r.mph = Math.round(22 + (topAdj - 22) * r.p);
        if (r.et !== null && r.simMs >= r.et * 1000) { r.done = true; r.p = 1; }
    }

    function simTick(dt) {
        const t = now();
        if (state.phase === "tree" || state.phase === "run") {
            for (let i = 0; i < 2; i++) {
                const r = state.run[i];
                if (r.launched || r.fs || !state.greenAt[i]) continue;
                if (!online && i === 1 && botPlan) {
                    if (t >= state.greenAt[1] + botPlan.rt) doLaunch(1, botPlan.rt);
                } else if (!online && i === 0 && cheats.autoLaunch) {
                    if (t >= state.greenAt[0] + 95) doLaunch(0, 95 + Math.random() * 40);
                } else if (t > state.greenAt[i] + AUTO_SLEEP) {
                    doLaunch(i, AUTO_SLEEP);
                }
            }
            for (let i = 0; i < 2; i++) {
                stepRunner(i, dt);
                const r = state.run[i], v = vehOf(i);
                if (!r.launched || r.done || !v || r.shifts.length >= v.gears - 1) continue;
                if (!online && i === 1 && botPlan && r.rpm >= botPlan.targets[r.shifts.length])
                    doShift(1, shiftQuality(r.rpm, v, false));
                else if (!online && i === 0 && cheats.autoShift && r.rpm >= (v.band[0] + v.band[1]) / 2)
                    doShift(0, "perfect");
            }
            if (state.phase === "run" && state.run[0].done && state.run[1].done) finishRound();
            publish(false);
        }
    }

    const setTxt = (el, s) => { if (el && el.__v !== s) { el.__v = s; el.textContent = s; } };
    const setAttr = (el, k, v) => { if (el) el.setAttribute(k, v); };
    const BULB = { a: "#f59e0b", g: "#10b981", r: "#ef4444" };

    function bulb(lane, key, on, kind) {
        const el = E["t" + lane + key];
        const glow = E["t" + lane + key + "glow"];
        setAttr(el, "fill", on ? BULB[kind] : "#e5e7eb");
        setAttr(el, "stroke", on ? BULB[kind] : "#9ca3af");
        if (glow) setAttr(glow, "opacity", on ? "0.6" : "0");
    }

    function rebuildCars(s) {
        const sig = s.vehicles.join("|");
        if (sig === carSig) return;
        carSig = sig;
        for (let i = 0; i < 2; i++) {
            const box = E["carBox" + i], v = vehOf(i, s);
            if (!v) { box.innerHTML = ""; carRefs[i] = null; continue; }
            const color = i === 1 && s.vehicles[1] === s.vehicles[0] ? "#9ca3af" : v.color;
            box.innerHTML = car3DSVG(v, color, "c" + i);
            const q = (n) => box.querySelector('[data-el="' + n + '"]');
            carRefs[i] = { tilt: q("c" + i + "tilt"), wf: q("c" + i + "wf"), wr: q("c" + i + "wr"), lines: q("c" + i + "lines"), lab: q("c" + i + "lab"), exhaust: q("c" + i + "exhaust"), color };
        }
        lastLogLen = 0;
    }

    function syncOverlays() {
        syncFreeze();
        const phase = view.s ? view.s.phase : "pick";
        const blocked = cheatsOpen || helpOpen || paused;
        ovPick.hidden = phase !== "pick" || blocked;
        ovOver.hidden = phase !== "over" || blocked;
        if (ovCheat) ovCheat.hidden = !cheatsOpen || helpOpen;
        ovPause.hidden = !paused || cheatsOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        if (pauseBtn) {
            const pl = pauseBtn.querySelector(".gui-btn-label");
            if (pl) setTxt(pl, paused ? "Resume" : "Pause");
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
            const iconName = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== iconName) {
                const icon = pauseBtn.querySelector("svg");
                if (icon) icon.outerHTML = iconSVG(iconName, { size: 14 });
                pauseBtn.dataset.iconState = iconName;
            }
        }
        if (cheatsBtn && !online) cheatsBtn.classList.toggle("on", anyCheat());
    }

    function render(dt) {
        syncOverlays();
        const s = view.s;
        if (!s) { setTxt(statusEl, "Menghubungkan…"); return; }
        const estNow = s.t + (now() - view.recv);
        rebuildCars(s);

        if (s.log.length < lastLogLen) lastLogLen = 0;
        if (s.log.length > lastLogLen) {
            for (let k = lastLogLen; k < s.log.length; k++) {
                const et = s.log[k].e[me];
                if (typeof et === "number" && (bestEt === null || et < bestEt)) {
                    bestEt = et;
                    try { localStorage.setItem(META.bestKey, String(bestEt)); } catch (e) { }
                }
            }
            lastLogLen = s.log.length;
        }

        const k = Math.min(1, dt / 110);
        for (let i = 0; i < 2; i++) {
            const r = s.run[i], d = disp[i];
            if (!r.launched && r.simMs === 0) { d.p = 0; d.rpm = 0; d.mph = 0; }
            else { d.p += (r.p - d.p) * k; d.rpm += (r.rpm - d.rpm) * k; d.mph += (r.mph - d.mph) * k; }
            wheelDeg[i] += (40 + disp[i].mph * 5.2) * dt / 1000;

            if (r.launched && !r.done) {
                const lane = s.seats[i];
                const cam = clamp(START + disp[me].p * SPAN - NOSE_OFF - CAM_LEAD, 0, WORLD - VB_W);
                const x = START + disp[i].p * SPAN - NOSE_OFF - cam - 60;
                const y = GROUND[lane];

                if (Math.random() < 0.3) {
                    particles[i].push(createParticle(i, x, y, 'exhaust'));
                }
                updateParticles(i, dt);
            }
        }

        const cam = clamp(START + disp[me].p * SPAN - NOSE_OFF - CAM_LEAD, 0, WORLD - VB_W);
        setAttr(E.far, "transform", `translate(${(-cam * 0.25).toFixed(1)},0)`);
        setAttr(E.mid, "transform", `translate(${(-cam * 0.55).toFixed(1)},0)`);
        setAttr(E.world, "transform", `translate(${(-cam).toFixed(1)},0)`);

        for (let i = 0; i < 2; i++) {
            const box = E["carBox" + i], cr = carRefs[i], r = s.run[i];
            if (!cr) { setAttr(box, "visibility", "hidden"); continue; }
            setAttr(box, "visibility", "visible");
            const lane = s.seats[i];
            const x = START + disp[i].p * SPAN - NOSE_OFF - cam;
            setAttr(box, "transform", `translate(${x.toFixed(1)},${GROUND[lane]})`);
            const tilt = r.launched && r.simMs < 600 ? -4 * (1 - r.simMs / 600) : 0;
            setAttr(cr.tilt, "transform", `rotate(${tilt.toFixed(2)} -34 0)`);
            setAttr(cr.wf, "transform", `rotate(${(wheelDeg[i] % 360).toFixed(0)})`);
            setAttr(cr.wr, "transform", `rotate(${((wheelDeg[i] * 0.94) % 360).toFixed(0)})`);
            setAttr(cr.lines, "opacity", r.launched && !r.done ? clamp((disp[i].mph - 60) / 160, 0, 0.6).toFixed(2) : "0");
            setTxt(cr.lab, (i === me ? myName : oppName()) + " · P" + (s.seats[i] + 1));

            renderParticles(i);
        }

        for (let i = 0; i < 2; i++) {
            const lane = s.seats[i], r = s.run[i];
            const live = s.phase === "tree" || s.phase === "run" || s.phase === "result";
            const amber = s.phase === "tree";
            bulb(lane, "a1", amber && estNow >= s.treeT0 + AMBERS[0], "a");
            bulb(lane, "a2", amber && estNow >= s.treeT0 + AMBERS[1], "a");
            bulb(lane, "a3", amber && estNow >= s.treeT0 + AMBERS[2], "a");
            bulb(lane, "g", live && !r.fs && s.greenAt[i] > 0 && estNow >= s.greenAt[i], "g");
            bulb(lane, "r", r.fs, "r");
        }

        const mv = vehOf(me, s), mr = s.run[me], orr = s.run[opp];

        const rpmArc = E.rpmArc;
        if (rpmArc) {
            const circumference = 283;
            const offset = circumference - (disp[me].rpm * circumference);
            setAttr(rpmArc, "stroke-dashoffset", offset.toFixed(1));
        }

        const needle = E.needle;
        if (needle) {
            const angle = -135 + disp[me].rpm * 270;
            setAttr(needle, "transform", `rotate(${angle} 50 50)`);
        }

        setTxt(E.rpmVal, String(Math.round(disp[me].rpm * 8000)));
        setTxt(E.gearVal, mv ? mr.gear + "/" + mv.gears : "–");
        setTxt(E.rtVal, mr.fs ? "FS" : mr.rt === null ? "–" : (mr.rt / 1000).toFixed(3) + "s");
        E.rtVal.style.color = mr.fs ? "#dc2626" : "";
        setTxt(E.mphVal, String(Math.round(disp[me].mph)));
        const simEst = mr.launched && !mr.done ? mr.simMs + (now() - view.recv) * mr.ts : mr.simMs;
        const etShow = mr.et !== null ? Math.min(simEst, mr.et * 1000) : simEst;
        setTxt(E.etVal, mr.fs ? "FS" : (etShow / 1000).toFixed(2));
        setTxt(E.oppLab, oppName());
        setTxt(E.oppVal, orr.fs ? "FS" : orr.launched ? "G" + orr.gear + " · " + Math.round(disp[opp].mph) + " mph" : "–");
        E.dotMe.style.left = (disp[me].p * 100).toFixed(1) + "%";
        E.dotOpp.style.left = (disp[opp].p * 100).toFixed(1) + "%";
        E.dotMe.style.background = carRefs[me] ? carRefs[me].color : "#111827";
        E.dotOpp.style.background = carRefs[opp] ? carRefs[opp].color : "#9ca3af";

        const lvl = curLevel();
        const lvlLabel = online ? ("R" + s.round + "/3") : (campaignLevelNum > CAMPAIGN_LEVELS ? ("L" + campaignLevelNum + "+") : ("L" + campaignLevelNum + "/" + CAMPAIGN_LEVELS));
        setTxt(E.levelTag, lvlLabel);
        const tgt = online ? (s.wins[me] + "-" + s.wins[opp]) : (lvl && lvl.targetEt ? lvl.targetEt.toFixed(2) + "s" : "-");
        setTxt(E.targetTag, tgt);
        setTxt(E.bestTag, bestEt !== null ? bestEt.toFixed(2) + "s" : "-");
        if (E.weatherTag) { const w = levelWeather(), ob = levelObstacle(); setTxt(E.weatherTag, online ? "PvP" : (w.name + (ob.id !== "none" ? " · " + ob.name : ""))); }
        E.cheatTag.hidden = online || !anyCheat();
        let status = "Siap";
        const cLvl = curLevel();
        if (s.phase === "pick") status = s.ready[me] ? "Menunggu lawan..." : (online ? "Pilih kendaraan" : "Pilih kendaraan untuk level " + campaignLevelNum);
        else if (s.phase === "stage") status = s.staged[me] ? "Menunggu lawan stage..." : (online ? "Ketuk / Spasi: stage" : ("Level " + campaignLevelNum + (cLvl ? " · " + cLvl.name : "") + " — Ketuk/Spasi: stage"));
        else if (s.phase === "tree" || (s.phase === "run" && !mr.launched && !mr.fs))
            status = s.greenAt[me] > 0 && estNow >= s.greenAt[me] ? "GO!" : "Tunggu hijau...";
        else if (s.phase === "run") status = mr.fs ? "Red light" : mr.et !== null ? "Gas!" : "Shift!";
        else if (s.phase === "result") status = online ? "Ronde selesai" : (s.result && s.result.winner === me ? "Level clear!" : "Belum lolos");
        else if (s.phase === "over") status = online ? "Match selesai" : (s.wins[me] >= winsNeeded() ? "Level selesai" : "Coba lagi");
        setTxt(statusEl, status);
        let actLabel = "GO";
        if (s.phase === "stage") actLabel = "Stage";
        else if (s.phase === "tree" || (s.phase === "run" && !mr.launched && !mr.fs)) actLabel = "Launch";
        else if (s.phase === "run") actLabel = "Shift";
        else if (s.phase === "result") actLabel = "Next";
        else if (s.phase === "over") actLabel = (!online && s.wins[me] >= winsNeeded()) ? "Next Level" : "Retry";
        setTxt(E.actLabel, actLabel);

        let bt = "", bs = "", bc = "#111827", show = false;
        if (s.phase === "stage") {
            show = true; bt = online ? "RONDE " + s.round : ("LEVEL " + campaignLevelNum);
            const ov = vehOf(opp, s);
            bs = ov ? "vs " + oppName() + " · " + ov.name : "";
        } else if (s.phase === "result" && s.result) {
            show = true;
            if (s.result.reason === "fs") { bt = "RED LIGHT"; bs = (s.result.winner === me ? myName : oppName()) + " mengambil ronde ini"; bc = "#dc2626"; }
            else {
                const win = s.result.winner === me;
                bt = (win ? myName : oppName()) + " MENANG";
                const e0 = s.result.ets[me], e1 = s.result.ets[opp];
                const tgtEt = (!online && curLevel()) ? curLevel().targetEt : null;
                const tgtTxt = tgtEt ? " · TGT " + tgtEt.toFixed(2) + "s" : "";
                bs = (e0 !== null ? e0.toFixed(2) : "FS") + "s vs " + (e1 !== null ? e1.toFixed(2) : "FS") + "s" + tgtTxt;
                bc = win ? "#059669" : "#dc2626";
            }
        }
        E.banner.hidden = !show;
        if (show) { setTxt(E.bTitle, bt); setTxt(E.bSub, bs); E.bTitle.style.color = bc; }

        if (s.phase === "pick") {
            setTxt(E.pickWait, s.ready[me] ? "Menunggu lawan…" : "");
            vehBtns.forEach((b) => {
                b.classList.toggle("sel", b.dataset.veh === s.vehicles[me]);
                b.disabled = s.ready[me];
            });
        }

        if (s.phase === "over") {
            const won = s.wins[me] >= winsNeeded();
            const lvl = curLevel();
            if (online) {
                setTxt(E.overTitle, won ? "MATCH MENANG" : "MATCH KALAH");
                setTxt(E.overScore, s.wins[me] + " - " + s.wins[opp] + " vs " + oppName());
            } else {
                const cleared = won;
                setTxt(E.overTitle, cleared ? "LEVEL CLEAR" : "LEVEL GAGAL");
                const myEt = s.run[me].et, oppEt = s.run[opp].et;
                const tgt = lvl && lvl.targetEt ? " · Target " + lvl.targetEt.toFixed(2) + "s" : "";
                setTxt(E.overScore, "L" + campaignLevelNum + " " + (lvl ? lvl.name : "") + " — " + (myEt !== null ? myEt.toFixed(2) : "FS") + "s vs " + (oppEt !== null ? oppEt.toFixed(2) : "FS") + "s" + tgt);
            }
            E.overTitle.style.color = won ? "#059669" : "#dc2626";
            const logKey = s.log.map((l) => l.r + ":" + l.w).join(",") + "|" + campaignLevelNum + "|" + (online?"o":"c");
            if (E.overLog.__k !== logKey) {
                E.overLog.__k = logKey;
                E.overLog.innerHTML = s.log.map((l) => {
                    const mine = l.e[me], theirs = l.e[opp];
                    const txt = "R" + l.r + " · " + (mine !== null ? mine.toFixed(2) : "FS") + " vs " + (theirs !== null ? theirs.toFixed(2) : "FS") + " · " + (l.w === me ? "W" : "L");
                    return '<li class="' + (l.w === me ? "w" : "l") + '">' + txt + "</li>";
                }).join("");
            }
            const nextBtn = root.querySelector('[data-nextlevel]');
            const rematchBtn = root.querySelector('[data-rematch]');
            const repickBtn = root.querySelector('[data-repick]');
            if (nextBtn) nextBtn.hidden = online || !won;
            if (rematchBtn) {
                rematchBtn.hidden = !online && won;
                const txt = online ? "Balapan lagi" : "Coba Lagi";
                const lbl = rematchBtn.querySelector('.gui-btn-label');
                if (lbl) lbl.textContent = txt; else rematchBtn.textContent = txt;
            }
            if (repickBtn) { const lbl = repickBtn.querySelector('.gui-btn-label'); if (lbl) lbl.textContent = "Ganti Kendaraan"; }
            const bestLine = bestEt !== null ? "Best ET " + bestEt.toFixed(2) + "s" : "";
            const progLine = !online ? "Progress: L" + (campaignProgress.unlocked|0) + (campaignLevelNum > CAMPAIGN_LEVELS ? " (Endless)" : "/" + CAMPAIGN_LEVELS) : "";
            setTxt(E.overBest, [bestLine, progLine].filter(Boolean).join(" · "));
        }
    }

    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close-cheats]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { if (!closeTopOverlay()) setPause(true); return; }
        if (t.closest("[data-resume]")) { setPause(false); return; }
        if (t.closest("[data-restart]")) { restartMatch(); return; }
        const cheatCard = t.closest("[data-cheat]");
        if (cheatCard && !online) {
            const k = cheatCard.dataset.cheat, on = !cheats[k];
            cheats[k] = on;
            cheatCard.classList.toggle("on", on);
            cheatCard.setAttribute("aria-pressed", String(on));
            const em = cheatCard.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            return;
        }
        if (t.closest("[data-act]")) { if (!isFrozen()) contextAction(); return; }
        if (isFrozen()) { const b = t.closest("button"); if (b) b.blur(); return; }
        const vb = t.closest("[data-veh]");
        if (vb) { submitAction({ type: "pick", vehicle: vb.dataset.veh }); return; }
        if (t.closest("[data-nextlevel]")) { submitAction({ type: "nextlevel" }); return; }
        if (t.closest("[data-rematch]")) { submitAction({ type: "rematch" }); return; }
        if (t.closest("[data-repick]")) { submitAction({ type: "repick" }); return; }
        const b = t.closest("button");
        if (b) b.blur();
    }

    function handlePointer(e) {
        if (isFrozen() || e.target.closest(".gui-ov") || e.target.closest("button")) return;
        e.preventDefault();
        contextAction();
    }

    function handleKey(e) {
        if (destroyed) return;
        const code = e.code, key = e.key;
        if (e.repeat && (code === "KeyH" || code === "KeyC" || code === "KeyP" || code === "KeyR" || code === "Space" || code === "Enter" || key === "Escape")) return;
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || key === "Escape") { if (!closeTopOverlay()) setPause(true); e.preventDefault(); return; }
        if (code === "KeyR") {
            if (isFrozen()) closeTopOverlay(); else restartMatch();
            e.preventDefault(); return;
        }
        const tag = e.target ? e.target.tagName : "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (isFrozen()) {
            if (code === "Space" || code === "Enter") { closeTopOverlay(); e.preventDefault(); }
            return;
        }
        if (code === "Space" || code === "Enter") { e.preventDefault(); contextAction(); }
    }

    root.addEventListener("click", handleClick);
    trackEl.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);

    if (online) {
        room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (room.isHost) {
            state = newMatch(null);
            publish(true);
            room.onAction((action) => { if (!destroyed) applyAction(action, 1); });
        } else {
            room.onState((nextState) => {
                if (!destroyed && nextState) { view = { s: nextState, recv: now() }; render(0); }
            });
        }
    } else {
        state = newMatch(null);
        publish(true);
    }
    render(0);

    function frame(t) {
        if (destroyed) return;
        const dt = clamp(t - lastT, 0, 66);
        lastT = t;
        const held = isFrozen();
        if (isHost && state && !held && (state.phase === "tree" || state.phase === "run")) simTick(dt);
        render(held ? 0 : dt);
        raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(META.id);
            destroyed = true;
            if (raf !== null) cancelAnimationFrame(raf);
            if (resultTimer) clearTimeout(resultTimer);
            root.removeEventListener("click", handleClick);
            trackEl.removeEventListener("pointerdown", handlePointer);
            document.removeEventListener("keydown", handleKey);
            root.replaceChildren();
        },
    };
}