/* ==== games/basketball-shot.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- basketball-shot (.bsh-) ---- */
.bsh{color:#e8eefb;font-variant-numeric:tabular-nums;width:100%;height:100%;min-height:0}
.bsh .game-panel[data-board]{position:relative;width:100%;flex:1 1 auto;min-height:0;border:1px solid var(--gui-line);border-radius:10px;background:var(--court,#0f1830);overflow:hidden}
.bsh .game-panel[data-board]:has(.gui-board-top){padding-top:56px}
.bsh [data-board] .gui-board-top{z-index:3}
.bsh [data-board] .gui-ov{z-index:4}
.bsh.game-fill > .bsh-board{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.bsh.game-fill > .bsh-board:not(:has(.gui-ov:not([hidden]))){aspect-ratio:880/520;flex:0 0 auto}
.bsh.game-fill > .bsh-board:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto;padding-top:0}
.bsh .bsh-svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.bsh .bsh-board:has(.gui-ov:not([hidden])) .bsh-svg{position:absolute;inset:0}
.bsh .bsh-flash{position:absolute;left:0;right:0;top:15%;text-align:center;font-size:22px;font-weight:800;color:#fbbf24;pointer-events:none;letter-spacing:.02em;z-index:2}
.bsh .gui-board-top .gui-info{display:grid;grid-template-columns:1fr auto 1fr;align-items:center}
.bsh .gui-board-top .gui-info>.bsh-angle{justify-self:start}
.bsh .bsh-score-wrap{justify-self:center}
.bsh .bsh-score{gap:10px;padding:5px 14px;color:var(--gui-ink)}
.bsh .bsh-score .bsh-side{display:inline-flex;align-items:center;gap:6px;color:var(--gui-muted)}
.bsh .bsh-score .bsh-side b{font-size:19px;line-height:1;font-variant-numeric:tabular-nums;color:var(--gui-ink)}
.bsh .bsh-score .bsh-side.on b{color:#fbbf24}
.bsh .bsh-score .bsh-side .nm{max-width:110px;overflow:hidden;text-overflow:ellipsis}
.bsh .bsh-score-sep{font-style:normal;color:var(--gui-muted);font-size:13px}
.bsh .bsh-angle{min-width:52px;text-align:center;font-size:13px;color:var(--gui-muted);font-variant-numeric:tabular-nums}
.bsh .bsh-angle b{color:var(--gui-ink);font-size:15px}
@media (max-width:640px){
  .bsh .game-panel[data-board]:has(.gui-board-top){padding-top:64px}
  .bsh.game-fill > .bsh-board:has(.gui-ov:not([hidden])){padding-top:0}
}
`;


/* Template-compatible module: export function mount(root, context).
   Register its metadata + module path in GAMES inside app.js, e.g.:
   { id: "basketball-shot", name: "Basketball Shot", category: "Sports",
     module: "./games/basketball-shot.js" }   (match your existing entry shape)

   Realtime 2D side-scrolling basketball.
   - AI mode  : you vs bot, random first shooter, random solvable course.
   - Room mode: host-authoritative; shot params are synced and the ball is
     re-simulated deterministically on every client, so the flight animates
     in realtime on both screens. Random player slots + random first shooter.
*/

export const META = {
    id: "basketball-shot",
    name: "Basketball Shot",
    category: "sports",
    catLabel: "Sports",
    desc: "Aim, time the moving power bar, and sink baskets from three distances.",
    art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M7 24h34M24 7v34"/><path d="M16 13.6A15.5 15.5 0 0 0 16 34.4M32 13.6A15.5 15.5 0 0 1 32 34.4"/></svg>`,
    bg: ["#fdba74", "#f97316"],
};

/* ---------------- shared constants + pure physics (no DOM) ---------------- */
const WORLD = 1600, VW = 880, H = 520;
const FLOOR = 470, R = 13, HAND_Y = 338;
const GRAVITY = 620;
const REST_RIM = 0.6, REST_BOARD = 0.65, REST_FLOOR = 0.55;
const RIM_X = 1400, RIM_W = 72, RIM_Y = 280, TUBE = 5;
const BOARD_X = 1490, BOARD_TOP = 140, BOARD_BOT = 310;
const V_MIN = 350, V_MAX = 740;
const DT = 1 / 240, MAX_STEPS = 240 * 8, REST_STEPS = 90, REST_SPEED = 18;
const PREVIEW_SAMPLES = 36; /* shorter dotted guide, and far fewer physics steps */
const THREE_X = 950;
const ROUNDS = 5, MAX_ROUNDS = 8;
let activeThreeX = THREE_X;
const BANDS = [
    { label: "Near", lo: 1120, hi: 1200 },
    { label: "Mid", lo: 980, hi: 1070 },
    { label: "Far", lo: 820, hi: 920 },
];

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function clamp01(v) { return clamp(v, 0, 1); }
function pointsFor(x, threeX = activeThreeX) { return x < threeX ? 3 : 2; }
function launchSpeed(p) { return V_MIN + (V_MAX - V_MIN) * clamp01(p); }

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function collideTube(b, cx, cy) {
    const dx = b.x - cx, dy = b.y - cy;
    const d = Math.hypot(dx, dy), min = R + TUBE;
    if (d < min && d > 0.0001) {
        const nx = dx / d, ny = dy / d;
        b.x = cx + nx * min; b.y = cy + ny * min;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
            b.vx -= (1 + REST_RIM) * vn * nx;
            b.vy -= (1 + REST_RIM) * vn * ny;
        }
        b.rim = true;
    }
}

function stepOnce(b) {
    b.vy += GRAVITY * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    collideTube(b, RIM_X, RIM_Y);
    collideTube(b, RIM_X + RIM_W, RIM_Y);
    if (b.vx > 0 && b.x + R > BOARD_X && b.y > BOARD_TOP - R && b.y < BOARD_BOT + R) {
        b.x = BOARD_X - R;
        b.vx = -b.vx * REST_BOARD;
        b.board = true;
    }
    if (b.y + R > FLOOR) {
        b.y = FLOOR - R;
        if (b.vy > 60) { b.vy = -b.vy * REST_FLOOR; b.vx *= 0.98; }
        else { b.vy = 0; b.vx *= Math.max(0, 1 - 3 * DT); }
    }
}

/* returns "", "made", "rest" or "out" */
function simStep(b) {
    b.py = b.y;
    stepOnce(b);
    if (b.py <= RIM_Y && b.y > RIM_Y && b.vy > 0 &&
        b.x > RIM_X + 2 && b.x < RIM_X + RIM_W - 2) return "made";
    if (b.x < -60 || b.x > WORLD + 60) return "out";
    if (Math.hypot(b.vx, b.vy) < REST_SPEED) {
        b.rest = (b.rest || 0) + 1;
        if (b.rest > REST_STEPS) return "rest";
    } else b.rest = 0;
    return "";
}

/* deterministic simulation - identical on host, guest and offline.
   sampleLimit is only used by the visual preview so it can stop early. */
function simulateShot(x0, y0, angleDeg, power, sampleLimit = 80) {
    const v = launchSpeed(power), a = (angleDeg * Math.PI) / 180;
    const b = {
        x: x0, y: y0, py: y0,
        vx: Math.cos(a) * v, vy: -Math.sin(a) * v,
        rim: false, board: false, rest: 0,
    };
    let made = false, steps = 0;
    const samples = [[Math.round(x0), Math.round(y0)]];
    while (steps < MAX_STEPS) {
        steps++;
        const ev = simStep(b);
        if (ev === "made") { made = true; break; }
        if (ev === "out" || ev === "rest") break;
        if (steps % 12 === 0 && samples.length < sampleLimit) {
            samples.push([Math.round(b.x), Math.round(b.y)]);
            if (samples.length >= sampleLimit) break; /* preview needs no more */
        }
    }
    return {
        made: made, points: made ? pointsFor(x0) : 0,
        hitRim: !!b.rim, hitBoard: !!b.board,
        steps: steps, samples: samples,
    };
}

/* solvability search - guarantees every generated spot can be scored */
const SOL_ANGLES = [54, 57, 60, 63, 66, 69, 72, 51, 48, 45, 42, 39, 36, 75, 33, 30];
const SOL_CACHE = new Map();
function findSolution(x0) {
    if (SOL_CACHE.has(x0)) return SOL_CACHE.get(x0);
    let found = null;
    outer:
    for (let ai = 0; ai < SOL_ANGLES.length; ai++) {
        const a = SOL_ANGLES[ai];
        for (let pi = 0; pi <= 33; pi++) {
            const p = Math.round((0.30 + pi * 0.02) * 1000) / 1000;
            if (simulateShot(x0, HAND_Y, a, p).made) {
                found = { angle: a, power: p };
                break outer;
            }
        }
    }
    SOL_CACHE.set(x0, found);
    return found;
}

/* power that scores at an arbitrary angle - cached per spot + angle, and
   seeded from the known solution so changing aim stays cheap. */
const POWER_CACHE = new Map();
function findPowerForAngle(x0, angleDeg) {
    const a = Math.round(angleDeg * 10) / 10;
    const key = x0 + ":" + a;
    if (POWER_CACHE.has(key)) return POWER_CACHE.get(key);
    let found = null;
    const sol = findSolution(x0);
    if (sol) {
        for (let di = -15; di <= 15 && !found; di++) {
            const p = Math.round((sol.power + di * 0.01) * 1000) / 1000;
            if (p >= 0.2 && p <= 1 && simulateShot(x0, HAND_Y, a, p).made) found = p;
        }
    }
    if (found === null) {
        for (let pi = 0; pi <= 35 && !found; pi++) {
            const p = Math.round((0.28 + pi * 0.02) * 1000) / 1000;
            if (simulateShot(x0, HAND_Y, a, p).made) found = p;
        }
    }
    POWER_CACHE.set(key, found);
    return found;
}

/* random level generator - every spot is verified solvable before use */
function makeSpot(rng, prevBand) {
    let band = Math.floor(rng() * 3);
    if (band === prevBand) band = (band + 1 + Math.floor(rng() * 2)) % 3;
    const B = BANDS[band];
    let x = B.lo + Math.floor(rng() * (B.hi - B.lo + 1));
    for (let i = 0; i < 8 && !findSolution(x); i++) {
        x = clamp(x + (rng() < 0.5 ? -12 : 12), B.lo, B.hi);
    }
    if (!findSolution(x)) x = Math.round((B.lo + B.hi) / 2);
    return { x: x, band: band, label: B.label, pts: pointsFor(x) };
}
function makeCourse(rng, n) {
    const spots = [];
    let prev = -1;
    for (let i = 0; i < n; i++) {
        const s = makeSpot(rng, prev);
        spots.push(s);
        prev = s.band;
    }
    return spots;
}


/* --------------------------- campaign levels --------------------------- */
const CAMPAIGN_KEY = "basketballShotCampaignV1";
const CAMPAIGN_VER = 1;
const CAMPAIGN_TOTAL = 100;

const LEVELS = [
  {"id":1,"name":"Layup Drill","rounds":3,"ai":{"make":0.165,"thinkMin":1200,"thinkMax":1700,"jitterA":11.7,"jitterP":0.156},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1015},{"x":1170}]},
  {"id":2,"name":"Free Throw","rounds":3,"ai":{"make":0.18,"thinkMin":1200,"thinkMax":1700,"jitterA":11.4,"jitterP":0.152},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1030},{"x":1185}]},
  {"id":3,"name":"Corner Shot","rounds":3,"ai":{"make":0.195,"thinkMin":1200,"thinkMax":1700,"jitterA":11.1,"jitterP":0.148},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1045},{"x":1200}]},
  {"id":4,"name":"Mid Range","rounds":3,"ai":{"make":0.21,"thinkMin":1200,"thinkMax":1700,"jitterA":10.8,"jitterP":0.144},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":930},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1060},{"x":1125}]},
  {"id":5,"name":"Arc Test","rounds":3,"ai":{"make":0.225,"thinkMin":1200,"thinkMax":1700,"jitterA":10.5,"jitterP":0.14},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":950},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1070},{"x":1140}]},
  {"id":6,"name":"Warmup","rounds":3,"ai":{"make":0.24,"thinkMin":1200,"thinkMax":1700,"jitterA":10.2,"jitterP":0.136},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1125},{"x":985},{"x":1155}]},
  {"id":7,"name":"Bank Shot","rounds":3,"ai":{"make":0.255,"thinkMin":1200,"thinkMax":1700,"jitterA":9.9,"jitterP":0.132},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1000},{"x":1170}]},
  {"id":8,"name":"Rhythm","rounds":3,"ai":{"make":0.27,"thinkMin":1200,"thinkMax":1700,"jitterA":9.6,"jitterP":0.128},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1015},{"x":1185}]},
  {"id":9,"name":"Step Back","rounds":3,"ai":{"make":0.285,"thinkMin":1200,"thinkMax":1700,"jitterA":9.3,"jitterP":0.124},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":930},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1030},{"x":1200}]},
  {"id":10,"name":"Baseline","rounds":3,"ai":{"make":0.3,"thinkMin":1200,"thinkMax":1700,"jitterA":9,"jitterP":0.12},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":950},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1045},{"x":1125}]},
  {"id":11,"name":"Pickup Game","rounds":3,"ai":{"make":0.288,"thinkMin":1100,"thinkMax":1600,"jitterA":8.85,"jitterP":0.128},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1060},{"x":1140}]},
  {"id":12,"name":"Fast Break","rounds":3,"ai":{"make":0.296,"thinkMin":1100,"thinkMax":1600,"jitterA":8.7,"jitterP":0.126},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1070},{"x":1155}]},
  {"id":13,"name":"Paint Attack","rounds":3,"ai":{"make":0.304,"thinkMin":1100,"thinkMax":1600,"jitterA":8.55,"jitterP":0.124},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1140},{"x":985},{"x":1170}]},
  {"id":14,"name":"Wing Shot","rounds":3,"ai":{"make":0.312,"thinkMin":1100,"thinkMax":1600,"jitterA":8.4,"jitterP":0.122},"handicap":{"player":0,"bot":1},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1000},{"x":1185}]},
  {"id":15,"name":"Top Key","rounds":3,"ai":{"make":0.32,"thinkMin":1100,"thinkMax":1600,"jitterA":8.25,"jitterP":0.12},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1015},{"x":1200}]},
  {"id":16,"name":"Elbow Jumper","rounds":3,"ai":{"make":0.328,"thinkMin":1100,"thinkMax":1600,"jitterA":8.1,"jitterP":0.118},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1030},{"x":1125}]},
  {"id":17,"name":"Pocket Three","rounds":3,"ai":{"make":0.336,"thinkMin":1100,"thinkMax":1600,"jitterA":7.95,"jitterP":0.116},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":940},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1045},{"x":1140}]},
  {"id":18,"name":"Drive By","rounds":3,"ai":{"make":0.344,"thinkMin":1100,"thinkMax":1600,"jitterA":7.8,"jitterP":0.114},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":935},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1060},{"x":1155}]},
  {"id":19,"name":"Pull Up","rounds":4,"ai":{"make":0.352,"thinkMin":1100,"thinkMax":1600,"jitterA":7.65,"jitterP":0.112},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1070},{"x":1170},{"x":1000}]},
  {"id":20,"name":"Fade Away","rounds":4,"ai":{"make":0.36,"thinkMin":1100,"thinkMax":1600,"jitterA":7.5,"jitterP":0.11},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1155},{"x":985},{"x":1185},{"x":1015}]},
  {"id":21,"name":"Spot Up","rounds":4,"ai":{"make":0.368,"thinkMin":1100,"thinkMax":1600,"jitterA":7.35,"jitterP":0.108},"handicap":{"player":0,"bot":1},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1000},{"x":1200},{"x":1030}]},
  {"id":22,"name":"Catch Shoot","rounds":4,"ai":{"make":0.376,"thinkMin":1100,"thinkMax":1600,"jitterA":7.2,"jitterP":0.106},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":940},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1015},{"x":1125},{"x":1045}]},
  {"id":23,"name":"Transition","rounds":4,"ai":{"make":0.384,"thinkMin":1100,"thinkMax":1600,"jitterA":7.05,"jitterP":0.104},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":935},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1030},{"x":1140},{"x":1060}]},
  {"id":24,"name":"Second Chance","rounds":4,"ai":{"make":0.392,"thinkMin":1100,"thinkMax":1600,"jitterA":6.9,"jitterP":0.102},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1045},{"x":1155},{"x":1070}]},
  {"id":25,"name":"Clutch Time","rounds":4,"ai":{"make":0.4,"thinkMin":1100,"thinkMax":1600,"jitterA":6.75,"jitterP":0.1},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1060},{"x":1170},{"x":985}]},
  {"id":26,"name":"Pressure Cooker","rounds":4,"ai":{"make":0.406,"thinkMin":1000,"thinkMax":1500,"jitterA":6.9,"jitterP":0.099},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1185},{"x":840},{"x":1015}]},
  {"id":27,"name":"Cross Court","rounds":4,"ai":{"make":0.412,"thinkMin":1000,"thinkMax":1500,"jitterA":6.8,"jitterP":0.097},"handicap":{"player":1,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":985},{"x":1200},{"x":855},{"x":1030}]},
  {"id":28,"name":"Deep Range","rounds":4,"ai":{"make":0.418,"thinkMin":1000,"thinkMax":1500,"jitterA":6.7,"jitterP":0.096},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1125},{"x":870},{"x":1045}]},
  {"id":29,"name":"No Man Land","rounds":4,"ai":{"make":0.424,"thinkMin":1000,"thinkMax":1500,"jitterA":6.6,"jitterP":0.094},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1140},{"x":885},{"x":1060}]},
  {"id":30,"name":"Triple Threat","rounds":4,"ai":{"make":0.43,"thinkMin":1000,"thinkMax":1500,"jitterA":6.5,"jitterP":0.093},"handicap":{"player":0,"bot":1},"arena":{"label":"Rooftop","threeX":950},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1155},{"x":900},{"x":1070}]},
  {"id":31,"name":"Box Out","rounds":4,"ai":{"make":0.436,"thinkMin":1000,"thinkMax":1500,"jitterA":6.4,"jitterP":0.091},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":945},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1170},{"x":915},{"x":985}]},
  {"id":32,"name":"Glass Work","rounds":4,"ai":{"make":0.442,"thinkMin":1000,"thinkMax":1500,"jitterA":6.3,"jitterP":0.09},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":1060},{"x":1185},{"x":825},{"x":1000}]},
  {"id":33,"name":"Swish Run","rounds":4,"ai":{"make":0.448,"thinkMin":1000,"thinkMax":1500,"jitterA":6.2,"jitterP":0.088},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1200},{"x":840},{"x":1015}]},
  {"id":34,"name":"Net Burner","rounds":4,"ai":{"make":0.454,"thinkMin":1000,"thinkMax":1500,"jitterA":6.1,"jitterP":0.087},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":985},{"x":1125},{"x":855},{"x":1030}]},
  {"id":35,"name":"Rim Rattle","rounds":4,"ai":{"make":0.46,"thinkMin":1000,"thinkMax":1500,"jitterA":6,"jitterP":0.085},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":950},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1140},{"x":870},{"x":1045}]},
  {"id":36,"name":"Backboard","rounds":4,"ai":{"make":0.466,"thinkMin":1000,"thinkMax":1500,"jitterA":5.9,"jitterP":0.084},"handicap":{"player":1,"bot":1},"arena":{"label":"Rooftop","threeX":945},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1155},{"x":885},{"x":1060}]},
  {"id":37,"name":"Arc Master","rounds":4,"ai":{"make":0.472,"thinkMin":1000,"thinkMax":1500,"jitterA":5.8,"jitterP":0.082},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1170},{"x":900},{"x":1070}]},
  {"id":38,"name":"Long Bomb","rounds":4,"ai":{"make":0.478,"thinkMin":1000,"thinkMax":1500,"jitterA":5.7,"jitterP":0.081},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1185},{"x":915},{"x":985}]},
  {"id":39,"name":"Sniper","rounds":4,"ai":{"make":0.484,"thinkMin":1000,"thinkMax":1500,"jitterA":5.6,"jitterP":0.079},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":1060},{"x":1200},{"x":825},{"x":1000}]},
  {"id":40,"name":"Deadeye","rounds":4,"ai":{"make":0.49,"thinkMin":1000,"thinkMax":1500,"jitterA":5.5,"jitterP":0.078},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1125},{"x":840},{"x":1015}]},
  {"id":41,"name":"Hot Hand","rounds":4,"ai":{"make":0.496,"thinkMin":1000,"thinkMax":1500,"jitterA":5.4,"jitterP":0.076},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":985},{"x":1140},{"x":855},{"x":1030}]},
  {"id":42,"name":"On Fire","rounds":4,"ai":{"make":0.502,"thinkMin":1000,"thinkMax":1500,"jitterA":5.3,"jitterP":0.075},"handicap":{"player":0,"bot":1},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1155},{"x":870},{"x":1045}]},
  {"id":43,"name":"Ice Veins","rounds":4,"ai":{"make":0.508,"thinkMin":1000,"thinkMax":1500,"jitterA":5.2,"jitterP":0.073},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":935},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1170},{"x":885},{"x":1060}]},
  {"id":44,"name":"Buzzer Beater","rounds":4,"ai":{"make":0.514,"thinkMin":1000,"thinkMax":1500,"jitterA":5.1,"jitterP":0.072},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":930},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1185},{"x":900},{"x":1070}]},
  {"id":45,"name":"Full Court","rounds":4,"ai":{"make":0.52,"thinkMin":1000,"thinkMax":1500,"jitterA":5,"jitterP":0.07},"handicap":{"player":1,"bot":0},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1200},{"x":915},{"x":985}]},
  {"id":46,"name":"Half Court","rounds":4,"ai":{"make":0.505,"thinkMin":900,"thinkMax":1400,"jitterA":4.92,"jitterP":0.079},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1155},{"x":855}]},
  {"id":47,"name":"Paint Battle","rounds":4,"ai":{"make":0.51,"thinkMin":900,"thinkMax":1400,"jitterA":4.84,"jitterP":0.078},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1170},{"x":870}]},
  {"id":48,"name":"Perimeter","rounds":4,"ai":{"make":0.515,"thinkMin":900,"thinkMax":1400,"jitterA":4.76,"jitterP":0.077},"handicap":{"player":1,"bot":1},"arena":{"label":"Beachside","threeX":935},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1185},{"x":885}]},
  {"id":49,"name":"Downtown","rounds":4,"ai":{"make":0.52,"thinkMin":900,"thinkMax":1400,"jitterA":4.68,"jitterP":0.076},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":930},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1200},{"x":900}]},
  {"id":50,"name":"Money Ball","rounds":4,"ai":{"make":0.525,"thinkMin":900,"thinkMax":1400,"jitterA":4.6,"jitterP":0.075},"handicap":{"player":0,"bot":2},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1125},{"x":915}]},
  {"id":51,"name":"And One","rounds":4,"ai":{"make":0.53,"thinkMin":900,"thinkMax":1400,"jitterA":4.52,"jitterP":0.074},"handicap":{"player":0,"bot":1},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1140},{"x":825}]},
  {"id":52,"name":"Double Team","rounds":4,"ai":{"make":0.535,"thinkMin":900,"thinkMax":1400,"jitterA":4.44,"jitterP":0.073},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":1060},{"x":915},{"x":1155},{"x":840}]},
  {"id":53,"name":"Zone Break","rounds":4,"ai":{"make":0.54,"thinkMin":900,"thinkMax":1400,"jitterA":4.36,"jitterP":0.072},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1170},{"x":855}]},
  {"id":54,"name":"Press Break","rounds":4,"ai":{"make":0.545,"thinkMin":900,"thinkMax":1400,"jitterA":4.28,"jitterP":0.071},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1185},{"x":870}]},
  {"id":55,"name":"Fast Hands","rounds":4,"ai":{"make":0.55,"thinkMin":900,"thinkMax":1400,"jitterA":4.2,"jitterP":0.07},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1200},{"x":885}]},
  {"id":56,"name":"Quick Release","rounds":5,"ai":{"make":0.555,"thinkMin":900,"thinkMax":1400,"jitterA":4.12,"jitterP":0.069},"handicap":{"player":1,"bot":0},"arena":{"label":"Downtown","threeX":945},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1125},{"x":900},{"x":1070}]},
  {"id":57,"name":"High Arc","rounds":5,"ai":{"make":0.56,"thinkMin":900,"thinkMax":1400,"jitterA":4.04,"jitterP":0.068},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":940},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1140},{"x":915},{"x":985}]},
  {"id":58,"name":"Soft Touch","rounds":5,"ai":{"make":0.565,"thinkMin":900,"thinkMax":1400,"jitterA":3.96,"jitterP":0.067},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1155},{"x":825},{"x":1000}]},
  {"id":59,"name":"Iron Will","rounds":5,"ai":{"make":0.57,"thinkMin":900,"thinkMax":1400,"jitterA":3.88,"jitterP":0.066},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":1060},{"x":915},{"x":1170},{"x":840},{"x":1015}]},
  {"id":60,"name":"Steady Aim","rounds":5,"ai":{"make":0.575,"thinkMin":900,"thinkMax":1400,"jitterA":3.8,"jitterP":0.065},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1185},{"x":855},{"x":1030}]},
  {"id":61,"name":"Sharp Shooter","rounds":5,"ai":{"make":0.58,"thinkMin":900,"thinkMax":1400,"jitterA":3.72,"jitterP":0.064},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":945},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1200},{"x":870},{"x":1045}]},
  {"id":62,"name":"Pure Stroke","rounds":5,"ai":{"make":0.585,"thinkMin":900,"thinkMax":1400,"jitterA":3.64,"jitterP":0.063},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":940},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1125},{"x":885},{"x":1060}]},
  {"id":63,"name":"Clean Release","rounds":5,"ai":{"make":0.59,"thinkMin":900,"thinkMax":1400,"jitterA":3.56,"jitterP":0.062},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1140},{"x":900},{"x":1070}]},
  {"id":64,"name":"Sweet Spot","rounds":5,"ai":{"make":0.595,"thinkMin":900,"thinkMax":1400,"jitterA":3.48,"jitterP":0.061},"handicap":{"player":1,"bot":0},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1155},{"x":915},{"x":985}]},
  {"id":65,"name":"Nothing But Net","rounds":5,"ai":{"make":0.6,"thinkMin":900,"thinkMax":1400,"jitterA":3.4,"jitterP":0.06},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1170},{"x":825},{"x":1000}]},
  {"id":66,"name":"Hoop Dreams","rounds":5,"ai":{"make":0.585,"thinkMin":800,"thinkMax":1250,"jitterA":3.45,"jitterP":0.059},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1170},{"x":825}]},
  {"id":67,"name":"Court Vision","rounds":5,"ai":{"make":0.59,"thinkMin":800,"thinkMax":1250,"jitterA":3.4,"jitterP":0.058},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1185},{"x":840}]},
  {"id":68,"name":"Floor General","rounds":5,"ai":{"make":0.595,"thinkMin":800,"thinkMax":1250,"jitterA":3.35,"jitterP":0.058},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1200},{"x":855}]},
  {"id":69,"name":"Point Guard","rounds":5,"ai":{"make":0.6,"thinkMin":800,"thinkMax":1250,"jitterA":3.3,"jitterP":0.057},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":930},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1125},{"x":870}]},
  {"id":70,"name":"Shooting Guard","rounds":5,"ai":{"make":0.605,"thinkMin":800,"thinkMax":1250,"jitterA":3.25,"jitterP":0.056},"handicap":{"player":2,"bot":1},"arena":{"label":"Neon Arena","threeX":950},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1140},{"x":885}]},
  {"id":71,"name":"Small Forward","rounds":5,"ai":{"make":0.61,"thinkMin":800,"thinkMax":1250,"jitterA":3.2,"jitterP":0.055},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1155},{"x":900}]},
  {"id":72,"name":"Power Move","rounds":5,"ai":{"make":0.615,"thinkMin":800,"thinkMax":1250,"jitterA":3.15,"jitterP":0.054},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":855},{"x":1030},{"x":885},{"x":1170},{"x":915}]},
  {"id":73,"name":"Center Stage","rounds":5,"ai":{"make":0.62,"thinkMin":800,"thinkMax":1250,"jitterA":3.1,"jitterP":0.054},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1185},{"x":825}]},
  {"id":74,"name":"All Star","rounds":5,"ai":{"make":0.625,"thinkMin":800,"thinkMax":1250,"jitterA":3.05,"jitterP":0.053},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":930},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1200},{"x":840}]},
  {"id":75,"name":"Pro Circuit","rounds":5,"ai":{"make":0.63,"thinkMin":800,"thinkMax":1250,"jitterA":3,"jitterP":0.052},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":950},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1125},{"x":855}]},
  {"id":76,"name":"Elite Eight","rounds":5,"ai":{"make":0.635,"thinkMin":800,"thinkMax":1250,"jitterA":2.95,"jitterP":0.051},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1140},{"x":870}]},
  {"id":77,"name":"Final Four","rounds":5,"ai":{"make":0.64,"thinkMin":800,"thinkMax":1250,"jitterA":2.9,"jitterP":0.05},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1155},{"x":885}]},
  {"id":78,"name":"Semi Final","rounds":5,"ai":{"make":0.645,"thinkMin":800,"thinkMax":1250,"jitterA":2.85,"jitterP":0.05},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1170},{"x":900}]},
  {"id":79,"name":"Championship","rounds":5,"ai":{"make":0.65,"thinkMin":800,"thinkMax":1250,"jitterA":2.8,"jitterP":0.049},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":855},{"x":1030},{"x":885},{"x":1185},{"x":915}]},
  {"id":80,"name":"Grand Final","rounds":5,"ai":{"make":0.655,"thinkMin":800,"thinkMax":1250,"jitterA":2.75,"jitterP":0.048},"handicap":{"player":2,"bot":2},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1200},{"x":825}]},
  {"id":81,"name":"Street Legend","rounds":5,"ai":{"make":0.66,"thinkMin":800,"thinkMax":1250,"jitterA":2.7,"jitterP":0.047},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1125},{"x":840}]},
  {"id":82,"name":"Gym Rat","rounds":5,"ai":{"make":0.665,"thinkMin":800,"thinkMax":1250,"jitterA":2.65,"jitterP":0.046},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":940},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1140},{"x":855}]},
  {"id":83,"name":"Court King","rounds":5,"ai":{"make":0.67,"thinkMin":800,"thinkMax":1250,"jitterA":2.6,"jitterP":0.046},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":935},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1155},{"x":870}]},
  {"id":84,"name":"Rim Reaper","rounds":5,"ai":{"make":0.675,"thinkMin":800,"thinkMax":1250,"jitterA":2.55,"jitterP":0.045},"handicap":{"player":1,"bot":2},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1170},{"x":885}]},
  {"id":85,"name":"Net Sniper","rounds":5,"ai":{"make":0.68,"thinkMin":800,"thinkMax":1250,"jitterA":2.5,"jitterP":0.044},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1185},{"x":900}]},
  {"id":86,"name":"Arc Angel","rounds":5,"ai":{"make":0.686,"thinkMin":700,"thinkMax":1100,"jitterA":2.44,"jitterP":0.044},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855}]},
  {"id":87,"name":"Triple Crown","rounds":5,"ai":{"make":0.692,"thinkMin":700,"thinkMax":1100,"jitterA":2.38,"jitterP":0.043},"handicap":{"player":1,"bot":2},"arena":{"label":"Arena Pro","threeX":940},"target":{"kind":"win"},"spots":[{"x":915},{"x":825},{"x":1000},{"x":855},{"x":870}]},
  {"id":88,"name":"Back Court","rounds":5,"ai":{"make":0.698,"thinkMin":700,"thinkMax":1100,"jitterA":2.32,"jitterP":0.043},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":935},"target":{"kind":"win"},"spots":[{"x":825},{"x":840},{"x":1015},{"x":870},{"x":885}]},
  {"id":89,"name":"Front Court","rounds":5,"ai":{"make":0.704,"thinkMin":700,"thinkMax":1100,"jitterA":2.26,"jitterP":0.042},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":840},{"x":855},{"x":1030},{"x":885},{"x":900}]},
  {"id":90,"name":"Full Pressure","rounds":5,"ai":{"make":0.71,"thinkMin":700,"thinkMax":1100,"jitterA":2.2,"jitterP":0.041},"handicap":{"player":2,"bot":2},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":855},{"x":870},{"x":1045},{"x":900},{"x":915}]},
  {"id":91,"name":"Sudden Death","rounds":5,"ai":{"make":0.716,"thinkMin":700,"thinkMax":1100,"jitterA":2.14,"jitterP":0.04},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":870},{"x":885},{"x":1060},{"x":915},{"x":825}]},
  {"id":92,"name":"Overtime","rounds":5,"ai":{"make":0.722,"thinkMin":700,"thinkMax":1100,"jitterA":2.08,"jitterP":0.039},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":940},"target":{"kind":"win"},"spots":[{"x":885},{"x":900},{"x":1070},{"x":825},{"x":840}]},
  {"id":93,"name":"Double OT","rounds":6,"ai":{"make":0.728,"thinkMin":700,"thinkMax":1100,"jitterA":2.02,"jitterP":0.039},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":935},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855},{"x":870}]},
  {"id":94,"name":"Last Shot","rounds":6,"ai":{"make":0.734,"thinkMin":700,"thinkMax":1100,"jitterA":1.96,"jitterP":0.038},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":930},"target":{"kind":"win"},"spots":[{"x":915},{"x":825},{"x":1000},{"x":855},{"x":870},{"x":885}]},
  {"id":95,"name":"Final Buzzer","rounds":6,"ai":{"make":0.74,"thinkMin":700,"thinkMax":1100,"jitterA":1.9,"jitterP":0.037},"handicap":{"player":2,"bot":1},"arena":{"label":"Championship","threeX":950},"target":{"kind":"win"},"spots":[{"x":825},{"x":840},{"x":1015},{"x":870},{"x":885},{"x":900}]},
  {"id":96,"name":"Match Point","rounds":6,"ai":{"make":0.746,"thinkMin":700,"thinkMax":1100,"jitterA":1.84,"jitterP":0.036},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":945},"target":{"kind":"win"},"spots":[{"x":840},{"x":855},{"x":1030},{"x":885},{"x":900},{"x":915}]},
  {"id":97,"name":"Game Winner","rounds":6,"ai":{"make":0.752,"thinkMin":700,"thinkMax":1100,"jitterA":1.78,"jitterP":0.035},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":940},"target":{"kind":"win"},"spots":[{"x":855},{"x":870},{"x":1045},{"x":900},{"x":915},{"x":825}]},
  {"id":98,"name":"Clutch King","rounds":6,"ai":{"make":0.758,"thinkMin":700,"thinkMax":1100,"jitterA":1.72,"jitterP":0.035},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":935},"target":{"kind":"win"},"spots":[{"x":870},{"x":885},{"x":1060},{"x":915},{"x":825},{"x":840}]},
  {"id":99,"name":"Legend Mode","rounds":6,"ai":{"make":0.764,"thinkMin":700,"thinkMax":1100,"jitterA":1.66,"jitterP":0.034},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":930},"target":{"kind":"win"},"spots":[{"x":885},{"x":900},{"x":1070},{"x":825},{"x":840},{"x":855}]},
  {"id":100,"name":"Hall of Fame","rounds":6,"ai":{"make":0.77,"thinkMin":700,"thinkMax":1100,"jitterA":1.6,"jitterP":0.033},"handicap":{"player":2,"bot":1},"arena":{"label":"Championship","threeX":950},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855},{"x":870}]}
];


function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return { ver: CAMPAIGN_VER, unlocked: 1, best: {} };
    const data = JSON.parse(raw);
    if (!data || data.ver !== CAMPAIGN_VER) return { ver: CAMPAIGN_VER, unlocked: 1, best: {} };
    const unlocked = clamp(Math.floor(Number(data.unlocked) || 1), 1, 9999);
    const best = (data.best && typeof data.best === "object") ? data.best : {};
    return { ver: CAMPAIGN_VER, unlocked, best };
  } catch (_) {
    return { ver: CAMPAIGN_VER, unlocked: 1, best: {} };
  }
}
function saveCampaign(prog) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(prog)); } catch (_) { /* ignore */ }
}
function campaignBest(prog, levelNum) {
  const v = prog.best[String(levelNum)];
  return Number.isFinite(v) ? v : 0;
}
function markCampaignWin(levelNum, score) {
  const prog = loadCampaign();
  const k = String(levelNum);
  const prev = campaignBest(prog, levelNum);
  if (score > prev) prog.best[k] = score;
  if (levelNum >= prog.unlocked && levelNum < 9999) prog.unlocked = Math.max(prog.unlocked, levelNum + 1);
  saveCampaign(prog);
  return prog;
}
function getLevelDef(levelNum) {
  if (levelNum <= CAMPAIGN_TOTAL) return LEVELS[levelNum - 1];
  return makeEndlessLevel(levelNum);
}
function makeEndlessLevel(levelNum) {
  const n = levelNum - CAMPAIGN_TOTAL;
  const rng = mulberry32((levelNum * 2654435761) >>> 0);
  const rounds = n < 20 ? 5 : 6;
  const make = clamp(0.72 + n * 0.002, 0.72, 0.9);
  const thinkMin = Math.max(520, 760 - n * 4);
  const thinkMax = Math.max(820, 1150 - n * 5);
  const jitterA = Math.max(0.8, 2.2 - n * 0.02);
  const jitterP = Math.max(0.015, 0.04 - n * 0.0004);
  const arenas = ["Street Court","School Gym","Rooftop","Beachside","Downtown","Neon Arena","Arena Pro","Championship"];
  const arena = { label: arenas[Math.floor(rng() * arenas.length)] + " +" + n, threeX: 930 + Math.floor(rng() * 5) * 5 };
  const pool = [BANDS[2], BANDS[1], BANDS[0], BANDS[2], BANDS[1], BANDS[2]];
  const spots = [];
  let prev = -1;
  for (let i = 0; i < rounds; i++) {
    const bandIdx = Math.floor(rng() * 3);
    const B = BANDS[bandIdx];
    let x = B.lo + Math.floor(rng() * (B.hi - B.lo + 1));
    for (let t = 0; t < 8 && !findSolution(x); t++) x = clamp(x + (rng() < 0.5 ? -12 : 12), B.lo, B.hi);
    if (!findSolution(x)) x = Math.round((B.lo + B.hi) / 2);
    spots.push({ x });
    prev = bandIdx;
  }
  const botStart = n % 5 === 0 ? 2 : (n % 3 === 0 ? 1 : 0);
  const playerStart = n % 7 === 0 ? 1 : 0;
  return {
    id: levelNum,
    name: "Endless " + n,
    rounds,
    ai: { make: Math.round(make * 1000) / 1000, thinkMin, thinkMax, jitterA: Math.round(jitterA * 100) / 100, jitterP: Math.round(jitterP * 1000) / 1000 },
    handicap: { player: playerStart, bot: botStart },
    arena,
    target: { kind: "win" },
    spots,
    endless: true,
  };
}
function levelTotalRounds(def) {
  return Math.max(1, (def && def.rounds) || ROUNDS);
}
function spotsForLevel(def) {
  const src = (def && Array.isArray(def.spots) && def.spots.length) ? def.spots : [];
  const n = levelTotalRounds(def);
  const threeX = (def && def.arena && Number.isFinite(Number(def.arena.threeX))) ? clamp(Number(def.arena.threeX), 900, 1000) : THREE_X;
  const out = [];
  for (let i = 0; i < n; i++) {
    const raw = src[i % Math.max(1, src.length)];
    let x = raw && Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : 1000;
    x = clamp(x, 760, 1240);
    for (let t = 0; t < 10 && !findSolution(x); t++) x = clamp(x + (t % 2 === 0 ? -12 : 12), 760, 1240);
    if (!findSolution(x)) {
      const rng = mulberry32((x * 97 + i * 131) >>> 0);
      const B = BANDS[i % 3];
      x = Math.round((B.lo + B.hi) / 2);
      for (let t = 0; t < 8 && !findSolution(x); t++) x = clamp(x + (rng() < 0.5 ? -10 : 10), B.lo, B.hi);
    }
    out.push({ x, band: x < threeX ? 2 : (x < 1080 ? 1 : 0), label: x < threeX ? "Far" : (x < 1080 ? "Mid" : "Near"), pts: pointsFor(x, threeX) });
  }
  return out;
}
/* Firebase-safe state: no null fields that matter (winner: -1 = playing) */
function freshState(names, hostSlot, levelNum) {
    const lvl = clamp(Math.floor(Number(levelNum) || 1), 1, 9999);
    const def = getLevelDef(lvl);
    const seed = Math.floor(Math.random() * 2147483647);
    const first = Math.random() < 0.5 ? 0 : 1;
    const spots = spotsForLevel(def);
    const hs = def.handicap || { player: 0, bot: 0 };
    const scores = [clamp(Number(hs.player) || 0, 0, 99), clamp(Number(hs.bot) || 0, 0, 99)];
    return {
        v: 2,
        gid: "L" + lvl + "-" + seed.toString(36) + "-" + Math.floor(Math.random() * 1e6).toString(36),
        phase: "aim",
        hostSlot: hostSlot,
        first: first,
        names: [names[0], names[1]],
        seed: seed,
        levelNum: lvl,
        levelName: def.name || ("Level " + lvl),
        arena: def.arena || { label: "Street Court", threeX: 950 },
        ai: def.ai || { make: 0.5, thinkMin: 1000, thinkMax: 1500, jitterA: 6, jitterP: 0.08 },
        target: def.target || { kind: "win" },
        totalRounds: levelTotalRounds(def),
        maxRounds: levelTotalRounds(def) + 3,
        spots: spots,
        shots: [0, 0], scores: scores, makes: [0, 0],
        turn: first, shot: null, last: null, winner: -1, seq: 0,
    };
}

/* ------------------------------- module ------------------------------- */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"basketball-shot"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = false;
    let roomData = null;
    let state = null;
    let destroyed = false;

    const cleanName = (n) => String(n || "").trim().slice(0, 18) || "Player";
    const meName = cleanName(playerName);

    /* local (non-synced) UI state */
    let gid = "";
    let curLevelNum = 1;
    let myAngle = 52, phase = 0, power = 0, angleLocked = false;
    let pending = false, pendingTO = 0;
    let botTimer = 0, botPlan = null, resolveTimer = 0;
    let cheatOpen = false, helpOpen = true, paused = false; /* panduan internal otomatis setiap kali masuk game */
    let frozen = false, freezeAt = 0;
    const liveTimers = new Set();
    const cheats = { preview: false, slow: false, blind: false, perfect: false };
    let perfectTarget = null, perfectSpotX = 0, lastPerfectAngle = -1; /* cheat: marked power on the bar */

    let flashT = 0, lastPrev = 0;
    let cam = 0, lastCam = -1, raf = 0, lastT = 0;
    let svgDrag = false, helloSent = false;
    const anim = { active: false, id: 0, by: 0, x0: 0, ball: null, made: false, madeSteps: 0, steps: 0, acc: 0, trail: [] };
    const cleanups = [];

    /* ------------------------------ shell (UI kit) ------------------------------ */
    const ui = createGameShell(root, {
      prefix: "bsh",
      category: context.category || META.category,
      hud: {
        labels: {
          help: "Help", cheats: "Cheats", pause: "Pause", restart: "Restart", exit: "Exit game",
        },
        values: { round: "Round 1/" + ROUNDS, score: "0", best: "0", time: "Aim" },
      },
      info: [
        { raw: '<span class="gui-chip bsh-angle"><b data-angle>52</b>&deg;</span>' },
        { raw: '<span class="bsh-score-wrap"><span class="gui-chip bsh-score"><span class="bsh-side" data-side="0"><span class="nm" data-nm="0">-</span><b data-pts="0">0</b></span><i class="bsh-score-sep">:</i><span class="bsh-side" data-side="1"><b data-pts="1">0</b><span class="nm" data-nm="1">-</span></span></span></span>' },
      ],
      controls: [
        { icon: "minus", attrs: ' data-hold="dn" aria-label="Angle down"' },
        { icon: "plus", attrs: ' data-hold="up" aria-label="Angle up"' },
        { label: "Shoot", variant: "gui-primary", attrs: ' data-shoot' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `        <svg class="bsh-svg" data-svg viewBox="0 0 ${VW} ${H}" preserveAspectRatio="xMidYMid meet" aria-label="Basketball court">
          <rect x="0" y="${FLOOR}" width="${WORLD}" height="${H - FLOOR}" fill="#131f3a"/>
          <line x1="0" y1="${FLOOR}" x2="${WORLD}" y2="${FLOOR}" stroke="#2c3a5c" stroke-width="2"/>
          <line data-el="threeLine" x1="${THREE_X}" y1="336" x2="${THREE_X}" y2="${FLOOR}" stroke="#2c3a5c" stroke-width="2" stroke-dasharray="6 8"/>
          <text data-el="threeTxtL" x="${THREE_X - 14}" y="352" text-anchor="end" font-size="11" fill="#5c6f96" letter-spacing="2">3 PTS</text>
          <text data-el="threeTxtR" x="${THREE_X + 14}" y="352" text-anchor="start" font-size="11" fill="#5c6f96" letter-spacing="2">2 PTS</text>
          <rect x="${BOARD_X + 8}" y="120" width="10" height="${FLOOR - 120}" fill="#22304f"/>
          <rect x="${BOARD_X}" y="${BOARD_TOP}" width="8" height="${BOARD_BOT - BOARD_TOP}" fill="#0f1830" stroke="#94a3b8" stroke-width="2"/>
          <rect x="${BOARD_X + 1.5}" y="252" width="5" height="48" fill="none" stroke="#ef4444" stroke-width="1.5"/>
          <path d="M${RIM_X + RIM_W} ${RIM_Y + 3} L${BOARD_X} ${RIM_Y + 10}" stroke="#f87171" stroke-width="4"/>
          <line x1="${RIM_X}" y1="${RIM_Y}" x2="${RIM_X + RIM_W}" y2="${RIM_Y}" stroke="#f87171" stroke-width="5" stroke-linecap="round"/>
          <g stroke="#64748b" stroke-width="1.2" opacity="0.55" fill="none">
            <line x1="${RIM_X + 3}" y1="${RIM_Y + 6}" x2="${RIM_X + 12}" y2="${RIM_Y + 52}"/>
            <line x1="${RIM_X + 19}" y1="${RIM_Y + 6}" x2="${RIM_X + 21}" y2="${RIM_Y + 52}"/>
            <line x1="${RIM_X + 36}" y1="${RIM_Y + 6}" x2="${RIM_X + 34}" y2="${RIM_Y + 52}"/>
            <line x1="${RIM_X + 52}" y1="${RIM_Y + 6}" x2="${RIM_X + 46}" y2="${RIM_Y + 52}"/>
            <line x1="${RIM_X + 69}" y1="${RIM_Y + 6}" x2="${RIM_X + 58}" y2="${RIM_Y + 52}"/>
            <line x1="${RIM_X + 5}" y1="${RIM_Y + 26}" x2="${RIM_X + 67}" y2="${RIM_Y + 26}"/>
            <line x1="${RIM_X + 8}" y1="${RIM_Y + 42}" x2="${RIM_X + 62}" y2="${RIM_Y + 42}"/>
          </g>
          <g data-el="spot" visibility="hidden">
            <polygon points="-7,${FLOOR} 7,${FLOOR} 0,${FLOOR - 11}" fill="#fbbf24"/>
            <text data-el="spotTxt" y="${FLOOR + 27}" text-anchor="middle" font-size="11" fill="#8ea0c0" letter-spacing="1.5"></text>
          </g>
          <g data-el="player" visibility="hidden" stroke="#38bdf8" fill="#38bdf8" stroke-width="5" stroke-linecap="round">
            <circle cx="0" cy="362" r="9" stroke="none"/>
            <line x1="0" y1="374" x2="0" y2="424" stroke-width="7"/>
            <line x1="0" y1="380" x2="-11" y2="352"/>
            <line x1="0" y1="380" x2="11" y2="348"/>
            <line x1="0" y1="424" x2="-9" y2="468"/>
            <line x1="0" y1="424" x2="9" y2="468"/>
          </g>
          <g data-el="powerG" visibility="hidden">
            <rect x="-49" y="306" width="98" height="10" rx="5" fill="#0f1830" stroke="#475569" stroke-width="1"/>
            <rect data-el="powerFill" x="-48" y="307" width="0" height="8" rx="4" fill="#34d399"/>
            <rect data-el="powerMark" x="-2" y="303" width="3" height="16" rx="1.5" fill="#fff" visibility="hidden"/>
          </g>
          <polyline data-el="preview" fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="3 6" opacity="0.8" points=""/>
          <polyline data-el="trail" fill="none" stroke="#fbbf24" stroke-width="2" opacity="0.3" points=""/>
          <g data-el="aimG" visibility="hidden">
            <line data-el="aimLine" x1="18" y1="0" x2="52" y2="0" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
            <polygon data-el="aimHead" points="52,-6 66,0 52,6" fill="#fde047"/>
          </g>
          <text data-el="angleTxt" text-anchor="middle" font-size="13" font-weight="700" fill="#fde047" visibility="hidden"></text>
          <g data-el="ballG" visibility="hidden">
            <g data-el="ballRot">
              <circle r="${R}" fill="#fb923c" stroke="#9a3412" stroke-width="1.5"/>
              <path d="M-${R} 0H${R}M0 -${R}V${R}" stroke="#9a3412" stroke-width="1.5" fill="none"/>
              <path d="M-6.5 -11.2A14.5 14.5 0 0 0 -6.5 11.2M6.5 -11.2A14.5 14.5 0 0 1 6.5 11.2" stroke="#9a3412" stroke-width="1.5" fill="none"/>
            </g>
          </g>
        </svg>`);
          mk("div", { class: "bsh-flash", "data-flash": "" }, board);
          return {};
        },
      },
      overlays: {
        over: {
          title: '<span data-over-title></span>',
          body: '<p class="bsh-sub" data-over-sub></p><p class="bsh-sub" data-over-level style="margin-top:6px;opacity:.85"></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note" data-over-wait hidden>Waiting for host&hellip;</span><button class="gui-btn" type="button" data-act="retry-level" data-over-retry>Retry</button><button class="gui-btn gui-primary" type="button" data-act="next-level" data-over-next>Next Level</button></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "closeCheats",
          toggles: [
            { key: "cheat", value: "preview", label: "Trajectory preview" },
            { key: "cheat", value: "slow", label: "Slow power bar" },
            { key: "cheat", value: "blind", label: "Bot always misses" },
            { key: "cheat", value: "perfect", label: "Perfect shot" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Move the mouse over the court to aim; the power bar above the player moves nonstop.",
              "First click confirms the angle (aim arrow turns green); second click shoots at the current power.",
              '<span class="gui-kbd">&uarr;</span> / <span class="gui-kbd">&darr;</span> or <span class="gui-kbd">W</span> / <span class="gui-kbd">S</span> adjust the angle (this unlocks it again).',
              '<span class="gui-kbd">Space</span> confirms, then shoots on the next press.',
              '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span> pause &middot; <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Drag on the court to aim; lift your finger to confirm the angle.",
              "Tap SHOOT (or tap the court again) to shoot at the current power.",
            ] },
            { title: "Rules", items: [
              "Alternate shots with the bot; five rounds per player, then sudden death up to eight.",
              "Shots inside the three-point arc are worth 3, behind it worth 2.",
              "Every generated spot is verified solvable - find the right angle and power.",
              "Perfect shot toggle (in Cheats) marks the exact power for your current angle - confirm the angle, then click when the bar hits the marker.",
              "The player with the higher score when the rounds end wins.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* legacy aliases for existing click handlers */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      if (b.dataset.uiAction === "closeCheats") b.dataset.act = "closeCheats";
    });
    const overAlias = root.querySelector('[data-ov="over"]');
    if (overAlias) overAlias.dataset.over = "";    /* ------------------------------- refs ------------------------------- */
    const $ = (s) => root.querySelector(s);
    const setHud = (key, val) => {
        const node = root.querySelector('[data-hud="' + key + '"]');
        if (node && node.textContent !== String(val)) node.textContent = String(val);
    };
    const fx = (n) => (Math.round(n * 10) / 10).toFixed(1);
    const svg = $("[data-svg]");
    const flashEl = $("[data-flash]");
    const nmEls = [$('[data-nm="0"]'), $('[data-nm="1"]')];
    const ptsEls = [$('[data-pts="0"]'), $('[data-pts="1"]')];
    const sideEls = [$('[data-side="0"]'), $('[data-side="1"]')];
    const spotG = $('[data-el="spot"]');
    const spotTxt = $('[data-el="spotTxt"]');
    const playerG = $('[data-el="player"]');
    const trailEl = $('[data-el="trail"]');
    const previewEl = $('[data-el="preview"]');
    const aimG = $('[data-el="aimG"]');
    const aimLine = $('[data-el="aimLine"]');
    const aimHead = $('[data-el="aimHead"]');
    const angleTxt = $('[data-el="angleTxt"]');
    const ballG = $('[data-el="ballG"]');
    const ballRot = $('[data-el="ballRot"]');
    const powerG = $('[data-el="powerG"]');
    const powerFillEl = $('[data-el="powerFill"]');
    const powerMarkEl = $('[data-el="powerMark"]');
    const threeLineEl = $('[data-el="threeLine"]');
    const threeTxtLEl = $('[data-el="threeTxtL"]');
    const threeTxtREl = $('[data-el="threeTxtR"]');
    const angleVal = $("[data-angle]");
    const shootBtn = $("[data-shoot]");
    const holdDn = $('[data-hold="dn"]');
    const holdUp = $('[data-hold="up"]');
    const holdBtns = [holdDn, holdUp];
    const overEl = $("[data-over]");
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");
    const overLevel = $("[data-over-level]");
    const overNext = $("[data-over-next]");
    const overRetry = $("[data-over-retry]");
    const overWait = $("[data-over-wait]");
    const cheatsEl = $('[data-ov="cheat"]');
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const helpEl = $('[data-ov="help"]');
    const pauseEl = $('[data-ov="pause"]');
    const switchEls = Array.prototype.slice.call(root.querySelectorAll("[data-cheat]"));

    /* ------------------------------ helpers ------------------------------ */
    function mySlot() {
        if (!online) return 0;
        const hs = state ? state.hostSlot : 0;
        return room.isHost ? hs : 1 - hs;
    }
    function totalShots() { return state ? state.shots[0] + state.shots[1] : 0; }
    function roundOf() { return Math.floor(totalShots() / 2); }
    function curSpot() {
        if (!state) return null;
        return state.spots[Math.min(roundOf(), state.spots.length - 1)];
    }
    function canAim() {
        return !!state && state.phase === "aim" && state.winner === -1 &&
            state.turn === mySlot() && !anim.active;
    }
    function canShoot() { return canAim() && !pending && !frozen; }
    function toast(msg, secs) { flashEl.textContent = msg; flashT = secs || 1.3; }
    function setAngle(a) {
        myAngle = clamp(Math.round(a * 10) / 10, 15, 80);
        angleVal.textContent = String(Math.round(myAngle));
    }
    /* Cheat toggle: start from the known solvable angle/power, after that the
       marker follows whatever angle the player aims at. */
    function armPerfect() {
        const s = curSpot();
        if (!s) return false;
        const sol = findSolution(s.x);
        if (!sol) return false;
        perfectSpotX = s.x;
        lastPerfectAngle = sol.angle;
        setAngle(sol.angle);
        perfectTarget = sol.power;
        return true;
    }
    /* Recompute the marked power when the aim angle changes. Cached per
       spot+angle and seeded from the solution, so aiming stays smooth. */
    function refreshPerfectTarget() {
        if (!cheats.perfect) return;
        const s = curSpot();
        if (!s || perfectSpotX !== s.x || lastPerfectAngle === myAngle) return;
        lastPerfectAngle = myAngle;
        perfectTarget = findPowerForAngle(s.x, myAngle);
    }
    function perfectActive() {
        const s = curSpot();
        return perfectTarget !== null && !!s && s.x === perfectSpotX && canAim();
    }
    function unlockAngle() {
        if (!angleLocked) return;
        angleLocked = false;
        renderStatic();
    }
    /* Two-step shot: first click confirms the angle, second click fires at
       whatever power the (still moving) bar is showing. */
    function tapAction() {
        if (!canShoot()) return;
        if (!angleLocked) {
            angleLocked = true;
            refreshPerfectTarget();
            toast("Angle locked - click again to shoot", 1.4);
            renderStatic();
            return;
        }
        shootNow();
    }
    function shootNow() {
        if (!canShoot()) return;
        let p = power;
        /* small timing window around the cheat marker snaps to the exact
           solvable power, so a click on the marker really scores. */
        if (perfectActive() && Math.abs(p - perfectTarget) <= 0.06) p = perfectTarget;
        perfectTarget = null;
        angleLocked = false;
        submitAction({ type: "shoot", angle: myAngle, power: p });
    }
    /* Pause-aware timers: wall-clock anchors are shifted on resume so that
       flight resolution, pending shots and the bot do not jump. */
    function later(fn, ms) {
        const rec = { fn: fn, due: Date.now() + ms, id: 0 };
        rec.arm = () => {
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (frozen) return;
                liveTimers.delete(rec);
                fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        liveTimers.add(rec);
        rec.arm();
        return rec;
    }
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id) clearTimeout(rec.id);
        rec.id = 0;
        liveTimers.delete(rec);
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        liveTimers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); rec.id = 0; });
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        liveTimers.forEach((rec) => { rec.due += shift; rec.arm(); });
    }
    function syncFreeze() {
        const next = paused || helpOpen || cheatOpen;
        if (next === frozen) return;
        frozen = next;
        if (frozen) { freezeTimers(); }
        else { thawTimers(); lastT = 0; }
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        syncFreeze();
        renderStatic();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        syncFreeze();
        renderStatic();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) cheatOpen = false;
        syncFreeze();
        renderStatic();
    }
    function clearRoundTimers() {
        if (resolveTimer) { cancelTimer(resolveTimer); resolveTimer = 0; }
        if (botTimer) { cancelTimer(botTimer); botTimer = 0; }
        if (pendingTO) { cancelTimer(pendingTO); pendingTO = 0; }
        botPlan = null; pending = false;
    }
    function resetLocal() {
        clearRoundTimers();
        anim.active = false; anim.id = 0; anim.trail = [];
        perfectTarget = null;
        angleLocked = false;
        lastPerfectAngle = -1;
        setAngle(52);
        if (cheats.perfect && !armPerfect()) cheats.perfect = false;
        cheatOpen = false;
        const s = curSpot();
        cam = s ? clamp(s.x - 160, 0, WORLD - VW) : WORLD - VW;
        lastCam = -1;
        flashEl.textContent = ""; flashT = 0;
        previewEl.setAttribute("points", "");
    }

    /* ------------------------- state watch + anim ------------------------- */
    function applyArena() {
        const ax = (state && state.arena && Number.isFinite(Number(state.arena.threeX))) ? clamp(Number(state.arena.threeX), 900, 1000) : THREE_X;
        activeThreeX = ax;
        if (threeLineEl) { threeLineEl.setAttribute("x1", String(ax)); threeLineEl.setAttribute("x2", String(ax)); }
        if (threeTxtLEl) threeTxtLEl.setAttribute("x", String(ax - 14));
        if (threeTxtREl) threeTxtREl.setAttribute("x", String(ax + 14));
    }

    function watchGame() {
        if (!state) return;
        if (state.levelNum) curLevelNum = state.levelNum;
        if (state.gid !== gid) {
            gid = state.gid;
            applyArena();
            resetLocal();
            const f = state.first;
            const lvl = state.levelNum || 1;
            const nm = state.levelName || ("Level " + lvl);
            const arena = (state.arena && state.arena.label) ? " [" + state.arena.label + "]" : "";
            toast("L" + lvl + " " + nm + arena + " - " + (f === mySlot() ? "You shoot first" : state.names[f] + " shoots first"), 2.2);
        }
    }
    function maybeStartAnim() {
        if (!state || !state.shot) return;
        if (state.shot.id === anim.id) return;
        startAnim(state.shot);
    }
    function startAnim(shot) {
        pending = false;
        if (pendingTO) { cancelTimer(pendingTO); pendingTO = 0; }
        botPlan = null;
        const a = (shot.angle * Math.PI) / 180, v = launchSpeed(shot.power);
        anim.active = true; anim.id = shot.id; anim.by = shot.by; anim.x0 = shot.x0;
        anim.ball = {
            x: shot.x0, y: HAND_Y, py: HAND_Y,
            vx: Math.cos(a) * v, vy: -Math.sin(a) * v,
            rim: false, board: false, rest: 0, rot: 0,
        };
        anim.made = false; anim.madeSteps = 0; anim.steps = 0; anim.acc = 0; anim.trail = [];
        flashEl.textContent = ""; flashT = 0;
        renderStatic();
    }
    function stepAnim() {
        const b = anim.ball;
        const ev = simStep(b);
        anim.steps++;
        b.rot += (b.vx * DT) / R;
        if (anim.steps % 4 === 0) {
            anim.trail.push([b.x, b.y]);
            if (anim.trail.length > 90) anim.trail.shift();
        }
        if (ev === "made" && !anim.made) {
            anim.made = true;
            toast("+" + pointsFor(anim.x0) + " pts", 1.2);
        }
        if (anim.made) {
            anim.madeSteps++;
            if (anim.madeSteps > 300 || ev === "rest" || ev === "out") finishAnim();
        } else if (ev === "rest" || ev === "out" || anim.steps > MAX_STEPS) {
            finishAnim();
        }
    }
    function finishAnim() {
        anim.active = false;
        const l = state && state.last && state.last.id === anim.id ? state.last : null;
        const made = l ? l.made : anim.made;
        if (!made) {
            const rim = l ? l.rim : anim.ball.rim;
            const board = l ? l.board : anim.ball.board;
            toast(rim ? "Rim out" : board ? "Off the glass" : "Miss", 1.1);
        }
        renderStatic();
    }
    function afterState() { watchGame(); maybeStartAnim(); renderStatic(); }

    /* --------------------------- authoritative --------------------------- */
    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action.type !== "string") return;

        if (action.type === "hello") {
            if (!online || actor === state.hostSlot) return;
            const n = cleanName(action.name);
            if (state.names[actor] !== n) { state.names[actor] = n; publish(); }
            return;
        }
        if (action.type === "restart") {
            if (actor !== (online ? state.hostSlot : 0)) return;
            clearRoundTimers();
            const lvl = clamp(Math.floor(Number(action.levelNum) || (state && state.levelNum) || curLevelNum || 1), 1, 9999);
            curLevelNum = lvl;
            state = freshState([meName, "Bot"], 0, lvl);
            publish();
            return;
        }
        if (action.type === "shoot") {
            if (state.phase !== "aim" || state.winner !== -1 || actor !== state.turn) return;
            const spot = state.spots[roundOf()];
            if (!spot) return;
            let a = Number(action.angle), p = Number(action.power);
            if (!isFinite(a) || !isFinite(p)) return;
            a = Math.round(clamp(a, 15, 80) * 10) / 10;
            p = Math.round(clamp01(p) * 1000) / 1000;
            const sim = simulateShot(spot.x, HAND_Y, a, p);
            state.seq += 1;
            state.shot = { id: state.seq, by: actor, x0: spot.x, angle: a, power: p };
            state.phase = "flight";
            publish();
            const id = state.shot.id;
            const delay = (sim.steps * DT + (sim.made ? 1.6 : 1.05)) * 1000;
            resolveTimer = later(() => {
                resolveTimer = 0;
                if (!destroyed && state && state.shot && state.shot.id === id) resolveShot(sim, id);
            }, delay);
        }
    }
    function resolveShot(sim, id) {
        const by = state.shot.by, x0 = state.shot.x0;
        const pts = sim.made ? pointsFor(x0) : 0;
        state.scores[by] += pts;
        state.makes[by] += sim.made ? 1 : 0;
        state.shots[by] += 1;
        state.last = { id: id, by: by, made: sim.made, points: pts, rim: sim.hitRim, board: sim.hitBoard };
        state.shot = null;
        const total = state.shots[0] + state.shots[1];
        const maxRounds = Math.max((state.totalRounds || ROUNDS) + 3, state.maxRounds || MAX_ROUNDS);
        if (total >= state.spots.length * 2) {
            if (state.scores[0] !== state.scores[1]) {
                state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
                state.phase = "over";
            } else if (state.spots.length < maxRounds) {
                /* sudden death: one more verified-solvable spot */
                const rng = mulberry32((state.seed + state.spots.length * 7919) >>> 0);
                state.spots.push(makeSpot(rng, state.spots[state.spots.length - 1].band));
                state.phase = "aim";
                state.turn = state.first;
            } else {
                state.winner = "draw";
                state.phase = "over";
            }
        } else {
            state.phase = "aim";
            state.turn = total % 2 === 0 ? state.first : 1 - state.first;
        }
        if (state.phase === "over") {
            const mine = mySlot();
            if (!online && state.winner === mine) {
                markCampaignWin(state.levelNum || 1, state.scores[mine] || 0);
            }
        }
        publish();
    }
    function publish() {
        afterState();
        if (online && room.isHost) Promise.resolve(state).catch(console.warn);
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            if (action.type === "shoot") {
                pending = true;
                if (pendingTO) cancelTimer(pendingTO);
                pendingTO = later(() => { pending = false; pendingTO = 0; renderStatic(); }, 2500);
            }
            Promise.resolve(action).catch(console.warn);
            return;
        }
        applyAction(action, mySlot());
    }

    /* -------------------------------- bot -------------------------------- */
    function planBot() {
        const spot = curSpot();
        if (!spot) return null;
        const sol = findSolution(spot.x);
        if (!sol) return { angle: 75, power: 0.25 };
        const ai = (state && state.ai) || { make: 0.62, jitterA: 8, jitterP: 0.12 };
        const makeChance = clamp(Number(ai.make) || 0.62, 0.05, 0.95);
        if (!cheats.blind && Math.random() < makeChance) {
            return { angle: sol.angle, power: sol.power };
        }
        const ja = Math.max(2, Number(ai.jitterA) || 8);
        const jp = Math.max(0.03, Number(ai.jitterP) || 0.12);
        for (let i = 0; i < 10; i++) {
            const a = clamp(sol.angle + (Math.random() < 0.5 ? -1 : 1) * (ja * 0.4 + Math.random() * ja), 15, 80);
            const p = clamp01(sol.power + (Math.random() < 0.5 ? -1 : 1) * (jp * 0.4 + Math.random() * jp));
            if (!simulateShot(spot.x, HAND_Y, a, p).made) {
                return { angle: Math.round(a * 10) / 10, power: Math.round(p * 1000) / 1000 };
            }
        }
        return { angle: 75, power: 0.25 }; /* verified airball fallback */
    }
    function maybeScheduleBot() {
        if (online || destroyed || !state) return;
        if (state.phase !== "aim" || state.winner !== -1 || state.turn !== 1) return;
        if (anim.active || botTimer || pending) return;
        botPlan = planBot();
        const ai = state.ai || {};
        const tMin = Math.max(350, Number(ai.thinkMin) || 1000);
        const tMax = Math.max(tMin, Number(ai.thinkMax) || 1500);
        botTimer = later(() => {
            botTimer = 0;
            if (destroyed || !state || state.phase !== "aim" || state.turn !== 1) { botPlan = null; return; }
            const plan = botPlan || planBot();
            botPlan = null;
            if (plan) applyAction({ type: "shoot", angle: plan.angle, power: plan.power }, 1);
        }, tMin + Math.random() * (tMax - tMin));
    }

    /* ------------------------------ rendering ------------------------------ */
    function renderStatic() {
        if (destroyed) return;
        const st = state, mine = mySlot();
        for (let i = 0; i < 2; i++) {
            nmEls[i].textContent = st ? st.names[i] : "-";
            ptsEls[i].textContent = st ? String(st.scores[i]) : "0";
            sideEls[i].classList.toggle("on", !!st && st.winner === -1 && st.turn === i);
        }
        const r = roundOf();
        const lvlNum = st ? (st.levelNum || 1) : curLevelNum;
        const totalR = st ? (st.totalRounds || ROUNDS) : ROUNDS;
        const roundTxt = !st ? "-" :
            st.phase === "over" ? "L" + lvlNum + " Final" :
                r < totalR ? "L" + lvlNum + "  R" + (r + 1) + "/" + totalR : "L" + lvlNum + "  Sudden death";
        setHud("round", roundTxt);
        setHud("score", st ? String(st.scores[mine]) : "0");
        const prog = loadCampaign();
        setHud("best", String(campaignBest(prog, lvlNum)));
        const arenaLabel = st && st.arena && st.arena.label ? st.arena.label : "";
        setHud("time", st && st.phase === "over" ? "Final" : st && (st.phase === "flight" || anim.active) ? "Flight" : (arenaLabel || "Aim"));

        const spot = curSpot();
        const showField = !!st && !!spot && st.phase !== "over";
        spotG.setAttribute("visibility", showField ? "visible" : "hidden");
        playerG.setAttribute("visibility", showField ? "visible" : "hidden");
        if (spot) {
            spotG.setAttribute("transform", "translate(" + spot.x + ",0)");
            spotTxt.textContent = (spot.label + " - " + spot.pts + " pts").toUpperCase();
            playerG.setAttribute("transform", "translate(" + spot.x + ",0)");
        }
        const shooter = st ? (anim.active ? anim.by : st.turn) : 0;
        const col = shooter === mine ? "#38bdf8" : "#a78bfa";
        playerG.setAttribute("stroke", col);
        playerG.setAttribute("fill", col);

        const my = canAim() && !frozen;
        holdBtns.forEach((b) => { b.disabled = !my; });
        shootBtn.disabled = !canShoot();
        const shootLabel = shootBtn.querySelector(".gui-btn-label");
        if (shootLabel) shootLabel.textContent = angleLocked ? "Shoot" : "Confirm";

        const over = !!st && st.phase === "over";
        overEl.hidden = !over || cheatOpen || helpOpen || paused;
        if (over) {
            const w = st.winner;
            const lvlNum = st.levelNum || 1;
            const won = w === mine;
            overTitle.textContent = w === "draw" ? "Draw" :
                won ? "Level Clear!" : (st.names[w] || "Bot") + " wins";
            overTitle.className = w === "draw" ? "" : won ? "win" : "lose";
            overSub.textContent = st.names[0] + "  " + st.scores[0] + " - " + st.scores[1] + "  " + st.names[1];
            if (overLevel) overLevel.textContent = "Level " + lvlNum + " - " + (st.levelName || "") + (lvlNum > CAMPAIGN_TOTAL ? " (Endless)" : " / " + CAMPAIGN_TOTAL);
            const canRestart = !online || room.isHost;
            if (overRetry) { overRetry.hidden = !canRestart; }
            if (overNext) { overNext.hidden = !canRestart; overNext.textContent = (won || w === "draw") ? "Next Level" : "Retry Level"; }
            overWait.hidden = canRestart;
        }
        cheatsBtn.hidden = online;
        cheatsBtn.classList.toggle("on", Object.keys(cheats).some((k) => cheats[k]));
        const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseEl.hidden = !paused || cheatOpen || helpOpen;
        cheatsEl.hidden = online || !cheatOpen || helpOpen || paused;
        helpEl.hidden = !helpOpen;
        switchEls.forEach((sw) => {
            const on = !!cheats[sw.dataset.cheat];
            sw.setAttribute("aria-pressed", String(on));
            sw.classList.toggle("on", on);
            const em = sw.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
        syncFreeze();
    }
    function camTarget() {
        if (anim.active) return clamp(anim.ball.x - 380, 0, WORLD - VW);
        if (state && state.phase === "over") return WORLD - VW;
        const s = curSpot();
        return s ? clamp(s.x - 160, 0, WORLD - VW) : 0;
    }
    function drawDynamic(t) {
        const st = state, spot = curSpot();
        if (anim.active) {
            ballG.setAttribute("visibility", "visible");
            ballG.setAttribute("transform", "translate(" + fx(anim.ball.x) + "," + fx(anim.ball.y) + ")");
            ballRot.setAttribute("transform", "rotate(" + fx(anim.ball.rot * 57.29578) + ")");
            trailEl.setAttribute("points", anim.trail.map((p) => fx(p[0]) + "," + fx(p[1])).join(" "));
        } else {
            const show = !!st && st.phase !== "over" && !!spot;
            ballG.setAttribute("visibility", show ? "visible" : "hidden");
            if (show) {
                ballG.setAttribute("transform", "translate(" + spot.x + "," + HAND_Y + ")");
                ballRot.setAttribute("transform", "rotate(0)");
            }
            if (trailEl.getAttribute("points")) trailEl.setAttribute("points", "");
        }
        const mineAim = canAim();
        /* toggle stays armed: re-solve only when my turn reaches a new spot */
        if (!online && cheats.perfect && mineAim && spot && perfectSpotX !== spot.x) {
            if (!armPerfect()) cheats.perfect = false;
        }
        refreshPerfectTarget(); /* marker follows the current aim angle */
        const botAim = !online && !!st && st.phase === "aim" && st.turn === 1 && !!botPlan && !anim.active;
        if (mineAim || botAim) {
            const a = mineAim ? myAngle : botPlan.angle;
            const len = 34 + 44 * (mineAim ? power : 0);
            const aimColor = mineAim && angleLocked ? "#34d399" : "#fde047";
            aimG.setAttribute("visibility", "visible");
            aimG.setAttribute("transform", "translate(" + spot.x + "," + HAND_Y + ") rotate(" + fx(-a) + ")");
            aimLine.setAttribute("stroke", aimColor);
            aimHead.setAttribute("fill", aimColor);
            aimLine.setAttribute("x2", String(18 + len));
            aimHead.setAttribute("points", (18 + len) + ",-6 " + (32 + len) + ",0 " + (18 + len) + ",6");
            if (mineAim) {
                angleTxt.setAttribute("visibility", "visible");
                angleTxt.setAttribute("x", String(spot.x));
                angleTxt.setAttribute("y", String(HAND_Y - 44));
                angleTxt.textContent = Math.round(myAngle) + "\u00B0" + (angleLocked ? " \u2713" : "");
            } else angleTxt.setAttribute("visibility", "hidden");
        } else {
            aimG.setAttribute("visibility", "hidden");
            angleTxt.setAttribute("visibility", "hidden");
        }
        /* power bar lives on the court, right above the shooter */
        const p = power; /* the bar never stops while the game is running */
        const showPower = !!st && !!spot && st.phase !== "over";
        powerG.setAttribute("visibility", showPower ? "visible" : "hidden");
        if (showPower) {
            powerG.setAttribute("transform", "translate(" + spot.x + ",0)");
            powerFillEl.setAttribute("width", (p * 96).toFixed(1));
            powerFillEl.setAttribute("fill", p < 0.5 ? "#34d399" : p < 0.8 ? "#fbbf24" : "#f87171");
            const showTarget = perfectActive();
            powerMarkEl.setAttribute("visibility", showTarget ? "visible" : "hidden");
            if (showTarget) powerMarkEl.setAttribute("x", (-48 + perfectTarget * 96 - 1.5).toFixed(1));
        }
        if (!online && cheats.preview && mineAim) {
            /* bounded simulation + throttle: no full 8s flight every frame */
            if (t - lastPrev > 140) {
                lastPrev = t;
                const sim = simulateShot(spot.x, HAND_Y, myAngle, p, PREVIEW_SAMPLES);
                previewEl.setAttribute("points", sim.samples.map((pt) => pt[0] + "," + pt[1]).join(" "));
            }
        } else if (previewEl.getAttribute("points")) {
            previewEl.setAttribute("points", "");
        }
    }

    /* ------------------------------ main loop ------------------------------ */
    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
        lastT = t;
        if (frozen) return; /* overlays/pause freeze flight, bot and the bar */
        phase += dt / (cheats.slow ? 2.7 : 0.9);
        const pp = phase % 2;
        power = pp < 1 ? pp : 2 - pp;
        maybeScheduleBot();
        if (anim.active) {
            anim.acc += dt;
            let guard = 0;
            while (anim.acc >= DT && anim.active && guard++ < 48) {
                anim.acc -= DT;
                stepAnim();
            }
        }
        const target = camTarget();
        cam += (target - cam) * Math.min(1, dt * 6);
        if (Math.abs(target - cam) < 0.5) cam = target;
        if (Math.abs(cam - lastCam) > 0.1) {
            svg.setAttribute("viewBox", fx(cam) + " 0 " + VW + " " + H);
            lastCam = cam;
        }
        drawDynamic(t);
        if (flashT > 0) {
            flashT -= dt;
            if (flashT <= 0) { flashT = 0; flashEl.textContent = ""; }
        }
    }

    /* -------------------------------- input -------------------------------- */
    function aimFromPointer(e) {
        if (!canAim() || angleLocked) return;
        const spot = curSpot();
        if (!spot || !svg.getScreenCTM) return;
        const ctm = svg.getScreenCTM();
        if (!ctm) return;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const w = pt.matrixTransform(ctm.inverse());
        setAngle(Math.atan2(HAND_Y - w.y, w.x - spot.x) * 180 / Math.PI);
    }
    svg.addEventListener("pointerdown", (e) => {
        if (destroyed) return;
        if (e.pointerType === "touch") {
            svgDrag = true;
            try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            aimFromPointer(e);
            e.preventDefault();
        } else if (e.button === 0) {
            e.preventDefault();
            aimFromPointer(e);
            tapAction(); /* first click confirms angle, second click shoots */
        }
    });
    svg.addEventListener("pointermove", (e) => {
        if (destroyed) return;
        if (e.pointerType === "touch") { if (svgDrag) aimFromPointer(e); }
        else aimFromPointer(e);
    });
    const onDocUp = (e) => {
        if (destroyed) return;
        if (!svgDrag) return; /* mouse clicks already fired on pointerdown */
        svgDrag = false;
        aimFromPointer(e);
        tapAction();
    };
    const onDocCancel = () => { if (destroyed) return; svgDrag = false; };
    document.addEventListener("pointerup", onDocUp);
    document.addEventListener("pointercancel", onDocCancel);
    cleanups.push(() => {
        document.removeEventListener("pointerup", onDocUp);
        document.removeEventListener("pointercancel", onDocCancel);
    });

    shootBtn.addEventListener("contextmenu", (e) => e.preventDefault());

    function bindHold(btn, delta) {
        let t1 = 0, iv = 0;
        const step = () => { if (canAim()) { unlockAngle(); setAngle(myAngle + delta); } };
        const stop = () => {
            if (t1) { clearTimeout(t1); t1 = 0; }
            if (iv) { clearInterval(iv); iv = 0; }
        };
        const down = (e) => {
            e.preventDefault();
            if (!canAim()) return;
            step(); stop();
            t1 = setTimeout(() => { iv = setInterval(step, 90); }, 380);
        };
        const click = (e) => { if (e.detail === 0) step(); }; /* keyboard activation */
        btn.addEventListener("pointerdown", down);
        btn.addEventListener("pointerup", stop);
        btn.addEventListener("pointerleave", stop);
        btn.addEventListener("pointercancel", stop);
        btn.addEventListener("click", click);
        cleanups.push(() => {
            stop();
            btn.removeEventListener("pointerdown", down);
            btn.removeEventListener("pointerup", stop);
            btn.removeEventListener("pointerleave", stop);
            btn.removeEventListener("pointercancel", stop);
            btn.removeEventListener("click", click);
        });
    }
    bindHold(holdDn, -1);
    bindHold(holdUp, 1);

    const onKeyDown = (e) => {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = e.target ? e.target.tagName : "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault();
            return;
        }
        if (frozen) { e.preventDefault(); return; }
        if (c === "KeyR") {
            if (!online || room.isHost) submitAction({ type: "restart" });
            e.preventDefault();
            return;
        }
        if (c === "ArrowUp" || c === "ArrowDown" || c === "KeyW" || c === "KeyS") {
            e.preventDefault();
            if (canAim()) { unlockAngle(); setAngle(myAngle + ((c === "ArrowUp" || c === "KeyW") ? 1 : -1)); }
        } else if (c === "Space") {
            e.preventDefault();
            if (e.repeat) return;
            if (state && state.phase === "over") {
                if (!online || room.isHost) submitAction({ type: "restart" });
                return;
            }
            tapAction(); /* confirm angle, then shoot */
        }
    };
    document.addEventListener("keydown", onKeyDown);
    cleanups.push(() => {
        document.removeEventListener("keydown", onKeyDown);
    });

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) {
            if (!online || room.isHost) submitAction({ type: "restart", levelNum: curLevelNum });
            return;
        }
        if (t.closest("[data-shoot]")) { tapAction(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (!online && Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                if (k === "perfect") {
                    if (cheats.perfect && armPerfect()) {
                        toast("Click when the bar reaches the marker", 2.4);
                    } else {
                        perfectTarget = null;
                        if (cheats.perfect) cheats.perfect = false;
                    }
                }
                renderStatic();
            }
            return;
        }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "rematch" || a === "retry-level") {
            if (!online || room.isHost) submitAction({ type: "restart", levelNum: curLevelNum });
        } else if (a === "next-level") {
            if (!online || room.isHost) {
                const lvl = (state && state.levelNum) || curLevelNum || 1;
                const w = state ? state.winner : -1;
                const mine = mySlot();
                const won = w === mine || w === "draw";
                const next = won ? Math.min(9999, lvl + 1) : lvl;
                curLevelNum = next;
                submitAction({ type: "restart", levelNum: next });
            }
        } else if (a === "cheats") {
            toggleCheats();
        } else if (a === "closeCheats") {
            toggleCheats(false);
        }
    }
    root.addEventListener("click", handleClick);

    /* ------------------------------ bootstrap ------------------------------ */
    const _prog = loadCampaign();
    curLevelNum = clamp(_prog.unlocked || 1, 1, 9999);
    state = freshState([meName, "Bot"], 0, curLevelNum);
    afterState();

    renderStatic();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"basketball-shot"));
            if (destroyed) return;
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            clearRoundTimers();
            Array.from(liveTimers).forEach(cancelTimer);
            cleanups.forEach((fn) => { try { fn(); } catch (err) { /* ignore */ } });
            root.removeEventListener("click", handleClick);
            root.replaceChildren();
        },
    };
}

