/* ==== battleship.js — ES module (mount/destroy template) ==== */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import { iconSVG } from "../JS/icons.js";

const GAME_CSS = `
/* ---- battleship (.bsr) ---- */
.bsr{--bs-acc:#6366f1;--bs-warn:#fbbf24;--bs-ink:#e2e8f0;--bs-mut:#8b95a9;--bs-line:#263244;--bs-soft:#111827;
  width:100%;max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:10px;min-height:0;color:var(--gui-ink)}
.bsr *{box-sizing:border-box}
.bsr .bs-chip.status[data-tone="you"]{color:#34d399;border-color:#34d39955}
.bsr .bs-chip.status[data-tone="foe"]{color:#f87171;border-color:#f8717155}
.bsr .bs-chip.status[data-tone="idle"],.bsr .bs-chip.warn{color:var(--gui-amber);border-color:#fbbf2455}
.bsr .bs-b{background:var(--gui-surface);border:1px solid var(--gui-line);color:var(--gui-ink);border-radius:9px;padding:8px 12px;min-height:36px;font-size:12.5px;font-weight:600;cursor:pointer;transition:border-color .15s,background .15s}
.bsr .bs-b:hover:not(:disabled){border-color:var(--gui-accent)}
.bsr .bs-b:disabled{opacity:.4;cursor:default}
.bsr .bs-b.pri{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.bsr .bs-b.on{border-color:var(--gui-amber);color:var(--gui-amber);background:var(--gui-accent-soft)}
.bsr .bs-b.danger{color:var(--gui-red);border-color:#f8717155}
.bsr .bs-b.danger:hover:not(:disabled){border-color:var(--gui-red)}
.bsr .bs-b em{font-style:normal;color:var(--gui-amber);margin-left:4px;font-size:11px}
.bsr .bs-b.icon{display:inline-flex;align-items:center;justify-content:center;padding:8px 10px}
.bsr .bs-b.icon svg{display:block;transition:transform .15s}
.bsr [data-rotate][data-vert="1"] svg{transform:rotate(90deg)}
/* Board owns all remaining height; its SVG content keeps its 1:1 viewBox ratio. */
.bsr .game-panel.bs-stage{position:relative;display:flex;flex-direction:column;gap:8px;padding:56px 12px 12px;min-width:0;min-height:420px;flex:1 1 auto;overflow:hidden;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft)}
.bsr [data-board] .gui-board-top{z-index:3}
.bsr [data-board] .gui-ov{z-index:4}
.bsr .bs-bar{display:flex;flex-direction:column;gap:8px;align-items:center;flex:none;min-width:0}
.bsr .bs-row{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.bsr .bs-shop{flex-direction:row;flex-wrap:wrap;justify-content:center;gap:6px}
.bsr .bs-ships{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.bsr .bs-ship{background:var(--gui-surface);border:1px solid var(--gui-line);border-radius:9px;padding:8px 12px;min-height:36px;font-size:11.5px;font-weight:600;color:var(--gui-muted);cursor:pointer}
.bsr .bs-ship.sel{background:var(--gui-accent);border-color:var(--gui-accent);color:var(--gui-on-primary)}
.bsr .bs-ship.done{opacity:.35;cursor:default}
.bsr .bs-boards{flex:1 1 auto;min-height:0;display:flex;gap:16px;justify-content:center;align-items:stretch;min-width:0}
.bsr .bs-col{display:flex;flex-direction:column;gap:6px;align-items:center;min-width:0;min-height:0;flex:1 1 320px;max-width:380px}
.bsr .bs-head{font-size:10px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:var(--gui-muted);flex:none}
.bsr .bs-board{flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;padding:0;border:0;background:transparent}
.bsr .bs-board svg{width:100%;height:100%;display:block;border-radius:12px;background:#0a0f1c;border:1px solid #1e293b}
.bsr .bs-board[data-board-side="foe"] svg{cursor:crosshair}
.bsr .bs-board[data-board-side="you"] svg{cursor:pointer}
.bsr .bs-board.aim svg{box-shadow:0 0 0 2px rgba(99,102,241,.5)}
.bsr .bs-cell{display:initial;fill:#0d1526;stroke:#1c2740;stroke-width:1}
.bsr .bs-buffer{fill:rgba(148,163,184,.045);stroke:#33415588;stroke-width:1;stroke-dasharray:4 3}
.bsr .bs-gb-ok{fill:none;stroke:#34d39988;stroke-width:1;stroke-dasharray:4 3}
.bsr .bs-gb-bad{fill:none;stroke:#f8717188;stroke-width:1;stroke-dasharray:4 3}
.bsr .bs-g-ok{fill:rgba(52,211,153,.18);stroke:#34d399;stroke-width:1.4}
.bsr .bs-g-bad{fill:rgba(248,113,113,.16);stroke:#f87171;stroke-width:1.4}
.bsr .bs-g-aim{fill:rgba(251,191,36,.12);stroke:#fbbf24;stroke-width:1.2;stroke-dasharray:5 3}
.bsr .bs-g-nuke{fill:rgba(248,113,113,.2);stroke:#f87171;stroke-width:1.4;stroke-dasharray:6 3}
.bsr .bs-cursor{fill:none;stroke:var(--bs-ink);stroke-width:1.5;stroke-dasharray:5 4}
.bsr .bs-shipart .hull{fill:#2c4a7c;stroke:#8fb0ff;stroke-width:1.6}
.bsr .bs-shipart .deck{fill:#3a5c96}
.bsr .bs-shipart .bridge{fill:#5b7bb4;stroke:#a9c4f5;stroke-width:.8}
.bsr .bs-shipart .turret{fill:#22355c;stroke:#8fb0ff;stroke-width:1}
.bsr .bs-shipart .barrel{stroke:#8fb0ff;stroke-width:1.6;stroke-linecap:round}
.bsr .bs-shipart .mast{fill:#c7d8f7}
.bsr .bs-shipart.sunk .hull{fill:#471c24;stroke:#f87171}
.bsr .bs-shipart.sunk .deck{fill:#571f29}
.bsr .bs-shipart.sunk .bridge{fill:#6b2530;stroke:#f87171}
.bsr .bs-shipart.sunk .turret{fill:#3a161d;stroke:#f87171}
.bsr .bs-shipart.sunk .barrel{stroke:#f87171}
.bsr .bs-shipart.sunk .mast{fill:#fca5a5}
.bsr .bs-shipart.ghost{opacity:.32}
.bsr .bs-shipart.ghost .hull{stroke-dasharray:4 3}
.bsr .bs-missdot{fill:none;stroke:#64748b;stroke-width:1.6}
.bsr .bs-mine{fill:#1f2937;stroke:#f59e0b;stroke-width:1.4}
.bsr .bs-spike{stroke:#f59e0b;stroke-width:1.2;stroke-linecap:round}
.bsr .bs-scan1{fill:none;stroke:#fbbf24;stroke-width:1.4}
.bsr .bs-scan0{fill:#475569}
.bsr .bs-scan2{stroke:#f87171;stroke-width:1.6;stroke-linecap:round}
.bsr .bs-fleet{display:flex;flex-direction:row;flex-wrap:wrap;justify-content:center;gap:3px;width:100%;flex:none}
.bsr .bs-frow{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--gui-muted);background:var(--gui-surface);border-radius:6px;padding:3px 6px}
.bsr .bs-frow.sunk{color:#f87171}
.bsr .bs-frow.sunk span:first-child{text-decoration:line-through}
.bsr .bs-pips{display:flex;gap:3px}
.bsr .bs-pips i{width:8px;height:8px;border-radius:2px;background:#26324a}
.bsr .bs-pips i.on{background:#fb923c}
.bsr .bs-frow.sunk .bs-pips i{background:#ef4444}
.bsr .bs-toasts{position:absolute;top:4px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;z-index:6;pointer-events:none;max-width:calc(100% - 16px)}
.bsr .bs-toast{background:#0f172aee;border:1px solid #ffffff22;color:#e5e7eb;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:600;text-align:center;animation:bsToast 2.6s forwards}
.bsr .bs-toast.good{border-color:#34d39966;color:#a7f3d0}
.bsr .bs-toast.bad{border-color:#f8717166;color:#fecaca}
@keyframes bsToast{0%{opacity:0;transform:translateY(-6px)}10%{opacity:1;transform:none}82%{opacity:1}100%{opacity:0}}
.bsr .bs-fx .ring{fill:none;stroke:#7dd3fc;stroke-width:2;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsRing 1.15s ease-out forwards}
.bsr .fx-miss .r2{animation-delay:.22s;stroke:#38bdf8}
.bsr .fx-miss .splash{fill:#bae6fd;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsSplash 1s ease-out forwards}
.bsr .fx-hit .flash,.bsr .fx-sunk .flash,.bsr .fx-mine .flash{fill:#fbbf24;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsFlash .95s ease-out forwards}
.bsr .fx-mine .flash{fill:#f59e0b}
.bsr .fx-hit .ring,.bsr .fx-sunk .ring,.bsr .fx-mine .ring{stroke:#fb923c}
.bsr .bs-fx .boom{fill:#fb923c;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsBoom 1.3s cubic-bezier(.2,.9,.3,1.15) forwards}
.bsr .bs-fx .smoke{fill:#94a3b8;opacity:0;animation:bsSmoke 1.45s ease-out forwards}
.bsr .bs-fx .s2{animation-delay:.16s}
.bsr .fx-sunk .sink{stroke:#f87171;animation-duration:1.5s}
.bsr .fx-scan .ring{stroke:#fbbf24;animation-duration:1.3s}
.bsr .fx-repair .ring{stroke:#34d399}
.bsr .bs-fx .nuke-blast{fill:#fbbf24;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsNukeBlast 1.4s ease-out forwards}
.bsr .bs-fx .nuke-ring{fill:none;stroke:#fca5a5;stroke-width:3;opacity:0;transform-box:fill-box;transform-origin:center;animation:bsRing 1.5s ease-out forwards}
.bsr .bs-fx .nuke-ring.r2{animation-delay:.18s;stroke:#fbbf24}
.bsr .bs-torpedo{transition:transform .11s linear;pointer-events:none}
.bsr .bs-torpedo .wake{stroke:#7dd3fc;stroke-width:2.4;stroke-linecap:round;opacity:.75}
.bsr .bs-torpedo .body{fill:#e2e8f0;stroke:#38bdf8;stroke-width:1.2}
.bsr .bs-torpedo .tip.vert{transform:rotate(90deg)}
@keyframes bsNukeBlast{0%{transform:scale(.1);opacity:.95}35%{transform:scale(1.1);opacity:.85}100%{transform:scale(1.7);opacity:0}}
@keyframes bsRing{0%{transform:scale(.15);opacity:.9}100%{transform:scale(1.9);opacity:0}}
@keyframes bsFlash{0%{transform:scale(.2);opacity:.95}55%{transform:scale(1.25);opacity:.5}100%{transform:scale(1.6);opacity:0}}
@keyframes bsBoom{0%{transform:scale(.1);opacity:0}30%{transform:scale(1.15);opacity:1}70%{transform:scale(.95);opacity:1}100%{transform:scale(.85);opacity:0}}
@keyframes bsSmoke{0%{opacity:0;transform:translateY(0)}25%{opacity:.7}100%{opacity:0;transform:translateY(-14px)}}
@keyframes bsSplash{0%{opacity:.9;transform:scale(.4)}100%{opacity:0;transform:scale(1.5)}}
.bsr.game-fill > .bs-stage:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
@media (max-width:640px){
.bsr .bs-boards{flex-direction:column;gap:10px;align-items:center}
.bsr .bs-col{flex:0 0 auto;width:100%;max-width:340px}
.bsr .bs-board{flex:none;width:min(320px,100%);aspect-ratio:1}
.bsr .bs-stage{padding:48px 8px 8px;min-height:360px}
}
@media (pointer:coarse){
.bsr .bs-b,.bsr .bs-ship{min-height:44px;padding:10px 14px}
}
`;


export const META = {
  id: "battleship",
  name: "Battleship",
  category: "board",
  catLabel: "Board",
  desc: "Place your fleet, hunt the AI, sink all five ships first.",
  art: `<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 29h32l-5 8H13z"/><path d="M20 29v-6h8v6"/><path d="M24 23v-6"/><path d="M6 42c3-2.5 6-2.5 9 0s6 2.5 9 0 6-2.5 9 0 6 2.5 9 0"/></svg>`,
  bg: ["#bae6fd", "#38bdf8"],
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"battleship"), GAME_CSS);
    const { mode = "ai", room = null, playerName = "Player", onExit = () => { } } = context;
    const online = mode === "room" && Boolean(room);
    let roomData = (room && room.room) || null;
    let state = null;

    /* ---------- constants ---------- */
    const N = 10, CS = 32, VB = N * CS;
    const FLEET = [["Carrier", 5], ["Battleship", 4], ["Cruiser", 3], ["Submarine", 3], ["Destroyer", 2]];
    const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const COST = { mine: 20, radar: 30, strike: 50, repair: 35, torpedo: 40, aircraft: 65, submarine: 55, nuclear: 100, emp: 45 };
    const START_MONEY = 60, HIT_PAY = 12, SINK_PAY = 25, INCOME = 5;
    const AI_SIDE = 1;
    const NS = "http://www.w3.org/2000/svg";


  /* ---------- campaign (100 handcrafted + endless 101+) ---------- */
  const CAMPAIGN_KEY = "battleshipCampaignV1";
  const LEGACY_KEYS = ["battleshipBest", "battleshipProgress", "battleshipLevel", "battleshipCampaign", "battleship_campaign"];
  function clearLegacyCampaignKeys() {
    try { for (const k of LEGACY_KEYS) localStorage.removeItem(k); } catch {}
  }
  function loadCampaign() {
    clearLegacyCampaignKeys();
    try {
      const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
      if (raw && raw.version === 1) {
        const unlocked = Math.max(1, Math.min(100000, (raw.maxUnlocked | 0) || 1));
        const cur = Math.max(1, Math.min(unlocked, (raw.current | 0) || 1));
        return { version: 1, maxUnlocked: unlocked, current: cur };
      }
    } catch {}
    return { version: 1, maxUnlocked: 1, current: 1 };
  }
  function saveCampaign() {
    try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaign)); } catch {}
  }
  function seededRand(seed) {
    let s = seed >>> 0;
    return function () { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function markGrid(g, r, c, len, h, idx) { for (let i = 0; i < len; i++) { const rr = h ? r : r + i, cc = h ? c + i : c; g[rr][cc] = idx; } }
  function genFleetFromSeed(seed) {
    const rnd = seededRand(seed);
    const g = Array.from({ length: N }, () => Array(N).fill(-1));
    const res = [];
    for (let i = 0; i < FLEET.length; i++) {
      const len = FLEET[i][1];
      let done = false;
      for (let t = 0; t < 900 && !done; t++) {
        const h = rnd() < 0.5, r = (rnd() * N) | 0, c = (rnd() * N) | 0;
        if (canPlace(g, r, c, len, h)) { markGrid(g, r, c, len, h, i); res.push([r, c, h ? 1 : 0]); done = true; }
      }
      if (!done) {
        outer:
        for (let r = 0; r < N; r++)
          for (let c = 0; c < N; c++)
            for (const h of [true, false])
              if (canPlace(g, r, c, len, h)) { markGrid(g, r, c, len, h, i); res.push([r, c, h ? 1 : 0]); done = true; break outer; }
      }
      if (!done) return [[0,0,1],[2,0,1],[4,0,1],[6,0,1],[8,0,1]];
    }
    return res;
  }
  function generateEndlessLevel(n) {
    const k = n - 100;
    const tier = Math.min(8, Math.floor(k / 10));
    const aiMoney = Math.min(140, 85 + tier * 5 + ((k % 3) * 5));
    const aiMines = Math.min(5, 3 + Math.floor(k / 15));
    const pMoney = Math.max(45, 65 - Math.min(20, tier * 2));
    const aiSkill = 4;
    const shotLimit = (k % 5 === 0) ? Math.max(38, 50 - Math.floor(k / 10)) : 0;
    const name = "Endless Sea " + k;
    const objective = shotLimit ? ("Sink all enemy ships within " + shotLimit + " shots") : "Sink the enemy fleet";
    const fleet = genFleetFromSeed((n * 2654435761) >>> 0);
    return { id: n, name: name, fleet: fleet, aiMoney: aiMoney, aiMines: aiMines, pMoney: pMoney, aiSkill: aiSkill, shotLimit: shotLimit, objective: objective, endless: true };
  }
  function levelConfig(n) {
    const num = Math.max(1, n | 0);
    if (num <= LEVELS.length) return LEVELS[num - 1];
    return generateEndlessLevel(num);
  }
  function placeFleetFromSpec(p, spec) {
    const g = gridOf(p);
    for (let i = 0; i < FLEET.length; i++) {
      const s = p.ships[i];
      const def = spec && spec[i];
      if (!def) continue;
      const r = def[0] | 0, c = def[1] | 0, h = !!def[2];
      if (canPlace(g, r, c, s.len, h)) {
        s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
        s.cells.forEach((rc) => { g[rc[0]][rc[1]] = i; });
      }
    }
    // fallback for any missing (should not happen for validated levels)
    for (let i = 0; i < p.ships.length; i++) {
      const s = p.ships[i];
      if (s.cells) continue;
      let done = false;
      for (let r = 0; r < N && !done; r++)
        for (let c = 0; c < N && !done; c++)
          for (const h of [true, false])
            if (canPlace(g, r, c, s.len, h)) {
              s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
              s.cells.forEach((rc) => { g[rc[0]][rc[1]] = i; });
              done = true;
            }
    }
  }

  const LEVELS = [
    { id: 1, name: "Patrol Waters", fleet: [[0,0,1],[2,0,1],[4,0,1],[6,0,1],[8,0,1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 2, name: "Harbor Dawn", fleet: [[0,5,1],[2,5,1],[4,5,1],[6,5,1],[8,5,1]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 3, name: "First Contact", fleet: [[0,0,0],[0,2,0],[0,4,0],[0,6,0],[0,8,0]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 4, name: "Coastal Line", fleet: [[0,9,0],[2,7,0],[4,5,0],[6,3,0],[8,1,0]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 5, name: "Shallow Bay", fleet: [[1,1,1],[3,1,1],[5,1,1],[7,1,1],[9,1,1]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 6, name: "Open Sea", fleet: [[0,0,1],[0,6,0],[2,2,1],[5,5,1],[8,0,1]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 7, name: "Reef Watch", fleet: [[9,0,1],[7,5,1],[5,0,1],[3,6,1],[1,2,1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 8, name: "Morning Tide", fleet: [[0,0,0],[2,2,0],[4,4,0],[6,6,0],[8,8,0]], aiMoney: 40, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 9, name: "Blue Channel", fleet: [[0,4,1],[2,0,0],[2,8,0],[5,2,1],[8,4,1]], aiMoney: 30, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 10, name: "Safe Passage", fleet: [[1,0,1],[1,6,0],[4,1,1],[6,6,1],[9,0,1]], aiMoney: 35, aiMines: 0, pMoney: 90, aiSkill: 0, shotLimit: 68, objective: "Sink all enemy ships within 68 shots" },
    { id: 11, name: "Scout Run", fleet: [[0,2,1],[2,6,1],[4,0,1],[6,3,1],[8,7,1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 12, name: "Tide Turn", fleet: [[3,0,1],[0,0,1],[5,5,1],[0,7,0],[8,2,1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 13, name: "North Pier", fleet: [[0,1,0],[0,3,0],[0,5,0],[0,7,0],[0,9,0]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 14, name: "Fog Bank", fleet: [[2,0,1],[4,5,1],[6,0,1],[8,4,1],[0,3,1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 15, name: "Iron Coast", fleet: [[0,0,1],[3,4,0],[5,0,1],[7,6,0],[9,2,1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 16, name: "Wave Break", fleet: [[1,3,1],[3,0,0],[6,2,1],[8,7,1],[4,8,1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 17, name: "Salt Spray", fleet: [[4,0,1],[0,1,1],[2,6,0],[6,5,1],[9,1,1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 18, name: "Signal Fire", fleet: [[0,5,0],[5,0,0],[2,2,0],[7,5,1],[0,8,1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 19, name: "Deep Current", fleet: [[2,2,1],[0,0,1],[5,5,0],[7,0,1],[9,6,1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 20, name: "Stone Shoal", fleet: [[8,0,1],[0,4,1],[3,1,0],[3,7,0],[6,3,1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 0, shotLimit: 66, objective: "Sink all enemy ships within 66 shots" },
    { id: 21, name: "Coral Run", fleet: [[0,0,1],[2,5,0],[6,0,1],[4,7,0],[9,4,1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 22, name: "Windward", fleet: [[1,4,1],[3,0,1],[5,6,1],[7,2,1],[9,7,1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 23, name: "Leeward", fleet: [[0,2,0],[0,6,0],[5,0,0],[5,6,1],[8,3,1]], aiMoney: 50, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 24, name: "Drift Net", fleet: [[3,2,1],[0,0,0],[0,8,0],[6,0,1],[8,6,1]], aiMoney: 40, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 25, name: "Storm Eye", fleet: [[0,0,1],[2,3,1],[4,7,0],[7,0,1],[9,5,1]], aiMoney: 45, aiMines: 1, pMoney: 85, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 26, name: "Cold Front", fleet: [[5,0,0],[0,2,1],[2,7,0],[7,4,1],[0,8,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 27, name: "High Noon", fleet: [[1,0,1],[3,6,1],[5,1,1],[7,5,1],[9,0,1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 28, name: "Dusk Patrol", fleet: [[0,3,1],[4,0,0],[4,8,0],[6,2,1],[8,6,1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 29, name: "Moon Wake", fleet: [[2,0,0],[0,5,1],[4,4,1],[8,4,1],[0,0,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 30, name: "Starboard", fleet: [[0,0,1],[2,6,1],[5,2,0],[5,8,0],[8,0,0]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 64, objective: "Sink all enemy ships within 64 shots" },
    { id: 31, name: "Port Side", fleet: [[1,2,1],[3,0,0],[6,4,1],[8,2,1],[8,0,0]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 32, name: "Crosswind", fleet: [[0,4,0],[0,0,0],[7,0,1],[2,6,1],[9,6,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 33, name: "Riptide", fleet: [[2,1,1],[4,6,0],[0,7,1],[7,2,1],[9,8,1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 34, name: "Undertow", fleet: [[0,0,0],[0,5,1],[5,2,1],[7,7,0],[9,0,1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 35, name: "Breakwater", fleet: [[3,3,1],[0,1,1],[5,0,0],[7,5,1],[1,7,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 36, name: "Lighthouse", fleet: [[0,2,1],[2,0,0],[4,5,1],[6,3,1],[8,6,1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 37, name: "Beacon Point", fleet: [[1,5,0],[6,0,1],[0,0,1],[2,7,0],[8,8,0]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 38, name: "Harbor Master", fleet: [[2,4,1],[0,0,0],[5,1,1],[7,6,1],[0,8,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 39, name: "Sea Wall", fleet: [[0,1,1],[3,6,0],[6,0,1],[8,4,1],[0,7,0]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 40, name: "Dock Yard", fleet: [[4,2,1],[0,3,1],[2,7,1],[7,0,1],[9,6,1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 1, shotLimit: 62, objective: "Sink all enemy ships within 62 shots" },
    { id: 41, name: "Gun Deck", fleet: [[0,0,1],[2,4,0],[6,6,0],[7,0,1],[9,3,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 42, name: "Broadside", fleet: [[1,1,1],[3,5,1],[5,0,0],[5,8,0],[8,2,1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 43, name: "Iron Hull", fleet: [[0,5,1],[2,0,1],[4,4,1],[6,8,0],[8,0,1]], aiMoney: 55, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 44, name: "Steel Wake", fleet: [[3,0,1],[0,6,0],[5,4,1],[7,0,0],[9,5,1]], aiMoney: 60, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 45, name: "Naval Line", fleet: [[0,2,0],[0,8,0],[5,4,1],[7,5,1],[9,0,1]], aiMoney: 50, aiMines: 2, pMoney: 80, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 46, name: "Fleet Edge", fleet: [[2,3,1],[4,0,0],[0,0,1],[6,6,1],[9,6,1]], aiMoney: 65, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 47, name: "War Buoy", fleet: [[1,0,0],[0,5,1],[4,2,1],[6,7,0],[8,0,1]], aiMoney: 70, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 48, name: "Sonar Ping", fleet: [[0,4,1],[3,1,1],[5,6,0],[7,0,1],[9,5,1]], aiMoney: 60, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 49, name: "Depth Charge", fleet: [[2,0,1],[0,7,0],[4,4,0],[6,0,0],[8,5,1]], aiMoney: 65, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 50, name: "Mine Field", fleet: [[0,1,1],[2,6,0],[5,0,1],[7,5,1],[9,2,1]], aiMoney: 70, aiMines: 2, pMoney: 75, aiSkill: 2, shotLimit: 60, objective: "Sink all enemy ships within 60 shots" },
    { id: 51, name: "Red Alert", fleet: [[1,3,1],[3,0,1],[5,5,0],[7,1,1],[9,7,1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 52, name: "Silent Run", fleet: [[0,0,0],[0,4,1],[5,6,0],[6,0,1],[8,4,0]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 53, name: "Wolf Pack", fleet: [[2,2,1],[4,7,0],[0,0,1],[6,1,1],[8,9,0]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 54, name: "Ghost Fleet", fleet: [[0,6,0],[5,0,1],[3,2,1],[7,4,1],[9,0,1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 55, name: "Dark Water", fleet: [[1,0,1],[3,5,1],[5,0,0],[7,6,1],[9,2,1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 56, name: "Night Raid", fleet: [[0,3,1],[2,0,0],[4,6,1],[6,2,1],[8,8,0]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 57, name: "Ambush Bay", fleet: [[2,5,1],[0,1,0],[5,0,1],[7,4,1],[9,0,1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 58, name: "Strike Zone", fleet: [[0,0,1],[3,3,0],[5,7,0],[7,0,0],[9,5,1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 59, name: "Fire Line", fleet: [[1,4,1],[4,0,1],[6,5,1],[0,0,0],[8,2,1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 60, name: "Shell Shock", fleet: [[0,2,0],[2,6,1],[5,0,0],[7,6,0],[9,1,1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 2, shotLimit: 58, objective: "Sink all enemy ships within 58 shots" },
    { id: 61, name: "Torpedo Alley", fleet: [[3,1,1],[0,7,0],[5,5,1],[7,0,0],[9,4,1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 62, name: "Smoke Screen", fleet: [[0,0,1],[2,6,0],[6,1,1],[8,6,1],[4,2,1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 63, name: "Iron Curtain", fleet: [[1,2,1],[3,7,0],[5,0,1],[7,4,0],[9,0,1]], aiMoney: 60, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 64, name: "Battle Cape", fleet: [[0,5,0],[5,2,0],[0,0,1],[7,7,0],[1,7,1]], aiMoney: 65, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 65, name: "Siege Sea", fleet: [[2,0,1],[4,5,0],[6,0,0],[4,2,0],[0,6,1]], aiMoney: 70, aiMines: 3, pMoney: 75, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 66, name: "Thunder Head", fleet: [[0,3,1],[3,0,0],[5,4,1],[8,1,1],[9,6,1]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 67, name: "Squall Line", fleet: [[1,1,0],[0,6,1],[4,3,1],[6,8,0],[8,0,1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 68, name: "Gale Force", fleet: [[2,4,1],[0,0,1],[5,1,0],[7,5,1],[9,0,1]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 69, name: "Rogue Wave", fleet: [[0,0,0],[2,5,1],[5,4,0],[6,6,0],[8,2,0]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 70, name: "Maelstrom", fleet: [[1,5,1],[3,0,1],[5,6,0],[7,2,1],[9,8,1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 56, objective: "Sink all enemy ships within 56 shots" },
    { id: 71, name: "Black Reef", fleet: [[0,2,1],[2,0,0],[4,4,1],[8,0,1],[8,5,1]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 72, name: "Shark Tooth", fleet: [[3,3,1],[0,0,1],[5,8,0],[7,1,1],[9,6,1]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 73, name: "Kraken Deep", fleet: [[0,6,0],[5,0,1],[2,2,1],[7,5,1],[9,0,1]], aiMoney: 75, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 74, name: "Abyss Gate", fleet: [[1,0,1],[3,6,1],[5,2,0],[7,0,0],[0,8,0]], aiMoney: 80, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 75, name: "Trench Run", fleet: [[2,1,1],[4,7,0],[0,4,1],[6,0,1],[8,5,0]], aiMoney: 70, aiMines: 3, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 76, name: "Vortex", fleet: [[0,0,0],[0,5,1],[5,3,1],[7,8,0],[9,0,1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 77, name: "Dead Calm", fleet: [[1,4,1],[3,0,0],[5,5,1],[3,3,1],[9,7,1]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 78, name: "Last Stand", fleet: [[0,3,0],[2,6,1],[5,0,0],[7,4,1],[9,0,1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 79, name: "No Retreat", fleet: [[2,0,1],[4,6,0],[0,2,1],[6,2,1],[4,0,1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 80, name: "Final Shot", fleet: [[0,5,1],[3,1,1],[5,7,0],[7,0,1],[9,4,1]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 3, shotLimit: 54, objective: "Sink all enemy ships within 54 shots" },
    { id: 81, name: "Iron Tide", fleet: [[1,0,0],[0,4,1],[4,2,1],[6,7,0],[8,1,1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 82, name: "Steel Storm", fleet: [[2,3,1],[0,0,1],[5,0,0],[7,5,1],[9,2,1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 83, name: "War Horizon", fleet: [[0,1,1],[2,7,0],[4,0,1],[6,4,0],[8,8,0]], aiMoney: 80, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 84, name: "Crimson Sea", fleet: [[3,0,1],[0,6,0],[5,5,1],[7,0,0],[9,3,1]], aiMoney: 70, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 85, name: "Grim Harbor", fleet: [[0,4,0],[2,0,0],[5,6,1],[7,2,1],[9,7,1]], aiMoney: 75, aiMines: 4, pMoney: 70, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 86, name: "Ember Wake", fleet: [[1,2,1],[3,0,0],[5,4,1],[7,8,0],[9,0,1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 87, name: "Ash Current", fleet: [[0,0,1],[2,5,0],[6,1,1],[8,6,1],[8,3,0]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 88, name: "Bone Reef", fleet: [[1,6,0],[6,0,1],[0,1,1],[9,1,1],[8,5,1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 89, name: "Skull Bay", fleet: [[2,2,1],[0,8,0],[5,0,0],[7,4,1],[9,0,1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 90, name: "Dread Line", fleet: [[0,3,1],[3,0,1],[5,6,0],[7,2,1],[9,7,1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 52, objective: "Sink all enemy ships within 52 shots" },
    { id: 91, name: "Ghost Current", fleet: [[1,0,1],[3,5,0],[5,1,1],[9,4,1],[9,0,1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 92, name: "Phantom Fleet", fleet: [[0,2,0],[2,4,1],[4,0,0],[6,5,1],[8,1,1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 93, name: "Void Water", fleet: [[0,0,1],[2,6,1],[5,2,0],[7,7,0],[9,0,1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 94, name: "Night Siege", fleet: [[1,3,1],[3,0,0],[5,5,1],[7,7,1],[3,8,1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 95, name: "Storm Breaker", fleet: [[2,0,1],[4,5,1],[6,1,0],[8,6,1],[0,7,0]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 96, name: "Admiral Wrath", fleet: [[0,4,1],[3,2,0],[5,7,0],[7,0,0],[9,5,1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 97, name: "Titan Fall", fleet: [[1,1,1],[3,6,0],[5,0,1],[7,4,0],[9,0,1]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 98, name: "Sea Serpent", fleet: [[0,0,0],[2,3,1],[4,8,0],[6,0,1],[8,4,1]], aiMoney: 90, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 99, name: "Leviathan", fleet: [[2,5,1],[0,1,1],[5,0,0],[7,6,1],[9,2,1]], aiMoney: 80, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 0, objective: "Sink the enemy fleet" },
    { id: 100, name: "Endgame Waters", fleet: [[0,2,1],[2,0,0],[4,6,1],[6,2,1],[8,7,0]], aiMoney: 85, aiMines: 4, pMoney: 65, aiSkill: 4, shotLimit: 45, objective: "Sink all enemy ships within 45 shots" },
  ];
    /* ---------- local UI (not synced) ---------- */
    let campaign = online ? null : loadCampaign();
    let levelCfg = online ? null : levelConfig(campaign.current);
    let sel = 0, orient = "H";
    let cursor = { r: 4, c: 4 }, cursorOn = false;
    let hover = { you: null, foe: null };
    let aim = null;            // "mine" | "radar" | "strike" | "torpedo" | "aircraft" | "submarine" | "nuclear"
    let cheatOpen = false;
    let helpOpen = true;   // "How to play" is shown first every time the game opens
    let autoConfirmOpen = false;
    let paused = false;
    const cheats = { reveal: false, mines: false, freeze: false };
    let seenEv = 0, destroyed = false, aiTimer = null;
    const timers = new Set();
    const timerRec = new Map();
    let deferredTimers = [];
    const subs = [];

    const $ = (s) => root.querySelector(s);
    const rand = (n) => (Math.random() * n) | 0;
    const key = (r, c) => r + "," + c;
    const inb = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
    /* Random side assignment in multiplayer: host flips a coin, guest gets the other side. */
    const mySide = () => !online ? 0 : room.isHost ? (state ? state.hostSide : 0) : (state ? 1 - state.hostSide : 1);
    const me = () => state.players[mySide()];
    const foe = () => state.players[1 - mySide()];

    function mk(t, at, parent) {
        const n = document.createElementNS(NS, t);
        for (const k in at) n.setAttribute(k, at[k]);
        if (parent) parent.appendChild(n);
        return n;
    }
    function later(ms, fn) {
        if (paused) { deferredTimers.push({ old: null, wait: ms, fn }); return null; }
        const id = setTimeout(() => { timers.delete(id); timerRec.delete(id); fn(); }, ms);
        timers.add(id);
        timerRec.set(id, { due: Date.now() + ms, fn });
        return id;
    }
    function clearTimers() {
        for (const id of timers) clearTimeout(id);
        timers.clear(); timerRec.clear(); deferredTimers = [];
    }
    /* Pause freezes every scheduled callback by keeping its Date.now() anchor;
     * resume replays the remaining delay so nothing jumps ahead. */
    function pauseTimers() {
        const now = Date.now();
        for (const [id, rec] of timerRec) {
            clearTimeout(id);
            deferredTimers.push({ old: id, wait: Math.max(0, rec.due - now), fn: rec.fn });
        }
        timers.clear(); timerRec.clear();
    }
    function resumeTimers() {
        const queue = deferredTimers; deferredTimers = [];
        const remap = new Map();
        for (const t of queue) remap.set(t.old, later(t.wait, t.fn));
        if (aiTimer != null) aiTimer = remap.has(aiTimer) ? remap.get(aiTimer) : null;
    }
    function watch(u) { if (typeof u === "function") subs.push(u); }

    /* ---------- grid helpers (no-touch rule: 1 cell gap between ships) ---------- */
    function gridOf(p) {
        const g = Array.from({ length: N }, () => Array(N).fill(-1));
        p.ships.forEach((s, i) => { if (s.cells) s.cells.forEach((rc) => { g[rc[0]][rc[1]] = i; }); });
        return g;
    }
    function cellsOf(r, c, len, h) {
        const out = [];
        for (let i = 0; i < len; i++) {
            const rr = h ? r : r + i, cc = h ? c + i : c;
            if (!inb(rr, cc)) return null;
            out.push([rr, cc]);
        }
        return out;
    }
    function canPlace(grid, r, c, len, h) {
        const cs = cellsOf(r, c, len, h);
        if (!cs) return false;
        for (const rc of cs)
            for (let dr = -1; dr <= 1; dr++)
                for (let dc = -1; dc <= 1; dc++) {
                    const r2 = rc[0] + dr, c2 = rc[1] + dc;
                    if (inb(r2, c2) && grid[r2][c2] >= 0) return false;
                }
        return true;
    }
    const allPlaced = (p) => p.ships.every((s) => s.cells);
    const allSunk = (p) => p.ships.every((s) => s.sunk);
    function box(cells) {
        let r0 = N, c0 = N, r1 = -1, c1 = -1;
        cells.forEach((rc) => {
            r0 = Math.min(r0, rc[0]); c0 = Math.min(c0, rc[1]);
            r1 = Math.max(r1, rc[0]); c1 = Math.max(c1, rc[1]);
        });
        return { r0, c0, r1, c1 };
    }
    function plusCells(r, c) {
        return [[r, c]].concat(ORTH.map((d) => [r + d[0], c + d[1]])).filter((rc) => inb(rc[0], rc[1]));
    }
    function area3(r, c) {
        const out = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
            if (inb(r + dr, c + dc)) out.push([r + dr, c + dc]);
        return out;
    }
    /* 3 columns × 2 rows bombing footprint, centred on the picked cell. */
    function area32(r, c) {
        const out = [];
        for (let dr = 0; dr < 2; dr++) for (let dc = -1; dc <= 1; dc++)
            if (inb(r + dr, c + dc)) out.push([r + dr, c + dc]);
        return out;
    }
    /* Full ray from the launch cell to the board edge along one axis. */
    function rayCells(r, c, h) {
        const out = [];
        for (let i = 0; i < N; i++) {
            const rc = h ? [r, c + i] : [r + i, c];
            if (!inb(rc[0], rc[1])) break;
            out.push(rc);
        }
        return out;
    }
    function autoFleet(p) {
        const grid = gridOf(p);
        for (const s of p.ships) {
            if (s.cells) continue;
            let done = false;
            for (let t = 0; t < 400 && !done; t++) {
                const h = Math.random() < 0.5, r = rand(N), c = rand(N);
                if (canPlace(grid, r, c, s.len, h)) {
                    s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                    s.cells.forEach((rc) => { grid[rc[0]][rc[1]] = 1; });
                    done = true;
                }
            }
            if (!done) {
                outer:
                for (let r = 0; r < N; r++)
                    for (let c = 0; c < N; c++)
                        for (const h of [true, false])
                            if (canPlace(grid, r, c, s.len, h)) {
                                s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                                s.cells.forEach((rc) => { grid[rc[0]][rc[1]] = 1; });
                                done = true; break outer;
                            }
            }
            if (!done) { toast("No room left — clear and retry", "bad"); return; }
        }
    }
    function mineOk(side, r, c) {
        const p = state.players[side], d = state.players[1 - side];
        if (!inb(r, c) || p.money < COST.mine) return false;
        if (gridOf(p)[r][c] >= 0) return false;
        if (p.mines.some((m) => m[0] === r && m[1] === c)) return false;
        if (d.shots[key(r, c)]) return false;
        return true;
    }
    function mineSpot(side) {
        const free = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (mineOk(side, r, c)) free.push([r, c]);
        return free.length ? free[rand(free.length)] : null;
    }

    /* ---------- state ---------- */
    function newPlayer(name, money = START_MONEY) {
        return {
            name, money, ready: false, stun: false,
            ships: FLEET.map((f) => ({ name: f[0], len: f[1], cells: null, horiz: true, hits: 0, sunk: false })),
            mines: [], shots: {}, scans: {}
        };
    }
    function newState() {
        const hostSide = online ? rand(2) : 0;
        const pMoney = (!online && levelCfg) ? levelCfg.pMoney : START_MONEY;
        const aiMoney = (!online && levelCfg) ? levelCfg.aiMoney : START_MONEY;
        const p = [newPlayer("Player 1", pMoney), newPlayer("Player 2", aiMoney)];
        if (online) p[hostSide].name = (playerName || "Player").slice(0, 20);
        else { p[0].name = (playerName || "You").slice(0, 20); p[1].name = "AI"; }
        return {
            phase: "setup", hostSide, turn: 0, winner: null, ev: { id: 0 }, players: p,
            campaignLevel: (!online && levelCfg) ? levelCfg.id : null,
            campaignName: (!online && levelCfg) ? levelCfg.name : "",
            objective: (!online && levelCfg) ? levelCfg.objective : "",
            shotLimit: (!online && levelCfg) ? (levelCfg.shotLimit | 0) : 0,
            aiSkill: (!online && levelCfg) ? (levelCfg.aiSkill | 0) : 2,
            endless: (!online && levelCfg) ? !!levelCfg.endless : false,
            shotsFiredBy: [0, 0],
        };
    }
    function setEv(type, board, cells, extra) {
        const id = ((state.ev && state.ev.id) || 0) + 1;
        state.ev = Object.assign({ id, type, board: board == null ? null : board, cells: cells || null }, extra || {});
    }

    /* ---------- combat core ---------- */
    function resolveShot(a, r, c) {
        const p = state.players[a], d = state.players[1 - a], k = key(r, c);
        const grid = gridOf(d);
        const mi = d.mines.findIndex((m) => m[0] === r && m[1] === c);
        if (mi >= 0 && grid[r][c] < 0) {
            d.mines.splice(mi, 1); p.shots[k] = "miss"; p.stun = true;
            return { res: "mine" };
        }
        const idx = grid[r][c];
        if (idx < 0) { p.shots[k] = "miss"; return { res: "miss" }; }
        const s = d.ships[idx];
        s.hits++; p.shots[k] = "hit"; p.money += HIT_PAY;
        if (s.hits >= s.len) {
            s.sunk = true; p.money += SINK_PAY;
            s.cells.forEach((rc) => { p.shots[key(rc[0], rc[1])] = "sunk"; });
            return { res: "sunk", ship: s };
        }
        return { res: "hit", ship: s };
    }
    /* Special weapons hit ships directly: no mines, no stun, no double damage. */
    function forceHit(a, r, c) {
        const p = state.players[a], d = state.players[1 - a], k = key(r, c);
        if (p.shots[k]) return null;
        const idx = gridOf(d)[r][c];
        if (idx < 0) { p.shots[k] = "miss"; return { res: "miss" }; }
        const s = d.ships[idx];
        s.hits++; p.shots[k] = "hit"; p.money += HIT_PAY;
        if (s.hits >= s.len) {
            s.sunk = true; p.money += SINK_PAY;
            s.cells.forEach((rc) => { p.shots[key(rc[0], rc[1])] = "sunk"; });
            return { res: "sunk", ship: s };
        }
        return { res: "hit", ship: s };
    }
    function checkWin(a) {
        if (!allSunk(state.players[1 - a])) return false;
        state.phase = "over"; state.winner = a;
        setEv("over", null, null, { winner: a, campaignLevel: state.campaignLevel, objective: state.objective });
        if (!online && a === mySide()) onCampaignWin();
        return true;
    }
    function onCampaignWin() {
        if (!campaign || !levelCfg) return;
        const wonId = levelCfg.id | 0;
        const next = wonId + 1;
        if (next > (campaign.maxUnlocked | 0)) campaign.maxUnlocked = next;
        // Advance current to next if player just cleared the frontier; don't regress.
        if (wonId >= (campaign.current | 0)) campaign.current = next;
        else campaign.current = Math.max(campaign.current | 0, next);
        saveCampaign();
    }
    function maybeFailShotLimit(actor) {
        if (online || !state || state.phase !== "battle") return;
        if (actor !== 0) return;
        const limit = state.shotLimit | 0;
        if (!limit) return;
        const fired = state.shotsFiredBy[0] | 0;
        if (fired >= limit && state.winner == null) {
            state.phase = "over";
            state.winner = AI_SIDE;
            setEv("over", null, null, { winner: AI_SIDE, campaignLevel: state.campaignLevel, objective: state.objective, reason: "shotlimit" });
        }
    }
    function passTurn(from) {
        let nxt = 1 - from;
        if (state.players[nxt].stun) {
            state.players[nxt].stun = false;
            if (state.ev) state.ev.stunned = state.players[nxt].name;
            nxt = from;
        }
        state.turn = nxt;
        state.players[nxt].money += INCOME;
    }
    function doFire(a, r, c) {
        const out = resolveShot(a, r, c);
        if (out.res === "sunk")
            setEv("sunk", 1 - a, out.ship.cells.map((rc) => ({ r: rc[0], c: rc[1], res: "sunk" })), { actor: a, ship: out.ship.name });
        else
            setEv(out.res, 1 - a, [{ r, c, res: out.res }], { actor: a });
        if (checkWin(a)) return out.res;
        if (out.res === "miss" || out.res === "mine") passTurn(a);   // hit/sunk => same player keeps the turn
        return out.res;
    }
    function doStrike(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a];
        const cells = plusCells(r, c).filter((rc) => !p.shots[key(rc[0], rc[1])]);
        if (!cells.length) return false;
        p.money -= COST.strike;
        let any = false; const fx = [];
        cells.forEach((rc) => {
            const o = resolveShot(a, rc[0], rc[1]);
            if (o.res === "hit" || o.res === "sunk") any = true;
            fx.push({ r: rc[0], c: rc[1], res: o.res });
        });
        const n = fx.filter((f) => f.res === "hit" || f.res === "sunk").length;
        setEv("strike", 1 - a, fx, { actor: a, n });
        if (checkWin(a)) return true;
        if (!any) passTurn(a);
        return true;
    }
    function doRadar(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a], d = state.players[1 - a], grid = gridOf(d);
        p.money -= COST.radar;
        area3(r, c).forEach((rc) => {
            p.scans[key(rc[0], rc[1])] = grid[rc[0]][rc[1]] >= 0 ? 1
                : (d.mines.some((m) => m[0] === rc[0] && m[1] === rc[1]) ? 2 : 0);
        });
        setEv("radar", 1 - a, [{ r, c, res: "scan" }], { actor: a });
        passTurn(a);
        return true;
    }
    /* Torpedo: runs along one full row/column, marking water as it goes and
     * stopping on the first ship (hit) or enemy mine (detonation + stun). */
    function doTorpedo(a, r, c, h) {
        if (!inb(r, c)) return false;
        const p = state.players[a], d = state.players[1 - a], grid = gridOf(d);
        p.money -= COST.torpedo;
        const cells = [], path = rayCells(r, c, h).map((rc) => ({ r: rc[0], c: rc[1] }));
        let detonated = false;
        for (const rc of path) {
            const k = key(rc.r, rc.c);
            if (p.shots[k]) continue;                    // already marked: fly past it
            const mi = d.mines.findIndex((m) => m[0] === rc.r && m[1] === rc.c);
            const idx = grid[rc.r][rc.c];
            if (mi >= 0 && idx < 0) {                    // mine counters the torpedo
                d.mines.splice(mi, 1); p.shots[k] = "mine"; p.stun = true;
                cells.push({ r: rc.r, c: rc.c, res: "mine" }); detonated = true;
                break;
            }
            if (idx >= 0) {                              // first ship cell stops the run
                const s = d.ships[idx];
                s.hits++; p.shots[k] = "hit"; p.money += HIT_PAY;
                if (s.hits >= s.len) {
                    s.sunk = true; p.money += SINK_PAY;
                    s.cells.forEach((cc) => { p.shots[key(cc[0], cc[1])] = "sunk"; });
                }
                cells.push({ r: rc.r, c: rc.c, res: s.sunk ? "sunk" : "hit" });
                break;
            }
            p.shots[k] = "miss";
            cells.push({ r: rc.r, c: rc.c, res: "miss" });
        }
        const n = cells.filter((f) => f.res === "hit" || f.res === "sunk").length;
        setEv("torpedo", 1 - a, cells, { actor: a, n, path, horiz: h, detonated });
        if (checkWin(a)) return true;
        if (!n) passTurn(a);                             // mine detonation also ends the run
        return true;
    }
    /* Aircraft: bombs a 3×2 footprint instead of picking ship cells directly. */
    function doAircraft(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a], area = area32(r, c);
        p.money -= COST.aircraft;
        const cells = [];
        area.forEach((rc) => {
            const k = key(rc[0], rc[1]);
            if (!p.shots[k]) {
                const o = forceHit(a, rc[0], rc[1]);
                if (o) cells.push({ r: rc[0], c: rc[1], res: o.res });
            }
        });
        const n = cells.filter((f) => f.res === "hit" || f.res === "sunk").length;
        setEv("aircraft", 1 - a, cells, { actor: a, n });
        if (checkWin(a)) return true;
        if (!n) passTurn(a);
        return true;
    }
    /* Submarine: guaranteed single strike on an intact, unhit enemy ship cell,
     * plus a 3×3 sonar sweep around the contact. */
    function doSubmarine(a) {
        const p = state.players[a], d = state.players[1 - a], grid = gridOf(d), opts = [];
        d.ships.forEach((s) => {
            if (s.cells && !s.sunk) s.cells.forEach((rc) => { if (!p.shots[key(rc[0], rc[1])]) opts.push(rc); });
        });
        if (!opts.length) return false;
        p.money -= COST.submarine;
        const rc = opts[rand(opts.length)], r = rc[0], c = rc[1];
        area3(r, c).forEach((pt) => {
            p.scans[key(pt[0], pt[1])] = grid[pt[0]][pt[1]] >= 0 ? 1
                : (d.mines.some((m) => m[0] === pt[0] && m[1] === pt[1]) ? 2 : 0);
        });
        const o = forceHit(a, r, c);
        const cells = [{ r, c, res: "scan" }];
        if (o) cells.push({ r, c, res: o.res });
        setEv("submarine", 1 - a, cells, { actor: a, n: o ? 1 : 0 });
        if (checkWin(a)) return true;
        return true;                                     // guaranteed hit: keep the turn
    }
    /* Nuclear bomb: instantly sinks every ship caught in the 3×3 blast. */
    function doNuclear(a, r, c) {
        if (!inb(r, c)) return false;
        const p = state.players[a], d = state.players[1 - a], grid = gridOf(d), area = area3(r, c);
        if (!area.some((rc) => grid[rc[0]][rc[1]] >= 0 && !d.ships[grid[rc[0]][rc[1]]].sunk)) return false;
        p.money -= COST.nuclear;
        const sunk = new Set(), cells = [];
        area.forEach((rc) => {
            const idx = grid[rc[0]][rc[1]], k = key(rc[0], rc[1]);
            if (idx >= 0) {
                const s = d.ships[idx];
                if (!s.sunk) { s.sunk = true; s.hits = s.len; sunk.add(s.name); p.money += SINK_PAY; }
                s.cells.forEach((cc) => { p.shots[key(cc[0], cc[1])] = "sunk"; });
                cells.push({ r: rc[0], c: rc[1], res: "sunk" });
            } else {
                p.shots[k] = "miss";
                cells.push({ r: rc[0], c: rc[1], res: "miss" });
            }
        });
        cells.push({ r, c, res: "nuclear" });
        setEv("nuclear", 1 - a, cells, { actor: a, n: sunk.size });
        checkWin(a);
        return true;
    }
    function doEmp(a) {
        const p = state.players[a], d = state.players[1 - a];
        if (state.phase !== "battle" || state.turn !== a || d.stun || p.money < COST.emp) return false;
        p.money -= COST.emp; d.stun = true;
        setEv("emp", null, null, { actor: a });
        return true;
    }
    function doRepair(a) {
        const p = state.players[a], d = state.players[1 - a];
        const dmg = p.ships.filter((s) => s.cells && !s.sunk && s.hits > 0);
        if (!dmg.length || p.money < COST.repair) return false;
        const s = dmg.reduce((x, y) => (y.hits > x.hits ? y : x));
        p.money -= COST.repair; s.hits--;
        for (const rc of s.cells) {
            const k = key(rc[0], rc[1]);
            if (d.shots[k] === "hit") { delete d.shots[k]; break; }
        }
        setEv("repair", null, null, { actor: a, ship: s.name });
        return true;
    }
    function doMine(a, r, c) {
        const p = state.players[a];
        p.money -= COST.mine; p.mines.push([r, c]);
        setEv("mineplace", null, null, { actor: a });
    }
    function startBattle() {
        state.phase = "battle";
        state.turn = rand(2);   // random first turn
        setEv("start", null, null, { name: state.players[state.turn].name, level: state.campaignLevel, objective: state.objective });
    }

    /* ---------- actions (host-authoritative) ---------- */
    function applyAction(action, actor) {
        if (!state || !action || typeof action !== "object") return;
        if (actor !== 0 && actor !== 1) return;
        const p = state.players[actor];
        switch (action.type) {
            case "hello":
                if (typeof action.name === "string" && action.name.trim()) p.name = action.name.trim().slice(0, 20);
                else return;
                break;
            case "place": {
                if (state.phase !== "setup" || p.ready) return;
                const s = p.ships[action.ship | 0];
                if (!s || s.cells) return;
                const r = action.r | 0, c = action.c | 0, h = !!action.horiz;
                if (!canPlace(gridOf(p), r, c, s.len, h)) return;
                s.cells = cellsOf(r, c, s.len, h); s.horiz = h;
                break;
            }
            case "auto":
                if (state.phase !== "setup" || p.ready) return;
                autoFleet(p);
                break;
            case "clear":
                if (state.phase !== "setup" || p.ready) return;
                p.ships.forEach((s) => { s.cells = null; s.hits = 0; s.sunk = false; s.horiz = true; });
                break;
            case "ready":
                if (state.phase !== "setup" || p.ready || !allPlaced(p)) return;
                p.ready = true;
                if (!online && actor === 0) {
                    const a = state.players[AI_SIDE];
                    if (levelCfg && levelCfg.fleet) placeFleetFromSpec(a, levelCfg.fleet);
                    else autoFleet(a);
                    const mineCount = (levelCfg && levelCfg.aiMines != null) ? (levelCfg.aiMines | 0) : 2;
                    for (let i = 0; i < mineCount; i++) { const sp = mineSpot(AI_SIDE); if (sp) doMine(AI_SIDE, sp[0], sp[1]); }
                    a.ready = true;
                }
                if (state.players[0].ready && state.players[1].ready) startBattle();
                else setEv("ready", null, null, { name: p.name });
                break;
            case "mine": {
                const r = action.r | 0, c = action.c | 0;
                const phaseOk = state.phase === "setup" ? !p.ready : (state.phase === "battle" && state.turn === actor);
                if (!phaseOk || !mineOk(actor, r, c)) return;
                doMine(actor, r, c);
                break;
            }
            case "radar":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.radar) return;
                if (!doRadar(actor, action.r | 0, action.c | 0)) return;
                break;
            case "strike":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.strike) return;
                if (!doStrike(actor, action.r | 0, action.c | 0)) return;
                break;
            case "torpedo":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.torpedo) return;
                if (!doTorpedo(actor, action.r | 0, action.c | 0, !!action.horiz)) return;
                break;
            case "aircraft":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.aircraft) return;
                if (!doAircraft(actor, action.r | 0, action.c | 0)) return;
                break;
            case "submarine":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.submarine) return;
                if (!doSubmarine(actor)) return;
                break;
            case "nuclear":
                if (state.phase !== "battle" || state.turn !== actor || p.money < COST.nuclear) return;
                if (!doNuclear(actor, action.r | 0, action.c | 0)) return;
                break;
            case "emp":
                if (!doEmp(actor)) return;
                break;
            case "repair":
                if (state.phase !== "battle" || state.turn !== actor) return;
                if (!doRepair(actor)) return;
                break;
            case "fire": {
                if (state.phase !== "battle" || state.turn !== actor) return;
                const r = action.r | 0, c = action.c | 0;
                if (!inb(r, c) || p.shots[key(r, c)]) return;
                state.shotsFiredBy[actor] = (state.shotsFiredBy[actor] | 0) + 1;
                doFire(actor, r, c);
                maybeFailShotLimit(actor);
                break;
            }
            default:
                return;
        }
        publish();
    }

    function publish() {
        render();
        if (online && room.isHost) room.publishState(state).catch(console.warn);
        if (!online) maybeAI();
    }
    function submitAction(action) {
        if (online && !room.isHost) { room.sendAction(action).catch(console.warn); return; }
        applyAction(action, mySide());
    }

    /* ---------- AI ---------- */
    function aiPick(a) {
        const p = state.players[a];
        const tried = (r, c) => Boolean(p.shots[key(r, c)]);
        const scanHits = [];
        Object.keys(p.scans).forEach((k) => {
            if (p.scans[k] === 1 && !p.shots[k]) { const pt = k.split(","); scanHits.push([+pt[0], +pt[1]]); }
        });
        if (scanHits.length) return scanHits[rand(scanHits.length)];
        const pend = [];
        Object.keys(p.shots).forEach((k) => {
            if (p.shots[k] === "hit") { const pt = k.split(","); pend.push([+pt[0], +pt[1]]); }
        });
        if (pend.length) {
            for (let i = 0; i < pend.length; i++)
                for (let j = i + 1; j < pend.length; j++) {
                    const r1 = pend[i][0], c1 = pend[i][1], r2 = pend[j][0], c2 = pend[j][1];
                    let cand = [];
                    if (r1 === r2) { const lo = Math.min(c1, c2), hi = Math.max(c1, c2); cand = [[r1, lo - 1], [r1, hi + 1]]; }
                    else if (c1 === c2) { const lo = Math.min(r1, r2), hi = Math.max(r1, r2); cand = [[lo - 1, c1], [hi + 1, c1]]; }
                    const ok = cand.filter((rc) => inb(rc[0], rc[1]) && !tried(rc[0], rc[1]));
                    if (ok.length) return ok[rand(ok.length)];
                }
            const opts = [];
            pend.forEach((rc) => ORTH.forEach((d) => {
                const r2 = rc[0] + d[0], c2 = rc[1] + d[1];
                if (inb(r2, c2) && !tried(r2, c2)) opts.push([r2, c2]);
            }));
            if (opts.length) return opts[rand(opts.length)];
        }
        let free = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const v = p.scans[key(r, c)];
            if (!tried(r, c) && v !== 0 && v !== 2) free.push([r, c]);
        }
        if (!free.length)
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!tried(r, c)) free.push([r, c]);
        if (!free.length) return null;
        const par = free.filter((rc) => (rc[0] + rc[1]) % 2 === 0);
        const pool = par.length ? par : free;
        return pool[rand(pool.length)];
    }
    function strikeCenter(a) {
        const p = state.players[a], pend = [], sh = [];
        Object.keys(p.shots).forEach((k) => {
            if (p.shots[k] === "hit") { const pt = k.split(","); pend.push([+pt[0], +pt[1]]); }
        });
        if (pend.length) return pend[rand(pend.length)];
        Object.keys(p.scans).forEach((k) => {
            if (p.scans[k] === 1 && !p.shots[k]) { const pt = k.split(","); sh.push([+pt[0], +pt[1]]); }
        });
        return sh.length ? sh[rand(sh.length)] : null;
    }
    function aiTurn() {
        if (online || !state || destroyed || paused) return;
        if (state.phase !== "battle" || state.turn !== AI_SIDE || state.winner != null || cheats.freeze) return;
        const p = state.players[AI_SIDE], d = state.players[1 - AI_SIDE];
        const skill = Math.max(0, Math.min(4, state.aiSkill | 0));
        const dmg = p.ships.some((s) => s.cells && !s.sunk && s.hits > 0);
        if (dmg && p.money >= COST.repair && Math.random() < (0.20 + skill * 0.08)) doRepair(AI_SIDE);
        if (p.money >= COST.mine && p.mines.length < (2 + skill) && Math.random() < (0.05 + skill * 0.04)) {
            const sp = mineSpot(AI_SIDE); if (sp) doMine(AI_SIDE, sp[0], sp[1]);
        }
        const ctr = strikeCenter(AI_SIDE);
        if (skill >= 3 && ctr && p.money >= COST.nuclear && Math.random() < (0.08 + skill * 0.02) && doNuclear(AI_SIDE, ctr[0], ctr[1])) { publish(); return; }
        if (skill >= 2 && ctr && p.money >= COST.aircraft && Math.random() < (0.10 + skill * 0.03) && doAircraft(AI_SIDE, ctr[0], ctr[1])) { publish(); return; }
        if (skill >= 2 && p.money >= COST.submarine && Math.random() < (0.10 + skill * 0.03) && doSubmarine(AI_SIDE)) { publish(); return; }
        if (skill >= 2 && p.money >= COST.emp && !d.stun && Math.random() < (0.06 + skill * 0.03) && doEmp(AI_SIDE)) { publish(); return; }
        if (skill >= 1 && ctr && p.money >= COST.strike && Math.random() < (0.20 + skill * 0.10) && doStrike(AI_SIDE, ctr[0], ctr[1])) { publish(); return; }
        if (skill >= 1 && p.money >= COST.radar && Math.random() < (0.10 + skill * 0.04)) { doRadar(AI_SIDE, rand(N), rand(N)); publish(); return; }
        let pick = aiPick(AI_SIDE);
        if (skill <= 0 && Math.random() < 0.35) {
            const free = [];
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!p.shots[key(r, c)]) free.push([r, c]);
            if (free.length) pick = free[rand(free.length)];
        } else if (skill === 1 && Math.random() < 0.15) {
            const free = [];
            for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!p.shots[key(r, c)]) free.push([r, c]);
            if (free.length) pick = free[rand(free.length)];
        }
        if (pick) doFire(AI_SIDE, pick[0], pick[1]); else passTurn(AI_SIDE);
        publish();
    }
    function maybeAI() {
        if (online || !state || destroyed || paused) return;
        if (aiTimer) { clearTimeout(aiTimer); timers.delete(aiTimer); aiTimer = null; }
        if (state.phase === "battle" && state.turn === AI_SIDE && state.winner == null && !cheats.freeze)
            aiTimer = later(950, () => { aiTimer = null; aiTurn(); });
    }

    /* ---------- markup ---------- */
    /* ---------- shell (UI kit) ---------- */
    const ui = createGameShell(root, {
      prefix: "bsr",
      boardClass: "bs-stage",
      category: context.category || META.category,
      hud: { hiddenChips: ["turn", "round", "score", "best"] },
      info: [
        { raw: '<span class="gui-chip bs-chip status" data-status data-tone="idle">Ready</span>' },
        { raw: '<span class="gui-chip bs-chip" data-level-chip hidden>Level<b data-hud="level">1</b></span>' },
        { raw: '<span class="gui-chip bs-chip" data-obj-chip hidden>Goal<b data-hud="objective">—</b></span>' },
        { raw: '<span class="gui-chip bs-chip" data-side hidden>You: P1</span>' },
        { raw: '<span class="gui-chip bs-chip">Credits<b data-hud="money">$60</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Shots<b data-hud="shots">0</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Hits<b data-hud="hits">0</b></span>' },
        { raw: '<span class="gui-chip bs-chip">Enemy<b data-hud="sunk">0/5</b></span>' },
        { raw: '<span class="gui-chip bs-chip warn" data-stun hidden>Enemy disabled</span>' },
      ],
      board: {
        type: "builder",
        build(board, { mk }) {
          const setup = mk("div", { class: "bs-bar", "data-setupbar": "" }, board);
          mk("div", { class: "bs-ships", "data-ships": "" }, setup);
          const row = mk("div", { class: "bs-row" }, setup);
          for (const [act, label] of [["rotate", "Rotate"], ["auto", "Auto deploy"], ["clear", "Clear"], ["ready", "Start battle"]]) {
            const attrs = { class: act === "rotate" ? "bs-b icon" : act === "ready" ? "bs-b pri" : "bs-b", type: "button", "data-act": act };
            if (act === "rotate") { attrs["data-rotate"] = ""; attrs["aria-label"] = "Rotate (R)"; attrs.title = "Rotate (R)"; }
            if (act === "ready") { attrs["data-ready"] = ""; attrs.disabled = ""; }
            const b = mk("button", attrs, row);
            if (act === "rotate") b.innerHTML = iconSVG("rotateCw", { size: 15 });
            else mk("span", { class: "gui-btn-label", text: label }, b);
          }
          const shop = mk("div", { class: "bs-bar bs-shop", "data-shopbar": "" }, board);
          for (const [buy, label, price] of [
            ["mine", "Mine", "$20"], ["radar", "Radar", "$30"], ["strike", "Airstrike", "$50"],
            ["torpedo", "Torpedo", "$40"], ["aircraft", "Aircraft", "$65"], ["submarine", "Submarine", "$55"],
            ["nuclear", "Nuclear", "$100"], ["emp", "EMP", "$45"], ["repair", "Repair", "$35"],
          ]) {
            const b = mk("button", { class: buy === "nuclear" ? "bs-b danger" : "bs-b", type: "button", "data-buy": buy }, shop);
            b.append(document.createTextNode(label));
            mk("em", { text: price }, b);
          }
          const boards = mk("div", { class: "bs-boards" }, board);
          for (const [side, label] of [["you", "Your fleet"], ["foe", "Enemy waters"]]) {
            const col = mk("div", { class: "bs-col" }, boards);
            mk("div", { class: "bs-head", text: label }, col);
            const wrap = mk("div", { class: "bs-board", "data-board-side": side }, col);
            mk("svg", { viewBox: "0 0 320 320", role: "img", "aria-label": label }, wrap);
            mk("div", { class: "bs-fleet", "data-fleet": side }, col);
          }
          mk("div", { class: "bs-toasts", "data-toasts": "" }, board);
          return {};
        },
      },
      overlays: {
        cheat: {
          title: "Cheats",
          closeLabel: "Close", closeAction: "close",
          cardActions: [
            { key: "cheat", value: "cash", label: "+ $500" },
            { key: "cheat", value: "reveal", label: "Reveal fleet" },
            { key: "cheat", value: "mines", label: "Reveal mines" },
            { key: "cheat", value: "freeze", label: "Freeze AI" },
            { key: "cheat", value: "snipe", label: "Guaranteed hit" },
            { key: "cheat", value: "stun", label: "Disable enemy" },
            { key: "cheat", value: "win", label: "Sink all · win", variant: "danger" },
          ],
        },
        pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
        over: {
          title: '<span data-el="overTitle">Victory</span>',
          body: '<p data-el="overStats"></p><p data-el="overLevel" style="margin-top:8px;opacity:.85;font-size:12px"></p><div style="margin-top:10px"><button class="gui-btn" type="button" data-act="replay-level" data-replay-level>Replay level</button></div>',
          note: "Campaign",
          primary: "Continue", primaryAction: "again",
        },
        help: {
          title: "How to play",
          closeLabel: "Close", closeAction: "help-close",
          sections: [
            { title: "Desktop", items: [
              "Select a ship, then click your grid to deploy it. Ships need a 1-cell gap.",
              '<span class="gui-kbd">R</span> rotate · <span class="gui-kbd">1–5</span> select ship · <span class="gui-kbd">Auto deploy</span> asks for confirmation.',
              "Arrow keys / <span class=\"gui-kbd\">WASD</span> move the cursor · <span class=\"gui-kbd\">Enter</span> or click to fire.",
              "Right-click cancels targeting or rotates the selected ship.",
              '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">Shift+R</span> restart.',
            ] },
            { title: "Mobile", items: [
              "Tap a ship, then tap your grid to deploy. Tap enemy waters to fire.",
              "Fleet and shop buttons sit directly above the two grids.",
            ] },
            { title: "Rules", items: [
              "Hits earn credits; sinking a ship pays a bonus and reveals it.",
              "A miss passes the turn; a hit lets you fire again.",
              "Mines can be laid during deployment and skip the enemy's next turn; radar scans 3×3 and airstrike hits a plus.",
              "Torpedo runs along a full row/column until it hits a ship (R flips the axis) — an enemy mine stops it and stuns you.",
              "Aircraft bombs a 3×2 area; submarine guarantees one hit on an intact ship cell plus a 3×3 sonar sweep.",
              "Nuclear bomb sinks every ship in a 3×3 blast; EMP disables the enemy's next turn.",
              "Sink all five enemy ships before your own fleet is destroyed.",
              "Cheats, pause and restart are unavailable in multiplayer rooms.",
            ] },
          ],
          note: "Press H to reopen this guide",
          primary: "Got it", primaryAction: "help-close",
        },
        autodeploy: {
          title: "Auto deploy?",
          body: '<p>Your current ship placements will be replaced with a randomly generated fleet.</p>',
          note: "Ask again every time",
          closeLabel: "Cancel", closeAction: "autodeploy-cancel",
          primary: "Deploy fleet", primaryAction: "autodeploy-confirm",
        },
      },
    });

    /* ---------- board scaffolding ---------- */
    const boards = {};
    root.querySelectorAll(".bs-board").forEach((wrap) => {
        const side = wrap.dataset.boardSide;
        const svg = wrap.querySelector("svg");
        const cells = mk("g", {}, svg);
        for (let r = 0; r < N; r++)
            for (let c = 0; c < N; c++)
                mk("rect", { x: c * CS + 0.5, y: r * CS + 0.5, width: CS - 1, height: CS - 1, class: "bs-cell" }, cells);
        boards[side] = {
            wrap, svg,
            buffer: mk("g", {}, svg), ships: mk("g", {}, svg), icons: mk("g", {}, svg),
            marks: mk("g", {}, svg), ghost: mk("g", {}, svg), fx: mk("g", {}, svg)
        };
    });

    /* ---------- drawing ---------- */
    function shipArt(parent, s, style) {
        const b = box(s.cells);
        const L = s.len * CS - 10, W = CS * 0.6;
        const cx = (b.c0 + b.c1 + 1) * CS / 2, cy = (b.r0 + b.r1 + 1) * CS / 2;
        const tr = s.horiz
            ? "translate(" + (cx - L / 2) + "," + (cy - W / 2) + ")"
            : "translate(" + cx + "," + cy + ") rotate(90) translate(" + (-L / 2) + "," + (-W / 2) + ")";
        const g = mk("g", { transform: tr, class: "bs-shipart" + (style === "sunk" ? " sunk" : style === "ghost" ? " ghost" : "") }, parent);
        const hull = "M5 " + (W / 2) + " C5 " + (W * 0.14) + " 11 2 19 2 L " + (L - 20) + " 2 C " + (L - 9) + " 2 " + (L - 3) + " " + (W * 0.32) + " " + (L - 1) + " " + (W / 2) +
            " C " + (L - 3) + " " + (W * 0.68) + " " + (L - 9) + " " + (W - 2) + " " + (L - 20) + " " + (W - 2) + " L 19 " + (W - 2) + " C 11 " + (W - 2) + " 5 " + (W * 0.86) + " 5 " + (W / 2) + " Z";
        mk("path", { d: hull, class: "hull" }, g);
        mk("rect", { x: 13, y: W * 0.24, width: Math.max(6, L - 34), height: W * 0.52, rx: 3.5, class: "deck" }, g);
        mk("rect", { x: L * 0.4, y: W * 0.14, width: Math.max(10, L * 0.16), height: W * 0.72, rx: 2.5, class: "bridge" }, g);
        mk("circle", { cx: L * 0.22, cy: W / 2, r: W * 0.17, class: "turret" }, g);
        mk("line", { x1: L * 0.22, y1: W / 2, x2: L * 0.22 + W * 0.34, y2: W / 2, class: "barrel" }, g);
        if (s.len > 2) {
            mk("circle", { cx: L * 0.72, cy: W / 2, r: W * 0.15, class: "turret" }, g);
            mk("line", { x1: L * 0.72, y1: W / 2, x2: L * 0.72 + W * 0.3, y2: W / 2, class: "barrel" }, g);
        }
        mk("circle", { cx: L * 0.48, cy: W * 0.5, r: 1.6, class: "mast" }, g);
        return g;
    }
    function bufferRect(parent, cells, cls) {
        const b = box(cells);
        const x0 = Math.max(0, b.c0 - 1), y0 = Math.max(0, b.r0 - 1);
        const x1 = Math.min(N - 1, b.c1 + 1), y1 = Math.min(N - 1, b.r1 + 1);
        mk("rect", { x: x0 * CS + 1.5, y: y0 * CS + 1.5, width: (x1 - x0 + 1) * CS - 3, height: (y1 - y0 + 1) * CS - 3, rx: 7, class: cls || "bs-buffer" }, parent);
    }
    function flame(parent, r, c) {
        const g = mk("g", { transform: "translate(" + (c * CS + CS / 2) + "," + (r * CS + CS / 2) + ")" }, parent);
        mk("path", { d: "M0 -11 C4 -6 8.5 -3.5 8.5 3 A8.5 8.5 0 0 1 -8.5 3 C-8.5 -3.5 -4 -6 0 -11 Z", fill: "#fb923c" }, g);
        mk("path", { d: "M0 -3 C2.4 -0.5 3.6 1.4 3.2 3.6 A3.6 3.6 0 0 1 -3.2 3.6 C-3.6 1.4 -2.4 -0.5 0 -3 Z", fill: "#fde047" }, g);
    }
    function mineIcon(parent, r, c) {
        const g = mk("g", { transform: "translate(" + (c * CS + CS / 2) + "," + (r * CS + CS / 2) + ")" }, parent);
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            mk("line", { x1: Math.cos(a) * 4.5, y1: Math.sin(a) * 4.5, x2: Math.cos(a) * 8, y2: Math.sin(a) * 8, class: "bs-spike" }, g);
        }
        mk("circle", { r: 4.6, class: "bs-mine" }, g);
    }
    function scanMark(parent, r, c, v) {
        const x = c * CS + CS / 2, y = r * CS + CS / 2;
        if (v === 1) mk("path", { d: "M" + x + " " + (y - 5) + " L" + (x + 5) + " " + y + " L" + x + " " + (y + 5) + " L" + (x - 5) + " " + y + " Z", class: "bs-scan1" }, parent);
        else if (v === 2) {
            mk("line", { x1: x - 4, y1: y - 4, x2: x + 4, y2: y + 4, class: "bs-scan2" }, parent);
            mk("line", { x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 4, class: "bs-scan2" }, parent);
        } else mk("circle", { cx: x, cy: y, r: 1.6, class: "bs-scan0" }, parent);
    }
    function drawMarks(parent, shots) {
        Object.keys(shots).forEach((k) => {
            const pt = k.split(","), r = +pt[0], c = +pt[1];
            if (shots[k] === "miss") mk("circle", { cx: c * CS + CS / 2, cy: r * CS + CS / 2, r: 3.2, class: "bs-missdot" }, parent);
            else flame(parent, r, c);
        });
    }
    function renderBoard(screen) {
        const B = boards[screen];
        const owner = screen === "you" ? mySide() : 1 - mySide();
        const p = state.players[owner], enemy = state.players[1 - owner];
        B.buffer.innerHTML = ""; B.ships.innerHTML = ""; B.icons.innerHTML = ""; B.marks.innerHTML = "";
        if (screen === "you") {
            p.ships.forEach((s) => {
                if (!s.cells) return;
                bufferRect(B.buffer, s.cells);
                shipArt(B.ships, s, s.sunk ? "sunk" : "own");
            });
            p.mines.forEach((m) => mineIcon(B.icons, m[0], m[1]));
            drawMarks(B.marks, enemy.shots);
        } else {
            p.ships.forEach((s) => {
                if (!s.cells) return;
                if (s.sunk) shipArt(B.ships, s, "sunk");
                else if (!online && cheats.reveal) shipArt(B.ships, s, "ghost");
            });
            if (!online && cheats.mines) p.mines.forEach((m) => mineIcon(B.icons, m[0], m[1]));
            Object.keys(enemy.scans).forEach((k) => {
                const pt = k.split(",");
                scanMark(B.icons, +pt[0], +pt[1], enemy.scans[k]);
            });
            drawMarks(B.marks, enemy.shots);
        }
    }
    const activeScreen = () => state.phase === "setup" ? "you" : aim === "mine" ? "you" : "foe";
    function renderGhost() {
        boards.you.ghost.innerHTML = ""; boards.foe.ghost.innerHTML = "";
        if (!state) return;
        const p = me(), phase = state.phase;
        if (cursorOn && phase !== "over")
            mk("rect", { x: cursor.c * CS + 1.5, y: cursor.r * CS + 1.5, width: CS - 3, height: CS - 3, rx: 4, class: "bs-cursor" }, boards[activeScreen()].ghost);
        if (phase === "setup") {
            const cell = hover.you || (cursorOn ? cursor : null);
            const s = p.ships[sel];
            if (cell && s && !s.cells && !p.ready) {
                const h = orient === "H", ok = canPlace(gridOf(p), cell.r, cell.c, s.len, h);
                for (let i = 0; i < s.len; i++) {
                    const rr = h ? cell.r : cell.r + i, cc = h ? cell.c + i : cell.c;
                    if (!inb(rr, cc)) continue;
                    mk("rect", { x: cc * CS + 3, y: rr * CS + 3, width: CS - 6, height: CS - 6, rx: 5, class: ok ? "bs-g-ok" : "bs-g-bad" }, boards.you.ghost);
                }
                const cs = cellsOf(cell.r, cell.c, s.len, h);
                if (cs) bufferRect(boards.you.ghost, cs, ok ? "bs-gb-ok" : "bs-gb-bad");
            }
        } else if (aim === "mine") {
            const cell = hover.you || (cursorOn ? cursor : null);
            if (cell) mk("rect", { x: cell.c * CS + 3, y: cell.r * CS + 3, width: CS - 6, height: CS - 6, rx: 5, class: mineOk(mySide(), cell.r, cell.c) ? "bs-g-ok" : "bs-g-bad" }, boards.you.ghost);
        } else if (aim === "radar" || aim === "strike" || aim === "torpedo" || aim === "aircraft" || aim === "nuclear") {
            const cell = hover.foe || (cursorOn ? cursor : null);
            if (cell) {
                const list = aim === "strike" ? plusCells(cell.r, cell.c)
                    : aim === "torpedo" ? rayCells(cell.r, cell.c, orient === "H")
                        : aim === "aircraft" ? area32(cell.r, cell.c)
                            : area3(cell.r, cell.c);
                list.forEach((rc) => mk("rect", {
                    x: rc[1] * CS + 3, y: rc[0] * CS + 3, width: CS - 6, height: CS - 6, rx: 5,
                    class: aim === "nuclear" ? "bs-g-nuke" : "bs-g-aim",
                }, boards.foe.ghost));
            }
        }
    }
    function renderFleets() {
        [["you", me()], ["foe", foe()]].forEach((pair) => {
            const boxEl = root.querySelector('[data-fleet="' + pair[0] + '"]');
            boxEl.innerHTML = "";
            pair[1].ships.forEach((s) => {
                const row = document.createElement("div");
                row.className = "bs-frow" + (s.sunk ? " sunk" : "");
                const nm = document.createElement("span");
                nm.textContent = s.name;
                const pips = document.createElement("span");
                pips.className = "bs-pips";
                for (let i = 0; i < s.len; i++) {
                    const dot = document.createElement("i");
                    if (i < s.hits) dot.className = "on";
                    pips.appendChild(dot);
                }
                row.appendChild(nm); row.appendChild(pips);
                boxEl.appendChild(row);
            });
        });
    }
    function renderHud() {
        const p = me(), d = foe();
        const shots = Object.keys(p.shots).length;
        const hits = Object.keys(p.shots).filter((k) => p.shots[k] !== "miss").length;
        $('[data-hud="money"]').textContent = "$" + p.money;
        $('[data-hud="shots"]').textContent = shots;
        $('[data-hud="hits"]').textContent = hits;
        $('[data-hud="sunk"]').textContent = d.ships.filter((s) => s.sunk).length + "/5";
        const sideChip = $("[data-side]");
        sideChip.hidden = !online;
        sideChip.textContent = "You: P" + (mySide() + 1);
        const lvlChip = $("[data-level-chip]");
        const objChip = $("[data-obj-chip]");
        const showCampaign = !online && state.campaignLevel;
        if (lvlChip) {
            lvlChip.hidden = !showCampaign;
            const lbl = state.endless ? ("Endless " + ((state.campaignLevel | 0) - 100)) : ("" + (state.campaignLevel | 0));
            const el = lvlChip.querySelector('[data-hud="level"]');
            if (el) el.textContent = lbl;
        }
        if (objChip) {
            const limit = state.shotLimit | 0;
            objChip.hidden = !showCampaign;
            const el = objChip.querySelector('[data-hud="objective"]');
            if (el) el.textContent = limit ? ((state.shotsFiredBy[0] | 0) + "/" + limit + " shots") : "Sink fleet";
        }
        $("[data-stun]").hidden = !d.stun;
        let text, tone;
        if (state.phase === "setup") { text = p.ready ? "Waiting for opponent" : "Deploy your fleet"; tone = "idle"; }
        else if (state.phase === "over") { text = state.winner === mySide() ? "Victory" : "Defeat"; tone = state.winner === mySide() ? "you" : "foe"; }
        else if (aim) { text = {
            mine: "Place mine on your waters", radar: "Pick radar center (3×3)", strike: "Pick airstrike center (+)",
            torpedo: "Pick torpedo origin (" + orient + ") · R flips axis", aircraft: "Pick aircraft bomb area (3×2)",
            nuclear: "Pick nuclear blast center (3×3)",
        }[aim]; tone = "you"; }
        else if (state.turn === mySide()) { text = "Your turn — fire"; tone = "you"; }
        else { text = state.players[state.turn].name + " is aiming…"; tone = "foe"; }
        const statusChip = $("[data-status]");
        statusChip.textContent = text;
        statusChip.dataset.tone = tone;
        boards.foe.wrap.classList.toggle("aim", state.phase === "battle" && state.turn === mySide() && !aim);
        boards.you.wrap.classList.toggle("aim", (state.phase === "setup" && !p.ready) || aim === "mine");
    }
    function renderSetup() {
        const bar = $("[data-setupbar]");
        bar.hidden = state.phase !== "setup";
        if (bar.hidden) return;
        const p = me(), boxEl = $("[data-ships]");
        boxEl.innerHTML = "";
        p.ships.forEach((s, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "bs-ship" + (i === sel && !s.cells ? " sel" : "") + (s.cells ? " done" : "");
            b.dataset.ship = i;
            b.disabled = Boolean(s.cells) || p.ready;
            b.textContent = s.name + " · " + s.len;
            boxEl.appendChild(b);
        });
        const rotateBtn = $("[data-rotate]");
        if (rotateBtn) {
          const tip = "Rotate · " + orient + " (R)";
          rotateBtn.title = tip;
          rotateBtn.setAttribute("aria-label", tip);
          rotateBtn.dataset.vert = orient === "V" ? "1" : "";
        }
        ["rotate", "auto", "clear"].forEach((a) => {
            const b = root.querySelector('[data-act="' + a + '"]');
            if (b) b.disabled = p.ready;
        });
        const rd = $("[data-ready]");
        rd.disabled = !allPlaced(p) || p.ready;
        rd.textContent = p.ready ? "Waiting…" : online ? "Ready" : "Start battle";
    }
    function renderShop() {
        const bar = $("[data-shopbar]");
        bar.hidden = state.phase === "over";
        if (bar.hidden) return;
        const p = me();
        const myTurn = state.phase === "battle" && state.turn === mySide();
        const canMine = ((state.phase === "setup" && !p.ready) || myTurn) && p.money >= COST.mine;
        const dmg = p.ships.some((s) => s.cells && !s.sunk && s.hits > 0);
        const targetLeft = foe().ships.some((s) => s.cells && !s.sunk && s.cells.some((rc) => !p.shots[key(rc[0], rc[1])]));
        bar.querySelectorAll("[data-buy]").forEach((b) => {
            const it = b.dataset.buy;
            const ok = it === "mine" ? canMine
                : it === "repair" ? (myTurn && p.money >= COST.repair && dmg)
                    : it === "emp" ? (myTurn && p.money >= COST.emp && !foe().stun)
                        : it === "aircraft" ? (myTurn && p.money >= COST.aircraft && targetLeft)
                            : (myTurn && p.money >= COST[it]);
            b.disabled = !ok;
            b.classList.toggle("on", aim === it);
        });
    }
    function renderCheats() {
        $("[data-cheats]").hidden = online;
        $("[data-restart]").hidden = online;
        $("[data-pause]").hidden = online;
        const panel = $('[data-ov="cheat"]');
        panel.querySelector('[data-cheat="reveal"]').classList.toggle("on", cheats.reveal);
        panel.querySelector('[data-cheat="mines"]').classList.toggle("on", cheats.mines);
        panel.querySelector('[data-cheat="freeze"]').classList.toggle("on", cheats.freeze);
    }
    function syncOverlays() {
        const over = Boolean(state && state.phase === "over");
        $('[data-ov="help"]').hidden = !helpOpen || autoConfirmOpen;
        $('[data-ov="autodeploy"]').hidden = !autoConfirmOpen;
        $('[data-ov="cheat"]').hidden = online || !cheatOpen || helpOpen || autoConfirmOpen;
        $('[data-ov="pause"]').hidden = online || !paused || helpOpen || cheatOpen || autoConfirmOpen;
        $('[data-ov="over"]').hidden = !over || helpOpen || cheatOpen || paused || autoConfirmOpen;
        ui.setButton("pause", { label: paused ? "Resume" : "Pause" });
        $("[data-pause]").setAttribute("title", paused ? "Resume (P)" : "Pause (P)");
        const cbtn = $("[data-cheats]");
        if (cbtn) cbtn.classList.toggle("on", cheatOpen || Object.keys(cheats).some((k) => cheats[k]));
    }
    function renderOver() {
        if (!state || state.phase !== "over") return;
        const win = state.winner === mySide();
        const t = $('[data-el="overTitle"]');
        t.textContent = win ? "Victory" : "Defeat";
        t.className = win ? "win" : "lose";
        const p = me();
        const shots = Object.keys(p.shots).length;
        const hits = Object.keys(p.shots).filter((k) => p.shots[k] !== "miss").length;
        const limit = state.shotLimit | 0;
        const reason = (state.ev && state.ev.reason === "shotlimit") ? " · Shot limit reached" : "";
        $('[data-el="overStats"]').textContent = "Shots " + shots + (limit ? ("/" + limit) : "") + " · Hits " + hits + " · Accuracy " +
            (shots ? Math.round(hits / shots * 100) : 0) + "% · Credits $" + p.money + reason;
        const lvl = state.campaignLevel;
        const overLevel = $('[data-el="overLevel"]');
        if (overLevel) {
            if (!online && lvl) {
                const nextId = win ? (lvl + 1) : lvl;
                const nextCfg = levelConfig(nextId);
                const label = nextCfg.endless ? ("Endless " + (nextId - 100)) : ("Level " + nextId);
                overLevel.textContent = "Level " + lvl + (state.campaignName ? (": " + state.campaignName) : "") + (win ? (" · Next: " + label) : " · Try again");
            } else {
                overLevel.textContent = "";
            }
        }
        const againBtn = $("[data-again]");
        if (againBtn) {
            againBtn.hidden = online;
            againBtn.textContent = (!online && win) ? "Next Level" : "Try Again";
        }
        const replayBtn = $("[data-replay-level]");
        if (replayBtn) replayBtn.hidden = online || !win;
    }
    function evText(ev) {
        const mine = ev.actor === mySide();
        const an = ev.actor != null ? state.players[ev.actor].name : "";
        let text = "", kind = "info";
        switch (ev.type) {
            case "hit": text = mine ? "Hit — fire again!" : an + " hit your fleet"; kind = mine ? "good" : "bad"; break;
            case "miss": text = mine ? "Miss" : an + " missed"; break;
            case "mine": text = mine ? "You triggered a mine — next turn lost" : an + " triggered your mine!"; kind = mine ? "bad" : "good"; break;
            case "sunk": text = (mine ? "You sank the enemy " : an + " sank your ") + ev.ship + "!"; kind = mine ? "good" : "bad"; break;
            case "strike": text = (mine ? "Airstrike — " : an + " airstrike — ") + ev.n + " hit" + (ev.n === 1 ? "" : "s"); kind = (ev.n > 0) === mine ? "good" : "bad"; break;
            case "torpedo": text = ev.detonated
                ? (mine ? "Torpedo hit a mine — next turn lost" : an + "'s torpedo hit your mine!")
                : (mine ? "Torpedo — " : an + " torpedo — ") + ev.n + " hit" + (ev.n === 1 ? "" : "s");
                kind = ev.detonated ? (mine ? "bad" : "good") : (ev.n > 0) === mine ? "good" : "bad"; break;
            case "aircraft": text = (mine ? "Aircraft raid — " : an + " aircraft raid — ") + ev.n + " hit" + (ev.n === 1 ? "" : "s"); kind = mine ? "good" : "bad"; break;
            case "submarine": text = mine ? "Submarine — guaranteed hit + sonar sweep" : an + " launched a submarine strike"; kind = mine ? "good" : "bad"; break;
            case "nuclear": text = (mine ? "Nuclear blast — " : an + " nuclear blast — ") + ev.n + " ship" + (ev.n === 1 ? "" : "s") + " sunk"; kind = mine ? "good" : "bad"; break;
            case "emp": text = mine ? "EMP — enemy disabled next turn" : an + " launched an EMP"; kind = mine ? "good" : "bad"; break;
            case "radar": text = mine ? "Radar sweep complete" : an + " used radar"; break;
            case "repair": text = (mine ? "You repaired your " : an + " repaired its ") + ev.ship; kind = mine ? "good" : "bad"; break;
            case "mineplace": text = mine ? "Mine deployed" : an + " deployed a mine"; break;
            case "ready": text = ev.name + " is ready"; break;
            case "start": text = ev.name + " fires first"; break;
            case "over": text = ev.winner === mySide() ? "Victory — enemy fleet destroyed" : "Defeat — your fleet was destroyed"; kind = ev.winner === mySide() ? "good" : "bad"; break;
            case "cheat": text = ev.text || ""; kind = ev.kind || "good"; break;
        }
        if (ev.stunned) text += " · " + ev.stunned + " is disabled";
        return { text, kind };
    }
    function render() {
        if (!state) { $("[data-status]").textContent = "Connecting…"; syncOverlays(); return; }
        const p = me();
        if (state.phase === "setup" && p.ships[sel] && p.ships[sel].cells) {
            const n = p.ships.findIndex((s) => !s.cells);
            if (n >= 0) sel = n;
        }
        if (state.phase === "over" && aim) aim = null;
        renderHud(); renderSetup(); renderShop();
        renderBoard("you"); renderBoard("foe");
        renderFleets(); renderGhost(); renderOver(); renderCheats(); syncOverlays();
        const ev = state.ev;
        if (ev && ev.id !== seenEv) {
            seenEv = ev.id;
            const t = evText(ev);
            if (t.text) toast(t.text, t.kind);
            spawnFx(ev);
        }
    }

    /* ---------- toasts & fx ---------- */
    function toast(msg, kind) {
        const boxEl = $("[data-toasts]");
        const t = document.createElement("div");
        t.className = "bs-toast" + (kind && kind !== "info" ? " " + kind : "");
        t.textContent = msg;
        boxEl.appendChild(t);
        while (boxEl.children.length > 3) boxEl.firstChild.remove();
        later(2600, () => t.remove());
    }
    const FLAME_D = "M0 -11 C4 -6 8.5 -3.5 8.5 3 A8.5 8.5 0 0 1 -8.5 3 C-8.5 -3.5 -4 -6 0 -11 Z";
    function fxAt(screen, cell) {
        const g = mk("g", { transform: "translate(" + (cell.c * CS + CS / 2) + "," + (cell.r * CS + CS / 2) + ")", class: "bs-fx fx-" + cell.res }, boards[screen].fx);
        if (cell.res === "miss") {
            mk("circle", { r: 10, class: "ring r1" }, g);
            mk("circle", { r: 10, class: "ring r2" }, g);
            mk("circle", { r: 2.5, class: "splash" }, g);
        } else if (cell.res === "hit" || cell.res === "sunk") {
            mk("circle", { r: 12, class: "flash" }, g);
            mk("circle", { r: 10, class: "ring r1" }, g);
            mk("path", { d: FLAME_D, class: "boom" }, g);
            mk("circle", { r: 3, cx: -4, cy: -6, class: "smoke s1" }, g);
            mk("circle", { r: 2.4, cx: 5, cy: -8, class: "smoke s2" }, g);
            if (cell.res === "sunk") mk("circle", { r: 13, class: "ring sink" }, g);
        } else if (cell.res === "scan" || cell.res === "repair") {
            mk("circle", { r: 14, class: "ring" }, g);
        } else if (cell.res === "mine") {
            mk("circle", { r: 12, class: "flash" }, g);
            mk("circle", { r: 11, class: "ring r1" }, g);
        } else if (cell.res === "nuclear") {
            mk("circle", { r: 30, class: "nuke-blast" }, g);
            mk("circle", { r: 18, class: "nuke-ring r1" }, g);
            mk("circle", { r: 24, class: "nuke-ring r2" }, g);
        }
        later(1700, () => g.remove());
    }
    /* Torpedo travels cell-by-cell before its impact FX is shown. */
    function torpedoFx(ev) {
        const path = ev.path || [];
        if (!path.length) return;
        const screen = ev.board === mySide() ? "you" : "foe";
        const g = mk("g", { class: "bs-torpedo" }, boards[screen].fx);
        const tip = mk("g", { class: "tip" + (ev.horiz ? "" : " vert") }, g);
        mk("path", { d: "M-11 0 L0 0", class: "wake" }, tip);
        mk("circle", { r: 4, class: "body" }, tip);
        const place = (cell) => {
            g.style.transform = "translate(" + (cell.c * CS + CS / 2) + "px," + (cell.r * CS + CS / 2) + "px)";
        };
        place(path[0]);
        path.forEach((cell, i) => later(i * 110, () => {
            if (destroyed) return;
            place(cell);
            if (i === path.length - 1) {
                g.remove();
                const last = ev.cells && ev.cells[ev.cells.length - 1];
                if (last) fxAt(screen, last);
            }
        }));
    }
    function spawnFx(ev) {
        if (ev.type === "torpedo") { torpedoFx(ev); return; }
        if (ev.type === "repair") {
            if (ev.actor === mySide()) {
                const s = me().ships.find((x) => x.name === ev.ship);
                if (s && s.cells) fxAt("you", { r: s.cells[0][0], c: s.cells[0][1], res: "repair" });
            }
            return;
        }
        if (ev.type === "mineplace") {
            if (ev.actor === mySide() && me().mines.length) {
                const m = me().mines[me().mines.length - 1];
                fxAt("you", { r: m[0], c: m[1], res: "mine" });
            }
            return;
        }
        if (!ev.cells || ev.board == null) return;
        const screen = ev.board === mySide() ? "you" : "foe";
        ev.cells.forEach((cell, i) => later(i * 140, () => { if (!destroyed) fxAt(screen, cell); }));
    }

    /* ---------- cheats (offline only) ---------- */
    function runCheat(kind) {
        if (online || !state) return;
        const p = state.players[0], d = state.players[1];
        if (kind === "cash") { p.money += 500; setEv("cheat", null, null, { text: "+ $500 credits", kind: "good" }); }
        else if (kind === "reveal") cheats.reveal = !cheats.reveal;
        else if (kind === "mines") cheats.mines = !cheats.mines;
        else if (kind === "freeze") { cheats.freeze = !cheats.freeze; if (!cheats.freeze) maybeAI(); }
        else if (kind === "stun") {
            if (state.phase !== "battle") { toast("Start a battle first", "bad"); return; }
            d.stun = true; setEv("cheat", null, null, { text: "Enemy will skip its next turn", kind: "good" });
        } else if (kind === "snipe") {
            if (state.phase !== "battle" || state.turn !== 0) { toast("Only on your battle turn", "bad"); return; }
            const opts = [];
            d.ships.forEach((s) => {
                if (s.cells && !s.sunk) s.cells.forEach((rc) => { if (!p.shots[key(rc[0], rc[1])]) opts.push(rc); });
            });
            if (!opts.length) return;
            const rc = opts[rand(opts.length)];
            doFire(0, rc[0], rc[1]);
        } else if (kind === "win") {
            if (state.phase !== "battle") { toast("Start a battle first", "bad"); return; }
            d.ships.forEach((s) => {
                if (!s.cells) return;
                s.sunk = true; s.hits = s.len;
                s.cells.forEach((rc) => { p.shots[key(rc[0], rc[1])] = "sunk"; });
            });
            checkWin(0);
        }
        publish();
    }

    /* ---------- input ---------- */
    function cellFromEvent(bw, e) {
        const svg = bw.querySelector("svg"), rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        /* SVG keeps its 1:1 viewBox ratio (meet), so map through the letterboxed viewport. */
        const scale = Math.min(rect.width, rect.height) / VB;
        const ox = (rect.width - VB * scale) / 2, oy = (rect.height - VB * scale) / 2;
        const x = (e.clientX - rect.left - ox) / scale;
        const y = (e.clientY - rect.top - oy) / scale;
        const c = Math.floor(x / CS), r = Math.floor(y / CS);
        return inb(r, c) ? { r, c } : null;
    }
    function activateCell(screen, r, c) {
        if (!state || helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        const side = mySide(), p = state.players[side];
        if (screen === "you") {
            /* Mines may be laid at any point during deployment, before any ship is placed. */
            if (aim === "mine") {
                if (!mineOk(side, r, c)) { toast("Invalid mine spot", "bad"); return; }
                submitAction({ type: "mine", r, c });
                render();
                return;
            }
            if (state.phase === "setup" && !p.ready) {
                const s = p.ships[sel];
                if (!s || s.cells) return;
                if (!canPlace(gridOf(p), r, c, s.len, orient === "H")) { toast("Cannot place there — keep a 1-cell gap", "bad"); return; }
                submitAction({ type: "place", ship: sel, r, c, horiz: orient === "H" });
                return;
            }
            return;
        }
        if (state.phase !== "battle" || state.turn !== side || state.winner != null) return;
        if (aim === "radar") { aim = null; submitAction({ type: "radar", r, c }); render(); return; }
        if (aim === "strike") { aim = null; submitAction({ type: "strike", r, c }); render(); return; }
        if (aim === "torpedo") { aim = null; submitAction({ type: "torpedo", r, c, horiz: orient === "H" }); render(); return; }
        if (aim === "aircraft") { aim = null; submitAction({ type: "aircraft", r, c }); render(); return; }
        if (aim === "nuclear") { aim = null; submitAction({ type: "nuclear", r, c }); render(); return; }
        if (p.shots[key(r, c)]) { toast("Already fired there"); return; }
        submitAction({ type: "fire", r, c });
    }
    function buy(item) {
        if (!state || helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        const p = me();
        if (p.money < COST[item]) { toast("Not enough credits", "bad"); return; }
        if (item === "repair") { submitAction({ type: "repair" }); return; }
        if (item === "emp") { submitAction({ type: "emp" }); return; }
        if (item === "submarine") { submitAction({ type: "submarine" }); return; }
        if (item !== "mine" && (state.phase !== "battle" || state.turn !== mySide())) { toast("Only on your battle turn", "bad"); return; }
        aim = aim === item ? null : item;
        render();
    }
    function toggleAutoConfirm(on, confirm = false) {
        autoConfirmOpen = typeof on === "boolean" ? on : !autoConfirmOpen;
        if (autoConfirmOpen) { helpOpen = false; cheatOpen = false; aim = null; }
        else if (confirm && state && state.phase === "setup") submitAction({ type: "auto" });
        render();
    }
    function toggleHelp(on) {
        helpOpen = typeof on === "boolean" ? on : !helpOpen;
        if (helpOpen) cheatOpen = false;
        aim = null;
        render();
    }
    function setPaused(on) {
        if (online || !state) return;
        on = typeof on === "boolean" ? on : !paused;
        if (paused === on) return;
        paused = on;
        if (paused) { aim = null; pauseTimers(); }
        else resumeTimers();
        render();
    }
    function handleAct(act) {
        if (act === "restart") { restart(); return; }
        if (act === "cheats") { if (!online) { cheatOpen = !cheatOpen; renderCheats(); syncOverlays(); } return; }
        if (!state || helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        if (act === "rotate") { if (state.phase === "setup") { orient = orient === "H" ? "V" : "H"; renderSetup(); renderGhost(); } return; }
        if (act === "auto") { if (state.phase === "setup" && !me().ready) toggleAutoConfirm(true); return; }
        if (act === "clear") { if (state.phase === "setup") submitAction({ type: "clear" }); return; }
        if (act === "ready") { if (state.phase === "setup" && allPlaced(me())) submitAction({ type: "ready" }); return; }
    }
    function handleClick(event) {
        const el = event.target;
        if (!el || !el.closest) return;
        if (el.closest("[data-help]")) { toggleHelp(); return; }
        if (el.closest("[data-help-close]")) { toggleHelp(false); return; }
        if (el.closest("[data-autodeploy-confirm]")) { toggleAutoConfirm(false, true); return; }
        if (el.closest("[data-autodeploy-cancel]")) { toggleAutoConfirm(false); return; }
        if (el.closest("[data-exit]")) { onExit(); return; }
        if (el.closest("[data-cheats]")) { if (!online) { cheatOpen = !cheatOpen; render(); } return; }
        if (el.closest("[data-close]")) { cheatOpen = false; render(); return; }
        if (el.closest("[data-pause]")) { setPaused(); return; }
        if (el.closest("[data-resume]")) { setPaused(false); return; }
        if (el.closest("[data-replay-level]")) { restartCurrentLevel(); return; }
        if (el.closest("[data-restart]")) { restartCurrentLevel(); return; }
        if (el.closest("[data-again]")) {
            if (!online && state && state.phase === "over" && state.winner === mySide()) nextCampaignLevel();
            else restartCurrentLevel();
            return;
        }
        const cheatBtn = el.closest("[data-cheat]");
        if (cheatBtn) { runCheat(cheatBtn.dataset.cheat); return; }
        if (helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        const btn = el.closest("button");
        if (btn) {
            if (btn.dataset.act) { handleAct(btn.dataset.act); return; }
            if (btn.dataset.ship != null) {
                const i = +btn.dataset.ship, p = state && state.players[mySide()];
                if (p && p.ships[i] && !p.ships[i].cells) { sel = i; renderSetup(); renderGhost(); }
                return;
            }
            if (btn.dataset.buy) { buy(btn.dataset.buy); return; }
            return;
        }
        const bw = el.closest(".bs-board");
        if (bw && state) {
            const cell = cellFromEvent(bw, event);
            if (cell) activateCell(bw.dataset.boardSide, cell.r, cell.c);
        }
    }
    function handleCtx(e) {
        const bw = e.target.closest ? e.target.closest(".bs-board") : null;
        if (!bw) return;
        e.preventDefault();                      // right mouse button = rotate / cancel targeting
        if (!state || helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        if (aim) { aim = null; render(); return; }
        if (state.phase === "setup" && bw.dataset.boardSide === "you") {
            orient = orient === "H" ? "V" : "H";
            renderSetup(); renderGhost();
        }
    }
    function handleMove(e) {
        if (!state || helpOpen || cheatOpen || paused || autoConfirmOpen) return;
        const bw = e.target.closest ? e.target.closest(".bs-board") : null;
        hover.you = null; hover.foe = null;
        if (bw) {
            const cell = cellFromEvent(bw, e);
            if (cell) { hover[bw.dataset.boardSide] = cell; cursor = { r: cell.r, c: cell.c }; }
        }
        renderGhost();
    }
    function handleKey(e) {
        if (destroyed || !root.isConnected || !state) return;
        const t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
        const k = e.key, c = e.code || "";
        const hit = (code, letter) => c === code || k === letter || k === letter.toUpperCase();
        /* HUD shortcut priority: help → cheats → pause → Escape → game actions. */
        if (hit("KeyH", "h")) { if (!autoConfirmOpen) toggleHelp(); e.preventDefault(); return; }
        if (hit("KeyC", "c")) { if (!online && !helpOpen && !autoConfirmOpen) { cheatOpen = !cheatOpen; aim = null; render(); } e.preventDefault(); return; }
        if (hit("KeyP", "p")) { if (!helpOpen && !autoConfirmOpen) setPaused(); e.preventDefault(); return; }
        if (hit("KeyR", "r") && e.shiftKey) { if (!helpOpen && !cheatOpen && !autoConfirmOpen) restart(); e.preventDefault(); return; }
        if (autoConfirmOpen) {
            if (k === "Escape") { toggleAutoConfirm(false); e.preventDefault(); }
            else if (k === "Enter" || k === " ") { toggleAutoConfirm(false, true); e.preventDefault(); }
            return;
        }
        if (helpOpen || cheatOpen || paused) {
            if (k === "Escape") {
                if (helpOpen) toggleHelp(false);
                else if (cheatOpen) { cheatOpen = false; render(); }
                else setPaused(false);
                e.preventDefault();
            }
            return;
        }
        const move = (dr, dc) => {
            cursor.r = Math.min(N - 1, Math.max(0, cursor.r + dr));
            cursor.c = Math.min(N - 1, Math.max(0, cursor.c + dc));
            cursorOn = true; hover.you = null; hover.foe = null;
            renderGhost(); e.preventDefault();
        };
        if (k === "ArrowUp" || k === "w" || k === "W") return move(-1, 0);
        if (k === "ArrowDown" || k === "s" || k === "S") return move(1, 0);
        if (k === "ArrowLeft" || k === "a" || k === "A") return move(0, -1);
        if (k === "ArrowRight" || k === "d" || k === "D") return move(0, 1);
        if (hit("KeyR", "r") || k === "t" || k === "T") {
            if (state.phase === "setup" || aim === "torpedo") {
                orient = orient === "H" ? "V" : "H"; render(); e.preventDefault();
            }
            return;
        }
        if (k === "Enter" || k === " ") { cursorOn = true; activateCell(activeScreen(), cursor.r, cursor.c); renderGhost(); e.preventDefault(); return; }
        if (k >= "1" && k <= "5") {
            const i = +k - 1, p = me();
            if (state.phase === "setup" && p.ships[i] && !p.ships[i].cells) { sel = i; renderSetup(); renderGhost(); }
            return;
        }
        if (k === "Escape") { if (aim) { aim = null; render(); } return; }
    }
    function startLevel(n, showToast) {
        if (online) return;
        clearTimers();
        if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
        paused = false; cheatOpen = false; autoConfirmOpen = false;
        aim = null; sel = 0; orient = "H"; seenEv = 0; cursorOn = false;
        boards.you.fx.innerHTML = ""; boards.foe.fx.innerHTML = "";
        $('[data-toasts]').innerHTML = "";
        campaign = loadCampaign();
        activeLevelNum = Math.max(1, n | 0);
        levelCfg = levelConfig(activeLevelNum);
        state = newState();
        render();
        if (showToast && levelCfg) toast("Level " + levelCfg.id + ": " + levelCfg.name, "info");
    }
    function restartCurrentLevel() { startLevel(activeLevelNum, false); }
    function nextCampaignLevel() {
        if (online) return;
        campaign = loadCampaign();
        startLevel(Math.max(campaign.current | 0, activeLevelNum + 1), true);
    }
    function restart() { restartCurrentLevel(); }

    /* ---------- wiring ---------- */
    root.addEventListener("click", handleClick);
    root.addEventListener("contextmenu", handleCtx);
    root.addEventListener("pointermove", handleMove);
    document.addEventListener("keydown", handleKey);

    if (online) {
        watch(room.onRoom((nextRoom) => { roomData = nextRoom; render(); }));
        if (room.isHost) {
            state = newState();
            publish();
            watch(room.onAction((action) => applyAction(action, 1 - state.hostSide))); // guest side is randomized
        } else {
            watch(room.onState((nextState) => { state = nextState; render(); }));
            submitAction({ type: "hello", name: playerName });
        }
    } else {
        state = newState();
        render();
        if (levelCfg) toast("Level " + levelCfg.id + ": " + levelCfg.name + " — " + levelCfg.objective, "info");
    }

    return {
        destroy() {
      removeGameStyle(((typeof META!=="undefined"&&META.id)||"battleship"));
            destroyed = true;
            root.removeEventListener("click", handleClick);
            root.removeEventListener("contextmenu", handleCtx);
            root.removeEventListener("pointermove", handleMove);
            document.removeEventListener("keydown", handleKey);
            clearTimers();
            if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
            subs.forEach((u) => { try { u(); } catch (err) { /* ignore */ } });
            root.replaceChildren();
        }
    };
}


