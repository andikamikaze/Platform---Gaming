/* ==== GAME: blackjack.js ==== */
/* Blackjack — 4-deck shoe, dealer stands on all 17s, blackjack pays 3:2.
   Solo vs bot dealer, or 2-seat online room (host-authoritative).
   Each hand a coin flip decides whether dealer or players act first.
   In rooms, seats are assigned randomly at session start.
   Cheats are offline-only. No splits / insurance; 3:2 rounds down.
   Endless session: no levels / win target — play until out of chips. */

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- blackjack (.bj-) ---- */
.bj-game{display:flex;flex-direction:column;gap:10px;width:100%;height:100%;min-height:0;user-select:none;-webkit-user-select:none}
.bj-game .bj-stage{position:relative;width:100%;flex:1 1 auto;min-height:0;overflow:hidden;padding:52px 8px 8px;box-sizing:border-box}
.bj-game .bj-stage:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,560px)}
.bj-game .bj-content{display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0;width:100%;overflow-y:auto}
.bj-game .bj-felt{display:flex;flex:1 1 auto;flex-direction:column;justify-content:center;gap:12px;min-height:0;min-width:0;padding:16px;border:1px solid #ffffff14;border-radius:12px;background:#0f3d2e;color:#e7f2ec}
.bj-game .bj-dealer{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0}
.bj-game .bj-label{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;min-height:17px;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#9fc7b6}
.bj-game .bj-total{padding:2px 8px;border-radius:999px;background:#ffffff14;color:#e7f2ec;font-size:11px;letter-spacing:.3px;font-variant-numeric:tabular-nums}
.bj-game .bj-cards{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;min-height:88px;max-width:100%}
.bj-game .bj-slot{display:inline-flex}
.bj-game .bj-card{display:block;width:60px;height:84px;filter:drop-shadow(0 1px 2px #0006)}
.bj-game .bj-card text,.bj-game .bj-chipbtn svg text{font-family:ui-sans-serif,system-ui,sans-serif}
.bj-game .bj-empty{width:60px;height:84px;border:1px dashed #ffffff2e;border-radius:8px}
.bj-game .bj-xray{opacity:.8}
.bj-game .bj-mid{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;min-height:24px}
.bj-game .bj-shoe{font-size:10.5px;letter-spacing:1.2px;text-transform:uppercase;color:#9fc7b699}
.bj-game .bj-msg{font-size:12.5px;color:#cfe8dd;text-align:center}
.bj-game .bj-peek{display:inline-flex;align-items:center;gap:4px}
.bj-game .bj-peek .bj-card{width:28px;height:39px}
.bj-game .bj-peek i{font-style:normal;font-size:9px;letter-spacing:1px;text-transform:uppercase;color:#9fc7b6}
.bj-game .bj-players{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;width:100%;min-width:0}
.bj-game .bj-seat{display:flex;flex:1 1 140px;flex-direction:column;align-items:center;gap:8px;max-width:340px;min-width:0;padding:12px;border:1px solid transparent;border-radius:10px}
.bj-game .bj-seat.is-active{border-color:#34d39966;background:#ffffff08}
.bj-game .bj-seatmeta{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#9fc7b6}
.bj-game .bj-seat.is-you .bj-seatname{color:#a7f3d0}
.bj-game .bj-tag{padding:1px 6px;border:1px solid #ffffff2e;border-radius:999px;font-size:9.5px;letter-spacing:.6px}
.bj-game .bj-tag.ok{color:#6ee7b7;border-color:#6ee7b766}
.bj-game .bj-tag.bad{color:#fca5a5;border-color:#fca5a566}
.bj-game .bj-stats{font-size:11.5px;color:#9fc7b6}
.bj-game .bj-stats b{color:#e7f2ec;font-weight:700}
.bj-game .bj-res{min-height:17px;font-size:13px;font-weight:700;text-align:center}
.bj-game .bj-res.win{color:#34d399}
.bj-game .bj-res.lose{color:#f87171}
.bj-game .bj-res.push{color:#fcd34d}
.bj-game .bj-controls{display:flex;flex-direction:column;align-items:center;gap:12px;width:100%;padding:4px 0 0}
.bj-game .bj-betbar,.bj-game .bj-betrow,.bj-game .bj-playbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;width:100%}
.bj-game .bj-chipbtn{display:grid;place-items:center;min-width:44px;min-height:44px;padding:0;border:0;background:none;cursor:pointer;touch-action:manipulation;transition:transform .12s ease}
.bj-game .bj-chipbtn:hover:not(:disabled){transform:translateY(-2px)}
.bj-game .bj-chipbtn:disabled{opacity:.35;cursor:default}
.bj-game .bj-chipbtn svg{display:block;width:48px;height:48px}
.bj-game .bj-betlabel{font-size:13px;font-weight:600}
.bj-game .bj-btn{appearance:none;min-height:44px;padding:8px 16px;border:1px solid transparent;border-radius:9px;background:var(--gui-green);color:var(--gui-on-primary);font:inherit;font-size:13px;font-weight:600;cursor:pointer;touch-action:manipulation;transition:background .16s ease,border-color .16s ease,transform .12s ease}
.bj-game .bj-btn.ghost{border-color:var(--gui-line);background:var(--gui-surface);color:var(--gui-ink);opacity:1}
.bj-game .bj-btn:hover:not(:disabled){transform:translateY(-1px)}
.bj-game .bj-btn:disabled{opacity:.35;cursor:default;transform:none}
.bj-game .bj-big{min-width:104px;min-height:48px;border-radius:10px;font-size:14px}
.bj-game .bj-key{margin-left:6px;padding:0 4px;border:1px solid currentColor;border-radius:4px;font:inherit;font-size:10px;opacity:.6}
.bj-game .bj-waitline{display:flex;align-items:center;justify-content:center;text-align:center;min-height:24px;font-size:13px;opacity:.7}
@keyframes bjIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
@keyframes bjFlip{from{opacity:.2;transform:rotateY(85deg)}to{opacity:1;transform:none}}
.bj-game .bj-in{animation:bjIn .18s both}
.bj-game .bj-flip{animation:bjFlip .2s both}
@media (hover:none){.bj-game .bj-key{display:none}}
@media (max-width:560px){
.bj-game{gap:8px}
.bj-game .bj-stage{padding:48px 6px 6px}
.bj-game .bj-stage:has(.gui-ov:not([hidden])){min-height:min(72dvh,560px)}
.bj-game .bj-card,.bj-game .bj-empty{width:48px;height:68px}
.bj-game .bj-cards{min-height:70px;gap:4px}
.bj-game .bj-felt{padding:12px;gap:8px}
.bj-game .bj-seat{padding:8px}
.bj-game .bj-big{flex:1;min-width:0}
.bj-game .bj-chipbtn svg{width:44px;height:44px}
.bj-game .bj-betrow .bj-btn{flex:1}
.bj-game .bj-betlabel{width:100%;text-align:center}
}
@media (prefers-reduced-motion:reduce){.bj-game .bj-in,.bj-game .bj-flip{animation:none}.bj-game .bj-btn,.bj-game .bj-chipbtn,.bj-game .bj-seat{transition:none}}
`;


export const META = {
    id: "blackjack",
    name: "Blackjack",
    category: "casino",
    catLabel: "Casino",
    desc: "Hit, stand or double against the dealer. Blackjack pays 3:2.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="17" y="5" width="22" height="31" rx="4"/><text x="28" y="25" text-anchor="middle" font-family="inherit" font-size="13" font-weight="800" fill="currentColor" stroke="none">21</text><circle cx="14" cy="37" r="8" stroke-dasharray="4 3"/></svg>',
    bg: ["#fecaca", "#f87171"],
};

/* ---------- pure rules ---------- */
const START_BANK = 200;
const MIN_BET = 10;
const SHOE_DECKS = 4;
const RESHUFFLE_AT = 60;
const CHIPS = [10, 25, 50, 100];
const RTXT = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const rankTxt = (r) => RTXT[r] || String(r);

function makeDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    return d;
}
function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function newShoe() {
    const s = [];
    for (let i = 0; i < SHOE_DECKS; i++) makeDeck().forEach((c) => s.push(c));
    return shuffle(s);
}
function handValue(cards) {
    let total = 0, aces = 0;
    for (const c of cards) {
        if (c.r === 14) { total += 1; aces++; }
        else if (c.r >= 11) total += 10;
        else total += c.r;
    }
    if (aces > 0 && total + 10 <= 21) return { total: total + 10, soft: true };
    return { total, soft: false };
}
function isBlackjack(cards) {
    return cards.length === 2 && handValue(cards).total === 21;
}

/* ---------- inline SVG art (no external images → no broken card assets) ---------- */
const SUIT_D = [
    "M12 2C8 7.5 4 10 4 13.7c0 2.5 2 4.3 4.3 4.3 1.2 0 2.3-.5 3-1.3-.2 1.9-1 3.3-2.3 4.3h6c-1.3-1-2.1-2.4-2.3-4.3.7.8 1.8 1.3 3 1.3 2.3 0 4.3-1.8 4.3-4.3C20 10 16 7.5 12 2z",
    "M12 21C5.5 15.5 2 11.6 2 7.8 2 4.9 4.2 3 6.8 3c1.9 0 3.7 1 5.2 3C13.5 4 15.3 3 17.2 3 19.8 3 22 4.9 22 7.8c0 3.8-3.5 7.7-10 13.2z",
    "M12 2l7.5 10L12 22 4.5 12z",
];
function suitMarkup(s, fill) {
    if (s === 3)
        return '<g fill="' + fill + '"><circle cx="12" cy="6.8" r="4.3"/><circle cx="7" cy="13.5" r="4.3"/><circle cx="17" cy="13.5" r="4.3"/><path d="M10.8 12h2.4c.2 4 .9 6.9 2.6 9H8.2c1.7-2.1 2.4-5 2.6-9z"/></g>';
    return '<path fill="' + fill + '" d="' + SUIT_D[s] + '"/>';
}
function cardSVG(card, faceUp, cls, delay) {
    const klass = "bj-card" + (cls ? " " + cls : "");
    const st = delay ? ' style="animation-delay:' + delay + 'ms"' : "";
    if (!faceUp) {
        return '<svg class="' + klass + '"' + st + ' viewBox="0 0 64 90" aria-hidden="true">' +
            '<rect x="1" y="1" width="62" height="88" rx="8" fill="#312e81" stroke="#1e1b4b" stroke-width="1.5"/>' +
            '<rect x="7" y="7" width="50" height="76" rx="5" fill="none" stroke="#818cf8" stroke-width="1.5" opacity=".65"/>' +
            '<path d="M32 36l9 9-9 9-9-9z" fill="#4f46e5"/></svg>';
    }
    const col = card.s === 1 || card.s === 2 ? "#dc2626" : "#1c1917";
    return '<svg class="' + klass + '"' + st + ' viewBox="0 0 64 90" aria-hidden="true">' +
        '<rect x="1" y="1" width="62" height="88" rx="8" fill="#ffffff" stroke="#d6d3d1" stroke-width="1.5"/>' +
        '<text x="12" y="21" text-anchor="middle" font-size="15" font-weight="700" fill="' + col + '">' + rankTxt(card.r) + '</text>' +
        '<g transform="translate(6 25) scale(0.5)">' + suitMarkup(card.s, col) + '</g>' +
        '<g transform="translate(20 40)">' + suitMarkup(card.s, col) + '</g></svg>';
}
function chipSVG(v) {
    const col = v >= 100 ? "#8b5cf6" : v >= 50 ? "#ef4444" : v >= 25 ? "#10b981" : "#3b82f6";
    return '<svg viewBox="0 0 44 44" aria-hidden="true">' +
        '<circle cx="22" cy="22" r="20" fill="' + col + '"/>' +
        '<circle cx="22" cy="22" r="14.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-dasharray="4.5 3.5" opacity=".85"/>' +
        '<text x="22" y="26.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="#ffffff">' + v + '</text></svg>';
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* =============================================================== */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;
    let destroyed = false;

    /* local-only UI / cheat flags (never serialized, offline only) */
    let cheatsOpen = false;
    let helpOpen = true; /* panduan internal otomatis setiap kali masuk game */
    let paused = false;
    let xray = false;
    let peekNext = false;
    let rigPending = false;

    /* pause-aware timers: wall-clock anchors shift on resume so the dealer,
       bot steps and result delays never jump after a freeze. */
    const timers = new Set();
    let freezeAt = 0;
    function schedule(ms, fn) {
        const rec = { fn, due: (freezeAt || Date.now()) + ms, id: 0 };
        rec.arm = () => {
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
    function clearTimers() {
        for (const rec of timers) if (rec.id) clearTimeout(rec.id);
        timers.clear();
    }
    function freezeTimers() {
        if (freezeAt) return;
        freezeAt = Date.now();
        for (const rec of timers) { if (rec.id) clearTimeout(rec.id); rec.id = 0; }
    }
    function thawTimers() {
        if (!freezeAt) return;
        const shift = Date.now() - freezeAt;
        freezeAt = 0;
        for (const rec of timers) { rec.due += shift; rec.arm(); }
    }
    function syncFreeze() {
        const frozen = paused || helpOpen || cheatsOpen;
        if (frozen) freezeTimers();
        else thawTimers();
    }

    /* animation bookkeeping */
    let prevCounts = { d: 0, p: [0, 0] };
    let prevRevealed = false;

    /* ---------- shell: single HUD + shared overlays ---------- */
    const ui = createGameShell(root, {
      prefix: "bj-game",
      dataKey: "bj",
      category: context.category || META.category,
      boardClass: "bj-stage",
      hud: {
        keys: { score: "bank", turn: "first" },
        hiddenChips: ["best"],
        values: { bet: "$0", bank: "$200", first: "" },
      },
      info: [
        { raw: '<span class="gui-chip" data-status>Ready</span>' },
        { raw: '<span class="gui-chip">HAND <b data-hud="hand">0</b></span>' },
        { raw: '<span class="gui-chip">SHOE <b data-hud="shoe">208</b></span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          return { content: mk("div", { class: "bj-content", "data-content": "" }, board) };
        },
      },
      overlays: {
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          note: "Offline mode only · key C toggles this panel",
          toggles: [
            { key: "act", value: "cheat-xray", label: "X-ray hole card", attrs: ' data-xraybtn' },
            { key: "act", value: "cheat-peek", label: "Peek next card", attrs: ' data-peekbtn' },
          ],
          cardActions: [
            { key: "act", value: "cheat-money", label: "+$500 bankroll" },
            { key: "act", value: "cheat-rig", label: "Force next deal: Blackjack", attrs: ' data-rigbtn' },
          ],
        },
        over: {
          title: "Out of chips",
          body: '<p><span class="gui-note" data-overstats></span></p>',
          note: "Press R to restart",
          primary: "Play again", primaryAction: "restart",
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
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">4</span> place chips · <span class="gui-kbd">X</span> clear · <span class="gui-kbd">B</span> rebet · <span class="gui-kbd">Space</span> deal.',
              'Your turn: <span class="gui-kbd">Space</span> hit · <span class="gui-kbd">S</span> stand · <span class="gui-kbd">D</span> double.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap a chip to bet, then Deal. Tap Hit, Stand or Double on your turn.",
            ] },
            { title: "Rules", items: [
              "Beat the dealer without going over 21; dealer stands on all 17s.",
              "Blackjack pays 3:2. No splits, no insurance. A coin flip decides who acts first.",
              "Endless session — play until you run out of chips. Cheats are offline only.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
      },
    });

    /* dynamic cheat-card label lives in .gui-btn-label so the RUN badge survives */
    const rigLabel = document.createElement("span");
    rigLabel.className = "gui-btn-label";
    rigLabel.textContent = "Force next deal: Blackjack";
    const rigBtnEl = root.querySelector('[data-ov="cheats"] [data-rigbtn]');
    if (rigBtnEl && rigBtnEl.firstChild) rigBtnEl.firstChild.replaceWith(rigLabel);
    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    /* label update via .gui-btn-label (no button.textContent, no CSS.escape) */
    const setHudButton = (action, { label, icon, active, disabled } = {}) => {
        const b = root.querySelector('[data-ui-action="' + action + '"]');
        if (!b) return;
        if (label !== undefined) {
            const span = b.querySelector(".gui-btn-label");
            if (span) span.textContent = label;
            b.setAttribute("aria-label", label);
        }
        if (icon) {
            const svg = b.querySelector("svg");
            /* iconSVG returns markup — assign as HTML, not as a text node. */
            if (svg) svg.outerHTML = iconSVG(icon, { size: 14 });
        }
        if (active !== undefined) b.classList.toggle("on", active);
        if (disabled !== undefined) b.disabled = disabled;
    };

    const boardEl = $("[data-board]");
    const contentEl = $("[data-content]");
    const statusEl = $("[data-status]");
    const hudHand = $('[data-hud="hand"]');
    const hudBank = $('[data-hud="bank"]');
    const hudBet = $('[data-hud="bet"]');
    const hudShoe = $('[data-hud="shoe"]');
    const hudFirst = $('[data-hud="first"]');
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");
    const ovCheats = $('[data-ov="cheats"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const overStats = $("[data-overstats]");
    const xrayBtn = $("[data-xraybtn]");
    const peekBtn = $("[data-peekbtn]");
    const rigBtn = $("[data-rigbtn]");

    const mySeat = () => (online ? state.seatOf[playerIndex] : 0);

    /* ---------- engine (host / offline only) ---------- */
    function freshPlayer(name) {
        return { name, bank: START_BANK, bet: 0, stake: 0, lastBet: 0, cards: [], done: false, doubled: false, ready: false, out: false, result: null, wins: 0, losses: 0 };
    }
    function newSession() {
        clearTimers();
        rigPending = false;
        const n = online ? 2 : 1;
        state = {
            phase: "bet", round: 0, order: "player", msg: "",
            shoe: newShoe(),
            dealer: { cards: [], revealed: false },
            seatOf: online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0],
            turn: -1,
            players: Array.from({ length: n }, (_, i) => freshPlayer("Player " + (i + 1))),
        };
        prevCounts = { d: 0, p: [0, 0] };
        prevRevealed = false;
        publish();
    }
    function draw() {
        if (state.shoe.length === 0) state.shoe = newShoe();
        return state.shoe.pop();
    }
    function rigBlackjack() {
        let s = state.shoe;
        let ia = s.findIndex((c) => c.r === 14);
        let it = s.findIndex((c) => c.r >= 10 && c.r <= 13);
        if (ia < 0 || it < 0) { s = state.shoe = newShoe(); ia = s.findIndex((c) => c.r === 14); it = s.findIndex((c) => c.r >= 10 && c.r <= 13); }
        if (ia < 0 || it < 0 || s.length < 6) return;
        const a = s[ia], t = s[it];
        const hi = Math.max(ia, it), lo = Math.min(ia, it);
        s.splice(hi, 1); s.splice(lo, 1);
        const f1 = s.pop(), f2 = s.pop();
        s.push(f2, t, f1, a); /* pop order: A → player, filler → dealer, 10 → player */
    }

    function startDeal() {
        if (state.shoe.length < RESHUFFLE_AT) state.shoe = newShoe();
        if (rigPending) { rigBlackjack(); rigPending = false; }
        state.round += 1;
        state.order = Math.random() < 0.5 ? "player" : "dealer";
        state.msg = state.order === "dealer" ? "Coin flip — dealer acts first." : (online ? "Coin flip — players act first." : "Coin flip — you act first.");
        state.dealer = { cards: [], revealed: false };
        const live = state.players.filter((q) => !q.out);
        for (const q of live) {
            q.stake = q.bet; q.lastBet = q.bet; q.bank -= q.stake;
            q.cards = []; q.done = false; q.doubled = false; q.result = null;
        }
        for (let i = 0; i < 2; i++) {
            for (const q of live) q.cards.push(draw());
            state.dealer.cards.push(draw());
        }
        if (isBlackjack(state.dealer.cards)) { state.dealer.revealed = true; settleAll(); return; }
        for (const q of live) if (isBlackjack(q.cards)) q.done = true;
        if (live.every((q) => q.done)) { state.dealer.revealed = true; settleAll(); return; }
        if (state.order === "dealer") beginDealer(); else nextTurn();
    }
    function nextTurn() {
        const s = state.players.findIndex((q) => !q.out && q.cards.length && !q.done);
        if (s >= 0) { state.phase = "player"; state.turn = s; publish(); return; }
        state.turn = -1;
        if (!state.dealer.revealed) beginDealer(); else settleAll();
    }
    function beginDealer() {
        state.phase = "dealer";
        state.dealer.revealed = true;
        publish();
        schedule(700, dealerStep);
    }
    function dealerStep() {
        const v = handValue(state.dealer.cards).total;
        const need = state.order === "dealer" || state.players.some((q) => !q.out && q.cards.length && handValue(q.cards).total <= 21 && !isBlackjack(q.cards));
        if (need && v < 17) {
            state.dealer.cards.push(draw());
            publish();
            schedule(620, dealerStep);
            return;
        }
        if (state.order === "dealer" && v <= 21 && state.players.some((q) => !q.out && !q.done)) { nextTurn(); return; }
        settleAll();
    }
    function doHit(p) {
        p.cards.push(draw());
        const v = handValue(p.cards).total;
        if (v >= 21) { p.done = true; publish(); schedule(600, nextTurn); }
        else publish();
    }
    function doDouble(p) {
        if (p.cards.length !== 2 || p.bank < p.stake) return;
        p.bank -= p.stake; p.stake *= 2; p.doubled = true;
        p.cards.push(draw()); p.done = true;
        publish();
        schedule(650, nextTurn);
    }
    function settleAll() {
        clearTimers();
        state.phase = "settle"; state.turn = -1; state.dealer.revealed = true;
        const dv = handValue(state.dealer.cards).total;
        const dBJ = isBlackjack(state.dealer.cards);
        for (const q of state.players) {
            if (q.out || !q.cards.length) continue;
            const pv = handValue(q.cards).total;
            const pBJ = isBlackjack(q.cards);
            let kind, text;
            if (pv > 21) { q.losses++; kind = "lose"; text = "Bust −$" + q.stake; }
            else if (pBJ && !dBJ) { const w = Math.floor(q.stake * 1.5); q.bank += q.stake + w; q.wins++; kind = "win"; text = "Blackjack +$" + w; }
            else if (dBJ && !pBJ) { q.losses++; kind = "lose"; text = "Dealer blackjack −$" + q.stake; }
            else if (dv > 21) { q.bank += q.stake * 2; q.wins++; kind = "win"; text = "Dealer bust +$" + q.stake; }
            else if (pv > dv) { q.bank += q.stake * 2; q.wins++; kind = "win"; text = "Win +$" + q.stake + (q.doubled ? " (2×)" : ""); }
            else if (pv < dv) { q.losses++; kind = "lose"; text = "Dealer " + dv + " −$" + q.stake; }
            else { q.bank += q.stake; kind = "push"; text = "Push"; }
            q.result = { kind, text };
        }
        publish();
        schedule(2600, backToBet);
    }
    function backToBet() {
        for (const q of state.players) {
            q.bet = 0; q.stake = 0; q.cards = []; q.done = false; q.doubled = false; q.ready = false; q.result = null;
            q.out = q.bank < MIN_BET;
        }
        state.dealer = { cards: [], revealed: false };
        state.turn = -1; state.msg = "";
        state.phase = state.players.every((q) => q.out) ? "over" : "bet";
        publish();
    }

    /* ---------- cheats (offline only) ---------- */
    function cheatMoney() {
        const me = state.players[mySeat()];
        me.bank += 500; me.out = false;
        if (state.phase === "over") {
            clearTimers();
            for (const q of state.players) {
                q.bet = 0; q.stake = 0; q.cards = []; q.done = false; q.doubled = false; q.ready = false; q.result = null;
                q.out = q.bank < MIN_BET;
            }
            state.dealer = { cards: [], revealed: false };
            state.turn = -1; state.msg = ""; state.phase = "bet";
        }
        publish();
    }
    function cheatRig() {
        if (state.phase !== "bet" || rigPending) return;
        rigPending = true;
        render();
    }

    /* ---------- actions ---------- */
    function applyAction(a, actor) {
        if (destroyed || !state || !a || typeof a.type !== "string") return;
        if (a.type === "restart") { newSession(); return; }
        const seat = online ? state.seatOf[actor] : 0;
        const p = state.players[seat];
        if (!p) return;
        if (state.phase === "bet") {
            if (p.out) return;
            if (a.type === "chip") {
                const v = Number(a.v);
                if (!CHIPS.includes(v) || p.ready || p.bet + v > p.bank) return;
                p.bet += v; publish();
            } else if (a.type === "clear") {
                if (!p.bet && !p.ready) return;
                p.bet = 0; p.ready = false; publish();
            } else if (a.type === "rebet") {
                if (p.ready || !(p.lastBet > 0) || p.lastBet > p.bank) return;
                p.bet = p.lastBet; publish();
            } else if (a.type === "ready") {
                if (p.ready || p.bet < MIN_BET) return;
                p.ready = true;
                if (state.players.every((q) => q.out || q.ready)) startDeal(); else publish();
            }
            return;
        }
        if (state.phase === "player" && state.turn === seat && !p.done) {
            if (a.type === "hit") doHit(p);
            else if (a.type === "stand") { p.done = true; nextTurn(); }
            else if (a.type === "double") doDouble(p);
        }
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, playerIndex);
    }
    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
    }

    /* ---------- rendering ---------- */
    function totalBadge(cards, hideSecond) {
        if (!cards.length) return "";
        if (hideSecond) return handValue([cards[0]]).total + " + ?";
        const v = handValue(cards);
        if (v.total > 21) return "Bust " + v.total;
        if (v.soft) return (v.total - 10) + "/" + v.total;
        return String(v.total);
    }
    function cardsHTML(cards, opts) {
        const o = opts || {};
        if (!cards.length) return '<span class="bj-empty"></span><span class="bj-empty"></span>';
        return cards.map((c, i) => {
            const isNew = i >= (o.prev || 0);
            let anim = i === o.flipIdx ? "bj-flip" : isNew ? "bj-in" : "";
            const delay = (o.prev || 0) === 0 && isNew ? i * 90 : 0;
            const down = i === o.hide && !o.revealXray;
            if (i === o.hide && o.revealXray) anim += " bj-xray";
            return '<span class="bj-slot">' + cardSVG(c, !down, anim, delay) + "</span>";
        }).join("");
    }

    function render() {
        if (destroyed) return;
        cheatsBtn.hidden = online;
        if (!state) {
            contentEl.innerHTML = '<div class="bj-felt"><div class="bj-waitline" style="margin:auto">Waiting for host…</div></div>';
            statusEl.textContent = "Waiting";
            hudHand.textContent = ""; hudBank.textContent = ""; hudBet.textContent = "";
            hudShoe.textContent = ""; hudFirst.textContent = "";
            ovHelp.hidden = !helpOpen;
            ovCheats.hidden = true; ovPause.hidden = true; ovOver.hidden = true;
            return;
        }
        const seat = mySeat();
        const me = state.players[seat];
        const ph = state.phase;
        const d = state.dealer;
        const hideHole = !d.revealed;
        const flipIdx = d.revealed && !prevRevealed && d.cards.length > 1 ? 1 : -1;

        const dealerHTML =
            '<div class="bj-dealer"><div class="bj-label">Dealer <span class="bj-total">' + totalBadge(d.cards, hideHole && !xray) + "</span>" +
            (hideHole && xray ? '<span class="bj-tag ok">x-ray</span>' : "") + "</div>" +
            '<div class="bj-cards">' + cardsHTML(d.cards, { hide: 1, revealXray: xray, prev: prevCounts.d, flipIdx }) + "</div></div>";

        const nextCard = peekNext && state.shoe.length ? state.shoe[state.shoe.length - 1] : null;
        const midHTML =
            '<div class="bj-mid"><span class="bj-shoe">Shoe ' + state.shoe.length + (rigPending ? " · rigged" : "") + "</span>" +
            (nextCard ? '<span class="bj-peek">' + cardSVG(nextCard, true, "", 0) + "<i>next</i></span>" : "") +
            '<span class="bj-msg">' + esc(state.msg) + "</span></div>";

        const playersHTML = '<div class="bj-players">' + state.players.map((p, i) => {
            const active = ph === "player" && state.turn === i;
            const you = i === seat;
            const tags =
                (p.doubled ? '<span class="bj-tag">2×</span>' : "") +
                (ph === "bet" && p.ready ? '<span class="bj-tag ok">ready</span>' : "") +
                (p.out ? '<span class="bj-tag bad">out</span>' : "");
            const shownBet = ph === "bet" ? p.bet : p.stake;
            return '<div class="bj-seat' + (active ? " is-active" : "") + (you ? " is-you" : "") + '">' +
                '<div class="bj-cards">' + cardsHTML(p.cards, { prev: prevCounts.p[i] || 0 }) + "</div>" +
                '<div class="bj-seatmeta"><span class="bj-seatname">' + esc(p.name) + (you ? " · you" : "") + "</span>" +
                '<span class="bj-total">' + totalBadge(p.cards, false) + "</span>" + tags + "</div>" +
                '<div class="bj-stats">Bank <b>$' + p.bank + "</b> · Bet <b>$" + shownBet + "</b> · " + p.wins + "W " + p.losses + "L</div>" +
                (p.result ? '<div class="bj-res ' + p.result.kind + '">' + esc(p.result.text) + "</div>" : '<div class="bj-res"></div>') +
                "</div>";
        }).join("") + "</div>";

        let controlsHTML = "";
        if (ph === "bet") {
            if (me.out) controlsHTML = '<div class="bj-waitline">You are out of chips.</div>';
            else {
                const chipsHTML = CHIPS.map((v, i) => {
                    const dis = me.ready || me.bet + v > me.bank;
                    return '<button type="button" class="bj-chipbtn" data-chip="' + v + '"' + (dis ? " disabled" : "") + ' title="+$' + v + " · key " + (i + 1) + '">' + chipSVG(v) + "</button>";
                }).join("");
                const canRebet = !me.ready && me.lastBet > 0 && me.lastBet <= me.bank;
                const readyLabel = me.ready ? "Waiting…" : online ? "Ready" : "Deal";
                controlsHTML =
                    '<div class="bj-betbar">' + chipsHTML + "</div>" +
                    '<div class="bj-betrow"><span class="bj-betlabel">Bet <b>$' + me.bet + "</b></span>" +
                    '<button type="button" class="bj-btn ghost" data-act="clear"' + (me.bet || me.ready ? "" : " disabled") + '>Clear<kbd class="bj-key">X</kbd></button>' +
                    '<button type="button" class="bj-btn ghost" data-act="rebet"' + (canRebet ? "" : " disabled") + ">Rebet" + (me.lastBet ? " $" + me.lastBet : "") + '<kbd class="bj-key">B</kbd></button>' +
                    '<button type="button" class="bj-btn bj-big" data-act="ready"' + (me.bet >= MIN_BET && !me.ready ? "" : " disabled") + ">" + readyLabel + '<kbd class="bj-key">␣</kbd></button></div>';
            }
        } else if (ph === "player") {
            if (state.turn === seat && !me.done) {
                const canD = me.cards.length === 2 && me.bank >= me.stake;
                controlsHTML = '<div class="bj-playbar">' +
                    '<button type="button" class="bj-btn bj-big" data-act="hit">Hit<kbd class="bj-key">␣</kbd></button>' +
                    '<button type="button" class="bj-btn ghost bj-big" data-act="stand">Stand<kbd class="bj-key">S</kbd></button>' +
                    '<button type="button" class="bj-btn ghost bj-big" data-act="double"' + (canD ? "" : " disabled") + '>Double<kbd class="bj-key">D</kbd></button></div>';
            } else {
                const t = state.players[state.turn];
                controlsHTML = '<div class="bj-waitline">' + esc(t ? t.name : "…") + " is playing…</div>";
            }
        } else if (ph === "dealer") controlsHTML = '<div class="bj-waitline">Dealer plays…</div>';
        else if (ph === "settle") controlsHTML = '<div class="bj-waitline">Next hand…</div>';

        contentEl.innerHTML =
            '<div class="bj-felt">' + dealerHTML + midHTML + playersHTML + "</div>" +
            '<div class="bj-controls">' + controlsHTML + "</div>";

        /* HUD info */
        const STATUS = { bet: online ? "Place bets" : "Place your bet", dealer: "Dealer plays", settle: "Results", over: "Game over" };
        statusEl.textContent = ph === "player"
            ? (state.turn === seat ? "Your turn" : (state.players[state.turn] ? state.players[state.turn].name : "…") + "'s turn")
            : (STATUS[ph] || "Ready");
        hudHand.textContent = String(state.round);
        hudBank.textContent = "$" + me.bank;
        hudBet.textContent = "$" + (ph === "bet" ? me.bet : me.stake);
        hudShoe.textContent = String(state.shoe.length);
        hudFirst.textContent = state.order === "dealer" ? "DEALER" : "PLAYER";

        /* overlays: help suppresses everything, cheats suppresses game screens */
        ovHelp.hidden = !helpOpen;
        ovCheats.hidden = !cheatsOpen || online || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        ovOver.hidden = ph !== "over" || helpOpen || cheatsOpen || paused;
        if (ph === "over") overStats.textContent = me.name + ": " + me.wins + "W · " + me.losses + "L · bank $" + me.bank;

        setHudButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });
        const cheatCount = (xray ? 1 : 0) + (peekNext ? 1 : 0) + (rigPending ? 1 : 0);
        setHudButton("cheats", { label: cheatCount ? "Cheats " + cheatCount : "Cheats", active: cheatCount > 0 });

        if (online) cheatsOpen = false;
        const setToggle = (btn, on) => {
            if (!btn) return;
            btn.classList.toggle("on", on);
            const em = btn.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            btn.dataset.on = on ? "1" : "0";
        };
        setToggle(xrayBtn, xray);
        setToggle(peekBtn, peekNext);
        rigLabel.textContent = rigPending ? "Blackjack queued" : "Force next deal: Blackjack";
        rigBtn.disabled = ph !== "bet" || rigPending;

        prevCounts = { d: d.cards.length, p: state.players.map((q) => q.cards.length) };
        prevRevealed = d.revealed;
    }

    /* ---------- overlay controls ---------- */
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        syncFreeze();
        render();
    }
    function toggleCheats(on) {
        if (online) return;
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

    /* ---------- input: mouse / touch + keyboard ---------- */
    function handleClick(e) {
        if (destroyed) return;
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest("[data-help]")) { toggleHelp(); return; }
        if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (t.closest("[data-exit]")) { onExit(); return; }
        if (t.closest("[data-cheats]")) { toggleCheats(); return; }
        if (t.closest("[data-close]")) { toggleCheats(false); return; }
        if (t.closest("[data-pause]")) { togglePause(); return; }
        if (t.closest("[data-resume]")) { togglePause(false); return; }
        if (t.closest("[data-restart]")) { restartGame(); return; }
        const b = t.closest("button");
        if (!b || b.disabled || !root.contains(b)) return;
        if (paused || helpOpen || cheatsOpen) return;
        if (b.dataset.chip) { submitAction({ type: "chip", v: Number(b.dataset.chip) }); return; }
        const act = b.dataset.act;
        if (!act) return;
        if (act === "cheat-money") { if (!online && state) cheatMoney(); return; }
        if (act === "cheat-xray") { if (!online) { xray = !xray; render(); } return; }
        if (act === "cheat-peek") { if (!online) { peekNext = !peekNext; render(); } return; }
        if (act === "cheat-rig") { if (!online && state) cheatRig(); return; }
        submitAction({ type: act });
    }
    function onKey(e) {
        if (destroyed || !root.isConnected) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        const code = e.code || "";
        const k = (e.key || "").toLowerCase();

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
        if (helpOpen || cheatsOpen || !state) return;
        if (paused) {
            if (code === "Space" || code === "Enter") { togglePause(false); e.preventDefault(); }
            return;
        }

        if (state.phase === "player" && state.turn === mySeat()) {
            if (code === "Space" || code === "Enter") { e.preventDefault(); submitAction({ type: "hit" }); }
            else if (code === "KeyS") { e.preventDefault(); submitAction({ type: "stand" }); }
            else if (code === "KeyD") { e.preventDefault(); submitAction({ type: "double" }); }
        } else if (state.phase === "bet") {
            if (code === "Space" || code === "Enter") { e.preventDefault(); submitAction({ type: "ready" }); }
            else if (code === "KeyB") { e.preventDefault(); submitAction({ type: "rebet" }); }
            else if (code === "KeyX") { e.preventDefault(); submitAction({ type: "clear" }); }
            else if (["1", "2", "3", "4"].includes(k)) { e.preventDefault(); submitAction({ type: "chip", v: CHIPS[Number(k) - 1] }); }
        } else if (state.phase === "over" && (code === "Space" || code === "Enter")) {
            e.preventDefault(); restartGame();
        }
    }

    root.addEventListener("click", handleClick);
    document.addEventListener("keydown", onKey);
    syncFreeze();

    if (online) {
        room.onRoom((nextRoom) => {
            if (destroyed) return;
            roomData = nextRoom;
            if (room.isHost) { if (state) publish(); } else render();
        });
        if (room.isHost) {
            newSession();
            room.onAction((action) => applyAction(action, 1));
        } else {
            render();
            room.onState((nextState) => { if (destroyed) return; state = nextState; render(); });
        }
    } else {
        newSession();
    }

    return {
        destroy() {
      removeGameStyle(META.id);
            destroyed = true;
            clearTimers();
            root.removeEventListener("click", handleClick);
            document.removeEventListener("keydown", onKey);
            root.replaceChildren();
        },
    };
}
