/* ==== GAME: blackjack.js ==== */
/* Blackjack — 4-deck shoe, dealer stands on all 17s, blackjack pays 3:2.
   Solo vs bot dealer, or 2-seat online room (host-authoritative).
   Each hand a coin flip decides whether dealer or players act first.
   In rooms, seats are assigned randomly at session start.
   Cheats are offline-only. No splits / insurance; 3:2 rounds down.
   Campaign: 100 handcrafted level scenarios (bankroll/target/round limit/seed), then 101+ endless generator. */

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

/* ---------- campaign levels (casino: bankroll/target/rounds/seed) ---------- */
const CAMPAIGN_MAX = 100;
const PROGRESS_KEY = "blackjack_campaign_v1";
// LEVELS[100]: { id, startBank (modal awal), target (target bankroll), maxRounds (batas ronde), seed (shoe/order RNG) }
// Handcrafted curve: easy bankroll goals + generous rounds -> tighter margins near 100.
const LEVELS = [
  {"id":1,"startBank":200,"target":222,"maxRounds":12,"seed":7137},
  {"id":2,"startBank":200,"target":224,"maxRounds":12,"seed":7274},
  {"id":3,"startBank":200,"target":225,"maxRounds":12,"seed":7411},
  {"id":4,"startBank":200,"target":227,"maxRounds":12,"seed":7548},
  {"id":5,"startBank":200,"target":229,"maxRounds":12,"seed":7685},
  {"id":6,"startBank":200,"target":231,"maxRounds":12,"seed":7822},
  {"id":7,"startBank":200,"target":233,"maxRounds":12,"seed":7959},
  {"id":8,"startBank":200,"target":234,"maxRounds":12,"seed":8096},
  {"id":9,"startBank":200,"target":236,"maxRounds":12,"seed":8233},
  {"id":10,"startBank":200,"target":238,"maxRounds":12,"seed":8370},
  {"id":11,"startBank":180,"target":220,"maxRounds":11,"seed":8507},
  {"id":12,"startBank":180,"target":222,"maxRounds":11,"seed":8644},
  {"id":13,"startBank":180,"target":223,"maxRounds":11,"seed":8781},
  {"id":14,"startBank":180,"target":225,"maxRounds":11,"seed":8918},
  {"id":15,"startBank":180,"target":227,"maxRounds":11,"seed":9055},
  {"id":16,"startBank":180,"target":229,"maxRounds":11,"seed":9192},
  {"id":17,"startBank":180,"target":231,"maxRounds":11,"seed":9329},
  {"id":18,"startBank":180,"target":232,"maxRounds":11,"seed":9466},
  {"id":19,"startBank":180,"target":234,"maxRounds":11,"seed":9603},
  {"id":20,"startBank":180,"target":234,"maxRounds":11,"seed":9740},
  {"id":21,"startBank":180,"target":238,"maxRounds":11,"seed":9877},
  {"id":22,"startBank":180,"target":240,"maxRounds":11,"seed":10014},
  {"id":23,"startBank":180,"target":241,"maxRounds":11,"seed":10151},
  {"id":24,"startBank":180,"target":243,"maxRounds":11,"seed":10288},
  {"id":25,"startBank":180,"target":245,"maxRounds":11,"seed":10425},
  {"id":26,"startBank":180,"target":247,"maxRounds":10,"seed":10562},
  {"id":27,"startBank":180,"target":249,"maxRounds":10,"seed":10699},
  {"id":28,"startBank":180,"target":250,"maxRounds":10,"seed":10836},
  {"id":29,"startBank":180,"target":252,"maxRounds":10,"seed":10973},
  {"id":30,"startBank":180,"target":254,"maxRounds":10,"seed":11110},
  {"id":31,"startBank":160,"target":236,"maxRounds":10,"seed":11247},
  {"id":32,"startBank":160,"target":238,"maxRounds":10,"seed":11384},
  {"id":33,"startBank":160,"target":239,"maxRounds":10,"seed":11521},
  {"id":34,"startBank":160,"target":241,"maxRounds":10,"seed":11658},
  {"id":35,"startBank":160,"target":243,"maxRounds":10,"seed":11795},
  {"id":36,"startBank":160,"target":245,"maxRounds":10,"seed":11932},
  {"id":37,"startBank":160,"target":247,"maxRounds":10,"seed":12069},
  {"id":38,"startBank":160,"target":248,"maxRounds":10,"seed":12206},
  {"id":39,"startBank":160,"target":250,"maxRounds":10,"seed":12343},
  {"id":40,"startBank":160,"target":252,"maxRounds":11,"seed":12480},
  {"id":41,"startBank":160,"target":254,"maxRounds":10,"seed":12617},
  {"id":42,"startBank":160,"target":256,"maxRounds":10,"seed":12754},
  {"id":43,"startBank":160,"target":257,"maxRounds":10,"seed":12891},
  {"id":44,"startBank":160,"target":259,"maxRounds":10,"seed":13028},
  {"id":45,"startBank":160,"target":261,"maxRounds":10,"seed":13165},
  {"id":46,"startBank":160,"target":263,"maxRounds":9,"seed":13302},
  {"id":47,"startBank":160,"target":265,"maxRounds":9,"seed":13439},
  {"id":48,"startBank":160,"target":266,"maxRounds":9,"seed":13576},
  {"id":49,"startBank":160,"target":268,"maxRounds":9,"seed":13713},
  {"id":50,"startBank":160,"target":275,"maxRounds":9,"seed":13850},
  {"id":51,"startBank":160,"target":272,"maxRounds":9,"seed":13987},
  {"id":52,"startBank":160,"target":275,"maxRounds":9,"seed":14124},
  {"id":53,"startBank":160,"target":277,"maxRounds":9,"seed":14261},
  {"id":54,"startBank":160,"target":280,"maxRounds":9,"seed":14398},
  {"id":55,"startBank":160,"target":282,"maxRounds":9,"seed":14535},
  {"id":56,"startBank":160,"target":284,"maxRounds":9,"seed":14672},
  {"id":57,"startBank":160,"target":287,"maxRounds":9,"seed":14809},
  {"id":58,"startBank":160,"target":289,"maxRounds":9,"seed":14946},
  {"id":59,"startBank":160,"target":292,"maxRounds":9,"seed":15083},
  {"id":60,"startBank":160,"target":294,"maxRounds":9,"seed":15220},
  {"id":61,"startBank":150,"target":286,"maxRounds":9,"seed":15357},
  {"id":62,"startBank":150,"target":289,"maxRounds":9,"seed":15494},
  {"id":63,"startBank":150,"target":291,"maxRounds":9,"seed":15631},
  {"id":64,"startBank":150,"target":294,"maxRounds":9,"seed":15768},
  {"id":65,"startBank":150,"target":296,"maxRounds":9,"seed":15905},
  {"id":66,"startBank":150,"target":298,"maxRounds":9,"seed":16042},
  {"id":67,"startBank":150,"target":301,"maxRounds":9,"seed":16179},
  {"id":68,"startBank":150,"target":303,"maxRounds":9,"seed":16316},
  {"id":69,"startBank":150,"target":306,"maxRounds":9,"seed":16453},
  {"id":70,"startBank":150,"target":308,"maxRounds":9,"seed":16590},
  {"id":71,"startBank":150,"target":310,"maxRounds":8,"seed":16727},
  {"id":72,"startBank":150,"target":313,"maxRounds":8,"seed":16864},
  {"id":73,"startBank":150,"target":315,"maxRounds":8,"seed":17001},
  {"id":74,"startBank":150,"target":318,"maxRounds":8,"seed":17138},
  {"id":75,"startBank":155,"target":320,"maxRounds":8,"seed":17275},
  {"id":76,"startBank":150,"target":322,"maxRounds":8,"seed":17412},
  {"id":77,"startBank":150,"target":325,"maxRounds":8,"seed":17549},
  {"id":78,"startBank":150,"target":327,"maxRounds":8,"seed":17686},
  {"id":79,"startBank":150,"target":330,"maxRounds":8,"seed":17823},
  {"id":80,"startBank":150,"target":332,"maxRounds":8,"seed":17960},
  {"id":81,"startBank":150,"target":334,"maxRounds":8,"seed":18097},
  {"id":82,"startBank":150,"target":337,"maxRounds":8,"seed":18234},
  {"id":83,"startBank":150,"target":339,"maxRounds":8,"seed":18371},
  {"id":84,"startBank":150,"target":342,"maxRounds":8,"seed":18508},
  {"id":85,"startBank":150,"target":344,"maxRounds":8,"seed":18645},
  {"id":86,"startBank":140,"target":336,"maxRounds":8,"seed":18782},
  {"id":87,"startBank":140,"target":339,"maxRounds":8,"seed":18919},
  {"id":88,"startBank":140,"target":341,"maxRounds":8,"seed":19056},
  {"id":89,"startBank":140,"target":344,"maxRounds":8,"seed":19193},
  {"id":90,"startBank":140,"target":351,"maxRounds":8,"seed":19330},
  {"id":91,"startBank":140,"target":348,"maxRounds":7,"seed":19467},
  {"id":92,"startBank":140,"target":351,"maxRounds":7,"seed":19604},
  {"id":93,"startBank":140,"target":353,"maxRounds":7,"seed":19741},
  {"id":94,"startBank":140,"target":356,"maxRounds":7,"seed":19878},
  {"id":95,"startBank":140,"target":358,"maxRounds":7,"seed":20015},
  {"id":96,"startBank":140,"target":360,"maxRounds":7,"seed":20152},
  {"id":97,"startBank":140,"target":363,"maxRounds":7,"seed":20289},
  {"id":98,"startBank":140,"target":365,"maxRounds":7,"seed":20426},
  {"id":99,"startBank":140,"target":368,"maxRounds":7,"seed":20563},
  {"id":100,"startBank":140,"target":380,"maxRounds":7,"seed":20700}
];

function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}
let rand = Math.random;
function shuffle(a, rfn = rand) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rfn() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}
function makeDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    return d;
}
function newShoe(rfn = rand) {
    const s = [];
    for (let i = 0; i < SHOE_DECKS; i++) makeDeck().forEach((c) => s.push(c));
    return shuffle(s, rfn);
}
function levelDef(n) {
    const num = Math.max(1, n | 0);
    if (num <= LEVELS.length) return { ...LEVELS[num - 1], endless: false };
    return generateLevel(num);
}
function generateLevel(n) {
    // Endless 101+: deterministic scenario/seed, scaled difficulty.
    const i = Math.max(1, n - CAMPAIGN_MAX);
    const startBank = Math.max(120, 160 - Math.floor(i / 12) * 5);
    const target = startBank + 210 + Math.floor(i * 4.5) + Math.floor(i / 5) * 4;
    const maxRounds = Math.max(5, 8 - Math.floor(i / 25));
    const seed = 50000 + n * 173 + (n % 7) * 29;
    return { id: n, startBank, target, maxRounds, seed, endless: true };
}
function loadProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { unlocked: 1 };
        const p = JSON.parse(raw);
        const unlocked = Math.max(1, Math.min(9999, p && p.unlocked | 0));
        return { unlocked };
    } catch { return { unlocked: 1 }; }
}
function saveProgress(p) {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlocked: Math.max(1, p.unlocked | 0) })); } catch {}
}
function resetOldProgress() {
    // Versioned key isolates new campaign progress; clear legacy unversioned keys if present.
    try { localStorage.removeItem("blackjack"); localStorage.removeItem("blackjackBest"); } catch {}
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
        { raw: '<span class="gui-chip">LEVEL <b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip">TARGET <b data-hud="target">$0</b></span>' },
        { raw: '<span class="gui-chip">ROUND <b data-hud="round">0/0</b></span>' },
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
          title: '<span data-over-title>Level failed</span>',
          body: '<p><span class="gui-note" data-overstats></span></p><p><span class="gui-note" data-overgoal></span></p>',
          note: "Press R to retry level · N next level when cleared",
          primary: "Next level", primaryAction: "next",
          actions: [
            { label: "Retry level", attrs: ' data-act="retry"' },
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
              '<span class="gui-kbd">1</span>–<span class="gui-kbd">4</span> place chips · <span class="gui-kbd">X</span> clear · <span class="gui-kbd">B</span> rebet · <span class="gui-kbd">Space</span> deal.',
              'Your turn: <span class="gui-kbd">Space</span> hit · <span class="gui-kbd">S</span> stand · <span class="gui-kbd">D</span> double.',
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span>/<span class="gui-kbd">Esc</span> pause · <span class="gui-kbd">R</span> retry level · <span class="gui-kbd">N</span> next level.',
            ] },
            { title: "Mobile", items: [
              "Tap a chip to bet, then Deal. Tap Hit, Stand or Double on your turn.",
            ] },
            { title: "Rules", items: [
              "Beat the dealer without going over 21; dealer stands on all 17s.",
              "Blackjack pays 3:2. No splits, no insurance. A coin flip decides who acts first.",
              "Each level sets a starting bankroll, target bankroll, and round limit (curated seed). Reach the target before rounds/chips run out.",
              "Level 1-100 are handcrafted scenarios. Level 101+ is endless generated scenarios. Cheats are offline only.",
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
    const hudBank = $('[data-hud="bank"]');
    const hudBet = $('[data-hud="bet"]');
    const hudShoe = $('[data-hud="shoe"]');
    const hudFirst = $('[data-hud="first"]');
    const hudLevel = $('[data-hud="level"]');
    const hudTarget = $('[data-hud="target"]');
    const hudRound = $('[data-hud="round"]');
    const pauseBtn = $("[data-pause]");
    const cheatsBtn = $("[data-cheats]");
    const ovCheats = $('[data-ov="cheats"]');
    const ovOver = $('[data-ov="over"]');
    const ovPause = $('[data-ov="pause"]');
    const ovHelp = $('[data-ov="help"]');
    const overStats = $("[data-overstats]");
    const overGoal = $("[data-overgoal]");
    const overTitle = $("[data-over-title]");
    const xrayBtn = $("[data-xraybtn]");
    const peekBtn = $("[data-peekbtn]");
    const rigBtn = $("[data-rigbtn]");

    resetOldProgress();
    let progress = loadProgress();
    let currentLevelNum = Math.max(1, progress.unlocked | 0);

    const mySeat = () => (online ? state.seatOf[playerIndex] : 0);

    /* ---------- engine (host / offline only) ---------- */
    function freshPlayer(name, startBank) {
        const bank = Number.isFinite(startBank) ? startBank : START_BANK;
        return { name, bank, bet: 0, stake: 0, lastBet: 0, cards: [], done: false, doubled: false, ready: false, out: false, result: null, wins: 0, losses: 0 };
    }
    function loadLevel(n) {
        clearTimers();
        rigPending = false;
        currentLevelNum = Math.max(1, n | 0);
        const def = levelDef(currentLevelNum);
        // Deterministic RNG per level scenario (shoe + coin flips).
        rand = mulberry32((def.seed | 0) ^ 0xA5C3);
        const nPlayers = online ? 2 : 1;
        state = {
            phase: "bet", round: 0, roundsDealt: 0, order: "player", msg: "",
            levelNum: def.id, levelDef: def,
            target: def.target, maxRounds: def.maxRounds, startBank: def.startBank,
            levelCleared: false, levelFailed: false,
            shoe: newShoe(rand),
            dealer: { cards: [], revealed: false },
            seatOf: online ? (Math.random() < 0.5 ? [0, 1] : [1, 0]) : [0],
            turn: -1,
            players: Array.from({ length: nPlayers }, (_, i) => freshPlayer("Player " + (i + 1), def.startBank)),
        };
        state.msg = "Level " + def.id + ": reach $" + def.target + " in " + def.maxRounds + " rounds.";
        prevCounts = { d: 0, p: [0, 0] };
        prevRevealed = false;
        publish();
    }
    function newSession() {
        loadLevel(currentLevelNum);
    }
    function draw() {
        if (state.shoe.length === 0) state.shoe = newShoe(rand);
        return state.shoe.pop();
    }
    function rigBlackjack() {
        let s = state.shoe;
        let ia = s.findIndex((c) => c.r === 14);
        let it = s.findIndex((c) => c.r >= 10 && c.r <= 13);
        if (ia < 0 || it < 0) { s = state.shoe = newShoe(rand); ia = s.findIndex((c) => c.r === 14); it = s.findIndex((c) => c.r >= 10 && c.r <= 13); }
        if (ia < 0 || it < 0 || s.length < 6) return;
        const a = s[ia], t = s[it];
        const hi = Math.max(ia, it), lo = Math.min(ia, it);
        s.splice(hi, 1); s.splice(lo, 1);
        const f1 = s.pop(), f2 = s.pop();
        s.push(f2, t, f1, a); /* pop order: A -> player, filler -> dealer, 10 -> player */
    }

    function startDeal() {
        // Round limit is a level constraint (hands dealt).
        if ((state.roundsDealt | 0) >= (state.maxRounds | 0)) { endLevel(false, "rounds"); return; }
        if (state.shoe.length < RESHUFFLE_AT) state.shoe = newShoe(rand);
        if (rigPending) { rigBlackjack(); rigPending = false; }
        state.round += 1;
        state.roundsDealt = (state.roundsDealt | 0) + 1;
        state.order = rand() < 0.5 ? "player" : "dealer";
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
    function endLevel(won, reason) {
        clearTimers();
        state.turn = -1;
        state.dealer.revealed = true;
        state.levelCleared = !!won;
        state.levelFailed = !won;
        state.phase = "over";
        if (won) {
            const next = Math.max(progress.unlocked | 0, (state.levelNum | 0) + 1);
            progress = { unlocked: next };
            if (!online || room.isHost) saveProgress(progress);
            state.msg = "Level " + state.levelNum + " cleared!";
        } else {
            state.msg = reason === "rounds" ? "Round limit reached before target." : "Out of chips before target.";
        }
        publish();
    }
    function backToBet() {
        for (const q of state.players) {
            q.bet = 0; q.stake = 0; q.cards = []; q.done = false; q.doubled = false; q.ready = false; q.result = null;
            q.out = q.bank < MIN_BET;
        }
        state.dealer = { cards: [], revealed: false };
        state.turn = -1;
        // Level outcome checks (casino campaign): reach target = clear; out of chips / no rounds left = fail.
        const anyHit = state.players.some((q) => q.bank >= (state.target | 0));
        if (anyHit) { endLevel(true, "target"); return; }
        if (state.players.every((q) => q.out)) { endLevel(false, "bank"); return; }
        if ((state.roundsDealt | 0) >= (state.maxRounds | 0)) { endLevel(false, "rounds"); return; }
        state.msg = "";
        state.phase = "bet";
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
            state.turn = -1; state.msg = "Cheat: +$500 bankroll."; state.phase = "bet";
            state.levelCleared = false; state.levelFailed = false;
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
        if (a.type === "restart" || a.type === "retry") { loadLevel(state.levelNum || currentLevelNum); return; }
        if (a.type === "next") {
            const next = Math.max(1, (state.levelNum | 0) + 1);
            if (!state.levelCleared && (state.phase === "over")) return;
            loadLevel(next);
            return;
        }
        if (a.type === "restart-campaign") { progress = { unlocked: 1 }; saveProgress(progress); loadLevel(1); return; }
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
            hudBank.textContent = ""; hudBet.textContent = "";
            hudShoe.textContent = ""; hudFirst.textContent = "";
            if (hudLevel) hudLevel.textContent = "";
            if (hudTarget) hudTarget.textContent = "";
            if (hudRound) hudRound.textContent = "";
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
        const roundsLeft = Math.max(0, (state.maxRounds | 0) - (state.roundsDealt | 0));
        const midHTML =
            '<div class="bj-mid"><span class="bj-shoe">Shoe ' + state.shoe.length + " · Rounds left " + roundsLeft + (rigPending ? " · rigged" : "") + "</span>" +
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
        else if (ph === "over") {
            const cleared = !!state.levelCleared;
            controlsHTML = '<div class="bj-waitline">' + (cleared ? "Level cleared! Continue to next level." : "Target missed. Retry the level.") + "</div>";
        }

        contentEl.innerHTML =
            '<div class="bj-felt">' + dealerHTML + midHTML + playersHTML + "</div>" +
            '<div class="bj-controls">' + controlsHTML + "</div>";

        /* HUD info */
        const STATUS = { bet: online ? "Place bets" : "Place your bet", dealer: "Dealer plays", settle: "Results", over: state.levelCleared ? "Level clear" : "Level failed" };
        statusEl.textContent = ph === "player"
            ? (state.turn === seat ? "Your turn" : (state.players[state.turn] ? state.players[state.turn].name : "…") + "'s turn")
            : (STATUS[ph] || "Ready");
        hudBank.textContent = "$" + me.bank;
        hudBet.textContent = "$" + (ph === "bet" ? me.bet : me.stake);
        hudShoe.textContent = String(state.shoe.length);
        hudFirst.textContent = state.order === "dealer" ? "DEALER" : "PLAYER";
        if (hudLevel) hudLevel.textContent = String(state.levelNum || 1) + ((state.levelDef && state.levelDef.endless) ? "+" : "");
        if (hudTarget) hudTarget.textContent = "$" + (state.target || 0);
        if (hudRound) hudRound.textContent = (state.roundsDealt | 0) + "/" + (state.maxRounds | 0);

        /* overlays: help suppresses everything, cheats suppresses game screens */
        ovHelp.hidden = !helpOpen;
        ovCheats.hidden = !cheatsOpen || online || helpOpen;
        ovPause.hidden = !paused || helpOpen || cheatsOpen;
        ovOver.hidden = ph !== "over" || helpOpen || cheatsOpen || paused;
        if (ph === "over") {
            const cleared = !!state.levelCleared;
            if (overTitle) overTitle.textContent = cleared ? ("Level " + state.levelNum + " clear!") : ("Level " + state.levelNum + " failed");
            overStats.textContent = me.name + ": $" + me.bank + " / target $" + state.target + " · " + me.wins + "W " + me.losses + "L · rounds " + (state.roundsDealt | 0) + "/" + (state.maxRounds | 0);
            if (overGoal) overGoal.textContent = cleared
                ? ((state.levelNum >= CAMPAIGN_MAX) ? "Campaign milestone reached. Level 101+ is endless generated scenarios." : "Next: Level " + (state.levelNum + 1) + ".")
                : (state.msg || "Reach the target before rounds/chips run out.");
            const nextBtn = ovOver.querySelector('[data-ui-action="next"]');
            if (nextBtn) {
                nextBtn.hidden = !cleared;
                const lbl = nextBtn.querySelector('.gui-btn-label');
                if (lbl) lbl.textContent = state.levelNum === CAMPAIGN_MAX ? "Start Endless" : "Next level";
            }
        }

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
    function nextLevel() {
        paused = false; helpOpen = false; cheatsOpen = false;
        syncFreeze();
        submitAction({ type: "next" });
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
        if (t.closest('[data-ui-action="next"]') || t.closest("[data-next]")) { nextLevel(); return; }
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
        if (act === "retry") { restartGame(); return; }
        if (act === "restart-campaign") { paused = false; helpOpen = false; cheatsOpen = false; syncFreeze(); submitAction({ type: "restart-campaign" }); return; }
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
        if (code === "KeyN") { if (state && state.phase === "over" && state.levelCleared) { nextLevel(); e.preventDefault(); } return; }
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
            e.preventDefault();
            if (state.levelCleared) nextLevel(); else restartGame();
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
