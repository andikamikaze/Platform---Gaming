/*
  Uno — mengikuti template game module.
  - id META harus sama dengan nama file tanpa .js  → uno.js
  - Setelah edit: node tools/build-games-manifest.mjs
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
    id: "uno",
    name: "Uno",
    category: "cards",
    catLabel: "Cards",
    desc: "Match colors and numbers, play action cards, and empty your hand first. 100 handcrafted campaign levels, endless 101+, cheats, and 2-player rooms.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="5" width="25" height="35" rx="4" fill="#3b82f6"/><rect x="17" y="8" width="25" height="35" rx="4" fill="#ef4444"/><ellipse cx="29.5" cy="25.5" rx="8" ry="11.5" fill="#fff" stroke-width="2.5"/></svg>',
    bg: ["#fee2e2", "#ef4444"],
    bestKey: "unoBestLevel",
};

const GAME_CSS = `
/* =============================================================
 * UNO
 * ============================================================= */
.game-app[data-uno].game-fill > .game-panel.uno-panel[data-board]{
  position:relative;display:flex;flex-direction:column;min-height:0;
  padding:10px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface-soft);overflow:hidden;
}
.game-app[data-uno].game-fill > .game-panel.uno-panel[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.uno-board{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1 1 auto}
.game-app[data-uno].game-fill > .game-panel.uno-panel[data-board]:has(.gui-board-top) > .uno-board{padding-top:56px}
.uno-zone{display:flex;flex-direction:column;gap:6px;min-width:0}
.uno-zlabel{
  font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
  letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted);
  display:flex;align-items:center;gap:8px;
}
.uno-badge{
  display:inline-flex;align-items:center;padding:2px 7px;border-radius:999px;
  font:800 9px/1 ui-monospace,monospace;letter-spacing:.06em;
  color:#fff;background:var(--gui-red,#ef4444);
}
.uno-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);display:inline-block;flex:none}

/* Opponents */
.uno-opps{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}
.uno-opp{
  border:1px solid var(--gui-line);border-radius:10px;padding:8px;
  background:var(--gui-surface);min-width:0;
}
.uno-opp.cur{border-color:var(--gui-accent);box-shadow:0 0 0 1px var(--gui-accent-soft,rgba(122,167,255,.18))}
.uno-opphead{display:flex;align-items:center;gap:6px;margin-bottom:6px;min-width:0}
.uno-opphead b{font:700 12px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--gui-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uno-count{
  margin-left:auto;font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted);
  font-variant-numeric:tabular-nums;
}
.uno-backs{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-height:28px}
.uno-back{
  width:18px;height:26px;border-radius:4px;background:#1e293b;border:1px solid rgba(255,255,255,.12);
  display:inline-block;flex:none;
}
.uno-mini{width:22px;height:33px;display:inline-block;flex:none}
.uno-mini svg{width:100%;height:100%;display:block}
.uno-more{font:700 11px/1 ui-monospace,monospace;color:var(--gui-muted)}

/* Table */
.uno-tablezone{flex:0 0 auto}
.uno-table{
  display:flex;align-items:center;justify-content:center;gap:clamp(12px,3vw,28px);
  padding:14px 12px;border:1px dashed var(--gui-line);border-radius:12px;
  background:var(--gui-surface);flex-wrap:wrap;
}
.uno-deck{
  position:relative;width:72px;height:108px;padding:0;border:0;border-radius:10px;
  background:linear-gradient(160deg,#334155,#1e293b);color:#fff;cursor:pointer;
  box-shadow:0 4px 14px rgba(0,0,0,.12);transition:transform .12s,box-shadow .12s;
}
.uno-deck:hover:not([aria-disabled="true"]){transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.16)}
.uno-deck[aria-disabled="true"]{cursor:default;opacity:.85}
.uno-deck.ready{box-shadow:0 0 0 2px var(--gui-accent-soft,rgba(122,167,255,.25)),0 4px 14px rgba(0,0,0,.12)}
.uno-deck.hint{box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-amber,#f59e0b) 45%,transparent),0 4px 14px rgba(0,0,0,.12)}
.uno-deckcount{
  position:absolute;right:6px;bottom:6px;min-width:22px;height:22px;padding:0 5px;
  border-radius:999px;background:rgba(255,255,255,.18);color:#fff;
  font:700 11px/22px ui-monospace,monospace;text-align:center;font-variant-numeric:tabular-nums;
}
.uno-piletag{margin-top:6px;text-align:center;font:700 9px/1 ui-monospace,monospace;letter-spacing:.08em;color:var(--gui-muted)}
.uno-dir{display:flex;flex-direction:column;align-items:center;gap:2px;color:var(--gui-muted);min-width:64px;text-align:center}
.uno-dir b{font-size:28px;line-height:1;color:var(--gui-ink)}
.uno-dir small{font:700 9px/1 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase}
.uno-discard{width:72px;height:108px;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.12)}
.uno-discard svg{width:100%;height:100%;display:block}
.uno-discard.pop{animation:uno-pop .18s ease-out}
@keyframes uno-pop{from{transform:scale(.96)}to{transform:scale(1)}}
.uno-colorchip{
  margin-top:8px;display:inline-flex;align-items:center;gap:6px;padding:4px 8px;
  border:1px solid var(--gui-line);border-radius:999px;background:var(--gui-surface-soft);
  font:700 10px/1 ui-monospace,monospace;color:var(--gui-ink);text-transform:uppercase;
}
.uno-dotcard{width:10px;height:10px;border-radius:50%;display:inline-block;flex:none;border:1px solid rgba(0,0,0,.08)}
.uno-last{
  min-height:18px;font:600 11px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  color:var(--gui-muted);text-align:center;
}

/* Picker */
.uno-picker{
  display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;
  padding:10px;border:1px solid var(--gui-accent);border-radius:12px;
  background:var(--gui-surface);box-shadow:var(--gui-shadow,0 8px 24px rgba(0,0,0,.08));
}
.uno-picker > span{font:700 11px/1 ui-monospace,monospace;color:var(--gui-ink);margin-right:4px}
.uno-colorbtn{
  display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:8px 12px;
  border:0;border-radius:9px;color:#fff;cursor:pointer;font:700 11px/1 ui-sans-serif,system-ui,sans-serif;
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);
}
.uno-colorbtn:hover{filter:brightness(1.05)}
.uno-colorbtn small{font:700 10px/1 ui-monospace,monospace;opacity:.85}

/* Hand */
.uno-hand{
  display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;padding:6px 2px 10px;
  min-height:124px;align-items:flex-end;scrollbar-width:thin;
  -webkit-overflow-scrolling:touch;
}
.uno-hand:empty::before{content:"No cards";color:var(--gui-muted);font:600 12px/1 ui-sans-serif,system-ui,sans-serif;padding:20px 0}
.uno-card{
  flex:0 0 auto;width:72px;padding:0;border:0;border-radius:10px;background:transparent;
  cursor:pointer;transition:transform .12s,filter .12s,opacity .12s;touch-action:manipulation;
}
.uno-card svg{display:block;width:100%;height:auto;border-radius:10px}
.uno-card.hot:hover,.uno-card.sel{transform:translateY(-8px)}
.uno-card.hot svg{box-shadow:0 0 0 2px var(--gui-accent),0 8px 18px rgba(0,0,0,.12)}
.uno-card.sel svg{box-shadow:0 0 0 3px var(--gui-accent),0 10px 22px rgba(0,0,0,.16)}
.uno-card.off{opacity:.55}
.uno-card.off:hover{transform:none}
.uno-card.idle{opacity:.88;cursor:default}
.uno-card:focus-visible{outline:2px solid var(--gui-accent);outline-offset:2px;border-radius:10px}

/* Toasts */
.uno-toasts{
  position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:6px;
  z-index:3;pointer-events:none;max-width:min(280px,calc(100% - 20px));
}
.uno-toast{
  padding:8px 10px;border-radius:10px;border:1px solid var(--gui-line);
  background:var(--gui-surface);color:var(--gui-ink);box-shadow:var(--gui-shadow,0 4px 12px rgba(0,0,0,.08));
  font:600 11px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
.uno-toast.good{border-color:color-mix(in srgb,var(--gui-green,#22c55e) 45%,var(--gui-line));}
.uno-toast.warn{border-color:color-mix(in srgb,var(--gui-amber,#f59e0b) 45%,var(--gui-line));}

.uno-ovhint{font:600 11px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--gui-muted);align-self:center}

/* Touch pad */
.game-app[data-uno] .gui-pad.custom-pad{display:none}
.game-app[data-uno].touch .gui-pad.custom-pad{display:block}
.uno-pad{display:flex;gap:8px;justify-content:center;align-items:center}
.uno-pad .gui-btn{min-width:64px}

@media (max-width:640px){
  .game-app[data-uno].game-fill > .game-panel.uno-panel[data-board]{padding:8px}
  .game-app[data-uno].game-fill > .game-panel.uno-panel[data-board]:has(.gui-board-top) > .uno-board{padding-top:64px}
  .uno-opps{grid-template-columns:1fr 1fr;gap:6px}
  .uno-opp{padding:6px}
  .uno-opphead b{font-size:11px}
  .uno-table{gap:10px;padding:10px 8px}
  .uno-deck,.uno-discard{width:60px;height:90px}
  .uno-dir b{font-size:24px}
  .uno-hand{min-height:108px;gap:6px}
  .uno-card{width:60px}
  .uno-card.hot:hover,.uno-card.sel{transform:translateY(-5px)}
  .uno-toasts{top:8px;right:8px;left:8px;max-width:none}
}
@media (prefers-reduced-motion:reduce){
  .uno-deck,.uno-card,.uno-discard.pop,.uno-toast{transition:none !important;animation:none !important}
}
`;

/* ================= pure rules (tanpa DOM, deterministik) ================= */

const COLORS = ["red", "yellow", "green", "blue"];
const CARD_HEX = { red: "#ef4444", yellow: "#f59e0b", green: "#22c55e", blue: "#3b82f6", wild: "#1e293b" };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

/* RNG ber-seed: level yang sama = deal yang sama (retry adil & solvable) */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Deck standar 108 kartu */
function makeDeck() {
    const d = [];
    for (const c of COLORS) {
        d.push({ color: c, kind: "num", rank: 0 });
        for (let r = 1; r <= 9; r++) d.push({ color: c, kind: "num", rank: r }, { color: c, kind: "num", rank: r });
        for (const k of ["skip", "rev", "draw2"]) d.push({ color: c, kind: k }, { color: c, kind: k });
    }
    for (let i = 0; i < 4; i++) d.push({ color: "wild", kind: "wild" }, { color: "wild", kind: "wild4" });
    return d;
}

function shuffle(arr, rnd = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = (rnd() * (i + 1)) | 0;
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

const isWildK = (c) => c.kind === "wild" || c.kind === "wild4";

function canPlay(card, top, color) {
    if (!card || !top) return false;
    if (isWildK(card)) return true;
    if (card.color === color) return true;
    if (card.kind === "num" && top.kind === "num" && card.rank === top.rank) return true;
    if (card.kind !== "num" && card.kind === top.kind) return true;
    return false;
}

/* AI: skill 0 = casual (kadang acak), 1 = smart, 2 = sharp (hitung warna dominan) */
function aiPick(hand, top, color, oppMin, skill = 1, rnd = Math.random) {
    const playable = [];
    for (let i = 0; i < hand.length; i++) if (canPlay(hand[i], top, color)) playable.push(i);
    if (!playable.length) return -1;
    if (skill <= 0 && rnd() < 0.5) return playable[(rnd() * playable.length) | 0];
    const threat = (oppMin == null ? 99 : oppMin) <= 2;
    const cnt = { red: 0, yellow: 0, green: 0, blue: 0 };
    if (skill >= 2) for (const c of hand) if (cnt[c.color] != null) cnt[c.color]++;
    let best = -1, bestScore = -Infinity;
    for (const i of playable) {
        const c = hand[i];
        let s;
        if (threat) {
            if (c.kind === "draw2") s = 40;
            else if (c.kind === "wild4") s = 39;
            else if (c.kind === "skip") s = 38;
            else if (c.kind === "rev") s = 24;
            else if (c.kind === "num") s = 10 + c.rank * 0.5;
            else s = 5;
        } else if (c.kind === "num") s = c.color === color ? 20 + c.rank : 8 + c.rank * 0.5;
        else if (c.kind === "draw2") s = c.color === color ? 16 : 7;
        else if (c.kind === "skip") s = c.color === color ? 15 : 6.5;
        else if (c.kind === "rev") s = c.color === color ? 14 : 6;
        else s = c.kind === "wild" ? 2 : 1;
        if (skill >= 2) {
            if (c.color !== "wild") s += cnt[c.color] * 0.8;
            if (isWildK(c) && hand.length <= 3) s += 6;
        }
        if (s > bestScore) { bestScore = s; best = i; }
    }
    return best;
}

function aiColorChoice(hand) {
    const n = { red: 0, yellow: 0, green: 0, blue: 0 };
    for (const c of hand) if (n[c.color] != null) n[c.color]++;
    let best = "red", bn = -1;
    for (const c of COLORS) if (n[c] > bn) { bn = n[c]; best = c; }
    return best;
}

/* Generator level: deal diacak lalu DIVALIDASI supaya selalu bisa dimainkan:
   - tangan pemain 0 punya >= 2 kartu playable di kartu pembuka
   - pemain 0 punya >= 2 warna berbeda (tidak mentok sejak awal)
   - tiap lawan punya >= 1 opsi playable
   Fallback: ambil deal terbaik dari 80 percobaan (dijamin berhenti). */
function generateDeal(seed, nPlayers) {
    const rnd = mulberry32(seed);
    let best = null, bestScore = -1;
    for (let attempt = 0; attempt < 80; attempt++) {
        const deck = shuffle(makeDeck(), rnd);
        const hands = [];
        for (let i = 0; i < nPlayers; i++) hands.push(deck.splice(0, 7));
        const fi = deck.findIndex((c) => c.kind === "num");
        const first = deck.splice(fi, 1)[0];
        const counts = hands.map((h) => h.filter((c) => canPlay(c, first, first.color)).length);
        const myColors = new Set(hands[0].filter((c) => c.color !== "wild").map((c) => c.color));
        const cand = { deck, hands, first };
        if (counts[0] >= 2 && counts.slice(1).every((n) => n >= 1) && myColors.size >= 2) { best = cand; break; }
        const score = Math.min(...counts) * 10 + counts[0];
        if (score > bestScore) { bestScore = score; best = cand; }
    }
    best.starter = Math.floor(rnd() * nPlayers); /* random siapa jalan duluan */
    return best;
}

function cardLabel(c) {
    if (c.kind === "num") return cap(c.color) + " " + c.rank;
    if (c.kind === "skip") return cap(c.color) + " Skip";
    if (c.kind === "rev") return cap(c.color) + " Reverse";
    if (c.kind === "draw2") return cap(c.color) + " Draw Two";
    if (c.kind === "wild") return "Wild";
    return "Wild Draw Four";
}

const SKILL_LABEL = ["Casual", "Smart", "Sharp"];
const newSeed = () => (Math.random() * 0x7fffffff) | 0;

/* ================= campaign: 100 handcrafted predefined + 101+ endless ================= */
const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "unoCampaign_v1";
const LEGACY_BEST_KEY = META.bestKey;

const LEVELS = [
    { id: 1, name: "First Shuffle", seed: 1015709, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 2, name: "Color Match", seed: 2024752, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 3, name: "Number Line", seed: 3013399, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 4, name: "Action Intro", seed: 4011218, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 5, name: "Wild Card", seed: 5011089, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 6, name: "Quick Draw", seed: 6008908, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 7, name: "Turn Around", seed: 7008779, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 8, name: "Double Trouble", seed: 8007622, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 9, name: "Color Switch", seed: 9005445, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 10, name: "Opening Hand", seed: 10005312, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
    { id: 11, name: "Duel Warmup", seed: 11003199, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
    { id: 12, name: "Rival Deal", seed: 12003066, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
    { id: 13, name: "Side by Side", seed: 13000889, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
    { id: 14, name: "Steady Pace", seed: 14000756, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
    { id: 15, name: "Head to Head", seed: 14998579, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
    { id: 16, name: "Smart Rival", seed: 16113407, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
    { id: 17, name: "Counter Play", seed: 16953476, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
    { id: 18, name: "Tight Hand", seed: 18054721, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
    { id: 19, name: "Last Card", seed: 18889742, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
    { id: 20, name: "Duel Master", seed: 19987403, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
    { id: 21, name: "Third Player", seed: 21132993, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 22, name: "Table Opens", seed: 21906468, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 23, name: "Three-Way", seed: 23003619, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 24, name: "Round Robin", seed: 24101806, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 25, name: "Crowded Table", seed: 24939885, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 26, name: "Middle Seat", seed: 26038056, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 27, name: "Triple Threat", seed: 26872055, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 28, name: "Color Clash", seed: 27970226, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 29, name: "Action Chain", seed: 29062257, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 30, name: "Triad Tactics", seed: 29898300, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 31, name: "Three Smart", seed: 30995451, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 32, name: "Hand Pressure", seed: 32095622, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 33, name: "Skip Trap", seed: 32931653, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 34, name: "Reverse Turn", seed: 34027776, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 35, name: "Trio Finale", seed: 35125967, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
    { id: 36, name: "Sharper Minds", seed: 35955850, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 37, name: "Tactical Trio", seed: 37054025, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 38, name: "Wild Swing", seed: 37888020, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 39, name: "Draw Pile", seed: 38989267, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 40, name: "Fast Hands", seed: 40087454, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 41, name: "Color Lock", seed: 40921437, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 42, name: "Risky Play", seed: 42019608, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 43, name: "Sharp Turn", seed: 43111591, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
    { id: 44, name: "Triple Sharp", seed: 43838843, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 45, name: "Mind Games", seed: 44903224, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 46, name: "Pressure Point", seed: 46032629, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 47, name: "Combo Breaker", seed: 47097010, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 48, name: "Close Call", seed: 48226927, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 49, name: "No Mercy", seed: 48767020, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 50, name: "Trio Summit", seed: 49905641, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
    { id: 51, name: "Full Table", seed: 50866060, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 52, name: "Four Seats", seed: 52126025, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 53, name: "Table Talk", seed: 53125898, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 54, name: "Open Deal", seed: 53866231, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 55, name: "Four-Way Race", seed: 54864048, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 56, name: "Crowd Control", seed: 55863933, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 57, name: "Color Storm", seed: 57136190, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 58, name: "Action Storm", seed: 58136571, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 59, name: "Hand Juggle", seed: 59134372, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 60, name: "Table Tension", seed: 59883289, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
    { id: 61, name: "Sharp Table", seed: 60908569, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 62, name: "Four Sharp", seed: 61972948, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 63, name: "Quick Hands", seed: 63103891, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 64, name: "Wild Pressure", seed: 64175406, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 65, name: "Skip Chain", seed: 64782061, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 66, name: "Reverse Storm", seed: 65845416, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 67, name: "Draw Stack", seed: 66976359, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 68, name: "Tight Finish", seed: 68039714, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 69, name: "Card Count", seed: 69169633, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 70, name: "Table Master", seed: 70235068, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
    { id: 71, name: "Elite Four", seed: 70831483, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 72, name: "Sharp Eyes", seed: 71896886, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 73, name: "No Room", seed: 73025781, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 74, name: "Power Play", seed: 74091184, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 75, name: "Calculated Risk", seed: 75220047, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 76, name: "Wild Gamble", seed: 75761162, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 77, name: "Color War", seed: 76891081, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 78, name: "Action War", seed: 77962628, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 79, name: "Final Push", seed: 79093571, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 80, name: "Sharp Summit", seed: 80156958, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 81, name: "Endgame Prep", seed: 80750325, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 82, name: "Hard Deal", seed: 81826968, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 83, name: "Narrow Win", seed: 82957911, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 84, name: "Bot Gauntlet", seed: 84021266, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 85, name: "Sharp Gauntlet", seed: 85110225, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
    { id: 86, name: "Elite Deal", seed: 86241132, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 87, name: "Grand Table", seed: 86780203, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 88, name: "Master Hand", seed: 87911142, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 89, name: "Pressure Cooker", seed: 88974501, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 90, name: "Iron Will", seed: 90105440, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 91, name: "Penultimate I", seed: 91168831, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 92, name: "Penultimate II", seed: 91782650, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 93, name: "Penultimate III", seed: 92848057, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 94, name: "Penultimate IV", seed: 93976948, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 95, name: "Penultimate V", seed: 95042355, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
    { id: 96, name: "Finale I", seed: 96171214, players: 4, skill: 2, objective: "Conquer finale scenario 96 against 3 sharp bots." },
    { id: 97, name: "Finale II", seed: 97236621, players: 4, skill: 2, objective: "Conquer finale scenario 97 against 3 sharp bots." },
    { id: 98, name: "Finale III", seed: 97841224, players: 4, skill: 2, objective: "Conquer finale scenario 98 against 3 sharp bots." },
    { id: 99, name: "Finale IV", seed: 98906631, players: 4, skill: 2, objective: "Conquer finale scenario 99 against 3 sharp bots." },
    { id: 100, name: "Grand Finale", seed: 100028354, players: 4, skill: 2, objective: "Conquer finale scenario 100 against 3 sharp bots." },
];

function loadCampaignProgress() {
    try {
        const raw = localStorage.getItem(PROGRESS_KEY);
        if (!raw) return { schemaVersion: 1, unlocked: 1, bestLevel: 0 };
        const p = JSON.parse(raw);
        if (!p || p.schemaVersion !== 1) return { schemaVersion: 1, unlocked: 1, bestLevel: 0 };
        return {
            schemaVersion: 1,
            unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, parseInt(p.unlocked, 10) || 1)),
            bestLevel: Math.max(0, parseInt(p.bestLevel, 10) || 0),
        };
    } catch (_) {
        return { schemaVersion: 1, unlocked: 1, bestLevel: 0 };
    }
}

function saveCampaignProgress(p) {
    try {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify({
            schemaVersion: 1,
            unlocked: Math.max(1, p.unlocked | 0),
            bestLevel: Math.max(0, p.bestLevel | 0),
        }));
    } catch (_) {}
}

function endlessLevelConfig(levelNum) {
    const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
    const extra = n - CAMPAIGN_LEVELS;
    const seed = ((n * 1103515245 + 12345) >>> 0) ^ ((extra * 2654435761) >>> 0);
    const players = extra % 7 === 0 ? 3 : 4;
    const skill = 2;
    return {
        id: n,
        name: "Endless " + n,
        seed,
        players,
        skill,
        objective: "Win endless scenario " + n + " against " + (players - 1) + " sharp bots.",
        endless: true,
    };
}

function getLevelConfig(levelNum, onlineMode = false) {
    if (onlineMode) {
        return {
            id: 1,
            name: "Room Match",
            seed: newSeed(),
            players: 2,
            skill: 1,
            objective: "Win the room match.",
            endless: false,
            room: true,
        };
    }
    const n = Math.max(1, levelNum | 0);
    if (n <= CAMPAIGN_LEVELS) {
        const base = LEVELS[n - 1];
        return { ...base, endless: false };
    }
    return endlessLevelConfig(n);
}

/* ================= painter kartu (SVG flat minimalis) ================= */

function quadrants(cx, cy, r) {
    const hex = [CARD_HEX.red, CARD_HEX.yellow, CARD_HEX.green, CARD_HEX.blue];
    const d = [
        `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx + r} ${cy} L${cx} ${cy} Z`,
        `M${cx + r} ${cy} A${r} ${r} 0 0 1 ${cx} ${cy + r} L${cx} ${cy} Z`,
        `M${cx} ${cy + r} A${r} ${r} 0 0 1 ${cx - r} ${cy} L${cx} ${cy} Z`,
        `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx} ${cy - r} L${cx} ${cy} Z`,
    ];
    return d.map((p, i) => `<path d="${p}" fill="${hex[i]}"/>`).join("");
}

function centerGlyph(card) {
    const t = (txt, y, size) =>
        `<text x="36" y="${y}" font-size="${size}" font-weight="800" fill="#fff" text-anchor="middle" font-family="inherit">${txt}</text>`;
    if (card.kind === "num") return t(String(card.rank), 66, 38);
    if (card.kind === "skip")
        return `<circle cx="36" cy="54" r="15" fill="none" stroke="#fff" stroke-width="5"/><line x1="25.5" y1="43.5" x2="46.5" y2="64.5" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;
    if (card.kind === "rev")
        return `<path d="M25 46 A11 11 0 0 1 47 46" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><polygon points="47,56 42.5,46 51.5,46" fill="#fff"/><path d="M47 62 A11 11 0 0 1 25 62" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><polygon points="25,52 20.5,62 29.5,62" fill="#fff"/>`;
    if (card.kind === "draw2")
        return t("+2", 46, 24) + `<rect x="26" y="56" width="12" height="18" rx="2.5" fill="#fff" opacity=".75"/><rect x="34" y="52" width="12" height="18" rx="2.5" fill="#fff"/>`;
    if (card.kind === "wild") return quadrants(36, 54, 16);
    return t("+4", 44, 22) + quadrants(36, 70, 9);
}

function cornerLabel(card) {
    if (card.kind === "num") return String(card.rank);
    if (card.kind === "skip") return "S";
    if (card.kind === "rev") return "R";
    if (card.kind === "draw2") return "+2";
    if (card.kind === "wild") return "W";
    return "+4";
}

function cardSvg(card) {
    const hex = CARD_HEX[card.color] || CARD_HEX.wild;
    const cl = cornerLabel(card);
    const corner = (x, y) =>
        `<text x="${x}" y="${y}" font-size="11" font-weight="700" fill="#fff" text-anchor="middle" font-family="inherit">${cl}</text>`;
    return `<svg viewBox="0 0 72 108" aria-hidden="true"><rect x="1.5" y="1.5" width="69" height="105" rx="10" fill="${hex}" stroke="#00000014"/>${centerGlyph(card)}${corner(11, 16)}${corner(61, 102)}</svg>`;
}

function backSvg() {
    return `<svg viewBox="0 0 72 108" aria-hidden="true"><rect x="1.5" y="1.5" width="69" height="105" rx="10" fill="#1e293b"/><rect x="7" y="7" width="58" height="94" rx="7" fill="none" stroke="#ffffff26" stroke-width="2"/><text x="36" y="60" font-size="16" font-weight="900" font-style="italic" fill="#fff" text-anchor="middle" font-family="inherit" transform="rotate(-20 36 54)">UNO</text></svg>`;
}

/* ================================ mount ================================ */

export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room?.room || null;
    let state = null;

    /* UI lokal (tidak ikut dipublish) */
    let sel = 0, picker = null, scrollSelFlag = false, lastTopSig = "";
    let botTimer = null, botDueAt = 0, botRemain = null, destroyed = false, notedRound = 0;
    let helpOpen = true, cheatsOpen = false, paused = false;
    let pauseStart = 0, pauseOffset = 0;
    const toastTimers = new Set();
    const offs = [];
    let campaignProgress = online ? { schemaVersion: 1, unlocked: 1, bestLevel: 0 } : loadCampaignProgress();
    if (!online) saveCampaignProgress(campaignProgress);
    let best = campaignProgress.bestLevel || 0;

    createGameShell(root, {
      prefix: "uno",
      boardClass: "uno-panel",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "turn"],
        disabledActions: online ? ["cheats", "pause"] : [],
      },
      info: [
        { raw: '<span class="gui-chip" data-hud="skill">Casual bots</span>' },
        { raw: '<span class="gui-chip"><i class="uno-dot" data-status-dot></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip">HAND <b data-hud="hand">0</b></span>' },
        { raw: '<span class="gui-chip">DECK <b data-hud="deck">0</b></span>' },
        { raw: '<span class="gui-chip" data-hud="room" hidden>ROOM \u00b7 P<b data-hud="seat">1</b></span>' },
        { raw: '<span class="gui-chip" data-hud="cheated" hidden>cheated</span>' },
      ],
      controls: [
        { label: "Draw", icon: "layers", attrs: ' data-act="draw" data-drawbtn aria-label="Draw a card" title="Draw a card (D)"' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const wrap = mk("div", { class: "uno-board" }, board);
          const oppsZone = mk("div", { class: "uno-zone" }, wrap);
          mk("div", { class: "uno-zlabel", text: "Opponents" }, oppsZone);
          mk("div", { class: "uno-opps", "data-opps": "" }, oppsZone);
          const tableZone = mk("div", { class: "uno-zone uno-tablezone" }, wrap);
          mk("div", { class: "uno-zlabel", text: "Table" }, tableZone);
          const table = mk("div", { class: "uno-table" }, tableZone);
          const deckWrap = mk("div", {}, table);
          const deck = mk("button", { class: "uno-deck", type: "button", "data-act": "draw", "aria-label": "Draw a card (D)" }, deckWrap);
          mk("span", { class: "uno-deckcount", "data-deckcount": "", text: "0" }, deck);
          mk("div", { class: "uno-piletag", text: "DRAW" }, deckWrap);
          mk("div", { class: "uno-dir", "data-dir": "" }, table);
          const pile = mk("div", {}, table);
          mk("div", { class: "uno-discard", "data-discard": "" }, pile);
          const color = mk("div", { class: "uno-colorchip" }, pile);
          mk("span", { class: "uno-dotcard", "data-colordot": "" }, color);
          mk("span", { "data-colorname": "", text: "\u2014" }, color);
          mk("div", { class: "uno-last", "data-last": "", "aria-live": "polite" }, tableZone);
          const picker = mk("div", { class: "uno-picker", "data-picker": "", hidden: "" }, tableZone);
          mk("span", { text: "Wild! Pick a color:" }, picker);
          for (const [col, label, key, colorHex] of [["red", "Red", "1", "#ef4444"], ["yellow", "Yellow", "2", "#f59e0b"], ["green", "Green", "3", "#22c55e"], ["blue", "Blue", "4", "#3b82f6"]]) {
            const b = mk("button", { class: "uno-colorbtn", type: "button", "data-act": "color", "data-color": col, style: "background:" + colorHex }, picker);
            mk("span", { text: label + " " }, b);
            mk("small", { text: key }, b);
          }
          const cancel = mk("button", { class: "gui-btn", type: "button", "data-act": "cancelColor" }, picker);
          mk("span", { class: "gui-btn-label", text: "Cancel" }, cancel);
          const handZone = mk("div", { class: "uno-zone" }, wrap);
          const zl = mk("div", { class: "uno-zlabel" }, handZone);
          mk("span", { text: "Your hand \u00b7 " }, zl);
          mk("span", { class: "uno-badge", "data-handuno": "", hidden: "", text: "UNO!" }, zl);
          mk("div", { class: "uno-hand", "data-hand": "" }, handZone);
          mk("div", { class: "uno-toasts", "data-toasts": "", "aria-live": "polite" }, board);
        },
      },
      overlays: {
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Your turn", paragraphs: ["Match the table's <b>color</b> or <b>number / symbol</b>. Wilds always fit \u2014 then pick the next color.", "<b>Stuck?</b> Tap the deck or <b>Draw</b>. If the drawn card fits it is played automatically; otherwise your turn passes."] },
            { title: "Action cards", items: [
              "<b>Skip</b> \u2014 next player loses a turn.",
              "<b>Reverse</b> \u2014 flips direction (with 2 players it acts as a Skip).",
              "<b>+2</b> \u2014 next player draws 2 and is skipped.",
              "<b>Wild</b> \u2014 you choose the color.",
              "<b>Wild +4</b> \u2014 choose a color; next player draws 4 and is skipped.",
            ] },
            { title: "Rules", paragraphs: [
              "Be the first to empty your hand. UNO is called automatically at one card \u2014 no penalty, no timers.",
              "Campaign: 100 handcrafted levels, then endless from level 101+. Every deal is seeded and validated so you start with a playable opening. Win \u2192 next level. Lose \u2192 retry the <i>same scenario</i>.",
            ] },
            { title: "Controls", items: [
              '<span class="gui-kbd">\u2190 \u2192</span> select \u00b7 <span class="gui-kbd">Enter</span> play \u00b7 <span class="gui-kbd">D</span> draw \u00b7 <span class="gui-kbd">1\u20134</span> pick color',
              '<span class="gui-kbd">H</span> help \u00b7 <span class="gui-kbd">C</span> cheats \u00b7 <span class="gui-kbd">P</span> pause \u00b7 <span class="gui-kbd">R</span> restart \u00b7 <span class="gui-kbd">Esc</span> close',
              "Mobile: tap cards or use the pad below the board.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Sandbox mode \u2014 using any cheat marks this round, and your best level will not increase. Cheats are disabled in room matches."],
          toggles: [
            { key: "cheat", value: "reveal", label: "Reveal bot hands" },
            { key: "cheat", value: "free", label: "Free play" },
          ],
          cardActions: [
            { key: "cheat", value: "wild", label: "Add a Wild", hint: "+ Wild" },
            { key: "cheat", value: "trim", label: "Burn 3 cards", hint: "Burn 3" },
            { key: "cheat", value: "tax", label: "Tax the bots", hint: "Tax bots" },
            { key: "cheat", value: "win", label: "Instant win", hint: "Win now" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-overtitle>Game over</span>',
          body: '<p data-overreason></p>',
          footHTML: '<div class="gui-foot"><div class="gui-actions" data-overbtns></div></div>',
        },
      },
      pad: {
        build(padEl, { mk }) {
          const row = mk("div", { class: "uno-pad" }, padEl);
          const prev = mk("button", { class: "gui-btn", type: "button", "data-act": "selPrev", "aria-label": "Select previous card" }, row);
          prev.insertAdjacentHTML("beforeend", iconSVG("chevronLeft", { size: 16 }));
          const play = mk("button", { class: "gui-btn gui-primary", type: "button", "data-act": "playSel", "data-padplay": "" }, row);
          mk("span", { class: "gui-btn-label", text: "Play" }, play);
          const next = mk("button", { class: "gui-btn", type: "button", "data-act": "selNext", "aria-label": "Select next card" }, row);
          next.insertAdjacentHTML("beforeend", iconSVG("chevronRight", { size: 16 }));
        },
      },
    });
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      root.querySelector(".game-app").classList.add("touch");
    }

    /* ---------------- refs ---------------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-status]"), dotEl = $("[data-status-dot]");
    const hud = {
        level: $('[data-hud="level"]'), skill: $('[data-hud="skill"]'), best: $('[data-hud="best"]'),
        bestChip: $('[data-chip="best"]'), hand: $('[data-hud="hand"]'), deck: $('[data-hud="deck"]'),
        room: $('[data-hud="room"]'), seat: $('[data-hud="seat"]'), cheated: $('[data-hud="cheated"]'),
    };
    const oppsEl = $("[data-opps]"), discardEl = $("[data-discard]");
    const deckBtn = $(".uno-deck"), deckCountEl = $("[data-deckcount]"), dirEl = $("[data-dir]");
    const colorDotEl = $("[data-colordot]"), colorNameEl = $("[data-colorname]"), lastEl = $("[data-last]");
    const pickerEl = $("[data-picker]"), handEl = $("[data-hand]");
    const handUnoEl = $("[data-handuno]");
    const drawBtn = $("[data-drawbtn]"), padPlayBtn = $("[data-padplay]");
    const restartBtn = $("[data-restart]"), cheatsBtn = $("[data-cheats]"), pauseBtn = $("[data-pause]");
    const toastsEl = $("[data-toasts]");
    const ov = {
        help: $('[data-ov="help"]'), cheats: $('[data-ov="cheats"]'),
        pause: $('[data-ov="pause"]'), over: $('[data-ov="over"]'),
    };
    const overTitle = $("[data-overtitle]"), overReason = $("[data-overreason]"), overBtns = $("[data-overbtns]");
    /* UI-kit aliases: legacy overlay close / cheat actions. */
    root.querySelectorAll("[data-help-close]").forEach((b) => { b.dataset.act = "closeHelp"; });
    root.querySelectorAll("[data-cheat-close]").forEach((b) => { b.dataset.act = "closeCheats"; });
    const cheatRows = Array.from(root.querySelectorAll("[data-cheat]"));
    cheatRows.forEach((b) => { b.dataset.act = "cheat"; });

    /* ---------------- identitas & kursi ---------------- */
    /* Multiplayer: kursi diacak lewat swapSeats. actor = index koneksi (host 0, guest 1). */
    const seatOf = (actor) => (online && state?.swapSeats ? 1 - actor : actor);
    const mySeat = () => (online ? seatOf(playerIndex) : 0);
    const topCard = () => state.discard[state.discard.length - 1];

    function connNames() {
        const p = roomData && roomData.players;
        const pick = (v) => (typeof v === "string" ? v : (v && (v.name || v.displayName || v.playerName)) || "");
        let host = pick(Array.isArray(p) ? p[0] : p && p.host) || (roomData && roomData.hostName) || "";
        let guest = pick(Array.isArray(p) ? p[1] : p && p.guest) || (roomData && roomData.guestName) || "";
        if (room?.isHost && playerName) host = playerName;
        return [host || "Player 1", guest || "Player 2"];
    }
    function refreshNames() {
        const names = connNames();
        let changed = false;
        for (let conn = 0; conn < 2; conn++) {
            const s = state.swapSeats ? 1 - conn : conn;
            if (state.players[s].name !== names[conn]) { state.players[s].name = names[conn]; changed = true; }
        }
        return changed;
    }

    /* ---------------- toast ---------------- */
    function toast(msg, kind) {
        const el = document.createElement("div");
        el.className = "uno-toast" + (kind ? " " + kind : "");
        el.textContent = msg;
        toastsEl.appendChild(el);
        while (toastsEl.children.length > 4) toastsEl.firstChild.remove();
        const id = setTimeout(() => { toastTimers.delete(id); el.remove(); }, 2250);
        toastTimers.add(id);
    }

    /* ---------------- mesin permainan (semua mutasi state di sini) ---------------- */
    function advanceSeat(seat, steps) {
        for (let k = 0; k < steps; k++) seat = (seat + state.dir + state.nPlayers) % state.nPlayers;
        return seat;
    }
    function refillDeck() {
        if (state.discard.length <= 1) return;
        const top = state.discard.pop();
        state.deck = shuffle(state.discard);
        state.discard = [top];
    }
    function drawCards(seat, n) {
        const p = state.players[seat], got = [];
        for (let k = 0; k < n; k++) {
            if (!state.deck.length) refillDeck();
            if (!state.deck.length) break;
            const c = state.deck.pop();
            p.hand.push(c);
            p.calledUno = p.hand.length === 1;
            got.push(c);
        }
        return got;
    }
    function checkStalemate() {
        if (state.phase === "over") return;
        if (state.deck.length || state.discard.length > 1) return;
        const t = topCard();
        if (state.players.some((p) => p.hand.some((c) => canPlay(c, t, state.currentColor)))) return;
        let w = 0;
        for (let i = 1; i < state.nPlayers; i++) if (state.players[i].hand.length < state.players[w].hand.length) w = i;
        state.phase = "over"; state.winner = w; state.winReason = "stalemate";
        state.lastAction = "The piles ran dry — fewest cards wins";
    }
    function doPlay(seat, idx, color) {
        const p = state.players[seat];
        const card = p.hand.splice(idx, 1)[0];
        state.discard.push(card);
        state.currentColor = isWildK(card) ? color || "red" : card.color;
        let msg = p.name + " played " + cardLabel(card);
        if (isWildK(card)) msg += " → " + cap(state.currentColor);
        p.calledUno = p.hand.length === 1; /* UNO otomatis — tanpa penalti */
        if (!p.hand.length) {
            state.phase = "over"; state.winner = seat; state.winReason = "shed";
            state.lastAction = msg + " — round over";
            return;
        }
        let skip = 0;
        const vi = advanceSeat(seat, 1);
        const victim = state.players[vi];
        if (card.kind === "skip") { skip = 1; msg += " · " + victim.name + " skipped"; }
        else if (card.kind === "rev") { state.dir *= -1; if (state.nPlayers === 2) skip = 1; msg += " · direction reversed"; }
        else if (card.kind === "draw2") { drawCards(vi, 2); skip = 1; msg += " · " + victim.name + " +2 & skipped"; }
        else if (card.kind === "wild4") { drawCards(vi, 4); skip = 1; msg += " · " + victim.name + " +4 & skipped"; }
        if (p.hand.length === 1) msg += " · UNO!";
        state.turn = advanceSeat(seat, 1 + skip);
        state.lastAction = msg;
        checkStalemate();
    }
    function doDraw(seat) {
        const p = state.players[seat];
        const got = drawCards(seat, 1);
        if (!got.length) {
            state.lastAction = p.name + " could not draw — turn passes";
            state.turn = advanceSeat(seat, 1);
            checkStalemate();
            return;
        }
        const c = got[0];
        if (canPlay(c, topCard(), state.currentColor)) {
            /* Disederhanakan: kartu hasil draw langsung auto-play kalau cocok */
            const idx = p.hand.length - 1;
            const color = isWildK(c) ? aiColorChoice(p.hand.slice(0, idx)) : null;
            doPlay(seat, idx, color);
            state.lastAction = p.name + " drew & auto-played " + cardLabel(c) +
                (isWildK(c) ? " → " + cap(state.currentColor) : "") +
                (state.phase === "over" ? " — round over" : "");
        } else {
            state.lastAction = p.name + " drew a card — turn passes";
            state.turn = advanceSeat(seat, 1);
            checkStalemate();
        }
    }
    function applyCheat(kind) {
        const me = state.players[0];
        if (kind === "reveal") { state.cheats.reveal = !state.cheats.reveal; state.lastAction = "Cheat: reveal " + (state.cheats.reveal ? "ON" : "OFF"); }
        else if (kind === "free") { state.cheats.freePlay = !state.cheats.freePlay; state.lastAction = "Cheat: free play " + (state.cheats.freePlay ? "ON" : "OFF"); }
        else if (kind === "wild") { me.hand.push({ color: "wild", kind: "wild" }); me.calledUno = false; state.lastAction = "Cheat: a Wild appears in your hand"; }
        else if (kind === "trim") {
            const burn = Math.min(3, me.hand.length - 1);
            if (burn > 0) me.hand.splice(0, burn);
            me.calledUno = me.hand.length === 1;
            state.lastAction = "Cheat: burned " + burn + " card" + (burn === 1 ? "" : "s");
        }
        else if (kind === "tax") { for (let s = 1; s < state.nPlayers; s++) drawCards(s, 2); state.lastAction = "Cheat: every bot draws 2"; }
        else if (kind === "win") { me.hand = []; state.phase = "over"; state.winner = 0; state.winReason = "cheat"; state.lastAction = "Cheat: instant win"; }
        else return;
        state.cheated = true;
    }

    /* ---------------- ronde baru ---------------- */
    function newGame(level, seedOverride, opts = {}) {
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        paused = false; pauseStart = 0; botRemain = null;
        const cfg = online ? getLevelConfig(1, true) : getLevelConfig(level, false);
        if (online) {
            cfg.seed = seedOverride == null ? newSeed() : seedOverride;
            cfg.name = "Room Match";
            cfg.objective = "Win the room match.";
        } else if (seedOverride != null) {
            // Explicit seed override (used for endless retry stability / special cases).
            cfg.seed = seedOverride;
        }
        const nPlayers = online ? 2 : Math.max(2, Math.min(4, cfg.players || 4));
        const deal = generateDeal(cfg.seed, nPlayers);
        const swap = online ? Math.random() < 0.5 : false; /* posisi pemain multiplayer diacak */
        const names = online ? connNames() : ["You", "Ada", "Ben", "Cleo"];
        const players = [];
        for (let s = 0; s < nPlayers; s++) {
            const conn = online ? (swap ? 1 - s : s) : s;
            players.push({
                name: online ? names[conn] || "Player " + (conn + 1) : names[s] || "Bot " + s,
                ai: !online && s > 0,
                hand: deal.hands[s],
                calledUno: false,
            });
        }
        state = {
            roundId: state ? state.roundId + 1 : 1,
            level: online ? 1 : (cfg.id || level),
            seed: cfg.seed,
            nPlayers,
            players,
            deck: deal.deck,
            discard: [deal.first],
            turn: deal.starter,
            dir: 1,
            currentColor: deal.first.color,
            phase: "play",
            winner: null,
            winReason: null,
            swapSeats: swap,
            cheated: false,
            cheats: { reveal: false, freePlay: false },
            lastAction: (online ? "Room match" : (cfg.name || ("Level " + (cfg.id || level)))) + " — " + players[deal.starter].name + " goes first 🎲",
            skill: Math.max(0, Math.min(2, cfg.skill == null ? 1 : cfg.skill)),
            levelName: cfg.name || ("Level " + level),
            objective: cfg.objective || "Win the round.",
            endless: !!cfg.endless,
        };
        sel = 0; picker = null; scrollSelFlag = false; lastTopSig = "";
        const lvlLabel = online ? "Room match" : (state.endless ? "Endless " + state.level : "Level " + state.level);
        toast(lvlLabel + " · " + (deal.starter === mySeat() ? "you start!" : players[deal.starter].name + " starts"), "good");
        if (online) toast("Random seats: you are Player " + (mySeat() + 1));
    }

    /* ---------------- best level (hanya vs bot, tanpa cheat) ---------------- */
    function noteResult() {
        if (!state || online || state.phase !== "over" || notedRound === state.roundId) return;
        notedRound = state.roundId;
        if (state.winner === 0 && !state.cheated && state.winReason !== "cheat") {
            const nextUnlock = Math.max(campaignProgress.unlocked, state.level + 1);
            const nextBest = Math.max(campaignProgress.bestLevel, state.level);
            if (nextUnlock !== campaignProgress.unlocked || nextBest !== campaignProgress.bestLevel) {
                campaignProgress = { schemaVersion: 1, unlocked: nextUnlock, bestLevel: nextBest };
                saveCampaignProgress(campaignProgress);
            }
            if (state.level > best) {
                best = state.level;
                toast("🏆 New best: Level " + best, "good");
            }
            if (state.level === CAMPAIGN_LEVELS) {
                toast("Campaign clear! Endless 101+ unlocked.", "good");
            }
        }
    }

    /* ---------------- publish & bot ---------------- */
    function publish() {
        noteResult();
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        scheduleBot();
    }
    /* Pause: hentikan bot & timer, lalu geser penanda waktu saat resume
       supaya sisa jeda tidak loncat (Date.now()/performance.now() anchor). */
    const clock = () => (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now());
    const nowMs = () => clock() - pauseOffset;
    const botBlocked = () => paused || helpOpen || cheatsOpen;
    function scheduleBot(wait) {
        if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        if (destroyed || botBlocked() || online || !state || state.phase !== "play") return;
        if (!state.players[state.turn].ai) return;
        const ms = wait == null ? 750 + Math.random() * 550 : wait;
        botDueAt = nowMs() + ms;
        botTimer = setTimeout(() => { botTimer = null; if (destroyed || botBlocked()) return; botMove(); }, ms);
    }
    function togglePause(on) {
        if (online || !state) return;
        const next = typeof on === "boolean" ? on : !paused;
        if (next === paused) return;
        paused = next;
        if (paused) {
            pauseStart = clock();
            botRemain = botTimer ? Math.max(0, botDueAt - nowMs()) : botRemain;
            if (botTimer) { clearTimeout(botTimer); botTimer = null; }
        } else {
            if (pauseStart) pauseOffset += clock() - pauseStart;
            pauseStart = 0;
            const remain = botRemain; botRemain = null;
            if (botBlocked()) botRemain = remain;
            else scheduleBot(remain == null ? undefined : remain);
        }
        render();
    }
    function botMove() {
        if (destroyed || botBlocked() || !state || state.phase !== "play") return;
        const seat = state.turn, p = state.players[seat];
        if (!p.ai) return;
        let oppMin = 99;
        for (let i = 0; i < state.nPlayers; i++) if (i !== seat) oppMin = Math.min(oppMin, state.players[i].hand.length);
        const idx = aiPick(p.hand, topCard(), state.currentColor, oppMin, state.skill == null ? 1 : state.skill);
        if (idx >= 0) {
            const c = p.hand[idx];
            const color = isWildK(c) ? aiColorChoice(p.hand.filter((_, k) => k !== idx)) : null;
            doPlay(seat, idx, color);
        } else doDraw(seat);
        publish();
    }

    /* ---------------- aksi (host-authoritative) ---------------- */
    function applyAction(action, actor) {
        if (destroyed || !state || !action || typeof action !== "object") return;
        const seat = seatOf(actor);
        const type = action.type;
        if (paused && type !== "restart") return;
        if (type === "restart") {
            helpOpen = false; cheatsOpen = false;
            if (online) newGame(1, newSeed());          /* rematch: seed & kursi baru */
            else newGame(state.level, state.seed);      /* retry: deal SAMA (solvable) */
            publish(); return;
        }
        if (type === "nextLevel") {
            if (!online && state.phase === "over" && state.winner === 0) { newGame(state.level + 1); publish(); }
            return;
        }
        if (type === "cheat") {
            if (online || seat !== 0) return;
            applyCheat(String(action.cheat || ""));
            publish(); return;
        }
        if (state.phase !== "play" || state.turn !== seat) return;
        if (type === "play") {
            const i = Number(action.index);
            if (!Number.isInteger(i) || i < 0) return;
            const p = state.players[seat], c = p.hand[i];
            if (!c) return;
            const free = !online && state.cheats.freePlay && seat === 0;
            if (!free && !canPlay(c, topCard(), state.currentColor)) return;
            let color = null;
            if (isWildK(c)) color = COLORS.includes(action.color) ? action.color : aiColorChoice(p.hand.filter((_, k) => k !== i));
            doPlay(seat, i, color);
            publish(); return;
        }
        if (type === "draw") { doDraw(seat); publish(); return; }
    }
    function submitAction(action) {
        if (online && !room.isHost) {
            room.sendAction(action).catch(console.warn);
            render(); /* tutup picker / update UI lokal sambil menunggu state host */
            return;
        }
        applyAction(action, playerIndex);
    }

    /* ---------------- interaksi lokal ---------------- */
    function tryPlay(i) {
        if (!state || helpOpen || cheatsOpen || paused || picker || state.phase === "over") return;
        const my = mySeat();
        if (state.turn !== my) { toast("Wait — " + state.players[state.turn].name + " is playing", "warn"); return; }
        const me = state.players[my], c = me.hand[i];
        if (!c) return;
        sel = i;
        const free = !online && state.cheats.freePlay;
        if (!free && !canPlay(c, topCard(), state.currentColor)) {
            toast("Doesn't match — play a glowing card or draw", "warn");
            render(); return;
        }
        if (isWildK(c)) { picker = { index: i }; render(); return; }
        submitAction({ type: "play", index: i });
    }
    function tryDraw() {
        if (!state || helpOpen || cheatsOpen || paused || state.phase === "over") return;
        if (state.turn !== mySeat()) { toast("Not your turn yet", "warn"); return; }
        picker = null;
        submitAction({ type: "draw" });
    }
    function moveSel(d) {
        if (!state || helpOpen || cheatsOpen || paused) return;
        const n = state.players[mySeat()].hand.length;
        if (!n) return;
        sel = (sel + d + n) % n;
        scrollSelFlag = true;
        render();
    }
    function confirmColor(col) {
        if (!picker || paused) return;
        const i = picker.index;
        picker = null;
        submitAction({ type: "play", index: i, color: col });
    }

    /* ---------------- render ---------------- */
    function render() {
        if (destroyed) return;
        if (!state) {
            statusEl.textContent = "Waiting for host to deal…";
            dotEl.style.background = "#94a3b8";
            hud.level.textContent = "—"; hud.skill.textContent = "";
            hud.best.textContent = "—"; hud.bestChip.hidden = true;
            hud.hand.textContent = "0"; hud.deck.textContent = "0";
            hud.room.hidden = !online; hud.seat.textContent = String(playerIndex + 1);
            hud.cheated.hidden = true;
            oppsEl.innerHTML = ""; handEl.innerHTML = ""; discardEl.innerHTML = "";
            drawBtn.disabled = true; padPlayBtn.disabled = true;
            syncUI();
            return;
        }
        const my = mySeat(), me = state.players[my];
        const myTurn = state.phase === "play" && state.turn === my;
        const free = !online && state.cheats.freePlay;
        const t = topCard();

        /* picker hanya valid saat giliranmu & kartunya masih wild di tangan */
        if (picker && (!myTurn || !me.hand[picker.index] || !isWildK(me.hand[picker.index]))) picker = null;
        pickerEl.hidden = !picker;
        sel = Math.max(0, Math.min(sel, me.hand.length - 1));

        /* HUD chips + status */
        hud.level.textContent = online ? String(state.level) : (state.endless ? String(state.level) : state.level + "/" + CAMPAIGN_LEVELS);
        hud.skill.textContent = online ? "" : (SKILL_LABEL[state.skill == null ? 1 : state.skill] + " bots");
        hud.best.textContent = best ? String(best) : "—";
        hud.bestChip.hidden = online;
        hud.hand.textContent = String(me.hand.length);
        hud.deck.textContent = String(state.deck.length);
        hud.room.hidden = !online; hud.seat.textContent = String(my + 1);
        hud.cheated.hidden = !state.cheated;
        const anyPlayable = me.hand.some((c) => free || canPlay(c, t, state.currentColor));
        if (state.phase === "over") {
            statusEl.textContent = state.winner === my ? "You win!" : state.players[state.winner].name + " wins";
            dotEl.style.background = "#64748b";
        } else if (myTurn) {
            statusEl.textContent = anyPlayable ? "Your turn — tap a glowing card" : "No match — tap the deck to draw";
            dotEl.style.background = "#22c55e";
        } else {
            statusEl.textContent = state.players[state.turn].name + " is thinking…";
            dotEl.style.background = "#f59e0b";
        }

        /* meja */
        deckCountEl.textContent = String(state.deck.length);
        deckBtn.classList.toggle("ready", myTurn);
        deckBtn.classList.toggle("hint", myTurn && !anyPlayable);
        deckBtn.setAttribute("aria-disabled", myTurn ? "false" : "true");
        dirEl.innerHTML = state.dir === 1 ? "<b>↻</b><small>Clockwise</small>" : "<b>↺</b><small>Reversed</small>";
        colorDotEl.style.background = CARD_HEX[state.currentColor] || "#94a3b8";
        colorNameEl.textContent = cap(state.currentColor || "—");
        lastEl.textContent = state.lastAction || "";
        const sig = state.discard.length + ":" + cardLabel(t) + ":" + state.currentColor;
        discardEl.innerHTML = cardSvg(t);
        if (sig !== lastTopSig) {
            discardEl.classList.remove("pop"); void discardEl.offsetWidth; discardEl.classList.add("pop");
            lastTopSig = sig;
        }

        /* lawan */
        const reveal = !online && state.cheats.reveal;
        let oh = "";
        for (let k = 1; k < state.nPlayers; k++) {
            const s = (my + k) % state.nPlayers, p = state.players[s];
            const cur = state.turn === s && state.phase === "play";
            const shown = Math.min(p.hand.length, 8);
            let cards = "";
            for (let b = 0; b < shown; b++) cards += reveal ? '<span class="uno-mini">' + cardSvg(p.hand[b]) + "</span>" : '<i class="uno-back"></i>';
            if (p.hand.length > 8) cards += '<span class="uno-more">+' + (p.hand.length - 8) + "</span>";
            oh += '<div class="uno-opp' + (cur ? " cur" : "") + '"><div class="uno-opphead"><b>' + esc(p.name) + '</b><span class="uno-count">' + p.hand.length + "</span>" + (p.hand.length === 1 ? '<span class="uno-badge">UNO</span>' : "") + '</div><div class="uno-backs">' + cards + "</div></div>";
        }
        oppsEl.innerHTML = oh;

        /* tangan (scroll dipertahankan antar-render) */
        handUnoEl.hidden = me.hand.length !== 1;
        const prevScroll = handEl.scrollLeft;
        handEl.innerHTML = me.hand.map((c, i) => {
            const ok = myTurn && (free || canPlay(c, t, state.currentColor));
            const cls = "uno-card" + (ok ? " hot" : myTurn ? " off" : " idle") + (i === sel && myTurn ? " sel" : "");
            return '<button type="button" class="' + cls + '" data-i="' + i + '" aria-label="' + esc(cardLabel(c)) + (ok ? " (playable)" : "") + '">' + cardSvg(c) + "</button>";
        }).join("");
        handEl.scrollLeft = prevScroll;
        if (scrollSelFlag) {
            const el = handEl.querySelector(".sel");
            if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
            scrollSelFlag = false;
        }

        /* kontrol HUD — update label span, jangan textContent tombol (icon!) */
        const blocked = helpOpen || cheatsOpen || paused;
        drawBtn.disabled = !myTurn || blocked;
        padPlayBtn.disabled = !myTurn || blocked || !(free || canPlay(me.hand[sel], t, state.currentColor));
        const restartLabel = restartBtn.querySelector(".gui-btn-label");
        if (restartLabel) restartLabel.textContent = online ? "Rematch" : "Restart";
        restartBtn.setAttribute("aria-label", online ? "Rematch" : "Restart");
        cheatsBtn.hidden = online;
        pauseBtn.disabled = online;

        /* overlay: help > cheats > pause > result */
        if (cheatsOpen && !online) renderCheats();
        renderOver();
        syncUI();
    }

    /* Overlays saling menekan. Label tombol di-update lewat span agar ikon utuh. */
    function syncUI() {
        const resultOpen = Boolean(state && state.phase === "over");
        ov.help.hidden = !helpOpen;
        ov.cheats.hidden = !cheatsOpen || helpOpen || online;
        ov.pause.hidden = !paused || helpOpen || cheatsOpen;
        ov.over.hidden = !resultOpen || helpOpen || cheatsOpen || paused;
        if (pauseBtn) {
            const label = pauseBtn.querySelector(".gui-btn-label");
            if (label) label.textContent = paused ? "Resume" : "Pause";
            pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
            pauseBtn.title = (paused ? "Resume" : "Pause") + " (P)";
        }
        const cbtn = root.querySelector("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatsOpen || Boolean(state && !online && (state.cheats?.reveal || state.cheats?.freePlay)));
    }

    function toggleHelp(on) {
        const next = typeof on === "boolean" ? on : !helpOpen;
        if (next === helpOpen) return;
        const wasBlocked = botBlocked();
        helpOpen = next;
        if (helpOpen) cheatsOpen = false;
        const nowBlocked = botBlocked();
        if (wasBlocked !== nowBlocked) {
            if (nowBlocked) {
                botRemain = botTimer ? Math.max(0, botDueAt - nowMs()) : botRemain;
                if (botTimer) { clearTimeout(botTimer); botTimer = null; }
            } else {
                const r = botRemain; botRemain = null;
                scheduleBot(r == null ? undefined : r);
            }
        }
        render();
    }
    function toggleCheats(on) {
        if (online || helpOpen) return;
        const next = typeof on === "boolean" ? on : !cheatsOpen;
        if (next === cheatsOpen) return;
        const wasBlocked = botBlocked();
        cheatsOpen = next;
        const nowBlocked = botBlocked();
        if (wasBlocked !== nowBlocked) {
            if (nowBlocked) {
                botRemain = botTimer ? Math.max(0, botDueAt - nowMs()) : botRemain;
                if (botTimer) { clearTimeout(botTimer); botTimer = null; }
            } else {
                const r = botRemain; botRemain = null;
                scheduleBot(r == null ? undefined : r);
            }
        }
        render();
    }

    function renderCheats() {
        const c = state.cheats, dis = state.phase === "over";
        const toggles = { reveal: c.reveal, free: c.freePlay };
        cheatRows.forEach((row) => {
            const k = row.dataset.cheat;
            if (Object.prototype.hasOwnProperty.call(toggles, k)) {
                const on = !!toggles[k];
                row.classList.toggle("on", on);
                const em = row.querySelector("em");
                if (em) em.textContent = on ? "ON" : "OFF";
            }
            if (dis && !Object.prototype.hasOwnProperty.call(toggles, k)) row.disabled = true;
        });
    }

    function renderOver() {
        if (!state || state.phase !== "over") return;
        const my = mySeat(), win = state.winner === my;
        const clearedCampaign = win && !online && state.level === CAMPAIGN_LEVELS;
        const endless = !online && state.level > CAMPAIGN_LEVELS;
        overTitle.textContent = win ? "You win!" : state.players[state.winner].name + " wins";
        let reason;
        if (state.winReason === "stalemate") reason = "The piles ran dry — fewest cards takes the round.";
        else if (state.winReason === "cheat") reason = "Instant-win cheat was used.";
        else if (win) reason = "You shed every card first.";
        else reason = "They shed every card first. You still hold " + state.players[my].hand.length + " card" + (state.players[my].hand.length === 1 ? "" : "s") + ".";
        if (!online) {
            const lvlTag = endless ? ("Endless " + state.level) : ("Level " + state.level + " / " + CAMPAIGN_LEVELS);
            reason = lvlTag + " · " + reason;
            if (clearedCampaign) reason += " Campaign 100 levels cleared! Endless 101+ is now open.";
        }
        if (!online && state.cheated) reason += " Cheats were used — best level not recorded.";
        overReason.textContent = reason;
        const nextLabel = clearedCampaign ? "Start Endless 101" : (endless ? "Next Endless" : "Next level");
        const retryHint = "Same scenario = same deal. You can beat it!";
        overBtns.innerHTML = online
            ? '<button type="button" class="gui-btn gui-primary" data-act="restart">Rematch</button>'
            : win
                ? '<button type="button" class="gui-btn gui-primary" data-act="nextLevel">' + nextLabel + '</button><button type="button" class="gui-btn" data-act="restart">Replay level</button>'
                : '<button type="button" class="gui-btn gui-primary" data-act="restart">Retry same deal</button><span class="uno-ovhint">' + retryHint + '</span>';
    }

    /* ---------------- events: klik / keyboard / wheel ---------------- */
    function handleClick(e) {
        if (e.target.closest("[data-exit]")) { onExit(); return; }
        if (e.target.closest("[data-help]")) { toggleHelp(); return; }
        if (e.target.closest("[data-cheats]")) {
            toggleCheats();
            return;
        }
        if (e.target.closest("[data-pause]")) { togglePause(); return; }
        if (e.target.closest("[data-restart]")) { submitAction({ type: "restart" }); return; }
        if (e.target.closest("[data-resume]")) { togglePause(false); return; }
        const btn = e.target.closest("[data-act]");
        if (btn) {
            const a = btn.dataset.act;
            if (a === "draw") tryDraw();
            else if (a === "selPrev") moveSel(-1);
            else if (a === "selNext") moveSel(1);
            else if (a === "playSel") tryPlay(sel);
            else if (a === "help") { toggleHelp(); picker = null; }
            else if (a === "cheats") { if (!online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); } }
            else if (a === "closeHelp") toggleHelp(false);
            else if (a === "closeCheats") { toggleCheats(false); }
            else if (a === "restart") submitAction({ type: "restart" });
            else if (a === "nextLevel") submitAction({ type: "nextLevel" });
            else if (a === "cancelColor") { picker = null; render(); }
            else if (a === "color") confirmColor(btn.dataset.color);
            else if (a === "cheat") submitAction({ type: "cheat", cheat: btn.dataset.cheat });
            return;
        }
        if (e.target === ov.help) { toggleHelp(false); return; }
        if (e.target === ov.cheats) { toggleCheats(false); return; }
        if (e.target === ov.pause) { togglePause(false); return; }
        const cardBtn = e.target.closest(".uno-card");
        if (cardBtn && cardBtn.dataset.i != null) tryPlay(+cardBtn.dataset.i);
    }

    function onKey(e) {
        if (destroyed || e.altKey || e.ctrlKey || e.metaKey) return;
        const tag = (e.target && e.target.tagName) || "";
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable)) return;
        const k = e.key, lk = (k || "").toLowerCase(), code = e.code || "";
        /* Prioritas: help → cheats → pause → Escape → aksi game */
        if (code === "KeyH" || lk === "h" || k === "?") {
            if (!e.repeat) toggleHelp();
            e.preventDefault(); return;
        }
        if (code === "KeyC" || lk === "c") {
            if (!e.repeat && !online && !helpOpen) { cheatsOpen = !cheatsOpen; render(); }
            e.preventDefault(); return;
        }
        if (code === "KeyP" || lk === "p") {
            if (!e.repeat && !helpOpen && !cheatsOpen) togglePause();
            e.preventDefault(); return;
        }
        if (k === "Escape") {
            if (picker) { picker = null; render(); }
            else if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) { toggleCheats(false); }
            else if (paused) togglePause(false);
            e.preventDefault(); return;
        }
        if ((code === "KeyR" || lk === "r") && !e.repeat) {
            if (!helpOpen && !cheatsOpen) submitAction({ type: "restart" });
            e.preventDefault(); return;
        }
        /* Enter/Space pada tombol yang sedang fokus = klik normal (aksesibilitas) */
        if ((k === "Enter" || k === " ") && e.target.closest && e.target.closest("button")) return;
        if (helpOpen || cheatsOpen || paused) { e.preventDefault(); return; }
        if (picker) {
            const map = { 1: "red", 2: "yellow", 3: "green", 4: "blue" };
            if (map[k]) { confirmColor(map[k]); e.preventDefault(); }
            return;
        }
        if (k === "ArrowLeft") { moveSel(-1); e.preventDefault(); }
        else if (k === "ArrowRight") { moveSel(1); e.preventDefault(); }
        else if (k === "Enter" || k === " ") { tryPlay(sel); e.preventDefault(); }
        else if (lk === "d") { tryDraw(); e.preventDefault(); }
    }

    function handleWheel(e) {
        const h = e.target.closest && e.target.closest(".uno-hand");
        if (!h) return;
        e.preventDefault();
        h.scrollLeft += e.deltaY + e.deltaX;
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("wheel", handleWheel, { passive: false });
    document.addEventListener("keydown", onKey);

    /* ---------------- wiring room / mode AI ---------------- */
    const sub = (fn) => { try { const off = fn(); if (typeof off === "function") offs.push(off); } catch (err) { console.warn(err); } };

    if (online) {
        sub(() => room.onRoom((nextRoom) => {
            roomData = nextRoom || roomData;
            if (room.isHost && state) { if (refreshNames()) publish(); else render(); }
            else render();
        }));
        if (room.isHost) {
            newGame(1, newSeed());
            publish();
            sub(() => room.onAction((action) => applyAction(action, 1)));
        } else {
            render(); /* menunggu state pertama dari host */
            sub(() => room.onState((nextState) => { if (!nextState) return; state = nextState; render(); }));
        }
    } else {
        newGame(Math.max(1, campaignProgress.unlocked || 1));
        publish();
    }

    return {
        destroy() {
            removeGameStyle(META.id);
            destroyed = true;
            if (botTimer) clearTimeout(botTimer);
            for (const id of toastTimers) clearTimeout(id);
            toastTimers.clear();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("wheel", handleWheel);
            document.removeEventListener("keydown", onKey);
            for (const off of offs) { try { off(); } catch (_) { } }
            offs.length = 0;
            state = null;
            root.replaceChildren();
        },
    };
}