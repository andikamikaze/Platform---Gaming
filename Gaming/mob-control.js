/*
  mob-control.js — Mob Control (terinspirasi game Mob Control)
  - File mengikuti template: export META + export mount(root, context).
  - id harus sama dengan nama file tanpa .js  ->  "mob-control"
  - Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- mob-control (.mc-) ---- */
.game-app[data-mc] > .mc-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-height:0;width:100%;padding:46px 8px 8px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0b1526}
.game-app[data-mc] > .mc-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.game-app[data-mc] [data-board] .gui-board-top{z-index:3}
.game-app[data-mc] [data-board] .gui-ov{z-index:4}
.game-app[data-mc] .mc-canvas{display:block;width:min(100%,420px);max-height:100%;height:auto;touch-action:none;user-select:none;-webkit-user-select:none}
.game-app[data-mc] .mc-toast{position:absolute;left:50%;top:48px;transform:translateX(-50%);z-index:2;padding:6px 12px;border-radius:999px;background:rgba(11,21,38,.88);border:1px solid rgba(148,163,184,.28);color:#e2e8f0;font:700 11px/1.2 ui-monospace,monospace;letter-spacing:.03em;white-space:nowrap;pointer-events:none}
.game-app[data-mc] .mc-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface);color:var(--gui-muted);font:600 10px/1 ui-monospace,monospace;white-space:nowrap}
.game-app[data-mc] .mc-chip b{color:var(--gui-ink);font-weight:700;font-variant-numeric:tabular-nums}
.game-app[data-mc] .mc-side{font-weight:700}
.game-app[data-mc] .mc-status{color:var(--gui-ink)}
.game-app[data-mc] .gui-info .mc-chip{font-size:10px}

/* Overlays */
.game-app[data-mc] .mc-sub{margin:0 0 10px;font:600 11px/1.6 ui-monospace,monospace;color:var(--gui-muted)}
.game-app[data-mc] .mc-howto{margin:0;padding-left:18px;display:grid;gap:8px;font:600 11px/1.65 ui-monospace,monospace;color:var(--gui-muted)}
.game-app[data-mc] .mc-howto b{color:var(--gui-ink)}
.game-app[data-mc] .mc-key,.game-app[data-mc] .gui-kbd{display:inline-block;padding:1px 5px;border:1px solid var(--gui-line);border-bottom-width:2px;border-radius:5px;background:var(--gui-surface-soft);color:var(--gui-ink);font:inherit;line-height:1.2}
.game-app[data-mc] .mc-win{color:var(--gui-green)}
.game-app[data-mc] .mc-lose{color:var(--gui-red)}

/* SVG labels */
.game-app[data-mc] .mc-baselab{font:700 11px/1 ui-monospace,monospace;letter-spacing:.08em;text-anchor:middle;fill:currentColor}
.game-app[data-mc] .mc-gatetx{font:800 13px/1 ui-monospace,monospace;text-anchor:middle}
.game-app[data-mc] .mc-champtx{font:800 10px/1 ui-monospace,monospace;text-anchor:middle;fill:#422006}
.game-app[data-mc] .mc-youtx{font:700 9px/1 ui-monospace,monospace;text-anchor:middle;letter-spacing:.06em}

/* Touch pad */
.game-app[data-mc] .gui-pad.custom-pad{margin-top:10px}
.game-app[data-mc] .mc-pad{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%}
.game-app[data-mc] .mc-pad button{min-height:48px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);font:700 12px/1 ui-monospace,monospace;letter-spacing:.04em;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.game-app[data-mc] .mc-pad button svg{display:block;flex:none}
.game-app[data-mc] .mc-pad button:hover{border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app[data-mc] .mc-pad button:active,.game-app[data-mc] .mc-pad button.on{background:var(--gui-accent-soft);border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app[data-mc] .mc-pad .mc-fire{color:#f59e0b;border-color:rgba(245,158,11,.45);background:rgba(245,158,11,.08)}
.game-app[data-mc] .mc-pad .mc-fire:active,.game-app[data-mc] .mc-pad .mc-fire.on{background:rgba(245,158,11,.18);color:#fbbf24}
.game-app[data-mc] .mc-pad .mc-champbtn{color:#38bdf8;border-color:rgba(56,189,248,.45);background:rgba(56,189,248,.08);font-size:11px}
.game-app[data-mc] .mc-pad .mc-champbtn:disabled{opacity:.45;cursor:not-allowed}
.game-app[data-mc] .mc-hint{margin:8px 0 0;font:600 10px/1.5 ui-monospace,monospace;color:var(--gui-muted);text-align:center}

@media (max-width:640px){
  .game-app[data-mc] > .mc-board[data-board]{padding:42px 6px 6px;border-radius:10px}
  .game-app[data-mc] .mc-canvas{width:min(100%,100%)}
  .game-app[data-mc] .mc-toast{top:44px;font-size:10px;padding:5px 10px;max-width:calc(100% - 16px);white-space:normal;text-align:center}
  .game-app[data-mc] .mc-pad{gap:6px}
  .game-app[data-mc] .mc-pad button{min-height:44px;font-size:11px;border-radius:10px}
}
@media (pointer:coarse){
  .game-app[data-mc] .gui-pad.custom-pad{display:flex;flex-direction:column}
}
`;


export const META = {
    id: "mob-control",
    name: "Mob Control",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Slide your cannon, stream mobs through moving multiplier gates and smash the enemy base first.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="36" height="10" rx="3" fill="#7f1d1d" stroke="#fca5a5"/><path d="M14 9h20" stroke="#fca5a5"/><g><rect x="14" y="24" width="20" height="9" rx="3" fill="#065f46" stroke="#6ee7b7"/><text x="24" y="31" font-size="8" font-weight="800" text-anchor="middle" fill="#d1fae5" stroke="none">x2</text></g><circle cx="14" cy="42" r="3" fill="#38bdf8" stroke="none"/><circle cx="24" cy="42" r="3" fill="#38bdf8" stroke="none"/><circle cx="34" cy="42" r="3" fill="#38bdf8" stroke="none"/><path d="M24 40v-6" stroke="#38bdf8" stroke-width="4"/></svg>',
    bg: ["#164e63", "#0e7490"],
    bestKey: "mobControlBest",
};

/* =====================================================================
   LOGIKA MURNI (tanpa DOM) — deterministik, dipakai juga oleh generator
   level & mode online (host menjalankan simulasi otoritatif).
===================================================================== */
const W = 400, H = 560, GATE_Y = 300;
const RAIL = [482, 78];          // posisi Y meriam: side0 bawah, side1 atas
const DIR = [-1, 1];             // arah maju mob tiap side
const BASE_LINE = [506, 54];     // garis damage base milik side tsb
const TURRET_Y = [500, 58];
const TURRET_X = [140, 260];
const MAX_UNITS = 200;           // batas performa & ukuran snapshot online
const OPENING = 3;               // detik head-start utk pemenang coin toss
const SUDDEN_T = 150, SUDDEN_DPS = 3;
const SPEED_MOB = 92, SPEED_CHAMP = 78, SPEED_BULLET = 150, SPEED_CANNON = 150;
const FIRE_INT = 0.30, CHAMP_CD = 12, CHAMP_LEFT = 3;
const GATE_HW = 34;
const LEVEL_COUNT = 3;
const PUB_MS = 250, INPUT_MS = 100;
const GATE_LABEL = { x2: "\u00d72", x3: "\u00d73", add5: "+5", add10: "+10", sub3: "\u22123" };
const GATE_WEIGHT = { x3: 3.2, x2: 2.2, add10: 2.6, add5: 1.6, sub3: -5 };
const SIDE_NAME = ["BLUE", "RED"];
const SIDE_COL = ["#38bdf8", "#fb7185"];

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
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
function shuffle(arr, r) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = (r() * (i + 1)) | 0;
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
}

/* ---------- generator level acak yang DIJAMIN bisa diselesaikan ----------
   Strategi: roll konfigurasi (selalu >= 2 gate positif), lalu buktikan
   solvable dengan simulasi headless: pemain referensi (skill .92) melawan
   bot level tsb, dengan kondisi terburuk = bot jalan duluan (first = 1).
   Jika referensi menang <= 240 detik, level diterima. Maks 8 percobaan,
   lalu fallback ke konfigurasi mudah yang sudah terbukti. */
function rollCfg(li, seed) {
    const r = rng(seed);
    const strong = r() < 0.45 ? "x3" : "x2";
    const add = r() < 0.5 ? "add5" : "add10";
    const pool = li === 0 ? ["x2", "add5", "x2"]
        : li === 1 ? ["x2", "add10", "sub3", "x3"]
            : ["sub3", "x3", "add10", "x2"];
    const third = pool[(r() * pool.length) | 0];
    const ops = shuffle([strong, add, third], r);
    const gates = ops.map((op, i) => ({
        op, baseX: 80 + i * 120,
        range: 16 + r() * 8,                       // amplitudo geser (lane tak pernah overlap)
        omega: (0.22 + r() * 0.30) * (r() < 0.5 ? -1 : 1),
        phase: r() * 6.2832,
    }));
    return {
        hp: 200 + li * 80 + ((r() * 70) | 0),
        turretEvery: Math.max(1.35, 2.3 - li * 0.3 - r() * 0.25),
        skill: Math.min(0.85, 0.32 + li * 0.17 + r() * 0.08),
        botFire: 0.50 - li * 0.05,
        gates, seed,
    };
}
function fallbackCfg(li) {
    const ops = ["x2", "add5", "x2"];
    return {
        hp: 180 + li * 40, turretEvery: 2.4, skill: 0.30 + 0.10 * li, botFire: 0.60,
        gates: ops.map((op, i) => ({ op, baseX: 80 + i * 120, range: 14, omega: 0.25 * (i % 2 ? -1 : 1), phase: i * 2.1 })),
        seed: 0,
    };
}
function genLevel(li, seed) {
    for (let k = 0; k < 8; k++) {
        const s = (seed + k * 7919) >>> 0;
        const cfg = rollCfg(li, s);
        if (isSolvable(cfg, (s ^ 0x9e3779b9) >>> 0)) return cfg;
    }
    return fallbackCfg(li);
}
function isSolvable(cfg, seed) {
    const sim = createSim(0, cfg, seed, { first: 1 }); // worst case: musuh duluan
    sim.phase = "opening";
    let t = 0;
    while (sim.phase !== "end" && t < 240) {
        const a = botThink(sim, 0, 0.1, 0.92);
        const b = botThink(sim, 1, 0.1, cfg.skill);
        if (a.champ) tryChamp(sim, 0);
        if (b.champ) tryChamp(sim, 1);
        sim.inputs[0] = a; sim.inputs[1] = b;
        stepSim(sim, 0.1, 0.05);
        t += 0.1;
    }
    return sim.winner === 0;
}

/* ---------- dunia / simulasi ---------- */
function mkCannon() { return { x: 200, aim: 0, left: CHAMP_LEFT, cd: 0, fireT: 0 }; }
function mkBot() { return { decideT: 0, gate: 0, jit: 0, cycleT: 0, on: true }; }
function mkInput() { return { move: 0, aim: 0, firing: false }; }

function createSim(li, cfg, seed, opts = {}) {
    const score = opts.score || [0, 0];
    return {
        li, cfg, rnd: rng(seed),
        sides: opts.sides || [0, 1],   // sides[actor] -> side di papan (acak saat online)
        first: opts.first || 0,        // pemenang coin toss "jalan duluan"
        pvp: !!opts.pvp, cheats: opts.cheats || null, mySide: opts.mySide || 0,
        phase: "ready", t: 0, openT: OPENING, winner: null,
        hp: [cfg.hp, cfg.hp], score: [...score], baseScore: [...score],
        gates: cfg.gates.map((g) => ({ ...g, x: g.baseX, budget: 3 })),
        units: [], bullets: [], uid: 1, bid: 1,
        cannons: [mkCannon(), mkCannon()],
        inputs: [mkInput(), mkInput()],
        bots: [mkBot(), mkBot()],
        turretT: [1.0, 1.4],
    };
}

function spawnMob(sim, side, champ, x, y, dx, dy, gated) {
    if (sim.units.length >= MAX_UNITS) return;
    sim.units.push({
        id: sim.uid++, x, y, dx, dy, side, dir: DIR[side],
        champ, hp: champ ? 3 : 1, r: champ ? 12 : 6.5, gated, cc: 0, dead: false,
    });
}
function fireCannon(sim, side, champ) {
    const c = sim.cannons[side];
    spawnMob(sim, side, champ, c.x, RAIL[side] + DIR[side] * 22,
        Math.sin(c.aim), DIR[side] * Math.cos(c.aim), false);
}
function tryChamp(sim, side) {
    if (sim.phase !== "opening" && sim.phase !== "battle") return false;
    if (sim.phase === "opening" && sim.first !== side) return false;
    const c = sim.cannons[side];
    const ch = sim.cheats || {};
    const inf = ch.inchamp && side === sim.mySide;
    if (!inf && (c.left <= 0 || c.cd > 0)) return false;
    fireCannon(sim, side, true);
    if (!inf) { c.left--; c.cd = CHAMP_CD; }
    return true;
}
function homeDir(sim, u) {
    const tx = 130 + sim.rnd() * 140, ty = BASE_LINE[1 - u.side];
    const hx = tx - u.x, hy = ty - u.y;
    const n = Math.hypot(hx, hy) || 1;
    return [hx / n, hy / n];
}

/* Gate = PABRIK PASUKAN: mob yang menyentuh gate memicu matematika gate.
   x2/x3 mengkloning mob, +5/+10 melahirkan pasukan baru, -3 memakan
   3 mob per detik (budget regenerasi; gate memudar saat "kenyang"). */
function hitGate(sim, u, g) {
    u.gated = true;
    const r = sim.rnd;
    if (g.op === "sub3" && g.budget >= 1) { g.budget -= 1; u.dead = true; return; }
    const [hx, hy] = homeDir(sim, u);
    if (g.op !== "sub3") {
        const n = g.op === "x2" ? 1 : g.op === "x3" ? 2 : g.op === "add5" ? 5 : g.op === "add10" ? 10 : 0;
        const baseAng = Math.atan2(hx, hy * u.dir);
        for (let i = 0; i < n; i++) {
            if (sim.units.length >= MAX_UNITS) break;
            const ang = baseAng + (i - (n - 1) / 2) * 0.06 + (r() - 0.5) * 0.05;
            const px = g.x + (i - (n - 1) / 2) * 7 + (r() - 0.5) * 6;
            spawnMob(sim, u.side, false, px, GATE_Y + u.dir * 8, Math.sin(ang), u.dir * Math.cos(ang), true);
        }
    }
    u.dx = hx; u.dy = hy;
}

/* Bot: membidik gate positif terbaik, bergerak mengikutinya, menembak
   dalam burst. Skill mengatur akurasi & tempo. Dipakai juga sebagai
   "pemain referensi" saat membuktikan level solvable. */
function botThink(sim, side, dt, skill) {
    const b = sim.bots[side], c = sim.cannons[side], r = sim.rnd;
    b.decideT -= dt;
    if (b.decideT <= 0) {
        b.decideT = 0.7 + r() * 0.6;
        let best = 0, bw = -1e9;
        sim.gates.forEach((g, i) => {
            const wgt = (GATE_WEIGHT[g.op] || 0) + r() * 0.6;
            if (wgt > bw) { bw = wgt; best = i; }
        });
        b.gate = best;
        b.jit = (r() - 0.5) * (0.22 - 0.16 * skill);
    }
    b.cycleT -= dt;
    if (b.cycleT <= 0) {
        b.on = !b.on;
        b.cycleT = b.on ? 0.9 + 0.9 * skill : 1.5 - 1.05 * skill;
    }
    const g = sim.gates[b.gate];
    const diff = g.x - c.x;
    const move = Math.abs(diff) <= 7 ? 0 : Math.sign(diff);
    const fwd = (GATE_Y - RAIL[side]) * DIR[side];
    const aim = clamp(Math.atan2(g.x + (r() - 0.5) * 10 - c.x, fwd) + b.jit, -1.02, 1.02);
    const champ = b.on && c.left > 0 && c.cd <= 0 && r() < dt * 0.25;
    return { move, aim, firing: b.on, champ };
}

function stepSim(sim, dt, maxSub = 0.02) {
    if (sim.phase === "ready" || sim.phase === "end") return;
    let rem = dt;
    while (rem > 1e-9 && sim.phase !== "end") {
        const sub = Math.min(rem, maxSub); rem -= sub;
        sim.t += sub;
        if (sim.phase === "opening") {
            sim.openT -= sub;
            if (sim.openT <= 0) { sim.openT = 0; sim.phase = "battle"; }
        }
        const ch = sim.cheats || {};
        /* gate bergeser kanan-kiri (sinusoidal dalam lane masing-masing) */
        for (const g of sim.gates) {
            g.x = g.baseX + Math.sin(sim.t * g.omega + g.phase) * g.range;
            g.budget = Math.min(3, g.budget + 3 * sub);
        }
        /* meriam: geser rel, bidik, tembak (opening: hanya pemenang coin toss) */
        for (let s = 0; s < 2; s++) {
            const c = sim.cannons[s], inp = sim.inputs[s];
            c.x = clamp(c.x + inp.move * SPEED_CANNON * sub, 46, 354);
            c.aim = clamp(inp.aim, -1.05, 1.05);
            c.cd = Math.max(0, c.cd - sub); c.fireT -= sub;
            const my = s === sim.mySide;
            const allowed = (sim.phase === "battle" || sim.first === s) && inp.firing
                && !(ch.freeze && s !== sim.mySide);
            if (allowed && c.fireT <= 0) {
                fireCannon(sim, s, false);
                c.fireT = my && ch.rapid ? 0.1
                    : (s === 1 && !sim.pvp ? sim.cfg.botFire : FIRE_INT);
            }
        }
        /* turret kedua base */
        for (let s = 0; s < 2; s++) {
            sim.turretT[s] -= sub;
            if (sim.turretT[s] <= 0) {
                sim.turretT[s] = sim.cfg.turretEvery;
                if (sim.phase === "battle" && !(ch.freeze && s !== sim.mySide)) {
                    for (const tx of TURRET_X)
                        sim.bullets.push({ id: sim.bid++, x: tx, y: TURRET_Y[s], dir: DIR[s], owner: s, dead: false });
                }
            }
        }
        /* mob: terbang, picu gate saat melintas, lalu homing ke base lawan */
        for (const u of sim.units) {
            if (u.dead) continue;
            const sp = u.champ ? SPEED_CHAMP : SPEED_MOB;
            const py = u.y;
            u.x += u.dx * sp * sub; u.y += u.dy * sp * sub;
            u.cc = Math.max(0, u.cc - sub);
            if (!u.gated) {
                const crossed = u.dir < 0 ? (py > GATE_Y && u.y <= GATE_Y) : (py < GATE_Y && u.y >= GATE_Y);
                if (crossed) {
                    for (const g of sim.gates) {
                        if (Math.abs(u.x - g.x) <= GATE_HW) { hitGate(sim, u, g); break; }
                    }
                }
            }
        }
        for (const b of sim.bullets) b.y += b.dir * SPEED_BULLET * sub;
        /* peluru vs mob lawan */
        for (const b of sim.bullets) {
            if (b.dead) continue;
            for (const u of sim.units) {
                if (u.dead || u.side === b.owner) continue;
                const dx = b.x - u.x, dy = b.y - u.y, rr = u.r + 3.5;
                if (dx * dx + dy * dy < rr * rr) {
                    b.dead = true; u.hp--;
                    if (u.hp <= 0) u.dead = true;
                    break;
                }
            }
        }
        /* mob vs mob lawan: saling mengurangi 1 HP (champion 3 HP) */
        for (let i = 0; i < sim.units.length; i++) {
            const a = sim.units[i];
            if (a.dead || a.cc > 0) continue;
            for (let j = i + 1; j < sim.units.length; j++) {
                const b = sim.units[j];
                if (b.dead || b.cc > 0 || b.side === a.side) continue;
                const dx = a.x - b.x, dy = a.y - b.y, rr = a.r + b.r;
                const d2 = dx * dx + dy * dy;
                if (d2 < rr * rr) {
                    a.hp--; b.hp--; a.cc = 0.3; b.cc = 0.3;
                    if (a.hp <= 0) a.dead = true;
                    if (b.hp <= 0) b.dead = true;
                    const d = Math.sqrt(d2) || 1, push = (rr - d) / 2 + 1;
                    a.x += dx / d * push; a.y += dy / d * push;
                    b.x -= dx / d * push; b.y -= dy / d * push;
                    if (a.dead || a.cc > 0) break;
                }
            }
        }
        /* dampak ke base & bersih-bersih */
        for (const u of sim.units) {
            if (u.dead) continue;
            const line = BASE_LINE[1 - u.side];
            const hit = u.dir < 0 ? u.y <= line : u.y >= line;
            if (hit) {
                u.dead = true;
                let dmg = u.champ ? 6 : 1;
                if (ch.power && u.side === sim.mySide) dmg *= 5;
                if (ch.god && (1 - u.side) === sim.mySide) dmg = 0;
                sim.hp[1 - u.side] -= dmg;
                sim.score[u.side] += dmg;
            } else if (u.x < -24 || u.x > W + 24 || u.y < -24 || u.y > H + 24) {
                u.dead = true;
            }
        }
        sim.units = sim.units.filter((u) => !u.dead);
        sim.bullets = sim.bullets.filter((b) => !b.dead && b.y > -10 && b.y < H + 10);
        /* sudden death: mencegah stalemate (PvP dua pemain pasif) */
        if (sim.t > SUDDEN_T) {
            for (let s = 0; s < 2; s++)
                if (!(ch.god && s === sim.mySide)) sim.hp[s] -= SUDDEN_DPS * sub;
        }
        if (sim.hp[0] <= 0 || sim.hp[1] <= 0) {
            sim.phase = "end";
            sim.winner = sim.hp[1] <= 0 ? 0 : 1;
            sim.score[sim.winner] += 200 + Math.round(Math.max(0, sim.hp[sim.winner]) / sim.cfg.hp * 100);
        }
    }
}

/* Snapshot serializable utk Firebase (dipangkas & dibulatkan). */
function makeSnapshot(sim) {
    return {
        v: 1, li: sim.li, ph: sim.phase, t: Math.round(sim.t), op: +sim.openT.toFixed(1),
        first: sim.first, sides: sim.sides.slice(), max: sim.cfg.hp, sd: sim.t > SUDDEN_T,
        hp: [Math.round(sim.hp[0]), Math.round(sim.hp[1])], sc: [sim.score[0], sim.score[1]],
        gt: sim.gates.map((g) => [Math.round(g.x), g.op, +g.budget.toFixed(1)]),
        un: sim.units.map((u) => [u.id, Math.round(u.x), Math.round(u.y), u.side, u.champ ? 1 : 0, u.hp]),
        bu: sim.bullets.map((b) => [b.id, Math.round(b.x), Math.round(b.y), b.dir]),
        cn: sim.cannons.map((c) => [+c.x.toFixed(1), +c.aim.toFixed(3), c.left, +c.cd.toFixed(1)]),
        win: sim.winner,
    };
}

/* Diekspos untuk pengujian otomatis (opsional, tidak dipakai manifest). */
export const __test = {
    W, H, GATE_Y, rng, rollCfg, fallbackCfg, genLevel, isSolvable,
    createSim, stepSim, botThink, tryChamp, spawnMob, makeSnapshot,
};

/* =====================================================================
   MOUNT — UI, input, rendering, dan sinkronisasi room.
   Mode "ai": pemain bawah vs bot. Mode "room": host = otoritas simulasi,
   guest mengirim input & merender snapshot yang diinterpolasi.
===================================================================== */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || room.isHost;
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;                 // snapshot serializable (kontrak template)
    let sim = null;                   // dunia otoritatif (host / offline)
    let snapPrev = null, snapCurr = null, recvT = 0; // interpolasi guest
    const decodeCache = new WeakMap();
    const unsubs = [];

    let destroyed = false, raf = null, lastT = 0, pubT = 0, sendT = 0;
    let wasPaused = false, pausedAnchor = 0;
    let lastPubPhase = "", endSaved = false, staticKey = "";
    let sides = [0, 1], mySide = 0;
    let best = 0;
    try { best = Number(localStorage.getItem(META.bestKey)) || 0; } catch (e) { /* abaikan */ }

    const cheats = { god: false, freeze: false, rapid: false, infchamp: false, slowmo: false, power: false };
    let manualPause = false, helpOpen = true, cheatsOpen = false;
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
    }
    function togglePause(on) {
        if (online) return;
        manualPause = typeof on === "boolean" ? on : !manualPause;
    }

    /* input lokal (desktop + mobile digabung) */
    let localAim = 0;
    let keyL = false, keyR = false, keyAL = false, keyAR = false;
    let keyFire = false, padFire = false, boardFire = false, padL = false, padR = false;
    let lastSentFire = false;

    const HOWTO = `
<ul class="mc-howto">
  <li><b>Aim</b> — move the mouse / drag the board. <span class="mc-key">Q</span><span class="mc-key">E</span> fine-tune the angle.</li>
  <li><b>Slide cannon</b> — <span class="mc-key">A</span><span class="mc-key">D</span> or <span class="mc-key">\u2190</span><span class="mc-key">\u2192</span>, or hold the \u25c0 \u25b6 pad buttons.</li>
  <li><b>Fire</b> — hold click / <span class="mc-key">Space</span> / the FIRE pad. Each mob deals 1 damage.</li>
  <li><b>Gates slide &amp; spawn troops!</b> \u00d72 / \u00d73 clone every mob that touches them, +5 / +10 birth extra troops, \u22123 eats 3 mobs per second (it fades while recharging).</li>
  <li><b>Champion</b> — <span class="mc-key">X</span> or the CHAMP pad: a 3-HP tank worth 6 damage. 3 per level, 12s cooldown.</li>
  <li><b>Win</b> — flatten the enemy base first. A coin toss decides who fires first (3s head start). Sudden death drains both bases after 2:30.</li>
  <li><b>Panels</b> — <span class="mc-key">H</span> help · <span class="mc-key">C</span> cheats · <span class="mc-key">P</span> pause/resume · <span class="mc-key">R</span> restart · <span class="mc-key">Esc</span> close.</li>
</ul>`;

    const shell = createGameShell(root, {
      prefix: "mc",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["wave", "hp"],
        keys: { level: "level", score: "score", best: "best" },
        values: { level: "1", score: "0", best: "0" },
      },
      info: [
        { raw: '<span class="mc-chip">ARMY <b data-hud="army">0</b></span>' },
        { raw: '<span class="mc-chip mc-side" data-hud="side">YOU · BLUE</span>' },
        { raw: '<span class="mc-chip mc-status" data-status>Ready</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", '<svg class="mc-canvas" data-canvas viewBox="0 0 400 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mob Control battlefield"><g data-g="static"></g><g data-g="dyn"></g></svg>');
          mk("div", { class: "mc-toast", "data-toast": "", hidden: "" }, board);
          return {};
        },
      },
      overlays: {
        start: {
          title: "Mob Control",
          body: `<p class="mc-sub" data-ov="sideinfo">Preparing battlefield…</p>${HOWTO}`,
          primary: "Start battle", primaryAction: "start",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Controls", items: [
              '<span class="gui-kbd">Q</span><span class="gui-kbd">E</span> fine-tune the angle; <span class="gui-kbd">A</span><span class="gui-kbd">D</span> / arrows slide the cannon.',
              "Hold click / <span class=\"gui-kbd\">Space</span> / the FIRE pad to shoot; each mob deals 1 damage.",
              '<span class="gui-kbd">X</span> or the CHAMP pad deploys a 3-HP tank (3 per level, 12s cooldown).',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause/resume · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">Esc</span> close.',
            ] },
            { title: "Gates", items: [
              "Gates slide & spawn troops: ×2 / ×3 clone every mob that touches them, +5 / +10 birth extra troops, −3 eats 3 mobs per second (it fades while recharging).",
            ] },
            { title: "Rules", items: [
              "Flatten the enemy base first. A coin toss decides who fires first (3s head start).",
              "Sudden death drains both bases after 2:30.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        clear: {
          title: "Base destroyed!",
          body: '<p class="mc-sub" data-ov="clearmsg"></p>',
          note: "Level bonus awarded",
          primary: "Next level", primaryAction: "next",
        },
        end: {
          title: '<span data-ov="endtitle">Game over</span>',
          body: '<p class="mc-sub" data-ov="endreason"></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions"><button class="gui-btn" type="button" data-act="retry" data-btn="retry">Try again</button><button class="gui-btn gui-primary" type="button" data-act="again" data-btn="again">Play again</button></div></div>',
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "closecheats",
          toggles: [
            { key: "cheat", value: "god", label: "God mode" },
            { key: "cheat", value: "freeze", label: "Freeze enemy" },
            { key: "cheat", value: "rapid", label: "Rapid fire" },
            { key: "cheat", value: "infchamp", label: "Infinite champions" },
            { key: "cheat", value: "slowmo", label: "Slow motion" },
            { key: "cheat", value: "power", label: "Power mobs" },
          ],
          cardActions: [
            { key: "act", value: "heal", label: "Heal my base" },
            { key: "act", value: "winmap", label: "Destroy enemy" },
            { key: "act", value: "reroll", label: "Reroll map" },
          ],
          note: "Offline sandbox only — disabled in online rooms",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
      },
      pad: {
        build(padEl, { mk }) {
          const pad = mk("div", { class: "mc-pad" }, padEl);
          for (const [v, label, cls] of [
            ["left", "Move cannon left", ""],
            ["right", "Move cannon right", ""],
            ["fire", "Hold to fire", "mc-fire"],
            ["champ", "Deploy champion", "mc-champbtn"],
          ]) {
            const btn = mk("button", { type: "button", class: cls, "data-pad": v, "data-hud": v === "champ" ? "champ" : undefined, "aria-label": label }, pad);
            if (v === "left") btn.innerHTML = iconSVG("arrowLeft", { size: 18 });
            else if (v === "right") btn.innerHTML = iconSVG("arrowRight", { size: 18 });
            else btn.textContent = v === "fire" ? "FIRE" : "CHAMP ×3";
          }
          mk("p", { class: "mc-hint", "data-hint": "" }, padEl);
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    root.querySelector("[data-closecheats]")?.setAttribute("data-act", "closecheats");
    const boardEl = $("[data-board]");
    const svgEl = $("[data-canvas]");
    const staticG = $('[data-g="static"]');
    const dynG = $('[data-g="dyn"]');
    const statusEl = $("[data-status]");
    const toastEl = $("[data-toast]");
    const ovStart = $('[data-ov="start"]');
    const ovHelp = $('[data-ov="help"]');
    const ovClear = $('[data-ov="clear"]');
    const ovEnd = $('[data-ov="end"]');
    const ovCheats = $('[data-ov="cheats"]');
    const ovPause = $('[data-ov="pause"]');
    const sideInfo = $('[data-ov="sideinfo"]');
    const clearMsg = $('[data-ov="clearmsg"]');
    const endTitle = $('[data-ov="endtitle"]');
    const endReason = $('[data-ov="endreason"]');
    const retryBtn = $('[data-btn="retry"]');
    const againBtn = $('[data-btn="again"]');
    const hud = {
        level: $('[data-hud="level"]'), score: $('[data-hud="score"]'),
        best: $('[data-hud="best"]'), army: $('[data-hud="army"]'),
        side: $('[data-hud="side"]'), champ: $('[data-hud="champ"]'),
        bestChip: $('[data-chip="best"]'),
    };
    const cheatsBtn = $('[data-cheats]');
    const restartBtn = $('[data-restart]');
    const pauseBtn = $('[data-pause]');
    hud.bestChip.hidden = online;
    cheatsBtn.hidden = online;
    restartBtn.hidden = online && !isHost;
    pauseBtn.hidden = online;
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    $("[data-hint]").textContent = coarse
        ? "Drag the board to aim · hold FIRE to stream · hold \u25c0 \u25b6 to slide · CHAMP deploys a tank."
        : "Mouse aims · A/D or \u2190/\u2192 slide · Q/E fine aim · hold click or Space to fire · X champion · H help · C cheats · P pause · R restart.";

    /* ---------- alur pertandingan ---------- */
    function newMatch() {
        const seed = (Math.random() * 1e9) >>> 0;
        // posisi pemain diacak saat multiplayer (host bisa atas atau bawah)
        sides = online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0, 1];
        mySide = sides[playerIndex];
        startLevel(0, [0, 0], seed);
    }
    function startLevel(li, score, seed) {
        const s = seed === undefined ? (Math.random() * 1e9) >>> 0 : seed >>> 0;
        const cfg = genLevel(li, s); // dijamin solvable (lihat komentar generator)
        const first = Math.random() < 0.5 ? 0 : 1; // coin toss: siapa jalan duluan
        sim = createSim(li, cfg, (s ^ 0x51ab) >>> 0, {
            sides, first, pvp: online, cheats: online ? null : cheats, mySide, score,
        });
        localAim = 0; lastPubPhase = ""; endSaved = false;
    }

    /* ---------- kontrak template: render / publish / applyAction ---------- */
    function render() {
        const view = currentView();
        if (!view) {
            statusEl.textContent = "Waiting for host…";
            ovStart.hidden = helpOpen;
            sideInfo.textContent = "Waiting for the host to prepare the battlefield…";
            return;
        }
        const key = view.li + "|" + view.sides.join(",") + "|" + (online ? 1 : 0);
        if (key !== staticKey) { staticKey = key; renderStatic(view); }
        renderDyn(view);
        updateHud(view);
        updateOverlays(view);
    }
    function publish() {
        // Game real-time: render jalan tiap rAF; publish = kirim snapshot (throttled).
        if (!(online && isHost) || !sim) return;
        state = makeSnapshot(sim);
        room.publishState(state).catch(console.warn);
    }
    function applyAction(action, actor) {
        if (!sim || !action || typeof action !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        const side = sim.sides[actor];
        switch (action.type) {
            case "input": {
                const a = Number(action.aim), m = Number(action.move);
                if (!Number.isFinite(a) || !Number.isFinite(m)) return;
                sim.inputs[side] = { aim: clamp(a, -1.05, 1.05), move: clamp(Math.round(m), -1, 1), firing: !!action.firing };
                return; // input streaming: tidak perlu publish balik
            }
            case "champ": if (tryChamp(sim, side)) publish(); return;
            case "start": if (sim.phase === "ready") { sim.phase = "opening"; publish(); } return;
            case "next": if (sim.phase === "end" && sim.li + 1 < LEVEL_COUNT) { startLevel(sim.li + 1, sim.score); sim.phase = "opening"; publish(); } return;
            case "retry": if (sim.phase === "end") { startLevel(sim.li, sim.baseScore); sim.phase = "opening"; publish(); } return;
            case "again": if (sim.phase === "end") { newMatch(); sim.phase = "opening"; publish(); } return;
            case "restart": if (!online || actor === 0) { newMatch(); publish(); } return;
            default: return;
        }
    }
    function submitAction(action) {
        if (online && !isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }

    /* ---------- view: dari sim (host/offline) atau interpolasi snapshot ---------- */
    function viewFromSim(s) {
        return {
            li: s.li, phase: s.phase, openT: s.openT, first: s.first, sides: s.sides,
            max: s.cfg.hp, hp: s.hp, score: s.score, sudden: s.t > SUDDEN_T, winner: s.winner,
            gates: s.gates.map((g) => ({ x: g.x, op: g.op, budget: g.budget })),
            units: s.units, bullets: s.bullets,
            cannons: s.cannons.map((c) => ({ x: c.x, aim: c.aim, left: c.left, cd: c.cd })),
        };
    }
    function decode(sn) {
        if (decodeCache.has(sn)) return decodeCache.get(sn);
        const d = {
            li: sn.li, phase: sn.ph, openT: sn.op, first: sn.first, sides: sn.sides,
            max: sn.max, hp: sn.hp, score: sn.sc, sudden: sn.sd, winner: sn.win,
            gates: sn.gt.map((g) => ({ x: g[0], op: g[1], budget: g[2] })),
            units: sn.un.map((u) => ({ id: u[0], x: u[1], y: u[2], side: u[3], champ: !!u[4], hp: u[5], r: u[4] ? 12 : 6.5 })),
            bullets: sn.bu.map((b) => ({ id: b[0], x: b[1], y: b[2], dir: b[3], owner: b[3] > 0 ? 1 : 0 })),
            cannons: sn.cn.map((c) => ({ x: c[0], aim: c[1], left: c[2], cd: c[3] })),
        };
        decodeCache.set(sn, d);
        return d;
    }
    function currentView() {
        if (!online || isHost) return sim ? viewFromSim(sim) : null;
        if (!snapCurr) return null;
        const a = clamp((performance.now() - recvT) / PUB_MS, 0, 1);
        const A = decode(snapPrev || snapCurr), B = decode(snapCurr);
        const pu = new Map(); for (const u of A.units) pu.set(u.id, u);
        const pb = new Map(); for (const b of A.bullets) pb.set(b.id, b);
        return {
            ...B,
            gates: B.gates.map((g, i) => ({ ...g, x: lerp(A.gates[i] ? A.gates[i].x : g.x, g.x, a) })),
            units: B.units.map((u) => { const p = pu.get(u.id); return p ? { ...u, x: lerp(p.x, u.x, a), y: lerp(p.y, u.y, a) } : u; }),
            bullets: B.bullets.map((b) => { const p = pb.get(b.id); return p ? { ...b, x: lerp(p.x, b.x, a), y: lerp(p.y, b.y, a) } : b; }),
            cannons: B.cannons.map((c, i) => {
                const p = A.cannons[i];
                const o = p ? { ...c, x: lerp(p.x, c.x, a), aim: lerp(p.aim, c.aim, a) } : { ...c };
                if (i === mySide) o.aim = localAim; // prediksi lokal agar bidikan responsif
                return o;
            }),
        };
    }

    /* ---------- rendering SVG minimalis ---------- */
    function renderStatic(view) {
        const lab = (s) => online ? (s === mySide ? "YOU" : "RIVAL") : (s === 0 ? "YOU" : "BOT");
        let s = '<rect x="0" y="0" width="400" height="560" fill="#0b1526"/>';
        s += '<rect x="100" y="12" width="200" height="34" rx="9" fill="#152238" stroke="' + SIDE_COL[1] + '" stroke-opacity=".55" stroke-width="1.5"/>';
        s += '<text x="200" y="34" class="mc-baselab" fill="' + SIDE_COL[1] + '">' + lab(1) + ' BASE</text>';
        s += '<rect x="100" y="50" width="200" height="4" rx="2" fill="#1e293b"/>';
        s += '<rect data-g="bar1" x="100" y="50" width="200" height="4" rx="2" fill="' + SIDE_COL[1] + '"/>';
        for (const tx of TURRET_X) s += '<rect x="' + (tx - 6) + '" y="56" width="12" height="7" rx="2" fill="#334155"/>';
        s += '<rect x="100" y="514" width="200" height="34" rx="9" fill="#152238" stroke="' + SIDE_COL[0] + '" stroke-opacity=".55" stroke-width="1.5"/>';
        s += '<text x="200" y="536" class="mc-baselab" fill="' + SIDE_COL[0] + '">' + lab(0) + ' BASE</text>';
        s += '<rect x="100" y="506" width="200" height="4" rx="2" fill="#1e293b"/>';
        s += '<rect data-g="bar0" x="100" y="506" width="200" height="4" rx="2" fill="' + SIDE_COL[0] + '"/>';
        for (const tx of TURRET_X) s += '<rect x="' + (tx - 6) + '" y="497" width="12" height="7" rx="2" fill="#334155"/>';
        staticG.innerHTML = s;
    }
    function renderDyn(view) {
        let s = "";
        for (const g of view.gates) {
            const bad = g.op === "sub3";
            const op = bad ? (0.35 + 0.57 * clamp(g.budget / 3, 0, 1)).toFixed(2) : "0.92";
            s += '<rect x="' + (g.x - GATE_HW).toFixed(1) + '" y="289" width="68" height="22" rx="7" fill="' + (bad ? "#fb7185" : "#34d399") + '" fill-opacity="' + op + '"/>';
            s += '<text x="' + g.x.toFixed(1) + '" y="304" class="mc-gatetx" fill="' + (bad ? "#450a0a" : "#052e16") + '">' + GATE_LABEL[g.op] + "</text>";
        }
        for (const b of view.bullets)
            s += '<circle cx="' + b.x.toFixed(1) + '" cy="' + b.y.toFixed(1) + '" r="3" fill="' + (b.owner ? "#fda4af" : "#7dd3fc") + '" fill-opacity=".85"/>';
        for (const u of view.units) {
            if (u.champ) {
                s += '<circle cx="' + u.x.toFixed(1) + '" cy="' + u.y.toFixed(1) + '" r="12" fill="#fbbf24"/>';
                s += '<text x="' + u.x.toFixed(1) + '" y="' + (u.y + 3.5).toFixed(1) + '" class="mc-champtx">6</text>';
            } else {
                s += '<circle cx="' + u.x.toFixed(1) + '" cy="' + u.y.toFixed(1) + '" r="6.5" fill="' + SIDE_COL[u.side] + '"/>';
            }
        }
        for (let i = 0; i < 2; i++) {
            const c = view.cannons[i], col = SIDE_COL[i];
            const tx = c.x + Math.sin(c.aim) * 26, ty = RAIL[i] + DIR[i] * Math.cos(c.aim) * 26;
            s += '<line x1="' + c.x.toFixed(1) + '" y1="' + RAIL[i] + '" x2="' + tx.toFixed(1) + '" y2="' + ty.toFixed(1) + '" stroke="' + col + '" stroke-width="7" stroke-linecap="round"/>';
            s += '<circle cx="' + c.x.toFixed(1) + '" cy="' + RAIL[i] + '" r="13" fill="#0b1526" stroke="' + col + '" stroke-width="2.5"/>';
            s += '<circle cx="' + c.x.toFixed(1) + '" cy="' + RAIL[i] + '" r="4.5" fill="' + col + '"/>';
            if (i === mySide)
                s += '<text x="' + c.x.toFixed(1) + '" y="' + (RAIL[i] + (i === 0 ? 30 : -22)) + '" class="mc-youtx" fill="' + col + '">YOU</text>';
        }
        dynG.innerHTML = s;
    }
    function updateHud(view) {
        hud.level.textContent = view.li + 1;
        hud.score.textContent = view.score[mySide];
        hud.best.textContent = best;
        let army = 0; for (const u of view.units) if (u.side === mySide) army++;
        hud.army.textContent = army;
        hud.side.textContent = "YOU · " + SIDE_NAME[mySide];
        hud.side.style.color = SIDE_COL[mySide];
        const c = view.cannons[mySide];
        const inf = !online && cheats.inchamp;
        hud.champ.textContent = inf ? "CHAMP \u221e" : c.cd > 0 ? "CHAMP " + Math.ceil(c.cd) + "s" : "CHAMP \u00d7" + c.left;
        hud.champ.disabled = inf ? false : c.cd > 0 || c.left <= 0;
        const bar0 = $('[data-g="bar0"]'), bar1 = $('[data-g="bar1"]');
        if (bar0) bar0.setAttribute("width", Math.max(0, 200 * view.hp[0] / view.max).toFixed(1));
        if (bar1) bar1.setAttribute("width", Math.max(0, 200 * view.hp[1] / view.max).toFixed(1));
        const paused = !online && (manualPause || helpOpen || cheatsOpen);
        const pauseLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pauseLabel) pauseLabel.textContent = manualPause ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", manualPause ? "Resume" : "Pause");
        let st;
        if (manualPause) st = "Paused";
        else if (helpOpen) st = "Help";
        else if (cheatsOpen) st = "Cheats";
        else if (view.phase === "ready") st = "Ready";
        else if (view.phase === "opening")
            st = (view.first === mySide ? "You" : online ? "Rival" : "Bot") + " fire first · " + Math.ceil(view.openT) + "s";
        else if (view.phase === "battle") st = view.sudden ? "Sudden death!" : online ? "Online battle" : "vs Bot";
        else st = view.winner === mySide ? "Victory!" : "Defeat";
        statusEl.textContent = st;
        let toast = "";
        if (manualPause) toast = "Paused — press P to resume";
        else if (helpOpen) toast = "Help — press H to close";
        else if (cheatsOpen) toast = "Cheats — press C to close";
        else if (view.phase === "opening")
            toast = (view.first === mySide ? "You fire" : online ? "Rival fires" : "Bot fires") + " first — " + Math.ceil(view.openT);
        else if (view.sudden && view.phase === "battle") toast = "Sudden death — bases draining!";
        toastEl.hidden = !toast;
        if (toast) toastEl.textContent = toast;
    }
    function updateOverlays(view) {
        ovStart.hidden = view.phase !== "ready" || cheatsOpen || helpOpen;
        if (view.phase === "ready") {
            sideInfo.textContent = playerName + " · you are " + SIDE_NAME[mySide] + " (" + (mySide === 0 ? "bottom" : "top") + " cannon). "
                + (online ? "Sides are drawn at random. " : "")
                + "Coin toss: " + (view.first === mySide ? "you" : online ? "the rival" : "the bot") + " fire first.";
        }
        const ended = view.phase === "end";
        const iWon = ended && view.winner === mySide;
        const hasNext = ended && view.li + 1 < LEVEL_COUNT;
        ovClear.hidden = !(iWon && hasNext) || cheatsOpen || helpOpen;
        ovEnd.hidden = !(ended && !(iWon && hasNext)) || cheatsOpen || helpOpen;
        if (iWon && hasNext)
            clearMsg.textContent = "Level bonus +" + (200 + Math.round(Math.max(0, view.hp[mySide]) / view.max * 100)) + " · Score " + view.score[mySide] + ". Tougher gates ahead.";
        if (ended && !(iWon && hasNext)) {
            if (iWon) {
                endTitle.textContent = "All bases crushed!";
                endTitle.className = "mc-win";
                endReason.textContent = "Final score " + view.score[mySide] + (online ? "" : " · Best " + best) + ".";
                retryBtn.hidden = true;
                againBtn.textContent = "Play again";
            } else {
                endTitle.textContent = "Your base fell";
                endTitle.className = "mc-lose";
                endReason.textContent = (online ? "Rival" : "Bot") + " base still had " + Math.max(0, Math.ceil(view.hp[1 - mySide])) + " HP.";
                retryBtn.hidden = false;
                againBtn.textContent = "New run";
            }
        }
        if (ended && !online && !endSaved) {
            endSaved = true;
            if (view.score[0] > best) {
                best = view.score[0];
                try { localStorage.setItem(META.bestKey, String(best)); } catch (e) { /* abaikan */ }
            }
        }
        ovPause.hidden = !manualPause || cheatsOpen || helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen || online;
        ovHelp.hidden = !helpOpen;
        cheatsBtn.classList.toggle("on", Object.keys(cheats).some((k) => cheats[k]));
    }

    /* ---------- loop utama ---------- */
    function frame(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(frame);
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        const paused = !online && (manualPause || helpOpen || cheatsOpen);
        if (paused && !wasPaused) pausedAnchor = t;
        else if (!paused && wasPaused) {
            if (pausedAnchor && recvT) recvT += t - pausedAnchor; // geser anchor interpolasi agar tidak loncat
            pausedAnchor = 0;
        }
        wasPaused = paused;
        if (!paused) {
            if (keyAL) localAim -= 1.5 * dt;
            if (keyAR) localAim += 1.5 * dt;
            localAim = clamp(localAim, -1.05, 1.05);
            const move = clamp((keyR ? 1 : 0) - (keyL ? 1 : 0) + (padR ? 1 : 0) - (padL ? 1 : 0), -1, 1);
            const firing = keyFire || padFire || boardFire;
            const inp = { type: "input", move, aim: +localAim.toFixed(3), firing };
            if (!online || isHost) {
                if (sim) {
                    applyAction(inp, playerIndex);
                    if (sim.phase === "opening" || sim.phase === "battle") {
                        const b = botThink(sim, 1, dt, sim.cfg.skill);
                        if (b.champ) tryChamp(sim, 1);
                        sim.inputs[1] = { move: b.move, aim: b.aim, firing: b.firing };
                        stepSim(sim, dt * (cheats.slowmo ? 0.55 : 1));
                    }
                    if (online) {
                        pubT += dt;
                        if (sim.phase !== lastPubPhase || (pubT >= PUB_MS / 1000 && sim.phase !== "ready")) {
                            pubT = 0; lastPubPhase = sim.phase; publish();
                        }
                    }
                }
            } else {
                sendT += dt;
                if (sendT >= INPUT_MS / 1000 || firing !== lastSentFire) {
                    sendT = 0; lastSentFire = firing; submitAction(inp);
                }
            }
        }
        render();
    }

    /* ---------- input: mouse / touch di papan ---------- */
    function boardPoint(e) {
        const r = boardEl.getBoundingClientRect();
        const scale = Math.min(r.width / W, r.height / H);
        const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
        return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
    }
    function aimAt(p) {
        let cx = 200;
        if (!online || isHost) { if (sim) cx = sim.cannons[mySide].x; }
        else if (snapCurr) cx = snapCurr.cn[mySide][0];
        const fwd = (p.y - RAIL[mySide]) * DIR[mySide];
        localAim = clamp(Math.atan2(p.x - cx, fwd), -1.05, 1.05);
    }
    function onBoardDown(e) {
        e.preventDefault();
        try { svgEl.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
        aimAt(boardPoint(e));
        boardFire = true;
    }
    function onBoardMove(e) { aimAt(boardPoint(e)); }
    function onBoardUp() { boardFire = false; }
    svgEl.addEventListener("pointerdown", onBoardDown);
    svgEl.addEventListener("pointermove", onBoardMove);
    svgEl.addEventListener("pointerup", onBoardUp);
    svgEl.addEventListener("pointercancel", onBoardUp);

    /* ---------- input: tombol virtual (mobile & desktop) ---------- */
    function bindHold(el, down, up) {
        el.addEventListener("pointerdown", (e) => { e.preventDefault(); down(); });
        el.addEventListener("pointerup", (e) => { e.preventDefault(); up(); });
        el.addEventListener("pointerleave", up);
        el.addEventListener("pointercancel", up);
    }
    bindHold($('[data-pad="left"]'), () => { padL = true; }, () => { padL = false; });
    bindHold($('[data-pad="right"]'), () => { padR = true; }, () => { padR = false; });
    bindHold($('[data-pad="fire"]'), () => { padFire = true; }, () => { padFire = false; });
    function onWinUp() { boardFire = false; padFire = false; padL = false; padR = false; }
    window.addEventListener("pointerup", onWinUp);
    function onCtx(e) { if (e.target.closest(".mc-pad,.mc-board")) e.preventDefault(); }
    root.addEventListener("contextmenu", onCtx);

    /* ---------- input: keyboard desktop (help → cheats → pause → aksi) ---------- */
    function onKeyDown(e) {
        if (destroyed) return;
        const ph = sim ? sim.phase : snapCurr ? snapCurr.ph : "ready";
        const code = e.code;
        if (code === "KeyH") { if (!e.repeat) { e.preventDefault(); toggleHelp(); } return; }
        if (code === "KeyC") { if (!e.repeat && !helpOpen) { e.preventDefault(); toggleCheats(); } return; }
        if (code === "KeyP" || code === "Escape") {
            if (!e.repeat) {
                e.preventDefault();
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else togglePause();
            }
            return;
        }
        if (code === "KeyR") {
            if (!e.repeat && !helpOpen && !cheatsOpen && (!online || isHost)) { e.preventDefault(); submitAction({ type: "restart" }); }
            return;
        }
        if (code === "Enter") {
            if (!e.repeat) {
                e.preventDefault();
                if (helpOpen) toggleHelp(false);
                else if (cheatsOpen) toggleCheats(false);
                else if (manualPause) togglePause(false);
                else if (ph === "ready") submitAction({ type: "start" });
                else if (ph === "end") submitAction({ type: "again" });
            }
            return;
        }
        if (helpOpen || cheatsOpen || manualPause) return;
        switch (code) {
            case "ArrowLeft": case "KeyA": e.preventDefault(); keyL = true; break;
            case "ArrowRight": case "KeyD": e.preventDefault(); keyR = true; break;
            case "KeyQ": e.preventDefault(); keyAL = true; break;
            case "KeyE": e.preventDefault(); keyAR = true; break;
            case "KeyX": if (!e.repeat) { e.preventDefault(); submitAction({ type: "champ" }); } break;
            case "Space":
                e.preventDefault();
                if (ph === "ready") submitAction({ type: "start" });
                keyFire = true; break;
            default: break;
        }
    }
    function onKeyUp(e) {
        switch (e.code) {
            case "ArrowLeft": case "KeyA": keyL = false; break;
            case "ArrowRight": case "KeyD": keyR = false; break;
            case "KeyQ": keyAL = false; break;
            case "KeyE": keyAR = false; break;
            case "Space": keyFire = false; break;
            default: break;
        }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);

    /* ---------- klik tombol (kontrak template handleClick) ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { if (!online || isHost) submitAction({ type: "restart" }); return; }
        const pad = t.closest('[data-pad="champ"]');
        if (pad) { submitAction({ type: "champ" }); return; }
        const cheatToggle = t.closest("[data-cheat]");
        if (cheatToggle && !online) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            }
            return;
        }
        const b = t.closest("[data-act]");
        if (!b) return;
        const a = b.dataset.act;
        if (a === "help") toggleHelp();
        else if (a === "closehelp") toggleHelp(false);
        else if (a === "cheats") toggleCheats();
        else if (a === "closecheats") toggleCheats(false);
        else if (a === "resume") togglePause(false);
        else if (a === "heal") { if (!online && sim) sim.hp[mySide] = sim.cfg.hp; }
        else if (a === "winmap") { if (!online && sim && sim.phase !== "ready" && sim.phase !== "end") sim.hp[1 - mySide] = 0; }
        else if (a === "reroll") { if (!online && sim) { startLevel(sim.li, sim.baseScore); sim.phase = "opening"; } }
        else if (a === "start" || a === "next" || a === "retry" || a === "again" || a === "restart") submitAction({ type: a });
    }
    function handleChange(e) {
        const t = e.target;
        if (t && t.matches && t.matches("[data-cheat]") && !online) cheats[t.dataset.cheat] = !!t.checked;
    }
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);

    /* ---------- inisialisasi sesuai template ---------- */
    if (online) {
        unsubs.push(room.onRoom((nextRoom) => { roomData = nextRoom; }));
        if (isHost) {
            newMatch();
            publish();
            unsubs.push(room.onAction((action) => applyAction(action, 1)));
        } else {
            unsubs.push(room.onState((nextState) => {
                if (!nextState) return;
                snapPrev = snapCurr; snapCurr = nextState; recvT = performance.now();
                state = nextState;
                sides = nextState.sides || sides;
                mySide = sides[playerIndex];
            }));
        }
    } else {
        newMatch();
    }
    void roomData;
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(META.id);
            destroyed = true;
            if (raf) cancelAnimationFrame(raf);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", handleChange);
            root.removeEventListener("contextmenu", onCtx);
            document.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("pointerup", onWinUp);
            for (const u of unsubs) if (typeof u === "function") { try { u(); } catch (e) { /* abaikan */ } }
            root.replaceChildren();
        },
    };
}