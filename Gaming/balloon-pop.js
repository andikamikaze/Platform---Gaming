/* ==== GAME: balloon-pop.js ==== */
/* Balloon Pop — minimalist balloon pop game.
   - Solo mode: one player, clear four waves and chase your best score.
   - Room mode: host-authoritative 2-player duel, random seat + random first turn.
   - Levels are FIXED waves (no random generator), guaranteed solvable.
   - Rockets use balloon colors as decoys: clicking one explodes and costs a life. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- balloon-pop (.blp-) ---- */
.game-app[data-blp] > .game-panel[data-board]{position:relative;display:flex;flex:1 1 auto;align-items:center;justify-content:center;min-height:min(62dvh,560px);overflow:hidden;padding:72px 12px 12px}
.game-app[data-blp] .gui-board-top{z-index:3}
.game-app[data-blp] [data-board] .gui-ov{z-index:4}
.game-app[data-blp] > .game-panel[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.blp-board{display:block;height:100%;width:auto;max-width:100%;aspect-ratio:480/640;margin:0 auto;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.bp-bal{cursor:pointer}
.bp-glow{filter:drop-shadow(0 0 6px rgba(14,165,233,.85))}
.bp-badge circle{fill:#fff;stroke:#cbd5e1;stroke-width:1}
.bp-badge text{font-size:10px;font-weight:700;fill:#64748b;text-anchor:middle;dominant-baseline:central}
.bp-flame{animation:blp-flick .3s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center top}
@keyframes blp-flick{from{transform:scaleY(.7)}to{transform:scaleY(1.15)}}
.bp-shake{animation:blp-shake .3s ease-in-out}
@keyframes blp-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}55%{transform:translateX(7px)}80%{transform:translateX(-3px)}}
.blp-target-pop{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:14px 22px;border-radius:16px;color:#fff;font:800 18px/1.25 system-ui,sans-serif;box-shadow:0 16px 40px rgba(15,23,42,.35);opacity:0;transition:opacity .25s ease;pointer-events:none;white-space:nowrap;z-index:2}
.game-app[data-blp] .gui-pad.custom-pad{display:none;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:12px;justify-content:stretch;align-items:stretch}
.game-app[data-blp] .gui-pad.custom-pad button{height:44px;min-width:0;border:1px solid var(--gui-line,#e2e8f0);border-radius:9px;background:var(--gui-surface,#fff);color:var(--gui-muted,#64748b);font-size:15px;font-weight:700;cursor:pointer;touch-action:manipulation}
.game-app[data-blp] .gui-pad.custom-pad button:active{background:var(--gui-line,#e2e8f0);transform:scale(.97)}
@media (pointer:coarse),(max-width:640px){.game-app[data-blp] .gui-pad.custom-pad{display:grid}}
@media (max-width:640px){
  .game-app[data-blp] > .game-panel[data-board]{padding:62px 8px 8px}
  .game-app[data-blp] > .game-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,560px)}
}
@media (prefers-reduced-motion:reduce){.game-app[data-blp] *{animation:none!important;transition-duration:.01ms!important}}
`;

export const META = {
  id: "balloon-pop",
  name: "Balloon Pop",
  category: "kids",
  catLabel: "Kids",
  desc: "Pop only the balloons that match the target color before time ends.",
  art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="24" cy="17" rx="12" ry="15"/><path d="M24 32l-3.5 4.5h7L24 32z"/><path d="M24 37c-4 3 4 6 0 9"/></svg>`,
  bg: ["#7dd3fc", "#38bdf8"],
};

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "solo", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const solo = !online; /* singleplayer: no bot, no opponent */
    let roomData = room?.room || null;
    let state = null;
    let disposed = false;

    /* Seat is randomized per match (requirement), so it is derived from
       canonical state instead of a fixed playerIndex. */
    const seat = () =>
        !online || !state ? 0 : room.isHost ? state.seats.host : 1 - state.seats.host;
    const authority = () => !online || room.isHost;

    /* ---------------- constants ---------------- */
    const COLORS = ["red", "blue", "yellow", "green", "purple"];
    const PALETTE = {
        red: { fill: "#ef4444", stroke: "#b91c1c" },
        blue: { fill: "#3b82f6", stroke: "#1d4ed8" },
        yellow: { fill: "#fbbf24", stroke: "#b45309" },
        green: { fill: "#22c55e", stroke: "#15803d" },
        purple: { fill: "#a855f7", stroke: "#7e22ce" },
    };
    const SIZES = {
        S: { r: 16, pts: 3, vy: 120 },
        M: { r: 24, pts: 2, vy: 100 },
        L: { r: 32, pts: 1, vy: 85 },
        XL: { r: 40, pts: 1, vy: 70 },
        R: { r: 26, pts: 0, vy: 110 }, /* rocket */
    };
    const TARGET = 20;          /* points to win */
    const LIVES = 3;
    const ROUNDS = 4;           /* turns per player */
    const TURN_MS = 16000;
    const SLOT_MS = 1300;       /* fixed spawn spacing inside a wave */
    const NS = "http://www.w3.org/2000/svg";
    const laneX = (l) => 60 + l * 60;
    const lifeMs = (b) => 760000 / b.vy;

    /* Fixed, hand-tuned waves. Each wave has >= 13 target points, so the
       match is always completable. No level randomness anywhere. */
    const WAVES = [
        {
            target: "red", items: [
                { lane: 1, color: "red", size: "L" }, { lane: 4, color: "blue", size: "M" },
                { lane: 6, color: "red", size: "S" }, { lane: 0, color: "green", size: "L" },
                { lane: 3, color: "red", size: "M" }, { lane: 5, rocket: true },
                { lane: 2, color: "red", size: "XL" }, { lane: 5, color: "yellow", size: "S" },
                { lane: 0, color: "red", size: "M" }, { lane: 6, color: "red", size: "S" },
                { lane: 1, rocket: true }, { lane: 3, color: "red", size: "M" },
            ]
        },
        {
            target: "blue", items: [
                { lane: 5, color: "blue", size: "M" }, { lane: 2, color: "red", size: "S" },
                { lane: 0, color: "blue", size: "L" }, { lane: 6, color: "yellow", size: "M" },
                { lane: 3, color: "blue", size: "S" }, { lane: 1, rocket: true },
                { lane: 4, color: "blue", size: "XL" }, { lane: 1, color: "purple", size: "S" },
                { lane: 6, color: "blue", size: "M" }, { lane: 0, color: "blue", size: "S" },
                { lane: 5, rocket: true }, { lane: 2, color: "blue", size: "L" },
            ]
        },
        {
            target: "yellow", items: [
                { lane: 3, color: "yellow", size: "S" }, { lane: 0, color: "green", size: "M" },
                { lane: 5, color: "yellow", size: "M" }, { lane: 2, rocket: true },
                { lane: 1, color: "yellow", size: "L" }, { lane: 6, color: "blue", size: "S" },
                { lane: 4, color: "yellow", size: "XL" }, { lane: 2, color: "yellow", size: "S" },
                { lane: 0, color: "purple", size: "M" }, { lane: 6, color: "yellow", size: "M" },
                { lane: 4, rocket: true }, { lane: 1, color: "yellow", size: "L" },
            ]
        },
        {
            target: "green", items: [
                { lane: 2, color: "green", size: "L" }, { lane: 5, color: "purple", size: "M" },
                { lane: 0, color: "green", size: "S" }, { lane: 4, color: "red", size: "L" },
                { lane: 6, color: "green", size: "M" }, { lane: 3, rocket: true },
                { lane: 1, color: "green", size: "XL" }, { lane: 3, color: "blue", size: "S" },
                { lane: 5, color: "green", size: "S" }, { lane: 0, color: "green", size: "M" },
                { lane: 6, rocket: true }, { lane: 2, color: "green", size: "M" },
            ]
        },
    ];

    /* ---------------- client-only view state (never published) ---------------- */
    const view = {
        raf: 0, waveKey: -1, lastWave: -1, shownSec: -1,
        fx: [], texts: [],
        flashUntil: 0, shakeUntil: 0, targetUntil: 0, pendingTarget: false,
        auto: false, reveal: false, cheatsOpen: false, lastAuto: 0,
    };
    const els = new Map(); /* balloon id -> <g> */

    /* Modal "How to play" selalu tampil lebih dulu setiap kali masuk game. */
    let helpOpen = true, paused = false, pausedAt = 0, helpOpenedAt = Date.now();

    /* Geser penanda waktu setelah jeda agar waktu giliran tidak terpakai
       selagi panduan/pause terbuka. */
    function shiftClock(d) {
        if (d <= 0) return;
        if (state) {
            state.turnEndsAt += d;
            state.balloons.forEach((b) => { b.bornAt += d; if (b.poppedAt) b.poppedAt += d; });
        }
        view.lastAuto += d;
        view.targetUntil += d;
        view.flashUntil += d;
        view.shakeUntil += d;
        view.fx.forEach((f) => { f.born += d; });
        view.texts.forEach((t) => { t.born += d; });
    }

    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        const closing = helpOpen && !next;
        helpOpen = next;
        if (helpOpen) {
            view.cheatsOpen = false;
            helpOpenedAt = Date.now();
        } else if (closing && authority()) {
            shiftClock(Date.now() - helpOpenedAt);
            if (online) publish();
        }
        render();
    }
    function togglePause(on) {
        const now = Date.now();
        paused = typeof on === "boolean" ? on : !paused;
        if (paused) {
            pausedAt = now;
            view.cheatsOpen = false;
        } else if (pausedAt) {
            shiftClock(now - pausedAt);
            pausedAt = 0;
        }
        render();
    }

    /* ---------------- shell (UI kit) ---------------- */
    createGameShell(root, {
      prefix: "blp",
      boardClass: "blp-stage",
      category: context.category || META.category,
      hud: {
        chips: [
          { key: "round", label: "ROUND" },
          { key: "status", label: "TURN" },
          { key: "score", label: "SCORE" },
          { key: "lives", label: "LIVES" },
          { key: "time", label: "TIME", priority: "low" },
        ],
        values: {
          round: `1/${ROUNDS}`, status: "Ready",
          score: `0/${TARGET}`, lives: "\u2665".repeat(LIVES), time: "0s",
        },
      },
      info: [],
      board: {
        type: "builder",
        build(board, { mk }) {
          board.style.position = "relative";
          mk("svg", { class: "blp-board", "data-el": "svg", viewBox: "0 0 480 640", "aria-hidden": "true" }, board);
          const pop = mk("div", {
            class: "blp-target-pop", "data-el": "targetPop",
            style: "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:10px;padding:14px 22px;border-radius:16px;color:#fff;font:800 18px/1.25 system-ui,sans-serif;box-shadow:0 16px 40px rgba(15,23,42,.35);opacity:0;transition:opacity .25s ease;pointer-events:none;white-space:nowrap;z-index:2",
          }, board);
          pop.innerHTML = '<i style="width:11px;height:11px;border-radius:50%;background:#fff;display:inline-block"></i><span data-el="targetLine"></span>';
          return {};
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Pop balloons matching the target color to reach 20 points.",
              "Wrong colors cost a point; colored rockets cost a life unless shielded.",
              "You have three lives and four waves. In Versus, the higher score wins.",
            ] },
            { title: "Controls", items: [
              "Click or tap a balloon to pop it.",
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">7</span> pop the highest balloon in that lane.',
              '<span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">H</span> help.',
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          toggles: [
            { key: "cheat", value: "auto", label: "Auto-pop" },
            { key: "cheat", value: "reveal", label: "Highlight target" },
            { key: "cheat", value: "shield", label: "Rocket shield" },
          ],
          cardActions: [
            { key: "cheat", value: "score", label: "+5 points" },
            { key: "cheat", value: "life", label: "+1 life" },
            { key: "cheat", value: "time", label: "+10s turn time" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-el="ovtitle"></span>',
          body: '<p data-el="ovreason"></p>',
          primary: "Rematch", primaryAction: "restart",
        },
      },
      pad: {
        build(padEl, { mk }) {
          for (let i = 1; i <= 7; i++) mk("button", { type: "button", "data-lane": String(i), text: String(i) }, padEl);
        },
      },
    });

    /* UI-kit alias: tombol standar memakai atribut lama. */
    root.querySelectorAll("[data-ui-action]").forEach((b) => {
      const a = b.dataset.uiAction;
      if (a === "pause") b.dataset.pauseBtn = "";
      else if (a === "cheats") b.dataset.act = "cheats";
      else if (a === "restart") b.dataset.act = "restart";
    });
    root.querySelectorAll("[data-cheat-close]").forEach((b) => { b.dataset.act = "cheat-close"; });

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $('[data-hud="status"]');
    const roundChip = $('[data-hud="round"]'), scoreChip = $('[data-hud="score"]');
    const livesChip = $('[data-hud="lives"]'), secsEl = $('[data-hud="time"]');
    const svgEl = $('[data-el="svg"]'), targetPop = $('[data-el="targetPop"]');
    const targetLine = $('[data-el="targetLine"]');
    const cheatsEl = $('[data-ov="cheats"]'), overEl = $('[data-ov="over"]');
    const ovHelp = $('[data-ov="help"]'), ovPause = $('[data-ov="pause"]');
    const pauseBtn = $("[data-pause-btn]");
    const ovTitle = $('[data-el="ovtitle"]'), ovReason = $('[data-el="ovreason"]');

    /* ---------------- board scenery (minimal) ---------------- */
    let scenery =
        '<defs><linearGradient id="bp-sky" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f0f9ff"/><stop offset="1" stop-color="#ffffff"/>' +
        "</linearGradient></defs>" +
        '<rect width="480" height="640" fill="url(#bp-sky)"/>';
    for (let l = 0; l < 7; l++)
        scenery += `<text x="${laneX(l)}" y="630" font-size="11" font-weight="600" fill="#cbd5e1" text-anchor="middle">${l + 1}</text>`;
    svgEl.innerHTML =
        scenery +
        '<g data-el="layer"></g>' +
        '<rect data-el="flash" width="480" height="640" fill="#ef4444" opacity="0" pointer-events="none"/>';
    const layer = $('[data-el="layer"]');
    const flashRect = $('[data-el="flash"]');

    /* ---------------- state helpers ---------------- */
    function startTurn(s, waveNo) {
        const w = WAVES[waveNo % WAVES.length];
        const now = Date.now();
        s.waveNo = waveNo;
        s.target = w.target;
        s.turnEndsAt = now + TURN_MS;
        s.balloons = w.items.map((it, i) => {
            const id = waveNo * 100 + i;
            const size = it.rocket ? "R" : it.size;
            return {
                id, lane: it.lane,
                /* Rocket memakai warna balon sebagai kamuflase (deterministik). */
                color: it.color || (it.rocket ? COLORS[(id * 3 + waveNo) % COLORS.length] : null),
                rocket: !!it.rocket, size,
                vy: SIZES[size].vy, bornAt: now + i * SLOT_MS,
                /* deterministic wobble -> identical motion on every client */
                amp: 6 + ((id * 7) % 9), freq: 0.7 + ((id * 13) % 10) / 10,
                phase: ((id * 37) % 628) / 100,
                popped: false, poppedAt: 0, poppedBy: -1, result: null, points: 0,
            };
        });
    }

    function freshState() {
        const s = {
            v: 1, phase: "play",
            seats: { host: online ? (Math.random() < 0.5 ? 0 : 1) : 0 }, /* random P1/P2 (room only) */
            first: online && Math.random() < 0.5 ? 1 : 0,                 /* random first turn (room only) */
            turn: 0, waveNo: 0, turnsTaken: [0, 0], target: WAVES[0].target,
            players: [
                { score: 0, lives: LIVES, shield: false },
                { score: 0, lives: LIVES, shield: false },
            ],
            balloons: [], turnEndsAt: 0, winner: null, reason: "",
        };
        s.turn = s.first;
        startTurn(s, 0);
        return s;
    }

    function checkEnd(s) {
        if (solo) {
            const p = s.players[0];
            if (p.lives <= 0) {
                s.phase = "over"; s.winner = -1;
                s.reason = `You ran out of lives. Final score ${p.score}.`; return;
            }
            if (p.score >= TARGET) {
                s.phase = "over"; s.winner = 0;
                s.reason = `You reached ${TARGET} points.`; return;
            }
            return;
        }
        for (let i = 0; i < 2; i++) {
            if (s.players[i].lives <= 0) {
                s.phase = "over"; s.winner = 1 - i;
                s.reason = `Player ${i + 1} ran out of lives.`; return;
            }
            if (s.players[i].score >= TARGET) {
                s.phase = "over"; s.winner = i;
                s.reason = `Player ${i + 1} reached ${TARGET} points.`; return;
            }
        }
    }

    function advanceTurn() {
        if (!state || state.phase !== "play") return;
        state.turnsTaken[state.turn]++;
        if (solo) {
            if (state.waveNo + 1 >= WAVES.length) {
                state.phase = "over";
                state.winner = -1;
                state.reason = `You finished with ${state.players[0].score} points after ${ROUNDS} waves.`;
            } else {
                startTurn(state, state.waveNo + 1);
            }
            publish();
            return;
        }
        if (state.turnsTaken[0] >= ROUNDS && state.turnsTaken[1] >= ROUNDS) {
            const a = state.players[0].score, b = state.players[1].score;
            state.phase = "over";
            state.winner = a === b ? -1 : a > b ? 0 : 1;
            state.reason = a === b
                ? `Both players finished with ${a} points.`
                : `Final score ${a} – ${b} after ${ROUNDS} rounds.`;
        } else {
            state.turn = 1 - state.turn;
            startTurn(state, state.waveNo + 1);
        }
        publish();
    }

    const posOf = (b, now) => {
        const age = (now - b.bornAt) / 1000;
        return {
            x: laneX(b.lane) + Math.sin(b.phase + b.freq * age) * b.amp,
            y: 690 - b.vy * age,
        };
    };
    function activeBalloons(now) {
        if (!state) return [];
        return state.balloons
            .filter((b) => !b.popped && now >= b.bornAt && now <= b.bornAt + lifeMs(b))
            .map((b) => ({ b, ...posOf(b, now) }));
    }
    const nameOf = (i) => i === seat() ? playerName : `Player ${i + 1}`;

    /* ---------------- svg builders ---------------- */
    function rocketSvg(b) {
        const p = PALETTE[b.color];
        return (
            '<circle r="36" fill="none" pointer-events="all"/>' +
            '<path class="bp-flame" d="M-6 16 Q0 30 6 16 Z" fill="#fb923c"/>' +
            '<path class="bp-flame" d="M-3 16 Q0 24 3 16 Z" fill="#fde047"/>' +
            `<path d="M-10 6 L-17 18 L-10 16 Z" fill="${p.stroke}"/>` +
            `<path d="M10 6 L17 18 L10 16 Z" fill="${p.stroke}"/>` +
            `<rect x="-10" y="-20" width="20" height="36" rx="9" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2"/>` +
            `<path d="M-10 -18 Q0 -36 10 -18 Z" fill="${p.stroke}"/>` +
            `<ellipse cx="-4" cy="-6" rx="3" ry="7" fill="#fff" opacity=".45"/>` +
            '<circle cy="-6" r="4.5" fill="#f0f9ff" stroke="#64748b" stroke-width="2"/>' +
            badge(46, b.lane + 1)
        );
    }
    const badge = (dy, n) =>
        `<g class="bp-badge" transform="translate(0 ${-dy})">` +
        `<circle r="9" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>` +
        `<text fill="#475569" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">${n}</text>` +
        `</g>`;

    function balloonSvg(b) {
        const p = PALETTE[b.color], r = SIZES[b.size].r;
        return (
            `<circle r="${r + 16}" fill="none" pointer-events="all"/>` +
            `<path d="M0 ${r + 5} C 9 ${r + 14} -7 ${r + 22} 2 ${r + 32}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>` +
            `<polygon points="${(-r * 0.22).toFixed(1)},${(r - 1).toFixed(1)} ${(r * 0.22).toFixed(1)},${(r - 1).toFixed(1)} 0,${(r + 7).toFixed(1)}" fill="${p.stroke}"/>` +
            `<ellipse rx="${(r * 0.82).toFixed(1)}" ry="${r}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="2.5"/>` +
            `<ellipse cx="${(-r * 0.3).toFixed(1)}" cy="${(-r * 0.35).toFixed(1)}" rx="${(r * 0.2).toFixed(1)}" ry="${(r * 0.32).toFixed(1)}" fill="#fff" opacity=".5"/>` +
            badge(r + 14, b.lane + 1)
        );
    }
    function burstSvg(r, fill) {
        let s = `<circle r="${(r * 0.45).toFixed(1)}" fill="${fill}"/>`;
        for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8;
            s += `<line x1="${(Math.cos(a) * r * 0.55).toFixed(1)}" y1="${(Math.sin(a) * r * 0.55).toFixed(1)}" x2="${(Math.cos(a) * r * 1.3).toFixed(1)}" y2="${(Math.sin(a) * r * 1.3).toFixed(1)}" stroke="${fill}" stroke-width="5" stroke-linecap="round"/>`;
        }
        return s;
    }
    function boomSvg() {
        let s = '<circle r="16" fill="#fde047"/>';
        for (let i = 0; i < 10; i++) {
            const a = (Math.PI * 2 * i) / 10;
            s += `<line x1="${(Math.cos(a) * 15).toFixed(1)}" y1="${(Math.sin(a) * 15).toFixed(1)}" x2="${(Math.cos(a) * 42).toFixed(1)}" y2="${(Math.sin(a) * 42).toFixed(1)}" stroke="${i % 2 ? "#ef4444" : "#f97316"}" stroke-width="6" stroke-linecap="round"/>`;
        }
        return s;
    }
    function popText(x, y, str, fill) {
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", x.toFixed(1));
        t.setAttribute("y", y.toFixed(1));
        t.setAttribute("font-size", "20");
        t.setAttribute("font-weight", "700");
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("fill", fill);
        t.setAttribute("pointer-events", "none");
        t.textContent = str;
        layer.appendChild(t);
        view.texts.push({ el: t, x, y, born: Date.now() });
    }

    /* ---------------- board sync + fx ---------------- */
    function clearBoard() {
        els.forEach((g) => g.remove()); els.clear();
        view.fx.forEach((f) => f.g.remove()); view.fx = [];
        view.texts.forEach((t) => t.el.remove()); view.texts = [];
        flashRect.setAttribute("opacity", "0");
    }

    function spawnPopFx(b, g, now) {
        const { x, y } = posOf(b, b.poppedAt);
        const r = SIZES[b.size].r;
        g.removeAttribute("data-bal");
        g.setAttribute("pointer-events", "none");
        let kind = "pop";
        if (b.result === "pop") {
            g.innerHTML = burstSvg(r, PALETTE[b.color].fill);
            popText(x, y - r - 12, `+${b.points}`, PALETTE[b.color].stroke);
        } else if (b.result === "oops") {
            kind = "oops";
            popText(x, y - r - 12, "-1", "#ef4444");
        } else if (b.result === "boom") {
            kind = "boom";
            g.innerHTML = boomSvg();
            popText(x, y - 40, "-\u2665", "#ef4444");
            view.flashUntil = now + 260;
            view.shakeUntil = now + 320;
        } else { /* shield */
            g.innerHTML = burstSvg(26, "#0ea5e9");
            popText(x, y - 40, "safe", "#0ea5e9");
        }
        view.fx.push({ g, x, y, born: now, kind });
    }

    function syncBalloons(now) {
        if (view.waveKey !== state.waveNo) {
            clearBoard();
            view.waveKey = state.waveNo;
        }
        for (const b of state.balloons) {
            let g = els.get(b.id);
            if (b.popped) {
                if (g) { spawnPopFx(b, g, now); els.delete(b.id); }
                continue;
            }
            const age = now - b.bornAt;
            if (age < 0 || age > lifeMs(b)) {
                if (g) { g.remove(); els.delete(b.id); }
                continue;
            }
            if (!g) {
                g = document.createElementNS(NS, "g");
                g.setAttribute("class", "bp-bal");
                g.setAttribute("data-bal", String(b.id));
                g.innerHTML = b.rocket ? rocketSvg(b) : balloonSvg(b);
                layer.appendChild(g);
                els.set(b.id, g);
            }
            const { x, y } = posOf(b, now);
            g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
            g.classList.toggle("bp-glow", view.reveal && !b.rocket && b.color === state.target);
        }
    }

    function updateFx(now) {
        for (let i = view.fx.length - 1; i >= 0; i--) {
            const f = view.fx[i], t = (now - f.born) / 320;
            if (t >= 1) { f.g.remove(); view.fx.splice(i, 1); continue; }
            let tr = `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)})`;
            if (f.kind === "oops")
                tr += ` translate(0 ${(70 * t).toFixed(1)}) scale(${Math.max(0.08, 1 - 0.8 * t).toFixed(3)})`;
            else
                tr += ` scale(${(f.kind === "boom" ? 0.6 + 1.6 * t : 0.55 + 1.15 * t).toFixed(3)})`;
            f.g.setAttribute("transform", tr);
            f.g.setAttribute("opacity", (1 - t).toFixed(3));
        }
        for (let i = view.texts.length - 1; i >= 0; i--) {
            const f = view.texts[i], t = (now - f.born) / 650;
            if (t >= 1) { f.el.remove(); view.texts.splice(i, 1); continue; }
            f.el.setAttribute("y", (f.y - 46 * t).toFixed(1));
            f.el.setAttribute("opacity", (1 - t).toFixed(3));
        }
        flashRect.setAttribute("opacity", (Math.max(0, view.flashUntil - now) / 260 * 0.35).toFixed(3));
        svgEl.classList.toggle("bp-shake", now < view.shakeUntil);
        if (targetPop) targetPop.style.opacity = now < view.targetUntil ? "1" : "0";
    }

    function updateTimer(now) {
        if (!state) return;
        const rem = Math.max(0, state.turnEndsAt - now);
        const s = Math.ceil(rem / 1000);
        if (s !== view.shownSec) {
            view.shownSec = s;
            secsEl.textContent = `${s}s`;
            secsEl.style.color = s <= 5 ? "#ef4444" : "";
        }
    }

    /* ---------------- render (state -> DOM) ---------------- */
    function render() {
        ovHelp.hidden = !helpOpen;
        ovPause.hidden = !paused || helpOpen;
        if (helpOpen || paused) view.cheatsOpen = false;
        if (pauseBtn) {
            const want = paused ? "play" : "pause";
            if (pauseBtn.dataset.iconState !== want) {
                pauseBtn.dataset.iconState = want;
                const ico = pauseBtn.querySelector("svg");
                if (ico) ico.outerHTML = iconSVG(want, { size: 14 });
                const label = pauseBtn.querySelector(".gui-btn-label");
                if (label) label.textContent = paused ? "Resume" : "Pause";
            }
        }
        if (!state) {
            statusEl.textContent = online ? "Waiting for host\u2026" : "Ready";
            return;
        }
        const me = seat();
        const p = state.players[me];
        roundChip.textContent = `${Math.min(ROUNDS, solo ? state.waveNo + 1 : Math.floor(state.waveNo / 2) + 1)}/${ROUNDS}`;
        scoreChip.textContent = `${p.score}/${TARGET}`;
        livesChip.textContent = "\u2665".repeat(p.lives) + "\u2661".repeat(Math.max(0, LIVES - p.lives));
        livesChip.style.color = p.lives <= 1 ? "#ef4444" : "";

        statusEl.textContent =
            state.phase === "over" ? "Finished"
                : state.turn === me ? "Your turn" + (view.auto ? " \u00b7 auto" : "")
                    : `${nameOf(state.turn)}'s turn`;

        overEl.hidden = state.phase !== "over" || helpOpen || paused;
        if (state.phase === "over") {
            ovTitle.textContent = solo
                ? (state.winner === 0 ? "You win" : "Game over")
                : state.winner === -1 ? "Draw" : state.winner === me ? "You win" : `${nameOf(state.winner)} wins`;
            ovReason.textContent = state.reason;
        }

        cheatsEl.hidden = !view.cheatsOpen || helpOpen || paused;
        const setToggle = (key, on) => {
            const b = cheatsEl.querySelector(`[data-cheat="${key}"]`);
            if (!b) return;
            const em = b.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            b.classList.toggle("on", on);
        };
        setToggle("auto", view.auto);
        setToggle("reveal", view.reveal);
        setToggle("shield", state.players[me].shield);

        if (view.lastWave !== state.waveNo) {
            view.lastWave = state.waveNo;
            /* Ditunggu sampai panduan/pause ditutup agar notifikasi tidak terlewat. */
            view.pendingTarget = true;
        }
    }

    function showTargetNotice() {
        if (!state || !targetLine || !targetPop) return;
        targetLine.textContent = `Pop the ${state.target.toUpperCase()} balloons!`;
        targetPop.style.background = PALETTE[state.target].stroke;
        view.targetUntil = Date.now() + 2000;
    }

    function publish() {
        render();
        /* Only the host writes canonical state to Firebase. */
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------------- canonical mutations (host / solo only) ---------------- */
    function applyAction(action, actor) {
        if (disposed || !state || !authority()) return;
        if (actor !== 0 && actor !== 1) return;
        if (!action || typeof action.type !== "string") return;

        if (action.type === "restart") {
            state = freshState(); /* re-randomizes seats + first turn */
            clearBoard();
            view.waveKey = -1;
            view.lastWave = -1;
            helpOpen = false; paused = false; pausedAt = 0; helpOpenedAt = Date.now(); view.cheatsOpen = false;
            publish();
            return;
        }
        if (state.phase !== "play") return;

        if (action.type === "pop") {
            if (actor !== state.turn) return;
            const b = state.balloons.find((x) => x.id === action.id);
            if (!b || b.popped) return;
            const now = Date.now();
            if (now < b.bornAt || now > b.bornAt + lifeMs(b) + 300) return;
            b.popped = true; b.poppedAt = now; b.poppedBy = actor;
            const p = state.players[actor];
            if (b.rocket) {
                if (p.shield) { b.result = "shield"; b.points = 0; }
                else { p.lives = Math.max(0, p.lives - 1); b.result = "boom"; b.points = 0; }
            } else if (b.color === state.target) {
                b.points = SIZES[b.size].pts;
                p.score += b.points;
                b.result = "pop";
            } else {
                p.score = Math.max(0, p.score - 1);
                b.result = "oops"; b.points = -1;
            }
            checkEnd(state);
            publish();
        } else if (action.type === "cheat") {
            const p = state.players[actor];
            switch (action.key) {
                case "shield": p.shield = !p.shield; break;
                case "score": p.score += 5; checkEnd(state); break;
                case "life": p.lives = Math.min(5, p.lives + 1); break;
                case "time":
                    if (actor !== state.turn) return;
                    state.turnEndsAt += 10000;
                    break;
                default: return;
            }
            publish();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, seat());
    }

    /* ---------------- auto-pop cheat ---------------- */
    function autoStep(now) {
        if (!view.auto || !state || state.phase !== "play" || state.turn !== seat()) return;
        if (now - view.lastAuto < 420) return;
        const t = activeBalloons(now)
            .filter((o) => !o.b.rocket && o.b.color === state.target)
            .sort((a, b) => a.y - b.y)[0];
        if (t) { submitAction({ type: "pop", id: t.b.id }); view.lastAuto = now; }
    }

    /* ---------------- frame loop ---------------- */
    function tick() {
        if (disposed) return;
        const now = Date.now();
        if (state && !paused && !helpOpen) {
            if (view.pendingTarget) { showTargetNotice(); view.pendingTarget = false; }
            if (authority() && state.phase === "play") {
                const allDone = state.balloons.length > 0 &&
                    state.balloons.every((b) => b.popped || now > b.bornAt + lifeMs(b));
                if (now >= state.turnEndsAt || allDone) advanceTurn();
            }
            syncBalloons(now);
            autoStep(now);
            updateFx(now);
            updateTimer(now);
        }
        view.raf = requestAnimationFrame(tick);
    }

    /* ---------------- input: mouse / touch / keyboard / virtual pad ---------------- */
    function lanePop(n) {
        if (!state || state.phase !== "play" || state.turn !== seat() || paused || helpOpen) return;
        const pick = activeBalloons(Date.now())
            .filter((o) => o.b.lane === n - 1)
            .sort((a, b) => a.y - b.y)[0]; /* highest balloon in that lane */
        if (pick) submitAction({ type: "pop", id: pick.b.id });
    }

    function onPointer(e) {
        if (!state || state.phase !== "play" || state.turn !== seat() || paused || helpOpen) return;
        const g = e.target && e.target.closest ? e.target.closest("[data-bal]") : null;
        if (!g) return;
        e.preventDefault();
        submitAction({ type: "pop", id: Number(g.getAttribute("data-bal")) });
    }

    function onKey(e) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (helpOpen) {
            if (k === "Escape" || k === "h" || k === "H" || k === "Enter") toggleHelp(false);
            return;
        }
        if (paused) {
            if (k === "p" || k === "P" || k === "Escape" || k === "Enter") togglePause(false);
            return;
        }
        if (k >= "1" && k <= "7") lanePop(Number(k));
        else if (k === "c" || k === "C") { view.cheatsOpen = !view.cheatsOpen; render(); }
        else if (k === "p" || k === "P") togglePause();
        else if (k === "h" || k === "H") toggleHelp();
        else if (k === "r" || k === "R") submitAction({ type: "restart" });
        else if (k === "Enter" && state && state.phase === "over") submitAction({ type: "restart" });
        else if (k === "Escape" && view.cheatsOpen) { view.cheatsOpen = false; render(); }
    }

    function handleClick(event) {
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-pause-btn]")) { togglePause(); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        const act = t.closest("[data-act]");
        if (act) {
            if (act.dataset.act === "restart") submitAction({ type: "restart" });
            else if (act.dataset.act === "cheats") { view.cheatsOpen = !view.cheatsOpen; render(); }
            else if (act.dataset.act === "cheat-close") { view.cheatsOpen = false; render(); }
            return;
        }
        const ch = t.closest("[data-cheat]");
        if (ch) {
            const k = ch.dataset.cheat;
            if (k === "auto") { view.auto = !view.auto; render(); }
            else if (k === "reveal") { view.reveal = !view.reveal; render(); }
            else submitAction({ type: "cheat", key: k });
            return;
        }
        const lane = t.closest("[data-lane]");
        if (lane) lanePop(Number(lane.dataset.lane));
    }

    root.addEventListener("click", handleClick);
    svgEl.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);

    /* ---------------- boot: room (host/guest) or solo ---------------- */
    const unsubs = [];
    const sub = (u) => { if (typeof u === "function") unsubs.push(u); };

    if (online) {
        sub(room.onRoom((nextRoom) => { roomData = nextRoom; if (!disposed) render(); }));
        if (room.isHost) {
            state = freshState();
            publish();
            /* guest occupies the opposite randomized seat */
            sub(room.onAction((action) => applyAction(action, 1 - state.seats.host)));
        } else {
            sub(room.onState((nextState) => { if (disposed) return; state = nextState; render(); }));
        }
    } else {
        state = freshState(); /* solo run */
        render();
    }
    view.raf = requestAnimationFrame(tick);

    return {
        destroy() {
            disposed = true;
            cancelAnimationFrame(view.raf);
            root.removeEventListener("click", handleClick);
            svgEl.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
            unsubs.forEach((u) => { try { u(); } catch (_) { } });
            clearBoard();
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}