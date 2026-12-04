/* ==== GAME: poker.js ==== */
/*
 * Texas Hold'em — template-compatible module (export META + mount).
 * Converted from the old MGP_REGISTER format.
 *
 * Features:
 *  - Minimalist UI: rivals on top, shared table in the middle, YOUR hand + big
 *    action buttons at the bottom (mouse, touch and keyboard all work).
 *  - Simplified betting: Fold / Check-Call / Raise (slider + presets) / All-in,
 *    plus a live "coach" hint that grades your hand and suggests an action.
 *  - How-to-play overlay (button or key H) with rules, rankings and controls.
 *  - Random level generator that is ALWAYS winnable: your stack is >= 50 big
 *    blinds and never smaller than any rival stack; blinds/rivals/styles random.
 *  - Cheat overlay (offline only): x-ray, rig a royal flush, timid bots, turbo,
 *    +1000 chips, force bots to fold. Using cheats disables best-level record.
 *  - Random first button vs bots (coin toss each session, rotates every hand).
 *  - Online room mode: heads-up, host-authoritative state; seats are drawn at
 *    random each match and the button is random too.
 *
 * Run `node tools/build-games-manifest.mjs` after editing META.
 */

const CAMPAIGN_VERSION = 1;
const CAMPAIGN_BEST_KEY = "pokerCampaignBest_v" + CAMPAIGN_VERSION;
const LEGACY_PROGRESS_KEYS = ["pokerBestLevel"];

export const META = {
    id: "poker", // must match the file name (without .js)
    name: "Poker",
    category: "cards",
    catLabel: "Cards",
    desc: "Texas Hold'em campaign. Clear 100 curated table scenarios, then endless.",
    art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="8" width="17" height="24" rx="3" transform="rotate(-8 15 20)"/><rect x="21" y="6" width="17" height="24" rx="3" transform="rotate(8 29 18)"/><circle cx="16" cy="37" r="8" stroke-dasharray="4 3"/><circle cx="33" cy="38" r="8" stroke-dasharray="4 3"/></svg>',
    bg: ["#fde68a", "#f59e0b"],
    bestKey: CAMPAIGN_BEST_KEY,
};

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- poker (.pk-) ---- */
.game-app[data-pk] .pk-board[data-board]{
  position:relative;display:flex;flex-direction:column;gap:10px;
  padding:56px 12px 12px;min-height:420px;overflow:hidden;
}
.game-app[data-pk] .pk-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.game-app[data-pk] .gui-board-top{z-index:3}
.game-app[data-pk] .gui-ov{z-index:4}

/* rivals */
.pk-opps{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;width:100%}
.pk-seat{
  flex:1 1 160px;max-width:240px;min-width:0;
  display:flex;flex-direction:column;align-items:center;gap:6px;
  padding:10px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);color:var(--gui-ink);
  transition:opacity .2s,border-color .2s,box-shadow .2s;
}
.pk-seat.folded{opacity:.5}
.pk-seat.out{opacity:.35;filter:grayscale(.7)}
.pk-seat.acting{border-color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.pk-sname{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;min-width:0}
.pk-sname>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pk-dot{width:10px;height:10px;border-radius:50%;flex:none}
.pk-dbtn{
  display:inline-flex;align-items:center;justify-content:center;
  width:20px;height:20px;border-radius:50%;
  background:var(--gui-accent);color:var(--gui-on-primary);
  font:700 10px/1 ui-monospace,monospace;
}
.pk-cards{display:flex;gap:6px;align-items:center;justify-content:center;min-height:72px}
.pk-schips{font-size:11px;color:var(--gui-muted);font-variant-numeric:tabular-nums}
.pk-schips b{color:var(--gui-ink)}
.pk-bet{min-height:30px;display:flex;align-items:center;justify-content:center}
.pk-status{min-height:16px;font-size:11px;color:var(--gui-muted);text-align:center}

/* table */
.pk-table{
  position:relative;flex:1 1 auto;min-height:180px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  padding:14px;border:1px solid var(--gui-line);border-radius:14px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--gui-green) 18%,var(--gui-surface-soft)),var(--gui-surface-soft));
}
.pk-tbar{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;flex-wrap:wrap}
.pk-stage-lab{font:700 10px/1 ui-monospace,monospace;letter-spacing:.12em;color:var(--gui-muted);text-transform:uppercase}
.pk-pot{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.pk-pot .pk-chip{width:28px;height:28px}
.pk-comm{display:flex;gap:8px;align-items:center;justify-content:center;min-height:96px;flex-wrap:wrap}
.pk-slot{width:68px;height:96px;display:flex;align-items:center;justify-content:center}
.pk-slot:empty::before{
  content:"";width:64px;height:90px;border-radius:7px;
  border:1px dashed var(--gui-line);background:color-mix(in srgb,var(--gui-surface) 40%,transparent);
}
.pk-log{
  width:min(100%,520px);max-height:84px;overflow:auto;
  font:600 11px/1.5 ui-monospace,monospace;color:var(--gui-muted);
  display:flex;flex-direction:column;gap:2px;
}
.pk-log>div{padding:1px 0}
.pk-l-win{color:var(--gui-green)}
.pk-l-bad{color:var(--gui-red)}
.pk-l-ev{color:var(--gui-accent)}

/* hand-end banner inside table */
.pk-banner{
  position:absolute;inset:0;z-index:2;
  display:grid;place-items:center;padding:12px;
  background:color-mix(in srgb,var(--gui-surface) 72%,transparent);
  border-radius:14px;
}
.pk-banner[hidden]{display:none!important}
.pk-bcard{
  display:flex;flex-direction:column;align-items:center;gap:10px;
  padding:16px 20px;border:1px solid var(--gui-line);border-radius:12px;
  background:var(--gui-surface);box-shadow:var(--gui-shadow);text-align:center;max-width:min(100%,420px);
}
.pk-btitle{font-size:16px;font-weight:800;color:var(--gui-ink)}
.pk-blines{font-size:12px;color:var(--gui-muted);line-height:1.5}
.pk-blines>div+div{margin-top:2px}

/* player */
.pk-me{
  display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:center;
  padding:12px;border:1px solid var(--gui-line);border-radius:14px;
  background:var(--gui-surface);color:var(--gui-ink);
}
.pk-me.folded{opacity:.55}
.pk-me.out{opacity:.4;filter:grayscale(.7)}
.pk-me.acting{border-color:var(--gui-accent);box-shadow:0 0 0 3px var(--gui-accent-soft)}
.pk-mecards{display:flex;gap:8px;align-items:center;justify-content:center}
.pk-meinfo{min-width:0;display:flex;flex-direction:column;gap:4px}
.pk-mchips{font-size:13px;color:var(--gui-muted);font-variant-numeric:tabular-nums}
.pk-mchips b{color:var(--gui-ink);font-size:15px}
.pk-handname{font-size:13px;font-weight:700;color:var(--gui-ink);min-height:1.2em}
.pk-hint{font-size:12px;font-weight:600;min-height:1.2em;color:var(--gui-muted)}
.pk-hint.pk-good{color:var(--gui-green)}
.pk-hint.pk-mid{color:var(--gui-amber)}
.pk-hint.pk-bad{color:var(--gui-red)}
.pk-me .pk-bet{justify-content:flex-start}

/* controls */
.pk-controls{display:flex;flex-direction:column;gap:8px;min-width:0;width:min(100%,420px)}
.pk-msg{font-size:12px;color:var(--gui-muted);text-align:center;min-height:1.2em}
.pk-raiseline{display:flex;flex-direction:column;gap:6px}
.pk-slider{width:100%;accent-color:var(--gui-accent)}
.pk-presets{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.pk-btnrow{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.pk-btn{min-height:44px;font-size:12px}
.pk-btn.pk-danger{border-color:color-mix(in srgb,var(--gui-red) 45%,var(--gui-line));color:var(--gui-red)}
.pk-btn.pk-danger:hover:not(:disabled){background:color-mix(in srgb,var(--gui-red) 10%,var(--gui-surface))}
.pk-btn.pk-accent{border-color:color-mix(in srgb,var(--gui-accent) 45%,var(--gui-line));color:var(--gui-accent)}
.pk-btn.pk-accent:hover:not(:disabled){background:var(--gui-accent-soft)}
.pk-btn.pk-ghost{background:var(--gui-surface-soft)}

/* cards & chips */
.pk-card{display:block;width:64px;height:90px;flex:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.12))}
.pk-card.pk-big{width:76px;height:107px}
.pk-chip{display:block;width:34px;height:34px;flex:none}
.pk-chip.pk-big{width:40px;height:40px}
.pk-in{animation:pkIn .22s ease-out both}
.pk-flip{animation:pkFlip .28s ease-out both}
@keyframes pkIn{from{opacity:0;transform:translateY(-10px) scale(.96)}to{opacity:1;transform:none}}
@keyframes pkFlip{from{opacity:.2;transform:rotateY(90deg)}to{opacity:1;transform:none}}

/* help ranks table */
.pk-ranks{display:grid;gap:4px;font-size:11px}
.pk-ranks>div{display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-bottom:1px solid var(--gui-line)}
.pk-ranks>div:last-child{border-bottom:0}
.pk-ranks b{color:var(--gui-ink)}
.pk-ranks span{color:var(--gui-muted);text-align:right}
.pk-ovtitle.pk-good{color:var(--gui-green)}
.pk-ovtitle.pk-bad{color:var(--gui-red)}
.pk-cheat{border-color:var(--gui-amber);color:var(--gui-amber)}
.pk-status-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);display:inline-block;flex:none}

@media (max-width:720px){
  .game-app[data-pk] .pk-board[data-board]{padding:64px 8px 8px;gap:8px;min-height:380px}
  .pk-me{grid-template-columns:1fr;justify-items:center;text-align:center;gap:10px}
  .pk-meinfo{align-items:center}
  .pk-me .pk-bet{justify-content:center}
  .pk-controls{width:100%}
  .pk-btnrow{grid-template-columns:repeat(2,1fr)}
  .pk-card{width:54px;height:76px}
  .pk-card.pk-big{width:64px;height:90px}
  .pk-slot{width:56px;height:79px}
  .pk-slot:empty::before{width:52px;height:73px}
  .pk-comm{min-height:82px;gap:6px}
  .pk-table{min-height:160px;padding:10px}
}
@media (prefers-reduced-motion:reduce){
  .pk-in,.pk-flip{animation:none}
  .pk-seat,.pk-me{transition:none}
}
`;

/* ================================================================ */
/* Pure card helpers                                                 */
/* ================================================================ */
const RNAME = {
    2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven",
    8: "Eight", 9: "Nine", 10: "Ten", 11: "Jack", 12: "Queen", 13: "King", 14: "Ace",
};
const RTXT = { 11: "J", 12: "Q", 13: "K", 14: "A" };
const SLET = ["s", "h", "d", "c"];
const plural = (r) => (r === 6 ? "Sixes" : RNAME[r] + "s");
const rankTxt = (r) => RTXT[r] || String(r);
const cardStr = (c) => rankTxt(c.r) + SLET[c.s];
const STAGE_LABEL = {
    preflop: "PRE-FLOP", flop: "FLOP", turn: "TURN", river: "RIVER", showdown: "SHOWDOWN",
};

function makeDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    return d;
}
function shuffle(a, rng) {
    rng = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

/* ================================================================ */
/* Hand evaluation (pure)                                            */
/* ================================================================ */
/* evaluate exactly 5 cards -> {rank 0-8, tb[], name} */
function eval5(cs) {
    const rs = cs.map((c) => c.r).sort((a, b) => b - a);
    const flush = cs.every((c) => c.s === cs[0].s);
    const counts = {};
    for (const r of rs) counts[r] = (counts[r] || 0) + 1;
    const groups = Object.keys(counts).map(Number)
        .sort((a, b) => counts[b] - counts[a] || b - a);
    const uniq = rs.filter((r, i) => i === 0 || rs[i - 1] !== r);
    let sh = 0;
    if (uniq.length === 5) {
        if (uniq[0] - uniq[4] === 4) sh = uniq[0];
        else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) sh = 5; /* wheel A-5 */
    }
    if (flush && sh)
        return { rank: 8, tb: [sh], name: sh === 14 ? "Royal Flush" : "Straight Flush" };
    if (groups.length === 2) {
        if (counts[groups[0]] === 4)
            return { rank: 7, tb: groups.slice(), name: "Four of a Kind: " + plural(groups[0]) };
        return { rank: 6, tb: groups.slice(), name: "Full House: " + plural(groups[0]) + " over " + plural(groups[1]) };
    }
    if (flush) return { rank: 5, tb: rs.slice(), name: "Flush, " + RNAME[rs[0]] + " high" };
    if (sh) return { rank: 4, tb: [sh], name: "Straight to the " + RNAME[sh] };
    if (groups.length === 3) {
        if (counts[groups[0]] === 3)
            return { rank: 3, tb: groups.slice(), name: "Three of a Kind: " + plural(groups[0]) };
        return { rank: 2, tb: groups.slice(), name: "Two Pair: " + plural(groups[0]) + " and " + plural(groups[1]) };
    }
    if (groups.length === 4)
        return { rank: 1, tb: groups.slice(), name: "Pair of " + plural(groups[0]) };
    return { rank: 0, tb: rs.slice(), name: RNAME[rs[0]] + " High" };
}
/* best 5-card hand from 5-7 cards (fewer -> high-card fallback) */
function evalBest(cards) {
    if (cards.length === 5) return eval5(cards);
    if (cards.length < 5) {
        const rs = cards.map((c) => c.r).sort((a, b) => b - a);
        return { rank: 0, tb: rs, name: rs.length ? RNAME[rs[0]] + " High" : "No hand" };
    }
    const n = cards.length;
    let best = null;
    for (let a = 0; a < n - 4; a++)
        for (let b = a + 1; b < n - 3; b++)
            for (let c = b + 1; c < n - 2; c++)
                for (let d = c + 1; d < n - 1; d++)
                    for (let e = d + 1; e < n; e++) {
                        const v = eval5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
                        if (!best || compareHands(v, best) > 0) best = v;
                    }
    return best;
}
/* compare two eval outputs -> -1 / 0 / 1 */
function compareHands(a, b) {
    if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
    const n = Math.max(a.tb.length, b.tb.length);
    for (let i = 0; i < n; i++) {
        const x = i < a.tb.length ? a.tb[i] : 0;
        const y = i < b.tb.length ? b.tb[i] : 0;
        if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
}

/* ================================================================ */
/* AI strength + decision (pure)                                     */
/* ================================================================ */
/* preflop: 2 hole cards -> 0..1 on the same scale as strengthOf */
function holeStrength(hole) {
    const r1 = Math.max(hole[0].r, hole[1].r);
    const r2 = Math.min(hole[0].r, hole[1].r);
    if (r1 === r2) return 0.1 + (r1 / 14) * 0.15;
    let v = ((r1 + r2) / 28) * 0.16;
    if (hole[0].s === hole[1].s) v += 0.025;
    const gap = r1 - r2;
    if (gap === 1) v += 0.02;
    else if (gap === 2) v += 0.01;
    if (r1 === 14) v += 0.02;
    if (r2 >= 12) v += 0.01;
    return Math.min(0.28, v);
}
/* 2 hole cards (preflop) or 5-7 cards (make-hand only, no draws) -> 0..1 */
function strengthOf(cards) {
    if (cards.length < 5) return holeStrength(cards);
    const e = evalBest(cards);
    return Math.min(1, (e.rank * 14 + (e.tb[0] || 0)) / 126);
}
const AI_STYLES = [
    { id: "rock", label: "Tight", bias: -0.05, aggr: 0.7 },
    { id: "station", label: "Loose", bias: 0.06, aggr: 0.6 },
    { id: "shark", label: "Balanced", bias: 0, aggr: 1 },
    { id: "maniac", label: "Aggro", bias: 0.03, aggr: 1.6 },
];
const AI_POOL = [
    { name: "Amber", color: "#db2777" },
    { name: "Cole", color: "#059669" },
    { name: "Daisy", color: "#d97706" },
    { name: "Rex", color: "#0891b2" },
    { name: "Nova", color: "#7c3aed" },
];
const STYLE_BY_ID = Object.fromEntries(AI_STYLES.map((s) => [s.id, s]));
const RIVAL = (name, color, styleId, chips) => ({ name, color, style: STYLE_BY_ID[styleId], chips });
/* 100 handcrafted campaign scenarios. Static data in-file (no external level files).
 * Shape: { id, sb, bb, playerChips, objective, rivals:[{name,color,style,chips}] }
 * Winnable/fair: playerChips >= 50*bb and >= every rival chips. */
const LEVELS = Object.freeze([
    { id: 1, sb: 10, bb: 20, playerChips: 1400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 900)] },
    { id: 2, sb: 10, bb: 20, playerChips: 1400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 1000)] },
    { id: 3, sb: 10, bb: 20, playerChips: 1500, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "station", 1100)] },
    { id: 4, sb: 10, bb: 20, playerChips: 1500, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "shark", 1200)] },
    { id: 5, sb: 15, bb: 30, playerChips: 1800, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "rock", 1500)] },
    { id: 6, sb: 15, bb: 30, playerChips: 1800, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "shark", 1600)] },
    { id: 7, sb: 15, bb: 30, playerChips: 1900, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "station", 1700)] },
    { id: 8, sb: 20, bb: 40, playerChips: 2200, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 1900)] },
    { id: 9, sb: 20, bb: 40, playerChips: 2200, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "rock", 2000)] },
    { id: 10, sb: 20, bb: 40, playerChips: 2400, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "maniac", 2100)] },
    { id: 11, sb: 20, bb: 40, playerChips: 2400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "rock", 2200)] },
    { id: 12, sb: 25, bb: 50, playerChips: 2800, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "shark", 2500)] },
    { id: 13, sb: 25, bb: 50, playerChips: 2800, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "maniac", 2600)] },
    { id: 14, sb: 25, bb: 50, playerChips: 3000, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "station", 2700)] },
    { id: 15, sb: 30, bb: 60, playerChips: 3300, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 3000)] },
    { id: 16, sb: 30, bb: 60, playerChips: 3300, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "maniac", 3100)] },
    { id: 17, sb: 30, bb: 60, playerChips: 3400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 3200)] },
    { id: 18, sb: 35, bb: 70, playerChips: 3800, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 3500)] },
    { id: 19, sb: 35, bb: 70, playerChips: 3900, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 3600)] },
    { id: 20, sb: 40, bb: 80, playerChips: 4200, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "rock", 4000)] },
    { id: 21, sb: 20, bb: 40, playerChips: 2600, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 1800), RIVAL("Cole", "#059669", "rock", 1700)] },
    { id: 22, sb: 20, bb: 40, playerChips: 2600, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 1900), RIVAL("Rex", "#0891b2", "station", 1800)] },
    { id: 23, sb: 25, bb: 50, playerChips: 3000, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "rock", 2200), RIVAL("Amber", "#db2777", "shark", 2100)] },
    { id: 24, sb: 25, bb: 50, playerChips: 3000, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "maniac", 2300), RIVAL("Daisy", "#d97706", "station", 2200)] },
    { id: 25, sb: 30, bb: 60, playerChips: 3400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "shark", 2600), RIVAL("Nova", "#7c3aed", "rock", 2500)] },
    { id: 26, sb: 30, bb: 60, playerChips: 3400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "maniac", 2700), RIVAL("Cole", "#059669", "shark", 2600)] },
    { id: 27, sb: 30, bb: 60, playerChips: 3600, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "rock", 2800), RIVAL("Rex", "#0891b2", "station", 2700)] },
    { id: 28, sb: 35, bb: 70, playerChips: 4000, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 3100), RIVAL("Amber", "#db2777", "maniac", 3000)] },
    { id: 29, sb: 35, bb: 70, playerChips: 4000, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "station", 3200), RIVAL("Daisy", "#d97706", "rock", 3100)] },
    { id: 30, sb: 40, bb: 80, playerChips: 4400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 3500), RIVAL("Nova", "#7c3aed", "shark", 3400)] },
    { id: 31, sb: 40, bb: 80, playerChips: 4400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "rock", 3600), RIVAL("Cole", "#059669", "station", 3500)] },
    { id: 32, sb: 40, bb: 80, playerChips: 4600, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 3700), RIVAL("Rex", "#0891b2", "maniac", 3600)] },
    { id: 33, sb: 45, bb: 90, playerChips: 5000, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "station", 4000), RIVAL("Amber", "#db2777", "rock", 3900)] },
    { id: 34, sb: 45, bb: 90, playerChips: 5000, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "maniac", 4100), RIVAL("Daisy", "#d97706", "shark", 4000)] },
    { id: 35, sb: 50, bb: 100, playerChips: 5400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "rock", 4400), RIVAL("Nova", "#7c3aed", "maniac", 4300)] },
    { id: 36, sb: 30, bb: 60, playerChips: 3600, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "shark", 2800), RIVAL("Cole", "#059669", "rock", 2700)] },
    { id: 37, sb: 35, bb: 70, playerChips: 4000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "maniac", 3200), RIVAL("Rex", "#0891b2", "station", 3100)] },
    { id: 38, sb: 40, bb: 80, playerChips: 4400, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 3600), RIVAL("Amber", "#db2777", "rock", 3500)] },
    { id: 39, sb: 45, bb: 90, playerChips: 4800, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "maniac", 3900), RIVAL("Daisy", "#d97706", "shark", 3800)] },
    { id: 40, sb: 50, bb: 100, playerChips: 5400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "station", 4400), RIVAL("Nova", "#7c3aed", "rock", 4300)] },
    { id: 41, sb: 50, bb: 100, playerChips: 5600, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "maniac", 4600), RIVAL("Cole", "#059669", "shark", 4500)] },
    { id: 42, sb: 55, bb: 110, playerChips: 6000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "rock", 5000), RIVAL("Rex", "#0891b2", "maniac", 4900)] },
    { id: 43, sb: 55, bb: 110, playerChips: 6200, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 5200), RIVAL("Amber", "#db2777", "station", 5100)] },
    { id: 44, sb: 60, bb: 120, playerChips: 6600, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 5600), RIVAL("Daisy", "#d97706", "maniac", 5500)] },
    { id: 45, sb: 60, bb: 120, playerChips: 6800, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "shark", 5800), RIVAL("Nova", "#7c3aed", "rock", 5700)] },
    { id: 46, sb: 65, bb: 130, playerChips: 7200, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 6200), RIVAL("Cole", "#059669", "maniac", 6100)] },
    { id: 47, sb: 65, bb: 130, playerChips: 7400, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 6400), RIVAL("Rex", "#0891b2", "rock", 6300)] },
    { id: 48, sb: 70, bb: 140, playerChips: 7800, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "maniac", 6800), RIVAL("Amber", "#db2777", "shark", 6700)] },
    { id: 49, sb: 70, bb: 140, playerChips: 8000, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "station", 7000), RIVAL("Daisy", "#d97706", "rock", 6900)] },
    { id: 50, sb: 75, bb: 150, playerChips: 8400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 7400), RIVAL("Nova", "#7c3aed", "shark", 7300)] },
    { id: 51, sb: 40, bb: 80, playerChips: 5000, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "rock", 3200), RIVAL("Cole", "#059669", "station", 3100), RIVAL("Daisy", "#d97706", "shark", 3000)] },
    { id: 52, sb: 40, bb: 80, playerChips: 5000, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 3300), RIVAL("Nova", "#7c3aed", "rock", 3200), RIVAL("Amber", "#db2777", "station", 3100)] },
    { id: 53, sb: 45, bb: 90, playerChips: 5400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "shark", 3600), RIVAL("Daisy", "#d97706", "maniac", 3500), RIVAL("Rex", "#0891b2", "rock", 3400)] },
    { id: 54, sb: 45, bb: 90, playerChips: 5600, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "station", 3800), RIVAL("Amber", "#db2777", "shark", 3700), RIVAL("Cole", "#059669", "maniac", 3600)] },
    { id: 55, sb: 50, bb: 100, playerChips: 6000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "rock", 4200), RIVAL("Rex", "#0891b2", "shark", 4100), RIVAL("Nova", "#7c3aed", "station", 4000)] },
    { id: 56, sb: 50, bb: 100, playerChips: 6200, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "maniac", 4400), RIVAL("Cole", "#059669", "rock", 4300), RIVAL("Daisy", "#d97706", "shark", 4200)] },
    { id: 57, sb: 55, bb: 110, playerChips: 6600, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "station", 4800), RIVAL("Nova", "#7c3aed", "maniac", 4700), RIVAL("Amber", "#db2777", "rock", 4600)] },
    { id: 58, sb: 55, bb: 110, playerChips: 6800, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "shark", 5000), RIVAL("Daisy", "#d97706", "station", 4900), RIVAL("Rex", "#0891b2", "maniac", 4800)] },
    { id: 59, sb: 60, bb: 120, playerChips: 7200, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "rock", 5400), RIVAL("Amber", "#db2777", "shark", 5300), RIVAL("Cole", "#059669", "station", 5200)] },
    { id: 60, sb: 60, bb: 120, playerChips: 7400, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "maniac", 5600), RIVAL("Rex", "#0891b2", "rock", 5500), RIVAL("Nova", "#7c3aed", "shark", 5400)] },
    { id: 61, sb: 65, bb: 130, playerChips: 7800, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 6000), RIVAL("Cole", "#059669", "maniac", 5900), RIVAL("Daisy", "#d97706", "rock", 5800)] },
    { id: 62, sb: 65, bb: 130, playerChips: 8000, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "shark", 6200), RIVAL("Nova", "#7c3aed", "station", 6100), RIVAL("Amber", "#db2777", "maniac", 6000)] },
    { id: 63, sb: 70, bb: 140, playerChips: 8400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 6600), RIVAL("Daisy", "#d97706", "shark", 6500), RIVAL("Rex", "#0891b2", "station", 6400)] },
    { id: 64, sb: 70, bb: 140, playerChips: 8600, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "maniac", 6800), RIVAL("Amber", "#db2777", "rock", 6700), RIVAL("Cole", "#059669", "shark", 6600)] },
    { id: 65, sb: 75, bb: 150, playerChips: 9000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "station", 7200), RIVAL("Rex", "#0891b2", "maniac", 7100), RIVAL("Nova", "#7c3aed", "rock", 7000)] },
    { id: 66, sb: 50, bb: 100, playerChips: 6400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "shark", 4600), RIVAL("Cole", "#059669", "maniac", 4500), RIVAL("Daisy", "#d97706", "rock", 4400)] },
    { id: 67, sb: 55, bb: 110, playerChips: 6800, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "station", 5000), RIVAL("Nova", "#7c3aed", "shark", 4900), RIVAL("Amber", "#db2777", "maniac", 4800)] },
    { id: 68, sb: 60, bb: 120, playerChips: 7200, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 5400), RIVAL("Daisy", "#d97706", "station", 5300), RIVAL("Rex", "#0891b2", "shark", 5200)] },
    { id: 69, sb: 60, bb: 120, playerChips: 7400, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "maniac", 5600), RIVAL("Amber", "#db2777", "rock", 5500), RIVAL("Cole", "#059669", "station", 5400)] },
    { id: 70, sb: 65, bb: 130, playerChips: 7800, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 6000), RIVAL("Rex", "#0891b2", "maniac", 5900), RIVAL("Nova", "#7c3aed", "rock", 5800)] },
    { id: 71, sb: 65, bb: 130, playerChips: 8000, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 6200), RIVAL("Cole", "#059669", "shark", 6100), RIVAL("Daisy", "#d97706", "maniac", 6000)] },
    { id: 72, sb: 70, bb: 140, playerChips: 8400, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "rock", 6600), RIVAL("Nova", "#7c3aed", "station", 6500), RIVAL("Amber", "#db2777", "shark", 6400)] },
    { id: 73, sb: 70, bb: 140, playerChips: 8600, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "maniac", 6800), RIVAL("Daisy", "#d97706", "rock", 6700), RIVAL("Rex", "#0891b2", "station", 6600)] },
    { id: 74, sb: 75, bb: 150, playerChips: 9000, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 7200), RIVAL("Amber", "#db2777", "maniac", 7100), RIVAL("Cole", "#059669", "rock", 7000)] },
    { id: 75, sb: 75, bb: 150, playerChips: 9200, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "station", 7400), RIVAL("Rex", "#0891b2", "shark", 7300), RIVAL("Nova", "#7c3aed", "maniac", 7200)] },
    { id: 76, sb: 80, bb: 160, playerChips: 9600, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "rock", 7800), RIVAL("Cole", "#059669", "station", 7700), RIVAL("Daisy", "#d97706", "shark", 7600)] },
    { id: 77, sb: 80, bb: 160, playerChips: 9800, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 8000), RIVAL("Nova", "#7c3aed", "rock", 7900), RIVAL("Amber", "#db2777", "station", 7800)] },
    { id: 78, sb: 80, bb: 160, playerChips: 10000, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "shark", 8200), RIVAL("Daisy", "#d97706", "maniac", 8100), RIVAL("Rex", "#0891b2", "rock", 8000)] },
    { id: 79, sb: 85, bb: 170, playerChips: 10400, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "station", 8600), RIVAL("Amber", "#db2777", "shark", 8500), RIVAL("Cole", "#059669", "maniac", 8400)] },
    { id: 80, sb: 85, bb: 170, playerChips: 10600, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "rock", 8800), RIVAL("Rex", "#0891b2", "station", 8700), RIVAL("Nova", "#7c3aed", "shark", 8600)] },
    { id: 81, sb: 90, bb: 180, playerChips: 11000, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "maniac", 9200), RIVAL("Cole", "#059669", "rock", 9100), RIVAL("Daisy", "#d97706", "station", 9000)] },
    { id: 82, sb: 90, bb: 180, playerChips: 11200, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "shark", 9400), RIVAL("Nova", "#7c3aed", "maniac", 9300), RIVAL("Amber", "#db2777", "rock", 9200)] },
    { id: 83, sb: 90, bb: 180, playerChips: 11400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "station", 9600), RIVAL("Daisy", "#d97706", "shark", 9500), RIVAL("Rex", "#0891b2", "maniac", 9400)] },
    { id: 84, sb: 95, bb: 190, playerChips: 11800, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "rock", 10000), RIVAL("Amber", "#db2777", "station", 9900), RIVAL("Cole", "#059669", "shark", 9800)] },
    { id: 85, sb: 95, bb: 190, playerChips: 12000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "maniac", 10200), RIVAL("Rex", "#0891b2", "rock", 10100), RIVAL("Nova", "#7c3aed", "station", 10000)] },
    { id: 86, sb: 100, bb: 200, playerChips: 12400, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "shark", 10600), RIVAL("Cole", "#059669", "maniac", 10500), RIVAL("Daisy", "#d97706", "rock", 10400)] },
    { id: 87, sb: 100, bb: 200, playerChips: 12600, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "station", 10800), RIVAL("Nova", "#7c3aed", "shark", 10700), RIVAL("Amber", "#db2777", "maniac", 10600)] },
    { id: 88, sb: 100, bb: 200, playerChips: 12800, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "rock", 11000), RIVAL("Daisy", "#d97706", "station", 10900), RIVAL("Rex", "#0891b2", "shark", 10800)] },
    { id: 89, sb: 105, bb: 210, playerChips: 13200, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "maniac", 11400), RIVAL("Amber", "#db2777", "rock", 11300), RIVAL("Cole", "#059669", "station", 11200)] },
    { id: 90, sb: 105, bb: 210, playerChips: 13400, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "shark", 11600), RIVAL("Rex", "#0891b2", "maniac", 11500), RIVAL("Nova", "#7c3aed", "rock", 11400)] },
    { id: 91, sb: 110, bb: 220, playerChips: 13800, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "station", 12000), RIVAL("Cole", "#059669", "shark", 11900), RIVAL("Daisy", "#d97706", "maniac", 11800)] },
    { id: 92, sb: 110, bb: 220, playerChips: 14000, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "rock", 12200), RIVAL("Nova", "#7c3aed", "station", 12100), RIVAL("Amber", "#db2777", "shark", 12000)] },
    { id: 93, sb: 115, bb: 230, playerChips: 14400, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "maniac", 12600), RIVAL("Daisy", "#d97706", "rock", 12500), RIVAL("Rex", "#0891b2", "station", 12400)] },
    { id: 94, sb: 115, bb: 230, playerChips: 14600, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "shark", 12800), RIVAL("Amber", "#db2777", "maniac", 12700), RIVAL("Cole", "#059669", "rock", 12600)] },
    { id: 95, sb: 120, bb: 240, playerChips: 15000, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "station", 13200), RIVAL("Rex", "#0891b2", "shark", 13100), RIVAL("Nova", "#7c3aed", "maniac", 13000)] },
    { id: 96, sb: 120, bb: 240, playerChips: 15200, objective: "Bust all rivals", rivals: [RIVAL("Amber", "#db2777", "rock", 13600), RIVAL("Cole", "#059669", "station", 13500), RIVAL("Daisy", "#d97706", "shark", 13400)] },
    { id: 97, sb: 125, bb: 250, playerChips: 15600, objective: "Bust all rivals", rivals: [RIVAL("Rex", "#0891b2", "maniac", 14000), RIVAL("Nova", "#7c3aed", "rock", 13900), RIVAL("Amber", "#db2777", "station", 13800)] },
    { id: 98, sb: 125, bb: 250, playerChips: 15800, objective: "Bust all rivals", rivals: [RIVAL("Cole", "#059669", "shark", 14200), RIVAL("Daisy", "#d97706", "maniac", 14100), RIVAL("Rex", "#0891b2", "rock", 14000)] },
    { id: 99, sb: 130, bb: 260, playerChips: 16200, objective: "Bust all rivals", rivals: [RIVAL("Nova", "#7c3aed", "station", 14600), RIVAL("Amber", "#db2777", "shark", 14500), RIVAL("Cole", "#059669", "maniac", 14400)] },
    { id: 100, sb: 130, bb: 260, playerChips: 16600, objective: "Bust all rivals", rivals: [RIVAL("Daisy", "#d97706", "maniac", 15000), RIVAL("Rex", "#0891b2", "shark", 14900), RIVAL("Nova", "#7c3aed", "rock", 14800)] },
]);

/* AI betting decision: strong raise/call, medium call, weak fold.
 * style tweaks thresholds (bias) and raise frequency (aggr).
 * timid (cheat): never raise, fold to any bet. */
function aiDecide(strength, toCall, pot, chips, rand, style, timid) {
    if (timid) return toCall > 0 ? "fold" : "call";
    const bias = style ? style.bias : 0;
    const aggr = style ? style.aggr : 1;
    const s = Math.max(0, Math.min(1, strength + bias));
    const rp = (p) => rand < Math.min(0.95, p * aggr);
    if (toCall <= 0) {
        if (s >= 0.62) return rp(0.85) ? "raise" : "call";
        if (s >= 0.42) return rp(0.55) ? "raise" : "call";
        if (s >= 0.28) return rp(0.25) ? "raise" : "call";
        if (s >= 0.17) return rp(0.12) ? "raise" : "call";
        return rp(0.08) ? "raise" : "call";
    }
    const odds = toCall / (pot + toCall);
    const allIn = toCall >= chips;
    if (allIn && s < 0.14 && rand < 0.7) return "fold";
    if (s >= 0.62) return rp(0.82) ? "raise" : "call";
    if (s >= 0.42) return rp(0.45) ? "raise" : "call";
    if (s >= 0.28) return rp(0.22) ? "raise" : "call";
    if (s >= 0.17) return rp(0.10) ? "raise" : "call";
    if (s >= 0.12) return odds <= 0.22 || rand < 0.25 ? "call" : "fold";
    if (rand < Math.min(0.2, 0.05 * aggr)) return "raise";
    if (rand < 0.14 && odds <= 0.15) return "call";
    return "fold";
}

/* ================================================================ */
/* Campaign levels — 100 handcrafted, 101+ endless generator         */
/* ================================================================ */
function cloneLevel(level, num) {
    return {
        id: level.id || num,
        num,
        sb: level.sb,
        bb: level.bb,
        playerChips: level.playerChips,
        objective: level.objective || "Bust all rivals",
        rivals: level.rivals.map((r) => ({ name: r.name, color: r.color, style: r.style, chips: r.chips })),
    };
}

function getCampaignLevel(num, carry, rng) {
    if (num <= LEVELS.length) return cloneLevel(LEVELS[num - 1], num);
    return genEndlessLevel(num, carry, rng);
}

/* Endless 101+: random but winnable/fair scenarios. Player stack >= 50 BB
 * and never smaller than any rival stack. Blinds scale gradually, rival
 * count/styles/stacks vary. Stack carries over with a guaranteed floor. */
function genEndlessLevel(num, carry, rng) {
    rng = rng || Math.random;
    const tier = Math.max(0, num - LEVELS.length - 1);
    const bb = Math.min(500, 160 + tier * 10); /* gradual climb past L100 */
    const sb = Math.floor(bb / 2);
    const floor = bb * 50;
    const playerChips = Math.max(floor, Math.ceil((carry || 0) / 10) * 10);
    const count = 2 + (tier % 2); /* 2-3 rivals */
    const pool = AI_POOL.slice();
    const rivals = [];
    for (let i = 0; i < count; i++) {
        const meta = pool.splice((rng() * pool.length) | 0, 1)[0];
        const style = AI_STYLES[(rng() * AI_STYLES.length) | 0];
        let chips = bb * (34 + ((rng() * 25) | 0)); /* 34..58 BB */
        chips = Math.min(chips, playerChips); /* winnable guarantee */
        rivals.push({ name: meta.name, color: meta.color, style, chips });
    }
    return { id: num, num, sb, bb, playerChips, objective: "Bust all rivals", rivals };
}

/* Back-compat: genLevel returns campaign level for 1-100, endless for 101+. */
function genLevel(num, carry, rng) {
    return getCampaignLevel(num, carry, rng);
}

/* ================================================================ */
/* Layered pots from total contributions (pure)                      */
/* ================================================================ */
/* An all-in player only competes for layers up to their contribution.
 * Dead money from folded players is included. A layer nobody live can
 * contest is refunded to its contributors (uncalled chips). Odd chips
 * go to the first winners left of the button. Returns serializable data. */
function computePots(players, evs, dealerIdx) {
    const n = players.length;
    const live = [];
    players.forEach((p, i) => { if (!p.out && !p.folded) live.push(i); });
    const contrib = players.map((p) => p.contributed);
    const levels = Array.from(new Set(contrib.filter((c) => c > 0))).sort((a, b) => a - b);
    const win = players.map(() => 0);
    const parts = [];
    const refunds = [];
    let prev = 0;
    levels.forEach((L) => {
        const layer = contrib.map((c) => Math.max(0, Math.min(c, L) - prev));
        prev = L;
        const amt = layer.reduce((s, c) => s + c, 0);
        if (amt <= 0) return;
        const elig = live.filter((i) => contrib[i] >= L);
        if (!elig.length) {
            layer.forEach((c, i) => { if (c > 0) { win[i] += c; refunds.push({ seat: i, amt: c }); } });
            return;
        }
        let winners = [];
        elig.forEach((i) => {
            if (!winners.length) { winners = [i]; return; }
            const cmp = compareHands(evs[i], evs[winners[0]]);
            if (cmp > 0) winners = [i];
            else if (cmp === 0) winners.push(i);
        });
        winners.sort((a, b) => ((a - dealerIdx - 1 + n) % n) - ((b - dealerIdx - 1 + n) % n));
        const share = Math.floor(amt / winners.length);
        const odd = amt - share * winners.length;
        winners.forEach((i, k) => { win[i] += share + (k < odd ? 1 : 0); });
        parts.push({
            label: parts.length === 0 ? (levels.length > 1 ? "Main pot" : "Pot") : "Side pot " + parts.length,
            amt, winners, evName: evs[winners[0]].name,
        });
    });
    return { win, parts, refunds };
}

/* legal raise window for a seat (pure; used by UI + host validation) */
function legalMoves(S, seat) {
    const p = S.players[seat];
    const toCall = Math.max(0, S.curBet - p.betRound);
    const maxTo = p.betRound + p.chips;
    const minTo = S.curBet + S.minRaise;
    const pot = S.players.reduce((s, q) => s + q.contributed, 0);
    return { toCall, maxTo, minTo, pot, canRaise: p.chips > toCall && maxTo >= minTo };
}

/* ================================================================ */
/* Game engine — no DOM, fully serializable state.                   */
/* The host (or offline mode) is authoritative: it runs AI + timers  */
/* and publishes state; guests only send actions and render state.   */
/* deps: { online, hostName, rng, publish, later, clearTimers,        */
/*         onLevelClear }                                            */
/* ================================================================ */
function createGame(deps) {
    const online = !!deps.online;
    const rng = deps.rng || Math.random;
    const publish = deps.publish || function () { };
    const later = deps.later;
    const clearTimers = deps.clearTimers || function () { };
    const onLevelClear = deps.onLevelClear || function () { };
    let S = null;

    const N = () => S.players.length;
    const potTotal = () => S.players.reduce((s, p) => s + p.contributed, 0);
    const inHand = (p) => !p.out && !p.folded;
    const canAct = (p) => inHand(p) && !p.allIn;
    const needsAction = (p) => canAct(p) && (!p.acted || p.betRound < S.curBet);
    const liveSeats = () => {
        const a = [];
        S.players.forEach((p, i) => { if (inHand(p)) a.push(i); });
        return a;
    };
    const verb = (p, base) => (p.name === "You" ? base : base + "s");
    function log(m, c) {
        S.log.unshift({ m, c: c || "" });
        if (S.log.length > 40) S.log.pop();
    }
    const delay = (ms) => (!online && S.cheats.turbo ? Math.min(60, ms) : ms);

    function freshPlayer(name, ai, color, style, chips) {
        return {
            name, ai, color, style: style || null, chips,
            hole: [], folded: false, allIn: false, out: false,
            betRound: 0, contributed: 0, acted: false, showed: false, dealPos: 0,
        };
    }
    function buildAiPlayers(level) {
        const arr = [freshPlayer("You", false, "#4f46e5", null, level.playerChips)];
        level.rivals.forEach((r) => arr.push(freshPlayer(r.name, true, r.color, r.style, r.chips)));
        return arr;
    }
    function buildOnlinePlayers() {
        const arr = [null, null];
        arr[S.seatMap[0]] = freshPlayer(deps.hostName || "Host", false, "#4f46e5", null, 1000);
        arr[S.seatMap[1]] = freshPlayer(S.guestName || "Guest", false, "#db2777", null, 1000);
        return arr;
    }

    /* ---------- session / level flow ---------- */
    function init() {
        S = {
            v: 1, phase: "idle", stage: "preflop",
            level: null, players: [], deck: [], community: [], rigBoard: [],
            dealerIdx: 0, handNum: 0, curBet: 0, minRaise: 20, turnIdx: -1, bbSeat: 0,
            runoutRevealed: false, seatMap: online ? [0, 1] : [0], guestName: "",
            log: [], banner: null, over: null,
            cheats: { peek: false, rig: false, timid: false, turbo: false },
            cheatsUsed: false,
        };
        if (online) {
            S.level = { num: 1, sb: 10, bb: 20, playerChips: 1000, rivals: [] };
            S.players = buildOnlinePlayers();
        } else {
            S.level = genLevel(1, 0, rng);
            S.players = buildAiPlayers(S.level);
        }
        publish();
    }

    function newSession() {
        clearTimers();
        S.banner = null; S.over = null; S.handNum = 0; S.log = [];
        S.cheats.rig = false;
        S.cheatsUsed = !!(S.cheats.peek || S.cheats.timid);
        if (online) {
            /* random seat draw each match */
            S.seatMap = rng() < 0.5 ? [0, 1] : [1, 0];
            S.level = { num: 1, sb: 10, bb: 20, playerChips: 1000, rivals: [] };
            S.players = buildOnlinePlayers();
            log("Seat draw: " + S.players[S.seatMap[0]].name + " takes seat A, " +
                S.players[S.seatMap[1]].name + " takes seat B", "ev");
        } else {
            S.level = genLevel(1, 0, rng);
            S.players = buildAiPlayers(S.level);
            log("Level 1: " + S.level.rivals.length + " rival(s), blinds " +
                S.level.sb + "/" + S.level.bb, "ev");
        }
        /* random first button */
        S.dealerIdx = (rng() * N()) | 0;
        log("Coin toss: the button starts on " + S.players[S.dealerIdx].name, "ev");
        startHand();
    }

    function nextLevel() {
        const carry = S.players[0].chips;
        S.level = genLevel(S.level.num + 1, carry, rng);
        S.players = buildAiPlayers(S.level);
        S.handNum = 0; S.banner = null; S.over = null;
        S.dealerIdx = (rng() * N()) | 0;
        log("Level " + S.level.num + ": " + S.level.rivals.length + " rival(s), blinds " +
            S.level.sb + "/" + S.level.bb + ", you " + S.level.playerChips, "ev");
        startHand();
    }

    function nextChips(from) {
        let i = from;
        for (; ;) {
            i = (i + 1) % N();
            if (!S.players[i].out && S.players[i].chips > 0) return i;
        }
    }
    function postBlind(p, amt) {
        const a = Math.min(amt, p.chips);
        p.chips -= a; p.betRound += a; p.contributed += a;
        if (p.chips === 0) p.allIn = true;
    }

    function startHand() {
        clearTimers();
        S.banner = null;
        S.handNum++;
        S.deck = shuffle(makeDeck(), rng);
        S.community = []; S.rigBoard = [];
        S.players.forEach((p) => {
            p.hole = []; p.folded = false; p.allIn = false;
            p.betRound = 0; p.contributed = 0; p.acted = false; p.showed = false;
            p.out = p.chips <= 0;
        });
        S.runoutRevealed = false;
        if (liveSeats().length < 2) { finishHand(); return; } /* defensive */
        do { S.dealerIdx = (S.dealerIdx + 1) % N(); } while (S.players[S.dealerIdx].out);
        S.stage = "preflop";
        S.curBet = S.level.bb;
        S.minRaise = S.level.bb;
        S.turnIdx = -1;
        /* deal 2 cards each, starting left of the button */
        const order = [];
        for (let k = 1; k <= N(); k++) {
            const s = (S.dealerIdx + k) % N();
            if (!S.players[s].out) order.push(s);
        }
        order.forEach((s, i) => { S.players[s].dealPos = i; });
        order.forEach((s) => S.players[s].hole.push(S.deck.pop()));
        order.forEach((s) => S.players[s].hole.push(S.deck.pop()));
        /* cheat: rig a royal flush for the local player (offline only).
         * Remove the 5 rig cards from the deck FIRST, then swap any copies
         * sitting in opponents' holes with deck cards (avoids duplicates). */
        if (!online && S.cheats.rig && !S.players[0].out) {
            const want = [{ r: 14, s: 0 }, { r: 13, s: 0 }];
            const board = [{ r: 12, s: 0 }, { r: 11, s: 0 }, { r: 10, s: 0 }];
            const keys = {};
            want.concat(board).forEach((c) => { keys[c.r + "." + c.s] = true; });
            S.deck = S.deck.filter((c) => !keys[c.r + "." + c.s]);
            S.players.forEach((p, i) => {
                if (i === 0) return;
                p.hole = p.hole.map((c) => (keys[c.r + "." + c.s] ? S.deck.pop() : c));
            });
            S.players[0].hole = want;
            S.rigBoard = board;
            S.cheats.rig = false; S.cheatsUsed = true;
            log("Cheat: royal flush deal armed for you", "ev");
        }
        /* blinds (heads-up: the button posts the small blind) */
        let sbI, bbI;
        if (order.length === 2) { sbI = S.dealerIdx; bbI = nextChips(sbI); }
        else { sbI = nextChips(S.dealerIdx); bbI = nextChips(sbI); }
        postBlind(S.players[sbI], S.level.sb);
        postBlind(S.players[bbI], S.level.bb);
        S.bbSeat = bbI;
        log("Hand " + S.handNum + ": blinds " + S.level.sb + "/" + S.level.bb +
            ", button on " + S.players[S.dealerIdx].name, "ev");
        S.phase = "dealing";
        publish();
        later(delay(700), () => {
            if (S.phase !== "dealing") return;
            S.phase = "betting";
            proceed(S.bbSeat);
        });
    }

    /* ---------- betting round flow ---------- */
    function proceed(startAfter) {
        if (S.phase !== "betting") return;
        if (liveSeats().length <= 1) { endHandByFold(); return; }
        const actors = S.players.filter(canAct);
        if (actors.length === 0) { endRound(); return; }
        if (actors.length === 1 && actors[0].betRound >= S.curBet) { endRound(); return; }
        let idx = -1;
        for (let k = 1; k <= N(); k++) {
            const i = (((startAfter + k) % N()) + N()) % N();
            if (needsAction(S.players[i])) { idx = i; break; }
        }
        if (idx < 0) { endRound(); return; }
        S.turnIdx = idx;
        publish();
        if (S.players[idx].ai) later(delay(500 + rng() * 600), () => aiMove(idx));
    }

    function endRound() {
        S.players.forEach((p) => { p.betRound = 0; p.acted = false; });
        S.curBet = 0; S.minRaise = S.level.bb; S.turnIdx = -1;
        const actors = S.players.filter(canAct);
        if (!S.runoutRevealed && actors.length <= 1) {
            S.runoutRevealed = true;
            S.players.forEach((p) => { if (inHand(p)) p.showed = true; });
            log("All-in - cards face up for the runout", "ev");
        }
        if (S.stage === "preflop") revealStage("flop");
        else if (S.stage === "flop") revealStage("turn");
        else if (S.stage === "turn") revealStage("river");
        else showdown();
    }

    function revealStage(next) {
        S.stage = next; S.phase = "reveal";
        publish();
        revealCards(next === "flop" ? 3 : 1, () => {
            S.phase = "betting";
            let f = S.dealerIdx;
            do { f = (f + 1) % N(); } while (!inHand(S.players[f]));
            proceed((f + N() - 1) % N());
        });
    }
    function revealCards(k, done) {
        if (k <= 0) { later(delay(250), done); return; }
        later(delay(400), () => {
            const c = S.rigBoard.length ? S.rigBoard.shift() : S.deck.pop();
            S.community.push(c);
            const lab = S.community.length === 3 ? "Flop" : S.community.length === 4 ? "Turn" : "River";
            log(lab + ": " + S.community.map(cardStr).join(" "), "ev");
            publish();
            revealCards(k - 1, done);
        });
    }

    function showdown() {
        S.phase = "showdown";
        while (S.community.length < 5)
            S.community.push(S.rigBoard.length ? S.rigBoard.shift() : S.deck.pop());
        S.players.forEach((p) => { if (inHand(p)) p.showed = true; });
        log("Showdown", "ev");
        publish();
        later(delay(900), settle);
    }

    function settle() {
        const evs = S.players.map((p) => (inHand(p) ? evalBest(p.hole.concat(S.community)) : null));
        const res = computePots(S.players, evs, S.dealerIdx);
        res.win.forEach((amt, i) => { if (amt > 0) S.players[i].chips += amt; });
        res.refunds.forEach((r) => log("Uncalled " + r.amt + " returned to " + S.players[r.seat].name));
        res.parts.forEach((pt) => {
            const names = pt.winners.map((i) => S.players[i].name).join(" and ");
            if (pt.winners.length === 1) {
                const w = S.players[pt.winners[0]];
                log(names + " " + verb(w, "win") + " " + pt.label.toLowerCase() + " of " + pt.amt +
                    " with " + pt.evName, w.ai ? "bad" : "win");
            } else {
                log(names + " split " + pt.label.toLowerCase() + " of " + pt.amt + " (" + pt.evName + ")");
            }
        });
        let title = "Showdown";
        if (res.parts.length === 1 && res.parts[0].winners.length === 1) {
            const w = S.players[res.parts[0].winners[0]];
            title = w.name + " " + verb(w, "win") + " " + res.parts[0].amt;
        }
        const lines = res.parts.map((pt) =>
            pt.label + " " + pt.amt + " -> " + pt.winners.map((i) => S.players[i].name).join(", ") +
            " (" + pt.evName + ")");
        res.refunds.forEach((r) => lines.push("Uncalled " + r.amt + " back to " + S.players[r.seat].name));
        S.banner = { title, lines };
        finishHand();
    }

    function endHandByFold() {
        S.phase = "handEnd";
        const w = S.players[liveSeats()[0]];
        const amt = potTotal();
        w.chips += amt;
        log(w.name + " " + verb(w, "take") + " the pot of " + amt + " - everyone folded", w.ai ? "bad" : "win");
        S.banner = { title: w.name + " " + verb(w, "win") + " " + amt, lines: ["Everyone else folded."] };
        finishHand();
    }

    function finishHand() {
        S.phase = "handEnd";
        S.players.forEach((p) => {
            p.contributed = 0; p.betRound = 0;
            if (p.chips <= 0 && !p.out) { p.out = true; log(p.name + " is busted out", "bad"); }
        });
        S.turnIdx = -1;
        if (online) {
            const alive = [];
            S.players.forEach((p, i) => { if (!p.out) alive.push(i); });
            if (alive.length <= 1) {
                S.phase = "over";
                S.over = { winSeat: alive.length ? alive[0] : -1 };
                S.banner = null;
            }
        } else {
            if (S.players[0].out) {
                S.phase = "over";
                S.over = { win: false, reason: "You lost your stack." };
                S.banner = null;
            } else if (S.players.slice(1).every((p) => p.out)) {
                S.phase = "levelEnd";
                S.banner = null;
                onLevelClear(S.level.num, S.cheatsUsed);
            }
        }
        publish();
    }

    /* ---------- betting actions ---------- */
    function doCall(i) {
        const p = S.players[i];
        const toCall = Math.max(0, S.curBet - p.betRound);
        const add = Math.min(toCall, p.chips);
        p.chips -= add; p.betRound += add; p.contributed += add;
        if (p.chips === 0) p.allIn = true;
        p.acted = true;
        if (toCall <= 0) log(p.name + " checks");
        else if (add < toCall) log(p.name + " calls all-in for " + p.betRound);
        else log(p.name + " calls " + add);
        proceed(i);
    }
    function doFold(i) {
        const p = S.players[i];
        p.folded = true; p.acted = true;
        log(p.name + " folds");
        if (liveSeats().length <= 1) { endHandByFold(); return; }
        proceed(i);
    }
    function doRaise(i, to) {
        const p = S.players[i];
        const maxTo = p.betRound + p.chips;
        to = Math.min(Math.max(Math.floor(to) || 0, 0), maxTo);
        const minTo = S.curBet + S.minRaise;
        if (to > S.curBet && to < minTo && maxTo >= minTo) to = minTo; /* enforce min raise */
        if (to <= S.curBet) { doCall(i); return; }
        const add = to - p.betRound;
        p.chips -= add; p.betRound = to; p.contributed += add;
        if (p.chips === 0) p.allIn = true;
        const inc = to - S.curBet;
        if (inc >= S.minRaise) S.minRaise = inc;
        S.curBet = to;
        S.players.forEach((q, j) => { if (j !== i) q.acted = false; });
        p.acted = true;
        log(p.name + (p.allIn ? " raises ALL-IN to " : " raises to ") + to, p.ai ? "bad" : "win");
        proceed(i);
    }

    function aiMove(i) {
        if (S.phase !== "betting" || S.turnIdx !== i) return;
        const p = S.players[i];
        if (!p.ai || !canAct(p)) return;
        const toCall = Math.max(0, S.curBet - p.betRound);
        const strength = strengthOf(p.hole.concat(S.community));
        const act = aiDecide(strength, toCall, potTotal(), p.chips, rng(), p.style, !online && S.cheats.timid);
        if (act === "raise") {
            let to = S.curBet + Math.max(S.minRaise, Math.round(potTotal() * (0.5 + rng() * 0.6)));
            if (strength >= 0.55 && rng() < 0.25) to = p.betRound + p.chips;
            doRaise(i, to);
        } else if (act === "call") doCall(i);
        else doFold(i);
    }

    /* ---------- host-side action validation ---------- */
    /* actor = playerIndex (0 host / local, 1 guest). Seats are mapped
     * through the random seat draw in online mode. */
    function applyAction(a, actor) {
        if (!S || !a || typeof a.t !== "string") return;
        const seat = online ? (S.seatMap[actor] === undefined ? actor : S.seatMap[actor]) : 0;
        if (a.t === "hello") {
            if (online && S.players[seat]) {
                const nm = String(a.name || "Guest").slice(0, 14) || "Guest";
                S.players[seat].name = nm;
                if (actor === 1) S.guestName = nm;
                publish();
            }
            return;
        }
        if (a.t === "start") { if (S.phase === "idle" || S.phase === "over") newSession(); return; }
        if (a.t === "restart") { if (!online || actor === 0) newSession(); return; }
        if (a.t === "next") { if (S.phase === "handEnd") startHand(); return; }
        if (a.t === "level") { if (!online && S.phase === "levelEnd") nextLevel(); return; }
        if (a.t === "act") {
            if (S.phase !== "betting" || S.turnIdx !== seat) return;
            const p = S.players[seat];
            if (!p || p.ai || !canAct(p)) return;
            if (a.kind === "fold") doFold(seat);
            else if (a.kind === "call") doCall(seat);
            else if (a.kind === "allin") doRaise(seat, p.betRound + p.chips);
            else if (a.kind === "raise") doRaise(seat, Number(a.to) || 0);
        }
    }

    /* ---------- cheats (offline only) ---------- */
    function setCheat(key, on) {
        if (online || !S || !(key in S.cheats)) return;
        S.cheats[key] = !!on;
        if (on && key !== "turbo") S.cheatsUsed = true;
        log("Cheat: " + key + (on ? " on" : " off"), "ev");
        publish();
    }
    function addChips() {
        if (online || !S || S.phase === "over") return;
        S.players[0].chips += 1000;
        S.cheatsUsed = true;
        log("Cheat: +1000 chips", "ev");
        publish();
    }
    function forceFold() {
        if (online || !S || S.phase !== "betting") return;
        if (!inHand(S.players[0])) return;
        S.players.forEach((p, i) => { if (i !== 0 && inHand(p)) { p.folded = true; p.acted = true; } });
        S.cheatsUsed = true;
        log("Cheat: all rivals fold", "ev");
        endHandByFold();
    }

    return {
        get state() { return S; },
        init,
        setState(s) { S = s; }, /* guest: adopt host state */
        applyAction,
        setCheat,
        addChips,
        forceFold,
    };
}

/* ================================================================ */
/* mount — DOM, rendering, input (template contract)                 */
/* ================================================================ */
export function mount(root, context = {}) {
    ensureGameStyle(META.id, GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    const playerIndex = online && !room.isHost ? 1 : 0;
    let roomData = room && room.room ? room.room : null;

    /* ---------- svg builders (minimalist cards + chips) ---------- */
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
    function cardSVG(card, faceUp, anim, delayMs, big) {
        const cls = "pk-card" + (big ? " pk-big" : "") + (anim ? " " + anim : "");
        const st = delayMs ? ' style="animation-delay:' + delayMs + 'ms"' : "";
        if (!faceUp)
            return '<svg class="' + cls + '" viewBox="0 0 64 90"' + st + '><rect x="1.5" y="1.5" width="61" height="87" rx="7" fill="#eef2ff" stroke="#c7d2fe" stroke-width="1.5"/><rect x="7" y="7" width="50" height="76" rx="4" fill="none" stroke="#c7d2fe" stroke-width="1.2" stroke-dasharray="4 4"/><path d="M32 34l9 11-9 11-9-11z" fill="#c7d2fe"/></svg>';
        const col = card.s === 1 || card.s === 2 ? "#dc2626" : "#0f172a";
        const corner = '<text x="10" y="20" text-anchor="middle" font-size="16" font-weight="800" font-family="inherit" fill="' + col + '">' + rankTxt(card.r) + '</text><g transform="translate(4 22) scale(0.55)">' + suitMarkup(card.s, col) + "</g>";
        return '<svg class="' + cls + '" viewBox="0 0 64 90"' + st + '><rect x="1" y="1" width="62" height="88" rx="7" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>' +
            corner +
            '<g transform="translate(20 33)">' + suitMarkup(card.s, col) + "</g>" +
            '<g transform="translate(60 88) rotate(180)">' + corner + "</g></svg>";
    }
    function chipColor(v) {
        if (v >= 500) return "#e11d48";
        if (v >= 200) return "#7c3aed";
        if (v >= 100) return "#2563eb";
        if (v >= 50) return "#0891b2";
        if (v >= 20) return "#16a34a";
        return "#b45309";
    }
    function chipSVG(v, big) {
        return '<svg class="pk-chip' + (big ? " pk-big" : "") + '" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="' + chipColor(v) + '" stroke="#ffffff" stroke-width="2"/><circle cx="22" cy="22" r="14.5" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-dasharray="5 4"/><text x="22" y="26" text-anchor="middle" font-size="' + (v >= 1000 ? 9.5 : 12) + '" font-weight="800" font-family="inherit" fill="#fff">' + v + "</text></svg>";
    }

    createGameShell(root, {
      prefix: "pk",
      category: context.category || META.category,
      hud: {
        hiddenChips: ["score", "turn"],
      },
      info: [
        { raw: '<span class="gui-chip"><i class="pk-status-dot" data-dot></i><span data-status>Ready</span></span>' },
        { raw: '<span class="gui-chip">Blinds <b data-hud="blinds">10/20</b></span>' },
        { raw: '<span class="gui-chip">Hand <b data-hud="hand">0</b></span>' },
        { raw: '<span class="gui-chip">You <b data-hud="chips">1000</b></span>' },
        { raw: '<span class="gui-chip">Pot <b data-hud="pot">0</b></span>' },
        { raw: '<span class="gui-chip pk-cheat" data-cheatbadge hidden>CHEATS</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          mk("div", { class: "pk-opps", "data-opps": "" }, board);
          const table = mk("div", { class: "pk-table" }, board);
          const tbar = mk("div", { class: "pk-tbar" }, table);
          mk("span", { class: "pk-stage-lab", "data-stagelab": "", text: "TABLE" }, tbar);
          mk("span", { class: "pk-pot", "data-pot": "" }, tbar);
          mk("div", { class: "pk-comm", "data-comm": "" }, table);
          mk("div", { class: "pk-log", "data-log": "" }, table);
          const banner = mk("div", { class: "pk-banner", "data-banner": "", hidden: "" }, table);
          const bcard = mk("div", { class: "pk-bcard" }, banner);
          mk("div", { class: "pk-btitle", "data-btitle": "" }, bcard);
          mk("div", { class: "pk-blines", "data-blines": "" }, bcard);
          const next = mk("button", { class: "gui-btn gui-primary", type: "button", "data-act": "next" }, bcard);
          mk("span", { class: "gui-btn-label", text: "Next hand" }, next);
          const me = mk("div", { class: "pk-me", "data-meroot": "" }, board);
          mk("div", { class: "pk-mecards", "data-mecards": "" }, me);
          const info = mk("div", { class: "pk-meinfo" }, me);
          const sname = mk("div", { class: "pk-sname" }, info);
          mk("span", { class: "pk-dot", style: "background:#4f46e5" }, sname);
          mk("span", { "data-mename": "", text: "You" }, sname);
          mk("span", { class: "pk-dbtn", "data-medbtn": "", hidden: "" }, sname);
          const chips = mk("div", { class: "pk-mchips" }, info);
          mk("b", { "data-mechips": "", text: "1000" }, chips);
          chips.appendChild(document.createTextNode(" chips"));
          mk("div", { class: "pk-handname", "data-handname": "" }, info);
          mk("div", { class: "pk-hint", "data-hint": "" }, info);
          mk("div", { class: "pk-bet", "data-mebet": "" }, info);
          const ctrl = mk("div", { class: "pk-controls" }, me);
          mk("div", { class: "pk-msg", "data-msg": "", text: "Press Start to play." }, ctrl);
          const raise = mk("div", { class: "pk-raiseline", "data-raiseline": "", hidden: "" }, ctrl);
          mk("input", { class: "pk-slider", type: "range", "data-slider": "", min: "0", max: "1000", value: "40", step: "5", "aria-label": "Raise amount" }, raise);
          const presets = mk("div", { class: "pk-presets" }, raise);
          for (const [k, label] of [["min", "Min"], ["half", "Half pot"], ["pot", "Pot"], ["max", "Max"]]) {
            const b = mk("button", { class: "gui-btn gui-btn-small pk-preset", type: "button", "data-act": "preset", "data-set": k, disabled: "" }, presets);
            mk("span", { class: "gui-btn-label", text: label }, b);
          }
          const row = mk("div", { class: "pk-btnrow" }, ctrl);
          for (const [act, label, cls] of [["fold", "Fold", "pk-danger"], ["call", "Check", "gui-primary"], ["raise", "Raise", "pk-accent"], ["allin", "All-in", "pk-ghost"]]) {
            const b = mk("button", { class: "gui-btn pk-btn " + cls, type: "button", "data-act": act, disabled: "" }, row);
            mk("span", { class: "gui-btn-label", text: label }, b);
          }
        },
      },
      overlays: {
        wait: { title: "Connecting\u2026", body: '<p data-waitsub></p>' },
        start: {
          title: "Poker",
          paragraphs: [
            '<span data-levelinfo></span>',
            "2 cards in your hand + 5 shared cards on the table. Make the best 5-card hand, or bet until everyone folds. The hint line under your cards tells you how strong you are.",
          ],
          footHTML: '<div class="gui-foot"><button class="gui-btn gui-primary" type="button" data-act="start" data-startbtn><span class="gui-btn-label">Deal level 1</span></button><button class="gui-btn" type="button" data-act="help"><span class="gui-btn-label">How to play</span></button></div>',
        },
        level: {
          title: '<span data-leveltitle>Level cleared!</span>',
          body: '<p data-levelsub></p>',
          primary: "Next level", primaryAction: "level", primaryAttrs: ' data-act="level"',
        },
        over: {
          title: '<span data-overtitle>Game over</span>',
          body: '<p data-oversub></p>',
          primary: "Play again", primaryAction: "start", primaryAttrs: ' data-act="start"',
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Goal", items: [
              "Win pots with the best hand at showdown, or by making everyone else fold.",
              "Offline campaign: clear 100 handcrafted table scenarios by busting every rival. Level 101+ switches to endless fair/random scenarios.",
              "Every scenario is winnable \u2014 your stack is at least 50 big blinds and never smaller than any rival's.",
              "Online: heads-up match, bust your opponent. Seats and the first button are drawn at random.",
            ] },
            { title: "A hand in 4 steps", items: [
              "<b>1 \u00b7 Deal</b> \u2014 you get 2 private cards; two players post blinds (forced bets).",
              "<b>2 \u00b7 Bet</b> \u2014 Fold (give up), Check/Call (match the bet), Raise (slider sets the amount) or All-in.",
              "<b>3 \u00b7 Shared cards</b> \u2014 Flop (3 cards), Turn (1), River (1), with betting after each.",
              "<b>4 \u00b7 Showdown</b> \u2014 best 5-card hand from your 2 + the 5 shared cards wins. All-in players only contest chips they could match (side pots).",
            ] },
            { title: "Hand rankings (strong \u2192 weak)", paragraphs: [
              '<div class="pk-ranks"><div><b>Royal Flush</b><span>A K Q J 10, same suit</span></div><div><b>Straight Flush</b><span>5 in a row, same suit</span></div><div><b>Four of a Kind</b><span>4 same rank</span></div><div><b>Full House</b><span>3 + 2 of a kind</span></div><div><b>Flush</b><span>5 same suit</span></div><div><b>Straight</b><span>5 in a row</span></div><div><b>Three of a Kind</b><span>3 same rank</span></div><div><b>Two Pair</b><span>2 + 2 same rank</span></div><div><b>Pair</b><span>2 same rank</span></div><div><b>High Card</b><span>nothing above</span></div></div>',
            ] },
            { title: "Controls", items: [
              "Mouse / touch: big buttons under your cards; drag the slider or tap Min / Pot / Max.",
              '<span class="gui-kbd">F</span> fold \u00b7 <span class="gui-kbd">Q</span> check/call \u00b7 <span class="gui-kbd">B</span> bet/raise \u00b7 <span class="gui-kbd">A</span> all-in \u00b7 <span class="gui-kbd">H</span> help \u00b7 <span class="gui-kbd">C</span> cheats \u00b7 <span class="gui-kbd">P</span> pause \u00b7 <span class="gui-kbd">R</span> restart \u00b7 <span class="gui-kbd">Esc</span> close.',
            ] },
            { title: "Tips", items: [
              "Follow the hint under your cards \u2014 it grades your hand and suggests an action.",
              "Play weak hands cheaply and strong hands aggressively; that alone beats most bots.",
              "Cheats (offline only) reveal bot cards, rig a royal flush and more.",
            ] },
          ],
          note: "Press H to reopen this guide at any time",
          primary: "Got it", primaryAction: "help-close",
        },
        cheats: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "cheat-close",
          paragraphs: ["Offline only. Using a cheat stops best-level recording for this run."],
          toggles: [
            { key: "cheat", value: "peek", label: "X-ray vision" },
            { key: "cheat", value: "rig", label: "Rig next deal" },
            { key: "cheat", value: "timid", label: "Timid bots" },
            { key: "cheat", value: "turbo", label: "Turbo" },
          ],
          cardActions: [
            { key: "cheatact", value: "addchips", label: "+1,000 chips", attrs: ' data-act="addchips" data-addchips' },
            { key: "cheatact", value: "forcefold", label: "Force bots to fold", attrs: ' data-act="forcefold" data-forcefold' },
          ],
        },
      },
    });

    /* ---------- refs ---------- */
    const $ = (s) => root.querySelector(s);
    const statusEl = $("[data-status]"), dotEl = $("[data-dot]");
    const hudLevel = $('[data-hud="level"]'), hudBlinds = $('[data-hud="blinds"]');
    const hudHand = $('[data-hud="hand"]'), hudChips = $('[data-hud="chips"]');
    const hudPot = $('[data-hud="pot"]'), hudBest = $('[data-hud="best"]');
    const bestPill = $('[data-chip="best"]'), cheatBadge = $("[data-cheatbadge]");
    const oppsEl = $("[data-opps]"), stageLabEl = $("[data-stagelab]"), potEl = $("[data-pot]");
    const commEl = $("[data-comm]"), logEl = $("[data-log]");
    const bannerEl = $("[data-banner]"), bTitleEl = $("[data-btitle]"), bLinesEl = $("[data-blines]");
    const meRoot = $("[data-meroot]"), meCards = $("[data-mecards]"), meNameEl = $("[data-mename]");
    const meDbtn = $("[data-medbtn]"), meChips = $("[data-mechips]"), meBet = $("[data-mebet]");
    const handNameEl = $("[data-handname]"), hintEl = $("[data-hint]");
    const msgEl = $("[data-msg]"), raiseLine = $("[data-raiseline]"), slider = $("[data-slider]");
    const presetBtns = Array.from(root.querySelectorAll(".pk-preset"));
    const btnFold = $('[data-act="fold"]'), btnCall = $('[data-act="call"]');
    const btnRaise = $('[data-act="raise"]'), btnJam = $('[data-act="allin"]');
    const ovEls = {
        wait: $('[data-ov="wait"]'), start: $('[data-ov="start"]'), level: $('[data-ov="level"]'),
        over: $('[data-ov="over"]'), pause: $('[data-ov="pause"]'),
        help: $('[data-ov="help"]'), cheats: $('[data-ov="cheats"]'),
    };
    const waitSubEl = $("[data-waitsub]"), levelInfoEl = $("[data-levelinfo]"), startBtn = $("[data-startbtn]");
    const levelTitleEl = $("[data-leveltitle]"), levelSubEl = $("[data-levelsub]");
    const overTitleEl = $("[data-overtitle]"), overSubEl = $("[data-oversub]");
    const restartBtn = $("[data-restart]"), cheatsBtn = $("[data-cheats]");
    const pauseBtn = $("[data-pause]");
    const cheatRows = Array.from(root.querySelectorAll("[data-cheat]"));
    const addChipsBtn = $("[data-addchips]"), forceFoldBtn = $("[data-forcefold]");
    /* UI-kit alias: standard buttons keep the legacy data-act convention. */
    root.querySelectorAll('[data-ui-action="resume"], [data-resume]').forEach((b) => { b.dataset.act = "resume"; });
    root.querySelectorAll('[data-cheat-close]').forEach((b) => { b.dataset.act = "closeov"; });
    const labelOf = (btn) => btn && btn.querySelector(".gui-btn-label");

    const commSlots = [];
    for (let k = 0; k < 5; k++) {
        const d = document.createElement("div");
        d.className = "pk-slot";
        commEl.appendChild(d);
        commSlots.push(d);
    }

    /* ---------- timers (host / offline only) ----------
     * Pausable: every pending timer keeps its remaining game-time. While
     * paused the wall clock keeps running, so on resume we shift the time
     * anchor (clockShift) and re-arm with the untouched remaining delay. */
    const timers = new Set();
    let timersPaused = false, pauseStart = 0, clockShift = 0;
    const now = () => Date.now() - clockShift;
    function arm(rec, ms) {
        rec.due = now() + ms;
        rec.id = setTimeout(() => { timers.delete(rec); rec.id = 0; rec.fn(); }, ms);
    }
    function later(ms, fn) {
        const rec = { fn, id: 0, due: 0, left: Math.max(0, ms) };
        timers.add(rec);
        if (!timersPaused) arm(rec, rec.left);
    }
    function clearTimers() {
        timers.forEach((rec) => { if (rec.id) clearTimeout(rec.id); });
        timers.clear();
    }
    function pauseTimers() {
        if (timersPaused) return;
        timersPaused = true;
        pauseStart = Date.now();
        timers.forEach((rec) => {
            if (rec.id) { clearTimeout(rec.id); rec.id = 0; rec.left = Math.max(0, rec.due - now()); }
        });
    }
    function resumeTimers() {
        if (!timersPaused) return;
        clockShift += Date.now() - pauseStart;
        timersPaused = false;
        timers.forEach((rec) => arm(rec, rec.left));
    }

    /* ---------- best level (localStorage, guarded) ---------- */
    function clearLegacyProgress() {
        try {
            LEGACY_PROGRESS_KEYS.forEach((k) => { if (k !== META.bestKey) localStorage.removeItem(k); });
        } catch (e) { /* storage blocked */ }
    }
    function readBest() {
        try {
            const raw = localStorage.getItem(META.bestKey);
            if (raw == null) { clearLegacyProgress(); return 0; }
            const n = Number(raw);
            return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
        } catch (e) { return 0; }
    }
    function writeBest(v) {
        try { localStorage.setItem(META.bestKey, String(Math.max(0, Math.floor(v)))); } catch (e) { }
    }
    let best = readBest();

    /* ---------- engine ---------- */
    function publish() {
        render();
        if (online && room.isHost) room.publishState(game.state).catch(console.warn);
    }
    const game = createGame({
        online,
        hostName: playerName,
        rng: Math.random,
        publish,
        later,
        clearTimers,
        onLevelClear(num, cheated) {
            if (!cheated && num > best) { best = num; writeBest(best); }
        },
    });

    /* ---------- UI-local state ---------- */
    let helpOpen = false, cheatsOpen = false, paused = false;
    let seenHelp = true;
    try { seenHelp = localStorage.getItem("pokerHelpSeen") === "1"; } catch (_) { seenHelp = true; }
    if (!seenHelp) {
        helpOpen = true;
        try { localStorage.setItem("pokerHelpSeen", "1"); } catch (_) { /* storage blocked */ }
    }
    let raiseVal = 0, turnKey = "";
    let seatRefs = [], structureSig = "";
    let meCardSig = "e", meBetSig = -1, logSig = "";
    const mySeatOf = (S) => (online ? (S.seatMap[playerIndex] || 0) : 0);
    const inHandP = (p) => !p.out && !p.folded;
    const uiBlocked = () => helpOpen || cheatsOpen || paused;
    function setOv(name) {
        Object.keys(ovEls).forEach((k) => { ovEls[k].hidden = k !== name; });
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatsOpen = false;
        render();
    }
    function toggleCheats(on) {
        cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
        if (online) cheatsOpen = false;
        if (cheatsOpen) helpOpen = false;
        render();
    }
    function setPaused(on) {
        const next = typeof on === "boolean" ? on : !paused;
        if (next && (online || helpOpen || cheatsOpen)) return;
        if (next === paused) return;
        paused = next;
        if (paused) pauseTimers(); else resumeTimers();
        render();
    }
    function restartGame() {
        if (paused) resumeTimers();
        paused = false; cheatsOpen = false; helpOpen = false;
        submitAction({ t: "restart" });
    }

    /* ---------- rendering ---------- */
    function buildSeats(S, mySeat) {
        oppsEl.innerHTML = "";
        seatRefs = [];
        S.players.forEach((p, i) => {
            if (i === mySeat) return;
            const el = document.createElement("div");
            el.className = "pk-seat";
            const nameRow = document.createElement("div"); nameRow.className = "pk-sname";
            const dot = document.createElement("span"); dot.className = "pk-dot"; dot.style.background = p.color;
            const nm = document.createElement("span"); nm.textContent = p.name;
            const db = document.createElement("span"); db.className = "pk-dbtn"; db.textContent = "D"; db.hidden = true;
            nameRow.appendChild(dot); nameRow.appendChild(nm); nameRow.appendChild(db);
            const cards = document.createElement("div"); cards.className = "pk-cards";
            const chips = document.createElement("div"); chips.className = "pk-schips";
            const chipsB = document.createElement("b");
            chips.appendChild(chipsB); chips.appendChild(document.createTextNode(" chips"));
            const bet = document.createElement("div"); bet.className = "pk-bet";
            const status = document.createElement("div"); status.className = "pk-status";
            el.appendChild(nameRow); el.appendChild(cards); el.appendChild(chips);
            el.appendChild(bet); el.appendChild(status);
            oppsEl.appendChild(el);
            seatRefs[i] = { root: el, cards, chips: chipsB, bet, status, dbtn: db, cardSig: "e", betSig: -1 };
        });
    }

    function renderOpp(i, S) {
        const p = S.players[i], r = seatRefs[i];
        if (!r) return;
        r.root.classList.toggle("folded", p.folded && !p.out);
        r.root.classList.toggle("out", p.out);
        r.root.classList.toggle("acting", S.phase === "betting" && S.turnIdx === i);
        r.chips.textContent = String(p.chips);
        r.dbtn.hidden = i !== S.dealerIdx || S.phase === "idle";
        if (r.betSig !== p.betRound) {
            r.betSig = p.betRound;
            r.bet.innerHTML = p.betRound > 0 ? chipSVG(p.betRound, false) : "";
        }
        const peek = !online && S.cheats.peek && p.ai;
        let st = "";
        if (p.out) st = "Busted";
        else if (p.folded) st = "Folded";
        else if (p.showed && p.hole.length + S.community.length >= 5) st = evalBest(p.hole.concat(S.community)).name;
        else if (p.allIn) st = "All-in";
        else if (peek && p.hole.length) st = "Power " + Math.round(strengthOf(p.hole.concat(S.community)) * 100) + "%";
        else if (p.ai && p.style) st = p.style.label;
        r.status.textContent = st;
        const face = p.showed || peek;
        const key = p.hole.length
            ? p.hole.map((c) => c.r + "." + c.s).join(",") + ":" + (face ? "F" : "B")
            : "e";
        if (key !== r.cardSig) {
            r.cardSig = key;
            if (key === "e") r.cards.innerHTML = "";
            else r.cards.innerHTML = p.hole.map((c, k) => face
                ? cardSVG(c, true, p.showed ? "pk-flip" : "", k * 100, false)
                : cardSVG(null, false, "pk-in", 120 + p.dealPos * 70 + k * 260, false)).join("");
        }
    }

    function advice(p, S) {
        const all = p.hole.concat(S.community);
        if (all.length < 5) {
            const s = holeStrength(p.hole);
            if (s >= 0.20) return { txt: "Premium - raise it", cls: "pk-good" };
            if (s >= 0.15) return { txt: "Good - call or raise", cls: "pk-good" };
            if (s >= 0.115) return { txt: "Playable - see a cheap flop", cls: "pk-mid" };
            return { txt: "Weak - fold to pressure", cls: "pk-bad" };
        }
        const s = strengthOf(all);
        if (s >= 0.60) return { txt: "Monster - raise big", cls: "pk-good" };
        if (s >= 0.42) return { txt: "Strong - raise", cls: "pk-good" };
        if (s >= 0.28) return { txt: "Good - call, raise if cheap", cls: "pk-good" };
        if (s >= 0.17) return { txt: "Okay - call small bets", cls: "pk-mid" };
        if (s >= 0.12) return { txt: "Weak - check or fold", cls: "pk-bad" };
        return { txt: "Very weak - fold to any bet", cls: "pk-bad" };
    }

    function renderMe(mySeat, S) {
        const p = S.players[mySeat];
        meRoot.classList.toggle("folded", p.folded && !p.out);
        meRoot.classList.toggle("out", p.out);
        meRoot.classList.toggle("acting", S.phase === "betting" && S.turnIdx === mySeat);
        meNameEl.textContent = p.name;
        meChips.textContent = String(p.chips);
        meDbtn.hidden = mySeat !== S.dealerIdx || S.phase === "idle";
        if (meBetSig !== p.betRound) {
            meBetSig = p.betRound;
            meBet.innerHTML = p.betRound > 0 ? chipSVG(p.betRound, true) : "";
        }
        const key = p.hole.length ? p.hole.map((c) => c.r + "." + c.s).join(",") : "e";
        if (key !== meCardSig) {
            meCardSig = key;
            meCards.innerHTML = key === "e" ? "" :
                p.hole.map((c, k) => cardSVG(c, true, "pk-in", 120 + p.dealPos * 70 + k * 260, true)).join("");
        }
        let hn = "", hint = "", hcls = "";
        if (p.hole.length && !p.out) {
            const all = p.hole.concat(S.community);
            if (all.length >= 5) hn = evalBest(all).name;
            else {
                const a = p.hole[0], b = p.hole[1];
                const hi = Math.max(a.r, b.r), lo = Math.min(a.r, b.r);
                hn = a.r === b.r ? "Pocket " + plural(a.r)
                    : RNAME[hi] + "-" + RNAME[lo] + (a.s === b.s ? " suited" : "");
            }
            if (!p.folded && S.phase !== "over") {
                const adv = advice(p, S);
                hint = adv.txt; hcls = adv.cls;
            }
        }
        handNameEl.textContent = hn;
        hintEl.textContent = hint;
        hintEl.className = "pk-hint " + hcls;
    }

    function renderComm(S, pot) {
        for (let k = 0; k < 5; k++) {
            const slot = commSlots[k];
            if (k < S.community.length) {
                const c = S.community[k];
                const key = c.r + "." + c.s;
                if (slot.dataset.k !== key) {
                    slot.dataset.k = key;
                    slot.innerHTML = cardSVG(c, true, "pk-flip", 0, false);
                }
            } else if (slot.dataset.k) {
                slot.dataset.k = "";
                slot.innerHTML = "";
            }
        }
        potEl.innerHTML = (pot > 0 ? chipSVG(pot, true) : "") + "<span>Pot " + pot + "</span>";
        stageLabEl.textContent = S.phase === "showdown" ? "SHOWDOWN" : (STAGE_LABEL[S.stage] || "TABLE");
    }

    function renderLog(S) {
        const sig = S.log.length + ":" + (S.log[0] ? S.log[0].m : "");
        if (sig === logSig) return;
        logSig = sig;
        logEl.innerHTML = "";
        S.log.forEach((en) => {
            const d = document.createElement("div");
            if (en.c) d.className = "pk-l-" + en.c;
            d.textContent = en.m;
            logEl.appendChild(d);
        });
    }

    function renderBanner(S) {
        const showB = S.phase === "handEnd" && S.banner;
        bannerEl.hidden = !showB;
        if (showB) {
            bTitleEl.textContent = S.banner.title;
            bLinesEl.innerHTML = "";
            S.banner.lines.forEach((ln) => {
                const d = document.createElement("div");
                d.textContent = ln;
                bLinesEl.appendChild(d);
            });
        }
    }

    function currentMsg(S, mySeat) {
        if (S.phase === "idle") return online ? "Press Start when both players are ready." : "Press Start to deal level 1.";
        if (S.phase === "dealing") return "Dealing hole cards...";
        if (S.phase === "reveal") return "Dealing the " + S.stage + "...";
        if (S.phase === "betting") {
            const p = S.players[S.turnIdx];
            if (!p) return "";
            if (S.turnIdx === mySeat) {
                const tc = Math.max(0, S.curBet - p.betRound);
                return tc <= 0 ? "Your turn - check or bet" : "Your turn - call " + tc + ", raise or fold";
            }
            return p.name + " is thinking...";
        }
        if (S.phase === "showdown") return "Showdown!";
        if (S.phase === "handEnd") return "Hand over - press Next hand (N)";
        if (S.phase === "levelEnd") return "Level cleared!";
        return "";
    }

    function renderControls(S, mySeat, pot) {
        const p = S.players[mySeat];
        const L = legalMoves(S, mySeat);
        const myTurn = S.phase === "betting" && S.turnIdx === mySeat && !p.folded && !p.allIn && !p.out;
        const tk = S.handNum + "/" + S.stage + "/" + S.curBet + "/" + S.turnIdx + "/" + p.chips;
        if (tk !== turnKey) {
            turnKey = tk;
            raiseVal = Math.min(L.maxTo, Math.max(L.minTo, S.curBet + Math.max(S.minRaise, Math.round(pot * 0.66))));
        }
        raiseVal = Math.min(L.maxTo, Math.max(L.minTo, raiseVal));
        slider.min = String(L.minTo);
        slider.max = String(Math.max(L.minTo, L.maxTo));
        slider.step = String(Math.max(1, Math.round(S.level.sb / 2)));
        slider.value = String(raiseVal);
        const canRaise = myTurn && L.canRaise;
        raiseLine.hidden = !canRaise;
        btnFold.disabled = !myTurn;
        btnCall.disabled = !myTurn;
        labelOf(btnCall).textContent = L.toCall <= 0 ? "Check"
            : (L.toCall >= p.chips ? "Call " + p.chips + " (all-in)" : "Call " + L.toCall);
        btnRaise.disabled = !canRaise;
        labelOf(btnRaise).textContent = canRaise ? (S.curBet > 0 ? "Raise to " + raiseVal : "Bet " + raiseVal) : "Raise";
        btnJam.disabled = !myTurn || p.chips <= L.toCall;
        labelOf(btnJam).textContent = myTurn ? "All-in " + L.maxTo : "All-in";
        presetBtns.forEach((b) => { b.disabled = !canRaise; });
        msgEl.textContent = currentMsg(S, mySeat);
    }

    function renderOverlays(S, mySeat) {
        if (online) {
            const opp = S.players[1 - mySeat];
            levelInfoEl.textContent = "Heads-up vs " + opp.name + " · blinds 10/20 · 1000 chips each. Seats are drawn at random every match.";
            labelOf(startBtn).textContent = "Start match";
        } else {
            const lv = S.level;
            levelInfoEl.textContent = "Level " + lv.num + " · " + lv.rivals.length + " rival(s) · blinds " +
                lv.sb + "/" + lv.bb + " · you start with " + lv.playerChips + " chips.";
            labelOf(startBtn).textContent = "Deal level 1";
        }
        levelTitleEl.textContent = "Level " + S.level.num + " cleared!";
        const nextNum = S.level.num + 1;
        if (nextNum <= LEVELS.length) {
            const nl = LEVELS[nextNum - 1];
            levelSubEl.textContent = "Next: Level " + nextNum + " / " + LEVELS.length + " (curated) · " + nl.rivals.length +
                " rival(s) · blinds " + nl.sb + "/" + nl.bb + " · starting stack " + nl.playerChips + ".";
        } else if (S.level.num === LEVELS.length) {
            levelSubEl.textContent = "Campaign complete! Level 101+ is Endless mode: fair random scenarios with rising blinds. Your stack carries over with a guaranteed floor.";
        } else {
            levelSubEl.textContent = "Endless mode: next random fair scenario with rising pressure. Your stack carries over with a guaranteed floor.";
        }
        if (S.over) {
            if (online) {
                const iWon = S.over.winSeat === mySeat;
                overTitleEl.textContent = iWon ? "You win the match!"
                    : (S.players[S.over.winSeat] ? S.players[S.over.winSeat].name + " wins the match" : "Match over");
                overSubEl.textContent = "Hands played: " + S.handNum + ". A rematch redraws seats and the button.";
                overTitleEl.className = "pk-ovtitle " + (iWon ? "pk-good" : "pk-bad");
            } else {
                overTitleEl.textContent = "You busted";
                overSubEl.textContent = (S.over.reason || "") + " Reached level " + S.level.num + " · " +
                    S.handNum + " hands · best level " + best + ".";
                overTitleEl.className = "pk-ovtitle pk-bad";
            }
        }
        let ov = null;
        if (helpOpen) ov = "help";
        else if (cheatsOpen && !online) ov = "cheats";
        else if (paused && !online) ov = "pause";
        else if (S.phase === "idle") ov = "start";
        else if (S.phase === "levelEnd") ov = "level";
        else if (S.phase === "over") ov = "over";
        setOv(ov);
        restartBtn.hidden = online && !room.isHost;
        cheatsBtn.hidden = online;
        pauseBtn.disabled = online;
        const pLabel = pauseBtn.querySelector(".gui-btn-label");
        if (pLabel) pLabel.textContent = paused ? "Resume" : "Pause";
        pauseBtn.setAttribute("aria-label", paused ? "Resume" : "Pause");
        pauseBtn.title = paused ? "Resume (P)" : "Pause (P)";
    }

    function renderCheats(S) {
        if (online) return;
        cheatRows.forEach((row) => {
            const on = !!S.cheats[row.dataset.cheat];
            row.classList.toggle("on", on);
            const em = row.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
        });
        forceFoldBtn.disabled = !(S.phase === "betting" && inHandP(S.players[0]));
        addChipsBtn.disabled = S.phase === "over";
    }

    function renderStatus(S, mySeat) {
        let txt = "Ready", col = "#94a3b8";
        if (S.phase === "betting") {
            if (S.turnIdx === mySeat) { txt = "Your turn"; col = "#059669"; }
            else { txt = (S.players[S.turnIdx] ? S.players[S.turnIdx].name : "Opponent") + " thinking"; col = "#d97706"; }
        } else if (S.phase === "dealing" || S.phase === "reveal") { txt = "Dealing"; col = "#d97706"; }
        else if (S.phase === "showdown") { txt = "Showdown"; col = "#4f46e5"; }
        else if (S.phase === "handEnd") { txt = "Hand over"; col = "#64748b"; }
        else if (S.phase === "levelEnd") { txt = "Level cleared"; col = "#059669"; }
        else if (S.phase === "over") {
            const win = online ? (S.over && S.over.winSeat === mySeat) : (S.over && S.over.win);
            txt = win ? "You win" : "Game over";
            col = win ? "#059669" : "#dc2626";
        }
        statusEl.textContent = (online ? (room.isHost ? "Host · " : "Guest · ") : "") + txt;
        dotEl.style.background = col;
    }

    function render() {
        const S = game.state;
        if (!S) {
            setOv("wait");
            waitSubEl.textContent = roomData ? "Connected - waiting for the host to deal." : "Connecting to room...";
            statusEl.textContent = "Waiting for host...";
            dotEl.style.background = "#94a3b8";
            return;
        }
        const mySeat = mySeatOf(S);
        const meP = S.players[mySeat];
        const pot = S.players.reduce((s, p) => s + p.contributed, 0);
        hudLevel.textContent = online ? "Match" : "Lv " + S.level.num;
        hudBlinds.textContent = S.level.sb + "/" + S.level.bb;
        hudHand.textContent = String(S.handNum);
        hudChips.textContent = String(meP.chips);
        hudPot.textContent = String(pot);
        hudBest.textContent = String(best);
        bestPill.hidden = online;
        cheatBadge.hidden = online ||
            !(S.cheatsUsed || S.cheats.peek || S.cheats.rig || S.cheats.timid || S.cheats.turbo);
        const sig = S.players.map((p) => p.name + (p.ai ? "a" : "h")).join("|") + ":" + mySeat;
        if (sig !== structureSig) { structureSig = sig; buildSeats(S, mySeat); }
        for (let i = 0; i < S.players.length; i++) if (i !== mySeat) renderOpp(i, S);
        renderMe(mySeat, S);
        renderComm(S, pot);
        renderLog(S);
        renderBanner(S);
        renderControls(S, mySeat, pot);
        renderOverlays(S, mySeat);
        renderCheats(S);
        renderStatus(S, mySeat);
    }

    /* ---------- actions & events ---------- */
    function submitAction(a) {
        if (online && !room.isHost) { room.sendAction(a).catch(console.warn); return; }
        game.applyAction(a, playerIndex);
    }
    function updateRaiseLabel(S) {
        labelOf(btnRaise).textContent = S.curBet > 0 ? "Raise to " + raiseVal : "Bet " + raiseVal;
    }
    function setRaise(kind) {
        const S = game.state;
        if (!S) return;
        const L = legalMoves(S, mySeatOf(S));
        let v;
        if (kind === "min") v = L.minTo;
        else if (kind === "half") v = S.curBet + Math.max(S.minRaise, Math.round(L.pot * 0.5));
        else if (kind === "pot") v = S.curBet + Math.max(S.minRaise, L.pot);
        else v = L.maxTo;
        raiseVal = Math.min(L.maxTo, Math.max(L.minTo, v));
        slider.value = String(raiseVal);
        updateRaiseLabel(S);
    }

    function handleClick(e) {
        if (e.target.closest("[data-exit]")) { onExit(); return; }
        if (e.target.closest("[data-help]")) { toggleHelp(); return; }
        if (e.target.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (e.target.closest("[data-cheats]")) { toggleCheats(); return; }
        if (e.target.closest("[data-pause]")) { setPaused(); return; }
        if (e.target.closest("[data-restart]")) { restartGame(); return; }
        const cheatRow = e.target.closest("[data-cheat]");
        if (cheatRow) {
            const on = !cheatRow.classList.contains("on");
            cheatRow.classList.toggle("on", on);
            const em = cheatRow.querySelector("em");
            if (em) em.textContent = on ? "ON" : "OFF";
            game.setCheat(cheatRow.dataset.cheat, on);
            return;
        }
        const b = e.target.closest("button");
        if (!b || b.disabled) return;
        const act = b.dataset.act;
        if (!act) return;
        if (act === "help") { toggleHelp(); return; }
        if (act === "cheats") { toggleCheats(); return; }
        if (act === "closeov") { helpOpen = false; cheatsOpen = false; render(); return; }
        if (act === "resume") { setPaused(false); return; }
        if (uiBlocked()) return;
        if (act === "start") submitAction({ t: "start" });
        else if (act === "restart") restartGame();
        else if (act === "next") submitAction({ t: "next" });
        else if (act === "level") submitAction({ t: "level" });
        else if (act === "fold" || act === "call" || act === "allin") submitAction({ t: "act", kind: act });
        else if (act === "raise") submitAction({ t: "act", kind: "raise", to: raiseVal });
        else if (act === "preset") setRaise(b.dataset.set);
        else if (act === "addchips") game.addChips();
        else if (act === "forcefold") game.forceFold();
    }
    function handleInput(e) {
        if (e.target === slider) {
            raiseVal = Number(slider.value) || 0;
            const S = game.state;
            if (S) updateRaiseLabel(S);
        }
    }
    function handleWheel(e) {
        if (e.target !== slider || raiseLine.hidden) return;
        e.preventDefault();
        const S = game.state;
        if (!S) return;
        const L = legalMoves(S, mySeatOf(S));
        const step = Math.max(1, Math.round(S.level.sb / 2)) * (e.shiftKey ? 10 : 1);
        raiseVal = Math.min(L.maxTo, Math.max(L.minTo, raiseVal + (e.deltaY < 0 ? step : -step)));
        slider.value = String(raiseVal);
        updateRaiseLabel(S);
    }
    function handleKey(e) {
        if (!e.key || e.repeat) return;
        const t = e.target;
        const tag = t && t.tagName ? t.tagName.toUpperCase() : "";
        if (tag === "TEXTAREA" || (tag === "INPUT" && t !== slider) || (t && t.isContentEditable)) return;
        const k = e.key.toLowerCase();
        /* Priority: help -> cheats -> pause -> Escape -> game actions. */
        if (k === "h" || e.key === "?") { toggleHelp(); e.preventDefault(); return; }
        if (k === "c" && !online && !helpOpen) { toggleCheats(); e.preventDefault(); return; }
        if (k === "p" && !online && !helpOpen && !cheatsOpen) { setPaused(); e.preventDefault(); return; }
        if (k === "escape") {
            if (helpOpen) toggleHelp(false);
            else if (cheatsOpen) toggleCheats(false);
            else if (paused) setPaused(false);
            e.preventDefault();
            return;
        }
        if (uiBlocked()) return;
        if (k === "x" && !online) { toggleCheats(); e.preventDefault(); return; } /* legacy alias */
        if (k === "r") { restartGame(); e.preventDefault(); return; }
        const S = game.state;
        if (!S) return;
        const mySeat = mySeatOf(S);
        if (S.phase === "betting" && S.turnIdx === mySeat) {
            const L = legalMoves(S, mySeat);
            if (k === "f") { e.preventDefault(); submitAction({ t: "act", kind: "fold" }); }
            else if (k === "q") { e.preventDefault(); submitAction({ t: "act", kind: "call" }); }
            else if (k === "b") { if (L.canRaise) { e.preventDefault(); submitAction({ t: "act", kind: "raise", to: raiseVal }); } }
            else if (k === "a") { e.preventDefault(); submitAction({ t: "act", kind: "allin" }); }
            else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                if (t === slider) return; /* native range handling */
                if (L.canRaise) {
                    e.preventDefault();
                    const step = Math.max(1, Math.round(S.level.sb / 2)) * (e.shiftKey ? 10 : 1);
                    raiseVal = Math.min(L.maxTo, Math.max(L.minTo, raiseVal + (e.key === "ArrowRight" ? step : -step)));
                    slider.value = String(raiseVal);
                    updateRaiseLabel(S);
                }
            }
        } else if (S.phase === "handEnd" && (k === "n" || e.code === "Space" || k === "enter")) {
            e.preventDefault(); submitAction({ t: "next" });
        } else if (S.phase === "idle" && (k === "enter" || e.code === "Space")) {
            e.preventDefault(); submitAction({ t: "start" });
        } else if (S.phase === "levelEnd" && (k === "n" || k === "enter" || e.code === "Space")) {
            e.preventDefault(); submitAction({ t: "level" });
        } else if (S.phase === "over" && (k === "enter" || e.code === "Space")) {
            e.preventDefault(); submitAction({ t: "start" });
        }
    }

    root.addEventListener("click", handleClick);
    root.addEventListener("input", handleInput);
    root.addEventListener("wheel", handleWheel, { passive: false });
    document.addEventListener("keydown", handleKey);

    /* ---------- room wiring (template contract) ---------- */
    const offs = [];
    if (online) {
        offs.push(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            game.init(); /* publish() sends the initial canonical state */
            offs.push(room.onAction((action) => game.applyAction(action, 1)));
        } else {
            offs.push(room.onState((nextState) => { game.setState(nextState); render(); }));
            room.sendAction({ t: "hello", name: playerName }).catch(console.warn);
            render();
        }
    } else {
        game.init(); /* local AI mode — no room/database needed */
    }

    return {
        destroy() {
            clearTimers();
            root.removeEventListener("click", handleClick);
            root.removeEventListener("input", handleInput);
            root.removeEventListener("wheel", handleWheel);
            document.removeEventListener("keydown", handleKey);
            offs.forEach((fn) => { if (typeof fn === "function") fn(); });
            removeGameStyle(META.id);
            root.replaceChildren();
        },
    };
}

/* exposed for unit tests / tooling (not used by the app) */
export const _test = {
    makeDeck, shuffle, eval5, evalBest, compareHands,
    holeStrength, strengthOf, aiDecide, AI_STYLES, AI_POOL,
    LEVELS, getCampaignLevel, genEndlessLevel, cloneLevel,
    genLevel, computePots, legalMoves, createGame,
    CAMPAIGN_BEST_KEY, LEGACY_PROGRESS_KEYS,
};