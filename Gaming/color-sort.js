/*
 * color-sort.js — Color Sort (template ES-module)
 * Konversi dari MGP_REGISTER ke META + mount().
 * Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- color-sort (.cs-) ---- */
.cs-panel{position:relative}
.cs{--cs-accent:#6366f1;--cs-line:rgba(148,163,184,.4)}
.cs :where(svg,canvas,img){max-width:100%;height:auto}
.cs .cs-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.cs.game-fill>.cs-panel[data-board]{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto}
.cs .cs-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center}
.cs .cs-svg{display:block;width:100%;max-width:600px;height:auto;max-height:100%}
.cs .cs-tube{fill:rgba(148,163,184,.08);stroke:rgba(148,163,184,.55);stroke-width:2;cursor:pointer;transition:stroke .15s}
.cs .cs-tube:hover{stroke:rgba(148,163,184,.95)}
.cs .cs-tube.last{stroke:rgba(99,102,241,.5)}
.cs .cs-tube.done{stroke:#34d399}
.cs .cs-tube.cur{stroke:var(--cs-accent);stroke-dasharray:4 3}
.cs .cs-tube.sel{stroke:var(--cs-accent);stroke-width:2.5;stroke-dasharray:none}
.cs .cs-tube.hint{stroke:#f59e0b;animation:csPulse 1s ease infinite}
.cs .cs-tube.bad{stroke:#f87171;animation:csShake .3s}
.cs .cs-check{fill:#34d399;font:700 13px/1 ui-monospace,monospace;text-anchor:middle}
@keyframes csShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
@keyframes csPulse{0%,100%{stroke-opacity:1}50%{stroke-opacity:.35}}
.cs .gui-pad{justify-content:center;gap:10px}
.cs .cs-padbtn{display:grid;place-items:center;min-width:56px;min-height:48px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);color:var(--gui-ink);touch-action:manipulation;cursor:pointer}
.cs .cs-padbtn:disabled{opacity:.45;cursor:not-allowed}
`;


export const META = {
    id: "color-sort", // harus sama dengan nama file (tanpa .js)
    name: "Color Sort",
    category: "puzzle",
    catLabel: "Puzzle",
    desc: "Minimal solo ball-sort puzzle — every deal is solvable.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 8v26a6 6 0 0 0 12 0V8"/><path d="M8 14h16"/><circle cx="16" cy="26" r="3.2"/><path d="M32 8v26a6 6 0 0 0 12 0V8"/><path d="M30 14h16"/><circle cx="38" cy="30" r="3.2"/></svg>',
    bg: ["#e0e7ff", "#a5b4fc"],
};

/* ================= aturan murni (tanpa DOM) ================= */
const COLORS_N = 5, CAP = 4, EMPTIES = 2, MAX_TUBES = 9;

const top = (t) => t[t.length - 1];
const tubeDone = (t) => t.length === CAP && t.every((v) => v === t[0]);
const isSolved = (ts) => ts.every((t) => t.length === 0 || tubeDone(t));

function canMove(ts, s, d) {
    if (s === d) return false;
    const src = ts[s], dst = ts[d];
    // tube yang sudah lengkap dikunci (aman: 4 bola/color = posisi final di semua solusi)
    if (!src.length || tubeDone(src) || dst.length >= CAP) return false;
    return dst.length === 0 || top(dst) === top(src);
}
function applyMove(ts, s, d) {
    const n = ts.map((t) => t.slice());
    n[d].push(n[s].pop());
    return n;
}
function hasLegalMove(ts) {
    for (let s = 0; s < ts.length; s++)
        for (let d = 0; d < ts.length; d++)
            if (canMove(ts, s, d)) return true;
    return false;
}
// key kanonik: urutan tube tidak penting -> dedup simetri, solver jauh lebih cepat
const keyOf = (ts) => ts.map((t) => t.join(",")).sort().join("|");

/* DFS solver dengan move-ordering; return array [s,d] atau null */
function solve(ts, maxStates = 120000, maxDepth = 160) {
    if (isSolved(ts)) return [];
    const seen = new Set([keyOf(ts)]);
    const path = [];
    let budget = maxStates;
    function dfs(st, depth) {
        if (depth >= maxDepth || budget <= 0) return false;
        const moves = [];
        for (let s = 0; s < st.length; s++) {
            const src = st[s];
            if (!src.length || tubeDone(src)) continue;
            const uniform = src.every((v) => v === src[0]);
            for (let d = 0; d < st.length; d++) {
                if (!canMove(st, s, d)) continue;
                const dst = st[d];
                if (!dst.length && uniform) continue; // pindah run seragam ke tube kosong = sia-sia
                let sc = 0;
                if (dst.length) {
                    if (dst.length === CAP - 1 && dst.every((v) => v === top(src))) sc += 1000;
                    sc += 50 + dst.length * 5;
                } else {
                    sc += src.length > 1 && src[src.length - 2] !== top(src) ? 20 : 2;
                }
                if (src.length === 1) sc += 15;
                moves.push([sc, s, d]);
            }
        }
        moves.sort((a, b) => b[0] - a[0]);
        for (const [, s, d] of moves) {
            const nx = applyMove(st, s, d);
            const k = keyOf(nx);
            if (seen.has(k)) continue;
            seen.add(k);
            budget--;
            path.push([s, d]);
            if (isSolved(nx)) return true;
            if (dfs(nx, depth + 1)) return true;
            path.pop();
        }
        return false;
    }
    return dfs(ts.map((t) => t.slice()), 0) ? path.slice() : null;
}

/* Generator: hanya deal yang LOLOS verifikasi solver yang dipakai */
function generate() {
    for (let attempt = 0; attempt < 300; attempt++) {
        const pool = [];
        for (let c = 0; c < COLORS_N; c++) for (let k = 0; k < CAP; k++) pool.push(c);
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const ts = [];
        for (let t = 0; t < COLORS_N; t++) ts.push(pool.slice(t * CAP, t * CAP + CAP));
        for (let t = 0; t < EMPTIES; t++) ts.push([]);
        if (ts.some(tubeDone)) continue; // hindari tube selesai di awal (poin duel selalu ganjil)
        if (solve(ts)) return ts;
    }
    // fallback yang trivially solvable (prakmustahil terpakai)
    const fb = [];
    for (let t = 0; t < COLORS_N; t++) fb.push([t, t, t, t]);
    fb.push([], []);
    return applyMove(applyMove(fb, 0, COLORS_N), 1, COLORS_N + 1);
}

/* ================= mount ================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"color-sort"), GAME_CSS);
    const { onExit = () => { } } = context;
    let state = null;

    let selected = -1, cursor = -1, bad = -1, hint = null, showCheat = false;
    let helpOpen = true, paused = false; /* "How to play" muncul lebih dulu setiap kali masuk game */
    let destroyed = false;
    let autoTimer = null, hintTimer = null, badTimer = null;
    const pending = new Set(); // timer yang ikut dibekukan saat pause
    let pauseAt = 0;

    const HUES = ["#f87171", "#60a5fa", "#fbbf24", "#a78bfa", "#2dd4bf"];
    const TW = 34, TH = 132, GAP = 14, X0 = 13, Y0 = 36, BR = 12.5;
    const tubeX = (i) => X0 + i * (TW + GAP);
    const ballY = (j) => Y0 + TH - 16 - j * 27;

    const kitUI = createGameShell(root, {
    prefix: "cs",
    boardClass: "cs-panel",
    category: context.category || META.category,
    hud: { hiddenChips: ["level", "score", "best", "time"] },
    info: [
    { raw: `<span class="cs-chip gui-chip"><i class="cs-dot" style="background:var(--cs-accent)"></i><b data-hud="status">Ready</b></span>` },
    { raw: `<span class="cs-chip gui-chip">SORTED <b data-hud="sorted">0</b>/${COLORS_N}</span>` },
    { raw: '<span class="cs-chip gui-chip" data-hud="deal">DEAL #1</span>' }
    ],
    controls: [
    { label: "Undo", icon: "rotateCcw", attrs: 'type="button" data-undo=""' },
    { label: "New deal", attrs: 'type="button" data-new=""' }
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "cs-board" }, board);
        mk("svg", { class: "cs-svg", "data-svg": "", "aria-label": "Color Sort board" }, wrap);
      },
    },
    pad: {
      build(padEl, { mk }) {
        const keys = [
          ["left", "arrowLeft", "Previous tube"],
          ["act", "circleDot", "Pick or drop ball"],
          ["right", "arrowRight", "Next tube"],
          ["undo", "rotateCcw", "Undo"]
        ];
        for (const [pad, icon, label] of keys) {
          const btn = mk("button", { type: "button", class: "cs-padbtn", "data-pad": pad, "aria-label": label }, padEl);
          btn.innerHTML = iconSVG(icon, { size: 18 });
        }
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
      { title: "Desktop", items: ["<span class=\"gui-kbd\">1</span>–<span class=\"gui-kbd\">9</span> atau klik tabung untuk memilih &amp; menjatuhkan bola.","<span class=\"gui-kbd\">←</span> <span class=\"gui-kbd\">→</span> pilih tabung, <span class=\"gui-kbd\">Enter</span> / <span class=\"gui-kbd\">Space</span> aksi.","<span class=\"gui-kbd\">U</span> undo · <span class=\"gui-kbd\">N</span> deal baru · <span class=\"gui-kbd\">R</span> restart deal.","<span class=\"gui-kbd\">H</span> bantuan · <span class=\"gui-kbd\">C</span> cheats · <span class=\"gui-kbd\">P</span> pause."], paragraphs: [] },
      { title: "Mobile", items: ["Tap tabung untuk mengambil bola, tap tabung tujuan untuk menjatuhkannya.","Gunakan tombol panah, pilih, dan undo di bawah papan untuk navigasi &amp; aksi."], paragraphs: [] },
      { title: "Rules", items: ["Pindahkan satu bola ke tabung yang kosong atau bertumpuk dengan warna sama.","Tabung penuh dengan empat bola warna sama terkunci dan dihitung selesai.","Selesaikan kelima warna untuk menang — main sendiri, tanpa lawan.","Setiap deal dijamin bisa diselesaikan. Undo &amp; cheats tersedia saat bermain."], paragraphs: [] }
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
      { key: "cheat", value: "hint", label: "Hint — highlight best move" },
      { key: "cheat", value: "step", label: "Auto-step — play best move" },
      { key: "cheat", value: "solve", label: "Auto-solve", attrs: "data-solvelabel" },
      { key: "cheat", value: "tube", label: '+1 empty tube (max ' + MAX_TUBES + ')' }
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
    result: {
      title: "<span data-endtitle></span>",
      body: "<div class=\"cs-body\"><p data-endsub=\"\"></p></div><div data-endbtns=\"\"></div>",
    }
    },
  });

    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) kitUI.app.classList.add("touch");

    const $ = (s) => root.querySelector(s);
    const svgEl = $('[data-svg]');
    const ov = {
        cheat: $('[data-ov="cheat"]'), pause: $('[data-ov="pause"]'),
        result: $('[data-ov="result"]'), help: $('[data-ov="help"]'),
    };
    const hud = {
        status: $('[data-hud="status"]'), sorted: $('[data-hud="sorted"]'),
        moves: $('[data-hud="moves"]'), deal: $('[data-hud="deal"]'),
    };

    /* ---------------- timer yang ikut pause ----------------
     * Semua timer disimpan dengan sisa waktu. Saat pause, timer dibekukan;
     * saat resume, anchor performance.now() digeser sebesar durasi pause
     * sehingga tidak ada loncatan waktu (hint/auto-solve tetap mulus). */
    function armTimer(rec) {
        rec.startedAt = performance.now();
        rec.id = setTimeout(() => {
            pending.delete(rec);
            rec.id = null;
            rec.fn();
        }, Math.max(0, rec.left));
    }
    function later(fn, ms) {
        const rec = { fn, ms, left: ms, startedAt: 0, id: null };
        pending.add(rec);
        if (!paused) armTimer(rec);
        return rec;
    }
    function cancelTimer(rec) {
        if (!rec) return;
        if (rec.id !== null) clearTimeout(rec.id);
        pending.delete(rec);
        rec.id = null;
    }
    function setPaused(on, doRender = true) {
        if (paused === on) return;
        if (on) {
            pauseAt = performance.now();
            for (const rec of pending) {
                if (rec.id !== null) { clearTimeout(rec.id); rec.id = null; }
                rec.left = Math.max(0, rec.left - (pauseAt - rec.startedAt));
            }
        } else {
            const shift = performance.now() - pauseAt;
            for (const rec of pending) { rec.startedAt += shift; armTimer(rec); }
        }
        paused = on;
        if (doRender) render();
    }
    function togglePause() {
        if (!state || state.status !== "playing") return;
        setPaused(!paused);
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) { showCheat = false; if (paused) setPaused(false, false); }
        render();
    }

    /* ---------------- match lifecycle ---------------- */
    function newMatch(keepDeal) {
        const base = keepDeal && state ? state.initial.map((t) => t.slice()) : generate();
        state = {
            v: 1,
            initial: base.map((t) => t.slice()), tubes: base.map((t) => t.slice()),
            moves: 0, history: [], last: null,
            status: "playing", cheated: false,
            seq: (state?.seq || 0) + 1,
        };
        selected = -1; hint = null; cursor = -1;
        stopAuto(); cancelTimer(hintTimer); hintTimer = null;
        cancelTimer(badTimer); badTimer = null;
        if (paused) setPaused(false, false);
        showCheat = false;
        publish();
    }

    /* ---------------- canonical action pipeline ---------------- */
    function applyAction(action) {
        if (!state || destroyed) return;
        const t = action?.type;
        if (t === "new" || t === "retry") { newMatch(t === "retry"); return; }
        if (t === "undo") {
            if (!state.history.length || state.status === "solved") return;
            const mv = state.history.pop();
            state.tubes = applyMove(state.tubes, mv.d, mv.s);
            state.moves = Math.max(0, state.moves - 1);
            state.status = "playing"; state.last = null; selected = -1;
            publish(); return;
        }
        if (t === "cheat-tube") {
            if (state.tubes.length >= MAX_TUBES) return;
            state.tubes = state.tubes.concat([[]]);
            state.cheated = true; publish(); return;
        }
        if (t === "move") {
            const { s, d } = action;
            if (state.status !== "playing") return;
            if (!Number.isInteger(s) || !Number.isInteger(d)) return;
            if (s < 0 || d < 0 || s >= state.tubes.length || d >= state.tubes.length) return;
            if (!canMove(state.tubes, s, d)) return;
            state.tubes = applyMove(state.tubes, s, d);
            state.moves++;
            state.history.push({ s, d });
            state.last = { s, d };
            state.status = isSolved(state.tubes) ? "solved" : (hasLegalMove(state.tubes) ? "playing" : "stuck");
            if (state.status !== "playing") stopAuto();
            publish();
        }
    }

    function submitAction(action) { applyAction(action); }

    function publish() { render(); }

    /* ---------------- cheats ---------------- */
    function stopAuto() { cancelTimer(autoTimer); autoTimer = null; }
    function autoStep() {
        autoTimer = null;
        if (destroyed || paused || !state || state.status !== "playing") return;
        const sol = solve(state.tubes);
        if (!sol || !sol.length) return;
        applyAction({ type: "move", s: sol[0][0], d: sol[0][1] });
        if (!destroyed && !paused && state.status === "playing")
            autoTimer = later(autoStep, 180);
    }
    function doCheat(kind) {
        if (kind === "close") { showCheat = false; render(); return; }
        if (!state || paused) return;
        if (kind === "hint") {
            const sol = solve(state.tubes);
            if (sol && sol.length) {
                hint = { s: sol[0][0], d: sol[0][1] };
                cancelTimer(hintTimer);
                hintTimer = later(() => { hint = null; hintTimer = null; render(); }, 2200);
            }
            showCheat = false; render(); return;
        }
        if (kind === "step") {
            const sol = solve(state.tubes);
            if (sol && sol.length) {
                state.cheated = true;
                applyAction({ type: "move", s: sol[0][0], d: sol[0][1] });
            }
            showCheat = false; render(); return;
        }
        if (kind === "solve") {
            if (autoTimer) { stopAuto(); render(); return; }
            state.cheated = true;
            autoTimer = later(autoStep, 180);
            showCheat = false; render(); return;
        }
        if (kind === "tube") { applyAction({ type: "cheat-tube" }); showCheat = false; render(); }
    }

    /* ---------------- interaksi papan ---------------- */
    function flashBad(i) {
        bad = i; render();
        cancelTimer(badTimer);
        badTimer = later(() => { bad = -1; badTimer = null; render(); }, 320);
    }
    function onTube(i) {
        if (!state || state.status !== "playing" || showCheat || helpOpen || paused) return;
        if (!Number.isInteger(i) || i < 0 || i >= state.tubes.length) return;
        cursor = i;
        if (selected === -1) {
            if (state.tubes[i].length && !tubeDone(state.tubes[i])) { selected = i; render(); }
            else flashBad(i);
            return;
        }
        if (selected === i) { selected = -1; render(); return; }
        if (canMove(state.tubes, selected, i)) {
            const mv = { type: "move", s: selected, d: i };
            selected = -1;
            submitAction(mv);
        } else {
            flashBad(i);
            selected = state.tubes[i].length && state.tubes[i].length < CAP && !tubeDone(state.tubes[i]) ? i : -1;
            render();
        }
    }

    /* ---------------- render ---------------- */
    function syncUI() {
        if (!state) {
            hud.status.textContent = "Ready";
            hud.sorted.textContent = "0";
            hud.moves.textContent = "0";
            hud.deal.textContent = "DEAL —";
        } else {
            const ts = state.tubes;
            hud.status.textContent =
                state.status === "solved" ? "Solved" :
                    state.status === "stuck" ? "No moves" :
                        paused ? "Paused" : "Your move";
            hud.sorted.textContent = ts.filter(tubeDone).length;
            hud.moves.textContent = state.moves;
            hud.deal.textContent = "DEAL #" + state.seq;
        }
        const undoBtn = $('[data-undo]');
        const undoOk = Boolean(state && state.history.length > 0 && state.status !== "solved");
        undoBtn.hidden = !state;
        undoBtn.disabled = !undoOk;
        const padUndo = $('[data-pad="undo"]');
        if (padUndo) padUndo.disabled = !undoOk;
        const cheatBtn = root.querySelector("[data-cheats]");
        cheatBtn.hidden = !state;
        cheatBtn.classList.toggle("on", Boolean(state && state.cheated));
        const newBtn = $('[data-new]');
        newBtn.hidden = !state;
        const pauseBtn = root.querySelector("[data-pause]");
        pauseBtn.disabled = !state || state.status !== "playing";
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
        kitUI.setButton("pause", { icon: paused ? "play" : "pause", label: paused ? "Resume" : "Pause" });
        $('[data-solvelabel]').innerHTML = autoTimer ? "Stop auto-solve &#9632;" : "Auto-solve &#9654;";

        const finished = Boolean(state && state.status !== "playing");
        ov.result.hidden = !finished || paused || showCheat || helpOpen;
        ov.pause.hidden = !paused || showCheat || helpOpen;
        ov.cheat.hidden = !showCheat || helpOpen;
        ov.help.hidden = !helpOpen;

        if (!finished) return;
        const title = state.status === "solved" ? "Solved!" : "No moves left";
        const sub = state.status === "solved"
            ? state.moves + " moves" + (state.cheated ? " · assisted" : "")
            : "Undo a step or deal again.";
        $('[data-endtitle]').textContent = title;
        $('[data-endsub]').textContent = sub;
        $('[data-endbtns]').innerHTML =
            (state.status === "stuck" && state.history.length
                ? '<button type="button" class="gui-btn" data-act="undo">Undo</button>' : "") +
            '<button type="button" class="gui-btn gui-primary" data-act="new">New deal</button>' +
            '<button type="button" class="gui-btn" data-act="retry">Retry</button>';
    }

    function render() {
        if (destroyed) return;
        if (!state) {
            svgEl.setAttribute("viewBox", "0 0 348 186");
            svgEl.innerHTML = "";
            syncUI();
            return;
        }
        const ts = state.tubes, n = ts.length;
        const W = X0 * 2 + n * TW + (n - 1) * GAP;
        svgEl.setAttribute("viewBox", "0 0 " + W + " 186");

        let html = "";
        for (let i = 0; i < n; i++) {
            const t = ts[i];
            const cls = ["cs-tube"];
            if (state.last && state.last.d === i) cls.push("last");
            if (tubeDone(t)) cls.push("done");
            if (hint && (hint.s === i || hint.d === i)) cls.push("hint");
            if (i === cursor) cls.push("cur");
            if (i === selected) cls.push("sel");
            if (i === bad) cls.push("bad");
            html += '<rect class="' + cls.join(" ") + '" data-tube="' + i + '" x="' + tubeX(i) +
                '" y="' + Y0 + '" width="' + TW + '" height="' + TH + '" rx="10"/>';
            for (let j = 0; j < t.length; j++) {
                const lift = i === selected && j === t.length - 1 ? 12 : 0;
                html += '<circle class="cs-ball" cx="' + (tubeX(i) + TW / 2) + '" cy="' + (ballY(j) - lift) +
                    '" r="' + BR + '" fill="' + HUES[t[j]] + '"/>';
            }
            if (tubeDone(t)) html += '<text class="cs-check" x="' + (tubeX(i) + TW / 2) + '" y="' + (Y0 - 8) + '">&#10003;</text>';
        }
        svgEl.innerHTML = html;
        syncUI();
    }

    /* ---------------- events: mouse / touch / virtual ---------------- */
    function handleClick(event) {
        const el = event.target;
        if (!el.closest) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-cheat-close]")) { showCheat = false; render(); return; }
        if (el.closest("[data-cheats]")) { if (!helpOpen && !paused) { showCheat = !showCheat; render(); } return; }
        if (el.closest("[data-pause]")) { togglePause(); return; }
        if (el.closest("[data-resume]")) { if (paused) setPaused(false); return; }
        if (el.closest("[data-restart]")) { submitAction({ type: "retry" }); return; }
        if (el.closest("[data-new]")) { submitAction({ type: "new" }); return; }
        if (el.closest("[data-undo]")) { submitAction({ type: "undo" }); return; }
        const tube = el.closest("[data-tube]");
        if (tube) { onTube(Number(tube.dataset.tube)); return; }
        const cheatBtn = el.closest("[data-cheat]");
        if (cheatBtn) { doCheat(cheatBtn.dataset.cheat); return; }
        const pad = el.closest("[data-pad]");
        if (pad && state && !paused && !helpOpen && !showCheat) {
            const k = pad.dataset.pad, n = state.tubes.length;
            if (k === "left") { cursor = cursor <= 0 ? n - 1 : cursor - 1; render(); }
            else if (k === "right") { cursor = cursor >= n - 1 ? 0 : cursor + 1; render(); }
            else if (k === "act") { if (cursor < 0) cursor = 0; onTube(cursor); }
            else if (k === "undo") submitAction({ type: "undo" });
            return;
        }
        const act = el.closest("[data-act]");
        if (!act) return;
        const a = act.dataset.act;
        if (a === "new") submitAction({ type: "new" });
        else if (a === "retry") submitAction({ type: "retry" });
        else if (a === "undo") submitAction({ type: "undo" });
    }

    /* ---------------- events: keyboard (desktop) ----------------
     * Prioritas: help → cheats → pause/Escape → aksi game. */
    function handleKey(e) {
        if (destroyed || !root.isConnected || !state) return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = e.code, k = e.key;
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") {
            if (!helpOpen && !paused) { showCheat = !showCheat; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || code === "Escape" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (showCheat) { showCheat = false; render(); }
            else togglePause();
            e.preventDefault(); return;
        }
        if (helpOpen || showCheat || paused) { e.preventDefault(); return; }
        if (code === "KeyR") { submitAction({ type: "retry" }); e.preventDefault(); return; }
        if (code === "KeyN") { submitAction({ type: "new" }); e.preventDefault(); return; }
        if (code === "KeyU") { submitAction({ type: "undo" }); e.preventDefault(); return; }
        if (k >= "1" && k <= "9") {
            const i = Number(k) - 1;
            if (i < state.tubes.length) { onTube(i); e.preventDefault(); }
            return;
        }
        switch (k) {
            case "ArrowLeft": cursor = cursor <= 0 ? state.tubes.length - 1 : cursor - 1; render(); e.preventDefault(); break;
            case "ArrowRight": cursor = cursor >= state.tubes.length - 1 ? 0 : cursor + 1; render(); e.preventDefault(); break;
            case "Enter": case " ": if (cursor < 0) cursor = 0; onTube(cursor); e.preventDefault(); break;
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);

    /* ---------------- init: solo lokal ---------------- */
    render();
    newMatch(false);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"color-sort"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", handleKey);
            for (const rec of Array.from(pending)) cancelTimer(rec);
            stopAuto();
        },
    };
}
