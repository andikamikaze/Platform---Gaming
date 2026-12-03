/* ==== JS/games/cat-crash.js ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

/*
 * CAT CRASH — Angry-Birds-inspired, 2D side-scrolling, SINGLEPLAYER.
 * Template: export META + mount(root, context).
 * Setelah edit: node tools/build-games-manifest.mjs
 */

export const META = {
    id: "cat-crash",
    name: "Cat Crash",
    category: "arcade",
    catLabel: "Arcade",
    desc: "Sling cats, topple the kennels, and knock out every dog across three arenas.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 42h40" stroke="#d6d3d1" stroke-width="3"/><path d="M10 42V26m0 4l-6-6m6 6l6-6" stroke="#78716c" stroke-width="3.5"/><circle cx="26" cy="18" r="9" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><path d="M20 12l-1.5-6 5 3M32 12l1.5-6-5 3" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><circle cx="23" cy="17" r="1.6" fill="#292524" stroke="none"/><circle cx="29" cy="17" r="1.6" fill="#292524" stroke="none"/><rect x="34" y="30" width="10" height="12" rx="2" fill="#e8cfa7" stroke="#caa06b" stroke-width="2"/><circle cx="39" cy="26" r="5" fill="#d6d3d1" stroke="#78716c" stroke-width="2"/><path d="M35 23l-2-3m10 3l2-3" stroke="#78716c" stroke-width="2"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: "catCrashBest",
};

const GAME_CSS = `
.cc-app{--cc-ink:#1f2937;--cc-muted:#64748b;--cc-line:rgba(148,163,184,.45);--cc-surface:rgba(255,255,255,.94);color:var(--cc-ink);font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}
.cc-app.game-fill > .game-panel[data-board]{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0;aspect-ratio:auto;width:100%;padding:52px 0 0;box-sizing:border-box;border:0;border-radius:12px;overflow:hidden;background:#f8fafc;user-select:none;-webkit-user-select:none}
.cc-app.game-fill > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px);aspect-ratio:auto}
.cc-app .cc-svg{display:block;flex:1 1 0;width:100%;min-height:0;height:auto;touch-action:none}
.cc-app .cc-chip{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border:1px solid var(--cc-line);border-radius:999px;background:var(--cc-surface);color:var(--cc-muted);font:700 10px/1 ui-monospace,monospace;white-space:nowrap}
.cc-app .cc-chip b{color:var(--cc-ink);font-variant-numeric:tabular-nums}
.cc-app .cc-ammo{display:inline-flex;align-items:center;gap:6px}
.cc-app .cc-ammo button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:44px;padding:4px 7px;border:1px solid var(--cc-line);border-radius:9px;background:var(--cc-surface);color:var(--cc-ink);font:700 10px/1 ui-monospace,monospace;cursor:pointer}
.cc-app .cc-ammo button:hover:not(:disabled){border-color:#4f46e5;color:#4f46e5}
.cc-app .cc-ammo button.sel{border-color:#4f46e5;background:#eef2ff;color:#4f46e5;box-shadow:0 0 0 2px rgba(79,70,229,.18)}
.cc-app .cc-ammo button:disabled{opacity:.45;cursor:not-allowed}
.cc-app .cc-ammo button .n{min-width:1ch;text-align:center;font-variant-numeric:tabular-nums}
.cc-app .cc-val{display:inline-flex;align-items:center;padding:5px 9px;border:1px solid var(--cc-line);border-radius:999px;background:var(--cc-surface);color:var(--cc-ink);font:700 10px/1 ui-monospace,monospace;font-variant-numeric:tabular-nums}
.cc-app .cc-banner{position:absolute;left:50%;top:60px;z-index:2;max-width:calc(100% - 28px);transform:translateX(-50%);pointer-events:none}
.cc-app .cc-card{padding:10px 16px;border:1px solid var(--cc-line);border-radius:12px;background:var(--cc-surface);color:var(--cc-ink);text-align:center;box-shadow:0 8px 28px rgba(15,23,42,.16)}
.cc-app .cc-card h3{margin:0;font-size:12px;font-weight:800}
.cc-app .cc-card p{margin:4px 0 0;color:var(--cc-muted);font-size:10px}
.cc-app .cc-pop{fill:#b45309;font:800 15px/1 ui-monospace,monospace;paint-order:stroke;stroke:#fff;stroke-width:3px}
.cc-app .cc-ring{opacity:.9}
.cc-app .cc-debris{opacity:.85}
.cc-app .cc-streak{opacity:.8}
@media (max-width:640px){
  .cc-app.game-fill > .game-panel[data-board]{padding-top:46px}
  .cc-app .gui-info{gap:4px}
  .cc-app .gui-info .cc-chip,.cc-app .gui-info .cc-val{padding:4px 6px;font-size:9px}
  .cc-app .cc-ammo{gap:4px}
  .cc-app .cc-ammo button{min-width:36px;padding:3px 5px}
  .cc-app .cc-banner{top:52px}
  .cc-app .cc-card{padding:8px 12px}
}
`;

export function mount(root, context = {}) {
    const { onExit = () => { } } = context;

    /* ---------- konstanta dunia (side-scrolling) ---------- */
    const VIEW_W = 960, VIEW_H = 540, WORLD_W = 1760;
    const GROUND = 470, GRAV = 980, CAP = 1250;
    const ANCHOR = { x: 150, y: 352 };
    const CAM_MAX = WORLD_W - VIEW_W;
    const CAT_KEYS = ["tabby", "zip", "chunk", "boom"];
    const CATS = {
        tabby: { r: 13, mul: 1.0, damp: 0.60, rest: 0.35, fill: "#f59e0b", line: "#b45309" },
        zip: { r: 11, mul: 0.85, damp: 0.55, rest: 0.40, fill: "#475569", line: "#1e293b" },
        chunk: { r: 17, mul: 2.2, damp: 0.82, rest: 0.15, fill: "#a8a29e", line: "#57534e" },
        boom: { r: 15, mul: 0.9, damp: 0.50, rest: 0.35, fill: "#fafaf9", line: "#64748b" },
    };
    const DOG_KINDS = {
        small: { r: 14, hp: 2, score: 500, fill: "#d6d3d1", line: "#78716c" },
        bulldog: { r: 16, hp: 4, score: 800, fill: "#a8a29e", line: "#57534e" },
        boss: { r: 18, hp: 6, score: 1500, fill: "#fbbf24", line: "#b45309", gold: true },
    };
    const MATS = {
        wood: { hp: 3, score: 50, fill: "#e8cfa7", line: "#caa06b" },
        glass: { hp: 1, score: 30, fill: "#dbeafe", line: "#93c5fd" },
        stone: { hp: 6, score: 80, fill: "#e2e8f0", line: "#94a3b8" },
    };

    /* ---------- level handcrafted (tanpa RNG geometri, dijamin solvable) ---------- */
    const B = (mat, x, y, w, h) => ({ x, y, w, h, mat, hp: MATS[mat].hp, max: MATS[mat].hp });
    const D = (kind, x, y) => ({ x, y, kind, r: DOG_KINDS[kind].r, hp: DOG_KINDS[kind].hp, max: DOG_KINDS[kind].hp });
    const LEVELS = [
        {
            name: "Warm-up Yard",
            blocks: [B("wood", 760, 390, 16, 80), B("wood", 854, 390, 16, 80), B("wood", 752, 374, 126, 16),
            B("glass", 1180, 406, 14, 64), B("glass", 1262, 406, 14, 64), B("wood", 1172, 390, 112, 16)],
            dogs: [D("small", 815, 456), D("small", 815, 360), D("bulldog", 1226, 454)]
        },
        {
            name: "Triple Kennels",
            blocks: [B("stone", 700, 406, 16, 64), B("stone", 788, 406, 16, 64), B("wood", 692, 390, 120, 16),
            B("wood", 1080, 374, 16, 96), B("wood", 1176, 374, 16, 96), B("wood", 1072, 358, 128, 16),
            B("glass", 1104, 318, 14, 40), B("glass", 1150, 318, 14, 40), B("wood", 1096, 302, 76, 16),
            B("glass", 1460, 406, 14, 64), B("glass", 1544, 406, 14, 64), B("stone", 1452, 390, 114, 16)],
            dogs: [D("small", 752, 456), D("small", 752, 376), D("bulldog", 1136, 454), D("small", 1134, 288), D("bulldog", 1509, 454)]
        },
        {
            name: "The Big Kennel",
            blocks: [B("stone", 950, 390, 20, 80), B("stone", 1150, 390, 20, 80), B("stone", 1350, 390, 20, 80), B("stone", 1580, 390, 20, 80),
            B("wood", 942, 374, 236, 16), B("wood", 1342, 374, 266, 16),
            B("wood", 1000, 310, 16, 64), B("wood", 1120, 310, 16, 64), B("wood", 992, 294, 152, 16),
            B("glass", 1400, 310, 14, 64), B("glass", 1520, 310, 14, 64), B("wood", 1392, 294, 150, 16)],
            dogs: [D("boss", 1260, 452), D("small", 1200, 456), D("small", 1050, 456), D("bulldog", 1470, 454),
            D("small", 1068, 280), D("bulldog", 1466, 278)]
        },
    ];

    /* ---------- util ---------- */
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const freshAmmo = () => ({ tabby: 1, zip: 1, chunk: 1, boom: 1 });

    let destroyed = false, gen = 0;
    const timers = new Map(), intervals = new Set();
    let cheatsOpen = false, helpOpen = true, paused = false;
    let frozen = false, freezeAt = 0, shiftMs = 0;
    const gameNow = () => (frozen ? freezeAt : Date.now()) - shiftMs;
    const later = (fn, ms) => {
        const e = { fn, due: gameNow() + ms, remain: ms, id: 0 };
        e.id = setTimeout(() => { timers.delete(e); if (!destroyed && !frozen) fn(); }, ms);
        timers.set(e, e);
        return e.id;
    };
    const every = (fn, ms) => { const id = setInterval(fn, ms); intervals.add(id); return id; };

    /* Pause / help membekukan clock game; saat resume semua anchor digeser. */
    function setFrozen(on) {
        on = Boolean(on);
        if (frozen === on) return;
        if (on) {
            frozen = true; freezeAt = Date.now();
            for (const e of timers.keys()) { clearTimeout(e.id); e.remain = Math.max(0, e.due - gameNow()); }
            stopHold(); drag = null; tap = null;
        } else {
            shiftMs += Date.now() - freezeAt;
            frozen = false; freezeAt = 0;
            for (const e of timers.keys()) {
                e.due = gameNow() + e.remain;
                e.id = setTimeout(() => { timers.delete(e); if (!destroyed && !frozen) e.fn(); }, e.remain);
            }
            lastT = 0;
        }
    }
    const refreshFreeze = () => setFrozen(paused || helpOpen);

    /* ---------- shell UI (UI kit) ---------- */
    ensureGameStyle(META.id, GAME_CSS);

    const ui = createGameShell(root, {
      prefix: "cc-app",
      dataKey: "cc",
      boardClass: "cc-panel cc-board",
      category: context.category || META.category,
      hud: { hiddenChips: ["score", "best", "wave", "hp"] },
      info: [
        { raw: `<span class="cc-chip">SCORE <b data-hud="score">0</b></span>` },
        { raw: `<span class="cc-chip"><span data-status aria-live="polite">Ready</span></span>` },
        { raw: `<span class="cc-ammo" data-ammo></span>` },
        { raw: `<b class="cc-val" data-val="angle">45°</b>` },
        { raw: `<b class="cc-val" data-val="power">62%</b>` },
      ],
      controls: [
        { icon: "arrowLeft", attrs: ' data-hold="panL" aria-label="Pan camera left" title="Pan camera left"' },
        { icon: "arrowRight", attrs: ' data-hold="panR" aria-label="Pan camera right" title="Pan camera right"' },
        { icon: "home", attrs: ' data-act="home" aria-label="Back to slingshot" title="Back to slingshot"' },
        { icon: "minus", attrs: ' data-hold="angD" aria-label="Lower angle" title="Lower angle"' },
        { icon: "plus", attrs: ' data-hold="angU" aria-label="Raise angle" title="Raise angle"' },
        { icon: "minus", attrs: ' data-hold="powD" aria-label="Less power" title="Less power"' },
        { icon: "plus", attrs: ' data-hold="powU" aria-label="More power" title="More power"' },
        { label: "Ability", variant: "gui-primary", attrs: ' data-act="ability" hidden' },
        { label: "Fire", variant: "gui-primary", attrs: ' data-act="fire"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.insertAdjacentHTML("beforeend", `
            <svg class="cc-svg" data-svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Cat Crash arena">
              <rect x="0" y="0" width="${WORLD_W}" height="${VIEW_H}" fill="#f8fafc"/>
              <g data-far></g>
              <g data-near></g>
              <g>
                <rect x="0" y="${GROUND}" width="${WORLD_W}" height="${VIEW_H - GROUND}" fill="#eceae7"/>
                <path d="M0 ${GROUND}H${WORLD_W}" stroke="#d6d3d1" stroke-width="2"/>
                <g data-sling></g>
                <g data-blocks></g>
                <g data-dogs></g>
                <g data-aim></g>
                <g data-cat></g>
                <g data-fx></g>
                <g data-marker></g>
              </g>
            </svg>`);
          const banner = mk("div", { class: "cc-banner", "data-banner": "", hidden: "" }, board);
          banner.insertAdjacentHTML("beforeend", '<div class="cc-card"><div class="cc-head"><h3 data-banner-title></h3></div><p data-banner-sub></p></div>');
          return {};
        },
      },
      overlays: {
        over: {
          title: '<span data-over-title></span>',
          body: '<p data-over-sub></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Best <b data-over-best>0</b></span><div class="gui-actions"><button class="gui-btn gui-primary" type="button" data-act="rematch">Play again</button><button class="gui-btn" type="button" data-exit>Exit</button></div></div>',
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close-cheats",
          toggles: [
            { key: "cheat", value: "ammo", label: "Infinite ammo" },
            { key: "cheat", value: "onehit", label: "One-hit KO" },
            { key: "cheat", value: "power", label: "Max power +35%" },
            { key: "cheat", value: "slow", label: "Slow motion" },
            { key: "cheat", value: "arc", label: "Long trajectory" },
          ],
          cardActions: [
            { key: "act", value: "cheat-ammo", label: "+Ammo" },
            { key: "act", value: "cheat-clear", label: "Clear" },
            { key: "act", value: "cheat-skip", label: "Skip" },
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
            { title: "Desktop", items: [
              '<span class="gui-kbd">Drag</span> the cat from the slingshot, release to launch',
              '<span class="gui-kbd">A D</span> / wheel — pan camera · <span class="gui-kbd">Home</span> — recenter',
              '<span class="gui-kbd">↑ ↓ ← →</span> or <span class="gui-kbd">W S</span> — angle / power',
              '<span class="gui-kbd">1-4</span> — pick cat · <span class="gui-kbd">Space</span> — fire / ability',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
            ] },
            { title: "Mobile", items: [
              "Drag on the arena to aim and launch, tap the flying cat for its ability",
              "Drag near the slingshot to set angle/power; pick a cat in the info panel",
            ] },
            { title: "Rules", items: [
              "Knock out every dog in three arenas before your cats run out.",
              "Heavy cats smash stone; the white cat explodes on impact.",
              "Tap a flying zip or boom cat to trigger its ability.",
              "Clear a level for a +1000 bonus plus +250 per spare cat.",
              "Singleplayer — no bot and no turns. Press C for cheats.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    const $ = (s, r) => (r || root).querySelector(s);
    /* UI-kit alias: standar tombol memakai data-act seperti game lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => { b.dataset.act = b.dataset.uiAction; });
    const board = $("[data-board]"), svg = $("[data-svg]");
    const farG = $("[data-far]"), nearG = $("[data-near]"), slingG = $("[data-sling]");
    const blocksG = $("[data-blocks]"), dogsG = $("[data-dogs]"), aimG = $("[data-aim]");
    const catG = $("[data-cat]"), fxG = $("[data-fx]"), markerG = $("[data-marker]");
    const banner = $("[data-banner]"), bannerT = $("[data-banner-title]"), bannerS = $("[data-banner-sub]");
    const over = $('[data-ov="over"]'), overT = $("[data-over-title]"), overS = $("[data-over-sub]"), overBest = $("[data-over-best]");
    const cheatOv = $('[data-ov="cheat"]'), pauseOv = $('[data-ov="pause"]'), helpOv = $('[data-ov="help"]');
    const pauseBtn = $("[data-pause]");
    const ammoWrap = $("[data-ammo]"), fireBtn = $('[data-act="fire"]'), abilityBtn = $('[data-act="ability"]');
    const statusEl = $("[data-status]");
    const hud = {
        level: $('[data-hud="level"]'), score: $('[data-hud="score"]'),
    };
    const valAngle = $('[data-val="angle"]'), valPower = $('[data-val="power"]');

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        refreshFreeze();
        syncOverlays();
    }
    function setPause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        refreshFreeze();
        syncOverlays();
    }
    function syncOverlays() {
        const result = Boolean(state && state.phase === "over");
        over.hidden = !result || cheatsOpen || helpOpen || paused;
        cheatOv.hidden = !cheatsOpen || helpOpen;
        pauseOv.hidden = !paused || cheatsOpen || helpOpen;
        helpOv.hidden = !helpOpen;
        const label = pauseBtn.querySelector(".gui-btn-label");
        if (label) label.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
    }

    /* ---------- state & lokal ---------- */
    let state = null;
    let camX = 0, camTarget = 0;
    let localAim = { angle: 45, power: 0.62 };
    let localSel = "tabby";
    let drag = null, tap = null, holdId = null;
    let raf = null, lastT = 0;
    let flightT = 0, fuse = -1;
    const cheats = { ammo: false, onehit: false, power: false, slow: false, arc: false };

    const freeAmmo = () => cheats.ammo;
    const hasAmmo = () => freeAmmo() || CAT_KEYS.some((k) => state.ammo[k] > 0);
    const firstAvail = () => CAT_KEYS.find((k) => state.ammo[k] > 0) || "tabby";

    /* ---------- fisika ---------- */
    const damageOf = (speed, type) =>
        cheats.onehit ? 99 : Math.max(1, Math.round(Math.max(1, Math.floor(speed / 80)) * CATS[type].mul));
    const reflect = (vx, vy, nx, ny, rest) => {
        const dot = vx * nx + vy * ny;
        return { vx: vx - (1 + rest) * dot * nx, vy: vy - (1 + rest) * dot * ny };
    };
    function resolveRect(c, b) {
        const nx = clamp(c.x, b.x, b.x + b.w), ny = clamp(c.y, b.y, b.y + b.h);
        const dx = c.x - nx, dy = c.y - ny, d = Math.hypot(dx, dy);
        if (d > c.r) return null;
        if (d > 1e-6) { const p = c.r - d + 0.5, ux = dx / d, uy = dy / d; c.x += ux * p; c.y += uy * p; return { x: ux, y: uy }; }
        const l = c.x - b.x, r = b.x + b.w - c.x, t = c.y - b.y, bo = b.y + b.h - c.y, m = Math.min(l, r, t, bo);
        if (m === l) { c.x = b.x - c.r - 0.5; return { x: -1, y: 0 }; }
        if (m === r) { c.x = b.x + b.w + c.r + 0.5; return { x: 1, y: 0 }; }
        if (m === t) { c.y = b.y - c.r - 0.5; return { x: 0, y: -1 }; }
        c.y = b.y + b.h + c.r + 0.5; return { x: 0, y: 1 };
    }

    /* ---------- FX (pure SVG) ---------- */
    const svgNode = (html, life) => {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.innerHTML = html; fxG.appendChild(g);
        later(() => { if (g.parentNode) g.parentNode.removeChild(g); }, life);
    };
    const debris = (x, y, w, h, color) => {
        let s = "";
        for (let i = 0; i < 4; i++)
            s += `<rect class="cc-debris" x="${(x + Math.random() * w).toFixed(1)}" y="${(y + Math.random() * h).toFixed(1)}" width="7" height="7" rx="1.5" fill="${color}"/>`;
        svgNode(s, 650);
    };
    const pop = (x, y, txt) => svgNode(`<text class="cc-pop" x="${x}" y="${y}" text-anchor="middle">+${txt}</text>`, 850);
    const ring = (x, y) => svgNode(`<circle class="cc-ring" cx="${x}" cy="${y}" r="46" fill="none" stroke="#f59e0b" stroke-width="5"/>`, 500);
    const streak = (x, y, ang) => svgNode(`<path class="cc-streak" d="M${x} ${y}l${-Math.cos(ang) * 42} ${Math.sin(ang) * 42}" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>`, 450);

    /* ---------- damage & skor ---------- */
    function damageBlock(b, dmg) {
        b.hp -= dmg; b.cool = 0.12;
        if (b.hp <= 0 && !b.dead) {
            b.dead = true; state.score += MATS[b.mat].score;
            debris(b.x, b.y, b.w, b.h, MATS[b.mat].fill); pop(b.x + b.w / 2, b.y, MATS[b.mat].score);
            renderBlocks(); renderHud();
        }
    }
    function damageDog(d, dmg) {
        d.hp -= dmg; d.cool = 0.12;
        if (d.hp <= 0 && !d.dead) {
            d.dead = true; state.score += DOG_KINDS[d.kind].score;
            debris(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2, DOG_KINDS[d.kind].fill); pop(d.x, d.y - d.r, DOG_KINDS[d.kind].score);
            renderDogs(); renderHud();
        }
    }
    function explode(x, y) {
        ring(x, y);
        for (const b of state.blocks) {
            if (b.dead) continue;
            const d = Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y);
            if (d < 140) damageBlock(b, Math.max(2, Math.ceil(7 * (1 - d / 140))));
        }
        for (const d of state.dogs) {
            if (d.dead) continue;
            const dist = Math.hypot(d.x - x, d.y - y);
            if (dist < 130) damageDog(d, Math.max(2, Math.ceil(6 * (1 - dist / 140))));
        }
    }
    function triggerAbility() {
        const c = state.cat;
        if (!c || c.used) return;
        if (c.type === "zip") {
            c.used = true;
            const sp = Math.hypot(c.vx, c.vy) || 1, k = Math.min(1500 / sp, 1.55);
            streak(c.x, c.y, Math.atan2(c.vy, c.vx));
            c.vx *= k; c.vy *= k;
        } else if (c.type === "boom") {
            c.used = true;
            const { x, y } = c;
            state.cat = null; explode(x, y); endFlight();
        }
    }

    /* ---------- alur pertandingan (singleplayer) ---------- */
    function newMatch() {
        gen++;
        state = {
            v: 1, phase: "aim", level: 0, score: 0,
            blocks: [], dogs: [], cat: null,
            aim: { angle: 45, power: 0.62, cat: "tabby" },
            msg: "", winner: null,
        };
        startLevel(0);
    }

    function startLevel(li) {
        gen++;
        const L = LEVELS[li];
        state.level = li;
        state.blocks = L.blocks.map((b) => ({ ...b, dead: false, cool: 0 }));
        state.dogs = L.dogs.map((d) => ({ ...d, dead: false, cool: 0 }));
        state.ammo = freshAmmo();
        state.phase = "aim"; state.cat = null; state.msg = "";
        fuse = -1; flightT = 0;
        localAim = { angle: 45, power: 0.62 }; localSel = firstAvail();
        camTarget = 0;
        renderAll();
        showBanner(`Level ${li + 1} — ${L.name}`, "Good luck!", 1500);
    }

    function showBanner(title, subTxt, ms) {
        bannerT.textContent = title; bannerS.textContent = subTxt; banner.hidden = false;
        const g = gen; later(() => { if (g === gen) banner.hidden = true; }, ms);
    }

    function doLaunch(angle, power, type) {
        const cap = CAP * (cheats.power ? 1.35 : 1);
        const th = (angle * Math.PI) / 180, v = power * cap;
        const dir = { x: Math.cos(th), y: -Math.sin(th) }, pull = power * 46;
        state.cat = {
            x: ANCHOR.x - dir.x * pull, y: ANCHOR.y - dir.y * pull,
            vx: dir.x * v, vy: dir.y * v, type, r: CATS[type].r, used: false
        };
        state.aim = { angle, power, cat: type };
        state.phase = "flight"; flightT = 0; fuse = -1;
        banner.hidden = true;
        renderAll();
    }

    function endFlight() {
        if (state.phase !== "flight") return;
        state.phase = "resolve";
        renderAll();
        const g = gen; later(() => { if (g === gen) resolveTurn(); }, 550);
    }

    function resolveTurn() {
        state.cat = null;
        const cleared = state.dogs.every((d) => d.dead);
        if (cleared || !hasAmmo()) { finishLevel(cleared); return; }
        state.phase = "aim";
        localAim = { angle: 45, power: 0.62 };
        localSel = firstAvail();
        camTarget = 0;
        renderAll();
    }

    function finishLevel(cleared) {
        gen++;
        state.phase = "levelend"; state.cat = null;
        let subTxt;
        if (cleared) {
            state.score += 1000;
            state.score += 250 * CAT_KEYS.reduce((n, k) => n + state.ammo[k], 0);
            subTxt = `Clear bonus +1000 · spare ammo +250 each`;
        } else subTxt = `${state.dogs.filter((d) => !d.dead).length} dog(s) survived`;
        state.msg = subTxt;
        if (!cleared) { gameOver(false); return; }
        renderAll();
        showBanner(`Level ${state.level + 1} cleared`, subTxt, 1800);
        const g = gen;
        later(() => { if (g !== gen) return; state.level < LEVELS.length - 1 ? startLevel(state.level + 1) : gameOver(true); }, 1900);
    }

    function gameOver(finished) {
        gen++;
        state.phase = "over"; state.cat = null; banner.hidden = true;
        overT.textContent = finished ? "All dogs knocked out!" : "Out of ammo";
        overS.textContent = `Final score ${state.score}`;
        try {
            const prev = Number(localStorage.getItem(META.bestKey)) || 0;
            overBest.textContent = Math.max(prev, state.score);
            if (state.score > prev) localStorage.setItem(META.bestKey, String(state.score));
        } catch { }
        renderAll();
    }

    /* ---------- aksi ---------- */
    function applyAction(a) {
        if (!state || !a) return;
        if (a.t === "restart") { newMatch(); return; }
        if (a.t === "launch") {
            if (state.phase !== "aim") return;
            const free = freeAmmo();
            if (state.ammo[a.cat] <= 0 && !free) return;
            const angle = clamp(Number(a.angle) || 45, 2, 88);
            const power = clamp(Number(a.power) || 0.5, 0.12, 1);
            if (!free) state.ammo[a.cat]--;
            doLaunch(angle, power, a.cat);
        } else if (a.t === "ability") {
            if (state.phase !== "flight" || !state.cat || state.cat.used) return;
            triggerAbility();
        }
    }
    const submitAction = (a) => applyAction(a);

    /* ---------- simulasi ---------- */
    function sim(dt) {
        if (!state.cat) return;
        dt *= cheats.slow ? 0.45 : 1;
        flightT += dt;
        const SUB = 4, h = dt / SUB;
        for (let k = 0; k < SUB; k++) {
            const c = state.cat;
            if (!c) return;
            c.x += c.vx * h; c.y += c.vy * h; c.vy += GRAV * h;
            const T = CATS[c.type];
            for (const b of state.blocks) {
                if (b.dead) continue;
                b.cool = Math.max(0, b.cool - h);
                const n = resolveRect(c, b);
                if (!n) continue;
                const speed = Math.hypot(c.vx, c.vy);
                if (b.cool <= 0) damageBlock(b, damageOf(speed, c.type));
                if (c.vx * n.x + c.vy * n.y < 0) {
                    const v2 = reflect(c.vx, c.vy, n.x, n.y, T.rest);
                    c.vx = v2.vx * T.damp; c.vy = v2.vy * T.damp;
                }
                if (c.type === "boom" && fuse < 0) fuse = 0.3;
                break;
            }
            for (const d of state.dogs) {
                if (d.dead) continue;
                d.cool = Math.max(0, d.cool - h);
                const dx = c.x - d.x, dy = c.y - d.y, dist = Math.hypot(dx, dy), rr = c.r + d.r;
                if (dist >= rr) continue;
                const ux = dist > 1e-6 ? dx / dist : 0, uy = dist > 1e-6 ? dy / dist : -1;
                c.x = d.x + ux * (rr + 0.5); c.y = d.y + uy * (rr + 0.5);
                const speed = Math.hypot(c.vx, c.vy);
                if (d.cool <= 0) damageDog(d, damageOf(speed, c.type));
                if (c.vx * ux + c.vy * uy < 0) {
                    const v2 = reflect(c.vx, c.vy, ux, uy, 0.45);
                    c.vx = v2.vx * 0.65; c.vy = v2.vy * 0.65;
                }
                if (c.type === "boom" && fuse < 0) fuse = 0.3;
                break;
            }
            if (c.y >= GROUND - c.r) {
                c.y = GROUND - c.r;
                if (c.vy > 0) { c.vy = -c.vy * 0.3; c.vx *= 0.72; }
                if (c.type === "boom" && fuse < 0 && Math.abs(c.vy) > 60) fuse = 0.3;
            }
            if (c.type === "boom" && fuse >= 0) {
                fuse -= h;
                if (fuse <= 0) { const { x, y } = c; state.cat = null; explode(x, y); endFlight(); return; }
            }
        }
        const c = state.cat;
        if (!c) return;
        const sp = Math.hypot(c.vx, c.vy);
        if ((sp < 60 && c.y >= GROUND - c.r - 1) || flightT > 9 || c.x < -40 || c.x > WORLD_W + 40) endFlight();
    }

    /* ---------- render ---------- */
    function renderStatic() {
        slingG.innerHTML =
            `<path d="M${ANCHOR.x} ${GROUND}V${ANCHOR.y + 12}M${ANCHOR.x - 12} ${ANCHOR.y}L${ANCHOR.x} ${ANCHOR.y + 12}L${ANCHOR.x + 12} ${ANCHOR.y}" stroke="#78716c" stroke-width="7" stroke-linecap="round" fill="none"/>`;
        let far = `<circle cx="820" cy="86" r="30" fill="#fde68a"/>`;
        for (const [cx, cy, w] of [[240, 120, 90], [620, 90, 120], [1120, 130, 100], [1520, 95, 130]])
            far += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="18" fill="#ffffff" stroke="#eef2f7" stroke-width="2"/>`;
        far += `<path d="M0 ${GROUND}Q300 300 620 ${GROUND}T1300 ${GROUND}T1760 ${GROUND}V${GROUND}H0Z" fill="#f1f5f9"/>`;
        farG.innerHTML = far;
        nearG.innerHTML = `<path d="M0 ${GROUND}Q420 350 860 ${GROUND}T1760 ${GROUND}V${GROUND}H0Z" fill="#e9edf2"/>`;
    }
    function renderBlocks() {
        if (!state) { blocksG.innerHTML = ""; return; }
        blocksG.innerHTML = state.blocks.map((b) => {
            if (b.dead) return "";
            const M = MATS[b.mat], hurt = b.hp < b.max;
            return `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="2" fill="${M.fill}" stroke="${M.line}" stroke-width="1.6" opacity="${b.mat === "glass" ? 0.8 : 1}"/>` +
                (hurt ? `<path d="M${b.x + 3} ${b.y + b.h - 3}L${b.x + b.w - 3} ${b.y + 3}" stroke="${M.line}" stroke-width="1.2" opacity=".7"/>` : "");
        }).join("");
    }
    function dogSVG(d) {
        const K = DOG_KINDS[d.kind];
        let s = `<g transform="translate(${d.x} ${d.y})">`;
        s += `<path d="M${-d.r * 0.7} ${-d.r * 0.55}q-5 -7 -9 -2M${d.r * 0.7} ${-d.r * 0.55}q5 -7 9 -2" fill="none" stroke="${K.line}" stroke-width="3" stroke-linecap="round"/>`;
        s += `<circle r="${d.r}" fill="${K.fill}" stroke="${K.line}" stroke-width="2"/>`;
        if (K.gold) s += `<path d="M-8 ${-d.r - 1}l3 -6 5 4 5 -4 3 6z" fill="#f59e0b" stroke="#b45309" stroke-width="1.4" stroke-linejoin="round"/>`;
        s += `<circle cx="${-d.r * 0.32}" cy="-2" r="1.8" fill="#292524"/><circle cx="${d.r * 0.32}" cy="-2" r="1.8" fill="#292524"/>`;
        s += `<ellipse cx="0" cy="${d.r * 0.35}" rx="4.5" ry="3.2" fill="${K.line}"/>`;
        if (d.hp < d.max) s += `<rect x="${-d.r}" y="${-d.r - 8}" width="${d.r * 2}" height="3" rx="1.5" fill="#e7e5e4"/><rect x="${-d.r}" y="${-d.r - 8}" width="${(d.r * 2 * d.hp) / d.max}" height="3" rx="1.5" fill="#ef4444"/>`;
        return s + "</g>";
    }
    function renderDogs() {
        dogsG.innerHTML = state ? state.dogs.filter((d) => !d.dead).map(dogSVG).join("") : "";
    }
    function catSVG(x, y, angle, type) {
        const T = CATS[type], r = T.r;
        let s = `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(angle || 0).toFixed(1)})">`;
        s += `<path d="M${-r * 0.7} 2q-9 4-6 10" fill="none" stroke="${T.line}" stroke-width="3" stroke-linecap="round"/>`;
        s += `<circle r="${r}" fill="${T.fill}" stroke="${T.line}" stroke-width="2"/>`;
        s += `<path d="M${-r * 0.7} ${-r * 0.4}l-2 -7 6 3zM${r * 0.7} ${-r * 0.4}l2 -7 -6 3z" fill="${T.fill}" stroke="${T.line}" stroke-width="2" stroke-linejoin="round"/>`;
        s += `<circle cx="-4" cy="-1" r="1.8" fill="#0b1020"/><circle cx="4" cy="-1" r="1.8" fill="#0b1020"/>`;
        s += `<path d="M-3 4q3 2.5 6 0" fill="none" stroke="#0b1020" stroke-width="1.6" stroke-linecap="round"/>`;
        if (type === "boom") s += `<path d="M0 ${-r}q2 -5 5 -6" fill="none" stroke="#64748b" stroke-width="2"/><circle cx="5" cy="${-r - 6}" r="2" fill="#f59e0b"/>`;
        if (type === "chunk") s += `<path d="M-6 6q6 4 12 0" fill="none" stroke="${T.line}" stroke-width="1.6"/>`;
        return s + "</g>";
    }
    const aimActive = () => state && state.phase === "aim";
    const pullPos = (a) => {
        const th = (a.angle * Math.PI) / 180, p = a.power * 46;
        return { x: ANCHOR.x - Math.cos(th) * p, y: ANCHOR.y + Math.sin(th) * p };
    };
    function renderAim() {
        if (!aimActive()) { aimG.innerHTML = ""; return; }
        const pp = pullPos(localAim);
        const cap = CAP * (cheats.power ? 1.35 : 1);
        const th = (localAim.angle * Math.PI) / 180, v = localAim.power * cap;
        let s = `<path d="M${ANCHOR.x - 12} ${ANCHOR.y}L${pp.x.toFixed(1)} ${pp.y.toFixed(1)}L${ANCHOR.x + 12} ${ANCHOR.y}" stroke="#ef4444" stroke-width="3" fill="none" stroke-linecap="round"/>`;
        let p = { x: pp.x, y: pp.y, vx: Math.cos(th) * v, vy: -Math.sin(th) * v };
        const n = cheats.arc ? 70 : 26;
        for (let i = 0; i < n; i++) {
            p = { x: p.x + p.vx * 0.05, y: p.y + p.vy * 0.05, vx: p.vx, vy: p.vy + GRAV * 0.05 };
            if (p.y > GROUND - 4) break;
            s += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${Math.max(1.4, 3 - i * 0.06).toFixed(1)}" fill="#a8a29e" opacity=".65"/>`;
        }
        aimG.innerHTML = s;
    }
    function renderCat() {
        if (!state) { catG.innerHTML = ""; return; }
        if ((state.phase === "flight" || state.phase === "resolve") && state.cat) {
            const c = state.cat;
            catG.innerHTML = catSVG(c.x, c.y, (Math.atan2(c.vy, c.vx) * 180) / Math.PI + 90, c.type);
        } else if (aimActive()) {
            const pp = pullPos(localAim);
            catG.innerHTML = catSVG(pp.x, pp.y, 0, localSel);
        } else catG.innerHTML = "";
    }
    function renderMarker() {
        const c = state && state.cat;
        markerG.innerHTML = c && c.y < 6 && state.phase === "flight"
            ? `<path d="M${clamp(c.x, camX + 16, camX + VIEW_W - 16)} 8l-7 12h14z" fill="#78716c"/>` : "";
    }
    function renderHud() {
        if (!state) { statusEl.textContent = "Loading…"; return; }
        hud.level.textContent = state.level + 1;
        hud.score.textContent = state.score;
        statusEl.textContent =
            state.phase === "aim" ? "Your turn"
                : state.phase === "flight" ? "In flight"
                    : state.phase === "levelend" ? state.msg || "Level over"
                        : state.phase === "over" ? overT.textContent : "…";
    }
    function renderAmmo() {
        if (!state) { ammoWrap.innerHTML = ""; return; }
        ammoWrap.innerHTML = CAT_KEYS.map((k) => {
            const T = CATS[k], n = state.ammo[k];
            const sel = k === localSel ? " sel" : "";
            const dis = state.phase !== "aim" || (n <= 0 && !freeAmmo()) ? " disabled" : "";
            return `<button type="button" class="${sel}" data-cat="${k}"${dis} aria-label="${k}">
        <svg width="20" height="20" viewBox="-12 -14 24 26"><circle r="9" fill="${T.fill}" stroke="${T.line}" stroke-width="1.6"/><path d="M-6 -4l-1.5 -5 4 2M6 -4l1.5 -5 -4 2" fill="${T.fill}" stroke="${T.line}" stroke-width="1.4"/></svg>
        <span class="n">${freeAmmo() ? "∞" : n}</span></button>`;
        }).join("");
    }
    function renderControls() {
        const valA = Math.round(localAim.angle), valP = Math.round(localAim.power * 100);
        valAngle.textContent = `${valA}°`;
        valPower.textContent = `${valP}%`;
        fireBtn.disabled = !(state && state.phase === "aim" &&
            (state.ammo[localSel] > 0 || freeAmmo()));
        const c = state && state.cat;
        abilityBtn.hidden = !(state && state.phase === "flight" && c && !c.used &&
            (c.type === "zip" || c.type === "boom"));
    }
    function renderAll() { renderBlocks(); renderDogs(); renderHud(); renderAmmo(); renderControls(); syncOverlays(); }

    /* ---------- kamera & loop ---------- */
    function applyCamera(dt) {
        const c = state && state.cat;
        if (state && state.phase === "flight" && c) camTarget = clamp(c.x - VIEW_W * 0.4, 0, CAM_MAX);
        camX += (camTarget - camX) * Math.min(1, dt * 6);
        if (Math.abs(camX - camTarget) < 0.5) camX = camTarget;
        svg.setAttribute("viewBox", `${camX.toFixed(1)} 0 ${VIEW_W} ${VIEW_H}`);
        farG.setAttribute("transform", `translate(${(camX * 0.75).toFixed(1)} 0)`);
        nearG.setAttribute("transform", `translate(${(camX * 0.45).toFixed(1)} 0)`);
    }
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (frozen) { lastT = 0; return; }
        if (!lastT) { lastT = t; return; }
        const dt = Math.min(0.033, (t - lastT) / 1000);
        lastT = t;
        if (!state) return;
        if (state.phase === "flight") sim(dt);
        applyCamera(dt);
        renderCat(); renderAim(); renderMarker();
    }

    /* ---------- input: mouse / touch ---------- */
    const toBoard = (e) => {
        const r = svg.getBoundingClientRect();
        const scale = Math.min(r.width / VIEW_W, r.height / VIEW_H) || 1;
        const ox = r.left + (r.width - VIEW_W * scale) / 2;
        const oy = r.top + (r.height - VIEW_H * scale) / 2;
        return { x: camX + (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
    };
    const onDown = (e) => {
        if (!state || frozen) return;
        e.preventDefault();
        const p = toBoard(e);
        if (state.phase === "flight" && state.cat) tap = { x: p.x, y: p.y, moved: false };
        else if (state.phase === "aim" && Math.hypot(p.x - ANCHOR.x, p.y - ANCHOR.y) < 130)
            drag = { mode: "aim", sx: p.x, sy: p.y, cx: p.x, cy: p.y };
        else drag = { mode: "pan", sx: e.clientX, camStart: camTarget };
        svg.setPointerCapture && svg.setPointerCapture(e.pointerId);
    };
    const onMove = (e) => {
        const p = toBoard(e);
        if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 8) tap.moved = true;
        if (!drag) return;
        if (drag.mode === "aim") {
            drag.cx = p.x; drag.cy = p.y;
            const dx = p.x - drag.sx, dy = p.y - drag.sy, d = Math.hypot(dx, dy);
            if (d > 6) {
                localAim = { angle: clamp((Math.atan2(dy, -dx) * 180) / Math.PI, 2, 88), power: clamp(d / 220, 0, 1) };
                renderControls();
            }
        } else {
            const r = svg.getBoundingClientRect();
            const scale = Math.min(r.width / VIEW_W, r.height / VIEW_H) || 1;
            camTarget = clamp(drag.camStart - (e.clientX - drag.sx) / scale, 0, CAM_MAX);
            camX = camTarget;
        }
    };
    const onUp = () => {
        if (tap) { if (!tap.moved) submitAction({ t: "ability" }); tap = null; }
        if (drag && drag.mode === "aim" && Math.hypot(drag.cx - drag.sx, drag.cy - drag.sy) >= 14 && localAim.power >= 0.12)
            submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel });
        drag = null;
    };
    const onWheel = (e) => { if (frozen) return; e.preventDefault(); camTarget = clamp(camTarget + (e.deltaY + e.deltaX) * 0.5, 0, CAM_MAX); };
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("pointercancel", onUp);
    svg.addEventListener("wheel", onWheel, { passive: false });

    /* ---------- input: keyboard (desktop) ---------- */
    const onKey = (e) => {
        if (destroyed || !state || !root.isConnected) return;
        if (e.target && e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
        const k = e.key;
        /* prioritas: help → cheats → pause/Escape → aksi game */
        if (k === "h" || k === "H") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" || k === "C") {
            if (!helpOpen) { cheatsOpen = !cheatsOpen; syncOverlays(); }
            e.preventDefault(); return;
        }
        if (k === "p" || k === "P" || k === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { cheatsOpen = false; syncOverlays(); }
            else setPause();
            e.preventDefault(); return;
        }
        if (k === "r" || k === "R") {
            if (!frozen && !cheatsOpen) submitAction({ t: "restart" });
            e.preventDefault(); return;
        }
        if (helpOpen || cheatsOpen || paused) return;
        const mine = state.phase === "aim";
        const aimStep = (da, dp) => { if (!mine) return; localAim = { angle: clamp(localAim.angle + da, 2, 88), power: clamp(localAim.power + dp, 0.12, 1) }; renderControls(); e.preventDefault(); };
        if (k === "ArrowUp" || k === "w" || k === "W") aimStep(2, 0);
        else if (k === "ArrowDown" || k === "s" || k === "S") aimStep(-2, 0);
        else if (k === "ArrowRight") aimStep(0, 0.04);
        else if (k === "ArrowLeft") aimStep(0, -0.04);
        else if (k === "a" || k === "A") { camTarget = clamp(camTarget - 60, 0, CAM_MAX); e.preventDefault(); }
        else if (k === "d" || k === "D") { camTarget = clamp(camTarget + 60, 0, CAM_MAX); e.preventDefault(); }
        else if (k === " ") {
            e.preventDefault();
            if (state.phase === "flight" && state.cat) submitAction({ t: "ability" });
            else if (mine && !fireBtn.disabled) submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel });
        }
        else if (k >= "1" && k <= "4") { const c = CAT_KEYS[Number(k) - 1]; if (mine && (state.ammo[c] > 0 || freeAmmo())) { localSel = c; renderAmmo(); renderControls(); } }
        else if (k === "Home") camTarget = 0;
    };
    window.addEventListener("keydown", onKey);

    /* ---------- input: virtual buttons (mobile & mouse) ---------- */
    const holdStep = (k) => {
        if (!state || frozen) return;
        const mine = state.phase === "aim";
        if (k === "panL") camTarget = clamp(camTarget - 40, 0, CAM_MAX);
        else if (k === "panR") camTarget = clamp(camTarget + 40, 0, CAM_MAX);
        else if (!mine) return;
        else if (k === "angU") localAim.angle = clamp(localAim.angle + 2, 2, 88);
        else if (k === "angD") localAim.angle = clamp(localAim.angle - 2, 2, 88);
        else if (k === "powU") localAim.power = clamp(localAim.power + 0.04, 0.12, 1);
        else if (k === "powD") localAim.power = clamp(localAim.power - 0.04, 0.12, 1);
        renderControls();
    };
    const stopHold = () => { if (holdId != null) { clearInterval(holdId); intervals.delete(holdId); holdId = null; } };
    const onHoldDown = (e) => {
        const b = e.target.closest("[data-hold]");
        if (!b || frozen) return;
        e.preventDefault();
        stopHold(); holdStep(b.dataset.hold);
        holdId = every(() => holdStep(b.dataset.hold), 70);
    };
    root.addEventListener("pointerdown", onHoldDown);
    window.addEventListener("pointerup", stopHold);

    /* ---------- klik & cheat ---------- */
    function handleClick(e) {
        if (e.target.closest("[data-exit]")) { onExit(); return; }
        if (e.target.closest("[data-help]")) { toggleHelp(); return; }
        if (e.target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (e.target.closest("[data-close-cheats]")) { cheatsOpen = false; syncOverlays(); return; }
        if (e.target.closest("[data-pause]")) { setPause(); return; }
        if (e.target.closest("[data-resume]")) { setPause(false); return; }
        if (e.target.closest("[data-restart]") || e.target.closest('[data-act="rematch"]')) { submitAction({ t: "restart" }); return; }
        if (e.target.closest("[data-cheats]")) {
            if (helpOpen) toggleHelp(false);
            cheatsOpen = !cheatsOpen;
            syncOverlays();
            return;
        }
        const cheatToggle = e.target.closest('[data-ov="cheat"] [data-cheat]');
        if (cheatToggle) {
            const k = cheatToggle.dataset.cheat;
            if (k in cheats) {
                cheats[k] = !cheats[k];
                cheatToggle.classList.toggle("on", cheats[k]);
                const em = cheatToggle.querySelector("em");
                if (em) em.textContent = cheats[k] ? "ON" : "OFF";
            }
            return;
        }
        if (helpOpen || frozen || !state) return;
        const catBtn = e.target.closest("[data-cat]");
        if (catBtn) { localSel = catBtn.dataset.cat; renderAmmo(); renderControls(); return; }
        const b = e.target.closest("[data-act]");
        if (!b) return;
        const a = b.dataset.act;
        if (a === "fire") { if (!cheatsOpen && !fireBtn.disabled) submitAction({ t: "launch", angle: localAim.angle, power: localAim.power, cat: localSel }); }
        else if (a === "ability") { if (!cheatsOpen) submitAction({ t: "ability" }); }
        else if (a === "home") { if (!cheatsOpen) camTarget = 0; }
        else if (a === "cheat-ammo") { CAT_KEYS.forEach((k) => state.ammo[k]++); renderAmmo(); renderControls(); }
        else if (a === "cheat-clear" && state.phase === "aim") {
            state.dogs.forEach((d) => { if (!d.dead) damageDog(d, 99); });
            finishLevel(true);
        }
        else if (a === "cheat-skip" && state.phase === "aim") finishLevel(false);
    }
    const onChange = (e) => {
        const c = e.target.closest("[data-cheat]");
        if (c) cheats[c.dataset.cheat] = c.checked;
    };
    root.addEventListener("click", handleClick);
    root.addEventListener("change", onChange);

    /* ---------- init ---------- */
    renderStatic();
    renderAll();
    refreshFreeze();
    syncOverlays();
    newMatch();
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
            destroyed = true; gen++;
            if (raf) cancelAnimationFrame(raf);
            timers.forEach((e) => clearTimeout(e.id)); timers.clear();
            intervals.forEach(clearInterval); intervals.clear();
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("pointerup", stopHold);
            root.removeEventListener("pointerdown", onHoldDown);
            root.removeEventListener("click", handleClick);
            root.removeEventListener("change", onChange);
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}
