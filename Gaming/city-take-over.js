/* ==== GAME: city-take-over.js ==== */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- city-take-over (.ct-) ---- */
.ct-app.game-fill{display:flex;flex-direction:column;gap:10px;width:100%;min-height:0;font-variant-numeric:tabular-nums}
.ct-panel[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:min(100%,calc((100dvh - 290px) * 800 / 520));max-width:100%;min-height:300px;margin:0 auto;aspect-ratio:800/520;padding:54px 8px 8px;box-sizing:border-box;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:#0b1220}
.ct-app.game-fill > .ct-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.ct-map{display:block;width:100%;height:100%;touch-action:none;-webkit-user-select:none;user-select:none}
.ct-panel:has(.gui-ov:not([hidden])) .ct-map{position:absolute;inset:0;width:100%;height:100%}
.ct-city{cursor:pointer}
.ct-map.dragging .ct-city{cursor:grabbing}
.ct-hit{fill:#0f172a;fill-opacity:0;pointer-events:all}
.ct-stars,.ct-star{pointer-events:none}
.ct-star{stroke:#0b1220;stroke-width:.7px;paint-order:stroke;stroke-linejoin:round}
.ct-u{fill:#f8fafc;font:700 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;pointer-events:none}
.ct-tn,.ct-fx{font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;paint-order:stroke;stroke:#0b1220;stroke-width:3px;stroke-linejoin:round;pointer-events:none}
.ct-path,.ct-aim,.ct-selring{fill:none;pointer-events:none}
.ct-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);flex:none}
.ct-dim{opacity:.7}
.ct-why{margin:0;font:600 11px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.ct-app [data-over-title].win{color:var(--gui-green)}
.ct-app [data-over-title].lose{color:var(--gui-red)}
@media (max-width:640px){
  .ct-panel[data-board]{border-radius:10px;padding-top:72px}
  .ct-app.game-fill > .ct-panel[data-board]:not(:has(.gui-ov:not([hidden]))){flex:0 0 auto;aspect-ratio:800/520}
  .ct-app.game-fill > .ct-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
  .ct-u{font-size:20px}
  .ct-tn,.ct-fx{font-size:16px}
}
`;


export const META = {
    id: "city-take-over", // harus sama dengan nama file (tanpa .js)
    name: "City Take Over",
    category: "strategy",
    catLabel: "Strategy",
    desc: "Duel 1v1: kembangkan kotamu, upgrade, dan sapu habis lawan dari peta.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="6" fill="#0b1220"/><circle cx="14" cy="34" r="8" fill="#38bdf8"/><circle cx="34" cy="14" r="8" fill="#f87171"/><path d="M21 28l7-7" stroke="#94a3b8" stroke-dasharray="3 3"/><circle cx="24" cy="25" r="2" fill="#38bdf8" stroke="none"/><circle cx="27" cy="22" r="2" fill="#38bdf8" stroke="none"/></svg>',
    bg: ["#475569", "#1e293b"],
};

/* =========================================================
   PURE LOGIC — semua state serializable (aman untuk Firebase)
   ========================================================= */
const W = 800, H = 520;                        // area gameplay lebih luas (800x520)
const MAX_STARS = 5;                           // 1..5 bintang (level internal 0..4)
const RADII = [14, 17, 21, 25, 30];            // radius per level kota (0..4)
const RATES = [0.5, 0.75, 1.05, 1.4, 1.9];      // produksi pasukan/detik
const UPCOST = [20, 25, 35, 50];               // biaya upgrade 1->2->3->4->5 bintang
const CAPS = [80, 150, 250, 360, 500];         // kapasitas pasukan per kota, maks 500
const capOf = (s) => CAPS[Math.min(s, MAX_STARS - 1)];
const STAR_PATH = "M0 -3.1 L0.8 -1.09 L2.95 -0.96 L1.28 0.42 L1.82 2.51 L0 1.35 L-1.82 2.51 L-1.28 0.42 L-2.95 -0.96 L-0.8 -1.09 Z";
const SPEED = 55;                       // kecepatan pasukan (lebih lambat)
const RECRUIT_N = 12, RECRUIT_CD = 8;   // tambah pasukan ke kota yang sama
const COL = ["#38bdf8", "#f87171"];     // sisi 0 / sisi 1
const NEUTRAL = "#64748b";
const SIDE_NAME = ["Azure", "Ruby"];
const FX_TTL = 1.3;

/* mulberry32 dengan state numerik di dalam save-state */
function rand(st) {
    st.rs = (st.rs + 0x6d2b79f5) >>> 0;
    let t = st.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pushFx(st, x, y, txt, c) {
    st.fx.push({ x, y, txt, c, born: st.t });
    if (st.fx.length > 60) st.fx.splice(0, st.fx.length - 60);
}

/* Random level generator yang dijamin adil & bisa diselesaikan:
   layout simetris titik (setiap kota netral punya kembaran identik),
   jarak minimum antar kota dijaga lewat rejection sampling. */
function genLevel(st) {
    const b = [];
    const add = (x, y, s, owner, u) =>
        b.push({ x, y, s, owner, u, rc: 0 });

    add(86, H - 86, 2, 0, 25);          // markas sisi 0 (kiri-bawah)
    add(W - 86, 86, 2, 1, 25);          // markas sisi 1 (kanan-atas)
    add(W / 2 + (rand(st) - 0.5) * 28,
        H / 2 + (rand(st) - 0.5) * 28, 1, -1, 18); // pusat

    for (let p = 0; p < 6; p++) {       // 6 pasang netral simetris
        let best = null, bestScore = -1, placed = false;
        for (let t = 0; t < 400; t++) {
            const x = 70 + rand(st) * (W - 140);
            const y = 70 + rand(st) * (H - 140);
            const mx = W - x, my = H - y;
            let score = Math.hypot(x - mx, y - my);
            for (const o of b) {
                score = Math.min(score, Math.hypot(x - o.x, y - o.y));
                score = Math.min(score, Math.hypot(mx - o.x, my - o.y));
            }
            if (score > bestScore) { bestScore = score; best = { x, y, mx, my }; }
            if (score >= 78) { placed = true; break; }
        }
        void placed; // fallback: kandidat terbaik tetap dipakai
        const r = rand(st);
        const s = r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
        const u = 6 + s * 5 + Math.floor(rand(st) * 10);
        add(best.x, best.y, s, -1, u);
        add(best.mx, best.my, s, -1, u); // kembaran identik -> fair
    }
    st.b = b;
}

function newGame(seed, online) {
    const st = {
        seed: seed >>> 0, rs: seed >>> 0,
        t: 0, over: false, winner: -1,
        first: 0, sides: { host: 0, guest: 1 },
        b: [], troops: [], fx: [], nextId: 1,
        aiT: 0, aiOn: true, boost: 1,
    };
    st.first = rand(st) < 0.5 ? 0 : 1;              // siapa jalan duluan (acak)
    const hostSide = online ? (rand(st) < 0.5 ? 0 : 1) : 0; // posisi MP acak
    st.sides = { host: hostSide, guest: 1 - hostSide };
    st.aiT = st.first === 1 ? 1.0 + rand(st) : 4.5 + rand(st) * 2;
    genLevel(st);
    return st;
}

function sendTroop(st, side, from, to, frac) {
    if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
    const s = st.b[from], d = st.b[to];
    if (!s || !d || from === to || s.owner !== side || s.u < 2) return false;
    frac = Math.min(1, Math.max(0.1, frac || 0.5));
    const n = Math.min(Math.floor(s.u), Math.max(1, Math.floor(s.u * frac)));
    s.u -= n;
    pushFx(st, s.x, s.y - RADII[s.s] - 8, "\u2212" + n, "#94a3b8");
    const dist = Math.hypot(d.x - s.x, d.y - s.y) || 1;
    st.troops.push({
        id: st.nextId++, x: s.x, y: s.y, from, to, owner: side, n,
        dx: (d.x - s.x) / dist, dy: (d.y - s.y) / dist, left: dist, dist,
    });
    return true;
}

/* mekanik menambah pasukan ke kota yang sama (dobel-klik / tombol / R) */
function recruit(st, side, i) {
    const d = st.b[i];
    if (!d || d.owner !== side || d.rc > 0) return false;
    d.u = Math.min(capOf(d.s), d.u + RECRUIT_N);
    d.rc = RECRUIT_CD;
    pushFx(st, d.x, d.y - RADII[d.s] - 8, "+" + RECRUIT_N, "#4ade80");
    return true;
}

/* mekanik upgrade kota: bayar pasukan, level & produksi naik */
function upgradeCity(st, side, i) {
    const d = st.b[i];
    if (!d || d.owner !== side || d.s >= MAX_STARS - 1) return false;
    const cost = UPCOST[d.s];
    if (d.u < cost + 4) return false;
    d.u -= cost;
    d.s++;
    pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2212" + cost, "#f87171");
    pushFx(st, d.x, d.y - RADII[d.s] - 24, "LV" + (d.s + 1), "#4ade80");
    return true;
}

function applyCheat(st, kind, cursor) {
    const mine = st.b.filter((x) => x.owner === 0);
    if (kind === "troops") {
        for (const d of mine) {
            d.u = Math.min(capOf(d.s), d.u + 100);
            pushFx(st, d.x, d.y - RADII[d.s] - 8, "+100", "#4ade80");
        }
    } else if (kind === "upgrade") {
        for (const d of mine) {
            d.s = MAX_STARS - 1;
            pushFx(st, d.x, d.y - RADII[d.s] - 8, "MAX", "#4ade80");
        }
    } else if (kind === "weaken") {
        for (const d of st.b) if (d.owner === 1) {
            d.u = 1;
            pushFx(st, d.x, d.y - 22, "\u2212", "#f87171");
        }
    } else if (kind === "capture") {
        const d = st.b[cursor];
        if (d && d.owner !== 0) {
            d.owner = 0; d.u = 10; d.rc = 0;
            pushFx(st, d.x, d.y - 24, "\u2691", COL[0]);
        }
    } else if (kind === "freeze") st.aiOn = !st.aiOn;
    else if (kind === "turbo") st.boost = st.boost === 1 ? 5 : 1;
}

function resolveArrival(st, tr) {
    const d = st.b[tr.to];
    if (d.owner === tr.owner) {
        d.u = Math.min(capOf(d.s), d.u + tr.n);
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "+" + tr.n, "#4ade80");
        return;
    }
    d.u -= tr.n;
    if (d.u < 0) {
        d.owner = tr.owner; d.u = -d.u; d.rc = 0;
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2691", COL[tr.owner]);
    } else {
        pushFx(st, d.x, d.y - RADII[d.s] - 8, "\u2212" + tr.n, "#f87171");
    }
}

/* AI 1v1 (sisi 1): serang saat unggul, upgrade saat kaya,
   OTHERWISE tumpuk pasukan / recruit. */
function aiThink(st) {
    const mine = st.b.map((x, i) => ({ x, i })).filter((o) => o.x.owner === 1);
    if (!mine.length) return null;
    mine.sort((a, b) => b.x.u - a.x.u);
    const src = mine[0];
    if (src.x.s < MAX_STARS - 1 && src.x.u >= UPCOST[src.x.s] + 30 && rand(st) < 0.45)
        return { type: "upgrade", i: src.i };
    const targets = st.b.map((x, i) => ({ x, i }))
        .filter((o) => o.x.owner !== 1)
        .map((o) => ({
            o, cost: o.x.u + Math.hypot(o.x.x - src.x.x, o.x.y - src.x.y) * 0.3 +
                (o.x.owner === -1 ? -8 : 0),
        }))
        .sort((a, b) => a.cost - b.cost);
    const best = targets[0];
    if (best && src.x.u >= 8 && best.o.x.u + 6 < src.x.u * 0.7)
        return { type: "send", from: src.i, to: best.o.i, frac: 0.75 };
    const second = mine[1];
    if (second && second.x.u > 14)
        return { type: "send", from: second.i, to: src.i, frac: 0.5 };
    if (src.x.rc <= 0 && src.x.u < 50) return { type: "recruit", i: src.i };
    return null;
}

function checkEnd(st) {
    if (st.over) return;
    const has = (s) =>
        st.b.some((x) => x.owner === s) || st.troops.some((x) => x.owner === s);
    let w = -1;
    if (st.b.every((x) => x.owner === 0)) w = 0;
    else if (st.b.every((x) => x.owner === 1)) w = 1;
    else if (!has(0) && !has(1)) w = -2;
    else if (!has(0)) w = 1;
    else if (!has(1)) w = 0;
    if (w !== -1) { st.over = true; st.winner = w; }
}

function stepGame(st, dt, withAI) {
    if (st.over) return;
    st.t += dt;
    for (const x of st.b) {
        if (x.owner >= 0) {
            const rate = RATES[x.s] * (x.owner === 0 ? st.boost : 1);
            x.u = Math.min(capOf(x.s), x.u + rate * dt);
        }
        if (x.rc > 0) x.rc = Math.max(0, x.rc - dt);
    }
    if (withAI && st.aiOn) {
        st.aiT -= dt;
        if (st.aiT <= 0) {
            st.aiT = 2.6 + rand(st) * 2.2;
            const mv = aiThink(st);
            if (mv) {
                if (mv.type === "send") sendTroop(st, 1, mv.from, mv.to, mv.frac);
                else if (mv.type === "recruit") recruit(st, 1, mv.i);
                else if (mv.type === "upgrade") upgradeCity(st, 1, mv.i);
            }
        }
    }
    for (const tr of st.troops) {
        const step = Math.min(SPEED * dt, tr.left);
        tr.x += tr.dx * step; tr.y += tr.dy * step; tr.left -= step;
        if (tr.left <= 0.01) { tr.done = true; resolveArrival(st, tr); }
    }
    st.troops = st.troops.filter((t) => !t.done);
    st.fx = st.fx.filter((f) => st.t - f.born < FX_TTL);
    checkEnd(st);
}

/* =========================================================
   MOUNT
   ========================================================= */
export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"city-take-over"), GAME_CSS);
    const { mode = "ai", room = null, onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const isHost = !online || room.isHost;
    const slot = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;

    let state = null, guestAt = 0;
    let sel = -1, tgt = -1, hover = -1, frac = 0.5;
    let cheatOpen = false, helpOpen = true, paused = false;
    let raf = 0, lastT = 0, pubT = 0, closed = false;
    let frozenAt = 0, timeAnchor = 0;
    let drag = null, dragPoint = null, pressTimer = 0;
    let lastTap = { i: -1, t: 0 };
    const unsubs = [];
    const uid = Math.random().toString(36).slice(2, 8);

    /* Panduan selalu tampil lebih dulu setiap kali game dibuka. */
    /* Pause-aware clock: timeAnchor absorbs every frozen span (help / cheats /
       pause) so neither the bot timers nor guest interpolation jump forward
       after the overlay is closed. */
    const isFrozen = () => paused || helpOpen || cheatOpen;
    const nowMs = () => performance.now() - timeAnchor;

    createGameShell(root, {
      prefix: "ct-app",
      dataKey: "ct",
      boardClass: "ct-panel",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "gold", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip"><i class="ct-dot" data-dot="you"></i>YOU <b data-hud="youC">1</b>c &middot; <b data-hud="youU">25</b>u</span>' },
        { raw: '<span class="gui-chip"><i class="ct-dot" data-dot="foe"></i>RIVAL <b data-hud="foeC">1</b>c &middot; <b data-hud="foeU">25</b>u</span>' },
        { raw: '<span class="gui-chip ct-dim"><b data-hud="time">0s</b></span>' },
        { raw: '<span class="gui-chip" data-hud="init">FIRST &mdash;</span>' },
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
      ],
      controls: [
        { label: "Next", attrs: ' data-act="cycle" title="Select next city"' },
        { label: "Recruit +12", attrs: ' data-act="recruit" title="Recruit +12 on selected city"' },
        { label: "Upgrade", attrs: ' data-act="upgrade" title="Upgrade selected city"' },
        { label: "Send 50%", attrs: ' data-act="pct" title="Tap to switch between 50% and 100% send"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const svg = mk("svg", {
            class: "ct-map", viewBox: `0 0 ${W} ${H}`,
            preserveAspectRatio: "xMidYMid meet", role: "img",
            "aria-label": "City take over map",
          }, board);
          for (const name of ["paths", "cities", "troops", "fx"]) mk("g", { "data-g": name }, svg);
          return { svg };
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Mouse & touch", items: [
              "Drag from one of your cities to another, then release to march there. Dragging to your own city reinforces it.",
              "Or simply tap / click your city to select it, then tap / click a destination to send troops.",
              "Double-click or double-tap one of your cities to auto-send troops to its nearest rival / neutral city.",
              "Long-press a city (touch) or right-click it (mouse) to upgrade it — up to 5 stars.",
              "Tap empty space to clear the selection. Tap Send 50% above the map to switch to Send 100%.",
            ] },
            { title: "Buttons", items: [
              "Next picks the next city you own; Recruit and Upgrade act on the selected city.",
              "All actions work with mouse or touch only — no keyboard is required.",
            ] },
            { title: "Rules", items: [
              "Every owned city produces troops over time; higher levels produce faster and hold more troops.",
              "A city holds up to 500 troops at 5 stars. Upgrades spend troops; recruitment adds a one-off +12 with a short cooldown.",
              "Arriving troops reinforce your cities or subtract from a rival / neutral garrison; a depleted city changes owner.",
              "The map is point-symmetric and fair. Capture every city to win.",
              "Cheats and pause are offline-only; online rooms stay in sync with the host.",
            ] },
          ],
          note: "Shown every time you play · press H to reopen",
          primary: "Got it", primaryAction: "help-close",
        },
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Offline games only",
          cardActions: [
            { key: "cheat", value: "troops", label: "+100 troops (all your cities)", attrs: ' data-cheat-do' },
            { key: "cheat", value: "upgrade", label: "Max upgrade (all your cities)", attrs: ' data-cheat-do' },
            { key: "cheat", value: "weaken", label: "Rival garrison down to 1", attrs: ' data-cheat-do' },
            { key: "cheat", value: "capture", label: "Capture city under cursor", attrs: ' data-cheat-do' },
            { key: "cheat", value: "freeze", label: "Freeze bot: off", attrs: ' data-cheat-do data-lbl="freeze"' },
            { key: "cheat", value: "turbo", label: "Turbo growth \u00d75: off", attrs: ' data-cheat-do data-lbl="turbo"' },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-over-title>Victory</span>',
          body: '<p class="ct-why" data-over-sub></p>',
          footHTML: '<div class="gui-foot"><span class="gui-note">Press R for a new map</span><button class="gui-btn gui-primary" type="button" data-ui-action="rematch" data-act="rematch"><span class="gui-btn-label" data-lbl="newmap">New map</span></button></div>',
        },
      },
    });

    const $ = (s) => root.querySelector(s);
    const $$ = (s) => root.querySelectorAll(s);
    const mapEl = $(".ct-map");
    const layers = {
        paths: $('[data-g="paths"]'), cities: $('[data-g="cities"]'),
        troops: $('[data-g="troops"]'), fx: $('[data-g="fx"]'),
    };
    const statusEl = $("[data-status]");
    const hud = {
        youC: $('[data-hud="youC"]'), youU: $('[data-hud="youU"]'),
        foeC: $('[data-hud="foeC"]'), foeU: $('[data-hud="foeU"]'),
        time: $('[data-hud="time"]'), init: $('[data-hud="init"]'),
        dotYou: $('[data-dot="you"]'), dotFoe: $('[data-dot="foe"]'),
    };
    const lbl = {
        recruit: $('[data-act="recruit"] .gui-btn-label'),
        upgrade: $('[data-act="upgrade"] .gui-btn-label'),
        pct: $('[data-act="pct"] .gui-btn-label'),
        freeze: $('[data-lbl="freeze"]'), turbo: $('[data-lbl="turbo"]'),
    };
    /* cheat toggle labels keep their <em> state badge; only the text node changes */
    const setToggleLabel = (node, text) => {
        if (!node) return;
        const first = node.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = text;
        else node.textContent = text;
    };
    const btn = {
        cycle: $('[data-act="cycle"]'),
        recruit: $('[data-act="recruit"]'),
        upgrade: $('[data-act="upgrade"]'),
    };
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: online ? null : $('[data-ov="cheat"]'),
        help: $('[data-ov="help"]'),
    };
    const overTitle = $("[data-over-title]");
    const overSub = $("[data-over-sub]");

    const mySide = () => (state ? state.sides[isHost ? "host" : "guest"] : 0);
    const cursor = () => (tgt >= 0 ? tgt : hover);
    const f1 = (n) => n.toFixed(1);

    /* ---------- render ---------- */
    function render() {
        const now = nowMs();
        if (!state) {
            statusEl.textContent = "Waiting for host\u2026";
            syncUI();
            return;
        }
        const my = mySide(), foe = 1 - my;
        if (sel >= 0 && (!state.b[sel] || state.b[sel].owner !== my)) { sel = -1; tgt = -1; }
        if (tgt === sel) tgt = -1;
        const ex = online && !isHost && !frozenAt
            ? Math.max(0, Math.min(0.25, (now - guestAt) / 1000)) : 0;
        const tNow = state.t + ex;
        const cur = cursor();

        /* garis bantu: jalur semua pasukan + garis bidik sel->kursor */
        let s = "";
        for (const tr of state.troops) {
            const a = state.b[tr.from], b = state.b[tr.to];
            s += '<line class="ct-path" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(b.x) + '" y2="' + f1(b.y) + '" stroke="' +
                COL[tr.owner] + '" stroke-opacity=".3" stroke-width="1.5"/>';
        }
        if (sel >= 0 && cur >= 0 && cur !== sel && state.b[sel] && state.b[cur]) {
            const a = state.b[sel], b = state.b[cur];
            s += '<line class="ct-aim" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(b.x) + '" y2="' + f1(b.y) +
                '" stroke="#e2e8f0" stroke-opacity=".6" stroke-width="1.5"/>';
        } else if (drag && drag.moved && drag.mine && dragPoint && state.b[sel]) {
            const a = state.b[sel];
            s += '<line class="ct-aim" x1="' + f1(a.x) + '" y1="' + f1(a.y) +
                '" x2="' + f1(dragPoint.x) + '" y2="' + f1(dragPoint.y) +
                '" stroke="#e2e8f0" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="5 5"/>';
            s += '<circle class="ct-aim" cx="' + f1(dragPoint.x) + '" cy="' + f1(dragPoint.y) +
                '" r="5" fill="none" stroke="#e2e8f0" stroke-opacity=".6" stroke-width="1.5"/>';
        }
        layers.paths.innerHTML = s;

        /* kota */
        s = "";
        state.b.forEach((d, i) => {
            const r = RADII[d.s];
            const c = d.owner < 0 ? NEUTRAL : COL[d.owner];
            const x = f1(d.x), y = f1(d.y);
            s += '<g class="ct-city" data-i="' + i + '">';
            s += '<title>' + (d.owner < 0 ? "Neutral" : d.owner === my ? "Yours" : "Rival") +
                " · " + (d.s + 1) + "/" + MAX_STARS + " stars · " +
                Math.floor(d.u) + "/" + capOf(d.s) + " troops</title>";
            s += '<circle class="ct-hit" cx="' + x + '" cy="' + y + '" r="' + (r + 18) + '"/>';
            s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 4) +
                '" fill="none" stroke="' + c + '" stroke-opacity=".45" stroke-width="1.5"/>';
            if (i === sel)
                s += '<circle class="ct-selring" cx="' + x + '" cy="' + y + '" r="' + (r + 8) +
                    '" fill="none" stroke="#f8fafc" stroke-width="1.5"/>';
            else if (sel >= 0 && i === cur)
                s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 8) +
                    '" fill="none" stroke="#f8fafc" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="3 4"/>';
            s += '<circle cx="' + x + '" cy="' + y + '" r="' + r +
                '" fill="#0f172a" stroke="' + c + '" stroke-width="2.5"/>';
            if (d.owner === my && d.rc > 0) {
                const p = ((d.rc / RECRUIT_CD) * 100).toFixed(1);
                s += '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 4) +
                    '" fill="none" stroke="#f8fafc" stroke-opacity=".35" stroke-width="2" pathLength="100" stroke-dasharray="' +
                    p + ' 100" transform="rotate(-90 ' + x + " " + y + ')"/>';
            }
            /* bintang di atas kota: 1..5 sesuai level, sisanya kosong */
            s += '<g class="ct-stars">';
            for (let k = 0; k < MAX_STARS; k++) {
                const sx = f1(d.x + (k - (MAX_STARS - 1) / 2) * 7.6);
                const sy = f1(d.y - r - 11);
                s += '<path class="ct-star" d="' + STAR_PATH + '" transform="translate(' + sx + " " + sy + ')" fill="' +
                    (k <= d.s ? c : "#64748b") + '" fill-opacity="' + (k <= d.s ? "1" : ".4") + '"/>';
            }
            s += "</g>";
            s += '<text class="ct-u" x="' + x + '" y="' + f1(d.y + 4) + '">' +
                Math.floor(d.u) + "</text></g>";
        });
        layers.cities.innerHTML = s;

        /* pasukan: kerumunan lingkaran sejumlah setengah jumlah pasukan */
        s = "";
        for (const tr of state.troops) {
            const adv = online && !isHost ? Math.min(SPEED * ex, tr.left) : 0;
            const px = tr.x + tr.dx * adv, py = tr.y + tr.dy * adv;
            const traveled = tr.dist - tr.left + adv;
            const dots = Math.min(16, Math.max(1, Math.round(tr.n / 2)));
            s += '<g>';
            for (let k = dots - 1; k >= 0; k--) {
                const back = Math.min(k * 7, traveled);
                const wob = Math.sin(tNow * 5 + tr.id * 1.7 + k * 1.35) * 3.2;
                const dx2 = px - tr.dx * back - tr.dy * wob;
                const dy2 = py - tr.dy * back + tr.dx * wob;
                s += '<circle cx="' + f1(dx2) + '" cy="' + f1(dy2) + '" r="' +
                    (k === 0 ? 4.2 : 2.6) + '" fill="' + COL[tr.owner] +
                    '" stroke="#0b1220" stroke-width="1"/>';
            }
            s += '<text class="ct-tn" x="' + f1(px) + '" y="' + f1(py - 10) +
                '" fill="' + COL[tr.owner] + '">' + tr.n + "</text></g>";
        }
        layers.troops.innerHTML = s;

        /* animasi angka +/- melayang */
        s = "";
        if (!state.over) {
            for (const fx of state.fx) {
                const age = tNow - fx.born;
                if (age < 0 || age >= FX_TTL) continue;
                s += '<text class="ct-fx" x="' + f1(fx.x) + '" y="' + f1(fx.y - age * 26) +
                    '" fill="' + fx.c + '" opacity="' + (1 - age / FX_TTL).toFixed(2) +
                    '">' + fx.txt + "</text>";
            }
        }
        layers.fx.innerHTML = s;

        /* HUD & tombol */
        const sum = (side) => {
            let c = 0, u = 0;
            for (const d of state.b) if (d.owner === side) { c++; u += d.u; }
            for (const t of state.troops) if (t.owner === side) u += t.n;
            return { c, u: Math.floor(u) };
        };
        const you = sum(my), rival = sum(foe);
        hud.youC.textContent = you.c; hud.youU.textContent = you.u;
        hud.foeC.textContent = rival.c; hud.foeU.textContent = rival.u;
        hud.time.textContent = Math.floor(state.t) + "s";
        hud.init.textContent = "FIRST " + (state.first === my
            ? "YOU" : (online ? "RIVAL" : "BOT"));
        hud.dotYou.style.background = COL[my];
        hud.dotFoe.style.background = COL[foe];

        const d = sel >= 0 ? state.b[sel] : null;
        const canAct = Boolean(d) && d.owner === my && !state.over;
        btn.cycle.disabled = you.c === 0 || state.over;
        btn.recruit.disabled = !canAct || d.rc > 0;
        lbl.recruit.textContent = canAct && d.rc > 0
            ? "Recruit " + Math.ceil(d.rc) + "s" : "Recruit +12";
        btn.upgrade.disabled = !canAct || d.s >= MAX_STARS - 1 || d.u < UPCOST[d.s] + 4;
        lbl.upgrade.textContent = !canAct ? "Upgrade"
            : d.s >= MAX_STARS - 1 ? "Upgrade MAX"
                : "Upgrade \u2212" + UPCOST[d.s] + "u";
        lbl.pct.textContent = frac === 0.5 ? "Send 50%" : "Send 100%";
        $$('[data-lbl="newmap"]').forEach((el) => {
            el.textContent = online ? (isHost ? "Rematch" : "Ask rematch") : "New map";
        });
        $$('[data-act="rematch"]').forEach((el) => {
            el.disabled = online && !isHost && !state.over;
        });
        if (!online && lbl.freeze) {
            setToggleLabel(lbl.freeze, "Freeze bot: " + (state.aiOn ? "off" : "on"));
            setToggleLabel(lbl.turbo, "Turbo growth \u00d75: " + (state.boost === 1 ? "off" : "on"));
            lbl.freeze.classList.toggle("on", !state.aiOn);
            lbl.turbo.classList.toggle("on", state.boost !== 1);
            const fe = lbl.freeze.querySelector("em"), te = lbl.turbo.querySelector("em");
            if (fe) fe.textContent = state.aiOn ? "OFF" : "ON";
            if (te) te.textContent = state.boost === 1 ? "OFF" : "ON";
        }

        /* status & overlay akhir */
        if (state.over) {
            statusEl.textContent = state.winner === my ? "Victory"
                : state.winner === -2 ? "Draw" : "Defeat";
            overTitle.textContent = state.winner === my ? "Victory"
                : state.winner === -2 ? "Draw" : "Defeat";
            overTitle.className = state.winner === my ? "win" : "lose";
            overSub.textContent = you.c + "/" + state.b.length + " cities \u00b7 " +
                you.u + " troops \u00b7 " + Math.floor(state.t) + "s";
        } else {
            statusEl.textContent = state.t < 6
                ? (state.first === my ? "You move first"
                    : online ? "Rival moves first" : "Bot moves first")
                : "You are " + SIDE_NAME[my];
        }
        syncUI();
    }

    /* ---------- overlays & pause ---------- */
    function syncUI() {
        /* Freeze the clock for any blocking overlay, not just Pause. */
        const frozen = isFrozen();
        if (frozen && !frozenAt) {
            frozenAt = performance.now();
            lastT = 0;
        } else if (!frozen && frozenAt) {
            timeAnchor += performance.now() - frozenAt;
            frozenAt = 0;
            lastT = 0;
            guestAt = nowMs(); // no negative interpolation for the guest after a long overlay
        }
        const resultOpen = Boolean(state && state.over);
        ov.over.hidden = !resultOpen || cheatOpen || helpOpen || paused;
        ov.pause.hidden = !paused || cheatOpen || helpOpen;
        if (ov.cheat) ov.cheat.hidden = !cheatOpen || helpOpen;
        ov.help.hidden = !helpOpen;
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatOpen);
        const pbtn = root.querySelector("[data-pause]");
        if (pbtn) {
            const label = pbtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pbtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pbtn.disabled = online;
        }
    }

    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        render();
    }

    function toggleCheats(on) {
        if (online) return;
        cheatOpen = typeof on === "boolean" ? on : !cheatOpen;
        if (cheatOpen) helpOpen = false;
        render();
    }

    function togglePause(on) {
        if (online) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next; // syncUI() absorbs the frozen span in timeAnchor
        render();
    }

    /* ---------- alur & sinkronisasi ---------- */
    function publish() {
        render();
        if (online && isHost) room.publishState(state).catch(console.warn);
    }

    function startLocal() {
        state = newGame((Math.random() * 1e9) | 0, online);
        sel = tgt = hover = -1;
        cheatOpen = false;
        paused = false;
        lastTap = { i: -1, t: 0 };
        lastT = 0; pubT = 0;
        publish(); // helpOpen is left untouched: the guide stays up on first launch
    }

    function applyAction(a, actorSlot) {
        if (!state || !a || typeof a !== "object") return;
        const side = state.sides[actorSlot === 0 ? "host" : "guest"];
        if (a.type === "rematch") {
            if (!online || actorSlot === 0 || state.over) startLocal();
            return;
        }
        if (state.over) return;
        if (a.type === "send")
            sendTroop(state, side, a.from | 0, a.to | 0, +a.frac || 0.5);
        else if (a.type === "recruit") recruit(state, side, a.i | 0);
        else if (a.type === "upgrade") upgradeCity(state, side, a.i | 0);
        else if (a.type === "cheat" && !online && actorSlot === 0)
            applyCheat(state, String(a.kind), cursor());
        publish();
    }

    function submitAction(a) {
        if (online && !isHost) { room.sendAction(a).catch(console.warn); return; }
        applyAction(a, slot);
    }

    /* ---------- frame ---------- */
    function frame(t) {
        raf = requestAnimationFrame(frame);
        if (closed) return;
        if (!lastT) lastT = t;
        const dt = Math.min(0.05, (t - lastT) / 1000);
        lastT = t;
        if (state && !state.over && !isFrozen() && (!online || isHost)) {
            stepGame(state, dt, !online);
            if (online) {
                pubT += dt;
                if (pubT >= 0.12 || state.over) {
                    pubT = 0;
                    room.publishState(state).catch(console.warn);
                }
            }
        }
        render();
    }

    /* ---------- input: mouse / touch ---------- */
    function interact(i) {
        if (!state || state.over || paused || cheatOpen || helpOpen) return;
        const d = state.b[i];
        if (!d) return;
        if (d.owner === mySide()) {
            if (sel === i) submitAction({ type: "recruit", i }); // kota sama = tambah pasukan
            else { sel = i; tgt = -1; }
        } else if (sel >= 0) {
            submitAction({ type: "send", from: sel, to: i, frac }); // serang / reinforce
            tgt = -1;
        }
    }

    function cycleSel(dir) {
        if (!state || state.over) return;
        const own = state.b.map((x, i) => i).filter((i) => state.b[i].owner === mySide());
        if (!own.length) return;
        const pos = own.indexOf(sel);
        sel = own[(pos + dir + own.length) % own.length];
        tgt = -1;
    }

    function cycleTgt(dir) {
        if (!state || state.over || sel < 0) return;
        const all = state.b.map((x, i) => i).filter((i) => i !== sel);
        const pos = all.indexOf(tgt);
        tgt = all[(pos + dir + all.length) % all.length];
    }

    /* Kota terdekat yang belum kita kuasai; bila semua sudah punya, kota terdekat saja. */
    function nearestTarget(from) {
        if (!state || !state.b[from]) return -1;
        const s = state.b[from], my = mySide();
        let best = -1, bd = Infinity, fallback = -1, fd = Infinity;
        state.b.forEach((d, i) => {
            if (i === from) return;
            const dist = Math.hypot(d.x - s.x, d.y - s.y);
            if (dist < fd) { fd = dist; fallback = i; }
            if (d.owner !== my && dist < bd) { bd = dist; best = i; }
        });
        return best >= 0 ? best : fallback;
    }

    /* Upgrade dari gesture apa pun: kasih tahu kenapa gagal, bukan diam saja. */
    function playerUpgrade(i) {
        const d = state && state.b[i];
        if (!d || d.owner !== mySide() || state.over || isFrozen()) return;
        if (d.s >= MAX_STARS - 1) {
            pushFx(state, d.x, d.y - RADII[d.s] - 8, "MAX", "#f87171");
        } else if (d.u < UPCOST[d.s] + 4) {
            pushFx(state, d.x, d.y - RADII[d.s] - 8,
                "NEED " + Math.ceil(UPCOST[d.s] + 4 - d.u) + "u", "#f87171");
        } else {
            submitAction({ type: "upgrade", i });
            return;
        }
        render();
    }

    function handleClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { cheatOpen = false; render(); return; }
        if (t.closest("[data-pause]")) {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else togglePause();
            return;
        }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]") || t.closest('[data-act="rematch"]')) {
            submitAction({ type: "rematch" }); return;
        }
        const cheatBtn = t.closest("[data-cheat-do]");
        if (cheatBtn) { submitAction({ type: "cheat", kind: cheatBtn.dataset.cheat }); return; }

        const b = t.closest("[data-act]");
        if (b) {
            const a = b.dataset.act;
            if (a === "cycle") cycleSel(1);
            else if (a === "recruit" && sel >= 0) submitAction({ type: "recruit", i: sel });
            else if (a === "upgrade" && sel >= 0) playerUpgrade(sel);
            else if (a === "pct") frac = frac === 0.5 ? 1 : 0.5;
            render();
            return;
        }
    }

    /* Peta sepenuhnya dikendalikan pointer (mouse / pen / touch).
       Klik, dobel-klik, drag, dan long-press semuanya lewat pointer events. */
    function mapPoint(e) {
        if (!mapEl.createSVGPoint || !mapEl.getScreenCTM) return null;
        try {
            const p = mapEl.createSVGPoint();
            p.x = e.clientX; p.y = e.clientY;
            return p.matrixTransform(mapEl.getScreenCTM().inverse());
        } catch (_) { return null; }
    }

    function cityAt(e) {
        const el = document.elementFromPoint?.(e.clientX, e.clientY);
        const node = el && el.closest ? el.closest("[data-i]") : null;
        if (node && mapEl.contains(node)) return +node.dataset.i;
        const p = mapPoint(e);
        if (!p || !state) return -1;
        let best = -1, bestDist = Infinity;
        state.b.forEach((d, i) => {
            const dist = Math.hypot(d.x - p.x, d.y - p.y);
            if (dist < RADII[d.s] + 24 && dist < bestDist) { bestDist = dist; best = i; }
        });
        return best;
    }

    function clearPress() {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
        if (drag) {
            try { mapEl.releasePointerCapture?.(drag.id); } catch (_) { /* noop */ }
        }
        drag = null;
        dragPoint = null;
        mapEl.classList.remove("dragging");
    }

    function handlePointerDown(e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (!state || state.over || isFrozen()) return;
        const i = cityAt(e);
        if (i < 0) {
            sel = -1; tgt = -1; hover = -1;
            lastTap = { i: -1, t: 0 };
            render();
            return;
        }
        hover = i;
        drag = {
            id: e.pointerId, from: i, sx: e.clientX, sy: e.clientY,
            mine: state.b[i].owner === mySide(), moved: false, long: false,
        };
        dragPoint = mapPoint(e);
        try { mapEl.setPointerCapture?.(e.pointerId); } catch (_) { /* noop */ }
        if (drag.mine) {
            /* Long-press upgrades the city (touch-friendly alternative to U). */
            pressTimer = setTimeout(() => {
                if (drag && !drag.moved && !drag.long) {
                    drag.long = true;
                    playerUpgrade(drag.from);
                }
            }, 550);
        }
        e.preventDefault();
    }

    function handlePointerMove(e) {
        hover = cityAt(e);
        if (drag) {
            if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) {
                drag.moved = true;
                if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
                mapEl.classList.add("dragging");
            }
            dragPoint = mapPoint(e);
            if (drag.moved && drag.mine) tgt = hover >= 0 && hover !== drag.from ? hover : -1;
        }
        render();
    }

    function handlePointerUp(e) {
        if (!drag) return;
        const press = drag;
        const to = cityAt(e);
        clearPress();
        if (!state || state.over || isFrozen()) { render(); return; }
        if (press.moved) {
            if (press.mine && to >= 0 && to !== press.from) {
                submitAction({ type: "send", from: press.from, to, frac });
            } else if (press.mine) {
                sel = press.from; tgt = -1;
            }
            lastTap = { i: -1, t: 0 };
        } else if (!press.long && to >= 0) {
            const now = performance.now();
            const mine = state.b[to] && state.b[to].owner === mySide();
            const dbl = lastTap.i === to && now - lastTap.t < 340;
            lastTap = dbl ? { i: -1, t: 0 } : { i: to, t: now };
            if (dbl && mine) {
                /* Auto-kirim ke kota terdekat yang belum kita kuasai. */
                const dest = nearestTarget(to);
                sel = to;
                if (dest >= 0 && dest !== to) {
                    submitAction({ type: "send", from: to, to: dest, frac });
                    tgt = -1;
                }
            } else {
                interact(to);
            }
        } else {
            lastTap = { i: -1, t: 0 };
        }
        tgt = -1;
        render();
        e.preventDefault();
    }

    function handlePointerCancel() { clearPress(); render(); }

    function handleLeave() { if (!drag) hover = -1; }

    function handleCtx(e) {
        e.preventDefault();
        const i = cityAt(e);
        if (i >= 0 && state && !state.over && !isFrozen() &&
            state.b[i].owner === mySide()) {
            playerUpgrade(i); // right-click = upgrade
        } else {
            sel = -1; tgt = -1; render();
        }
    }

    /* ---------- input: keyboard (help > cheats > pause > Esc > actions) ---------- */
    function handleKey(e) {
        if (closed || !root.isConnected) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" ||
            t.tagName === "SELECT" || t.isContentEditable)) return;
        const c = e.code;
        let used = true;
        if (c === "KeyH") toggleHelp();
        else if (c === "KeyC") { if (!online) toggleCheats(); }
        else if (c === "KeyP" || c === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (c === "KeyP") togglePause();
            else { if (tgt >= 0) tgt = -1; else sel = -1; render(); }
        }
        else if (c === "Enter" || c === "Space") {
            if (helpOpen) toggleHelp(false);
            else if (cheatOpen) toggleCheats(false);
            else if (paused) togglePause(false);
            else if (state && state.over) submitAction({ type: "rematch" });
            else {
                const cur = cursor();
                if (sel >= 0 && cur >= 0 && cur !== sel) {
                    submitAction({ type: "send", from: sel, to: cur, frac });
                    tgt = -1;
                } else if (sel < 0) cycleSel(1);
            }
        }
        else if (helpOpen || cheatOpen || paused) used = false;
        else if (c === "KeyR" || c === "KeyN") { if (!online) submitAction({ type: "rematch" }); }
        else if (c === "ArrowLeft" || c === "KeyA") cycleSel(-1);
        else if (c === "ArrowRight" || c === "KeyD") cycleSel(1);
        else if (c === "ArrowUp" || c === "KeyW") cycleTgt(-1);
        else if (c === "ArrowDown" || c === "KeyS") cycleTgt(1);
        else if (c === "KeyG") { if (sel >= 0) submitAction({ type: "recruit", i: sel }); }
        else if (c === "KeyU") { if (sel >= 0) playerUpgrade(sel); }
        else if (c === "KeyF") { frac = frac === 0.5 ? 1 : 0.5; render(); }
        else used = false;
        if (used) e.preventDefault();
    }

    root.addEventListener("click", handleClick);
    mapEl.addEventListener("pointerdown", handlePointerDown);
    mapEl.addEventListener("pointermove", handlePointerMove);
    mapEl.addEventListener("pointerup", handlePointerUp);
    mapEl.addEventListener("pointercancel", handlePointerCancel);
    mapEl.addEventListener("pointerleave", handleLeave);
    mapEl.addEventListener("contextmenu", handleCtx);
    document.addEventListener("keydown", handleKey);

    /* ---------- mode AI / room ---------- */
    if (online) {
        const u1 = room.onRoom((nextRoom) => { roomData = nextRoom; });
        if (typeof u1 === "function") unsubs.push(u1);
        if (isHost) {
            startLocal(); // host权威: simulasi + publish state
            const u2 = room.onAction((a) => applyAction(a, 1));
            if (typeof u2 === "function") unsubs.push(u2);
        } else {
            const u3 = room.onState((ns) => {
                if (closed || !ns) return;
                state = ns;
                guestAt = nowMs();
            });
            if (typeof u3 === "function") unsubs.push(u3);
        }
    } else {
        startLocal();
    }
    raf = requestAnimationFrame(frame);

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"city-take-over"));
            closed = true;
            cancelAnimationFrame(raf);
            clearPress();
            root.removeEventListener("click", handleClick);
            mapEl.removeEventListener("pointerdown", handlePointerDown);
            mapEl.removeEventListener("pointermove", handlePointerMove);
            mapEl.removeEventListener("pointerup", handlePointerUp);
            mapEl.removeEventListener("pointercancel", handlePointerCancel);
            mapEl.removeEventListener("pointerleave", handleLeave);
            mapEl.removeEventListener("contextmenu", handleCtx);
            document.removeEventListener("keydown", handleKey);
            unsubs.forEach((f) => { try { f(); } catch (_) { /* noop */ } });
            root.replaceChildren();
        },
    };
}
