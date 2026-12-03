/* ==== GAME: farkle.js ==== */
/*
 * Farkle — push-your-luck dice duel (real Farkle rules).
 * Template: export META + mount(root, context).
 * Setelah menyalin file ini, jalankan: node tools/build-games-manifest.mjs
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- farkle (.fk-) ---- */
.game-app[data-fk]{color:var(--gui-ink);font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;-webkit-user-select:none;user-select:none}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]{position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;padding:0;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]>.gui-board-top{z-index:3}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]>.gui-ov{z-index:4}
.game-app[data-fk].game-fill>.game-panel.fk-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.fk-layout{display:grid;grid-template-columns:minmax(190px,248px) minmax(0,1fr);flex:1 1 auto;min-width:0;min-height:0;width:100%}
.game-app[data-fk] .fk-board[data-board]:has(.gui-board-top) .fk-layout{padding-top:56px}

/* kartu skor di sisi kiri board */
.fk-side{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:0;padding:14px 12px;border-right:1px solid var(--gui-line);background:var(--gui-surface);overflow:auto}
.fk-side-head{font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--gui-accent)}
.fk-combo-list{display:flex;flex-direction:column;gap:4px}
.fk-combo{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;min-height:30px;padding:4px 6px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft)}
.fk-combo-dice{display:inline-flex;align-items:center;gap:2px}
.fk-mini-die{display:block;width:16px;height:16px;flex:none}
.fk-mini-bg{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:5}
.fk-mini-pip{fill:var(--gui-ink)}
.fk-combo-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gui-muted);font-size:11px}
.fk-combo-pts{color:var(--gui-ink);font-size:11px;font-variant-numeric:tabular-nums}
.fk-side-foot{margin-top:auto;padding-top:10px;border-top:1px solid var(--gui-line);color:var(--gui-muted);font-size:10px;line-height:1.5}

/* nampan dadu */
.fk-main{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-width:0;min-height:0;padding:clamp(12px,2vw,22px)}
.fk-tray{position:relative;display:flex;align-items:center;justify-content:center;width:100%;max-width:760px;min-height:220px;padding:clamp(18px,3vw,34px);border:1px solid var(--gui-line);border-radius:14px;background:radial-gradient(ellipse at 50% 38%,color-mix(in srgb,var(--gui-accent-soft) 55%,var(--gui-surface-soft)),var(--gui-surface-soft) 72%);box-shadow:inset 0 2px 0 color-mix(in srgb,var(--gui-surface) 70%,transparent),inset 0 -12px 24px color-mix(in srgb,var(--gui-ink) 7%,transparent)}
.fk-tray::before{content:"";position:absolute;inset:8px;border:1px solid var(--gui-line);border-radius:10px;opacity:.7;pointer-events:none}
.fk-tray::after{content:"";position:absolute;left:8%;right:8%;bottom:8px;height:1px;background:var(--gui-line);opacity:.6;pointer-events:none}
.fk-dice{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:clamp(10px,1.8vw,20px);width:100%;max-width:640px;perspective:800px}
.fk-die{--fk-tilt:rotateX(9deg) rotateZ(-3deg);position:relative;flex:none;width:clamp(52px,7.5vw,76px);height:clamp(56px,8vw,82px);padding:0;border:0;background:none;color:var(--gui-ink);cursor:pointer;transform:var(--fk-tilt);transform-style:preserve-3d;touch-action:manipulation;transition:transform .16s ease,filter .16s ease,opacity .16s ease}
.fk-die svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 7px 5px color-mix(in srgb,var(--gui-ink) 24%,transparent))}
.fk-die-side{fill:color-mix(in srgb,var(--gui-ink) 20%,var(--gui-surface))}
.fk-die-bg{fill:var(--gui-surface);stroke:var(--gui-line);stroke-width:2;transition:fill .15s ease,stroke .15s ease}
.fk-pip{fill:var(--gui-ink);transition:fill .15s ease}
.fk-die:not(.locked):hover{transform:var(--fk-tilt) translateY(-4px)}
.fk-die:not(.locked):hover .fk-die-bg{stroke:var(--gui-accent)}
.fk-die.sel{transform:var(--fk-tilt) translateY(-7px) scale(1.04)}
.fk-die.sel svg{filter:drop-shadow(0 10px 8px color-mix(in srgb,var(--gui-accent) 40%,transparent))}
.fk-die.sel .fk-die-bg{fill:var(--gui-accent-soft);stroke:var(--gui-accent);stroke-width:3}
.fk-die.sel .fk-pip{fill:var(--gui-accent)}
.fk-die.ghost .fk-die-bg{fill:none;stroke:var(--gui-line);stroke-dasharray:5 6}
.fk-die.ghost .fk-die-side{opacity:0}
.fk-die.ghost svg{filter:none;opacity:.7}
.fk-die.off{opacity:.2;filter:grayscale(1);pointer-events:none}
.fk-die.locked{cursor:default}
.fk-die.dead .fk-die-bg{fill:color-mix(in srgb,var(--gui-red) 12%,var(--gui-surface));stroke:var(--gui-red)}
.fk-die.dead .fk-pip{fill:var(--gui-red)}
.fk-die.spent{opacity:.55}
.fk-die.rolling{animation:fkRoll .46s ease-in-out}
@keyframes fkRoll{0%{transform:rotateX(9deg) rotateZ(-3deg) translateY(0)}25%{transform:rotateX(9deg) rotateZ(-11deg) translateY(-9px)}50%{transform:rotateX(9deg) rotateZ(4deg) translateY(-2px)}75%{transform:rotateX(9deg) rotateZ(-7deg) translateY(-7px)}100%{transform:rotateX(9deg) rotateZ(-3deg) translateY(0)}}
.fk-die.nope{animation:fkNope .38s ease-out}
@keyframes fkNope{0%,100%{transform:var(--fk-tilt) translateX(0)}25%{transform:var(--fk-tilt) translateX(-5px)}50%{transform:var(--fk-tilt) translateX(5px)}75%{transform:var(--fk-tilt) translateX(-3px)}}
.fk-note{max-width:min(100%,640px);min-height:1.5em;text-align:center;color:var(--gui-muted);font-size:clamp(11px,1.6vw,13px);letter-spacing:.03em}
.fk-result{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.fk-result b{font-size:clamp(22px,4vw,34px);font-weight:800;line-height:1.1}
.fk-result span{color:var(--gui-muted);font-size:12px;font-variant-numeric:tabular-nums}
.fk-result.win b{color:var(--gui-green)}
.fk-result.lose b{color:var(--gui-red)}
.fk-result.draw b{color:var(--gui-amber)}
@media (max-width:640px){
.fk-layout{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);overflow:auto}
.game-app[data-fk] .fk-board[data-board]:has(.gui-board-top) .fk-layout{padding-top:72px}
.fk-side{max-height:228px;padding:10px;border-right:0;border-bottom:1px solid var(--gui-line)}
.fk-combo-list{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.fk-combo{min-height:24px;padding:3px 5px}
.fk-combo-label{font-size:10px}
.fk-combo-pts{font-size:10px}
.fk-main{justify-content:flex-start;padding:12px 8px}
.fk-tray{min-height:160px;padding:16px 10px}
.fk-dice{gap:6px}
.fk-die{width:clamp(44px,13vw,58px);height:clamp(48px,14vw,62px)}
}
@media (prefers-reduced-motion:reduce){.fk-die,.fk-die-bg,.fk-pip{transition:none}.fk-die.rolling,.fk-die.nope{animation:none}}
`;


export const META = {
    id: "farkle", // harus sama dengan nama file (tanpa .js)
    name: "Farkle",
    category: "casino",
    catLabel: "Casino",
    desc: "Push-your-luck dice duel. Bank combos, dodge farkles, race to 10,000.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="21" width="20" height="20" rx="5"/><circle cx="10" cy="28" r="1.7" fill="currentColor" stroke="none"/><circle cx="16" cy="34" r="1.7" fill="currentColor" stroke="none"/><rect x="27" y="3" width="18" height="18" rx="5"/><circle cx="33.5" cy="9.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="36" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="38.5" cy="14.5" r="1.7" fill="currentColor" stroke="none"/><path d="M41 44V27M35 33l6-6 6 6"/></svg>',
    bg: ["#c7d2fe", "#6366f1"],
};

/* ================= pure rules ================= */

const TARGET = 10000;          // classic Farkle target
const FARKLE_LIMIT = 3;        // three consecutive farkles...
const FARKLE_PENALTY = 1000;   // ...cost 1000 points
const STRAIGHT_PTS = 1500;
const PAIRS_PTS = 1500;
const TWO_TRIPLETS_PTS = 2500;

/* chance a fresh roll of n dice has no scoring combo */
const FARKLE_RISK = { 1: 0.67, 2: 0.44, 3: 0.28, 4: 0.13, 5: 0.08, 6: 0.02 };

/* pip layout on a 60x60 die face */
const PIP = {
    0: [],
    1: [[30, 30]],
    2: [[20, 20], [40, 40]],
    3: [[20, 20], [30, 30], [40, 40]],
    4: [[20, 20], [40, 20], [20, 40], [40, 40]],
    5: [[20, 20], [40, 20], [30, 30], [20, 40], [40, 40]],
    6: [[20, 20], [40, 20], [20, 30], [40, 30], [20, 40], [40, 40]],
};

/* ringkasan skor di panel samping board (sumber aturan tetap kode di atas) */
const COMBOS = [
    { faces: [1], label: "Single 1", pts: "100" },
    { faces: [5], label: "Single 5", pts: "50" },
    { faces: [1, 1, 1], label: "Three 1s", pts: "1,000" },
    { faces: [2, 2, 2], label: "Three 2s", pts: "200" },
    { faces: [3, 3, 3], label: "Three 3s", pts: "300" },
    { faces: [4, 4, 4], label: "Three 4s", pts: "400" },
    { faces: [5, 5, 5], label: "Three 5s", pts: "500" },
    { faces: [6, 6, 6], label: "Three 6s", pts: "600" },
    { faces: [1, 2, 3], label: "Straight", pts: "1,500" },
    { faces: [2, 2, 3], label: "3 pairs", pts: "1,500" },
    { faces: [1, 1, 6], label: "2 triplets", pts: "2,500" },
];

/* mini die untuk kartu skor — dibuat lewat mk(), bukan string HTML */
function appendMiniDie(mk, parent, face) {
    const svg = mk("svg", { viewBox: "0 0 60 60", class: "fk-mini-die", "aria-hidden": "true" }, parent);
    mk("rect", { class: "fk-mini-bg", x: 3, y: 3, width: 54, height: 54, rx: 12 }, svg);
    const g = mk("g", { class: "fk-mini-pips" }, svg);
    (PIP[face] || []).forEach((p) =>
        mk("circle", { class: "fk-mini-pip", cx: p[0], cy: p[1], r: 6 }, g));
}

function rollDice(n) {
    const a = [];
    for (let i = 0; i < n; i++) a.push(1 + ((Math.random() * 6) | 0));
    return a;
}

function tally(dice) {
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < dice.length; i++) {
        const v = dice[i];
        if (v < 1 || v > 6) return null;
        c[v] += 1;
    }
    return c;
}

const tripleVal = (n) => (n === 1 ? 1000 : n * 100);
const oakMult = (k) => Math.pow(2, k - 3); // 4-kind x2, 5-kind x4, 6-kind x8

/* best score using EVERY die in counts c; -1 if they cannot all score */
const memo = new Map();
function bestScore(c) {
    const key = c.join("");
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let total = 0;
    for (let n = 1; n <= 6; n++) total += c[n];
    let best = -1;
    if (total === 0) {
        best = 0;
    } else {
        if (c[1] > 0) {
            c[1] -= 1;
            const s = bestScore(c);
            c[1] += 1;
            if (s >= 0 && 100 + s > best) best = 100 + s;
        }
        if (c[5] > 0) {
            c[5] -= 1;
            const s = bestScore(c);
            c[5] += 1;
            if (s >= 0 && 50 + s > best) best = 50 + s;
        }
        for (let n = 1; n <= 6; n++) {
            if (c[n] < 3) continue;
            for (let k = 3; k <= c[n]; k++) {
                c[n] -= k;
                const s = bestScore(c);
                c[n] += k;
                if (s >= 0) {
                    const p = tripleVal(n) * oakMult(k) + s;
                    if (p > best) best = p;
                }
            }
        }
        if (total === 6) {
            let straight = true, allPairs = true, trips = 0;
            for (let n = 1; n <= 6; n++) {
                if (c[n] !== 1) straight = false;
                if (c[n] % 2 !== 0) allPairs = false;
                if (c[n] === 3) trips += 1;
            }
            if (straight && best < STRAIGHT_PTS) best = STRAIGHT_PTS;
            if (allPairs && best < PAIRS_PTS) best = PAIRS_PTS; // incl. 4-of-a-kind + pair
            if (trips === 2 && best < TWO_TRIPLETS_PTS) best = TWO_TRIPLETS_PTS;
        }
    }
    memo.set(key, best);
    return best;
}

/* points for the selected subset; 0 when the selection is not valid */
function selectionScore(dice, sel) {
    if (!dice || !sel || sel.length === 0) return 0;
    if (!tally(dice)) return 0;
    const sc = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < sel.length; i++) {
        const idx = sel[i];
        if (idx < 0 || idx >= dice.length) return 0;
        sc[dice[idx]] += 1;
    }
    const s = bestScore(sc);
    return s > 0 ? s : 0;
}

/* any scoring die or combo present? (farkle detection) */
function hasAnyScore(dice) {
    const c = tally(dice);
    if (!c) return false;
    if (c[1] > 0 || c[5] > 0) return true;
    for (let n = 1; n <= 6; n++) if (c[n] >= 3) return true;
    if (dice.length === 6) {
        let straight = true, allPairs = true;
        for (let n = 1; n <= 6; n++) {
            if (c[n] !== 1) straight = false;
            if (c[n] % 2 !== 0) allPairs = false;
        }
        if (straight || allPairs) return true;
    }
    return false;
}

/* cheat: a roll that is guaranteed to contain something scoring */
function luckyRoll(n) {
    let d = rollDice(n);
    for (let i = 0; i < 80 && !hasAnyScore(d); i++) d = rollDice(n);
    return d;
}

/* dice the bot sets aside: one clean combo, else combos + all 1s and 5s */
function aiKeepDice(dice) {
    const all = dice.map((v, i) => i);
    if (selectionScore(dice, all) >= 300) return all;
    const c = tally(dice);
    const keep = [];
    for (let n = 1; n <= 6; n++) {
        if (c[n] >= 3)
            for (let i = 0; i < dice.length; i++)
                if (dice[i] === n) keep.push(i);
    }
    for (let i = 0; i < dice.length; i++) {
        if ((dice[i] === 1 || dice[i] === 5) && keep.indexOf(i) < 0) keep.push(i);
    }
    return keep.sort((a, b) => a - b);
}

/* bot decision: bank the turn pot or roll again */
function botPlan(st) {
    const me = st.turn, opp = 1 - me;
    const tp = st.turnPts, n = st.dice.length;
    if (st.totals[me] + tp >= TARGET) return "bank";
    if (st.targetBy === opp) {
        /* final turn: nothing to lose, must overtake the leader */
        return st.totals[me] + tp > st.totals[opp] ? "bank" : "roll";
    }
    if (n === 0) return "roll"; // hot dice
    const risk = FARKLE_RISK[n] !== undefined ? FARKLE_RISK[n] : 0.3;
    if (tp >= Math.max(250, Math.round(risk * 900))) return "bank";
    if (tp >= 200 && n <= 2) return "bank";
    return "roll";
}

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"farkle"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    const NAMES = online ? ["Player 1", "Player 2"] : ["You", "Rival"];
    const seatName = (s) => NAMES[s];
    const fmt = (n) => n.toLocaleString("en-US");
    const mySeat = () =>
        online ? (room.isHost ? (state ? state.hostSeat : 0) : state ? 1 - state.hostSeat : 1) : 0;

    /* UI overlay state: help outranks cheats, cheats outranks pause.
     * Panduan internal selalu tampil lebih dulu setiap kali masuk game. */
    let helpOpen = true;
    let cheatsOpen = false;
    let paused = false;

    /* ---------------- shell: shared HUD, board and overlays ---------------- */
    const ui = createGameShell(root, {
      prefix: "fk-game",
      dataKey: "fk",
      category: context.category || META.category,
      boardClass: "fk-board",
      hud: {
        keys: { bet: "pot", score: "score0" },
        hiddenChips: ["best", "turn"],
        values: { pot: "0", score0: "0" },
      },
      info: [
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip" data-seat-chip="0"><span data-hud-name="0">You</span> <span class="gui-bar"><i data-hud="bar0"></i></span></span>' },
        { raw: '<span class="gui-chip" data-seat-chip="1"><span data-hud-name="1">Rival</span> <b data-hud="score1">0</b> <span class="gui-bar"><i data-hud="bar1"></i></span></span>' },
        { raw: '<span class="gui-chip" data-hud="streak0" hidden>F×0</span>' },
        { raw: '<span class="gui-chip" data-hud="streak1" hidden>F×0</span>' },
        { raw: '<span class="gui-chip" data-hud="lucky0" hidden>LUCKY You</span>' },
        { raw: '<span class="gui-chip" data-hud="lucky1" hidden>LUCKY Rival</span>' },
        { raw: '<span class="gui-chip">DICE <b data-hud="left">6</b></span>' },
      ],
      controls: [
        { label: "Roll 6 dice", variant: "gui-primary", attrs: ' data-act="roll" title="Space / Enter"' },
        { label: "Bank", attrs: ' data-act="bank" title="B"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const layout = mk("div", { class: "fk-layout" }, board);

          /* kartu skor ringkas di sisi board */
          const side = mk("aside", { class: "fk-side", "aria-label": "Scoring guide" }, layout);
          mk("div", { class: "fk-side-head", text: "SCORING" }, side);
          const list = mk("div", { class: "fk-combo-list" }, side);
          COMBOS.forEach((combo) => {
            const row = mk("div", { class: "fk-combo" }, list);
            const faces = mk("span", { class: "fk-combo-dice", "aria-hidden": "true" }, row);
            combo.faces.forEach((face) => appendMiniDie(mk, faces, face));
            mk("span", { class: "fk-combo-label", text: combo.label }, row);
            mk("b", { class: "fk-combo-pts", text: combo.pts }, row);
          });
          mk("div", { class: "fk-side-foot", text: "First to 10,000 · 3 farkles = −1,000" }, side);

          /* nampan dadu di tengah board */
          const main = mk("div", { class: "fk-main" }, layout);
          const tray = mk("div", { class: "fk-tray" }, main);
          mk("div", { class: "fk-dice", "data-dice": "" }, tray);
          mk("div", { class: "fk-note", "data-note": "" }, main);
        },
      },
      overlays: {
        over: {
          title: "Game over",
          body: '<div class="fk-result" data-result><b data-result-text></b><span data-result-score></span></div>',
          note: "R to restart",
          primary: "Play again", primaryAction: "restart",
        },
        pause: {
          title: "Paused",
          primary: "Resume", primaryAction: "resume",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          note: "Press C to toggle this panel",
          cardActions: [
            { key: "cheat", value: "turn500", label: "+500 turn pot" },
            { key: "cheat", value: "score1000", label: "+1,000 score" },
            { key: "cheat", value: "lucky", label: "Lucky next roll (no farkle)" },
            { key: "cheat", value: "straight", label: "Serve a straight (1–6)" },
            { key: "cheat", value: "win", label: "Instant win" },
          ],
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              'Click scoring dice, then <span class="gui-kbd">Space</span> / <span class="gui-kbd">Enter</span> to roll again, or <span class="gui-kbd">B</span> to bank.',
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">6</span> select the matching die.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap dice to select them, then tap Roll again or Bank.",
              "Use the HUD icons for help, cheats, pause, restart and exit.",
            ] },
            { title: "Rules", items: [
              "Score with 1s (100), 5s (50), triples and above, straights (1,500) or three pairs (1,500).",
              "All six scoring dice roll again for free — hot dice.",
              "A farkle loses the turn pot; three in a row cost 1,000 points.",
              "First to 10,000 triggers one final turn for the opponent.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });
    /* ---------------- refs ---------------- */
    const $ = (sel) => root.querySelector(sel);

    const statusEl = $("[data-status]");
    const diceBox = $("[data-dice]");
    const noteEl = $("[data-note]");
    const potEl = $("[data-hud='pot']");
    const leftEl = $("[data-hud='left']");
    const controlsEl = $(".gui-controls");
    const rollBtn = $('[data-act="roll"]');
    const bankBtn = $('[data-act="bank"]');
    const resultEl = $("[data-result]");
    const resultText = $("[data-result-text]");
    const resultScore = $("[data-result-score]");
    const ov = {
        over: $('[data-ov="over"]'),
        pause: $('[data-ov="pause"]'),
        cheat: $('[data-ov="cheats"]'),
        help: $('[data-ov="help"]'),
    };
    const hud = {
        name: [0, 1].map((i) => $('[data-hud-name="' + i + '"]')),
        score: [0, 1].map((i) => $('[data-hud="score' + i + '"]')),
        bar: [0, 1].map((i) => $('[data-hud="bar' + i + '"]')),
        seat: [0, 1].map((i) => $('[data-seat-chip="' + i + '"]')),
        streak: [0, 1].map((i) => $('[data-hud="streak' + i + '"]')),
        lucky: [0, 1].map((i) => $('[data-hud="lucky' + i + '"]')),
    };
    const cheatsBtn = $("[data-cheats]");
    const show = (el) => el.removeAttribute("hidden");
    const hide = (el) => el.setAttribute("hidden", "");

    /* ---------------- dice elements ---------------- */
    const dieEls = [];
    for (let i = 0; i < 6; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "fk-die ghost";
        b.dataset.die = String(i);
        b.setAttribute("aria-label", "Die " + (i + 1));
        b.innerHTML =
            '<svg viewBox="0 0 60 68" aria-hidden="true">' +
            '<rect class="fk-die-side" x="3" y="10" width="54" height="54" rx="12"></rect>' +
            '<rect class="fk-die-bg" x="3" y="2" width="54" height="54" rx="12"></rect>' +
            '<g class="fk-pips"></g></svg>';
        diceBox.appendChild(b);
        dieEls.push(b);
    }
    function setFace(el, v) {
        el.querySelector(".fk-pips").innerHTML = (PIP[v] || [])
            .map((p) => '<circle class="fk-pip" cx="' + p[0] + '" cy="' + p[1] + '" r="5"></circle>')
            .join("");
    }
    function paintFaces() {
        const n = state ? state.dice.length : 0;
        for (let i = 0; i < 6; i++) setFace(dieEls[i], i < n ? state.dice[i] : 0);
    }

    /* ---------------- pause-aware timers ---------------- */
    /* Wall-clock anchors shift on resume: flow, bot steps, FX and the dice
       roll animation never jump forward after help / cheats / pause. */
    const timers = new Set();
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
            if (rec.id) clearTimeout(rec.id);
            rec.id = setTimeout(() => {
                rec.id = 0;
                if (freezeAt) return;
                timers.delete(rec);
                if (!destroyed) fn();
            }, Math.max(0, rec.due - Date.now()));
        };
        timers.add(rec);
        if (!freezeAt) rec.arm();
        return rec;
    }
    function later(fn, ms) { return schedule(ms, fn); }
    function clearTimers() {
        timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
        timers.clear();
    }
    let flowTimer = null;
    function clearFlow() {
        if (flowTimer) {
            if (flowTimer.id) clearTimeout(flowTimer.id);
            timers.delete(flowTimer);
            flowTimer = null;
        }
    }

    /* ---------------- roll animation (cosmetic, keyed by rollSeq) ---------------- */
    let seenRoll = -1, animTimer = null, animInterval = null, animFrozen = false;
    function startRolling() {
        if (animInterval || !state || !state.dice.length) return;
        const els = dieEls.slice(0, state.dice.length);
        animInterval = setInterval(() => {
            els.forEach((el) => setFace(el, 1 + ((Math.random() * 6) | 0)));
        }, 85);
    }
    function stopAnim() {
        if (animInterval) { clearInterval(animInterval); animInterval = null; }
        if (animTimer) {
            if (animTimer.id) clearTimeout(animTimer.id);
            timers.delete(animTimer);
            animTimer = null;
        }
        animFrozen = false;
        dieEls.forEach((el) => el.classList.remove("rolling"));
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        timers.forEach((rec) => { if (rec.id) { clearTimeout(rec.id); rec.id = 0; } });
        if (animInterval) { clearInterval(animInterval); animInterval = null; animFrozen = true; }
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        timers.forEach((rec) => { rec.due += shift; rec.arm(); });
        if (animFrozen) { animFrozen = false; startRolling(); }
    }
    function syncFreeze() {
        if (paused || helpOpen || cheatsOpen) freezeTimers();
        else thawTimers();
    }
    function syncDice() {
        const n = state ? state.dice.length : 0;
        if (!state || n === 0) {
            seenRoll = state ? state.rollSeq : -1;
            stopAnim();
            paintFaces();
            return;
        }
        if (state.rollSeq !== seenRoll) {
            seenRoll = state.rollSeq;
            stopAnim();
            const els = dieEls.slice(0, n);
            els.forEach((el) => el.classList.add("rolling"));
            if (freezeAt) animFrozen = true;
            else startRolling();
            animTimer = later(() => { stopAnim(); paintFaces(); }, 460);
        } else {
            paintFaces();
        }
    }

    /* ---------------- state ---------------- */
    function freshState(hostSeat) {
        return {
            phase: "roll",              // roll | select | farkle | banked | over
            turn: Math.random() < 0.5 ? 0 : 1, // random first player
            totals: [0, 0],
            turnPts: 0,
            dice: [],
            sel: [],
            rollSeq: 0,
            streak: [0, 0],             // consecutive farkles per seat
            lucky: [false, false],      // cheat: next roll cannot farkle
            targetBy: null,             // seat that reached TARGET -> final round
            winner: null,
            hostSeat,                   // random seat mapping in multiplayer
            note: "",
        };
    }
    const selPts = () => (state ? selectionScore(state.dice, state.sel) : 0);
    let botKeptFor = -1;

    /* ---------------- authoritative game logic ---------------- */
    function doRoll(seat, n, hot) {
        let d;
        if (state.lucky[seat]) {
            d = luckyRoll(n);
            state.lucky[seat] = false;
        } else {
            d = rollDice(n);
        }
        state.dice = d;
        state.sel = [];
        state.rollSeq += 1;
        if (hasAnyScore(d)) {
            state.phase = "select";
            state.note = hot ? "Hot dice! All six roll again." : seatName(seat) + ": select scoring dice.";
        } else {
            const lost = state.turnPts;
            state.turnPts = 0;
            state.streak[seat] += 1;
            let extra = "";
            if (state.streak[seat] >= FARKLE_LIMIT) {
                state.totals[seat] -= FARKLE_PENALTY;
                state.streak[seat] = 0;
                extra = " Three farkles in a row: -" + fmt(FARKLE_PENALTY) + ".";
            }
            state.phase = "farkle";
            state.note = seatName(seat) + " FARKLED - lost " + fmt(lost) + "." + extra;
        }
        publish();
    }

    function finish(winner) {
        if (winner === null || winner === undefined) {
            winner = state.totals[0] === state.totals[1] ? -1
                : state.totals[0] > state.totals[1] ? 0 : 1;
        }
        state.winner = winner;
        state.phase = "over";
        state.sel = [];
        state.note = winner === -1 ? "Draw!" : seatName(winner) + " wins!";
    }

    function endTurn() {
        if (destroyed || !state || state.phase === "over") return;
        /* the final turn (opponent of the target-reacher) just ended */
        if (state.targetBy !== null && state.turn !== state.targetBy) {
            finish(null);
            publish();
            return;
        }
        state.turn = 1 - state.turn;
        state.turnPts = 0;
        state.dice = [];
        state.sel = [];
        state.phase = "roll";
        botKeptFor = -1;
        state.note = state.targetBy !== null
            ? "Final turn: " + seatName(state.turn) + " must beat " + fmt(state.totals[state.targetBy]) + "."
            : seatName(state.turn) + " to roll.";
        publish();
    }

    function newGame() {
        stopAnim();
        seenRoll = -1;
        botKeptFor = -1;
        /* random seat mapping for multiplayer, random first turn everywhere */
        state = freshState(online ? (Math.random() < 0.5 ? 0 : 1) : 0);
        state.note = seatName(state.turn) + (seatName(state.turn) === "You" ? " roll" : " rolls") + " first.";
        publish();
    }

    function applyAction(action, seat) {
        if (destroyed || !state || !action) return;
        const t = action.type;
        if (t === "restart") { newGame(); return; }
        if (state.phase === "over") return;

        if (t === "toggle") {
            if (seat !== state.turn || state.phase !== "select") return;
            const i = action.index | 0;
            if (i < 0 || i >= state.dice.length) return;
            const at = state.sel.indexOf(i);
            if (at >= 0) {
                state.sel.splice(at, 1);
            } else {
                const trial = state.sel.concat(i);
                if (selectionScore(state.dice, trial) <= 0) return;
                state.sel = trial;
            }
            publish();
            return;
        }

        if (t === "roll") {
            if (seat !== state.turn) return;
            if (state.phase === "roll") { doRoll(seat, 6, false); return; }
            if (state.phase === "select") {
                if (!state.sel.length) return;
                const pts = selectionScore(state.dice, state.sel);
                if (pts <= 0) return;
                state.turnPts += pts;
                const rem = state.dice.filter((v, i) => state.sel.indexOf(i) < 0).length;
                doRoll(seat, rem || 6, rem === 0);
            }
            return;
        }

        if (t === "bank") {
            if (seat !== state.turn || state.phase !== "select" || !state.sel.length) return;
            const pts = selectionScore(state.dice, state.sel);
            if (pts <= 0) return;
            const banked = state.turnPts + pts;
            state.totals[seat] += banked;
            state.turnPts = 0;
            state.sel = [];
            state.streak[seat] = 0;
            if (state.targetBy === null && state.totals[seat] >= TARGET) state.targetBy = seat;
            state.phase = "banked";
            state.note = seatName(seat) + " banked " + fmt(banked) + ".";
            publish();
            return;
        }

        if (t === "cheat") {
            const k = action.kind;
            const myTurn = seat === state.turn;
            const usable = state.phase === "roll" || state.phase === "select";
            if (k === "turn500" && myTurn && usable) {
                state.turnPts += 500;
                state.note = seatName(seat) + ": +500 turn pot.";
            } else if (k === "score1000") {
                state.totals[seat] += 1000;
                state.note = seatName(seat) + ": +1,000 score.";
            } else if (k === "lucky") {
                state.lucky[seat] = true;
                state.note = seatName(seat) + " armed lucky dice.";
            } else if (k === "straight" && myTurn && usable) {
                state.dice = [1, 2, 3, 4, 5, 6];
                state.sel = [];
                state.rollSeq += 1;
                state.phase = "select";
                state.note = seatName(seat) + " served a straight.";
            } else if (k === "win") {
                state.totals[seat] = Math.max(TARGET, state.totals[1 - seat] + 1);
                finish(seat);
            } else {
                return;
            }
            publish();
        }
    }

    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            return;
        }
        applyAction(action, mySeat());
    }

    /* ---------------- host-side flow (transitions + bot) ---------------- */
    function botKeep() {
        if (!state || state.turn !== 1 || state.phase !== "select") return;
        const keep = aiKeepDice(state.dice);
        const pts = selectionScore(state.dice, keep);
        state.sel = keep;
        botKeptFor = state.rollSeq;
        state.note = "Rival keeps " + keep.length + " dice (+" + fmt(pts) + ").";
        publish();
    }
    function botMove() {
        if (!state || state.turn !== 1 || state.phase !== "select") return;
        applyAction({ type: botPlan(state) }, 1);
    }
    function scheduleFlow() {
        clearFlow();
        if (destroyed || !state || state.phase === "over") return;
        if (online && !room.isHost) return;
        if (state.phase === "farkle") { flowTimer = later(endTurn, 1400); return; }
        if (state.phase === "banked") { flowTimer = later(endTurn, 1000); return; }
        if (!online && state.turn === 1) {
            if (state.phase === "roll") flowTimer = later(() => applyAction({ type: "roll" }, 1), 800);
            else if (state.phase === "select") {
                flowTimer = botKeptFor !== state.rollSeq ? later(botKeep, 850) : later(botMove, 700);
            }
        }
    }

    function publish() {
        render();
        if (online) {
            if (room.isHost) room.publishState(state).catch(console.warn);
        }
        scheduleFlow();
    }

    /* ---------------- render ---------------- */
    function render() {
        const me = mySeat();
        const over = Boolean(state && state.phase === "over");
        const myTurn = Boolean(state && !over && state.turn === me);
        const phase = state ? state.phase : "";

        /* status (in the HUD) */
        if (!state) statusEl.textContent = "Waiting for host…";
        else if (over) statusEl.textContent = state.winner === -1 ? "Draw" : state.winner === me ? "You win!" : seatName(state.winner) + " wins";
        else statusEl.textContent = myTurn ? "Your turn" : seatName(state.turn) + "'s turn";

        /* HUD scoreboard */
        for (let i = 0; i < 2; i++) {
            const total = state ? state.totals[i] : 0;
            hud.name[i].textContent = i === me ? "You" : seatName(i);
            hud.score[i].textContent = fmt(total);
            hud.bar[i].style.width = Math.max(0, Math.min(100, (total / TARGET) * 100)) + "%";
            hud.seat[i].classList.toggle("active", Boolean(state && !over && state.turn === i));
            const f = state && state.streak[i] > 0 ? "F×" + state.streak[i] : "";
            hud.streak[i].textContent = f;
            if (f) show(hud.streak[i]); else hide(hud.streak[i]);
            if (state && state.lucky[i]) show(hud.lucky[i]); else hide(hud.lucky[i]);
        }

        /* pot + dice left */
        potEl.textContent = fmt(state ? state.turnPts + selPts() : 0);
        leftEl.textContent = (state && state.dice.length ? state.dice.length : 6) + " dice";
        noteEl.textContent = state ? state.note : "";

        /* dice layout */
        const n = state ? state.dice.length : 0;
        for (let i = 0; i < 6; i++) {
            const el = dieEls[i];
            const ghost = n === 0;
            el.classList.toggle("off", !ghost && i >= n);
            el.classList.toggle("ghost", ghost);
            el.classList.toggle("sel", Boolean(state && phase === "select" && state.sel.indexOf(i) >= 0));
            el.classList.toggle("dead", phase === "farkle");
            el.classList.toggle("spent", phase === "banked");
            el.classList.toggle("locked", !(myTurn && phase === "select") || ghost);
        }
        syncDice();

        /* actions */
        controlsEl.hidden = over;
        if (!state || !myTurn) {
            rollBtn.disabled = true;
            bankBtn.disabled = true;
        } else if (phase === "roll") {
            rollBtn.disabled = false;
            bankBtn.disabled = true;
        } else if (phase === "select") {
            rollBtn.disabled = state.sel.length === 0;
            bankBtn.disabled = state.sel.length === 0;
        } else {
            rollBtn.disabled = true;
            bankBtn.disabled = true;
        }
        const setControlLabel = (btn, text) => {
            const label = btn && btn.querySelector(".gui-btn-label");
            if (label) label.textContent = text;
        };
        if (state && phase === "select") {
            const rem = state.dice.length - state.sel.length;
            setControlLabel(rollBtn, rem === 0 ? "Hot dice · Roll 6" : "Roll " + rem + (rem === 1 ? " die" : " dice"));
            setControlLabel(bankBtn, "Bank " + fmt(state.turnPts + selPts()));
        } else {
            setControlLabel(rollBtn, "Roll 6 dice");
            setControlLabel(bankBtn, "Bank");
        }

        /* result overlay */
        if (over) {
            show(resultEl);
            resultEl.className = "gui-body fk-result " + (state.winner === -1 ? "draw" : state.winner === me ? "win" : "lose");
            resultText.textContent = state.winner === -1 ? "Draw!" : state.winner === me ? "You win!" : seatName(state.winner) + " wins!";
            resultScore.textContent = NAMES[0] + " " + fmt(state.totals[0]) + " — " + NAMES[1] + " " + fmt(state.totals[1]);
        } else {
            hide(resultEl);
        }

        /* cheat availability */
        const usable = Boolean(state && !over && myTurn && (phase === "roll" || phase === "select"));
        const alive = Boolean(state && !over);
        root.querySelector('[data-cheat="turn500"]').disabled = !usable;
        root.querySelector('[data-cheat="straight"]').disabled = !usable;
        root.querySelector('[data-cheat="score1000"]').disabled = !alive;
        root.querySelector('[data-cheat="lucky"]').disabled = !alive;
        root.querySelector('[data-cheat="win"]').disabled = !alive;

        /* overlay priority: help > cheats > pause > result */
        ov.help.hidden = !helpOpen;
        ov.cheat.hidden = !cheatsOpen || helpOpen;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.over.hidden = !over || helpOpen || cheatsOpen || paused;

        /* ui.setButton uses outerHTML so the SVG is parsed as an element,
           not injected as raw text (Element.replaceWith(string) is a Text node). */
        ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        cheatsBtn.classList.toggle("on", Boolean(state && (state.lucky[0] || state.lucky[1])));
    }

    /* ---------------- overlay controls ---------------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (cheatsOpen) helpOpen = false;
        syncFreeze();
        render();
    }
    function togglePause(on) {
        paused = typeof on === "boolean" ? on : !paused;
        syncFreeze();
        render();
    }
    function restartGame() {
        paused = false; helpOpen = false; cheatsOpen = false;
        syncFreeze();
        submitAction({ type: "restart" });
    }

    /* ---------------- input (mouse / touch / keyboard) ---------------- */
    function flashNope(el) {
        el.classList.remove("nope");
        void el.offsetWidth;
        el.classList.add("nope");
        later(() => el.classList.remove("nope"), 380);
    }
    function toggleDie(i) {
        if (!state || state.phase !== "select" || state.turn !== mySeat()) return;
        if (i < 0 || i >= state.dice.length) return;
        if (state.sel.indexOf(i) >= 0) { submitAction({ type: "toggle", index: i }); return; }
        const trial = state.sel.concat(i);
        if (selectionScore(state.dice, trial) <= 0) { flashNope(dieEls[i]); return; }
        submitAction({ type: "toggle", index: i });
    }
    function tryRoll() {
        if (!state || state.turn !== mySeat()) return;
        if (state.phase === "roll" || (state.phase === "select" && state.sel.length))
            submitAction({ type: "roll" });
    }
    function tryBank() {
        if (!state || state.turn !== mySeat() || state.phase !== "select" || !state.sel.length) return;
        submitAction({ type: "bank" });
    }

    function handleClick(event) {
        if (destroyed) return;
        const t = event.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-cheat-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const b = t.closest("button");
        if (!b || !root.contains(b) || b.disabled) return;
        if (b.dataset.cheat) {
            if (cheatsOpen && !helpOpen && !paused) submitAction({ type: "cheat", kind: b.dataset.cheat });
            return;
        }
        if (paused || helpOpen || cheatsOpen) return;
        if (b.dataset.act === "roll") { tryRoll(); return; }
        if (b.dataset.act === "bank") { tryBank(); return; }
        if (b.dataset.die !== undefined) toggleDie(+b.dataset.die);
    }

    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable)) return;
        const code = e.code;

        /* UI priority: help → cheats → pause/Escape → restart → game actions */
        if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
        if (code === "KeyC") { if (!helpOpen) toggleCheats(); e.preventDefault(); return; }
        if (code === "KeyP" || code === "Escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else togglePause();
            e.preventDefault(); return;
        }
        if (code === "KeyR") { restartGame(); e.preventDefault(); return; }
        if (helpOpen || cheatsOpen) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); e.preventDefault(); }
            return;
        }
        if (code === "Space" || code === "Enter") { e.preventDefault(); tryRoll(); }
        else if (code === "KeyB") tryBank();
        else if (code === "KeyN") restartGame();
        else if (/^Digit[1-6]$/.test(code)) toggleDie(+code.slice(5) - 1);
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);

    /* ---------------- mode wiring ---------------- */
    const unsubs = [];
    const keepUnsub = (u) => { if (typeof u === "function") unsubs.push(u); };

    syncFreeze(); // first-run help must freeze the flow before any timer is armed
    if (online) {
        keepUnsub(room.onRoom((nextRoom) => {
            if (destroyed) return;
            roomData = nextRoom;
            render();
        }));
        if (room.isHost) {
            newGame(); // host writes canonical state
            keepUnsub(room.onAction((action) => {
                if (!destroyed && state) applyAction(action, 1 - state.hostSeat);
            }));
        } else {
            keepUnsub(room.onState((nextState) => {
                if (destroyed || !nextState) return;
                state = nextState;
                render();
            }));
            render();
        }
    } else {
        newGame(); // local AI mode, no room needed
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"farkle"));
            destroyed = true;
            stopAnim();
            clearTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            unsubs.forEach((u) => { try { u(); } catch (_) { /* noop */ } });
        },
    };
}
