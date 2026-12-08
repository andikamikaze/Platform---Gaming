/* ==== GAME: whack-a-mole.js ==== */
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- whack-a-mole (.wam-) ---- */
.game-app[data-wam].game-fill > .game-panel.wam-panel[data-board],
.game-app.wam.game-fill > .game-panel.wam-panel[data-board]{
  position:relative;display:flex;flex:1 1 auto;min-height:0;width:100%;
  padding:0;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;
  background:linear-gradient(180deg,#dff3c8 0%,#b7d98a 100%);
}
.game-app[data-wam].game-fill > .game-panel.wam-panel[data-board]:has(.gui-ov:not([hidden])),
.game-app.wam.game-fill > .game-panel.wam-panel[data-board]:has(.gui-ov:not([hidden])){
  flex:0 0 auto;min-height:min(70dvh,620px);
}
.wam .wam-board{display:block;width:100%;height:100%;flex:1 1 auto;min-height:0;touch-action:manipulation;user-select:none}
.wam .wam-bg{fill:transparent}
.wam .wam-pit{fill:#5b3a29}
.wam .wam-lip{fill:#7a5235}
.wam .wam-rim{fill:none;stroke:#4a2f21;stroke-width:2.5}
.wam .wam-mole-body{fill:#8b5e3c;stroke:#5c3a24;stroke-width:2}
.wam .wam-mole-belly{fill:#c49a6c}
.wam .wam-mole-eye{fill:#2b2118}
.wam .wam-mole-nose{fill:#d9777c;stroke:#8b3a3a;stroke-width:1.2}
.wam .wam-dizzy{fill:none;stroke:#2b2118;stroke-width:2.2;stroke-linecap:round}
.wam .wam-doll-body{fill:#f9a8d4;stroke:#be185d;stroke-width:2}
.wam .wam-doll-ear{fill:#f9a8d4;stroke:#be185d;stroke-width:2}
.wam .wam-doll-ear-in{fill:#fbcfe8}
.wam .wam-doll-eye{fill:#1f2937}
.wam .wam-doll-stitch{fill:none;stroke:#831843;stroke-width:1.8;stroke-linecap:round}
.wam .wam-doll-heart{fill:#fb7185;stroke:#be123c;stroke-width:1.2}
.wam .wam-key{fill:rgba(55,65,81,.55);font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;pointer-events:none}
.wam .wam-tag{font:800 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;text-anchor:middle;letter-spacing:.04em;pointer-events:none}
.wam .wam-tag.m{fill:#92400e}
.wam .wam-tag.d{fill:#9d174d}
.wam .wam-hitzone{fill:transparent;cursor:pointer}
.wam .wam-board.is-waiting .wam-hitzone{cursor:default}
.wam .wam-board.is-reveal .wam-tag{opacity:1}
.wam .wam-toast{
  position:absolute;left:50%;top:12px;transform:translateX(-50%) translateY(-8px);
  padding:8px 14px;border-radius:999px;background:rgba(17,24,39,.88);color:#fff;
  font:700 12px/1.2 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:3;white-space:nowrap;
}
.wam .wam-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.wam .game-status-dot{width:8px;height:8px;border-radius:50%;background:var(--gui-muted);display:inline-block;flex:none}
.wam .game-status-dot.live{background:var(--gui-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--gui-green) 20%,transparent)}
.wam .game-status-dot.warn{background:var(--gui-amber)}
.wam .wam-pips-chip{gap:4px}
.wam .wam-pips-chip i{width:10px;height:10px;border-radius:50%;border:1px solid var(--gui-line);background:var(--gui-surface-soft);display:inline-block}
.wam .wam-pips-chip i.on{background:var(--gui-red,#dc2626);border-color:var(--gui-red,#dc2626)}
.wam .wam-big{font:800 clamp(32px,6vw,52px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);text-align:center;margin:4px 0 10px;font-variant-numeric:tabular-nums}
.wam .wam-final{display:flex;justify-content:center;margin:8px 0 12px}
.wam .wam-final-score{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 20px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft);min-width:160px}
.wam .wam-final-score span{font:700 10px/1 ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted)}
.wam .wam-final-score b{font:800 clamp(28px,5vw,40px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink);font-variant-numeric:tabular-nums}
.wam .gui-body .sub{margin:0 0 10px;color:var(--gui-muted);font:600 12px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wam .gui-body .sub:last-child{margin-bottom:0}

/* Touch pad for whack-a-mole */
.wam .wam-pad-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:min(100%,320px);margin:0 auto}
.wam .wam-pad-btn{
  min-height:52px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface);
  color:var(--gui-ink);font:800 18px/1 ui-monospace,SFMono-Regular,Menlo,monospace;cursor:pointer;touch-action:manipulation;
}
.wam .wam-pad-btn:hover:not(:disabled){border-color:var(--gui-accent);color:var(--gui-accent);background:var(--gui-accent-soft)}
.wam .wam-pad-btn:disabled{opacity:.45;cursor:default}
.wam .gui-pad{display:none}
.wam.touch .gui-pad{display:block}

@media (max-width:640px){
  .game-app[data-wam].game-fill > .game-panel.wam-panel[data-board],
  .game-app.wam.game-fill > .game-panel.wam-panel[data-board]{min-height:280px}
  .game-app[data-wam].game-fill > .game-panel.wam-panel[data-board]:has(.gui-ov:not([hidden])),
  .game-app.wam.game-fill > .game-panel.wam-panel[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,560px)}
  .wam .wam-key{font-size:10px}
  .wam .wam-pad-btn{min-height:48px;font-size:16px}
}
@media (prefers-reduced-motion:reduce){
  .wam .wam-toast,.wam .wam-pad-btn{transition:none !important}
}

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
.wam [data-time].is-low{color:var(--gui-red,#dc2626);font-weight:800}
`;

/*
  Whack A Mole — singleplayer score chase.
  - Template baru: export META + export mount(root, context).
  - Setelah edit: node tools/build-games-manifest.mjs
*/

export const META = {
  id: "whack-a-mole", // harus sama dengan nama file (tanpa .js)
  name: "Whack A Mole",
  category: "action",
  catLabel: "Action",
  desc: "Whack the moles, spare the dolls. 100 handcrafted levels plus endless waves after level 100.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="24" cy="38" rx="17" ry="6"/><path d="M12 38v-8a12 9 0 0 1 24 0v8"/><circle cx="19" cy="26" r="1.6" fill="currentColor" stroke="none"/><circle cx="29" cy="26" r="1.6" fill="currentColor" stroke="none"/><path d="M21 31h6"/></svg>',
  bg: ["#fde68a", "#fbbf24"],
  bestKey: "whackAMoleBest_v2",
};

/* ================= pure rules & level generator ================= */

const GAME = {
  TARGET: 300,        // fallback score target (campaign levels define their own goal)
  HIT: 10,            // mole points
  DECOY: -15,         // doll penalty
  MISS_LIMIT: 6,      // fallback empty whacks per wave
  MAX_LEVEL: 10,      // wave-generator difficulty cap
  RISE: 0.14,
  SINK: 0.18,
  HIT_K: 0.5,         // mole must be >=50% risen to count
};

/* ================= campaign: 100 predefined levels + endless 101+ ================= */
const CAMPAIGN_LEVELS = 100;
const LEVEL_SCHEMA = 1;
const CAMPAIGN_KEY = "whackAMoleCampaignV1";
const LEGACY_KEYS = ["whackAMoleBest"];

/* Curated bands: [from, to, waveDiff, missLimit, goalPct0, goalStep, baseName].
 * goalPct = share of the wave's possible mole points you must score to clear the level. */
const LEVEL_BANDS = [
  [1, 10, 1, 6, 40, 1, "Pemanasan"],
  [11, 20, 2, 6, 50, 0.5, "Lubang Ganda"],
  [21, 40, 3, 5, 55, 0.25, "Boneka Nakal"],
  [41, 60, 4, 5, 60, 0.15, "Refleks Kilat"],
  [61, 80, 5, 4, 63, 0.15, "Mol Gila"],
  [81, 100, 6, 3, 66, 0.2, "Palu Baja"],
];
const LEVELS = [];
for (const [from, to, diff, miss, g0, gs, base] of LEVEL_BANDS) {
  for (let n = from; n <= to; n++) {
    LEVELS.push({ id: n, name: base + " " + (n - from + 1), diff, missLimit: miss, goalPct: Math.round((g0 + (n - from) * gs) * 100) / 100 });
  }
}

function generateEndlessLevel(n) {
  const k = n - CAMPAIGN_LEVELS; // 1-based endless index
  let s = (n * 2654435761) >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    id: n, name: "Endless " + k, endless: true,
    diff: clamp(6 + Math.floor(k / 5), 1, GAME.MAX_LEVEL),
    missLimit: Math.max(2, 3 - Math.floor(k / 20)),
    goalPct: Math.min(80, 66 + Math.floor(k / 8) + Math.floor(r() * 2) * 0.5),
  };
}
function levelDef(n) {
  const num = Math.max(1, n | 0);
  return num <= CAMPAIGN_LEVELS ? LEVELS[num - 1] : generateEndlessLevel(num);
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && d.schema === LEVEL_SCHEMA) return { schema: LEVEL_SCHEMA, unlocked: clamp(d.unlocked | 0 || 1, 1, 99999) };
    }
  } catch (e) { /* storage unavailable */ }
  return { schema: LEVEL_SCHEMA, unlocked: 1 };
}
function saveProgress(p) {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({ schema: LEVEL_SCHEMA, unlocked: clamp(p.unlocked | 0 || 1, 1, 99999) })); } catch (e) { /* storage unavailable */ }
}
function clearLegacyProgress() {
  try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch (e) { /* storage unavailable */ }
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = (v) => Math.round(v * 100) / 100;

/* deterministic RNG (same seed -> same level layout) */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const evStart = (e) => e.t;
const evEnd = (e) => e.t + GAME.RISE + e.up;

function maxConcurrent(evs) {
  const pts = [];
  for (const e of evs) { pts.push([evStart(e), 1], [evEnd(e), -1]); }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  let cur = 0, mx = 0;
  for (const p of pts) { cur += p[1]; if (cur > mx) mx = cur; }
  return mx;
}

function holeBusy(evs, hole, t, up) {
  const s = t, en = t + GAME.RISE + up;
  for (const e of evs) {
    if (e.hole !== hole) continue;
    if (s < evEnd(e) && evStart(e) < en) return true;
  }
  return false;
}

/* greedy "perfect human" simulator: reaction 0.26s, move cost 0.16s */
function simulatePerfect(evs) {
  const moles = evs.filter((e) => e.kind === "m").sort((a, b) => a.t - b.t);
  let busy = 0, hits = 0;
  for (const e of moles) {
    const at = Math.max(e.t + GAME.RISE + 0.26, busy);
    if (at <= evEnd(e) - 0.02) { hits++; busy = at + 0.16; }
  }
  return hits;
}

function shuffledHoles(rng) {
  const h = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = 8; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [h[i], h[j]] = [h[j], h[i]];
  }
  return h;
}

/* always-finishable fallback layout (single mole at a time, fixed rhythm) */
function fallbackLevel(L) {
  const total = 8 + 2 * L + Math.min(1 + L, 5);
  const cycle = [4, 0, 8, 2, 6, 1, 7, 3, 5];
  const evs = [];
  let t = 0.85;
  for (let i = 0; i < total; i++) {
    t += i % 5 === 4 ? 1.05 : 0.95;
    evs.push({ id: evs.length, t: r2(t), hole: cycle[i % 9], kind: i % 5 === 4 ? "d" : "m", up: 1.05 });
  }
  const moles = evs.filter((e) => e.kind === "m").length;
  const last = evs[evs.length - 1];
  return {
    events: evs,
    duration: r2(last.t + GAME.RISE + last.up + GAME.SINK + 0.45),
    moleCount: moles, decoyCount: evs.length - moles,
    par: Math.round(moles * 6), maxUp: 1.05,
  };
}

/* random level generator — validated solvable before it is accepted */
function generateLevel(level, seed) {
  const L = clamp(level, 1, GAME.MAX_LEVEL);
  const moleQ = 8 + 2 * L;
  const decoyQ = Math.min(1 + L, 5);
  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = mulberry32((seed + attempt * 7919) >>> 0);
    const kinds = [];
    for (let i = 0; i < moleQ; i++) kinds.push("m");
    for (let i = 0; i < decoyQ; i++) kinds.push("d");
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    if (kinds[0] !== "m") { // first pop is always a mole (teach the player)
      const k = kinds.indexOf("m");
      [kinds[0], kinds[k]] = [kinds[k], kinds[0]];
    }
    const baseGap = clamp(0.94 - 0.075 * L, 0.42, 2);
    const baseUp = clamp(1.34 - 0.11 * L, 0.58, 2);
    let t = 0.85, prev = -1;
    const evs = [];
    for (const kind of kinds) {
      t += baseGap * (0.8 + rng() * 0.55);
      const up = r2(baseUp * (0.9 + rng() * 0.3));
      const order = shuffledHoles(rng);
      for (let tries = 0; tries < 26; tries++) {
        let hole = -1;
        for (const c of order) { if (c !== prev && !holeBusy(evs, c, t, up)) { hole = c; break; } }
        if (hole < 0) for (const c of order) { if (!holeBusy(evs, c, t, up)) { hole = c; break; } }
        if (hole < 0) { t += 0.25; continue; }
        const cand = { id: evs.length, t: r2(t), hole, kind, up };
        if (maxConcurrent(evs.concat([cand])) <= 2) { evs.push(cand); prev = hole; break; }
        t += 0.22; // never more than 2 moles up at once -> humanly clearable
      }
    }
    const moles = evs.filter((e) => e.kind === "m").length;
    if (!evs.length || moles < moleQ - 2) continue;
    const last = evs[evs.length - 1];
    const duration = r2(last.t + GAME.RISE + last.up + GAME.SINK + 0.45);
    const sim = simulatePerfect(evs);
    if (duration <= 20 && sim >= Math.ceil(moles * 0.7)) {
      return {
        events: evs, duration,
        moleCount: moles, decoyCount: evs.length - moles,
        par: Math.round(moles * 6),
        maxUp: Math.max(...evs.map((e) => e.up)),
      };
    }
  }
  return fallbackLevel(L);
}

let uidCounter = 0; // unique SVG clip ids per mount (fixes id-collision bug)

/* ================= mount ================= */

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"whack-a-mole"), GAME_CSS);
  clearLegacyProgress();
  const { onExit = () => {}, category = META.category } = context;
  let state = null;

  const uid = ++uidCounter;
  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };

  /* ---------- local runtime ---------- */
  const SLOWMO = 0.55, LONGUP = 2.2;
  const cheats = { slowmo: false, longup: false, auto: false, shield: false, reveal: false };
  let cheatsOpen = false, paused = false, autoPaused = false;
  let helpOpen = true; // "How to play" muncul lebih dulu setiap kali masuk game
  let padOn = typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches;
  let raf = 0, lastT = 0, phaseClock = 0, prevPhase = "";
  let waveElapsed = 0, waveStartPerf = 0, waveSeenId = -1, spritesHidden = false;
  let waveKey = "", waveData = null;
  let autoPlan = [];
  let resolvedLocal = {};           // eid -> local wave time when first seen
  let seenHitSeq = 0, seenMissSeq = 0;
  let lastToastLevel = 0, newBest = false, toastTimer = 0;
  let waveSeq = 0;
  const timers = new Set();
  const fx = [];

  /* ---------- shell (UI kit) ---------- */
  const ui = createGameShell(root, {
    prefix: "wam",
    boardClass: "wam-panel",
    category,
    hud: { hiddenChips: ["level", "score", "hp", "lives", "combo"] },
    info: [
      { raw: '<span class="gui-chip"><i class="game-status-dot" data-status-dot></i><span data-status>Ready</span></span>' },
      { raw: '<span class="gui-chip">SCORE <b data-score>0</b></span>' },
      { raw: '<span class="gui-chip"><span data-time>—</span>s</span>' },
      { raw: '<span class="gui-chip">LEVEL <b data-level>1/' + CAMPAIGN_LEVELS + '</b></span>' },
      { raw: '<span class="gui-chip wam-pips-chip" data-pips title="Misses this wave">' + '<i></i>'.repeat(GAME.MISS_LIMIT) + '</span>' },
      { raw: '<span class="gui-chip">BEST <b data-besthud>0</b></span>' },
    ],
    controls: [
      { label: "Pad", icon: "gamepad2", attrs: ' data-act="pad-toggle" data-pad-toggle aria-pressed="false"' },
    ],
    board: {
      type: "builder",
      build(board, { mk: hmk }) {
        const svg = hmk("svg", { class: "wam-board", "data-svg": "", viewBox: "0 0 480 396", preserveAspectRatio: "xMidYMid meet", "aria-label": "Whack A Mole board" }, board);
        hmk("rect", { class: "wam-bg", x: 1, y: 1, width: 478, height: 394, rx: 14 }, svg);
        hmk("g", { "data-field": "" }, svg);
        hmk("g", { "data-fx": "" }, svg);
        hmk("div", { class: "wam-toast", "data-toast": "", "aria-live": "polite" }, board);
        return { svg };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          {
            title: "Targets",
            items: [
              "Mole (brown, round head) gives +" + GAME.HIT + " points. It must be at least halfway out.",
              "Decoy doll (pink, ears and button eyes) gives " + GAME.DECOY + " points. Let it sink.",
              "Whacking an empty hole is a miss. " + GAME.MISS_LIMIT + " misses end the current wave.",
            ],
          },
          {
            title: "Run",
            items: [
              "Clear waves and build your score. 100 handcrafted levels, then endless waves from level 101.",
              "Each level has a goal: score enough mole points in that wave. Miss too many holes and the wave ends early.",
              "Try to beat your best score.",
            ],
          },
          {
            title: "Controls",
            items: [
              "Holes map to <span class=\"gui-kbd\">1</span>–<span class=\"gui-kbd\">9</span> (reading order) or numpad <span class=\"gui-kbd\">7 8 9 / 4 5 6 / 1 2 3</span>.",
              '<span class="gui-kbd">Space</span> start/continue · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">H</span> help · <span class="gui-kbd">Esc</span> close',
            ],
          },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheats-close",
        paragraphs: ["Any cheat disables best-score saving for this run."],
        toggles: [
          { key: "cheat", value: "slowmo", label: "Slow motion" },
          { key: "cheat", value: "longup", label: "Long uptime" },
          { key: "cheat", value: "auto", label: "Auto-whack" },
          { key: "cheat", value: "shield", label: "Doll shield" },
          { key: "cheat", value: "reveal", label: "X-ray tags" },
        ],
        cardActions: [
          { key: "cheatcmd", value: "score", label: "+100 pts" },
          { key: "cheatcmd", value: "win", label: "Instant win" },
          { key: "cheatcmd", value: "reset", label: "Reset all" },
        ],
        note: "Cheats apply immediately",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      result: {
        title: '<span data-restitle>Wave complete</span>',
        body: '<div class="wam-big" data-resgain>+0</div><p class="sub" data-resstats></p>',
        primary: "Continue", primaryAction: "next",
      },
      over: {
        title: '<span data-overtitle>Run complete</span>',
        body: '<p class="sub" data-oversub></p><div class="wam-final" data-overfinal></div><p class="sub" data-overstats></p>' +
          '<span class="gui-badge" data-overcheat hidden>Cheats used — score not saved</span>' +
          '<p class="sub" data-overbest hidden></p>',
        primary: "Play again", primaryAction: "rematch",
      },
    },
    pad: {
      build(padEl, { mk: hmk }) {
        const grid = hmk("div", { class: "wam-pad-grid", "data-pad": "" }, padEl);
        for (let i = 0; i < 9; i++) {
          hmk("button", { class: "wam-pad-btn", type: "button", "data-pad": String(i), "aria-label": "Whack hole " + (i + 1), text: String(i + 1) }, grid);
        }
      },
    },
  });

  /* ---------- refs ---------- */
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => root.querySelectorAll(s);
  const fieldG = $("[data-field]"), fxG = $("[data-fx]"), boardSvg = $("[data-svg]");
  const statusEl = $("[data-status]"), statusDot = $("[data-status-dot]");
  const timeEl = $("[data-time]"), levelEl = $("[data-level]"), scoreEl = $("[data-score]");
  const bestHudEl = $("[data-besthud]"), pipsEl = $("[data-pips]"), toastEl = $("[data-toast]");
  const padEl = $("[data-pad]"), padToggle = $("[data-pad-toggle]");
  const ov = {
    result: $('[data-ov="result"]'),
    over: $('[data-ov="over"]'),
    pause: $('[data-ov="pause"]'),
    help: $('[data-ov="help"]'),
    cheats: $('[data-ov="cheats"]'),
  };

  /* ---------- build holes ---------- */
  const COLS = [96, 240, 384], ROWS = [92, 204, 316], RX = 52, RY = 16;
  const holes = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const i = r * 3 + c, cx = COLS[c], cy = ROWS[r];
      const g = mk("g", {});
      const clipId = "wam-" + uid + "-clip-" + i;
      const clip = mk("clipPath", { id: clipId });
      clip.appendChild(mk("rect", { x: cx - 58, y: 0, width: 116, height: cy }));
      g.appendChild(clip);
      g.appendChild(mk("ellipse", { class: "wam-pit", cx, cy, rx: RX, ry: RY }));
      const wrap = mk("g", { "clip-path": "url(#" + clipId + ")" });
      const moleT = mk("g", {});
      const moleG = mk("g", { style: "display:none" });
      moleG.appendChild(mk("path", { class: "wam-mole-body", d: "M-24 -34 A24 24 0 0 1 24 -34 L24 34 L-24 34 Z" }));
      moleG.appendChild(mk("ellipse", { class: "wam-mole-belly", cx: 0, cy: 6, rx: 13, ry: 16 }));
      const faceN = mk("g", {});
      faceN.appendChild(mk("circle", { class: "wam-mole-eye", cx: -9, cy: -30, r: 2.6 }));
      faceN.appendChild(mk("circle", { class: "wam-mole-eye", cx: 9, cy: -30, r: 2.6 }));
      faceN.appendChild(mk("circle", { class: "wam-mole-nose", cx: 0, cy: -22, r: 3 }));
      moleG.appendChild(faceN);
      const faceD = mk("g", { style: "display:none" });
      faceD.appendChild(mk("path", { class: "wam-dizzy", d: "M-12 -33 l6 6 M-6 -33 l-6 6" }));
      faceD.appendChild(mk("path", { class: "wam-dizzy", d: "M6 -33 l6 6 M12 -33 l-6 6" }));
      faceD.appendChild(mk("path", { class: "wam-dizzy", d: "M-6 -20 q3 -3 6 0 q3 3 6 0" }));
      moleG.appendChild(faceD);
      const dollG = mk("g", { style: "display:none" });
      dollG.appendChild(mk("circle", { class: "wam-doll-ear", cx: -16, cy: -52, r: 9 }));
      dollG.appendChild(mk("circle", { class: "wam-doll-ear", cx: 16, cy: -52, r: 9 }));
      dollG.appendChild(mk("circle", { class: "wam-doll-ear-in", cx: -16, cy: -52, r: 4 }));
      dollG.appendChild(mk("circle", { class: "wam-doll-ear-in", cx: 16, cy: -52, r: 4 }));
      dollG.appendChild(mk("path", { class: "wam-doll-body", d: "M-24 -34 A24 24 0 0 1 24 -34 L24 34 L-24 34 Z" }));
      dollG.appendChild(mk("circle", { class: "wam-doll-eye", cx: -9, cy: -30, r: 3.5 }));
      dollG.appendChild(mk("circle", { class: "wam-doll-eye", cx: 9, cy: -30, r: 3.5 }));
      dollG.appendChild(mk("path", { class: "wam-doll-stitch", d: "M-11 -32 l4 4 M-7 -32 l-4 4" }));
      dollG.appendChild(mk("path", { class: "wam-doll-stitch", d: "M7 -32 l4 4 M11 -32 l-4 4" }));
      dollG.appendChild(mk("path", { class: "wam-doll-stitch", "stroke-dasharray": "3 2", d: "M-8 -20 Q0 -14 8 -20" }));
      dollG.appendChild(mk("path", { class: "wam-doll-heart", d: "M0 10 C-6 2 -12 6 -8 12 L0 18 L8 12 C12 6 6 2 0 10 Z" }));
      moleT.appendChild(moleG);
      moleT.appendChild(dollG);
      wrap.appendChild(moleT);
      g.appendChild(wrap);
      g.appendChild(mk("path", { class: "wam-lip", d: "M" + (cx - RX) + " " + cy + " A" + RX + " " + RY + " 0 0 0 " + (cx + RX) + " " + cy + " Z" }));
      g.appendChild(mk("ellipse", { class: "wam-rim", cx, cy, rx: RX, ry: RY }));
      const key = mk("text", { class: "wam-key", x: cx, y: cy + 30 });
      key.textContent = String(i + 1);
      g.appendChild(key);
      const tag = mk("text", { class: "wam-tag", x: cx, y: cy - 62 });
      g.appendChild(tag);
      const zone = mk("ellipse", { class: "wam-hitzone", cx, cy: cy - 12, rx: 62, ry: 46, "data-hole": i });
      g.appendChild(zone);
      fieldG.appendChild(g);
      holes.push({ cx, cy, moleT, moleG, dollG, faceN, faceD, tag });
    }
  }

  /* ---------- helpers ---------- */
  const evUp = (e) => e.up * (cheats.longup ? LONGUP : 1);

  function waveInfo() {
    if (!state || !state.wave) return null;
    const key = state.wave.level + ":" + state.wave.seed;
    if (key !== waveKey) { waveKey = key; waveData = generateLevel(levelDef(state.wave.level).diff, state.wave.seed); }
    return waveData;
  }
  function waveDuration() {
    const info = waveInfo();
    if (!info) return 0;
    return info.duration + (cheats.longup ? (LONGUP - 1) * info.maxUp : 0);
  }
  function schedule(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }
  function clearTimers() { timers.forEach((id) => clearTimeout(id)); timers.clear(); }

  function readBest() {
    try { return Number(localStorage.getItem(META.bestKey)) || 0; } catch { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(META.bestKey, String(v)); } catch { /* storage unavailable */ }
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
  }

  /* ---------- fx ---------- */
  function popText(x, y, text, color) {
    const el = mk("text", { x, y, fill: color, "font-size": 20, "font-weight": 800, "font-family": "inherit", "text-anchor": "middle" });
    el.textContent = text;
    fxG.appendChild(el);
    fx.push({ t: 0, el, kind: "text", x, y });
  }
  function ring(x, y, color) {
    const el = mk("circle", { cx: x, cy: y, r: 6, fill: "none", stroke: color, "stroke-width": 3 });
    fxG.appendChild(el);
    fx.push({ t: 0, el, kind: "ring" });
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.t += dt;
      const k = p.t / 0.55;
      if (k >= 1) { p.el.remove(); fx.splice(i, 1); continue; }
      if (p.kind === "text") {
        p.el.setAttribute("y", (p.y - 32 * k).toFixed(1));
        p.el.setAttribute("opacity", (1 - k).toFixed(2));
      } else {
        p.el.setAttribute("r", (6 + 22 * k).toFixed(1));
        p.el.setAttribute("opacity", (1 - k).toFixed(2));
      }
    }
  }
  function processNetFx() {
    if (!state) return;
    const lh = state.lastHit;
    if (lh && lh.seq !== seenHitSeq) {
      seenHitSeq = lh.seq;
      const h = holes[lh.hole];
      if (lh.kind === "m") { popText(h.cx, h.cy - 58, "+" + GAME.HIT, "#059669"); ring(h.cx, h.cy - 26, "#d97706"); }
      else if (lh.kind === "d") { popText(h.cx, h.cy - 58, String(GAME.DECOY), "#dc2626"); ring(h.cx, h.cy - 26, "#dc2626"); }
      else { popText(h.cx, h.cy - 58, "SAFE", "#0284c7"); ring(h.cx, h.cy - 26, "#0284c7"); }
    }
    const lm = state.lastMiss;
    if (lm && lm.seq !== seenMissSeq) {
      seenMissSeq = lm.seq;
      const h = holes[lm.hole];
      popText(h.cx, h.cy - 58, "MISS", "#a8a29e");
    }
  }

  /* ---------- state & flow ---------- */
  function initialState() {
    return {
      phase: "ready", level: 1, score: 0,
      totals: { hits: 0, decoys: 0, misses: 0 },
      wave: null, resolved: {},
      waveHits: 0, waveDecoys: 0, waveMisses: 0, waveGain: 0,
      lastHit: null, lastMiss: null,
      won: false, winReason: "", cheated: false, seq: 0,
    };
  }

  function startRun() {
    clearTimers();
    state = initialState();
    state.phase = "turn";
    state.level = loadProgress().unlocked;
    newBest = false;
    lastToastLevel = 0;
    paused = false; autoPaused = false; cheatsOpen = false;
    fx.forEach((p) => p.el.remove()); fx.length = 0;
    beginWave();
  }

  function beginWave() {
    state.wave = { id: ++waveSeq, seed: (Math.random() * 0xffffffff) >>> 0, level: state.level };
    state.resolved = {};
    state.waveHits = 0; state.waveDecoys = 0; state.waveMisses = 0; state.waveGain = 0;
    state.lastHit = null; state.lastMiss = null;
    state.phase = "turn";
    resetWaveClock();
    render();
  }

  function endWave(reason) {
    if (!state || state.phase !== "turn") return;
    state.totals.hits += state.waveHits;
    state.totals.decoys += state.waveDecoys;
    state.totals.misses += state.waveMisses;
    state.phase = "turnResult";
    state.waveReason = reason || "time";
    render();
  }

  function advance() {
    if (!state || state.phase !== "turnResult") return;
    const def = levelDef(state.level);
    const need = Math.ceil(((waveData && waveData.moleCount) || 0) * GAME.HIT * def.goalPct / 100);
    if (state.waveGain >= need) {
      if (!state.cheated) {
        const p = loadProgress();
        if (p.unlocked < state.level + 1) { p.unlocked = state.level + 1; saveProgress(p); }
      }
      if (state.level === CAMPAIGN_LEVELS) toast("Level 100 selesai - Endless 101 dimulai!");
      else toast("Level " + state.level + " selesai!");
      state.level++;
      beginWave();
    } else {
      gameOver(false, "Level " + state.level + " gagal: butuh " + need + " poin, dapat " + Math.max(0, state.waveGain) + ". Coba lagi.");
    }
  }

  function gameOver(won, reason) {
    state.won = won;
    state.winReason = reason;
    state.phase = "gameOver";
    if (!state.cheated) {
      const prev = readBest();
      if (state.score > prev) { saveBest(state.score); newBest = true; }
    }
    render();
  }

  /* ---------- actions ---------- */
  function handleWhack(hole, at) {
    if (!state || state.phase !== "turn") return;
    hole = hole | 0;
    if (hole < 0 || hole > 8) return;
    at = clamp(Number(at) || 0, 0, waveDuration() + 0.5);
    const info = waveInfo();
    let found = null;
    for (const e of info.events) {
      if (e.hole !== hole || state.resolved[e.id]) continue;
      const s = e.t + GAME.RISE * GAME.HIT_K;
      const en = e.t + GAME.RISE + evUp(e) + GAME.SINK * 0.5;
      if (at >= s && at <= en) { found = e; break; }
    }
    if (found) {
      if (found.kind === "m") {
        state.resolved[found.id] = "hit";
        state.score += GAME.HIT;
        state.waveHits++; state.waveGain += GAME.HIT;
        state.lastHit = { hole, kind: "m", eid: found.id, seq: ++state.seq };
      } else if (cheats.shield) {
        state.resolved[found.id] = "shield";
        state.lastHit = { hole, kind: "s", eid: found.id, seq: ++state.seq };
      } else {
        state.resolved[found.id] = "decoy";
        state.score = Math.max(0, state.score + GAME.DECOY);
        state.waveDecoys++; state.waveGain += GAME.DECOY;
        state.lastHit = { hole, kind: "d", eid: found.id, seq: ++state.seq };
      }
    } else {
      state.waveMisses++;
      state.lastMiss = { hole, seq: ++state.seq };
      if (state.waveMisses >= levelDef(state.level).missLimit) { endWave("misses"); return; }
    }
    render();
  }

  function applyCheat(a) {
    if (!state) return;
    if (a.key === "score") {
      state.cheated = true;
      state.score += 100;
      toast("+100 (cheat)");
      render();
    } else if (a.key === "win") {
      state.cheated = true;
      state.score = Math.max(state.score, GAME.TARGET);
      gameOver(true, "Cheat victory");
    }
  }

  function tryWhack(hole) {
    if (!state || state.phase !== "turn" || paused || helpOpen || cheatsOpen) return;
    ring(holes[hole].cx, holes[hole].cy - 26, "#d6d3d1"); // instant local feedback
    handleWhack(hole, r2(waveElapsed));
  }

  /* ---------- auto-whack plan ---------- */
  function buildAutoPlan(info, fromT) {
    return info.events
      .filter((e) => e.kind === "m")
      .map((e) => ({ at: r2(e.t + GAME.RISE + 0.06), hole: e.hole }))
      .filter((p) => p.at > fromT)
      .sort((a, b) => a.at - b.at);
  }
  function runAuto() {
    if (!state || state.phase !== "turn" || paused || !cheats.auto) return;
    while (autoPlan.length && autoPlan[0].at <= waveElapsed) {
      const p = autoPlan.shift();
      handleWhack(p.hole, p.at);
      if (state.phase !== "turn") break;
    }
  }

  /* ---------- wave clock ---------- */
  function resetWaveClock() {
    waveSeenId = state.wave.id;
    waveElapsed = 0;
    waveStartPerf = performance.now();
    resolvedLocal = {};
    spritesHidden = false;
    const info = waveInfo();
    autoPlan = cheats.auto ? buildAutoPlan(info, 0) : [];
    if (state.level !== lastToastLevel) {
      if (state.level > 1) toast("Level " + state.level + " — faster moles, more dolls!");
      lastToastLevel = state.level;
    }
  }

  /* ---------- board drawing ---------- */
  function eventK(e, t, up) {
    if (t < e.t) return 0;
    if (t < e.t + GAME.RISE) return (t - e.t) / GAME.RISE;
    if (t < e.t + GAME.RISE + up) return 1;
    if (t < e.t + GAME.RISE + up + GAME.SINK) return 1 - (t - e.t - GAME.RISE - up) / GAME.SINK;
    return 0;
  }
  const moleY = (h, k) => h.cy + 80 - 74 * k;
  function drawBoard() {
    const info = waveInfo();
    if (!info) return;
    for (let i = 0; i < 9; i++) {
      const h = holes[i];
      let kind = null, k = 0, dizzy = false, shakeX = 0;
      for (const e of info.events) {
        if (e.hole !== i) continue;
        const res = state.resolved[e.id];
        if (res) {
          if (resolvedLocal[e.id] === undefined) resolvedLocal[e.id] = waveElapsed;
          const age = waveElapsed - resolvedLocal[e.id];
          if (age < 0.32) {
            kind = e.kind; k = 1 - age / 0.32;
            dizzy = res === "hit";
            if (res === "decoy") shakeX = Math.sin(age * 45) * 3 * (1 - age / 0.32);
          }
          continue;
        }
        const kk = eventK(e, waveElapsed, evUp(e));
        if (kk > 0) { kind = e.kind; k = kk; }
      }
      if (!kind) {
        h.moleG.style.display = "none";
        h.dollG.style.display = "none";
        h.tag.textContent = "";
        continue;
      }
      h.moleT.setAttribute("transform", "translate(" + (h.cx + shakeX).toFixed(1) + " " + moleY(h, k).toFixed(1) + ")");
      h.moleG.style.display = kind === "m" ? "" : "none";
      h.dollG.style.display = kind === "d" ? "" : "none";
      h.faceN.style.display = dizzy ? "none" : "";
      h.faceD.style.display = dizzy ? "" : "none";
      h.tag.textContent = k > 0.25 ? (kind === "m" ? "MOLE" : "DOLL") : "";
      h.tag.setAttribute("class", "wam-tag " + (kind === "m" ? "m" : "d"));
    }
  }
  function hideSprites() {
    for (const h of holes) { h.moleG.style.display = "none"; h.dollG.style.display = "none"; h.tag.textContent = ""; }
    spritesHidden = true;
  }

  /* ---------- render ---------- */
  function render() {
    if (!state) state = initialState();
    const best = readBest();
    scoreEl.textContent = String(state.score);
    levelEl.textContent = state.level + (state.level > CAMPAIGN_LEVELS ? "+" : "/" + CAMPAIGN_LEVELS);
    bestHudEl.textContent = String(best);
    if (state.phase !== "turn") timeEl.textContent = "–";

    const pips = pipsEl.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle("on", i < state.waveMisses);

    const canWhack = state.phase === "turn" && !paused && !helpOpen && !cheatsOpen;
    boardSvg.classList.toggle("is-waiting", !canWhack);
    boardSvg.classList.toggle("is-reveal", cheats.reveal);
    padEl.toggleAttribute("hidden", !padOn);
    ui.app.classList.toggle("touch", padOn);
    if (padToggle) { padToggle.classList.toggle("on", padOn); padToggle.setAttribute("aria-pressed", padOn ? "true" : "false"); }
    padEl.querySelectorAll("button").forEach((b) => { b.disabled = !canWhack; });

    ui.setButton("pause", { disabled: state.phase !== "turn", label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause" });

    const phase = state.phase;
    ov.result.toggleAttribute("hidden", phase !== "turnResult" || helpOpen || cheatsOpen);
    ov.over.toggleAttribute("hidden", phase !== "gameOver" || helpOpen || cheatsOpen);
    ov.pause.toggleAttribute("hidden", !(paused && !autoPaused && phase === "turn" && !helpOpen && !cheatsOpen));
    ov.help.toggleAttribute("hidden", !helpOpen);
    ov.cheats.toggleAttribute("hidden", !cheatsOpen || helpOpen);

    let st = "Ready";
    if (paused) st = "Paused";
    else if (phase === "turn") st = "Whack!";
    else if (phase === "turnResult") st = "Wave complete";
    else if (phase === "gameOver") st = state.won ? "You win!" : "Run complete";
    statusEl.textContent = st;
    if (statusDot) {
      statusDot.className = "game-status-dot" + (phase === "turn" && !paused ? " live" : phase === "gameOver" ? (state.won ? " live" : " warn") : "");
    }

    if (phase === "turnResult") {
      $("[data-restitle]").textContent = "Wave " + state.level + " complete";
      const gainEl = $("[data-resgain]");
      gainEl.textContent = (state.waveGain >= 0 ? "+" : "") + state.waveGain;
      gainEl.style.color = state.waveGain >= 0 ? "var(--gui-green, #059669)" : "var(--gui-red, #dc2626)";
      const need = Math.ceil(((waveData && waveData.moleCount) || 0) * GAME.HIT * levelDef(state.level).goalPct / 100);
      $("[data-resstats]").textContent = "Goal " + need + " pts · moles " + state.waveHits + " · dolls hit " + state.waveDecoys + " · misses " + state.waveMisses +
        (state.waveReason === "misses" ? " — wave ended early (miss limit)" : "");
    }

    if (phase === "gameOver") {
      $("[data-overtitle]").textContent = state.won ? "You win!" : "Run complete";
      $("[data-oversub]").textContent = state.winReason;
      const fin = $("[data-overfinal]");
      fin.innerHTML = '<div class="wam-final-score"><span>Final score</span><b>' + state.score + '</b></div>';
      const tt = state.totals;
      $("[data-overstats]").textContent = tt.hits + " moles · " + tt.decoys + " dolls hit · " + tt.misses + " misses";
      $("[data-overcheat]").toggleAttribute("hidden", !state.cheated);
      const b = readBest();
      const bestEl = $("[data-overbest]");
      bestEl.hidden = false;
      bestEl.textContent = newBest ? "New best: " + b : "Best score: " + b;
    }

    $$("[data-cheat]").forEach((b) => {
      const on = cheats[b.dataset.cheat];
      b.classList.toggle("on", !!on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      const stEl = b.querySelector("em, .st");
      if (stEl) stEl.textContent = on ? "ON" : "OFF";
    });
  }

  /* ---------- overlay / pause helpers ---------- */
  function setPaused(next) {
    if (next === paused) return;
    paused = next;
    if (!next) waveStartPerf = performance.now() - waveElapsed * 1000;
  }
  function freezeForPanel() {
    if (state && state.phase === "turn" && !paused) { paused = true; autoPaused = true; }
  }
  function releasePanelFreeze() {
    if (autoPaused) { setPaused(false); autoPaused = false; }
  }
  function toggleHelp(on) {
    const next = typeof on === "boolean" ? on : !helpOpen;
    if (next === helpOpen) return;
    helpOpen = next;
    if (helpOpen) { cheatsOpen = false; freezeForPanel(); }
    else {
      releasePanelFreeze();
      if (state && state.phase === "ready") { startRun(); return; }
    }
    render();
  }
  function toggleCheats(on) {
    const next = typeof on === "boolean" ? on : !cheatsOpen;
    if (next === cheatsOpen) return;
    cheatsOpen = next;
    if (cheatsOpen) { helpOpen = false; freezeForPanel(); }
    else releasePanelFreeze();
    render();
  }
  function togglePause(on) {
    if (!state || state.phase !== "turn" || helpOpen || cheatsOpen) return;
    const next = typeof on === "boolean" ? on : !paused;
    if (next === paused) return;
    setPaused(next);
    autoPaused = false;
    render();
  }
  function closePanels() {
    helpOpen = false; cheatsOpen = false;
    releasePanelFreeze();
    render();
  }
  function contextAction() {
    if (helpOpen) { toggleHelp(false); return; }
    if (cheatsOpen) { closePanels(); return; }
    if (paused) { togglePause(false); return; }
    if (!state) return;
    if (state.phase === "ready" || state.phase === "gameOver") startRun();
    else if (state.phase === "turnResult") advance();
  }

  /* ---------- main loop ---------- */
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = clamp((t - lastT) / 1000 || 0, 0, 0.1);
    lastT = t;
    if (state) {
      if (state.phase !== prevPhase) { prevPhase = state.phase; phaseClock = 0; }
      if (state.phase === "turn" && state.wave) {
        if (state.wave.id !== waveSeenId) resetWaveClock();
        if (!paused) {
          waveElapsed += dt * (cheats.slowmo ? SLOWMO : 1);
          runAuto();
          if (waveElapsed >= waveDuration() + 0.35) endWave("time");
        }
        drawBoard();
        const rem = Math.max(0, waveDuration() - waveElapsed);
        timeEl.textContent = String(Math.ceil(rem));
        timeEl.classList.toggle("is-low", rem <= 3);
      } else {
        if (!spritesHidden) hideSprites();
        timeEl.classList.remove("is-low");
        if (!paused) phaseClock += dt;
      }
      processNetFx();
    }
    updateFx(dt);
  }

  /* ---------- input ---------- */
  function handlePointer(event) {
    const zone = event.target.closest ? event.target.closest("[data-hole],[data-pad]") : null;
    if (!zone) return;
    if (zone.classList.contains("wam-pad-btn") || zone.hasAttribute("data-hole")) {
      event.preventDefault();
      tryWhack(+(zone.dataset.hole ?? zone.dataset.pad));
    }
  }

  function handleClick(event) {
    const t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-exit]")) { onExit(); return; }
    if (t.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (t.closest("[data-help]")) { toggleHelp(); return; }
    if (t.closest("[data-cheats-close]")) { toggleCheats(false); return; }
    if (t.closest("[data-cheats]")) { toggleCheats(); return; }
    if (t.closest("[data-pause]")) { togglePause(); return; }
    if (t.closest("[data-resume]")) { togglePause(false); return; }
    if (t.closest("[data-restart]")) { startRun(); return; }
    if (t.closest("[data-pad-toggle]")) { padOn = !padOn; render(); return; }
    const cheatBtn = t.closest("[data-cheat]");
    if (cheatBtn) {
      const key = cheatBtn.dataset.cheat;
      cheats[key] = !cheats[key];
      if (cheats[key] && state) state.cheated = true;
      if (key === "auto" && state && state.phase === "turn") {
        autoPlan = cheats.auto ? buildAutoPlan(waveInfo(), waveElapsed + 0.05) : [];
      }
      toast(cheats[key] ? "Cheat on: " + key : "Cheat off: " + key);
      render();
      return;
    }
    const cmdBtn = t.closest("[data-cheatcmd]");
    if (cmdBtn) {
      const cmd = cmdBtn.dataset.cheatcmd;
      if (cmd === "reset") {
        for (const k in cheats) cheats[k] = false;
        autoPlan = [];
        toast("Cheats reset");
        render();
      } else applyCheat({ key: cmd });
      return;
    }
    const actBtn = t.closest("[data-act]");
    if (!actBtn) return;
    switch (actBtn.dataset.act) {
      case "start":
      case "rematch": startRun(); break;
      case "next": advance(); break;
    }
  }

  const KEYMAP = {
    Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7, Digit9: 8,
    Numpad7: 0, Numpad8: 1, Numpad9: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad1: 6, Numpad2: 7, Numpad3: 8,
  };
  function handleKey(event) {
    if (!root.isConnected) return;
    const code = event.code;
    const inButton = event.target && event.target.closest && event.target.closest("button");
    if (code === "KeyH") { event.preventDefault(); toggleHelp(); return; }
    if (code === "KeyC") { event.preventDefault(); toggleCheats(); return; }
    if (code === "KeyP" || code === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (cheatsOpen) toggleCheats(false);
      else togglePause();
      event.preventDefault();
      return;
    }
    if (code === "KeyR") { event.preventDefault(); startRun(); return; }
    if (code === "Space" || code === "Enter") {
      if (inButton) return;
      event.preventDefault();
      contextAction();
      return;
    }
    if (helpOpen || cheatsOpen) return;
    if (code in KEYMAP) {
      if (event.repeat) return;
      event.preventDefault();
      tryWhack(KEYMAP[code]);
    }
  }

  root.addEventListener("pointerdown", handlePointer);
  root.addEventListener("click", handleClick);
  window.addEventListener("keydown", handleKey);

  state = initialState();
  render();
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"whack-a-mole"));
      cancelAnimationFrame(raf);
      clearTimers();
      if (toastTimer) clearTimeout(toastTimer);
      root.removeEventListener("pointerdown", handlePointer);
      root.removeEventListener("click", handleClick);
      window.removeEventListener("keydown", handleKey);
      fx.forEach((p) => p.el.remove());
      fx.length = 0;
    },
  };
}
