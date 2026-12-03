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

    function newGame(seed) {
        const rnd = rng(seed);
        const grid = new Array(W * H).fill(-1);
        const spots = [
            [5, 28, 0],
            [28, 28, 1],
            [5, 5, 2],
            [28, 5, 3],
        ];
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
        const L1 = (3 + Math.floor(g.rnd() * 4)) * 4;
        const L2 = (2 + Math.floor(g.rnd() * 4)) * 4;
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
            if (p.trail.length > 10 || g.rnd() < 0.08) {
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
        if (g.t >= TIME_LIMIT) g.over = true;
        return { deaths, over: g.over };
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
              "Biggest land share when the 2-minute clock ends wins.",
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
        primary: "Play again",
        primaryAction: "again",
        note: "Press R to restart",
      },
      select: {
        title: "Paper Io",
        paragraphs: ["Steer your dot out of your zone, trace a loop and return home to claim everything inside. Rivals die when you cross their trail - and you die if anyone crosses yours. Walls are deadly. Biggest land share in 2 minutes wins."],
        primary: "Start game",
        primaryAction: "start",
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

  let active = false, running = false, over = false;
  let g = null, wantDir = -1;
  let helpOpen = true, cheatsOpen = false, paused = false;
  let overDelay = 0;
  let cellEls = [], visCache = [];
  let raf = null, lastT = 0;
  const cheats = { slow: false, dodge: false };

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
    let s = "";
    for (const p of g.players) {
      const pct = ((areaOf(g, p.id) / total) * 100).toFixed(1);
      s += '<span class="pi-rank' + (p.alive ? "" : " dead") + '"><i class="pi-dot" style="background:' + COLORS[p.id] + '"></i><span class="pi-rank-name">' + NAMES[p.id] + " </span>" + pct + "%</span>";
    }
    ranksG.innerHTML = s;
  }

  function syncUI() {
    if (g) {
      const left = Math.max(0, TIME_LIMIT - g.t);
      const m = Math.floor(left / 60), s = Math.floor(left % 60);
      ui.setChip("time", m + ":" + (s < 10 ? "0" : "") + s);
      ui.setChip("area", ((areaOf(g, 0) / (W * H)) * 100).toFixed(1) + "%");
      ui.setChip("kills", g.kills[0]);
      renderRanks();
    } else {
      ui.setChip("time", "2:00");
      ui.setChip("area", "0%");
      ui.setChip("kills", "0");
      renderRanks();
    }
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

  function start() {
    g = newGame((Math.random() * 1e9) | 0);
    wantDir = -1; running = true; over = false; overDelay = 0;
    helpOpen = false; cheatsOpen = false; paused = false; lastT = 0;
    buildCells(); renderCells(); renderHeads(); syncUI();
  }

  function finish(title, win, reason) {
    running = false; over = true; overDelay = 0.6;
    const h = ovOver ? ovOver.querySelector("h3") : null;
    if (h) { h.textContent = title; h.className = win ? "pi-win" : "pi-lose"; }
    if (ovReason) ovReason.textContent = reason;
    syncUI();
  }

  function checkEnd(deaths) {
    if (!running) return;
    if (deaths.indexOf(0) >= 0) {
      finish("Eliminated", false, "Your trail was cut or you hit a wall. Land held: " + ((areaOf(g, 0) / (W * H)) * 100).toFixed(1) + "%.");
      return;
    }
    if (g.players.slice(1).every((p) => !p.alive)) {
      finish("Arena cleared", true, "All three rivals eliminated. Your land: " + ((areaOf(g, 0) / (W * H)) * 100).toFixed(1) + "%.");
      return;
    }
    if (g.over) {
      const areas = g.players.map((p) => areaOf(g, p.id));
      const best = Math.max(...areas);
      if (areas[0] === best) finish("Time up - you win", true, "Final share " + ((areas[0] / (W * H)) * 100).toFixed(1) + "% - the largest in the arena.");
      else finish("Time up - you lose", false, "Your share " + ((areas[0] / (W * H)) * 100).toFixed(1) + "% - " + NAMES[areas.indexOf(best)] + " holds the most land.");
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
    if (c === "KeyR") { start(); e.preventDefault(); return; }
    if (c === "Enter") { if (!g || over) start(); e.preventDefault(); return; }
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
    if (t.closest('[data-ui-action="restart"]')) { start(); return; }
    if (t.closest('[data-ui-action="again"]') || t.closest('[data-ui-action="start"]')) { start(); return; }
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
};
