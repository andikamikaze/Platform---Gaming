/* ==== GAME: block-fill.js ==== */
/*
 * Block Fill — one-stroke path race.
 * - Mengikuti template: export META + mount(root, context), return { destroy }.
 * - Level generator deterministik: makin tinggi level, area makin luas & dinding makin banyak, tetap solvable.
 * - Mode solo: satu pemain, tanpa bot; selesaikan jalur satu level demi level.
 * - Mode "room": host authoritative, slot pemain diacak (host tidak selalu P1).
 * - Jalankan: node tools/build-games-manifest.mjs
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- block-fill (.bf-) ---- */
.bf{--ink:#0f172a;--sub:#64748b;--line:#e2e8f0;--accent:#6366f1;--accent-soft:#eef2ff;--foe:#f59e0b;--start:#10b981;--end:#f43f5e}
.bf :where(svg,canvas,img){max-width:100%;height:auto}
.bf-panel{position:relative;display:flex;flex-direction:column;gap:8px;overflow:visible}
.bf [data-board] .gui-board-top{z-index:3}
.bf [data-board] .gui-ov{z-index:4}
.bf.game-fill > .bf-panel[data-board]{flex:1 1 auto;min-height:0;aspect-ratio:auto}
.bf.game-fill > .bf-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.bf-panel[data-board]:has(.gui-board-top){padding-top:52px}
.bf .bf-boards{display:flex;flex:1 1 auto;min-height:0;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap}
.bf .bf-main{flex:0 1 420px;width:100%;max-width:420px;min-width:200px}
.bf .bf-side{display:flex;flex-direction:column;align-items:center;gap:8px;width:132px}
.bf .bf-side .bf-side-label{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--sub)}
.bf svg.bf-svg{width:100%;height:auto;display:block;touch-action:none;transition:opacity .2s}
.bf svg.bf-svg.bf-mini{width:120px;pointer-events:none}
.bf svg.bf-svg.bf-wait{opacity:.55}
.bf .bf-dot{width:8px;height:8px;border-radius:50%;display:inline-block}
.bf .bf-dot-you{background:var(--accent)}
.bf .bf-dot-foe{background:var(--foe)}
.bf .bf-turnpill{font-size:12px;padding:4px 12px;border-radius:999px;border:1px solid var(--line);background:#f8fafc;color:var(--sub);text-align:center}
.bf .bf-turnpill.bf-mine{background:var(--accent-soft);color:var(--accent);border-color:transparent;font-weight:600}
.bf .bf-cell{fill:#f8fafc;stroke:#e2e8f0;stroke-width:1;transition:fill .12s}
.bf .bf-main .bf-cell:not(.bf-on):not(.bf-wall):hover{fill:#eef2ff}
.bf .bf-cell.bf-s{fill:#ecfdf5}
.bf .bf-cell.bf-e{fill:#fff1f2}
.bf .bf-cell.bf-wall{fill:#94a3b8;stroke:#64748b}
.bf .bf-cell.bf-on{fill:#eef2ff}
.bf .bf-x{stroke:#0f172a;stroke-width:3.4;stroke-linecap:round;opacity:.85;fill:none}
.bf .bf-line{fill:none;stroke:var(--accent);stroke-width:10;stroke-linecap:round;stroke-linejoin:round;opacity:.95;pointer-events:none}
.bf .bf-mini .bf-line{stroke:var(--foe);stroke-width:12}
.bf .bf-head{fill:#fff;stroke:var(--accent);stroke-width:3;pointer-events:none}
.bf .bf-mini .bf-head{stroke:var(--foe)}
.bf .bf-ico-s{fill:var(--start)}
.bf .bf-ico-e{fill:var(--end)}
.bf .bf-ico-glyph{fill:#fff;pointer-events:none}
.bf .bf-ico-pole{stroke:#fff;stroke-width:2.6;stroke-linecap:round;fill:none;pointer-events:none}
.bf .bf-ghost{fill:none;stroke:#c7d2fe;stroke-width:5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2 9;pointer-events:none}
.bf .bf-toast{position:absolute;top:12px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;font-size:12px;padding:6px 14px;border-radius:999px;pointer-events:none;z-index:5;white-space:nowrap}
.bf .gui-toggle.bf-active{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.bf .gui-pad.custom-pad{display:none;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px);gap:6px;justify-content:center;margin-top:10px}
.bf.touch .gui-pad.custom-pad{display:grid}
.bf .gui-pad.custom-pad button{border:1px solid var(--line);background:#fff;border-radius:12px;display:flex;align-items:center;justify-content:center;color:var(--ink);cursor:pointer}
.bf .gui-pad.custom-pad button:disabled{opacity:.4}
.bf .gui-pad.custom-pad [data-pad="up"]{grid-area:1/2}
.bf .gui-pad.custom-pad [data-pad="left"]{grid-area:2/1}
.bf .gui-pad.custom-pad [data-pad="undo"]{grid-area:2/2}
.bf .gui-pad.custom-pad [data-pad="right"]{grid-area:2/3}
.bf .gui-pad.custom-pad [data-pad="down"]{grid-area:3/2}
@media(pointer:coarse){.bf .gui-pad.custom-pad{display:grid}}
@media(max-width:560px){.bf-panel[data-board]:has(.gui-board-top){padding-top:64px}.bf .bf-side{flex-direction:row;width:100%;justify-content:center}.bf svg.bf-svg.bf-mini{width:88px}}
`;


export const META = {
    id: "block-fill", // harus sama dengan nama file (tanpa .js)
    name: "Block Fill",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Race to fill every cell with one stroke, from start to finish.",
    art:
        '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="4" y="4" width="40" height="40" rx="6" stroke-opacity=".35" stroke-width="2"/>' +
        '<path d="M14 4v40M24 4v40M34 4v40M4 14h40M4 24h40M4 34h40" stroke-opacity=".18" stroke-width="1.6"/>' +
        '<polyline points="9,9 29,9 29,19 9,19 9,29 29,29 39,29 39,39" stroke-width="3.4"/>' +
        '<circle cx="9" cy="9" r="4.5" fill="currentColor" stroke="none"/>' +
        '<circle cx="39" cy="39" r="4.5" fill="none" stroke-width="2.6"/>' +
        "</svg>",
    bg: ["#eef2ff", "#c7d2fe"],
};

/* ---------- level generator ----------
 * Level dibuat dari seed nomor level sehingga deterministik (replay & room konsisten).
 * Ukuran papan dan jumlah dinding naik bertahap; jalur dibangun lebih dulu,
 * sehingga setiap level pasti punya solusi (sol = jalur pembangkit, walls = sisanya). */
const BOARD_SIZES = [
    [4, 4], [4, 4], [5, 4], [5, 5], [5, 5], [6, 5], [6, 5],
    [6, 6], [6, 6], [7, 6], [7, 6], [7, 7], [7, 7], [8, 7], [8, 8],
    [8, 8], [9, 8], [9, 8], [9, 9], [9, 9], [10, 9], [10, 10],
];

function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function neighboursOf(i, w, h) {
    const x = i % w, y = (i / w) | 0, out = [];
    if (x > 0) out.push(i - 1);
    if (x < w - 1) out.push(i + 1);
    if (y > 0) out.push(i - w);
    if (y < h - 1) out.push(i + w);
    return out;
}

function generateLevel(n) {
    const tier = Math.max(0, n - 1);
    const [w, h] = BOARD_SIZES[Math.min(tier, BOARD_SIZES.length - 1)];
    const size = w * h;
    const wallCount = Math.min(
        Math.floor(size * (0.07 + tier * 0.013)),
        Math.floor(size * 0.32),
    );
    const target = size - wallCount;
    const nb = Array.from({ length: size }, (_, i) => neighboursOf(i, w, h));

    const build = (seed) => {
        const rnd = seededRandom(seed);
        const corners = [];
        const edges = [];
        for (let i = 0; i < size; i++) {
            if (nb[i].length === 2) corners.push(i);
            else if (nb[i].length === 3) edges.push(i);
        }
        const starts = corners.length ? corners : edges.length ? edges : [0];
        const start = starts[Math.floor(rnd() * starts.length)];
        const seen = new Uint8Array(size);
        const path = [start];
        seen[start] = 1;
        let steps = 0;
        const dfs = (cur) => {
            if (path.length === target) return true;
            if (++steps > 120000) return false;
            const cand = nb[cur].filter((j) => !seen[j]);
            for (let i = cand.length - 1; i > 0; i--) {
                const k = Math.floor(rnd() * (i + 1));
                [cand[i], cand[k]] = [cand[k], cand[i]];
            }
            for (const j of cand) {
                seen[j] = 1; path.push(j);
                if (dfs(j)) return true;
                path.pop(); seen[j] = 0;
            }
            return false;
        };
        return dfs(start) ? path : null;
    };

    /* Beberapa kandidat jalur, pilih yang dindingnya paling tersebar
       (komponen dinding terbesar paling kecil) supaya tidak menggumpal. */
    const candidates = [];
    for (let attempt = 0; attempt < 10; attempt++) {
        const path = build((0x9E3779B9 ^ Math.imul(n, 2654435761) ^ Math.imul(attempt + 1, 40503)) >>> 0);
        if (!path) continue;
        const used = new Uint8Array(size);
        for (const i of path) used[i] = 1;
        const walls = [];
        for (let i = 0; i < size; i++) if (!used[i]) walls.push(i);
        const wallSet = new Set(walls);
        const seenWall = new Uint8Array(size);
        let biggest = 0;
        for (const startWall of walls) {
            if (seenWall[startWall]) continue;
            let count = 0;
            const stack = [startWall];
            seenWall[startWall] = 1;
            while (stack.length) {
                const u = stack.pop();
                count++;
                for (const v of nb[u]) {
                    if (wallSet.has(v) && !seenWall[v]) { seenWall[v] = 1; stack.push(v); }
                }
            }
            if (count > biggest) biggest = count;
        }
        candidates.push({ path, walls, biggest });
        if (biggest <= 1) break;
    }
    candidates.sort((a, b) => a.biggest - b.biggest);
    let sol = candidates[0]?.path || null;
    let walls = candidates[0]?.walls || null;
    if (!sol) {
        /* fallback: jalur ular dipotong sesuai target — selalu valid */
        sol = [];
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) sol.push(y * w + (y % 2 ? w - 1 - x : x));
        }
        sol = sol.slice(0, target);
        const used = new Uint8Array(size);
        for (const i of sol) used[i] = 1;
        walls = [];
        for (let i = 0; i < size; i++) if (!used[i]) walls.push(i);
    }
    return { w, h, walls, sol, start: sol[0], end: sol[sol.length - 1], free: sol.length };
}

const levelCache = new Map();
const levelFor = (n) => {
    if (!levelCache.has(n)) levelCache.set(n, generateLevel(n));
    return levelCache.get(n);
};

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const CS = 60;

/* ---------- pure helpers ---------- */
const adjacent = (a, b, w) =>
    Math.abs((a % w) - (b % w)) + Math.abs(((a / w) | 0) - ((b / w) | 0)) === 1;

function canExtend(p, i, L, ws) {
    if (!p.length) return i === L.start;
    if (i < 0 || i >= L.w * L.h) return false;
    if (ws.has(i) || p.indexOf(i) >= 0) return false;
    if (!adjacent(p[p.length - 1], i, L.w)) return false;
    if (i === L.end && p.length + 1 !== L.free) return false; // E hanya terbuka terakhir
    return true;
}

const isComplete = (p, L) =>
    p.length === L.free && p[0] === L.start && p[p.length - 1] === L.end;

/* DFS completion dari prefix apa pun (dipakai cheat hint / auto-finish), dengan
   pruning dead-cell + konektivitas. Deterministik, bukan generator level. */
function completion(prefix, L, ws) {
    const w = L.w, h = L.h, size = w * h, free = L.free;
    if (!prefix.length) return L.sol.slice();
    if (prefix.every((v, i) => v === L.sol[i])) return L.sol.slice(); // jalur resmi, tanpa DFS
    if (prefix.length >= free)
        return prefix[prefix.length - 1] === L.end ? prefix.slice() : null;
    const nb = new Array(size);
    for (let i = 0; i < size; i++) {
        if (ws.has(i)) { nb[i] = []; continue; }
        const x = i % w, y = (i / w) | 0, a = [];
        for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
                const j = ny * w + nx;
                if (!ws.has(j)) a.push(j);
            }
        }
        nb[i] = a;
    }
    const seen = new Uint8Array(size);
    for (const i of prefix) seen[i] = 1;
    const path = prefix.slice();
    let steps = 0;
    const dfs = (cur) => {
        if (path.length === free) return cur === L.end;
        if (++steps > 50000) return false;
        const rem = [];
        for (let i = 0; i < size; i++) if (!ws.has(i) && !seen[i]) rem.push(i);
        const cand = [];
        for (const j of nb[cur])
            if (!seen[j] && (j !== L.end || path.length + 1 === free)) cand.push(j);
        if (!cand.length) return false;
        const candSet = new Set(cand);
        const deg = new Map();
        let ones = 0;
        for (const i of rem) {
            let d = 0;
            for (const k of nb[i]) if (!seen[k]) d++;
            deg.set(i, d);
            if (d === 0) { if (!(rem.length === 1 && candSet.has(i))) return false; }
            else if (d === 1 && !candSet.has(i) && ++ones > 1) return false;
        }
        const avail = new Set(rem); avail.add(cur);
        const st = [rem[0]], vis = new Set([rem[0]]);
        while (st.length) {
            const u = st.pop();
            for (const v of nb[u]) if (avail.has(v) && !vis.has(v)) { vis.add(v); st.push(v); }
        }
        for (const i of rem) if (!vis.has(i)) return false;
        cand.sort((a, b) => deg.get(a) - deg.get(b));
        for (const j of cand) {
            seen[j] = 1; path.push(j);
            if (dfs(j)) return true;
            path.pop(); seen[j] = 0;
        }
        return false;
    };
    return dfs(prefix[prefix.length - 1]) ? path.slice() : null;
}

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"block-fill"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;
    const subs = [];

    /* ---------- internal help: tampil lebih dulu setiap kali masuk game ---------- */
    let helpOpen = true;

    /* ---------- scoped styles + shell ---------- */  const kitUI = createGameShell(root, {
    prefix: "bf",
    boardClass: "bf-panel",
    category: context.category || META.category,
    hud: { keys: { level: "level", score: "you", time: "time" }, },
    info: [
    ...(online ? [{ raw: "<span class=\"bf-chip gui-chip\"><i class=\"bf-dot bf-dot-foe\"></i><span data-foe-name=\"\">Opponent</span> <b data-hud-foe=\"\">0/0</b></span>" }] : []),
    { raw: "<span class=\"bf-chip gui-chip\" data-hud-status=\"\">Ready</span>" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<div class=\"bf-boards\" data-boards=\"\">\r\n      <div class=\"bf-main\"><svg class=\"bf-svg\" data-svg-main=\"\" role=\"img\" aria-label=\"Block Fill board\"></svg></div>\r\n      <div class=\"bf-side\">\r\n        <span class=\"bf-side-label\" data-side-label=\"\">Opponent</span>\r\n        <svg class=\"bf-svg bf-mini\" data-svg-mini=\"\" aria-hidden=\"true\"></svg>\r\n        <div class=\"bf-turnpill\" data-turnpill=\"\">—</div>\r\n      </div>\r\n    </div>\r\n    <div class=\"bf-toast\" data-toast=\"\" hidden=\"\"></div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Controls", items: ["<span class=\"gui-kbd\">Click / drag</span> cells from START to END","<span class=\"gui-kbd\">Arrows</span> move · <span class=\"gui-kbd\">Backspace</span> undo","<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart","On mobile, use the D-pad below the board"], paragraphs: [] },
      { title: "Rules", items: ["Fill every unblocked cell in one continuous stroke.","Start at the green S and finish at the red E.","Step only onto adjacent cells; E opens last.","Clear the level to move on to the next one."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        paragraphs: ["<span data-ch-ghost=\"\">Off</span>"],
        cardActions: [
      { key: "cheat", value: "ghost", label: "Show solution Off" },
      { key: "cheat", value: "hint", label: "Play best move" },
      { key: "cheat", value: "solve", label: "Auto-finish level" },
      { key: "cheat", value: "clear", label: "Clear my path" },
      { key: "cheat", value: "skip", label: "Skip level" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    win: {
      title: "<span data-win-title>Level clear</span>",
      body: '<p data-win-sub="" style="margin:0"></p>',
      primary: "Next level",
      primaryAction: "next",
      actions: [{ label: "Replay", attrs: " data-replay" }],
    }
    },
  pad: {
    build(padEl) {
      padEl.setAttribute("data-pad", "");
      const btn = (pad, label, icon) =>
        `<button type="button" data-pad="${pad}" aria-label="${label}">${iconSVG(icon, { size: 20 })}</button>`;
      padEl.insertAdjacentHTML("beforeend", [
        btn("up", "Up", "arrowUp"),
        btn("left", "Left", "arrowLeft"),
        btn("undo", "Undo", "rotateCcw"),
        btn("right", "Right", "arrowRight"),
        btn("down", "Down", "arrowDown"),
      ].join(""));
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  root.querySelectorAll("[data-ui-action]").forEach((b) => {
    const a = b.dataset.uiAction;
    b.dataset.act = a;
    if (a === "pause") { b.dataset.pauseBtn = ""; b.dataset.pauseBtn2 = ""; }
    if (a === "restart") { b.dataset.restartBtn = ""; b.dataset.restartHud = ""; }
    if (a === "cheats") b.dataset.cheatOpen = "";
  });
  (() => {
    const pb = root.querySelector('[data-ui-action="pause"]');
    if (pb && !root.querySelector('[data-pause-icon]')) {
      const w = document.createElement("span"); w.setAttribute("data-pause-icon", "");
      const svgEl = pb.querySelector("svg"); if (svgEl) w.appendChild(svgEl);
      pb.prepend(w);
    }
  })();
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("bf-btn-label", "bf-side-label"));
  root.querySelectorAll("[data-hud]").forEach((el) => el.setAttribute("data-hud-" + el.dataset.hud, ""));
  root.querySelector('[data-ov="win"]')?.setAttribute("data-win", "");


    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(el);
        return el;
    };
    const svgMain = $("[data-svg-main]");
    const svgMini = $("[data-svg-mini]");
    const elStatus = $("[data-hud-status]");
    const elBoards = $("[data-boards]");
    const elSide = $(".bf-side");
    const elPad = $("[data-pad]");
    const elTurn = $("[data-turnpill]");
    const elToast = $("[data-toast]");
    const elWin = $("[data-win]");
    const elCheats = $("[data-ov='cheat']");
    const elPause = $("[data-ov='pause']");
    const elHelp = $("[data-ov='help']");
    const elPauseTime = $("[data-pause-time]");
    const hud = {
        level: $("[data-hud-level]"), you: $("[data-hud-you]"),
        foe: $("[data-hud-foe]"), time: $("[data-hud-time]"),
        foeName: $("[data-foe-name]"), sideLabel: $("[data-side-label]"),
        winTitle: $("[data-win-title]"), winSub: $("[data-win-sub]"),
        chGhost: $("[data-ch-ghost]"),
    };
    const cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    if (online) cheatsBtn.hidden = true; // cheat hanya untuk mode solo

    /* ---------- local (non-synced) flags ---------- */
    let showGhost = false;
    let cheatsOpen = false, paused = false, freezeAt = 0;
    let toastTimer = null;
    let dragging = false, heldCell = -1;
    let boardKey = "", mainBoard = null, miniBoard = null;
    let wsCacheL = null, wsCache = null;
    let lastStamp = null;
    const wsFor = (L) => {
        if (L !== wsCacheL) { wsCacheL = L; wsCache = new Set(L.walls); }
        return wsCache;
    };
    const mySlot = () => (online && state ? (room.isHost ? state.hostSlot : 1 - state.hostSlot) : 0);
    const foeName = () => "P" + (2 - mySlot());
    const myPath = () => state.paths[mySlot()];
    const isMyTurn = () => !!state && state.winner == null && state.turn === mySlot();
    const isFrozen = () => paused || helpOpen || cheatsOpen;

    const fmt = (ms) => {
        const s = Math.max(0, Math.floor(ms / 1000));
        return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    };
    function showToast(msg) {
        elToast.textContent = msg;
        elToast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { elToast.hidden = true; }, 1800);
    }

    /* ---------- board rendering ---------- */
    function buildBoard(svgEl, L) {
        svgEl.setAttribute("viewBox", "0 0 " + L.w * CS + " " + L.h * CS);
        svgEl.innerHTML = "";
        const gC = mk("g", {}, svgEl), gG = mk("g", {}, svgEl),
            gD = mk("g", {}, svgEl), gM = mk("g", {}, svgEl);
        const ws = new Set(L.walls), cells = [];
        const cx = (i) => (i % L.w) * CS + CS / 2;
        const cy = (i) => ((i / L.w) | 0) * CS + CS / 2;
        for (let i = 0; i < L.w * L.h; i++) {
            const x = (i % L.w) * CS, y = ((i / L.w) | 0) * CS;
            let cls = "bf-cell";
            if (ws.has(i)) cls += " bf-wall";
            if (i === L.start) cls += " bf-s";
            if (i === L.end) cls += " bf-e";
            cells.push(mk("rect", { x: x + 3, y: y + 3, width: CS - 6, height: CS - 6, rx: 10, class: cls }, gC));
            if (ws.has(i))
                mk("path", {
                    d: `M${x + 22} ${y + 22}L${x + CS - 22} ${y + CS - 22}M${x + CS - 22} ${y + 22}L${x + 22} ${y + CS - 22}`,
                    class: "bf-x",
                }, gM);
        }
        /* ikon START: lingkaran hijau + glyph play */
        mk("circle", { cx: cx(L.start), cy: cy(L.start), r: 14.5, class: "bf-ico-s" }, gM);
        mk("path", { d: "M-4 -7L8 0L-4 7Z", class: "bf-ico-glyph", transform: `translate(${cx(L.start)} ${cy(L.start)})` }, gM);
        /* ikon END: lingkaran merah + glyph bendera */
        mk("circle", { cx: cx(L.end), cy: cy(L.end), r: 14.5, class: "bf-ico-e" }, gM);
        mk("path", { d: "M-4.5 -8V8", class: "bf-ico-pole", transform: `translate(${cx(L.end)} ${cy(L.end)})` }, gM);
        mk("path", { d: "M-4.5 -8L7.5 -4.8L-4.5 -1.6Z", class: "bf-ico-glyph", transform: `translate(${cx(L.end)} ${cy(L.end)})` }, gM);
        return { cells, gG, gD };
    }

    function paint(board, p, L) {
        const inPath = new Set(p);
        board.cells.forEach((el, i) => el.classList.toggle("bf-on", inPath.has(i)));
        board.gD.innerHTML = "";
        if (!p.length) return;
        const pts = p.map((i) => (i % L.w) * CS + CS / 2 + "," + (((i / L.w) | 0) * CS + CS / 2)).join(" ");
        mk("polyline", { points: pts, class: "bf-line" }, board.gD);
        const last = p[p.length - 1];
        mk("circle", { cx: (last % L.w) * CS + CS / 2, cy: ((last / L.w) | 0) * CS + CS / 2, r: 7.5, class: "bf-head" }, board.gD);
    }

    function render() {
        if (destroyed) return;
        if (!state) {
            elStatus.textContent = "Waiting for host…";
            elBoards.hidden = true;
            elSide.hidden = !online;
            elPad.hidden = true;
            elWin.hidden = true;
            elCheats.hidden = true;
            elPause.hidden = true;
            elHelp.hidden = !helpOpen;
            return;
        }
        elBoards.hidden = false;
        elPad.hidden = false;
        elSide.hidden = !online;
        const L = state.level, me = mySlot(), foe = 1 - me;
        const key = state.levelNo + ":" + L.w + "x" + L.h + ":" + L.walls.join(",");
        if (key !== boardKey) {
            boardKey = key;
            mainBoard = buildBoard(svgMain, L);
            miniBoard = buildBoard(svgMini, L);
            dragging = false; heldCell = -1;
        }
        /* toast koin + posisi pemain saat level baru mulai (room saja) */
        if (online && state.startedAt !== lastStamp) {
            lastStamp = state.startedAt;
            const first = state.firstMover === me ? "you go first" : "P" + (state.firstMover + 1) + " goes first";
            showToast("You are P" + (me + 1) + " — " + first);
        }
        hud.level.textContent = String(state.levelNo);
        hud.you.textContent = state.paths[me].length + "/" + L.free;
        if (online) {
            hud.foe.textContent = state.paths[foe].length + "/" + L.free;
            hud.foeName.textContent = foeName();
            hud.sideLabel.textContent = foeName();
        }
        hud.time.textContent = fmt((state.endedAt || Date.now()) - state.startedAt);
        paint(mainBoard, state.paths[me], L);
        if (online) paint(miniBoard, state.paths[foe], L);
        mainBoard.gG.innerHTML = "";
        if (showGhost && !online) {
            const pts = L.sol.map((i) => (i % L.w) * CS + CS / 2 + "," + (((i / L.w) | 0) * CS + CS / 2)).join(" ");
            mk("polyline", { points: pts, class: "bf-ghost" }, mainBoard.gG);
        }
        svgMain.classList.toggle("bf-wait", !isMyTurn());
        /* status + turn pill */
        let status, pill;
        if (state.winner != null) {
            status = pill = state.winner === me ? "You win" : "P" + (state.winner + 1) + " wins";
        } else if (isMyTurn()) { status = pill = online ? "Your turn" : "Your move"; }
        else { status = pill = "Opponent's turn"; }
        elStatus.textContent = status;
        elTurn.textContent = pill;
        elTurn.classList.toggle("bf-mine", isMyTurn());
        /* overlays: help > pause/cheats > result, mutual suppression */
        const anyOverlay = helpOpen || cheatsOpen || paused;
        elWin.hidden = state.winner == null || anyOverlay;
        if (state.winner != null) {
            hud.winTitle.textContent = state.winner === me ? "You win" : "Player " + (state.winner + 1) + " wins";
            hud.winSub.textContent = "Level " + state.levelNo + " · " + L.free + " cells · " + fmt(state.endedAt - state.startedAt);
        }
        elCheats.hidden = online || !cheatsOpen || helpOpen || paused;
        elPause.hidden = online || !paused || helpOpen || cheatsOpen || state.winner != null;
        elHelp.hidden = !helpOpen;
        hud.chGhost.textContent = showGhost ? "On" : "Off";
        root.querySelector('[data-cheat="ghost"]').classList.toggle("bf-active", showGhost);
        /* HUD button state: update label span, never button textContent */
        if (cheatsBtn) cheatsBtn.classList.toggle("on", showGhost);
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".bf-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
            pauseBtn.disabled = online;
        }
        if (elPauseTime) elPauseTime.textContent = "Elapsed " + hud.time.textContent;
        /* virtual pad */
        elPad.querySelectorAll("[data-pad]").forEach((b) => {
            b.disabled = isFrozen() || !isMyTurn() || (b.dataset.pad === "undo" && !myPath().length);
        });
        /* masih menahan jari saat giliran kembali -> lanjutkan drag */
        if (isMyTurn() && dragging && heldCell >= 0) tryDrag(heldCell);
    }

    /* ---------- state flow (host / local authoritative) ---------- */
    function startLevel(n) {
        const L = levelFor(n);
        const first = online ? (Math.random() < 0.5 ? 0 : 1) : 0; // koin hanya untuk room
        if (freezeAt) freezeAt = Date.now(); // level baru: anchor freeze di-reset
        state = {
            levelNo: n,
            level: { w: L.w, h: L.h, walls: L.walls.slice(), sol: L.sol.slice(), start: L.start, end: L.end, free: L.free },
            paths: [[], []],
            turn: first,
            firstMover: first,
            winner: null,
            hostSlot: state ? state.hostSlot : (online ? (Math.random() < 0.5 ? 0 : 1) : 0), // slot acak khusus multiplayer
            startedAt: Date.now(),
            endedAt: null,
        };
        publish();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    function applyAction(a, actor) {
        if (destroyed || !state || !a || (actor !== 0 && actor !== 1)) return;
        const s = state;
        if (a.t === "next") { if (s.winner != null) startLevel(s.levelNo + 1); return; }
        if (a.t === "restart") { startLevel(s.levelNo); return; }
        if (s.winner != null) return;
        if (s.turn !== actor) return;
        const L = s.level, ws = wsFor(L), p = s.paths[actor];
        if (a.t === "cell") {
            const i = a.i | 0;
            if (!canExtend(p, i, L, ws)) return;
            p.push(i);
        } else if (a.t === "undo") {
            if (!p.length) return;
            p.pop();
        } else if (a.t === "rewind") { // klik blok lama = undo beberapa langkah sekaligus
            const k = a.k | 0;
            if (k < 0 || k >= p.length - 1) return;
            s.paths[actor] = p.slice(0, k + 1);
        } else if (a.t === "clear" && !online && actor === 0) {
            s.paths[0] = [];
        } else if (a.t === "solve" && !online && actor === 0) {
            const comp = completion(p, L, ws);
            if (!comp) { showToast("Dead end — undo a few steps"); return; }
            s.paths[0] = comp;
            s.winner = 0; s.endedAt = Date.now();
            publish(); return;
        } else return;
        if (isComplete(s.paths[actor], L)) { s.winner = actor; s.endedAt = Date.now(); }
        else if (online) s.turn = 1 - s.turn;
        publish();
    }

    function submitAction(action) {
        if (!state) return;
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, online ? state.hostSlot : 0);
    }

    /* ---------- pause-aware freezing: timer stops, Date.now anchors shift ---------- */
    function syncFreeze() {
        const next = isFrozen();
        if (next === Boolean(freezeAt)) return;
        if (next) {
            freezeAt = Date.now();
            if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; elToast.hidden = true; }
        } else {
            const shift = Date.now() - freezeAt;
            freezeAt = 0;
            if (state && !online) {
                state.startedAt += shift;
                if (state.endedAt) state.endedAt += shift;
            }
        }
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { cheatsOpen = false; paused = false; }
        syncFreeze(); render();
    }
    function toggleCheats(on) {
        if (online) return;
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) { helpOpen = false; paused = false; }
        syncFreeze(); render();
    }
    function togglePause(on) {
        if (online) return;
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) { helpOpen = false; cheatsOpen = false; }
        syncFreeze(); render();
    }
    function restart() {
        if (paused) togglePause(false);
        else if (cheatsOpen) toggleCheats(false);
        else if (helpOpen) toggleHelp(false);
        submitAction({ t: "restart" });
    }

    /* ---------- pointer input (mouse + touch, garis selalu mengikuti urutan klik) ---------- */
    function pointToCell(e) {
        if (!state) return -1;
        const L = state.level, r = svgMain.getBoundingClientRect();
        const vw = L.w * CS, vh = L.h * CS;
        const s = Math.min(r.width / vw, r.height / vh);
        if (!(s > 0)) return -1;
        const x = (e.clientX - r.left - (r.width - vw * s) / 2) / s;
        const y = (e.clientY - r.top - (r.height - vh * s) / 2) / s;
        const col = Math.floor(x / CS), row = Math.floor(y / CS);
        if (col < 0 || row < 0 || col >= L.w || row >= L.h) return -1;
        return row * L.w + col;
    }

    function tryDrag(i) {
        if (isFrozen() || destroyed || !isMyTurn()) return;
        const p = myPath(), L = state.level, ws = wsFor(L);
        if (!p.length) { if (i === L.start) submitAction({ t: "cell", i }); return; }
        const head = p[p.length - 1];
        if (i === head) return;
        if (p.length > 1 && i === p[p.length - 2]) { submitAction({ t: "undo" }); return; }
        if (canExtend(p, i, L, ws)) { submitAction({ t: "cell", i }); return; }
        /* drag cepat melompati sel: jembatan sel per sel sebaris/sekolom,
           satu langkah per giliran; sisanya dilanjutkan saat giliran kembali */
        const hx = head % L.w, hy = (head / L.w) | 0, ix = i % L.w, iy = (i / L.w) | 0;
        if (hx === ix || hy === iy) {
            const j = (hy + Math.sign(iy - hy)) * L.w + (hx + Math.sign(ix - hx));
            if (canExtend(p, j, L, ws)) submitAction({ t: "cell", i: j });
        }
    }

    function onDown(e) {
        if (isFrozen() || !state || state.winner != null) return;
        const i = pointToCell(e);
        if (i < 0) return;
        e.preventDefault();
        try { svgMain.setPointerCapture(e.pointerId); } catch (_) { }
        dragging = true; heldCell = i;
        if (!isMyTurn()) return;
        const p = myPath();
        const k = p.indexOf(i);
        if (k >= 0) { if (k < p.length - 1) submitAction({ t: "rewind", k }); return; }
        tryDrag(i);
    }
    function onMove(e) {
        if (isFrozen() || !dragging) return;
        const i = pointToCell(e);
        if (i < 0 || i === heldCell) return;
        heldCell = i;
        tryDrag(i);
    }
    function onUp() { dragging = false; heldCell = -1; }
    const noCtx = (e) => e.preventDefault();
    svgMain.addEventListener("pointerdown", onDown);
    svgMain.addEventListener("pointermove", onMove);
    svgMain.addEventListener("pointerup", onUp);
    svgMain.addEventListener("pointercancel", onUp);
    svgMain.addEventListener("contextmenu", noCtx);

    /* ---------- keyboard + virtual pad: help > cheats > pause > Escape > game actions ---------- */
    const KEYD = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const PADDIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    function dirMove(d) {
        if (isFrozen() || !isMyTurn()) return;
        const p = myPath(), L = state.level;
        if (!p.length) { submitAction({ t: "cell", i: L.start }); return; }
        const head = p[p.length - 1];
        const nx = (head % L.w) + d[0], ny = ((head / L.w) | 0) + d[1];
        if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) return;
        const i = ny * L.w + nx;
        if (p.length > 1 && i === p[p.length - 2]) submitAction({ t: "undo" });
        else if (canExtend(p, i, L, wsFor(L))) submitAction({ t: "cell", i });
    }
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const code = e.code;
        const k = e.key.toLowerCase();
        /* 1. help */
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleHelp(false); e.preventDefault(); }
            return;
        }
        /* 2. cheats */
        if (code === "KeyC") { if (!online) toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (code === "Escape" || code === "Enter" || code === "KeyP") { toggleCheats(false); e.preventDefault(); }
            return;
        }
        /* 3. pause */
        if (code === "KeyP") { if (!online) togglePause(); e.preventDefault(); return; }
        if (code === "Escape") { if (paused) togglePause(false); e.preventDefault(); return; }
        /* 4. game actions */
        if (code === "KeyR" && state) { e.preventDefault(); restart(); return; }
        if (!state || isFrozen()) return;
        if (state.winner != null) {
            if (e.key === "Enter" || k === "n") { e.preventDefault(); submitAction({ t: "next" }); }
            else if (k === "r") { e.preventDefault(); restart(); }
            return;
        }
        if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); submitAction({ t: "undo" }); return; }
        const d = KEYD[e.key];
        if (d) { e.preventDefault(); dirMove(d); }
    }
    document.addEventListener("keydown", onKey);

    /* ---------- cheats (hanya mode solo) ---------- */
    function doCheat(name) {
        if (online || !state) return;
        if (name === "ghost") { showGhost = !showGhost; render(); return; }
        if (name === "skip") { startLevel(state.levelNo + 1); return; }
        if (name === "clear") { submitAction({ t: "clear" }); return; }
        if (name === "solve") { submitAction({ t: "solve" }); return; }
        if (name === "hint") {
            const comp = completion(myPath(), state.level, wsFor(state.level));
            if (!comp) { showToast("Dead end — undo a few steps"); return; }
            submitAction({ t: "cell", i: comp[myPath().length] });
        }
    }

    /* ---------- click delegation ---------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close], [data-cheat-close], [data-ui-action='cheat-close']")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]") || t.closest("[data-replay]")) { restart(); return; }
        if (t.closest("[data-next]")) { submitAction({ t: "next" }); return; }
        const ch = t.closest("[data-cheat]");
        if (ch) { doCheat(ch.getAttribute("data-cheat")); return; }
        const pad = t.closest("[data-pad]");
        if (pad) {
            const p = pad.getAttribute("data-pad");
            p === "undo" ? submitAction({ t: "undo" }) : dirMove(PADDIR[p]);
        }
    }
    root.addEventListener("click", handleClick);

    /* ---------- timer display (frozen while a modal is open) ---------- */
    const tick = setInterval(() => {
        if (!state || destroyed || isFrozen()) return;
        hud.time.textContent = fmt((state.endedAt || Date.now()) - state.startedAt);
    }, 500);

    /* ---------- init: room (host/guest) atau solo ---------- */
    if (online) {
        const s1 = room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
        if (typeof s1 === "function") subs.push(s1);
        if (room.isHost) {
            startLevel(1); // hostSlot + firstMover diacak di dalam startLevel
            const s2 = room.onAction((action) => applyAction(action, 1 - state.hostSlot));
            if (typeof s2 === "function") subs.push(s2);
        } else {
            const s3 = room.onState((nextState) => { state = nextState; render(); });
            if (typeof s3 === "function") subs.push(s3);
        }
    } else {
        startLevel(1);
    }
    syncFreeze();
    render();

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"block-fill"));
            destroyed = true;
            clearInterval(tick);
            clearTimeout(toastTimer);
            document.removeEventListener("keydown", onKey);
            root.removeEventListener("click", handleClick);
            svgMain.removeEventListener("pointerdown", onDown);
            svgMain.removeEventListener("pointermove", onMove);
            svgMain.removeEventListener("pointerup", onUp);
            svgMain.removeEventListener("pointercancel", onUp);
            svgMain.removeEventListener("contextmenu", noCtx);
            subs.forEach((fn) => { try { fn(); } catch (_) { } });
        },
    };
}
