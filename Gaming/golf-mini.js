/* ==== GAME: golf-mini.js ==== */

/* =============================================================== */
/* Golf Mini - sports game (shared UI kit module)                    */
/* Top-down mini golf over six hand-built holes. Rotate the aim     */
/* arrow, charge the power bar, putt, and watch the ball roll.      */
/* Water costs a penalty stroke, sand slows the roll, each hole     */
/* caps at 8 strokes.                                               */
/* =============================================================== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- golf-mini (.gm-) ---- */
.game-app.gm{color:var(--gui-ink);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.game-app.gm > .game-panel[data-board]{
  position:relative;flex:0 0 auto;width:min(100%,calc((100dvh - 230px) * 560 / 340));
  min-width:0;min-height:320px;aspect-ratio:560/340;margin-inline:auto;
  padding:52px 8px 8px;box-sizing:border-box;
  border:1px solid var(--gui-line);border-radius:12px;overflow:hidden;background:#0b1020;
  user-select:none;-webkit-user-select:none;touch-action:none
}
.game-app.gm > .game-panel[data-board]:has(.gui-ov:not([hidden])){
  width:100%;margin-inline:0;min-height:min(70dvh,620px);aspect-ratio:auto;padding:8px
}
.gm .gui-board-top{z-index:3}
.gm .gui-ov{z-index:4}
.gm .gm-svg{display:block;width:100%;height:100%;min-height:0;touch-action:none;cursor:crosshair}
.gm .gm-board:has(.gui-ov:not([hidden])) .gm-svg{position:absolute;inset:0}
.gm .gm-fair{fill:#14532d;stroke:#052e16;stroke-width:4;stroke-linejoin:round}
.gm .gm-wall{stroke:#e2e8f0;stroke-width:5;stroke-linecap:round}
.gm .gm-water{fill:#2563eb;opacity:.9}
.gm .gm-wave{stroke:#dbeafe;stroke-width:1.6;opacity:.4;stroke-linecap:round}
.gm .gm-sand{fill:#d6b25e;opacity:.95}
.gm .gm-cup{fill:#0b1020;stroke:#f8fafc;stroke-width:1.5}
.gm .gm-pole{stroke:#f8fafc;stroke-width:2;stroke-linecap:round}
.gm .gm-flag{fill:#ef4444;stroke:none}
.gm .gm-tee{fill:#f8fafc;opacity:.5}
.gm .gm-ball{fill:#f8fafc;stroke:#0f172a;stroke-width:1.2}
.gm .gm-aim{stroke:#fde047;stroke-width:2.5;stroke-linecap:round}
.gm .gm-aimhead{fill:#fde047;stroke:none}
.gm .gm-power{fill:#1f2a55;stroke:#8792c8;stroke-width:1.5}
.gm .gm-powerfill{fill:#a3e635}
.gm .gm-txt{font-family:inherit;text-anchor:middle}
.gm .gm-hint{text-anchor:start;letter-spacing:.06em}
.gm .gm-status span[data-hud]{max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gm .gm-win{color:var(--gui-green)}
.gm .gm-lose{color:var(--gui-red)}
.gm .gm-sub{margin:0;color:var(--gui-muted);font:600 11px/1.7 ui-monospace,SFMono-Regular,Menlo,monospace}
@media (max-width:640px){
  .game-app.gm > .game-panel[data-board]{padding-top:62px}
  .game-app.gm > .game-panel[data-board]:has(.gui-ov:not([hidden])){padding:8px}
}
`;


export const META = {
    id: "golf-mini",
    name: "Golf Mini",
    category: "sports",
    catLabel: "Sports",
    desc: "Six holes of mini golf: aim, charge, avoid water and sand.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5v38"/><path d="M15 8l19 6.5L15 21"/><path d="M7 43h34"/><circle cx="35" cy="36" r="6.5"/></svg>',
    bg: ["#a7f3d0", "#22c55e"],
};

/* ---------- pure rules + physics (exposed via _test) ---------- */
const VW = 560,
    VH = 400,
    R = 7,
    CUP_R = 11,
    CAPTURE_SPEED = 115;
const WALL_E = 0.85,
    FRICTION_BASE = 26,
    FRICTION_K = 0.8;
const SAND_MULT = 3.4,
    STOP_SPEED = 8;
const MIN_SHOT = 60,
    MAX_SHOT = 440;
const STROKE_CAP = 8;

/* six hand-authored holes: walls are segments [x1,y1,x2,y2],
 water/sand are rects [x,y,w,h], poly is the fairway outline */
const HOLES = [
    {
        name: "Open Lane",
        par: 2,
        poly: [
            [60, 120],
            [500, 120],
            [500, 290],
            [60, 290],
        ],
        walls: [
            [60, 120, 500, 120],
            [500, 120, 500, 290],
            [500, 290, 60, 290],
            [60, 290, 60, 120],
            [280, 120, 280, 178],
            [280, 232, 280, 290],
        ],
        water: [],
        sand: [],
        tee: { x: 105, y: 205 },
        cup: { x: 455, y: 205 },
    },
    {
        name: "Dogleg Bank",
        par: 3,
        poly: [
            [40, 240],
            [40, 360],
            [300, 360],
            [420, 240],
            [520, 240],
            [520, 60],
            [300, 60],
            [300, 240],
        ],
        walls: [
            [40, 240, 40, 360],
            [40, 360, 300, 360],
            [300, 360, 420, 240],
            [420, 240, 520, 240],
            [520, 240, 520, 60],
            [520, 60, 300, 60],
            [300, 60, 300, 240],
            [40, 240, 300, 240],
        ],
        water: [],
        sand: [],
        tee: { x: 85, y: 300 },
        cup: { x: 470, y: 140 },
    },
    {
        name: "Twin Ponds",
        par: 3,
        poly: [
            [40, 60],
            [520, 60],
            [520, 340],
            [40, 340],
        ],
        walls: [
            [40, 60, 520, 60],
            [520, 60, 520, 340],
            [520, 340, 40, 340],
            [40, 340, 40, 60],
        ],
        water: [
            [240, 100, 90, 140],
            [240, 284, 90, 56],
        ],
        sand: [],
        tee: { x: 95, y: 262 },
        cup: { x: 465, y: 262 },
    },
    {
        name: "Serpentine",
        par: 4,
        poly: [
            [40, 60],
            [520, 60],
            [520, 370],
            [40, 370],
        ],
        walls: [
            [40, 60, 520, 60],
            [520, 60, 520, 370],
            [520, 370, 40, 370],
            [40, 370, 40, 60],
            [40, 280, 440, 280],
            [120, 160, 520, 160],
        ],
        water: [],
        sand: [],
        tee: { x: 75, y: 325 },
        cup: { x: 95, y: 110 },
    },
    {
        name: "Bunker Alley",
        par: 2,
        poly: [
            [40, 60],
            [520, 60],
            [520, 360],
            [40, 360],
        ],
        walls: [
            [40, 60, 520, 60],
            [520, 60, 520, 360],
            [520, 360, 40, 360],
            [40, 360, 40, 60],
        ],
        water: [[360, 70, 160, 100]],
        sand: [
            [185, 75, 55, 55],
            [150, 150, 120, 55],
        ],
        tee: { x: 85, y: 120 },
        cup: { x: 290, y: 108 },
    },
    {
        name: "Pinch Point",
        par: 2,
        poly: [
            [40, 60],
            [520, 60],
            [520, 360],
            [40, 360],
        ],
        walls: [
            [40, 60, 520, 60],
            [520, 60, 520, 360],
            [520, 360, 40, 360],
            [40, 360, 40, 60],
            [240, 60, 340, 160],
            [240, 360, 340, 260],
        ],
        water: [],
        sand: [],
        tee: { x: 95, y: 210 },
        cup: { x: 470, y: 210 },
    },
];
const PAR_TOTAL = HOLES.reduce((s, h) => s + h.par, 0);

function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}
function shotSpeed(power) {
    return MIN_SHOT + (MAX_SHOT - MIN_SHOT) * clamp01(power);
}

function closestOnSeg(px, py, ax, ay, bx, by) {
    const abx = bx - ax,
        aby = by - ay;
    const len = abx * abx + aby * aby;
    let t = len > 0 ? ((px - ax) * abx + (py - ay) * aby) / len : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return { x: ax + abx * t, y: ay + aby * t };
}

/* shared physics step: friction, wall reflections (any angle),
  water detection, cup capture. Mutates st, returns an event:
  "" | "water" | "cup". st = {x,y,vx,vy,walls,waters,sands,cup} */
function stepBall(st, dtMs) {
    const dt = Math.max(0, Math.min(100, dtMs)) / 1000;
    const n = Math.max(1, Math.ceil(dt * 120));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
        if (st.holed) return "cup";
        st.x += st.vx * h;
        st.y += st.vy * h;
        /* walls: reflect off the closest point of each segment */
        const walls = st.walls || [];
        for (let k = 0; k < walls.length; k++) {
            const w = walls[k];
            const q = closestOnSeg(st.x, st.y, w[0], w[1], w[2], w[3]);
            let dx = st.x - q.x,
                dy = st.y - q.y;
            let d = Math.hypot(dx, dy);
            if (d < R) {
                if (d < 0.0001) {
                    dx = 1;
                    dy = 0;
                    d = 1;
                }
                const nx = dx / d,
                    ny = dy / d;
                st.x = q.x + nx * R;
                st.y = q.y + ny * R;
                const vn = st.vx * nx + st.vy * ny;
                if (vn < 0) {
                    st.vx -= (1 + WALL_E) * vn * nx;
                    st.vy -= (1 + WALL_E) * vn * ny;
                }
            }
        }
        /* water: penalty is applied by the caller (ball reset) */
        const waters = st.waters || [];
        for (let k = 0; k < waters.length; k++) {
            const r = waters[k];
            if (
                st.x > r[0] &&
                st.x < r[0] + r[2] &&
                st.y > r[1] &&
                st.y < r[1] + r[3]
            ) {
                st.vx = 0;
                st.vy = 0;
                return "water";
            }
        }
        /* cup capture: close enough and not too fast */
        const cd = Math.hypot(st.x - st.cup.x, st.y - st.cup.y);
        const sp = Math.hypot(st.vx, st.vy);
        if (cd < CUP_R && sp < CAPTURE_SPEED) {
            st.vx = 0;
            st.vy = 0;
            st.holed = true;
            st.x = st.cup.x;
            st.y = st.cup.y;
            return "cup";
        }
        /* rolling friction (stronger in sand) */
        const sands = st.sands || [];
        let inSand = false;
        for (let k = 0; k < sands.length; k++) {
            const s = sands[k];
            if (
                st.x > s[0] &&
                st.x < s[0] + s[2] &&
                st.y > s[1] &&
                st.y < s[1] + s[3]
            ) {
                inSand = true;
                break;
            }
        }
        const dec =
            (FRICTION_BASE + FRICTION_K * sp) * (inSand ? SAND_MULT : 1) * h;
        const ns = Math.max(0, sp - dec);
        if (ns < STOP_SPEED) {
            st.vx = 0;
            st.vy = 0;
        } else if (sp > 0) {
            const f = ns / sp;
            st.vx *= f;
            st.vy *= f;
        }
    }
    return "";
}

/* play a hole with scripted shots (fixed 16ms steps, deterministic).
  shots: [{angle, power}, ...] with angle in degrees (0 = right,
  90 = down). Returns {strokes, holed, capped, splashes, x, y}. */
function simulateHole(holeIdx, shots) {
    const h = HOLES[holeIdx];
    const st = {
        x: h.tee.x,
        y: h.tee.y,
        vx: 0,
        vy: 0,
        holed: false,
        walls: h.walls,
        waters: h.water,
        sands: h.sand,
        cup: h.cup,
    };
    let strokes = 0,
        splashes = 0,
        capped = false;
    for (let i = 0; i < shots.length; i++) {
        if (st.holed) break;
        strokes++;
        const s = shots[i];
        const v = shotSpeed(s.power);
        const a = (s.angle * Math.PI) / 180;
        const sx = st.x,
            sy = st.y;
        st.vx = Math.cos(a) * v;
        st.vy = Math.sin(a) * v;
        let guard = 0;
        while (guard++ < 2500) {
            const ev = stepBall(st, 16);
            if (ev === "cup") break;
            if (ev === "water") {
                strokes++;
                splashes++;
                st.x = sx;
                st.y = sy;
                st.vx = 0;
                st.vy = 0;
                break;
            }
            if (st.vx === 0 && st.vy === 0) break;
        }
        if (!st.holed && strokes >= STROKE_CAP) {
            capped = true;
            break;
        }
    }
    return {
        strokes: strokes,
        holed: !!st.holed,
        capped: capped,
        splashes: splashes,
        x: st.x,
        y: st.y,
    };
}

/* scripted completions, one list per hole, found by power search
  over the same stepBall physics; each proves the hole can be
  finished (total 10 strokes, well under the win limit of 20) */
const SOLUTIONS = [
    [{ angle: 0, power: 0.85 }],
    [
        { angle: 0, power: 0.78 },
        { angle: 322, power: 0.29 },
    ],
    [{ angle: 0, power: 0.9 }],
    [
        { angle: 0, power: 0.86 },
        { angle: 270, power: 0.1 },
        { angle: 180, power: 0.78 },
        { angle: 264.3, power: 0.3 },
    ],
    [{ angle: 356.6, power: 0.85 }],
    [{ angle: 0, power: 0.9 }],
];

export const _test = {
    HOLES,
    PAR_TOTAL,
    STROKE_CAP,
    R,
    CUP_R,
    CAPTURE_SPEED,
    MIN_SHOT,
    MAX_SHOT,
    shotSpeed,
    stepBall,
    simulateHole,
    SOLUTIONS,
};

/* ---------------- module ---------------- */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"golf-mini"), GAME_CSS);
    const { category = META.category, onExit = () => {} } = context;
    const fx = (n) => (Math.round(n * 10) / 10).toFixed(1);
    const VIEW = { x: 0, y: 40, w: VW, h: 340 };
    let destroyed = false;

    /* ---------- shell (UI kit): HUD, info, overlays ---------- */
    const ui = createGameShell(root, {
        prefix: "gm",
        category,
        hud: {
            values: { round: "1/6", score: "0", best: "—", time: "Aim" },
        },
        info: [
            {
                raw: '<span class="gui-chip gm-status"><i class="gui-dot on"></i><span data-hud="status">Ready</span></span>',
            },
            { raw: '<span class="gui-chip">PAR <b data-hud="par">2</b></span>' },
            { raw: '<span class="gui-chip">STROKES <b data-hud="strokes">0</b></span>' },
            { raw: '<span class="gui-chip">AIM <b data-hud="aim">0°</b></span>' },
        ],
        board: {
            type: "builder",
            build(board, { mk }) {
                /* tight viewBox: the course fills the board instead of
                   floating in a tall empty canvas */
                const svg = mk("svg", {
                    viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`,
                    preserveAspectRatio: "xMidYMid meet",
                    class: "gm-svg",
                    "aria-label": "Mini golf course",
                }, board);
                const courseG = mk("g", { "data-el": "course" }, svg);
                const aimG = mk("g", { "data-el": "aimG", visibility: "hidden" }, svg);
                const aimLine = mk("line", {
                    class: "gm-aim", "data-el": "aimLine", x1: 10, y1: 0, x2: 50, y2: 0,
                }, aimG);
                const aimHead = mk("polygon", {
                    class: "gm-aimhead", "data-el": "aimHead", points: "50,-6 64,0 50,6",
                }, aimG);
                const ballEl = mk("circle", { class: "gm-ball", "data-el": "ball", r: R }, svg);
                const meter = mk("g", { class: "gm-meter" }, svg);
                mk("text", { class: "gm-txt", x: 14, y: 112, "font-size": 11, fill: "#9ca3af", text: "Pwr" }, meter);
                mk("rect", { class: "gm-power", x: 6, y: 120, width: 16, height: 200, rx: 4 }, meter);
                const powerFill = mk("rect", {
                    class: "gm-powerfill", "data-el": "powerFill", x: 8.5, y: 318, width: 11, height: 0,
                }, meter);
                const powerTxt = mk("text", {
                    class: "gm-txt", "data-el": "powerTxt", x: 14, y: 338, "font-size": 11,
                    fill: "#9ca3af", text: "0",
                }, meter);
                mk("text", {
                    class: "gm-txt gm-hint", x: 14, y: 364, "font-size": 9,
                    fill: "#6b7280", text: "HOLD & RELEASE",
                }, meter);
                return { svg, courseG, aimG, aimLine, aimHead, ballEl, powerFill, powerTxt };
            },
        },
        overlays: {
            help: {
                title: "How to play",
                closeLabel: "Close", closeAction: "help-close",
                sections: [
                    {
                        title: "Desktop", items: [
                            "Move the mouse over the course to point the aim arrow.",
                            "Hold the left mouse button to charge the power bar, release to putt. Keep moving the mouse while holding to fine-tune the aim.",
                            '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart.',
                        ],
                    },
                    {
                        title: "Mobile", items: [
                            "Touch and drag on the course to aim, keep holding to charge, then release to putt.",
                        ],
                    },
                    {
                        title: "Rules", items: [
                            "Six holes; water adds one penalty stroke and sand slows the ball.",
                            `Each hole is capped at ${STROKE_CAP} strokes.`,
                            `Finish in ${PAR_TOTAL + 4} strokes or fewer with fewer than two caps to win.`,
                        ],
                    },
                ],
                note: "Press H to reopen this guide",
                primary: "Got it", primaryAction: "help-close",
            },
            cheats: {
                title: "Cheats",
                closeLabel: "Close", closeAction: "cheat-close",
                toggles: [
                    { key: "cheat", value: "noCap", label: "Ignore stroke cap" },
                    { key: "cheat", value: "noPenalty", label: "No water penalty" },
                    { key: "cheat", value: "maxPower", label: "Always full power" },
                ],
                cardActions: [
                    { key: "cheatact", value: "skip", label: "Skip to next hole" },
                    { key: "cheatact", value: "sink", label: "Sink current ball" },
                    { key: "cheatact", value: "reset", label: "Reset strokes" },
                ],
            },
            pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
            over: {
                title: '<span data-ov="title">Course complete</span>',
                body: '<p class="gm-sub" data-ov="reason"></p>',
                primary: "Play again", primaryAction: "start",
            },
        },
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const svg = ui.svg;
    const board = ui.board;
    const courseG = ui.courseG;
    const aimG = ui.aimG;
    const aimLine = ui.aimLine;
    const aimHead = ui.aimHead;
    const ballEl = ui.ballEl;
    const powerFill = ui.powerFill;
    const powerTxt = ui.powerTxt;
    const hudStatus = $('[data-hud="status"]');
    const ovTitle = $('[data-ov="title"]');
    const ovReason = $('[data-ov="reason"]');

    /* ---------- state ---------- */
    let started = false,
        over = false;
    let paused = false,
        cheatsOpen = false,
        helpOpen = true; /* How to play is always the first thing on entry */
    const cheats = { noCap: false, noPenalty: false, maxPower: false };
    let mode = "aim"; /* aim | roll | between | done */
    let holeIdx = 0,
        strokes = 0;
    let totals = [],
        cappedCount = 0;
    let aimAngle = 0,
        charging = false,
        phase = 0,
        power = 0;
    let st = null,
        shotStart = { x: 0, y: 0 };
    let betweenT = 0;
    let rafId = 0,
        lastT = 0,
        acc = 0;
    let bestTotal = null;
    try {
        const saved = Number.parseInt(localStorage.getItem("golfMiniBest") || "", 10);
        if (Number.isFinite(saved) && saved > 0) bestTotal = saved;
    } catch (_) { /* storage blocked */ }

    /* ---------- rendering ---------- */
    function totalTaken() {
        let t = 0;
        for (let i = 0; i < HOLES.length; i++) {
            if (typeof totals[i] === "number") t += totals[i];
        }
        if (started && !over && typeof totals[holeIdx] !== "number") t += strokes;
        return t;
    }
    function syncOverlays() {
        ui.overlay("help").hidden = !helpOpen;
        ui.overlay("cheats").hidden = !cheatsOpen || helpOpen;
        ui.overlay("pause").hidden = !paused || cheatsOpen || helpOpen;
        ui.overlay("over").hidden = !over || cheatsOpen || helpOpen || paused;
    }
    function hud() {
        ui.setChip("round", `${Math.min(holeIdx + 1, HOLES.length)}/${HOLES.length}`);
        ui.setChip("score", String(totalTaken()));
        ui.setChip("best", bestTotal == null ? "—" : String(bestTotal));
        ui.setChip("time", over ? "Done" : mode === "roll" ? "Roll" : mode === "between" ? "Next" : "Aim");
        ui.setChip("par", String(HOLES[Math.min(holeIdx, HOLES.length - 1)].par));
        ui.setChip("strokes", String(strokes));
        ui.setChip("aim", `${Math.round(aimAngle)}°`);
        ui.setButton("pause", {
            label: paused ? "Resume" : "Pause",
            icon: paused ? "play" : "pause",
            disabled: !started || over,
        });
        ui.setButton("cheats", { active: Object.keys(cheats).some((k) => cheats[k]) });
        syncOverlays();
    }
    function banner(msg) {
        hudStatus.textContent = msg;
        hudStatus.setAttribute("title", msg);
    }
    function caption() {
        ui.setChip("aim", `${Math.round(aimAngle)}°`);
    }
    function renderCourse() {
        const h = HOLES[holeIdx];
        const mk = ui.mk;
        const nodes = [
            mk("polygon", { class: "gm-fair", points: h.poly.map((p) => p.join(",")).join(" ") }),
        ];
        for (const r of h.sand) {
            nodes.push(mk("rect", { class: "gm-sand", x: r[0], y: r[1], width: r[2], height: r[3] }));
        }
        for (const r of h.water) {
            nodes.push(mk("rect", { class: "gm-water", x: r[0], y: r[1], width: r[2], height: r[3] }));
            nodes.push(mk("line", {
                class: "gm-wave", x1: r[0] + 8, y1: r[1] + r[3] * 0.4,
                x2: r[0] + r[2] - 8, y2: r[1] + r[3] * 0.4,
            }));
        }
        for (const w of h.walls) {
            nodes.push(mk("line", { class: "gm-wall", x1: w[0], y1: w[1], x2: w[2], y2: w[3] }));
        }
        nodes.push(mk("circle", { class: "gm-tee", cx: h.tee.x, cy: h.tee.y, r: 3 }));
        nodes.push(mk("circle", { class: "gm-cup", cx: h.cup.x, cy: h.cup.y, r: CUP_R }));
        nodes.push(mk("line", {
            class: "gm-pole", x1: h.cup.x, y1: h.cup.y - 4,
            x2: h.cup.x, y2: h.cup.y - 30,
        }));
        nodes.push(mk("polygon", {
            class: "gm-flag",
            points: `${h.cup.x},${h.cup.y - 30} ${h.cup.x + 16},${h.cup.y - 24} ${h.cup.x},${h.cup.y - 18}`,
        }));
        courseG.replaceChildren(...nodes);
    }
    function renderBall() {
        ballEl.setAttribute("cx", fx(st.x));
        ballEl.setAttribute("cy", fx(st.y));
    }
    function renderAim() {
        if (mode !== "aim" || !st || st.holed || paused || cheatsOpen || helpOpen) {
            aimG.setAttribute("visibility", "hidden");
            return;
        }
        aimG.setAttribute("visibility", "visible");
        aimG.setAttribute(
            "transform",
            `translate(${fx(st.x)},${fx(st.y)}) rotate(${fx(aimAngle)})`,
        );
        const len = 26 + 40 * (charging ? power : 0);
        aimLine.setAttribute("x2", String(10 + len));
        aimHead.setAttribute("points", `${10 + len},-6 ${22 + len},0 ${10 + len},6`);
    }
    function renderPower() {
        const p = charging ? power : 0;
        powerFill.setAttribute("y", String(318 - 194 * p));
        powerFill.setAttribute("height", String(194 * p));
        powerFill.setAttribute("fill", p < 0.5 ? "#a3e635" : p < 0.8 ? "#fbbf24" : "#f87171");
        powerTxt.textContent = String(Math.round(p * 100));
    }

    /* ---------- flow ---------- */
    function setAim(a) {
        aimAngle = (a + 720) % 360;
        caption();
        renderAim();
    }
    function startCharge() {
        if (charging || mode !== "aim" || !started || over || !st || st.holed || frozen()) return;
        charging = true;
        phase = 0;
        power = 0;
    }
    function releaseCharge() {
        if (!charging) return;
        charging = false;
        if (mode === "aim" && started && !over && !paused) putt();
    }
    function putt() {
        if (mode !== "aim" || !st || st.holed) return;
        strokes++;
        shotStart = { x: st.x, y: st.y };
        const v = shotSpeed(cheats.maxPower ? 1 : power);
        const a = (aimAngle * Math.PI) / 180;
        st.vx = Math.cos(a) * v;
        st.vy = Math.sin(a) * v;
        power = 0;
        phase = 0;
        renderPower();
        mode = "roll";
        acc = 0;
        banner("Rolling...");
        renderAim();
        hud();
    }
    function onWater() {
        if (!cheats.noPenalty) strokes++;
        banner(
            cheats.noPenalty
                ? "Splash! No penalty (cheat) - ball back at the last spot."
                : "Splash! One stroke penalty - ball back at the last spot.",
        );
        st.x = shotStart.x;
        st.y = shotStart.y;
        st.vx = 0;
        st.vy = 0;
        renderBall();
        if (!cheats.noCap && strokes >= STROKE_CAP && !st.holed) return capOut();
        mode = "aim";
        hud();
        renderAim();
    }
    function onCup() {
        totals[holeIdx] = strokes;
        const h = HOLES[holeIdx];
        banner(
            `In the cup! Hole ${holeIdx + 1} took ${strokes} stroke${strokes === 1 ? "" : "s"} (par ${h.par}).`,
        );
        renderBall();
        mode = "between";
        betweenT = 1.5;
        hud();
    }
    function onStopped() {
        if (!cheats.noCap && strokes >= STROKE_CAP) return capOut();
        mode = "aim";
        banner(`Stroke ${strokes} done. Line up the next one.`);
        renderAim();
        hud();
    }
    function capOut() {
        totals[holeIdx] = STROKE_CAP;
        cappedCount++;
        banner(`Stroke cap of ${STROKE_CAP} reached on hole ${holeIdx + 1} - moving on.`);
        mode = "between";
        betweenT = 1.6;
        hud();
    }
    function nextHole() {
        holeIdx++;
        if (holeIdx >= HOLES.length) return finish();
        loadHole(holeIdx);
    }
    function loadHole(i) {
        const h = HOLES[i];
        holeIdx = i;
        strokes = 0;
        st = {
            x: h.tee.x,
            y: h.tee.y,
            vx: 0,
            vy: 0,
            holed: false,
            walls: h.walls,
            waters: h.water,
            sands: h.sand,
            cup: h.cup,
        };
        aimAngle = ((Math.atan2(h.cup.y - h.tee.y, h.cup.x - h.tee.x) * 180) / Math.PI + 360) % 360;
        charging = false;
        power = 0;
        phase = 0;
        mode = "aim";
        renderCourse();
        renderBall();
        renderAim();
        renderPower();
        caption();
        hud();
        banner(`Hole ${i + 1}: ${h.name}. Aim, charge, putt.`);
    }
    function finish() {
        over = true;
        mode = "done";
        stopLoop();
        const total = totals.reduce((s, v) => s + v, 0);
        if (bestTotal == null || total < bestTotal) {
            bestTotal = total;
            try { localStorage.setItem("golfMiniBest", String(total)); } catch (_) { /* storage blocked */ }
        }
        const win = total <= PAR_TOTAL + 4 && cappedCount < 2;
        let card = "";
        for (let i = 0; i < HOLES.length; i++) {
            card += `H${i + 1} ${totals[i]}/${HOLES[i].par}`;
            card += i === 2 || i === 5 ? "<br>" : ", ";
        }
        let reason = `${card}Total ${total} strokes (par ${PAR_TOTAL}, limit ${PAR_TOTAL + 4}).`;
        if (cappedCount >= 2) reason += ` Stroke cap hit on ${cappedCount} holes.`;
        else if (!win) reason += " Over the limit.";
        ovTitle.textContent = win ? "Great round!" : "Over the limit";
        ovTitle.className = win ? "gm-win mgp-win" : "gm-lose mgp-lose";
        ovReason.innerHTML = reason;
        hud();
        banner(win ? "Course complete - great round!" : "Course complete.");
    }
    function startGame() {
        stopLoop();
        totals = [];
        cappedCount = 0;
        over = false;
        paused = false;
        cheatsOpen = false;
        helpOpen = false;
        started = true;
        loadHole(0);
        hud();
        ensureLoop();
    }

    /* ---------- overlay toggles ---------- */
    function frozen() { return helpOpen || cheatsOpen || paused; }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            cheatsOpen = false;
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
        }
        hud();
        renderAim();
    }
    function closeHelp() {
        const wasHelp = helpOpen;
        toggleHelp(false);
        if (wasHelp && !started) startGame();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) {
            helpOpen = false;
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
        }
        hud();
        renderAim();
    }
    function togglePause(on) {
        if (!started || over) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            charging = false;
            power = 0;
            phase = 0;
            renderPower();
            renderAim();
            stopLoop();
        } else {
            ensureLoop();
        }
        hud();
    }
    function restart() {
        startGame();
    }
    function cheatAction(key) {
        if (!started || over) return;
        if (key === "skip") {
            paused = false;
            helpOpen = false;
            cheatsOpen = false;
            nextHole();
            ensureLoop();
        } else if (key === "sink") {
            if (st && !st.holed) {
                st.holed = true;
                onCup();
            }
            paused = false;
            ensureLoop();
        } else if (key === "reset") {
            strokes = 0;
            hud();
        }
        renderAim();
    }

    /* ---------- main loop ---------- */
    function loop(t) {
        if (destroyed) return;
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (frozen()) {
            rafId = requestAnimationFrame(loop);
            return;
        }
        if (mode === "aim") {
            if (charging) {
                phase += dt / 0.85; /* 0 to 1 and back in 0.85s */
                const pp = phase % 2;
                power = pp < 1 ? pp : 2 - pp;
                renderPower();
            }
            renderAim();
        } else if (mode === "roll") {
            acc += dt;
            while (acc >= 0.016) {
                acc -= 0.016;
                const ev = stepBall(st, 16);
                if (ev === "water") {
                    onWater();
                    break;
                }
                if (ev === "cup") {
                    onCup();
                    break;
                }
                if (st.vx === 0 && st.vy === 0) {
                    onStopped();
                    break;
                }
            }
            renderBall();
        } else if (mode === "between") {
            betweenT -= dt;
            if (betweenT <= 0) nextHole();
        }
        if (mode === "done") {
            rafId = 0;
            return;
        }
        rafId = requestAnimationFrame(loop);
    }
    function stopLoop() {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        lastT = 0;
        acc = 0;
    }
    function ensureLoop() {
        if (!rafId && !frozen()) rafId = requestAnimationFrame(loop);
    }

    /* ---------- events: pointer only (mouse + touch), no gameplay keys ---------- */
    const onKey = (e) => {
        if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
        const c = e.code;
        if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
        if (c === "KeyP" || c === "Escape") {
            if (helpOpen) closeHelp();
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault();
        }
    };

    function canAim() {
        return !destroyed && started && !over && mode === "aim" && !frozen();
    }
    function coursePoint(e) {
        if (typeof svg.createSVGPoint === "function" && typeof svg.getScreenCTM === "function") {
            const pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            const ctm = svg.getScreenCTM();
            if (ctm) return pt.matrixTransform(ctm.inverse());
        }
        const r = board.getBoundingClientRect();
        return {
            x: VIEW.x + ((e.clientX - r.left) / Math.max(1, r.width)) * VIEW.w,
            y: VIEW.y + ((e.clientY - r.top) / Math.max(1, r.height)) * VIEW.h,
        };
    }
    function aimAtPoint(p) {
        if (!st) return;
        const dx = p.x - st.x,
            dy = p.y - st.y;
        if (Math.hypot(dx, dy) < 5) return; /* ignore jitter around the ball */
        setAim((Math.atan2(dy, dx) * 180) / Math.PI);
    }
    let pointerId = null;
    const onBoardDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (!canAim()) return;
        e.preventDefault();
        pointerId = e.pointerId;
        try { board.setPointerCapture?.(e.pointerId); } catch (_) { /* capture unsupported */ }
        aimAtPoint(coursePoint(e));
        startCharge();
    };
    const onBoardMove = (e) => {
        if (!canAim() || (pointerId !== null && e.pointerId !== pointerId)) return;
        aimAtPoint(coursePoint(e));
    };
    const onPointerUp = (e) => {
        if (pointerId === null || (e && e.pointerId !== undefined && e.pointerId !== pointerId)) return;
        const id = e && e.pointerId;
        pointerId = null;
        try { if (id !== undefined) board.releasePointerCapture?.(id); } catch (_) { /* already released */ }
        releaseCharge();
    };

    const onDown = (e) => {
        const btn = e.target.closest ? e.target.closest("button") : null;
        if (btn) e.preventDefault(); /* keep focus off buttons */
    };
    const onClick = (e) => {
        if (destroyed) return;
        const t = e.target;
        if (!t || !t.closest) return;
        const action = t.closest("[data-ui-action]");
        if (action) {
            const a = action.dataset.uiAction;
            if (a === "help") return toggleHelp();
            if (a === "help-close") return closeHelp();
            if (a === "cheats") return toggleCheats();
            if (a === "cheat-close") return toggleCheats(false);
            if (a === "pause") return togglePause();
            if (a === "resume") return togglePause(false);
            if (a === "restart") return restart();
            if (a === "start") return startGame();
            if (a === "exit") return onExit();
            return;
        }
        const sw = t.closest("[data-cheat]");
        if (sw) {
            const k = sw.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(cheats, k)) {
                cheats[k] = !cheats[k];
                sw.classList.toggle("on", cheats[k]);
                const em = sw.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
                hud();
            }
            return;
        }
        const ca = t.closest("[data-cheatact]");
        if (ca) { cheatAction(ca.dataset.cheatact); return; }
    };
    board.addEventListener("pointerdown", onBoardDown);
    board.addEventListener("pointermove", onBoardMove);
    board.addEventListener("pointerup", onPointerUp);
    board.addEventListener("pointercancel", onPointerUp);
    board.addEventListener("lostpointercapture", onPointerUp);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);

    /* ---------- boot: help first, then the course ---------- */
    loadHole(0);
    renderPower();
    hud();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"golf-mini"));
            destroyed = true;
            charging = false;
            pointerId = null;
            stopLoop();
            board.removeEventListener("pointerdown", onBoardDown);
            board.removeEventListener("pointermove", onBoardMove);
            board.removeEventListener("pointerup", onPointerUp);
            board.removeEventListener("pointercancel", onPointerUp);
            board.removeEventListener("lostpointercapture", onPointerUp);
            document.removeEventListener("pointerup", onPointerUp);
            document.removeEventListener("pointercancel", onPointerUp);
            root.removeEventListener("pointerdown", onDown);
            root.removeEventListener("click", onClick);
            document.removeEventListener("keydown", onKey);
        },
    };
}
