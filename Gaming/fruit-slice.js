/*
  fruit-slice.js — Fruit Slice (singleplayer, module template: META + mount)
  1. META.id harus sama dengan nama file tanpa .js  -> "fruit-slice"
  2. Setelah mengubah META, jalankan: node tools/build-games-manifest.mjs
*/

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- fruit-slice (.fs-) ---- */
.fs-app.game-fill{gap:10px}
.fs-app [data-board] .gui-board-top{z-index:3}
.fs-app [data-board] .gui-ov{z-index:4}
.fs-app.game-fill>.fs-board[data-board]{position:relative;flex:1 1 auto;min-height:320px;width:min(100%,680px);margin:0 auto;padding:52px 0 0;box-sizing:border-box;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0b1220}
.fs-app.game-fill>.fs-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.fs-svg{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair;user-select:none;-webkit-user-select:none}
.fs-flash{position:absolute;inset:0;z-index:2;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.35),rgba(248,113,113,.7));opacity:0;pointer-events:none}
.fs-flash.on{animation:fs-flash .32s ease-out}
@keyframes fs-flash{0%{opacity:.85}100%{opacity:0}}
.fs-board.shake{animation:fs-shake .3s ease-out}
@keyframes fs-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
.fs-hearts{display:inline-flex;align-items:center;gap:2px;vertical-align:middle}
.fs-dot{display:inline-block;flex:none;width:7px;height:7px;border-radius:50%;background:var(--gui-accent)}
.fs-combo{color:var(--gui-amber);border-color:var(--gui-amber)}
.fs-pop{font:800 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;paint-order:stroke;stroke:#0b1220;stroke-width:3px;pointer-events:none}
.fs-bump{animation:fs-bump .2s ease-out}
@keyframes fs-bump{0%{transform:scale(1)}50%{transform:scale(1.25)}100%{transform:scale(1)}}
@media (max-width:640px){
  .fs-app.game-fill>.fs-board[data-board]{flex:0 0 auto;width:100%;aspect-ratio:560/520;min-height:320px}
  .fs-app.game-fill>.fs-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto;min-height:min(70dvh,620px)}
}
`;


export const META = {
    id: "fruit-slice",
    name: "Fruit Slice",
    category: "action",
    catLabel: "Action",
    desc: "Slice flying fruit, dodge bombs, chain combos.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="27" r="14"/><path d="M24 13q1-5 6-6"/><path d="M24 13q-2-4-7-4"/><path d="M6 42L42 6"/></svg>',
    bg: ["#fecdd3", "#fb7185"],
    bestKey: "fruitSliceBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"fruit-slice"), GAME_CSS);
    const { category = META.category, onExit = () => { } } = context;

    /* ---------------- constants ---------------- */
    const W = 560, H = 520, G = 430;
    const LIVES = 3;
    const COMBO_WINDOW = 0.9, COMBO_BONUS = 5;
    const BOMB_GRACE_S = 8, BOMB_CHANCE = 0.16;
    const TRAIL_MS = 0.14, TRAIL_MAX = 14, HALF_LIFE = 0.65;
    const FRUITS = [
        { kind: "apple", r: 20, pts: 10 },
        { kind: "orange", r: 18, pts: 10 },
        { kind: "melon", r: 26, pts: 15 },
    ];
    const FRUIT_STYLE = {
        apple: { skin: "#ef4444", flesh: "#fecaca", leaf: "#22c55e", r: 20 },
        orange: { skin: "#f59e0b", flesh: "#fde68a", leaf: "#16a34a", r: 18 },
        melon: { skin: "#22c55e", flesh: "#bbf7d0", leaf: "#15803d", r: 26 },
    };
    const NS = "http://www.w3.org/2000/svg";
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

    /* ---------------- pure helpers ---------------- */
    function segDist2(x1, y1, x2, y2, cx, cy) {
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 0 ? ((cx - x1) * dx + (cy - y1) * dy) / len2 : 0;
        t = clamp(t, 0, 1);
        const px = x1 + t * dx, py = y1 + t * dy;
        return (px - cx) * (px - cx) + (py - cy) * (py - cy);
    }
    function segHitsCircle(x1, y1, x2, y2, cx, cy, r) {
        return segDist2(x1, y1, x2, y2, cx, cy) <= r * r;
    }
    function apexHeight(vy) { return (vy * vy) / (2 * G); }
    function tossSpec() {
        let vy = 0;
        do { vy = -(540 + Math.random() * 130); } while (apexHeight(vy) < 300);
        const vx = (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 100);
        return { vx, vy, y: H + 30 };
    }

    /* ---------------- shell (UI kit) ---------------- */
    const ui = createGameShell(root, {
      prefix: "fs-app",
      boardClass: "fs-board",
      category,
      hud: {
        hiddenChips: ["level", "hp"], /* action preset: only SCORE + LIVES + COMBO */
        values: { score: 0, lives: LIVES, combo: "×1" },
      },
      info: [
        { raw: '<span class="gui-chip game-status" data-state="ready"><i class="game-status-dot"></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip" data-sub>Endless</span>' },
        { key: "best", label: "BEST", value: 0 },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", { class: "fs-svg", "data-el": "board", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet", "aria-label": "Fruit Slice board" }, board);
          mk("rect", { x: 0, y: 0, width: W, height: H, rx: 0, fill: "#0b1220" }, svg);
          for (const ref of ["halves", "items", "juice", "rings", "pops"]) mk("g", { "data-el": ref }, svg);
          const cur = mk("g", { "data-el": "cursor", hidden: "" }, svg);
          mk("circle", { "data-el": "curRing", r: 11, fill: "none", stroke: "#fff", "stroke-width": 1.5 }, cur);
          mk("circle", { "data-el": "curDot", r: 2, fill: "#fff" }, cur);
          mk("polyline", { "data-el": "trail", fill: "none", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.8, points: "" }, svg);
          mk("div", { class: "fs-flash", "data-el": "flash" }, board);
          return { svg };
        },
      },
      overlays: {
        start: {
          title: "Fruit Slice",
          body: '<p class="sub">Slice the fruit, dodge the bombs, chain combos.</p>',
          primary: "Start", primaryAction: "start",
        },
        over: {
          title: "Game over",
          body: '<p class="sub" data-el="ovSub"></p>',
          primary: "Play again", primaryAction: "start",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [["lives", "Infinite lives"], ["noBomb", "No bombs"], ["slow", "Slow motion"], ["wide", "Wide blade"], ["auto", "Auto slice"], ["double", "Double points"]].map(([value, label]) => ({ key: "cheat", value, label })),
          cardActions: [{ key: "cheatact", value: "add", label: "+50 points" }],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              '<span class="gui-kbd">Drag</span> the mouse across fruit to slice',
              '<span class="gui-kbd">W A S D</span> / arrows — move blade, <span class="gui-kbd">Space</span> — slice',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Drag a finger through several fruit in one stroke for a combo.",
              "Tap the arena to resume after a pause.",
            ] },
            { title: "Rules", items: [
              "Slice fruit for points; quick consecutive slices chain a combo bonus.",
              "Never slice a bomb — it costs a life and resets the combo.",
              "Missed fruit costs a life. You get 3 lives per run.",
              "Best score is saved locally; cheats mark the run as cheated.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");
    const boardWrap = $("[data-board]");
    const statusWrap = $(".game-status");
    const statusEl = $("[data-status]");
    const subEl = $("[data-sub]");
    const boardEl = $('[data-el="board"]');
    const itemsG = $('[data-el="items"]');
    const halvesG = $('[data-el="halves"]');
    const juiceG = $('[data-el="juice"]');
    const ringsG = $('[data-el="rings"]');
    const popsG = $('[data-el="pops"]');
    const cursorEl = $('[data-el="cursor"]');
    const curRing = $('[data-el="curRing"]');
    const curDot = $('[data-el="curDot"]');
    const trailEl = $('[data-el="trail"]');
    const flashEl = $('[data-el="flash"]');
    const scoreEl = $('[data-hud="score"]');
    const livesEl = $('[data-hud="lives"]');
    const comboChip = $('[data-chip="combo"]');
    const comboEl = $('[data-hud="combo"]');
    const bestEl = $('[data-hud="best"]');
    const ovStart = $('[data-ov="start"]'), ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]'), ovCheats = $('[data-ov="cheats"]');
    const ovHelp = $('[data-ov="help"]');
    const ovSub = $('[data-el="ovSub"]');
    const restartBtn = $("[data-restart]");
    const pauseBtn = $("[data-pause]");
    const cheatBtn = $("[data-cheats]");
    const cheatRows = {};
    root.querySelectorAll("[data-cheat]").forEach((el) => {
        cheatRows[el.getAttribute("data-cheat")] = el;
    });
    cursorEl.setAttribute("transform", "translate(" + W / 2 + " " + H / 2 + ")");

    /* ---------------- state ---------------- */
    /* Panduan internal selalu tampil lebih dulu setiap kali game dibuka. */
    let helpOpen = true;
    let cheatsOpen = false, cheatedRun = false;
    let state = null;
    let raf = 0, lastT = 0;
    let pauseAt = 0, pausedBy = null;
    let swiping = false;
    const cheats = { lives: false, noBomb: false, slow: false, wide: false, auto: false, double: false };
    const itemEls = new Map(); /* id -> { el, kind } (DOM kept OUT of serializable state) */
    const halves = [], juice = [], pops = [], rings = [], trail = [];
    const keys = { up: false, down: false, left: false, right: false, slice: false };
    const cursor = { x: W / 2, y: H / 2, visible: false };
    let best = readBest();

    function readBest() {
        try { return parseInt(localStorage.getItem(META.bestKey), 10) || 0; } catch (e) { return 0; }
    }
    function saveBest(v) {
        try { localStorage.setItem(META.bestKey, String(v)); } catch (e) { /* ignore */ }
    }
    function anyCheat() { return Object.keys(cheats).some((k) => cheats[k]); }

    function freshState(phase) {
        return {
            v: 1, phase: phase, t: 0,
            score: 0, lives: LIVES, combo: 0, comboT: 9,
            items: [], nextId: 1, spawnT: 0.7, reason: "",
        };
    }

    /* ---------------- graphics ---------------- */
    function fruitEl(kind) {
        const st = FRUIT_STYLE[kind];
        const g = mk("g", {});
        g.appendChild(mk("circle", { cx: 0, cy: 0, r: st.r, fill: st.skin, stroke: "#00000030", "stroke-width": 1.5 }));
        if (kind === "melon") {
            for (let i = -1; i <= 1; i++) {
                g.appendChild(mk("path", {
                    d: "M" + i * st.r * 0.55 + " " + -st.r * 0.92 + " Q" + i * st.r * 0.75 + " 0 " + i * st.r * 0.55 + " " + st.r * 0.92,
                    fill: "none", stroke: "#15803d", "stroke-width": 3,
                }));
            }
        } else {
            g.appendChild(mk("path", {
                d: "M-4 " + (-st.r + 2) + " Q0 " + (-st.r - 5) + " 4 " + (-st.r + 2),
                fill: "none", stroke: "#7c2d12", "stroke-width": 2, "stroke-linecap": "round",
            }));
        }
        g.appendChild(mk("path", { d: "M2 " + (-st.r + 1) + " q6 -7 12 -5 q-3 7 -12 5", fill: st.leaf, stroke: "#14532d", "stroke-width": 1 }));
        return g;
    }
    function bombEl() {
        const g = mk("g", {});
        g.appendChild(mk("circle", { cx: 0, cy: 0, r: 17, fill: "#1f2937", stroke: "#4b5563", "stroke-width": 2 }));
        g.appendChild(mk("circle", { cx: -5, cy: -5, r: 4, fill: "#4b5563" }));
        g.appendChild(mk("path", { d: "M6 -14 q4 -8 12 -8", fill: "none", stroke: "#9ca3af", "stroke-width": 2, "stroke-linecap": "round" }));
        g.appendChild(mk("circle", { cx: 19, cy: -22, r: 4, fill: "#fbbf24" }));
        return g;
    }
    function heartSvg(on) {
        return '<svg viewBox="0 0 24 24" width="12" height="12" fill="' + (on ? "#ef4444" : "#e2e8f0") + '" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
    }
    function bump(el) {
        el.classList.remove("fs-bump");
        void el.offsetWidth;
        el.classList.add("fs-bump");
    }
    function mk(tag, attrs, parent) { return ui.mk(tag, attrs, parent); }

    /* ---------------- local effects (not synced) ---------------- */
    function juiceDot(x, y, color) {
        const el = mk("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 3, fill: color });
        juiceG.appendChild(el);
        juice.push({ x, y, vx: (Math.random() - 0.5) * 220, vy: -80 - Math.random() * 140, t: 0, el });
    }
    function pop(x, y, text, color, size) {
        const el = mk("text", { class: "fs-pop", "text-anchor": "middle", fill: color });
        el.style.fontSize = size + "px";
        el.textContent = text;
        popsG.appendChild(el);
        pops.push({ x: clamp(x, 34, W - 34), y: clamp(y, 30, H - 20), t: 0, el });
    }
    function fxSlice(it, dx, dy, pts, combo) {
        const stl = FRUIT_STYLE[it.kind];
        if (!stl) return;
        const dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
        for (const side of [1, -1]) {
            const g = mk("g", {});
            const r = stl.r;
            const d = side > 0
                ? "M0 0 A" + r + " " + r + " 0 0 1 0 " + 2 * r + " Z"
                : "M0 0 A" + r + " " + r + " 0 0 0 0 " + 2 * r + " Z";
            g.appendChild(mk("path", { d, fill: stl.skin, stroke: stl.flesh, "stroke-width": 3 }));
            g.appendChild(mk("circle", { cx: 0, cy: r, r: 2.4, fill: "#00000040" }));
            halvesG.appendChild(g);
            halves.push({
                x: it.x + side * uy * 6, y: it.y - side * ux * 6,
                vx: (it.vx || 0) * 0.5 + side * uy * 130,
                vy: (it.vy || 0) * 0.35 - 60 - side * ux * 130,
                rot: 0, vr: side * 320, t: 0, el: g,
            });
        }
        for (let k = 0; k < 5; k++) juiceDot(it.x, it.y, stl.flesh);
        pop(it.x, it.y - 8, "+" + pts + (combo >= 2 ? " ×" + combo : ""), "#ffffff", combo >= 3 ? 19 : 15);
    }
    function fxBoom(x, y) {
        const el = mk("circle", { cx: x, cy: y, r: 8, fill: "none", stroke: "#f59e0b", "stroke-width": 3 });
        ringsG.appendChild(el);
        rings.push({ t: 0, el });
        for (let k = 0; k < 10; k++) juiceDot(x, y, k % 2 ? "#f87171" : "#fbbf24");
        flashEl.classList.remove("on"); void flashEl.offsetWidth; flashEl.classList.add("on");
        boardWrap.classList.remove("shake"); void boardWrap.offsetWidth; boardWrap.classList.add("shake");
    }
    function updateEffects(dt) {
        for (let i = halves.length - 1; i >= 0; i--) {
            const h = halves[i];
            h.t += dt; h.vy += G * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt;
            if (h.t >= HALF_LIFE || h.y > H + 80) { h.el.remove(); halves.splice(i, 1); continue; }
            h.el.setAttribute("transform", "translate(" + h.x.toFixed(1) + " " + h.y.toFixed(1) + ") rotate(" + h.rot.toFixed(1) + ") scale(" + (1 - 0.25 * (h.t / HALF_LIFE)).toFixed(2) + ")");
            h.el.setAttribute("opacity", (1 - h.t / HALF_LIFE).toFixed(2));
        }
        for (let i = juice.length - 1; i >= 0; i--) {
            const j = juice[i];
            j.t += dt; j.vy += G * 0.8 * dt; j.x += j.vx * dt; j.y += j.vy * dt;
            if (j.t >= 0.55) { j.el.remove(); juice.splice(i, 1); continue; }
            j.el.setAttribute("cx", j.x.toFixed(1));
            j.el.setAttribute("cy", j.y.toFixed(1));
            j.el.setAttribute("opacity", (1 - j.t / 0.55).toFixed(2));
        }
        for (let i = pops.length - 1; i >= 0; i--) {
            const p = pops[i];
            p.t += dt;
            if (p.t >= 0.8) { p.el.remove(); pops.splice(i, 1); continue; }
            const k = p.t / 0.8;
            const s = 1 + 0.3 * Math.max(0, 1 - p.t / 0.12);
            p.el.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + (p.y - 46 * k).toFixed(1) + ") scale(" + s.toFixed(2) + ")");
            p.el.setAttribute("opacity", (1 - k).toFixed(2));
        }
        for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.t += dt;
            if (r.t >= 0.35) { r.el.remove(); rings.splice(i, 1); continue; }
            r.el.setAttribute("r", (8 + r.t * 480).toFixed(1));
            r.el.setAttribute("opacity", (1 - r.t / 0.35).toFixed(2));
        }
    }

    /* ---------------- rules ---------------- */
    function spawnItem() {
        const st = state;
        const isBomb = !cheats.noBomb && st.t > BOMB_GRACE_S && Math.random() < BOMB_CHANCE;
        const spec = tossSpec();
        const f = FRUITS[(Math.random() * FRUITS.length) | 0];
        st.items.push({
            id: st.nextId++,
            x: 70 + Math.random() * (W - 140), y: spec.y,
            vx: isBomb ? spec.vx * 0.5 : spec.vx,
            vy: isBomb ? spec.vy * 0.92 : spec.vy,
            kind: isBomb ? "bomb" : f.kind,
            r: isBomb ? 17 : f.r, pts: isBomb ? 0 : f.pts,
            angle: Math.random() * 360, spin: (Math.random() - 0.5) * 240,
        });
    }
    function sliceItem(it, dx, dy) {
        const st = state;
        const i = st.items.indexOf(it);
        if (i < 0) return;
        st.items.splice(i, 1);
        if (it.kind === "bomb") { bombHit(it); return; }
        st.combo = st.comboT <= COMBO_WINDOW ? st.combo + 1 : 1;
        st.comboT = 0;
        const pts = it.pts * (cheats.double ? 2 : 1) + (st.combo - 1) * COMBO_BONUS;
        st.score += pts;
        fxSlice(it, dx, dy, pts, st.combo);
        render();
    }
    function bombHit(it) {
        const st = state;
        st.combo = 0; st.comboT = 9;
        const shield = cheats.lives;
        if (!shield) st.lives--;
        fxBoom(it.x, it.y);
        if (!shield) pop(it.x, it.y, "−1", "#f87171", 15);
        if (!shield && st.lives <= 0) finish("Out of lives");
        else render();
    }
    function onMiss(it) {
        const st = state;
        if (it.kind === "bomb") return;
        const shield = cheats.lives;
        if (!shield) st.lives--;
        pop(clamp(it.x, 30, W - 30), H - 26, shield ? "∞" : "−1", "#f87171", 13);
        if (!shield && st.lives <= 0) finish("Out of lives");
        else render();
    }
    function performSlice(x1, y1, x2, y2) {
        const st = state;
        if (!st || st.phase !== "playing") return;
        const wide = cheats.wide ? 2.2 : 1;
        for (let i = st.items.length - 1; i >= 0; i--) {
            const it = st.items[i];
            if (segHitsCircle(x1, y1, x2, y2, it.x, it.y, it.r * wide)) {
                sliceItem(it, x2 - x1, y2 - y1);
                if (st.phase !== "playing") return;
            }
        }
    }
    function finish(reason) {
        const st = state;
        st.phase = "over"; st.reason = reason;
        swiping = false; keys.slice = false;
        if (!cheatedRun && st.score > best) { best = st.score; saveBest(best); }
        render();
    }
    function clearField() {
        itemEls.forEach((rec) => rec.el.remove());
        itemEls.clear();
        halves.forEach((h) => h.el.remove()); halves.length = 0;
        juice.forEach((j) => j.el.remove()); juice.length = 0;
        pops.forEach((p) => p.el.remove()); pops.length = 0;
        rings.forEach((r) => r.el.remove()); rings.length = 0;
        trail.length = 0; trailEl.setAttribute("points", "");
        swiping = false;
    }
    function startGame() {
        clearField();
        state = freshState("playing");
        cheatedRun = anyCheat();
        pauseAt = 0; pausedBy = null;
        helpOpen = false; cheatsOpen = false;
        render();
    }
    function update(dt) {
        const st = state;
        st.t += dt;
        st.comboT += dt;
        if (st.comboT > COMBO_WINDOW) st.combo = 0;
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
            const t = clamp(st.t / 60, 0, 1);
            const n = st.t < 10 ? 1 : Math.random() < 0.45 ? 2 : 1;
            for (let i = 0; i < n; i++) spawnItem();
            st.spawnT = 1.35 - 0.5 * t + Math.random() * 0.45;
        }
        if (cheats.auto) {
            for (let i = st.items.length - 1; i >= 0; i--) {
                const it = st.items[i];
                if (it.kind !== "bomb" && it.vy > -30 && it.vy < 90 && it.y < H - 30) sliceItem(it, 1, 0);
                if (st.phase !== "playing") return;
            }
        }
        for (let i = st.items.length - 1; i >= 0; i--) {
            const it = st.items[i];
            it.vy += G * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.angle += it.spin * dt;
            if (it.x < it.r && it.vx < 0) it.vx *= -0.92;
            if (it.x > W - it.r && it.vx > 0) it.vx *= -0.92;
            if (it.y > H + 60 && it.vy > 0) {
                st.items.splice(i, 1);
                onMiss(it);
                if (st.phase !== "playing") return;
            }
        }
    }
    function submitSeg(x1, y1, x2, y2) {
        performSlice(clamp(x1, -60, W + 60), clamp(y1, -60, H + 60), clamp(x2, -60, W + 60), clamp(y2, -60, H + 60));
    }

    /* ---------------- pointer input (mouse + touch, no virtual buttons) ---------------- */
    function toSvg(e) {
        const r = boardEl.getBoundingClientRect();
        const scale = Math.min(r.width / W, r.height / H); /* preserveAspectRatio="xMidYMid meet" */
        if (!scale || !Number.isFinite(scale)) return { x: W / 2, y: H / 2 };
        const ox = r.left + (r.width - W * scale) / 2;
        const oy = r.top + (r.height - H * scale) / 2;
        return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
    }
    function onDown(e) {
        if (!state) return;
        if (state.phase === "paused" && !cheatsOpen && !helpOpen) resume();
        if (state.phase !== "playing") return;
        e.preventDefault();
        try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        cursor.visible = false; hide(cursorEl);
        swiping = true; trail.length = 0;
        const p = toSvg(e);
        trail.push({ x: p.x, y: p.y, t: 0 });
    }
    function onMove(e) {
        if (!swiping || !state || state.phase !== "playing") return;
        e.preventDefault();
        const p = toSvg(e);
        const last = trail[trail.length - 1];
        if (!last) { trail.push({ x: p.x, y: p.y, t: 0 }); return; }
        submitSeg(last.x, last.y, p.x, p.y);
        trail.push({ x: p.x, y: p.y, t: 0 });
        if (trail.length > TRAIL_MAX) trail.shift();
    }
    function onUp() { swiping = false; }
    function onCtx(e) { e.preventDefault(); }

    /* ---------------- pause / cheats / help ---------------- */
    function shiftAnchors() {
        if (!pauseAt) return;
        lastT = performance.now(); /* no dt spike on resume */
        pauseAt = 0;
    }
    function pauseFor(reason) {
        if (!state || state.phase !== "playing") return;
        state.phase = "paused";
        pausedBy = reason;
        swiping = false; keys.slice = false;
        pauseAt = performance.now();
    }
    function resumeFrom(reason) {
        if (!state || state.phase !== "paused") return;
        if (reason && pausedBy && pausedBy !== reason) return;
        state.phase = "playing";
        pausedBy = null;
        shiftAnchors();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) {
            if (cheatsOpen) { cheatsOpen = false; resumeFrom("cheat"); }
            pauseFor("help");
        } else {
            resumeFrom("help");
        }
        render();
    }
    function togglePause() {
        if (cheatsOpen) { setCheats(false); return; }
        if (helpOpen) { toggleHelp(false); return; }
        if (!state) return;
        if (state.phase === "playing") pauseFor("manual");
        else if (state.phase === "paused") resumeFrom(null);
        render();
    }
    function resume() {
        if (!state || state.phase !== "paused") return;
        resumeFrom(null);
        render();
    }
    function setCheats(open) {
        cheatsOpen = open;
        if (open) {
            if (helpOpen) { helpOpen = false; resumeFrom("help"); }
            pauseFor("cheat");
        } else {
            resumeFrom("cheat");
        }
        render();
    }
    function onVis() {
        if (document.hidden && state && state.phase === "playing") {
            pauseFor("manual");
            render();
        }
    }

    /* ---------------- keyboard input (desktop) ---------------- */
    const MOVE_KEYS = {
        ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
        w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right",
    };
    function onKeyDown(e) {
        if (e.target && e.target.closest && e.target.closest("input,textarea,select")) return;
        const k = e.key;
        const move0 = MOVE_KEYS[k];
        if (e.repeat && !move0 && k !== " ") return;
        /* priority: help -> cheats -> pause -> game actions */
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (helpOpen) {
            if (k === "Escape" || k === "Enter" || k === " ") { toggleHelp(false); e.preventDefault(); }
            else if (move0) e.preventDefault();
            return;
        }
        if (k === "c" || k === "C") { setCheats(!cheatsOpen); e.preventDefault(); return; }
        if (cheatsOpen) {
            if (k === "Escape" || k === "Enter") { setCheats(false); e.preventDefault(); }
            return;
        }
        if (k === "p" || k === "P" || k === "Escape") {
            if (state) { togglePause(); e.preventDefault(); }
            return;
        }
        if (k === "r" || k === "R") {
            if (state) { startGame(); e.preventDefault(); }
            return;
        }
        if (state && state.phase === "paused") return;
        if (move0) {
            keys[move0] = true; cursor.visible = true; show(cursorEl);
            e.preventDefault();
            return;
        }
        if (k === " ") {
            e.preventDefault();
            if (!state) return;
            if (state.phase === "ready" || state.phase === "over") { startGame(); return; }
            if (state.phase !== "playing") return;
            cursor.visible = true; show(cursorEl);
            if (!keys.slice) {
                submitSeg(cursor.x - 44, cursor.y, cursor.x + 44, cursor.y);
                trail.push({ x: cursor.x - 44, y: cursor.y, t: 0 });
                trail.push({ x: cursor.x + 44, y: cursor.y, t: 0 });
            }
            keys.slice = true;
            return;
        }
        if (k === "Enter" && state && (state.phase === "ready" || state.phase === "over")) {
            startGame(); e.preventDefault();
        }
    }
    function onKeyUp(e) {
        const move = MOVE_KEYS[e.key];
        if (move) keys[move] = false;
        if (e.key === " ") keys.slice = false;
    }
    function onBlur() {
        keys.up = keys.down = keys.left = keys.right = keys.slice = false;
        swiping = false;
    }
    function moveCursor(dt) {
        if (!cursor.visible || !state || state.phase !== "playing") return;
        let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        if (dx || dy) {
            const l = Math.hypot(dx, dy);
            dx /= l; dy /= l;
            const px = cursor.x, py = cursor.y;
            cursor.x = clamp(cursor.x + dx * 430 * dt, 10, W - 10);
            cursor.y = clamp(cursor.y + dy * 430 * dt, 10, H - 10);
            if (keys.slice && (cursor.x !== px || cursor.y !== py)) {
                submitSeg(px, py, cursor.x, cursor.y);
                trail.push({ x: cursor.x, y: cursor.y, t: 0 });
                if (trail.length > TRAIL_MAX) trail.shift();
            }
        }
        cursorEl.setAttribute("transform", "translate(" + cursor.x.toFixed(1) + " " + cursor.y.toFixed(1) + ")");
    }

    /* ---------------- click routing (template pattern) ---------------- */
    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-cheat-close]")) { setCheats(false); return; }
        if (t.closest("[data-cheats]")) { setCheats(!cheatsOpen); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-restart]")) { startGame(); return; }
        const row = t.closest("[data-cheat]");
        if (row) {
            const k = row.getAttribute("data-cheat");
            if (k in cheats) {
                cheats[k] = !cheats[k];
                if (anyCheat() && state && state.phase !== "over") cheatedRun = true;
                render();
            }
            return;
        }
        if (t.closest('[data-cheatact="add"]')) {
            if (state && (state.phase === "playing" || state.phase === "paused")) {
                state.score += 50;
                cheatedRun = true;
                render();
            }
            return;
        }
        const act = t.closest("[data-ui-action]");
        if (!act) return;
        switch (act.getAttribute("data-ui-action")) {
            case "start": startGame(); break;
            case "resume": resume(); break;
            case "help-close": toggleHelp(false); break;
            case "cheat-close": setCheats(false); break;
        }
    }

    /* ---------------- render ---------------- */
    function setScore(el, v) {
        if (el.textContent !== String(v)) { el.textContent = String(v); bump(el); }
    }
    function setHearts(el, lives) {
        if (el.dataset.v === String(lives)) return;
        el.dataset.v = String(lives);
        let html = "";
        for (let i = 0; i < LIVES; i++) html += heartSvg(i < lives);
        el.innerHTML = html;
        bump(el);
    }
    function statusText() {
        if (!state) return "Ready";
        if (state.phase === "ready") return "Ready";
        if (state.phase === "paused") return "Paused";
        if (state.phase === "over") return "Game over";
        return "Playing";
    }
    function resultSub() {
        const st = state;
        return st.reason + " · Score " + st.score + " · Best " + best + (cheatedRun ? " · cheats" : "");
    }
    function syncUI() {
        if (restartBtn) restartBtn.hidden = false;
        if (cheatBtn) cheatBtn.classList.toggle("on", anyCheat());
        for (const k in cheatRows) {
            cheatRows[k].setAttribute("aria-pressed", String(cheats[k]));
            const em = cheatRows[k].querySelector("em");
            if (em) em.textContent = cheats[k] ? "ON" : "OFF";
        }
        if (!state) {
            statusWrap.dataset.state = "ready";
            statusEl.textContent = "Ready";
            show(ovStart); hide(ovOver); hide(ovPause); hide(ovCheats); hide(ovHelp);
            return;
        }
        const st = state;
        subEl.textContent = "Endless";
        statusWrap.dataset.state = st.phase;
        statusEl.textContent = statusText();
        setScore(scoreEl, st.score);
        setHearts(livesEl, st.lives);
        bestEl.textContent = String(best);
        ovStart.hidden = st.phase !== "ready" || cheatsOpen || helpOpen;
        ovOver.hidden = st.phase !== "over" || cheatsOpen || helpOpen;
        ovPause.hidden = st.phase !== "paused" || cheatsOpen || helpOpen;
        ovCheats.hidden = !cheatsOpen || helpOpen;
        ovHelp.hidden = !helpOpen;
        if (st.phase === "over") ovSub.textContent = resultSub();
        const paused = st.phase === "paused";
        const plabel = pauseBtn.querySelector(".gui-btn-label");
        if (plabel) plabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }
    function render() { syncUI(); }
    function renderLite() {
        if (!state) return;
        const st = state;
        statusEl.textContent = statusText();
        const on = st.phase === "playing" && st.combo >= 2 && st.comboT <= COMBO_WINDOW;
        comboChip.hidden = !on;
        if (on && comboEl.textContent !== String(st.combo)) { comboEl.textContent = String(st.combo); bump(comboChip); }
    }

    /* ---------------- drawing ---------------- */
    function drawItems() {
        if (!state) return;
        const seen = new Set();
        for (const it of state.items) {
            seen.add(it.id);
            let rec = itemEls.get(it.id);
            if (!rec) {
                const el = it.kind === "bomb" ? bombEl() : fruitEl(it.kind);
                itemsG.appendChild(el);
                rec = { el, kind: it.kind };
                itemEls.set(it.id, rec);
            }
            rec.el.setAttribute("transform", "translate(" + it.x.toFixed(1) + " " + it.y.toFixed(1) + ") rotate(" + it.angle.toFixed(1) + ")");
        }
        itemEls.forEach((rec, id) => {
            if (!seen.has(id)) { rec.el.remove(); itemEls.delete(id); }
        });
    }
    function drawTrail(dt) {
        for (let i = trail.length - 1; i >= 0; i--) {
            trail[i].t += dt;
            if (trail[i].t > TRAIL_MS) trail.splice(i, 1);
        }
        let pts = "";
        for (const p of trail) pts += p.x.toFixed(1) + "," + p.y.toFixed(1) + " ";
        trailEl.setAttribute("points", pts.trim());
    }

    /* ---------------- main loop ---------------- */
    function tick(t) {
        raf = requestAnimationFrame(tick);
        if (!lastT) lastT = t;
        let dt = (t - lastT) / 1000;
        lastT = t;
        dt = clamp(dt, 0, 0.05);
        if (state && state.phase === "playing") update(cheats.slow ? dt * 0.55 : dt);
        moveCursor(dt);
        updateEffects(dt);
        drawItems();
        drawTrail(dt);
        renderLite();
    }

    /* ---------------- wiring ---------------- */
    root.addEventListener("click", handleClick);
    boardEl.addEventListener("pointerdown", onDown);
    boardEl.addEventListener("pointermove", onMove);
    boardEl.addEventListener("pointerup", onUp);
    boardEl.addEventListener("pointercancel", onUp);
    boardEl.addEventListener("pointerleave", onUp);
    boardEl.addEventListener("contextmenu", onCtx);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVis);

    state = freshState("ready");
    render();
    raf = requestAnimationFrame(tick);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"fruit-slice"));
            cancelAnimationFrame(raf);
            raf = 0;
            root.removeEventListener("click", handleClick);
            boardEl.removeEventListener("pointerdown", onDown);
            boardEl.removeEventListener("pointermove", onMove);
            boardEl.removeEventListener("pointerup", onUp);
            boardEl.removeEventListener("pointercancel", onUp);
            boardEl.removeEventListener("pointerleave", onUp);
            boardEl.removeEventListener("contextmenu", onCtx);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            document.removeEventListener("visibilitychange", onVis);
        },
    };
}
