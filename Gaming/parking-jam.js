/* ==== parking-jam.js ==== */
/* Parking Jam - minimalist sliding-block puzzle / turn-based race.
   Format template: export META + mount(root, context).
   Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs */

import { iconSVG } from "../JS/icons.js";
import { createGameShell } from "../JS/game-ui.js";

export const META = {
    id: "parking-jam", // harus sama dengan nama file: parking-jam.js
    name: "Parking Jam",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Slide blocking cars aside and drive the gold car out. Solo for par, or take turns vs a bot / friend - whoever lands the escape slide wins.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="16" width="26" height="14" rx="4"/><path d="M10 16l3-6h8l3 6"/><circle cx="11" cy="32" r="3"/><circle cx="23" cy="32" r="3"/><path d="M34 23h8m0 0l-4-4m4 4l-4 4"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: "parkingJamBest",
};

/* ================= pure rules (no DOM) ================= */
const N = 6;
const EXIT_ROW = 2;
const MOVE_CAP = 120; // versus: slide limit -> draw
const DIFFS = {
    easy: { label: "Easy", cars: 6, par: 3 },
    classic: { label: "Classic", cars: 8, par: 5 },
    hard: { label: "Hard", cars: 9, par: 8 },
};
const rnd = (n) => Math.floor(Math.random() * n);
const inB = (v, len) => v >= 0 && v + len <= N;

function cellsOf(c) {
    const out = [];
    for (let k = 0; k < c.len; k++) out.push(c.horiz ? [c.x + k, c.y] : [c.x, c.y + k]);
    return out;
}
function occupied(cars, skipId) {
    const set = new Set();
    for (const c of cars) {
        if (c.id === skipId) continue;
        for (const [x, y] of cellsOf(c)) set.add(x + "," + y);
    }
    return set;
}
/* every single-slide destination (multi-cell slide counts as one move) */
function legalMoves(cars) {
    const out = [];
    for (const c of cars) {
        const occ = occupied(cars, c.id);
        for (const dir of [-1, 1]) {
            for (let step = 1; step < N; step++) {
                const nx = c.x + (c.horiz ? dir * step : 0);
                const ny = c.y + (c.horiz ? 0 : dir * step);
                if (!inB(nx, c.horiz ? c.len : 1) || !inB(ny, c.horiz ? 1 : c.len)) break;
                const mx = c.horiz ? (dir > 0 ? c.x + c.len - 1 + step : c.x - step) : c.x;
                const my = c.horiz ? c.y : dir > 0 ? c.y + c.len - 1 + step : c.y - step;
                if (occ.has(mx + "," + my)) break;
                out.push({ id: c.id, x: nx, y: ny });
            }
        }
    }
    return out;
}
function applyMove(cars, id, x, y) {
    return cars.map((c) => (c.id === id ? { ...c, x, y } : c));
}
function isSolved(cars) {
    const main = cars.find((c) => c.main);
    return !!main && main.x + main.len >= N;
}
const keyOf = (cars) => cars.map((c) => c.x + "," + c.y).join(";");

/* BFS: { par, move } - par = min slides, move = first slide of an optimal line.
   Bounded nodes/depth so it never blocks the UI for long. */
function solveInfo(cars, maxNodes = 12000, maxDepth = 24) {
    const start = cars.map((c) => ({ ...c }));
    if (isSolved(start)) return { par: 0, move: null };
    const seen = new Set([keyOf(start)]);
    let frontier = [{ cars: start, first: null }];
    for (let depth = 1; depth <= maxDepth; depth++) {
        const next = [];
        for (const node of frontier) {
            for (const mv of legalMoves(node.cars)) {
                const ns = applyMove(node.cars, mv.id, mv.x, mv.y);
                const first = node.first || mv;
                if (isSolved(ns)) return { par: depth, move: first };
                const k = keyOf(ns);
                if (seen.has(k)) continue;
                seen.add(k);
                if (seen.size >= maxNodes) return { par: -1, move: null };
                next.push({ cars: ns, first });
            }
        }
        frontier = next;
        if (!frontier.length) break;
    }
    return { par: -1, move: null };
}
function blockersAhead(cars) {
    const m = cars.find((c) => c.main);
    if (!m) return 0;
    return cars.filter(
        (c) => !c.main && !c.horiz && c.x > m.x && c.y <= EXIT_ROW && c.y + c.len > EXIT_ROW
    ).length;
}
/* Random deal, guaranteed solvable: every candidate is verified by the BFS.
   Time-budgeted so mount() always paints fast (fixes the "game not showing"). */
function generate(diff = "classic") {
    const cfg = DIFFS[diff] || DIFFS.classic;
    const t0 = Date.now();
    let best = null;
    for (let attempt = 0; attempt < 60; attempt++) {
        if (attempt > 0 && Date.now() - t0 > 900) break;
        const needPar = attempt < 36 ? cfg.par : Math.max(2, cfg.par - 3);
        const cars = [{ id: 0, x: rnd(3), y: EXIT_ROW, len: 2, horiz: true, main: true }];
        const target = cfg.cars + rnd(2);
        let guard = 0;
        while (cars.length < target && guard++ < 260) {
            const horiz = Math.random() < 0.5;
            const len = Math.random() < 0.62 ? 2 : 3;
            const x = rnd(horiz ? N - len + 1 : N);
            const y = rnd(horiz ? N : N - len + 1);
            /* a horizontal car in the exit lane can never clear it -> skip early */
            if (horiz && y === EXIT_ROW) continue;
            const cand = { id: cars.length, x, y, len, horiz, main: false };
            const occ = occupied(cars, -1);
            if (cellsOf(cand).every(([cx, cy]) => !occ.has(cx + "," + cy))) cars.push(cand);
        }
        if (blockersAhead(cars) === 0) continue; // trivial deal, skip the BFS
        const info = solveInfo(cars, diff === "hard" ? 16000 : 12000, diff === "hard" ? 26 : 22);
        if (info.par >= needPar) return { cars, par: info.par };
        if (info.par >= 1 && (!best || info.par > best.par)) best = { cars, par: info.par };
    }
    if (best) return best;
    /* fallback (fixed: blocker no longer overlaps the gold car) */
    const fb = [
        { id: 0, x: 0, y: EXIT_ROW, len: 2, horiz: true, main: true },
        { id: 1, x: 2, y: 0, len: 3, horiz: false, main: false },
    ];
    return { cars: fb, par: Math.max(1, solveInfo(fb).par) };
}
function immediateWin(cars) {
    for (const m of legalMoves(cars)) {
        if (isSolved(applyMove(cars, m.id, m.x, m.y))) return m;
    }
    return null;
}
/* Bot: win now > force a zugzwang > safe squeeze (never hand over the exit). */
function botChoose(cars, reps = {}) {
    const moves = legalMoves(cars);
    if (!moves.length) return null;
    const win = immediateWin(cars);
    if (win) return win;
    const scored = moves.map((m) => ({ m, ns: applyMove(cars, m.id, m.x, m.y) }));
    const safe = scored.filter((s) => !immediateWin(s.ns));
    const pool = safe.length ? safe : scored;
    const mainBefore = cars.find((c) => c.main);
    let best = null;
    let bestScore = -Infinity;
    for (const { m, ns } of pool) {
        const replies = legalMoves(ns);
        let oppSafe = 0;
        for (const r of replies) {
            if (!immediateWin(applyMove(ns, r.id, r.x, r.y))) oppSafe++;
        }
        if (safe.length && replies.length && oppSafe === 0) return m; // every reply loses
        const main = ns.find((c) => c.main);
        let score = main.x * 1.4 - blockersAhead(ns) * 2.2 - oppSafe * 1.1 + Math.random() * 2.0;
        if (m.id === mainBefore.id && m.x < mainBefore.x) score -= 2.5;
        if ((reps[keyOf(ns)] || 0) >= 1) score -= 4;
        if (score > bestScore) {
            bestScore = score;
            best = m;
        }
    }
    return best || moves[0];
}

/* ================= mount ================= */
export function mount(root, context = {}) {
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } , category = META.category} = context;
    const online = mode === "room" && Boolean(room);
    /* connection index: 0 = host, 1 = guest. The SEAT (P1/P2) is shuffled per deal
       via state.seats, so it is resolved dynamically with mySeat(). */
    const connIndex = online && !room.isHost ? 1 : 0;
    let roomData = (room && room.room) || null;
    let state = null;
    let destroyed = false;
    const offs = [];
    const sub = (fn) => {
        const u = fn();
        if (typeof u === "function") offs.push(u);
    };

    /* ---- local UI state (never synced) ---- */
    let selected = -1;
    let hint = null;
    let drag = null;
    let helpOpen = false;
    let cheatsOpen = false;
    let paused = false;
    let dismissedDeal = 0;
    let padOn =
        (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches) ||
        (typeof innerWidth === "number" && innerWidth < 620);
    let botTimer = 0;
    let botDue = 0;
    let toastTimer = 0;
    let toastDue = 0;
    /* Pause shifts time anchors so a resumed bot/toast never jumps forward.
       All wall-clock reads in the shell go through nowMs(). */
    let clockShift = 0;
    let pauseStartedAt = 0;
    const nowMs = () => Date.now() - clockShift;
    let tossMsg = "";
    let guestName = "Player 2";
    let best = 0;
    try {
        best = Number(localStorage.getItem(META.bestKey)) || 0;
    } catch (e) { }
    /* First-run internal help; the global help dialog never opens for this id. */
    let seenHelp = true;
    try {
        seenHelp = localStorage.getItem("parkingJamHelpSeen") === "1";
    } catch (e) { }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("parkingJamHelpSeen", "1"); } catch (e) { /* blocked */ }
    }  const kitUI = createGameShell(root, {
    prefix: "pj",
    boardClass: "pj-board",
    category: context.category || META.category,
    hud: { keys: { moves: "moves", best: "best" }, },
    info: [
    { raw: "<span class=\"pj-chip gui-chip\">DEAL <b data-hud=\"deal\">—</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\">MODE <b data-hud=\"side\">—</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\">DIFF <b data-hud=\"diff\">—</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\"><span data-hud=\"moveslabel\">Moves</span>&nbsp;<b data-hud=\"moves\">0</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\">PAR&nbsp;<b data-hud=\"par\">-</b></span>" },
    { raw: "<span class=\"pj-chip pj-turn gui-chip\" data-hud=\"turnchip\"><i></i><b data-hud=\"turn\">...</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\">BEST&nbsp;<b data-hud=\"best\">-</b></span>" },
    { raw: "<span class=\"pj-chip gui-chip\" data-hud=\"status\">Loading...</span>" },
    { raw: "<span class=\"pj-flex gui-chip\"></span>" }
    ],
    controls: [
    { label: "vs Bot", attrs: "type=\"button\" data-act=\"solo\" data-val=\"0\"" },
    { label: "Solo", attrs: "type=\"button\" data-act=\"solo\" data-val=\"1\"" },
    { label: "Easy", attrs: "type=\"button\" data-act=\"diff\" data-val=\"easy\"" },
    { label: "Classic", attrs: "type=\"button\" data-act=\"diff\" data-val=\"classic\"" },
    { label: "Hard", attrs: "type=\"button\" data-act=\"diff\" data-val=\"hard\"" },
    { label: "Undo", icon: "rotateCcw", attrs: "type=\"button\" data-undo=\"\"" },
    { label: "New deal", attrs: "type=\"button\" data-new=\"\"" },
    { label: "Pad", attrs: "type=\"button\" data-pad-toggle=\"\"" }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        board.insertAdjacentHTML("beforeend", "<svg class=\"pj-svg\" viewBox=\"0 0 354 320\" data-el=\"svg\" role=\"img\" aria-label=\"Parking Jam board\" preserveAspectRatio=\"xMidYMid meet\"></svg>\r\n    <div class=\"pj-toast\" data-el=\"toast\" hidden=\"\"></div>");
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "How to play", items: ["<b>Mouse</b> - click a car, then a glowing slot. Or drag it along its lane.","<b>Keyboard</b> - <span class=\"gui-kbd\">Tab</span> pick car · <span class=\"gui-kbd\">←↑↓→</span>/<span class=\"gui-kbd\">WASD</span> slide · <span class=\"gui-kbd\">Enter</span> dash for the exit · <span class=\"gui-kbd\">1-9</span> pick car · <span class=\"gui-kbd\">G</span> hint · <span class=\"gui-kbd\">U</span> undo · <span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">R</span> restart · <span class=\"gui-kbd\">B</span> pad.","<b>Touch</b> - tap or drag cars, plus the on-screen pad under the board.","<b>Versus</b> - one slide per turn. Whoever slides the gold car out wins. A coin toss picks the starter, and seats (P1/P2) are shuffled online.","<b>Cheats</b> - hint, auto-slide, tow truck, skip turn, instant escape. Assisted wins are marked."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "hint", label: "Hintshow the best next slide" },
      { key: "cheat", value: "auto", label: "Auto-slideplay the best slide for me" },
      { key: "cheat", value: "tow", label: "Tow truckremove the selected car" },
      { key: "cheat", value: "skip", label: "Skip turnpass the move to the rival" },
      { key: "cheat", value: "escape", label: "Instant escapewin right now" },
      { key: "cheat", value: "undo", label: "Undotake back the last slide" }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    result: {
      title: "<span data-el=\"resTitle\">Escaped!</span>",
      body: "<div ></div> <div class=\"pj-stats\"><p data-el=\"resReason\"></p><p data-el=\"resStats\"></p></div> <div > <div class=\"pj-row\"> <button type=\"button\" class=\"gui-btn gui-primary\" data-act=\"new\">New deal</button> <button type=\"button\" data-act=\"retry\">Rematch</button> </div> <button type=\"button\" class=\"pj-link\" data-act=\"dismiss\">View board</button> </div>",
    }
    },
  pad: {
    build(padEl, { mk }) {
      padEl.setAttribute("data-el", "pad"); padEl.setAttribute("hidden", "");
      padEl.insertAdjacentHTML("beforeend", "<span></span><button type=\"button\" data-pad=\"up\" aria-label=\"Slide up\">▲</button><span></span>\r\n    <button type=\"button\" data-pad=\"left\" aria-label=\"Slide left\">◀</button>\r\n    <button type=\"button\" data-pad=\"cycle\" aria-label=\"Next car\">⟳</button>\r\n    <button type=\"button\" data-pad=\"right\" aria-label=\"Slide right\">▶</button>\r\n    <span></span><button type=\"button\" data-pad=\"down\" aria-label=\"Slide down\">▼</button><span></span>\r\n    <button type=\"button\" class=\"wide\" data-pad=\"exit\">Drive for the exit ⏎</button>");
    },
  },
  });

  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");
  (() => { const b = root.querySelector('[data-ov="help"] .gui-body'); if (b && !root.querySelector('[data-el="helpGoal"]')) b.insertAdjacentHTML('afterbegin', '<p data-el="helpGoal"></p>'); })();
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
  root.querySelectorAll(".gui-hud .gui-btn-label").forEach((s) => s.classList.add("pj-btn-label"));


    /* ---- refs ---- */
    const $ = (s) => root.querySelector(s);
    const board = $("[data-board]");
    const svg = $('[data-el="svg"]');
    const padWrap = $('[data-el="pad"]');
    const toastEl = $('[data-el="toast"]');
    const hudDeal = $('[data-hud="deal"]');
    const hudSide = $('[data-hud="side"]');
    const hudDiff = $('[data-hud="diff"]');
    const hudMoves = $('[data-hud="moves"]');
    const hudMovesLabel = $('[data-hud="moveslabel"]');
    const hudPar = $('[data-hud="par"]');
    const hudTurn = $('[data-hud="turn"]');
    const turnChip = $('[data-hud="turnchip"]');
    const hudBest = $('[data-hud="best"]');
    const hudStatus = $('[data-hud="status"]');
    const ov = {
        help: $('[data-ov="help"]'),
        result: $('[data-ov="result"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheat"]'),
    };
    const helpGoal = $('[data-el="helpGoal"]');
    const resTitle = $('[data-el="resTitle"]');
    const resReason = $('[data-el="resReason"]');
    const resStats = $('[data-el="resStats"]');
    const undoBtn = $("[data-undo]");
    const pauseBtn = $("[data-pause]");

    /* ---- layout ---- */
    const CELL = 50, PAD = 10, EXIT_W = 34;
    const W = PAD * 2 + N * CELL + EXIT_W, H = PAD * 2 + N * CELL;
    const HUES = ["#93c5fd", "#f9a8d4", "#86efac", "#c4b5fd", "#fdba74", "#5eead4", "#f0abfc", "#fde047", "#7dd3fc"];
    const gx = (x) => PAD + x * CELL;
    const gy = (y) => PAD + y * CELL;
    const carRect = (c) => ({
        x: gx(c.x) + 3,
        y: gy(c.y) + 3,
        w: (c.horiz ? c.len : 1) * CELL - 6,
        h: (c.horiz ? 1 : c.len) * CELL - 6,
    });

    /* ---- helpers ---- */
    const mySeat = () => (online && state ? state.seats[connIndex] : connIndex);
    const nameOf = (i) => (state && state.names[i]) || "Player " + (i + 1);
    const canMove = () => !!state && state.winner === null && state.turn === mySeat();

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.removeAttribute("hidden");
        clearTimeout(toastTimer);
        toastDue = nowMs() + 2300;
        toastTimer = setTimeout(() => {
            toastEl.setAttribute("hidden", "");
            toastDue = 0;
        }, 2300);
    }
    function saveBest() {
        if (!state || state.assisted) return;
        if (!best || state.total < best) {
            best = state.total;
            try {
                localStorage.setItem(META.bestKey, String(best));
            } catch (e) { }
        }
    }
    function pushHistory() {
        state.history.push({ cars: state.cars, turn: state.turn, moves: state.moves.slice(), total: state.total, par: state.par });
        if (state.history.length > 80) state.history.shift();
    }

    /* ---- state factory (serializable: plain JSON, no undefined) ---- */
    function makeState(diff, solo, prev = null, reuse = false) {
        const deal = reuse && prev ? { cars: prev.initialCars.map((c) => ({ ...c })), par: prev.par } : generate(diff);
        const seats = online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0, 1]; // random seat shuffle online
        const first = solo ? 0 : rnd(2); // random starter
        const names = online ? ["Player 1", "Player 2"] : [playerName || "You", "Bot"];
        if (online) {
            names[seats[0]] = playerName || "Player 1";
            names[seats[1]] = guestName;
        }
        return {
            v: 1,
            dealNo: prev ? prev.dealNo + 1 : 1,
            difficulty: diff,
            solo: online ? false : !!solo,
            cars: deal.cars,
            initialCars: deal.cars.map((c) => ({ ...c })),
            par: deal.par,
            seats,
            first,
            turn: first,
            names,
            moves: [0, 0],
            total: 0,
            winner: null, // null | seat 0 | seat 1 | "draw" | "stuck" (solo)
            reason: null, // "exit" | "gridlock" | "repetition" | "movecap"
            assisted: false,
            reps: {},
            history: [],
            last: null,
        };
    }
    function afterDeal() {
        selected = -1;
        hint = null;
        drag = null;
        dismissedDeal = 0;
        const s = state;
        tossMsg = s.solo
            ? "New deal - par " + s.par
            : online
                ? "Seats shuffled: you are " + nameOf(mySeat()) + " (P" + (mySeat() + 1) + "). " + nameOf(s.first) + " starts."
                : s.first === 0
                    ? "Coin toss - you start!"
                    : "Coin toss - Bot starts.";
        if (!helpOpen) toast(tossMsg);
    }

    /* ---- rendering ---- */
    function renderBoard() {
        const s = state;
        const cars = s ? s.cars : [];
        let html = '<rect x="' + gx(N) + '" y="' + gy(EXIT_ROW) + '" width="' + EXIT_W + '" height="' + CELL + '" fill="#f59e0b" opacity=".08"/>';
        html += '<g class="pj-grid">';
        for (let i = 1; i < N; i++) {
            html += '<line x1="' + gx(i) + '" y1="' + PAD + '" x2="' + gx(i) + '" y2="' + (H - PAD) + '"/>';
            html += '<line x1="' + PAD + '" y1="' + gy(i) + '" x2="' + gx(N) + '" y2="' + gy(i) + '"/>';
        }
        html += "</g>";
        const ex1 = gy(EXIT_ROW), ex2 = gy(EXIT_ROW + 1), mid = (ex1 + ex2) / 2;
        html += '<path class="pj-wall" d="M' + PAD + " " + PAD + " H" + gx(N) + " V" + ex1 + " H" + (W - PAD) + " M" + (W - PAD) + " " + ex2 + " V" + (H - PAD) + " H" + PAD + " V" + PAD + '"/>';
        html += '<path class="pj-exit" d="M' + (gx(N) + 8) + " " + mid + ' h16 m0 0 l-7 -7 m7 7 l-7 7" fill="none" stroke="#f59e0b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
        if (s && selected >= 0 && canMove()) {
            const list = legalMoves(cars).filter((m) => m.id === selected);
            list.forEach((mv, i) => {
                const c = cars.find((cc) => cc.id === mv.id);
                if (!c) return;
                const r = carRect({ ...c, x: mv.x, y: mv.y });
                html += '<rect class="pj-move" data-mv="' + i + '" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9"/>';
            });
        }
        if (s && hint && canMove()) {
            const c = cars.find((cc) => cc.id === hint.id);
            if (c) {
                const r = carRect({ ...c, x: hint.x, y: hint.y });
                html += '<rect class="pj-move pj-hint" data-hint="1" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9"/>';
            }
        }
        for (const c of cars) {
            const r = carRect(c);
            const fill = c.main ? "#fbbf24" : HUES[c.id % HUES.length];
            const stroke = c.main ? "#b45309" : "rgba(28,25,23,.28)";
            const escaped = !!s && s.winner !== null && s.reason === "exit" && c.main;
            const dim = !!s && s.winner !== null && !c.main;
            const wx = c.horiz ? r.x + r.w * 0.6 : r.x + 5;
            const wy = c.horiz ? r.y + 5 : r.y + r.h * 0.6;
            const ww = c.horiz ? r.w * 0.26 : r.w - 10;
            const wh = c.horiz ? r.h - 10 : r.h * 0.26;
            html +=
                '<g class="pj-car' + (c.id === selected ? " sel" : "") + (escaped ? " pj-escape" : "") + '" data-car="' + c.id + '"' + (dim ? ' opacity=".55"' : "") + ">" +
                '<rect class="pj-body" x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '" rx="9" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"/>' +
                '<rect x="' + wx + '" y="' + wy + '" width="' + ww + '" height="' + wh + '" rx="3" fill="rgba(15,23,42,.20)" pointer-events="none"/>' +
                '<text x="' + (r.x + 7) + '" y="' + (r.y + 14) + '" font-size="10" font-weight="600" fill="rgba(28,25,23,.40)" pointer-events="none">' + (c.id + 1) + "</text></g>";
        }
        svg.innerHTML = html;
    }
    function updateHud() {
        const s = state;
        hudMovesLabel.textContent = s && !s.solo ? "You : " + (online ? "Rival" : "Bot") : "Moves";
        hudMoves.textContent = s ? (s.solo ? String(s.total) : s.moves[mySeat()] + " : " + s.moves[1 - mySeat()]) : "0";
        hudPar.textContent = s && s.par > 0 ? String(s.par) : "-";
        let turnTxt = "Ready", cls = "";
        if (!s) turnTxt = online ? "Waiting for host..." : "Ready";
        else if (s.winner !== null)
            turnTxt = s.winner === "draw" ? "Draw" : s.winner === "stuck" ? "Gridlocked" : s.solo ? "Solved" : s.winner === mySeat() ? "You won" : nameOf(s.winner) + " won";
        else if (s.solo) { turnTxt = "Your move"; cls = "me"; }
        else if (s.turn === mySeat()) { turnTxt = "Your turn (P" + (mySeat() + 1) + ")"; cls = "me"; }
        else { turnTxt = online ? nameOf(s.turn) + " to move" : "Bot thinking..."; cls = "them"; }
        hudTurn.textContent = turnTxt;
        turnChip.className = "pj-chip pj-turn" + (cls ? " " + cls : "");
        hudDeal.textContent = s ? String(s.dealNo) : "—";
        hudSide.textContent = online ? "Online" : s && s.solo ? "Solo" : "vs Bot";
        hudDiff.textContent = (DIFFS[s && s.difficulty] || DIFFS.classic).label;
        hudBest.textContent = best ? String(best) : "-";
        hudStatus.textContent = !s
            ? "Loading..."
            : paused ? "Paused" : (DIFFS[s.difficulty] || DIFFS.classic).label + (s.assisted ? " · assisted" : "");
        root.querySelectorAll('[data-act="solo"]').forEach((b) => b.classList.toggle("on", !!s && String(s.solo ? 1 : 0) === b.dataset.val));
        root.querySelectorAll('[data-act="diff"]').forEach((b) => b.classList.toggle("on", !!s && s.difficulty === b.dataset.val));
        undoBtn.disabled = !s || paused || !s.history.length || s.winner !== null;
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".pj-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatsOpen);
    }
    function updateOverlays() {
        const s = state;
        helpGoal.textContent = !s
            ? "Loading deal..."
            : s.solo
                ? "Solo: free the gold car in as few slides as possible - match or beat par."
                : "Versus: players alternate one slide each. Whoever slides the gold car out through the gap wins.";
        const skipBtn = ov.cheat.querySelector('[data-cheat="skip"]');
        if (skipBtn) skipBtn.hidden = !s || s.solo;
        const resultOpen = !!s && s.winner !== null && dismissedDeal !== s.dealNo;
        if (resultOpen) {
            const w = s.winner;
            let title = "Escaped!", reason = "", cls = "win";
            if (s.solo) {
                if (w === "stuck") { title = "Gridlocked"; reason = "No car can slide. Retry this deal or shuffle a new lot."; cls = "lose"; }
                else reason = s.total <= s.par ? "At or under par - sharp shuffling." : "Par was " + s.par + ". Try to shave it down.";
            } else if (w === "draw") {
                title = "Draw"; cls = "";
                reason = s.reason === "gridlock" ? "The lot gridlocked - nobody can move." : s.reason === "repetition" ? "The same position appeared three times." : "The " + MOVE_CAP + "-slide limit was reached.";
            } else {
                const youWin = w === mySeat();
                title = youWin ? "You win!" : online ? nameOf(w) + " wins" : "Bot wins";
                cls = youWin ? "win" : "lose";
                reason = nameOf(w) + " landed the escape slide" + (s.assisted ? " (assisted)" : "") + ".";
            }
            resTitle.textContent = title;
            resTitle.className = "pj-res-title" + (cls ? " " + cls : "");
            resReason.textContent = reason;
            resStats.textContent = s.solo
                ? "Moves " + s.total + " - Par " + (s.par > 0 ? s.par : "-") + " - Best " + (best || "-") + (s.assisted ? " - assisted" : "")
                : nameOf(0) + " " + s.moves[0] + " : " + s.moves[1] + " " + nameOf(1) + (s.assisted ? " - assisted" : "");
        }
        /* overlays suppress each other; help always wins */
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || cheatsOpen || helpOpen;
        ov.result.hidden = !resultOpen || cheatsOpen || helpOpen || paused;
    }
    function updatePad() {
        padWrap.hidden = !padOn;
        padWrap.querySelectorAll("button").forEach((b) => {
            b.disabled = b.dataset.pad === "cycle" ? !state : !canMove();
        });
    }
    function render() {
        renderBoard();
        updateHud();
        updateOverlays();
        updatePad();
    }

    /* ---- shell overlays + pause (local UI only) ---- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function setPaused(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        if (next) {
            pauseStartedAt = Date.now();
            paused = true;
            clearTimeout(botTimer); botTimer = 0;
            clearTimeout(toastTimer); toastTimer = 0;
            toastEl.setAttribute("hidden", "");
            toastDue = 0;
        } else {
            /* Shift every wall-clock anchor by the frozen interval so the bot
               and toast resume with their remaining time, never a jump. */
            clockShift += Date.now() - pauseStartedAt;
            pauseStartedAt = 0;
            paused = false;
            const t = nowMs();
            if (toastDue && t < toastDue) {
                toastTimer = setTimeout(() => {
                    toastEl.setAttribute("hidden", "");
                    toastDue = 0;
                }, toastDue - t);
            } else {
                toastDue = 0;
                toastEl.setAttribute("hidden", "");
            }
            if (botDue && t < botDue) {
                botTimer = setTimeout(botPlay, botDue - t);
            } else {
                botDue = 0;
                scheduleBot();
            }
        }
        render();
    }

    /* ---- canonical mutations (host / local only) ---- */
    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        const s = state;
        const t = action.type;
        if (t === "hello") {
            if (online && typeof action.name === "string" && action.name.trim()) {
                guestName = action.name.trim().slice(0, 18);
                s.names[actor] = guestName;
                publish();
            }
            return;
        }
        if (t === "new" || t === "retry" || t === "difficulty" || t === "solo") {
            if (t === "difficulty") {
                if (!DIFFS[action.value]) return;
                state = makeState(action.value, s.solo, s, false);
            } else if (t === "solo") {
                if (online) return;
                state = makeState(s.difficulty, !!action.value, s, false);
            } else if (t === "retry") {
                state = makeState(s.difficulty, s.solo, s, true);
            } else {
                state = makeState(s.difficulty, s.solo, s, false);
            }
            afterDeal();
            publish();
            return;
        }
        if (s.winner !== null) return;
        if (t === "undo") {
            if (!s.history.length) return;
            const k = keyOf(s.cars);
            if (s.reps[k]) s.reps[k]--;
            const snap = s.history.pop();
            s.cars = snap.cars;
            s.turn = snap.turn;
            s.moves = snap.moves;
            s.total = snap.total;
            s.par = snap.par;
            s.last = null;
            selected = -1;
            hint = null;
            publish();
            return;
        }
        if (actor !== s.turn) return; // everything below needs the move
        if (t === "cheat") {
            if (action.kind === "tow") {
                const c = s.cars.find((cc) => cc.id === action.id);
                if (!c || c.main) return;
                pushHistory();
                s.cars = s.cars.filter((cc) => cc.id !== action.id);
                s.assisted = true;
                const info = solveInfo(s.cars, 9000, 22);
                s.par = info.par > 0 ? info.par : 0;
                selected = -1;
                hint = null;
                publish();
            } else if (action.kind === "skip") {
                if (s.solo) return;
                s.turn = 1 - s.turn;
                s.assisted = true;
                hint = null;
                publish();
            } else if (action.kind === "escape") {
                const m = s.cars.find((c) => c.main);
                if (!m) return;
                s.cars = applyMove(s.cars, m.id, N - m.len, m.y);
                s.moves[actor]++;
                s.total++;
                s.winner = actor;
                s.reason = "exit";
                s.assisted = true;
                if (s.solo) saveBest();
                publish();
            }
            return;
        }
        if (t === "slide") {
            if (!legalMoves(s.cars).some((m) => m.id === action.id && m.x === action.x && m.y === action.y)) return;
            pushHistory();
            s.cars = applyMove(s.cars, action.id, action.x, action.y);
            s.moves[actor]++;
            s.total++;
            s.last = { id: action.id, x: action.x, y: action.y, by: actor };
            if (action.assisted) s.assisted = true;
            const k = keyOf(s.cars);
            s.reps[k] = (s.reps[k] || 0) + 1;
            if (isSolved(s.cars)) {
                s.winner = actor;
                s.reason = "exit";
                if (s.solo) saveBest();
            } else if (!legalMoves(s.cars).length) {
                s.winner = s.solo ? "stuck" : "draw";
                s.reason = "gridlock";
            } else if (!s.solo && s.reps[k] >= 3) {
                s.winner = "draw";
                s.reason = "repetition";
            } else if (!s.solo && s.total >= MOVE_CAP) {
                s.winner = "draw";
                s.reason = "movecap";
            } else if (!s.solo) {
                s.turn = 1 - s.turn;
            }
            selected = -1;
            hint = null;
            publish();
        }
    }
    function submitAction(action) {
        if (paused || destroyed) return;
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        scheduleBot();
    }

    /* ---- local bot (AI mode) ---- */
    function scheduleBot() {
        clearTimeout(botTimer);
        botDue = 0;
        if (!paused && !online && state && !state.solo && state.winner === null && state.turn === 1) {
            const delay = 700 + Math.random() * 600;
            botDue = nowMs() + delay;
            botTimer = setTimeout(botPlay, delay);
        }
    }
    function botPlay() {
        botDue = 0;
        if (destroyed || paused || !state || state.solo || state.winner !== null || state.turn !== 1) return;
        const mv = botChoose(state.cars, state.reps);
        if (mv) applyAction({ type: "slide", id: mv.id, x: mv.x, y: mv.y }, 1);
    }

    /* ---- player intents ---- */
    function submitSlide(id, x, y, assisted = false) {
        if (paused || !state || state.winner !== null) return;
        if (!canMove()) {
            toast("Wait - " + nameOf(state.turn) + " is moving");
            render();
            return;
        }
        const ok = legalMoves(state.cars).some((m) => m.id === id && m.x === x && m.y === y);
        if (!ok) {
            toast("That slide is blocked");
            render();
            return;
        }
        selected = -1;
        hint = null;
        const act = { type: "slide", id, x, y };
        if (assisted) act.assisted = true;
        submitAction(act);
        render();
    }
    function slideDir(dx, dy) {
        if (paused || !state || state.winner !== null) return;
        if (selected < 0) {
            const m = state.cars.find((c) => c.main);
            selected = m ? m.id : state.cars.length ? state.cars[0].id : -1;
        }
        const c = state.cars.find((cc) => cc.id === selected);
        if (!c) return;
        if (c.horiz ? dy !== 0 : dx !== 0) {
            toast("Cars only slide along their own length");
            render();
            return;
        }
        submitSlide(c.id, c.x + dx, c.y + dy);
    }
    function escapeAttempt() {
        if (paused || !state || state.winner !== null) return;
        const m = state.cars.find((c) => c.main);
        if (!m) return;
        selected = m.id;
        const xs = legalMoves(state.cars).filter((mv) => mv.id === m.id && mv.x > m.x).map((mv) => mv.x);
        if (!xs.length) {
            toast("The exit lane is blocked");
            render();
            return;
        }
        submitSlide(m.id, Math.max.apply(null, xs), m.y);
    }
    function cycleSel(dir) {
        if (paused || !state || !state.cars.length) return;
        const ids = state.cars.map((c) => c.id).sort((a, b) => a - b);
        const i = ids.indexOf(selected);
        selected = i < 0 ? (dir > 0 ? ids[0] : ids[ids.length - 1]) : ids[(i + dir + ids.length) % ids.length];
        hint = null;
        render();
    }
    function doCheat(kind) {
        if (paused || !state) return;
        if (kind === "hint") {
            const info = solveInfo(state.cars, 12000, 24);
            if (info.move) {
                hint = info.move;
                selected = hint.id;
                render();
                toast("Hint: slide to the pulsing slot");
            } else toast("No hint found within the search limit");
            return;
        }
        if (kind === "undo") { submitAction({ type: "undo" }); return; }
        if (!canMove()) { toast("Wait - " + nameOf(state.turn) + " is moving"); return; }
        if (kind === "auto") {
            const info = solveInfo(state.cars, 12000, 24);
            if (info.move) submitSlide(info.move.id, info.move.x, info.move.y, true);
            else toast("No auto move found");
        } else if (kind === "tow") {
            const c = state.cars.find((cc) => cc.id === selected);
            if (!c || c.main) { toast("Select a blocking car first"); return; }
            submitAction({ type: "cheat", kind: "tow", id: c.id });
        } else if (kind === "skip") {
            submitAction({ type: "cheat", kind: "skip" });
        } else if (kind === "escape") {
            submitAction({ type: "cheat", kind: "escape" });
        }
    }
    function padAction(k) {
        if (paused) return;
        if (k === "cycle") cycleSel(1);
        else if (k === "exit") escapeAttempt();
        else if (k === "left") slideDir(-1, 0);
        else if (k === "right") slideDir(1, 0);
        else if (k === "up") slideDir(0, -1);
        else if (k === "down") slideDir(0, 1);
    }
    function startGame() {
        helpOpen = false;
        render();
        if (board.focus) board.focus({ preventScroll: true });
        if (tossMsg) toast(tossMsg);
    }

    /* ---- events: click (buttons / pad / cheats) ---- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { setPaused(); return; }
        if (t.closest("[data-resume]")) { if (paused) setPaused(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-restart]")) { if (paused) setPaused(false); submitAction({ type: "retry" }); return; }
        if (t.closest("[data-new]")) { if (paused) setPaused(false); submitAction({ type: "new" }); return; }
        if (t.closest("[data-undo]")) { submitAction({ type: "undo" }); return; }
        if (t.closest("[data-pad-toggle]")) { padOn = !padOn; render(); return; }
        const padBtn = t.closest("[data-pad]");
        if (padBtn) { padAction(padBtn.dataset.pad); return; }
        const cheatBtn = t.closest("[data-cheat]");
        if (cheatBtn) { doCheat(cheatBtn.dataset.cheat); return; }
        const btn = t.closest("[data-act]");
        if (!btn) return;
        const a = btn.dataset.act;
        if (a === "start") startGame();
        else if (a === "dismiss") { dismissedDeal = state ? state.dealNo : 0; render(); }
        else if (a === "retry") { if (paused) setPaused(false); submitAction({ type: "retry" }); }
        else if (a === "new") { if (paused) setPaused(false); submitAction({ type: "new" }); }
        else if (a === "solo") submitAction({ type: "solo", value: btn.dataset.val === "1" });
        else if (a === "diff") submitAction({ type: "difficulty", value: btn.dataset.val });
    }

    /* ---- events: keyboard (desktop) ---- */
    function onKey(e) {
        if (destroyed) return;
        const k = e.key;
        const code = e.code || "";
        /* Priority: help → cheats → pause/Escape → game actions. */
        if (code === "KeyH" || code === "KeyT" || k === "?") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Enter" || k === " ") startGame();
            else if (k === "Escape" || code === "KeyP" || code === "KeyC") toggleHelp(false);
            else if (code === "KeyR") { toggleHelp(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (code === "KeyC") { toggleCheats(); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape" || k === "Enter" || k === " " || code === "KeyP") toggleCheats(false);
            else if (code === "KeyR") { toggleCheats(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (code === "KeyP" || k === "Escape") { setPaused(); e.preventDefault(); return; }
        if (paused) {
            if (k === "Enter" || k === " ") setPaused(false);
            else if (code === "KeyR") { setPaused(false); submitAction({ type: "retry" }); }
            else return;
            e.preventDefault();
            return;
        }
        if (e.target && e.target.tagName === "BUTTON" && (k === "Enter" || k === " ")) return;
        if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "Z")) { submitAction({ type: "undo" }); e.preventDefault(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (k) {
            case "ArrowLeft": case "a": case "A": slideDir(-1, 0); break;
            case "ArrowRight": case "d": case "D": slideDir(1, 0); break;
            case "ArrowUp": case "w": case "W": slideDir(0, -1); break;
            case "ArrowDown": case "s": case "S": slideDir(0, 1); break;
            case "Tab": cycleSel(e.shiftKey ? -1 : 1); break;
            case "Enter": case " ": escapeAttempt(); break;
            case "g": case "G": doCheat("hint"); break;
            case "u": case "U": submitAction({ type: "undo" }); break;
            case "r": case "R": submitAction({ type: "retry" }); break;
            case "n": case "N": submitAction({ type: "new" }); break;
            case "b": case "B": padOn = !padOn; render(); break;
            default:
                if (k.length === 1 && k >= "1" && k <= "9") {
                    const id = Number(k) - 1;
                    if (state && state.cars.some((c) => c.id === id)) { selected = id; hint = null; render(); }
                } else return;
        }
        e.preventDefault();
    }

    /* ---- events: pointer (mouse click + drag, touch tap + drag) ---- */
    function onDown(e) {
        if (paused || !state || destroyed) return;
        if (board.focus) board.focus({ preventScroll: true });
        const t = e.target;
        const mvEl = t.closest ? t.closest("[data-mv]") : null;
        if (mvEl) {
            const i = Number(mvEl.dataset.mv);
            const list = selected >= 0 ? legalMoves(state.cars).filter((m) => m.id === selected) : [];
            const mv = list[i];
            if (mv) submitSlide(mv.id, mv.x, mv.y);
            e.preventDefault();
            return;
        }
        if (t.closest && t.closest("[data-hint]")) {
            if (hint) submitSlide(hint.id, hint.x, hint.y);
            e.preventDefault();
            return;
        }
        const carEl = t.closest ? t.closest("[data-car]") : null;
        if (!carEl) {
            if (selected >= 0) { selected = -1; hint = null; render(); }
            return;
        }
        const id = Number(carEl.dataset.car);
        const wasSel = selected === id;
        selected = id;
        hint = null;
        render();
        const c = state.cars.find((cc) => cc.id === id);
        if (!c) return;
        const offs = legalMoves(state.cars).filter((m) => m.id === id).map((m) => (c.horiz ? m.x - c.x : m.y - c.y));
        drag = {
            id, wasSel,
            x0: e.clientX, y0: e.clientY,
            moved: false,
            locked: !canMove(),
            horiz: c.horiz,
            min: Math.min.apply(null, [0].concat(offs)),
            max: Math.max.apply(null, [0].concat(offs)),
            cells: 0,
        };
        try { svg.setPointerCapture(e.pointerId); } catch (err) { }
        e.preventDefault();
    }
    function onPtrMove(e) {
        if (!drag || drag.locked) return;
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        /* The SVG keeps its viewBox ratio inside the flexible board, so map
           client pixels through the uniform (letterboxed) scale. */
        const unit = Math.min(rect.width / W, rect.height / H);
        const dClient = drag.horiz ? e.clientX - drag.x0 : e.clientY - drag.y0;
        if (Math.abs(dClient) > 5) drag.moved = true;
        let d = dClient / unit;
        d = Math.max(drag.min * CELL, Math.min(drag.max * CELL, d));
        drag.cells = Math.round(d / CELL);
        const g = svg.querySelector('g[data-car="' + drag.id + '"]');
        if (g) g.setAttribute("transform", drag.horiz ? "translate(" + d + ",0)" : "translate(0," + d + ")");
    }
    function onPtrUp(e) {
        if (!drag) return;
        const d = drag;
        drag = null;
        try { svg.releasePointerCapture(e.pointerId); } catch (err) { }
        const c = state ? state.cars.find((cc) => cc.id === d.id) : null;
        if (d.moved && c && d.cells !== 0) {
            submitSlide(d.id, c.x + (d.horiz ? d.cells : 0), c.y + (d.horiz ? 0 : d.cells));
        } else if (!d.moved && d.wasSel) {
            selected = -1;
            render();
        } else render();
    }
    function onPtrCancel() {
        drag = null;
        render();
    }

    /* ---- wiring ---- */
    root.addEventListener("click", handleClick);
    root.addEventListener("keydown", onKey);
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onPtrMove);
    svg.addEventListener("pointerup", onPtrUp);
    svg.addEventListener("pointercancel", onPtrCancel);

    if (online) {
        sub(() => room.onRoom((nextRoom) => { if (destroyed) return; roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = makeState("classic", false);
            afterDeal();
            publish();
            sub(() => room.onAction((action) => { if (!destroyed && state) applyAction(action, state.seats[1]); }));
        } else {
            sub(() => room.onState((nextState) => { if (destroyed) return; state = nextState; selected = -1; hint = null; render(); }));
            room.sendAction({ type: "hello", name: playerName }).catch(console.warn);
            render();
        }
    } else {
        state = makeState("classic", false);
        afterDeal();
        publish();
    }
    if (board.focus) board.focus({ preventScroll: true });

    return {
        destroy() {
            destroyed = true;
            clearTimeout(botTimer);
            clearTimeout(toastTimer);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("keydown", onKey);
            svg.removeEventListener("pointerdown", onDown);
            svg.removeEventListener("pointermove", onPtrMove);
            svg.removeEventListener("pointerup", onPtrUp);
            svg.removeEventListener("pointercancel", onPtrCancel);
            offs.forEach((u) => { try { u(); } catch (e) { } });
        },
    };
}

/* exposed for unit tests (ignored by the manifest builder) */
export const _test = { N, EXIT_ROW, MOVE_CAP, DIFFS, cellsOf, occupied, legalMoves, applyMove, isSolved, keyOf, solveInfo, generate, botChoose, immediateWin };