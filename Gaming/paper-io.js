/* ==== GAME: paper-io.js ==== */
/* =============================================================
PAPER.IO - claim territory by looping out and back. Cut
enemy trails to eliminate them, guard your own trail, and
hold the biggest share when the clock ends.
============================================================= */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "paper-io",
  name: "Paper Io",
  category: "arcade",
  catLabel: "Arcade",
  desc: "Loop out and back to claim land and cut every rival trail.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="5" fill="#0f172a"/><rect x="6" y="26" width="16" height="16" rx="2" fill="#38bdf8" stroke="none" opacity=".9"/><path d="M22 34h12V14H18" stroke="#7dd3fc" stroke-width="4" fill="none"/><rect x="8" y="10" width="10" height="10" rx="2" fill="#f87171" stroke="none"/><circle cx="14" cy="32" r="3.5" fill="#fff" stroke="#0369a1"/></svg>',
  bg: ["#0c4a6e", "#082f49"],
};

const GAME_CSS = `
/* ---- paper-io (.pi-) ---- */
.game-app.pi .gui-board-top{z-index:3;}
.game-app.pi .gui-ov{z-index:4;}
.game-app.pi > .game-panel.pi-board[data-board]{
  position:relative;
  padding:56px 8px 8px;
  min-height:min(72dvh,640px);
  box-sizing:border-box;
  overflow:hidden;
  background:#0b1220;
}
.game-app.pi > .game-panel.pi-board[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;
  min-height:min(72dvh,640px);
}
.game-app.pi .pi-ranks{display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%}
.game-app.pi .pi-rank{display:inline-flex;align-items:center;gap:5px;font-size:10px;color:var(--gui-muted,#94a3b8);background:rgba(255,255,255,.04);padding:3px 8px;border-radius:99px;border:1px solid var(--gui-line,#334155)}
.game-app.pi .pi-rank.dead{opacity:.45;text-decoration:line-through}
.game-app.pi .pi-goal{color:#fbbf24;border-color:rgba(251,191,36,.45)}
.game-app.pi .pi-dot{width:9px;height:9px;border-radius:3px;display:inline-block;flex:none}
.game-app.pi .pi-svg{display:block;width:100%;height:100%;touch-action:none;user-select:none}
.game-app.pi .pi-win{color:#34d399}
.game-app.pi .pi-lose{color:#f87171}
.game-app.pi .pi-over-reason{margin:0}
@media (max-width:640px){
  .game-app.pi > .game-panel.pi-board[data-board]{padding-top:48px;}
  .game-app.pi .pi-rank-name{display:none}
}
`;

    const W = 34,
        H = 34,
        SPEED = 5,
        TIME_LIMIT = 120;
    const DX = [1, 0, -1, 0],
        DY = [0, 1, 0, -1]; /* R D L U */

    function rng(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const idx = (x, y) => y * W + x;

    function newGame(seed, opts = {}) {
        const rnd = rng(seed);
        const grid = new Array(W * H).fill(-1);
        const spots = [
            [5, 28, 0],
            [28, 28, 1],
            [5, 5, 2],
            [28, 5, 3],
        ];
        const skill = Math.max(0, Math.min(1, opts.skill == null ? 0.25 : opts.skill));
        const players = [];
        for (let i = 0; i < 4; i++) {
            const [cx, cy, id] = spots[i];
            for (let y = cy - 2; y <= cy + 2; y++) {
                for (let x = cx - 2; x <= cx + 2; x++) grid[idx(x, y)] = id;
            }
            players.push({
                id,
                x: cx + 0.5,
                y: cy + 0.5,
                cx,
                cy,
                dir: i === 0 ? 3 : i === 1 ? 2 : i === 2 ? 0 : 1,
                alive: true,
                trail: [],
                trailSet: new Set(),
                plan: [],
                leg: 0,
                isBot: i > 0,
                skill: i > 0 ? skill : 1,
            });
        }
        return {
            grid,
            players,
            t: 0,
            over: false,
            seed,
            rnd,
            kills: [0, 0, 0, 0],
            timeLimit: Math.max(20, opts.time || TIME_LIMIT),
            modifier: opts.modifier || "normal",
        };
    }

    function areaOf(g, i) {
        let n = 0;
        for (let k = 0; k < g.grid.length; k++) if (g.grid[k] === i) n++;
        return n;
    }

    function inBounds(x, y) {
        return x >= 0 && x < W && y >= 0 && y < H;
    }

    /* trail closure: trail cells become territory, plus any
 pocket enclosed by the new territory (flood from border) */
    function closeTrail(g, p) {
        for (const c of p.trail) g.grid[c] = p.id;
        p.trail = [];
        p.trailSet.clear();
        const mark = new Uint8Array(W * H);
        const q = [];
        for (let x = 0; x < W; x++) {
            for (const y of [0, H - 1]) {
                const c = idx(x, y);
                if (g.grid[c] !== p.id && !mark[c]) {
                    mark[c] = 1;
                    q.push(c);
                }
            }
        }
        for (let y = 0; y < H; y++) {
            for (const x of [0, W - 1]) {
                const c = idx(x, y);
                if (g.grid[c] !== p.id && !mark[c]) {
                    mark[c] = 1;
                    q.push(c);
                }
            }
        }
        while (q.length) {
            const c = q.pop();
            const x = c % W,
                y = (c / W) | 0;
            for (let d = 0; d < 4; d++) {
                const nx = x + DX[d],
                    ny = y + DY[d];
                if (!inBounds(nx, ny)) continue;
                const nc = idx(nx, ny);
                if (g.grid[nc] !== p.id && !mark[nc]) {
                    mark[nc] = 1;
                    q.push(nc);
                }
            }
        }
        let gained = 0;
        for (let c = 0; c < W * H; c++) {
            if (g.grid[c] !== p.id && !mark[c]) {
                g.grid[c] = p.id;
                gained++;
            }
        }
        return gained;
    }

    function kill(g, p, deaths) {
        for (let c = 0; c < g.grid.length; c++)
            if (g.grid[c] === p.id) g.grid[c] = -1;
        p.alive = false;
        p.trail = [];
        p.trailSet.clear();
        p.plan = [];
        deaths.push(p.id);
    }

    /* entering a fresh cell: die on walls and own trail, cut
 rivals, drop trail outside home, close loops back home */
    function processEnter(g, p, nx, ny, deaths) {
        if (!inBounds(nx, ny)) {
            kill(g, p, deaths);
            return;
        }
        const c = idx(nx, ny);
        if (p.trailSet.has(c)) {
            kill(g, p, deaths);
            return;
        }
        for (const q of g.players) {
            if (q !== p && q.alive && q.trailSet.has(c)) {
                kill(g, q, deaths);
                if (p.alive && p.id === 0) g.kills[0]++;
            }
        }
        if (!p.alive) return;
        if (g.grid[c] === p.id) {
            if (p.trail.length) closeTrail(g, p);
        } else {
            p.trail.push(c);
            p.trailSet.add(c);
        }
    }

    /* --- bot brains: plan an out-side-back loop, flee danger --- */
    function deadlyAhead(g, p, d) {
        const nx = p.cx + DX[d],
            ny = p.cy + DY[d];
        if (!inBounds(nx, ny)) return true;
        return p.trailSet.has(idx(nx, ny));
    }

    function safeDir(g, p, d) {
        return d >= 0 && (d + 2) % 4 !== p.dir && !deadlyAhead(g, p, d);
    }

    function nearestHomeDir(g, p) {
        let tx = -1,
            ty = -1,
            bd = 1e9;
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                if (g.grid[idx(x, y)] === p.id) {
                    const dd = Math.abs(x - p.cx) + Math.abs(y - p.cy);
                    if (dd < bd) {
                        bd = dd;
                        tx = x;
                        ty = y;
                    }
                }
            }
        }
        if (tx < 0) return -1;
        const sx = Math.sign(tx - p.cx),
            sy = Math.sign(ty - p.cy);
        const dx = sx > 0 ? 0 : sx < 0 ? 2 : -1;
        const dy = sy > 0 ? 1 : sy < 0 ? 3 : -1;
        const cand = [];
        if (Math.abs(tx - p.cx) >= Math.abs(ty - p.cy)) {
            if (dx >= 0) cand.push(dx);
            if (dy >= 0) cand.push(dy);
        } else {
            if (dy >= 0) cand.push(dy);
            if (dx >= 0) cand.push(dx);
        }
        for (const d of cand) if (safeDir(g, p, d)) return d;
        for (const d of cand) if (d !== (p.dir + 2) % 4 && !deadlyAhead(g, p, d)) return d;
        return -1;
    }

    function makePlan(g, p) {
        const rev = (p.dir + 2) % 4;
        let bestD = -1,
            bestS = -1;
        for (let d = 0; d < 4; d++) {
            if (d === rev || deadlyAhead(g, p, d)) continue;
            let s = 0;
            for (let k = 1; k <= 7; k++) {
                const nx = p.cx + DX[d] * k,
                    ny = p.cy + DY[d] * k;
                if (!inBounds(nx, ny)) break;
                if (g.grid[idx(nx, ny)] !== p.id) s += 1;
            }
            s += g.rnd() * 0.9;
            if (s > bestS) {
                bestS = s;
                bestD = d;
            }
        }
        if (bestD < 0) {
            for (let d = 0; d < 4; d++) {
                if (d !== rev && !deadlyAhead(g, p, d)) { bestD = d; break; }
            }
        }
        if (bestD < 0) bestD = p.dir;
        const d1 = bestD;
        const side = g.rnd() < 0.5 ? 1 : 3;
        let d2 = (d1 + side) % 4;
        if (d2 === (d1 + 2) % 4) d2 = (d1 + 3) % 4;
        // len in frames (~4 frames per cell at 5 cells/s, 0.05s step)
        const mod = MODIFIERS[g.modifier] || MODIFIERS.normal;
        const span = Math.max(2, 4 + Math.round(p.skill * 2) + mod.excursion);
        const L1 = (3 + Math.floor(g.rnd() * span)) * 4;
        const L2 = (2 + Math.floor(g.rnd() * span)) * 4;
        p.plan = [
            { dir: d1, len: L1 },
            { dir: d2, len: L2 },
            { dir: (d1 + 2) % 4, len: L1 + 8 },
            { dir: (d2 + 2) % 4, len: L2 + 8 },
        ];
        p.leg = 0;
    }

    function botDir(g, p) {
        const home = g.grid[idx(p.cx, p.cy)] === p.id;
        if (home && !p.trail.length) {
            if (!p.plan.length || p.leg >= p.plan.length) makePlan(g, p);
        }
        if (p.trail.length) {
            /* outside with a trail: head home before the trail gets risky */
            const mod = MODIFIERS[g.modifier] || MODIFIERS.normal;
            const homeLimit = Math.max(6, 10 + Math.round((1 - p.skill) * 6) - mod.homeBias);
            if (p.trail.length > homeLimit || g.rnd() < 0.08 - p.skill * 0.03 + mod.reckless) {
                const hd = nearestHomeDir(g, p);
                if (hd >= 0) return hd;
            }
        }
        if (p.plan.length && p.leg < p.plan.length) {
            let guard = 0;
            while (p.leg < p.plan.length && p.plan[p.leg].len <= 0) p.leg++;
            while (p.leg < p.plan.length && guard++ < 6) {
                const leg = p.plan[p.leg];
                if (leg.len <= 0) { p.leg++; continue; }
                if (safeDir(g, p, leg.dir)) { leg.len--; return leg.dir; }
                p.plan = [];
                break;
            }
        }
        if (p.trail.length) {
            const hd = nearestHomeDir(g, p);
            if (hd >= 0) return hd;
        }
        const choices = [p.dir, (p.dir + 1) % 4, (p.dir + 3) % 4];
        for (const d of choices) if (safeDir(g, p, d)) return d;
        for (const d of choices) if (!deadlyAhead(g, p, d)) return d;
        return p.dir;
    }

    /* advance the world by dt; want[0] is the player's desired
 dir (or -1). returns this step's events */
    function stepGame(g, dt, want) {
        const deaths = [];
        if (g.over) return { deaths, over: g.over };
        g.t += dt;
        /* choose directions once per step */
        for (const p of g.players) {
            if (!p.alive) continue;
            let wd = want && want[p.id] != null ? want[p.id] : -1;
            if (p.isBot) wd = botDir(g, p);
            if (wd >= 0 && wd !== p.dir && (wd + 2) % 4 !== p.dir) p.dir = wd;
        }
        /* sub-step so no cell boundary is ever skipped */
        let rem = dt;
        while (rem > 1e-9 && !g.over) {
            const sub = Math.min(rem, 0.18);
            rem -= sub;
            for (const p of g.players) {
                if (!p.alive) continue;
                p.x += DX[p.dir] * SPEED * sub;
                p.y += DY[p.dir] * SPEED * sub;
                const nx = Math.floor(p.x),
                    ny = Math.floor(p.y);
                if (nx !== p.cx || ny !== p.cy) {
                    p.cx = nx;
                    p.cy = ny;
                    processEnter(g, p, nx, ny, deaths);
                }
            }
        }
        if (g.t >= (g.timeLimit || TIME_LIMIT)) g.over = true;
        return { deaths, over: g.over };
    }

    
/* ---------------- campaign: 100 curated arenas + endless from 101 ---------------- */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "paperIoCampaign_v1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = ["paperIoBest", "paperIoLevel", "paperIoProgress"];

const MODIFIERS = {
  calm: { label: "Calm", excursion: -1, homeBias: 2, reckless: -0.01 },
  normal: { label: "Standard", excursion: 0, homeBias: 0, reckless: 0 },
  greedy: { label: "Greedy", excursion: 2, homeBias: -1, reckless: 0.02 },
  relentless: { label: "Relentless", excursion: 2, homeBias: 1, reckless: 0.01 },
};

// Arcade campaign mechanic: every level is a measured mission on a curated arena.
// Shape: { id, name, seed, time (s), target (% land share), bots (1-3), skill (0-1), mod }.
// Clear = reach target land share, or eliminate every rival. Level 101+ is endless.
const LEVELS = [
  /* 1-10 - Rookie: one rival, generous clock, small claims. */
  { id: 1, name: "First Claim", seed: 1001, time: 120, target: 6, bots: 1, skill: 0.04, mod: "calm" },
  { id: 2, name: "Open Field", seed: 1002, time: 120, target: 6, bots: 1, skill: 0.06, mod: "calm" },
  { id: 3, name: "Small Loop", seed: 1003, time: 118, target: 6, bots: 1, skill: 0.08, mod: "calm" },
  { id: 4, name: "Corner Start", seed: 1004, time: 118, target: 7, bots: 1, skill: 0.10, mod: "normal" },
  { id: 5, name: "Quick Return", seed: 1005, time: 116, target: 7, bots: 1, skill: 0.12, mod: "normal" },
  { id: 6, name: "Wider Net", seed: 1006, time: 116, target: 7, bots: 1, skill: 0.14, mod: "normal" },
  { id: 7, name: "Trail Guard", seed: 1007, time: 114, target: 7, bots: 1, skill: 0.16, mod: "normal" },
  { id: 8, name: "Short Clock", seed: 1008, time: 112, target: 8, bots: 1, skill: 0.18, mod: "normal" },
  { id: 9, name: "Two Corners", seed: 1009, time: 110, target: 8, bots: 1, skill: 0.20, mod: "normal" },
  { id: 10, name: "Rival Surge", seed: 7710, time: 110, target: 8, bots: 2, skill: 0.10, mod: "calm" },
  /* 11-20 - Contender: two rivals join, clock tightens. */
  { id: 11, name: "Double Claim", seed: 1011, time: 110, target: 8, bots: 2, skill: 0.14, mod: "normal" },
  { id: 12, name: "Split Arena", seed: 1012, time: 108, target: 9, bots: 2, skill: 0.16, mod: "normal" },
  { id: 13, name: "Trail Pressure", seed: 1013, time: 108, target: 9, bots: 2, skill: 0.18, mod: "normal" },
  { id: 14, name: "Tight Clock", seed: 1014, time: 106, target: 9, bots: 2, skill: 0.20, mod: "normal" },
  { id: 15, name: "Greedy Pair", seed: 1015, time: 106, target: 10, bots: 2, skill: 0.22, mod: "greedy" },
  { id: 16, name: "Cross Cut", seed: 1016, time: 104, target: 10, bots: 2, skill: 0.24, mod: "normal" },
  { id: 17, name: "Corner Siege", seed: 1017, time: 104, target: 10, bots: 2, skill: 0.26, mod: "normal" },
  { id: 18, name: "Land Rush", seed: 1018, time: 102, target: 10, bots: 2, skill: 0.28, mod: "greedy" },
  { id: 19, name: "No Retreat", seed: 1019, time: 102, target: 11, bots: 2, skill: 0.30, mod: "normal" },
  { id: 20, name: "Twin Hunters", seed: 7720, time: 100, target: 11, bots: 2, skill: 0.32, mod: "greedy" },
  /* 21-30 - Challenger: tighter targets; the third rival arrives at 30. */
  { id: 21, name: "Pincer", seed: 1021, time: 100, target: 11, bots: 2, skill: 0.34, mod: "normal" },
  { id: 22, name: "Fast Loop", seed: 1022, time: 98, target: 11, bots: 2, skill: 0.35, mod: "normal" },
  { id: 23, name: "Edge Play", seed: 1023, time: 98, target: 11, bots: 2, skill: 0.36, mod: "greedy" },
  { id: 24, name: "Cut and Run", seed: 1024, time: 96, target: 12, bots: 2, skill: 0.38, mod: "normal" },
  { id: 25, name: "Half Arena", seed: 1025, time: 96, target: 12, bots: 2, skill: 0.40, mod: "greedy" },
  { id: 26, name: "Double Trail", seed: 1026, time: 94, target: 12, bots: 2, skill: 0.41, mod: "normal" },
  { id: 27, name: "Keep Moving", seed: 1027, time: 94, target: 12, bots: 2, skill: 0.42, mod: "normal" },
  { id: 28, name: "Corner Trap", seed: 1028, time: 92, target: 12, bots: 2, skill: 0.44, mod: "greedy" },
  { id: 29, name: "Long Way Home", seed: 1029, time: 92, target: 13, bots: 2, skill: 0.45, mod: "normal" },
  { id: 30, name: "Three Rivals", seed: 7730, time: 90, target: 13, bots: 3, skill: 0.30, mod: "calm" },
  /* 31-40 - Veteran: full arena, three rivals. */
  { id: 31, name: "Three-Way", seed: 1031, time: 90, target: 13, bots: 3, skill: 0.34, mod: "normal" },
  { id: 32, name: "Split Focus", seed: 1032, time: 88, target: 13, bots: 3, skill: 0.36, mod: "normal" },
  { id: 33, name: "No Safe Side", seed: 1033, time: 88, target: 13, bots: 3, skill: 0.38, mod: "greedy" },
  { id: 34, name: "Quick Fingers", seed: 1034, time: 86, target: 13, bots: 3, skill: 0.40, mod: "normal" },
  { id: 35, name: "Ring of Rivals", seed: 1035, time: 86, target: 14, bots: 3, skill: 0.42, mod: "greedy" },
  { id: 36, name: "Halfway Mark", seed: 1036, time: 85, target: 14, bots: 3, skill: 0.44, mod: "normal" },
  { id: 37, name: "Land Lock", seed: 1037, time: 84, target: 14, bots: 3, skill: 0.46, mod: "normal" },
  { id: 38, name: "Trail Maze", seed: 1038, time: 84, target: 14, bots: 3, skill: 0.48, mod: "greedy" },
  { id: 39, name: "Fast Rivals", seed: 1039, time: 82, target: 14, bots: 3, skill: 0.50, mod: "normal" },
  { id: 40, name: "Fortress", seed: 7740, time: 82, target: 15, bots: 3, skill: 0.52, mod: "greedy" },
  /* 41-50 - Expert: relentless rivals start appearing. */
  { id: 41, name: "Cut Back", seed: 1041, time: 80, target: 15, bots: 3, skill: 0.53, mod: "normal" },
  { id: 42, name: "No Mercy", seed: 1042, time: 80, target: 15, bots: 3, skill: 0.54, mod: "relentless" },
  { id: 43, name: "Shrinking Room", seed: 1043, time: 78, target: 15, bots: 3, skill: 0.55, mod: "normal" },
  { id: 44, name: "Double Loop", seed: 1044, time: 78, target: 15, bots: 3, skill: 0.56, mod: "greedy" },
  { id: 45, name: "Sharp Edge", seed: 1045, time: 76, target: 16, bots: 3, skill: 0.57, mod: "normal" },
  { id: 46, name: "Rival Wall", seed: 1046, time: 76, target: 16, bots: 3, skill: 0.58, mod: "relentless" },
  { id: 47, name: "Quick Claim", seed: 1047, time: 75, target: 16, bots: 3, skill: 0.59, mod: "normal" },
  { id: 48, name: "Tight Lines", seed: 1048, time: 75, target: 16, bots: 3, skill: 0.60, mod: "greedy" },
  { id: 49, name: "Overrun", seed: 1049, time: 74, target: 16, bots: 3, skill: 0.61, mod: "relentless" },
  { id: 50, name: "Half Century", seed: 7750, time: 74, target: 17, bots: 3, skill: 0.62, mod: "relentless" },
  /* 51-60 - Master: short clocks, high-skill rivals. */
  { id: 51, name: "Hold the Line", seed: 1051, time: 73, target: 17, bots: 3, skill: 0.63, mod: "normal" },
  { id: 52, name: "Fast Turn", seed: 1052, time: 73, target: 17, bots: 3, skill: 0.64, mod: "greedy" },
  { id: 53, name: "No Wall", seed: 1053, time: 72, target: 17, bots: 3, skill: 0.65, mod: "normal" },
  { id: 54, name: "Deep Cut", seed: 1054, time: 72, target: 17, bots: 3, skill: 0.66, mod: "relentless" },
  { id: 55, name: "Corner Dance", seed: 1055, time: 71, target: 18, bots: 3, skill: 0.67, mod: "normal" },
  { id: 56, name: "Fast Hands", seed: 1056, time: 71, target: 18, bots: 3, skill: 0.68, mod: "greedy" },
  { id: 57, name: "Long Trail", seed: 1057, time: 70, target: 18, bots: 3, skill: 0.69, mod: "normal" },
  { id: 58, name: "Three Fronts", seed: 1058, time: 70, target: 18, bots: 3, skill: 0.70, mod: "relentless" },
  { id: 59, name: "Needle", seed: 1059, time: 69, target: 18, bots: 3, skill: 0.71, mod: "normal" },
  { id: 60, name: "Expert Arena", seed: 7760, time: 69, target: 19, bots: 3, skill: 0.72, mod: "relentless" },
  /* 61-70 - Elite: rivals rarely make mistakes. */
  { id: 61, name: "Close Call", seed: 1061, time: 68, target: 19, bots: 3, skill: 0.73, mod: "normal" },
  { id: 62, name: "Cutthroat", seed: 1062, time: 68, target: 19, bots: 3, skill: 0.74, mod: "greedy" },
  { id: 63, name: "Last Corner", seed: 1063, time: 67, target: 19, bots: 3, skill: 0.75, mod: "relentless" },
  { id: 64, name: "Fast Clock", seed: 1064, time: 67, target: 19, bots: 3, skill: 0.76, mod: "normal" },
  { id: 65, name: "Pressure Cooker", seed: 1065, time: 66, target: 19, bots: 3, skill: 0.77, mod: "relentless" },
  { id: 66, name: "Sharp Blade", seed: 1066, time: 66, target: 20, bots: 3, skill: 0.78, mod: "normal" },
  { id: 67, name: "Razor Edge", seed: 1067, time: 65, target: 20, bots: 3, skill: 0.79, mod: "greedy" },
  { id: 68, name: "No Escape", seed: 1068, time: 65, target: 20, bots: 3, skill: 0.80, mod: "relentless" },
  { id: 69, name: "Hunted", seed: 1069, time: 64, target: 20, bots: 3, skill: 0.81, mod: "normal" },
  { id: 70, name: "Seventy", seed: 7770, time: 64, target: 20, bots: 3, skill: 0.82, mod: "relentless" },
  /* 71-80 - Grandmaster: precision play required. */
  { id: 71, name: "Quick Draw", seed: 1071, time: 63, target: 20, bots: 3, skill: 0.83, mod: "greedy" },
  { id: 72, name: "Fast Reflex", seed: 1072, time: 63, target: 20, bots: 3, skill: 0.84, mod: "normal" },
  { id: 73, name: "Three Trails", seed: 1073, time: 62, target: 20, bots: 3, skill: 0.85, mod: "relentless" },
  { id: 74, name: "Last Stand", seed: 1074, time: 62, target: 21, bots: 3, skill: 0.86, mod: "normal" },
  { id: 75, name: "Diamond", seed: 1075, time: 61, target: 21, bots: 3, skill: 0.87, mod: "relentless" },
  { id: 76, name: "Sharp Turn", seed: 1076, time: 61, target: 21, bots: 3, skill: 0.88, mod: "greedy" },
  { id: 77, name: "Overdrive", seed: 1077, time: 60, target: 21, bots: 3, skill: 0.89, mod: "normal" },
  { id: 78, name: "No Quarter", seed: 1078, time: 60, target: 21, bots: 3, skill: 0.90, mod: "relentless" },
  { id: 79, name: "Final Gate", seed: 1079, time: 59, target: 21, bots: 3, skill: 0.91, mod: "greedy" },
  { id: 80, name: "Paper Veteran", seed: 7780, time: 59, target: 22, bots: 3, skill: 0.92, mod: "relentless" },
  /* 81-90 - Paper master: near-perfect rivals. */
  { id: 81, name: "Close Quarters", seed: 1081, time: 58, target: 22, bots: 3, skill: 0.93, mod: "normal" },
  { id: 82, name: "Iron Trail", seed: 1082, time: 58, target: 22, bots: 3, skill: 0.94, mod: "relentless" },
  { id: 83, name: "Fast Claim", seed: 1083, time: 57, target: 22, bots: 3, skill: 0.95, mod: "greedy" },
  { id: 84, name: "Last Loop", seed: 1084, time: 57, target: 22, bots: 3, skill: 0.96, mod: "relentless" },
  { id: 85, name: "Double Edge", seed: 1085, time: 56, target: 22, bots: 3, skill: 0.97, mod: "normal" },
  { id: 86, name: "No Hesitation", seed: 1086, time: 56, target: 22, bots: 3, skill: 0.98, mod: "relentless" },
  { id: 87, name: "Final Cut", seed: 1087, time: 55, target: 23, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 88, name: "One Shot", seed: 1088, time: 55, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 89, name: "Almost There", seed: 1089, time: 54, target: 23, bots: 3, skill: 0.99, mod: "normal" },
  { id: 90, name: "Gate Keeper", seed: 7790, time: 54, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  /* 91-100 - Paper King: the final ten. */
  { id: 91, name: "Paper Master", seed: 1091, time: 53, target: 23, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 92, name: "Needle Point", seed: 1092, time: 53, target: 23, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 93, name: "Final Rush", seed: 1093, time: 52, target: 24, bots: 3, skill: 0.99, mod: "normal" },
  { id: 94, name: "Blade Runner", seed: 1094, time: 52, target: 24, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 95, name: "Last Chance", seed: 1095, time: 51, target: 24, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 96, name: "No Mistakes", seed: 1096, time: 51, target: 24, bots: 3, skill: 0.99, mod: "normal" },
  { id: 97, name: "The Gauntlet", seed: 1097, time: 50, target: 24, bots: 3, skill: 0.99, mod: "greedy" },
  { id: 98, name: "Paper Edge", seed: 1098, time: 50, target: 25, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 99, name: "The Brink", seed: 1099, time: 49, target: 25, bots: 3, skill: 0.99, mod: "relentless" },
  { id: 100, name: "Paper King", seed: 7800, time: 55, target: 26, bots: 3, skill: 0.99, mod: "relentless" },
];

function generateEndlessLevel(levelNum) {
  const n = Math.max(CAMPAIGN_TOTAL + 1, levelNum | 0);
  const tier = n - CAMPAIGN_TOTAL;
  const r = rng((n * 2654435761) >>> 0);
  const mods = ["calm", "normal", "greedy", "relentless"];
  return {
    id: n,
    name: "Endless Arena " + tier,
    seed: ((n * 1103515245 + 12345) >>> 0),
    time: Math.max(60, 92 - Math.floor(tier * 0.6)),
    target: Math.min(32, 18 + Math.floor(tier * 0.4)),
    bots: 3,
    skill: Math.min(0.99, 0.48 + tier * 0.008),
    mod: mods[Math.floor(r() * mods.length)],
    endless: true,
  };
}

function getLevelDef(levelNum) {
  const n = Math.max(1, levelNum | 0);
  return n <= CAMPAIGN_TOTAL ? LEVELS[n - 1] : generateEndlessLevel(n);
}

function loadCampaign() {
  try {
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY));
    if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
      const unlocked = Math.max(1, Math.min(CAMPAIGN_TOTAL + 9999, raw.unlocked | 0));
      return {
        schemaVersion: CAMPAIGN_SCHEMA,
        unlocked,
        bestLevel: Math.max(0, raw.bestLevel | 0),
        current: Math.max(1, Math.min(unlocked, raw.current | 0 || 1)),
      };
    }
  } catch (e) { /* storage blocked or old schema */ }
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, current: 1 };
}

function saveCampaign(c) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: Math.max(1, c.unlocked | 0),
      bestLevel: Math.max(0, c.bestLevel | 0),
      current: Math.max(1, c.current | 0),
    }));
  } catch (e) { /* storage blocked */ }
}

/* ---------- constants for UI ---------- */
const COLORS = ["#38bdf8", "#f87171", "#fbbf24", "#a78bfa"];
const TRAILS = ["#7dd3fc", "#fca5a5", "#fde68a", "#c4b5fd"];
const NAMES = ["You", "Rex", "Ivy", "Zed"];

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {} } = context;
  const ui = createGameShell(root, {
    prefix: "pi",
    category: META.category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL", value: "1/100" },
        { key: "time", label: "TIME", value: "2:00" },
        { key: "area", label: "LAND", value: "2%" },
        { key: "kills", label: "KILLS", value: "0" },
      ],
    },
    info: [
      { raw: '<div class="pi-ranks" data-g="ranks"></div>' },
    ],
    board: {
      type: "svg",
      viewBox: "-2 -2 38 38",
      preserveAspectRatio: "xMidYMid meet",
      className: "pi-svg",
      layers: [
        { ref: "cells", class: "pi-cells" },
        { ref: "heads", class: "pi-heads" },
      ],
    },
    overlays: {
      help: {
        title: "How to play",
        sections: [
          {
            title: "Desktop",
            items: [
              '<span class="gui-kbd">Arrow keys</span> / <span class="gui-kbd">W A S D</span> &mdash; steer',
              '<span class="gui-kbd">H</span> help &middot; <span class="gui-kbd">C</span> cheats &middot; <span class="gui-kbd">P</span> pause &middot; <span class="gui-kbd">R</span> restart',
            ],
          },
          { title: "Mobile", items: ["Use the D-pad below the arena to steer."] },
          {
            title: "Rules",
            items: [
              "Leave your zone to draw a trail, then return home to claim the loop.",
              "Cross a rival's trail to eliminate them; never touch your own trail or a wall.",
              "Reach the level's land target before the clock ends, or eliminate every rival, to clear it.",
              "Levels 1-100 are curated arenas; 101+ is the endless arena.",
            ],
          },
        ],
        primary: "Got it",
        primaryAction: "help-close",
        closeAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        toggles: [
          { key: "cheat", value: "slow", label: "Slow motion" },
          { key: "cheat", value: "dodge", label: "Auto-dodge walls" },
        ],
        cardActions: [
          { key: "cheatact", value: "time", label: "+30 seconds" },
          { key: "cheatact", value: "land", label: "Claim 10% land" },
          { key: "cheatact", value: "clear", label: "Eliminate rivals" },
        ],
        closeAction: "cheat-close",
      },
      pause: {
        title: "Paused",
        paragraphs: ["The clock, the rivals and the trails are frozen."],
        primary: "Resume",
        primaryAction: "resume",
        note: "Press P or Esc to resume",
      },
      over: {
        title: "Game over",
        body: '<p class="pi-over-reason" data-ov="reason"></p>',
        primary: "Retry level",
        primaryAction: "again",
        note: "Press R to restart",
      },
      select: {
        title: "Paper Io",
        body: '<p data-ov="level-info"></p><p>Steer your dot out of your zone, trace a loop and return home to claim everything inside. Rivals die when you cross their trail - and you die if anyone crosses yours. Walls are deadly.</p>',
        primary: "Start level",
        primaryAction: "start",
        actions: [
          { label: "Prev", attrs: 'data-ui-action="prev-level"' },
          { label: "Next", attrs: 'data-ui-action="next-level"' },
        ],
        note: "Arrow keys / WASD or the pad",
      },
    },
    pad: { dpad: true, actions: [] },
  });

  const $ = (s, r) => (r || root).querySelector(s);
  const cellsG = $('[data-g="cells"]') || ui.cells;
  const headsG = $('[data-g="heads"]') || ui.heads;
  const ranksG = $('[data-g="ranks"]');
  const ovReason = $('[data-ov="reason"]');
  const ovOver = ui.overlay("over");
  const levelInfo = $('[data-ov="level-info"]');
  const selPrev = $('[data-ui-action="prev-level"]');
  const selNext = $('[data-ui-action="next-level"]');
  const ovAgain = ovOver ? ovOver.querySelector('[data-ui-action="again"]') : null;

  let active = false, running = false, over = false;
  let g = null, wantDir = -1;
  let helpOpen = true, cheatsOpen = false, paused = false;
  let overDelay = 0;
  let cellEls = [], visCache = [];
  let raf = null, lastT = 0;
  const cheats = { slow: false, dodge: false };
  const campaign = loadCampaign();
  let currentLevel = campaign.current;
  let targetArea = 1;
  let lastWin = false;

  function buildCells() {
    while (cellsG.firstChild) cellsG.removeChild(cellsG.firstChild);
    cellEls = new Array(W * H);
    visCache = new Array(W * H).fill("#111a2e");
    const frag = document.createDocumentFragment();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        r.setAttribute("x", x); r.setAttribute("y", y);
        r.setAttribute("width", "1"); r.setAttribute("height", "1");
        r.setAttribute("fill", "#111a2e");
        frag.appendChild(r);
        cellEls[y * W + x] = r;
      }
    }
    cellsG.appendChild(frag);
  }

  function cellFill(k) {
    for (const p of g.players) {
      if (p.alive && p.trailSet.has(k)) return TRAILS[p.id];
    }
    const o = g.grid[k];
    return o >= 0 ? COLORS[o] : "#111a2e";
  }

  function renderCells() {
    for (let k = 0; k < W * H; k++) {
      const f = cellFill(k);
      if (f !== visCache[k]) { cellEls[k].setAttribute("fill", f); visCache[k] = f; }
    }
  }

  function renderHeads() {
    while (headsG.firstChild) headsG.removeChild(headsG.firstChild);
    const frag = document.createDocumentFragment();
    for (const p of g.players) {
      if (!p.alive) continue;
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", (p.x - 0.42).toFixed(2));
      rect.setAttribute("y", (p.y - 0.42).toFixed(2));
      rect.setAttribute("width", "0.84"); rect.setAttribute("height", "0.84");
      rect.setAttribute("rx", "0.28");
      rect.setAttribute("fill", COLORS[p.id]);
      rect.setAttribute("stroke", p.id === 0 ? "#fff" : "#0b1220");
      rect.setAttribute("stroke-width", "0.14");
      frag.appendChild(rect);
      const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
      txt.setAttribute("x", p.x.toFixed(2));
      txt.setAttribute("y", (p.y - 0.75).toFixed(2));
      txt.setAttribute("font-size", "1.1");
      txt.setAttribute("text-anchor", "middle");
      txt.setAttribute("fill", p.id === 0 ? "#e0f2fe" : "#94a3b8");
      txt.textContent = NAMES[p.id][0];
      frag.appendChild(txt);
    }
    headsG.appendChild(frag);
  }

  function renderRanks() {
    if (!ranksG) return;
    if (!g) { ranksG.innerHTML = ""; return; }
    const total = W * H;
    let s = '<span class="pi-rank pi-goal">GOAL ' + targetArea + '%</span>';
    for (const p of g.players) {
      if (p.hidden) continue;
      const pct = ((areaOf(g, p.id) / total) * 100).toFixed(1);
      s += '<span class="pi-rank' + (p.alive ? "" : " dead") + '"><i class="pi-dot" style="background:' + COLORS[p.id] + '"></i><span class="pi-rank-name">' + NAMES[p.id] + " </span>" + pct + "%</span>";
    }
    ranksG.innerHTML = s;
  }

  function syncUI() {
    const lvl = getLevelDef(currentLevel);
    const endless = currentLevel > CAMPAIGN_TOTAL;
    ui.setChip("level", endless ? "E" + (currentLevel - CAMPAIGN_TOTAL) : currentLevel + "/" + CAMPAIGN_TOTAL);
    if (g) {
      const left = Math.max(0, (g.timeLimit || TIME_LIMIT) - g.t);
      const m = Math.floor(left / 60), s = Math.floor(left % 60);
      ui.setChip("time", m + ":" + (s < 10 ? "0" : "") + s);
      ui.setChip("area", ((areaOf(g, 0) / (W * H)) * 100).toFixed(1) + "%");
      ui.setChip("kills", g.kills[0]);
      renderRanks();
    } else {
      const m = Math.floor(lvl.time / 60), s = lvl.time % 60;
      ui.setChip("time", m + ":" + (s < 10 ? "0" : "") + s);
      ui.setChip("area", "0%");
      ui.setChip("kills", "0");
      renderRanks();
    }
    if (levelInfo) {
      levelInfo.textContent = "Level " + currentLevel + (endless ? " (Endless)" : "") + " - " + lvl.name +
        ": claim " + lvl.target + "% land in " + lvl.time + "s against " + lvl.bots + " rival" + (lvl.bots > 1 ? "s" : "") +
        " (" + (MODIFIERS[lvl.mod] || MODIFIERS.normal).label + ").";
    }
    if (selPrev) selPrev.disabled = currentLevel <= 1;
    if (selNext) selNext.disabled = currentLevel >= campaign.unlocked;
    ui.overlay("help").hidden = !helpOpen;
    ui.overlay("cheats").hidden = !cheatsOpen || helpOpen;
    ui.overlay("pause").hidden = !paused || helpOpen || cheatsOpen;
    ui.overlay("over").hidden = !over || overDelay > 0 || helpOpen || cheatsOpen || paused;
    ui.overlay("select").hidden = !!g || helpOpen || cheatsOpen || paused || over;
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", disabled: !g || over });
    ui.setButton("help", { active: helpOpen });
    ui.setButton("cheats", { active: cheatsOpen || cheats.slow || cheats.dodge });
    root.querySelectorAll("[data-cheat]").forEach((btn) => {
      const k = btn.getAttribute("data-cheat");
      if (k && Object.prototype.hasOwnProperty.call(cheats, k)) {
        btn.classList.toggle("on", !!cheats[k]);
        const em = btn.querySelector("em"); if (em) em.textContent = cheats[k] ? "ON" : "OFF";
      }
    });
  }

  function start(levelNum) {
    const n = Math.max(1, Math.min(campaign.unlocked, levelNum | 0 || 1));
    currentLevel = n;
    campaign.current = n;
    saveCampaign(campaign);
    const lvl = getLevelDef(n);
    targetArea = lvl.target;
    g = newGame(lvl.seed, { time: lvl.time, skill: lvl.skill, modifier: lvl.mod });
    for (let i = 1 + lvl.bots; i < 4; i++) {
      const p = g.players[i];
      if (p && p.alive) { p.hidden = true; kill(g, p, []); }
    }
    wantDir = -1; running = true; over = false; overDelay = 0; lastWin = false;
    helpOpen = false; cheatsOpen = false; paused = false; lastT = 0;
    buildCells(); renderCells(); renderHeads(); syncUI();
  }

  function finish(title, win, reason) {
    running = false; over = true; overDelay = 0.6; lastWin = win;
    if (win) {
      campaign.unlocked = Math.max(campaign.unlocked, Math.min(CAMPAIGN_TOTAL + 9999, currentLevel + 1));
      campaign.bestLevel = Math.max(campaign.bestLevel, currentLevel);
      saveCampaign(campaign);
    }
    const h = ovOver ? ovOver.querySelector("h3") : null;
    if (h) { h.textContent = title; h.className = win ? "pi-win" : "pi-lose"; }
    if (ovAgain) ovAgain.textContent = win ? "Next level" : "Retry level";
    if (ovReason) ovReason.textContent = reason;
    syncUI();
  }

  function checkEnd(deaths) {
    if (!running) return;
    const share = (areaOf(g, 0) / (W * H)) * 100;
    if (deaths.indexOf(0) >= 0) {
      finish("Eliminated", false, "Your trail was cut or you hit a wall. Land held: " + share.toFixed(1) + "%. Target was " + targetArea + "%.");
      return;
    }
    if (share >= targetArea) {
      const next = currentLevel + 1;
      finish("Level clear", true, "Target reached with " + share.toFixed(1) + "% land. " +
        (next > CAMPAIGN_TOTAL ? "Endless arena " + (next - CAMPAIGN_TOTAL) + " unlocked." : "Level " + next + " unlocked."));
      return;
    }
    if (g.players.slice(1).every((p) => !p.alive)) {
      finish("Arena cleared", true, "All rivals eliminated. Your land: " + share.toFixed(1) + "%.");
      return;
    }
    if (g.over) {
      const areas = g.players.map((p) => areaOf(g, p.id));
      const best = Math.max(...areas);
      finish("Time up", false, "You hold " + share.toFixed(1) + "% - the target was " + targetArea + "%. " +
        NAMES[areas.indexOf(best)] + " leads with " + ((best / (W * H)) * 100).toFixed(1) + "%.");
    }
  }

  function frozen() { return helpOpen || cheatsOpen || paused; }
  function toggleHelp(on) { helpOpen = typeof on === "boolean" ? on : !helpOpen; if (helpOpen) cheatsOpen = false; if (!frozen()) lastT = 0; syncUI(); }
  function toggleCheats(on) { cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen; if (cheatsOpen) helpOpen = false; if (!frozen()) lastT = 0; syncUI(); }
  function togglePause(on) { if (!g || over) return; paused = typeof on === "boolean" ? on : !paused; if (paused) cheatsOpen = false; if (!frozen()) lastT = 0; syncUI(); }

  function cheatAction(key) {
    if (!g || over) return;
    if (key === "time") g.t = Math.max(0, g.t - 30);
    else if (key === "land") {
      let have = areaOf(g, 0); const goal = Math.min(W * H, have + Math.floor((W * H) / 10));
      for (let c = 0; c < W * H && have < goal; c++) { if (g.grid[c] !== 0) { g.grid[c] = 0; have++; } }
    } else if (key === "clear") {
      const deaths = [];
      for (const p of g.players) { if (p.id !== 0 && p.alive) kill(g, p, deaths); }
      renderHeads(); checkEnd(deaths);
    }
    syncUI();
  }

  function effectiveWant() {
    if (!g || !cheats.dodge) return wantDir;
    const p = g.players[0];
    if (!p || !p.alive) return wantDir;
    const d = wantDir >= 0 ? wantDir : p.dir;
    const deadly = (dir) => { const nx = p.cx + DX[dir], ny = p.cy + DY[dir]; return !inBounds(nx, ny) || p.trailSet.has(idx(nx, ny)); };
    if (!deadly(d)) return d;
    for (const dir of [(p.dir + 1) % 4, (p.dir + 3) % 4, p.dir]) { if ((dir + 2) % 4 !== p.dir && !deadly(dir)) return dir; }
    return p.dir;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (!lastT) lastT = t;
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;
    if (!active || !g) return;
    if (frozen()) return;
    if (over) { if (overDelay > 0) { overDelay -= dt; if (overDelay <= 0) { overDelay = 0; syncUI(); } } return; }
    if (!running) return;
    const res = stepGame(g, dt * (cheats.slow ? 0.55 : 1), [effectiveWant(), -1, -1, -1]);
    renderCells(); renderHeads(); syncUI(); checkEnd(res.deaths);
  }

  const onKey = (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target ? e.target.tagName : "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const c = e.code;
    if (c === "KeyH") { toggleHelp(); e.preventDefault(); return; }
    if (c === "KeyC") { if (!helpOpen && !paused) toggleCheats(); e.preventDefault(); return; }
    if (c === "KeyP" || c === "Escape") {
      if (helpOpen) toggleHelp(false); else if (cheatsOpen) toggleCheats(false); else togglePause();
      e.preventDefault(); return;
    }
    if (frozen()) { e.preventDefault(); return; }
    if (c === "KeyR") { start(currentLevel); e.preventDefault(); return; }
    if (c === "Enter") { if (!g || over) start(lastWin && over ? currentLevel + 1 : currentLevel); e.preventDefault(); return; }
    const map = { ArrowRight:0, KeyD:0, ArrowDown:1, KeyS:1, ArrowLeft:2, KeyA:2, ArrowUp:3, KeyW:3 };
    if (map[c] != null) { e.preventDefault(); wantDir = map[c]; }
  };

  root.addEventListener("pointerdown", (e) => {
    const pad = e.target.closest && e.target.closest("[data-pad]");
    if (pad && active && !frozen()) {
      e.preventDefault();
      const d = { r:0, d:1, l:2, u:3 }[pad.dataset.pad];
      if (d != null) wantDir = d;
    }
  });
  root.addEventListener("click", (e) => {
    if (!active) return;
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-ui-action="help"]')) { toggleHelp(); return; }
    if (t.closest('[data-ui-action="help-close"]')) { toggleHelp(false); return; }
    if (t.closest('[data-ui-action="exit"]')) { onExit(); return; }
    if (t.closest('[data-ui-action="cheats"]')) { toggleCheats(); return; }
    if (t.closest('[data-ui-action="cheat-close"]')) { toggleCheats(false); return; }
    if (t.closest('[data-ui-action="pause"]')) { togglePause(); return; }
    if (t.closest('[data-ui-action="resume"]')) { togglePause(false); return; }
    if (t.closest('[data-ui-action="restart"]')) { start(currentLevel); return; }
    if (t.closest('[data-ui-action="again"]')) { start(lastWin ? currentLevel + 1 : currentLevel); return; }
    if (t.closest('[data-ui-action="start"]')) { start(currentLevel); return; }
    if (t.closest('[data-ui-action="prev-level"]')) {
      if (!g && currentLevel > 1) { currentLevel--; campaign.current = currentLevel; saveCampaign(campaign); syncUI(); }
      return;
    }
    if (t.closest('[data-ui-action="next-level"]')) {
      if (!g && currentLevel < campaign.unlocked) { currentLevel++; campaign.current = currentLevel; saveCampaign(campaign); syncUI(); }
      return;
    }
    const sw = t.closest("[data-cheat]");
    if (sw) { const k = sw.getAttribute("data-cheat"); if (Object.prototype.hasOwnProperty.call(cheats,k)) { cheats[k]=!cheats[k]; syncUI(); } return; }
    const ca = t.closest("[data-cheatact]");
    if (ca) { cheatAction(ca.getAttribute("data-cheatact")); return; }
  });

  buildCells(); renderRanks(); syncUI();
  document.addEventListener("keydown", onKey);
  active = true;
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      active = false;
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      document.removeEventListener("keydown", onKey);
      removeGameStyle(META.id);
    },
  };
}

export const _test = {
  W, H, SPEED, TIME_LIMIT, DX, DY,
  rng, idx, newGame, areaOf, closeTrail, kill, processEnter, stepGame, inBounds,
  LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, MODIFIERS, getLevelDef, generateEndlessLevel, loadCampaign, saveCampaign,
};
