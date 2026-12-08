import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";
import {
  CATS, DEF, DISTRICTS, ARCH, METRICS, DEFAULT_WEIGHTS, GRADE, GRID, LVLMAX, LVLNAME,
  clamp, deepCopy, uid, hashStr, mulberry32, modeKeyOf,
  collides, countOf, getDef, maxAt, findFree, layoutKey, normalizeLayout,
  analyze, generateLayout, scoreLayout, mutateOnce, optimizeLayout,
  battleConfidence, battleStatus, recordAutoBattle, defaultGbisState, loadGbisState, saveGbisState,
} from "./clash-village-gbis.js";

const GAME_CSS = `
/* ---- clash village (.cv-) ---- */
.game-app.cv.game-fill{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,320px);grid-template-rows:auto minmax(0,1fr) auto;gap:10px;width:100%;min-height:0}
.game-app.cv .gui-hud,.game-app.cv .gui-pad{grid-column:1/-1}
.game-app.cv .cv-board[data-board]{position:relative;grid-column:1;grid-row:2;display:flex;align-items:center;justify-content:center;min-width:0;min-height:min(52dvh,520px);padding:52px 8px 8px;overflow:hidden;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface-soft)}
.game-app.cv .cv-board[data-board]:has(.gui-ov:not([hidden])){min-height:min(70dvh,620px)}
.game-app.cv .cv-bsvg{display:block;width:min(100%,560px);height:auto;max-height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.game-app.cv .cv-cell{cursor:pointer}
.game-app.cv .cv-cell.ok{stroke:rgba(62,207,142,.55)}
.game-app.cv .cv-cell.no{stroke:rgba(255,107,107,.35)}
.game-app.cv .cv-cell.dep.on{stroke:rgba(242,178,62,.55)}
.game-app.cv .cv-hp{pointer-events:none}
.game-app.cv .cv-side{grid-column:2;grid-row:2;display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0}
.game-app.cv .cv-card{flex:1 1 auto;min-height:0;overflow:auto;padding:10px;border:1px solid var(--gui-line);border-radius:12px;background:var(--gui-surface)}
.game-app.cv .cv-note{min-height:16px;font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-amber)}
.game-app.cv .cv-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;font:700 12px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-pill{display:inline-flex;align-items:center;padding:2px 7px;border:1px solid var(--gui-line);border-radius:999px;font:700 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);white-space:nowrap}
.game-app.cv .cv-pill.on{border-color:var(--gui-accent);color:var(--gui-accent)}
.game-app.cv .cv-row{display:flex;flex-wrap:wrap;gap:6px}
.game-app.cv .cv-gap{margin-bottom:8px}
.game-app.cv .cv-sel{flex:1 1 80px;min-width:0;padding:6px 8px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft);color:var(--gui-ink);font:600 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace}
.game-app.cv .cv-sec{margin:10px 0 6px;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);text-transform:uppercase;letter-spacing:.06em}
.game-app.cv .cv-shop{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow:auto;padding-right:2px}
.game-app.cv .cv-cat{display:flex;align-items:center;gap:6px;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.game-app.cv .cv-cat-dot{width:8px;height:8px;border-radius:2px;flex:none}
.game-app.cv .cv-shop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.game-app.cv .cv-shop-btn{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:6px 7px;border:1px solid var(--gui-line);border-radius:8px;background:var(--gui-surface-soft);color:var(--gui-ink);font:600 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;text-align:left;cursor:pointer}
.game-app.cv .cv-shop-btn:hover{border-color:var(--gui-accent)}
.game-app.cv .cv-shop-btn.on{border-color:var(--gui-accent);background:var(--gui-accent-soft);color:var(--gui-accent)}
.game-app.cv .cv-shop-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.game-app.cv .cv-shop-meta{font:600 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.game-app.cv .cv-ins{padding:8px;border-radius:8px;background:var(--gui-surface-soft);font:600 11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-dim,.game-app.cv .cv-muted{font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.game-app.cv .cv-train{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}
.game-app.cv .cv-bar{width:100%;height:7px;border-radius:4px;background:var(--gui-line);overflow:hidden}
.game-app.cv .cv-bar i{display:block;height:100%;background:var(--gui-accent);transition:width .12s linear}
.game-app.cv .cv-grade{font:800 14px/1 ui-monospace,SFMono-Regular,Menlo,monospace;margin-left:4px}
.game-app.cv .cv-big{font:800 28px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-gbis{display:flex;flex-direction:column;gap:10px;max-height:min(60vh,520px);overflow:auto}
.game-app.cv .cv-gbis-tabs{display:flex;flex-wrap:wrap;gap:6px}
.game-app.cv .cv-gbis-body{display:flex;flex-direction:column;gap:8px}
.game-app.cv .cv-gbis-score{display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;background:var(--gui-surface-soft)}
.game-app.cv .cv-metrics{display:flex;flex-direction:column;gap:6px}
.game-app.cv .cv-metric{display:grid;grid-template-columns:minmax(0,1fr) 90px 28px;gap:8px;align-items:center;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-list{margin:0;padding-left:16px;font:600 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-matrix{display:flex;flex-wrap:wrap;gap:6px}
.game-app.cv .cv-log{display:flex;flex-direction:column;gap:4px;max-height:240px;overflow:auto}
.game-app.cv .cv-log-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 8px;border-radius:8px;background:var(--gui-surface-soft);font:600 10px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace}
.game-app.cv .cv-weights{display:flex;flex-direction:column;gap:6px}
.game-app.cv .cv-wrow{display:grid;grid-template-columns:100px 1fr 28px;gap:8px;align-items:center;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .cv-wrow input[type=range]{width:100%}
.game-app.cv .cv-ovstat{padding:4px 0;font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-ink)}
.game-app.cv .gui-pad.custom-pad{justify-content:center;flex-wrap:wrap}
@media (max-width:760px){
  .game-app.cv.game-fill{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto}
  .game-app.cv .cv-board[data-board]{grid-column:1;grid-row:2;flex:none;width:100%;min-height:320px}
  .game-app.cv .cv-side{grid-column:1;grid-row:3}
  .game-app.cv .gui-pad{grid-column:1;grid-row:4}
  .game-app.cv .cv-bsvg{max-width:100%}
  .game-app.cv .cv-shop{max-height:180px}
}
`;

export const META = {
  id: "clash-village",
  name: "Clash Village",
  category: "strategy",
  catLabel: "Strategy",
  desc: "Campaign Clash Village + GBIS: bangun base HV/BB/CC, analisis, generate/optimize layout, raid, dan pertahankan desa. Confidence Verified dihitung dari battle campaign otomatis.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 42V26l7-6 7 6v16"/><path d="M20 42V18l10-9 10 9v24"/><path d="M4 42h40"/><path d="M40 6L22 24"/><path d="M17 19l9 9"/><path d="M21 25l-7 7"/></svg>',
  bg: ["#f59e0b", "#78350f"],
  bestKey: "clashVillageBest",
};

export function mount(root, context = {}) {
  ensureGameStyle(((typeof META!=="undefined"&&META.id)||"clash-village"), GAME_CSS);
  const { onExit = () => {} } = context;
  const NS = "http://www.w3.org/2000/svg";
  const ATK_TIME = 90, DEF_TIME = 75;
  const CAMPAIGN_STORE = "cv_campaign_v3";
  const BEST_KEY = "clashVillageBest_v2";
  const CAMPAIGN_SCHEMA = 3;

  /* ---------------- helpers ---------------- */
  const $ = (s) => root.querySelector(s);
  const px = (x) => MARGIN + x * CELL + CELL / 2;
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const tr = (x, y) => `translate(${px(x).toFixed(2)}px,${px(y).toFixed(2)}px)`;
  const ringCell = (x, y, W, H) => x === 0 || y === 0 || x === W - 1 || y === H - 1;
  const hallIds = { hv:"townhall", bb:"builderhall", cc:"capitalhall" };
  const hallIdForMode = (m, district) => m === "cc" ? (district === "peak" ? "capitalhall" : "districthall") : hallIds[m];
  const curMode = () => state.mode;
  const dims = () => GRID[curMode()];
  const curLevel = () => state.levels[curMode()];
  const curDistrict = () => curMode() === "cc" ? state.district : "peak";
  const curKey = () => layoutKey(curMode(), curLevel(), curDistrict());
  const L = () => { const k = curKey(); if (!state.layouts[k]) state.layouts[k] = { buildings: [] }; return state.layouts[k]; };
  const bs = () => L().buildings;
  const curWkey = () => modeKeyOf(curMode(), gbis.profile);
  const weightsFor = () => gbis.weights[curWkey()] || DEFAULT_WEIGHTS[curWkey()];

  function hallLevel(mode) {
    const hid = hallIds[mode];
    let best = 0;
    for (const k of Object.keys(state.layouts)) {
      if (!k.startsWith(mode === "cc" ? "cc-" : mode + "-")) continue;
      for (const b of (state.layouts[k].buildings || [])) if (b.def === hid) best = Math.max(best, b.lvl || 1);
    }
    return best || (mode === "hv" ? 1 : 0);
  }
  const thLvl = () => Math.max(1, hallLevel("hv"));
  const bhLvl = () => hallLevel("bb");
  const chLvl = () => hallLevel("cc");
  const goalReached = () => thLvl() >= LVLMAX.hv && bhLvl() >= LVLMAX.bb && chLvl() >= LVLMAX.cc;

  function resCap() { return 4000 + 3000 * thLvl() + 2000 * bhLvl() + 2000 * chLvl(); }
  function armyCap() { const b = bs().find(x=>x.def==="barracks"||x.def==="camp"); const barr = bs().filter(x=>x.def==="barracks").length; const camps = bs().filter(x=>x.def==="camp").length; return 8 + 6*barr + 4*camps; }

  /* ---------------- state ---------------- */
  let state = null;
  let gbis = loadGbisState();
  let best = 0; try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
  let cheated = false;
  const flags = { god:false, onehit:false, freeze:false };

  function freshState() {
    return {
      v: CAMPAIGN_SCHEMA, schema: CAMPAIGN_SCHEMA, phase: "build", round: 1, mission: 1, mode: "hv", levels: { hv: 6, bb: 6, cc: 2 }, district: "peak", stage: 1,
      gold: 1200, elixir: 1200, army: { barb: 0, arch: 0, giant: 0 },
      layouts: {}, battle: null, enemy: null, aiArmy: null, lastResult: null,
      heat: 0, showRanges: false,
    };
  }
  function saveState() { try { localStorage.setItem(CAMPAIGN_STORE, JSON.stringify(state)); saveGbisState(gbis); } catch {} }
  function loadState() {
    try {
      const raw = localStorage.getItem(CAMPAIGN_STORE);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && (p.v === CAMPAIGN_SCHEMA || p.schema === CAMPAIGN_SCHEMA)) {
          state = { ...freshState(), ...p };
          state.layouts = p.layouts || {};
          state.levels = { ...freshState().levels, ...(p.levels||{}) };
          state.mission = Math.max(1, (+p.mission || 1));
          seedStarter();
          return;
        }
      }
    } catch {}
    // Old v2/legacy progress is intentionally ignored (campaign reset to predefined missions).
    try { localStorage.removeItem("cv_campaign_v2"); } catch {}
    state = freshState();
    seedStarter();
  }
  function seedStarter() {
    const hvKey = layoutKey("hv", 6, "peak");
    if (!state.layouts[hvKey]?.buildings?.length) {
      const b = generateLayout("hv", 6, "peak", "ring", "cv-starter-hv6");
      state.layouts[hvKey] = { buildings: b };
    }
    // Ensure a basic layout exists for modes that missions may target (so defense isn't empty).
    const bbKey = layoutKey("bb", 6, "peak");
    if (!state.layouts[bbKey]?.buildings?.length) {
      state.layouts[bbKey] = { buildings: generateLayout("bb", 6, "peak", "ring", "cv-starter-bb6") };
    }
    const ccKey = layoutKey("cc", 2, "peak");
    if (!state.layouts[ccKey]?.buildings?.length) {
      state.layouts[ccKey] = { buildings: generateLayout("cc", 2, "peak", "ring", "cv-starter-cc2") };
    }
  }

  function updateBest() {
    const score = thLvl() * 100 + bhLvl() * 10 + chLvl();
    if (!cheated && score > best) { best = score; try { localStorage.setItem(BEST_KEY, String(best)); } catch {} }
  }

  /* ---------------- dynamic board ---------------- */
  let W = 44, H = 44, CELL = 10, MARGIN = 10, VIEW_W = 460, VIEW_H = 460;
  function syncBoardDims() {
    const d = dims(); const nW=d.w, nH=d.h;
    const maxPx = 520;
    let nCell = Math.floor(Math.min(maxPx / nW, maxPx / nH));
    nCell = clamp(nCell, 6, 24);
    const nMargin = Math.max(6, Math.round(nCell / 2));
    const nVW = nW * nCell + nMargin * 2, nVH = nH * nCell + nMargin * 2;
    const changed = nW!==W || nH!==H || nCell!==CELL;
    W=nW; H=nH; CELL=nCell; MARGIN=nMargin; VIEW_W=nVW; VIEW_H=nVH;
    if (board) { board.setAttribute("viewBox", `0 0 ${VIEW_W} ${VIEW_H}`); board.style.aspectRatio = `${VIEW_W}/${VIEW_H}`; }
    cursor.x=clamp(cursor.x,0,W-1); cursor.y=clamp(cursor.y,0,H-1); if (changed) { for (const m of [bNodes,tNodes,fNodes]) { for (const n of m.values()) n.remove(); m.clear(); } gBuilds.innerHTML=""; gTroops.innerHTML=""; gFx.innerHTML=""; cellsSig=""; }
  }

  /* ---------------- catalog helpers for campaign ---------------- */
  const BUILDABLE_CATS = new Set(["def","res","army","trap","wall","spec"]);
  function shopDefs() {
    const mode = curMode(), lvl = curLevel(), dist = curDistrict();
    return Object.values(DEF[mode]).filter(d => BUILDABLE_CATS.has(d.cat) && maxAt(d, lvl, dist) > 0 && d.id !== "wall");
  }
  function canPlaceDef(d, x, y) {
    const mode = curMode(), lvl = curLevel(), dist = curDistrict();
    const list = bs();
    if (countOf(list, d.id) >= maxAt(d, lvl, dist)) return { ok:false, reason:"limit" };
    if (collides(list, x, y, d.w, d.h, W, H, null, mode)) return { ok:false, reason:"blocked" };
    const cost = buildCost(d);
    if (cost.gold > state.gold || cost.elixir > state.elixir) return { ok:false, reason:"resource" };
    return { ok:true };
  }
  function buildCost(d) {
    // Simple campaign cost based on footprint/category/tier
    const base = d.cat==="wall"?25:d.cat==="trap"?120:d.cat==="def"?180:d.cat==="res"?120:d.cat==="army"?160:220;
    const size = d.w*d.h;
    const gold = d.cat==="res" && d.id.includes("collector")?0:Math.round(base*size*0.6);
    const elixir = d.cat==="res" && d.id.includes("collector")?Math.round(base*size*0.6):(d.cat==="res"?0:Math.round(base*size*0.4));
    return { gold: d.cat==="wall"?0:gold, elixir: d.cat==="wall"?elixir||Math.round(base*0.4):elixir };
  }
  function upCost(d, lvl) { const c = buildCost(d); const m = Math.pow(lvl+1,1.35); return { gold: Math.round(c.gold*m*0.8+50*lvl), elixir: Math.round(c.elixir*m*0.8+40*lvl) }; }
  function buildingHp(d, lvl) { const base = d.cat==="def"?220:d.cat==="res"?120:d.cat==="army"?140:d.cat==="trap"?60:d.cat==="wall"?80:260; return Math.round(base + base*0.22*(lvl-1) + (d.w*d.h)*18); }
  function buildingDps(d, lvl) { if (!d.range || d.cat==="trap") return 0; const base = d.dps ? d.dps*8 : 12; return Math.round(base + base*0.18*(lvl-1)); }
  function buildingRange(d) { return d.range || 0; }
  function isDefense(d) { return d.cat === "def" || d.id === "townhall" || d.id === "builderhall" || d.id === "capitalhall" || d.id === "districthall"; }
  function isHall(d) { return ["townhall","builderhall","capitalhall","districthall"].includes(d.def || d.id); }

  /* ---------------- battle sim (large grid, footprints) ---------------- */
  const TROOPS = {
    barb:  { label:"Barbarian", hp:70,  dps:14, spd:2.2, cost:25, range:0.8, rate:0.8 },
    arch:  { label:"Archer",    hp:45,  dps:12, spd:2.0, cost:40, range:3.2, rate:0.9 },
    giant: { label:"Giant",     hp:330, dps:18, spd:1.3, cost:120,range:0.9, rate:1.0, pref:"def" },
    hero:  { label:"Hero",      hp:650, dps:26, spd:2.0, cost:0,  range:1.0, rate:0.8 },
  };
  const KINDS = ["barb","arch","giant"];
  const armyTotal = (a) => KINDS.reduce((s,k)=>s+(a?.[k]||0),0);
  function bCenter(b) { return { x: b.x + b.w/2, y: b.y + b.h/2 }; }
  function bDist(ax,ay,b) { const c=bCenter(b); return Math.hypot(ax-c.x, ay-c.y); }

  function battleFromLayout(buildings, mode) {
    const list = []; let nid=1;
    for (const b of buildings) {
      const d = getDef(mode,b.def); if (!d) continue;
      const hp = buildingHp(d,b.lvl||1);
      list.push({ id:nid++, def:b.def, cat:d.cat, l:b.lvl||1, x:b.x, y:b.y, w:b.w, h:b.h, hp, maxHp:hp, dps:buildingDps(d,b.lvl||1), range:buildingRange(d), dead:false, cd:Math.random()*0.6, hits:d.hits||"g" });
    }
    return list;
  }
  function makeBattle(buildings, army, auto, time, meta={}) {
    return {
      buildings: buildings.map(b=>({...b})), troops:[], fx:[], nid:1000, clock:0, time,
      army: { barb:army.barb||0, arch:army.arch||0, giant:army.giant||0, hero:army.hero?1:0 },
      totalW: buildings.reduce((s,b)=>s+b.w*b.h,0), deadW:0, thDown:false,
      rage:0, rageUsed:false, auto:Boolean(auto), nextDeploy:1.2,
      done:false, pct:0, stars:0, meta,
    };
  }
  const addFx = (b,f) => { b.fx.push({ id:b.nid++, born:b.clock, ...f }); if (b.fx.length>80) b.fx.shift(); };
  function freeRing(b) {
    const out = [];
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      if (!ringCell(x,y,W,H)) continue;
      if (b.buildings.some(d=>!d.dead && x>=d.x && x<d.x+d.w && y>=d.y && y<d.y+d.h)) continue;
      out.push({x,y});
    }
    return out.sort(()=>Math.random()-0.5);
  }
  function deploy(b,k,x,y) {
    if (b.done || !ringCell(x,y,W,H) || (b.army[k]||0)<=0) return false;
    if (b.buildings.some(d=>!d.dead && x>=d.x && x<d.x+d.w && y>=d.y && y<d.y+d.h)) return false;
    const s = TROOPS[k];
    b.troops.push({ id:b.nid++, k, x,y, hp:s.hp, maxHp:s.hp, dps:s.dps, spd:s.spd, range:s.range, rate:s.rate, cd:.3, tgt:0 });
    b.army[k]--; addFx(b,{type:"dep",x,y,ttl:.5}); return true;
  }
  function deployAll(b) {
    const cells = freeRing(b); if (!cells.length) return;
    const order=["hero","giant","arch","barb"]; let i=0;
    for (const k of order) while((b.army[k]||0)>0 && i<120){ const c=cells[i%cells.length]; deploy(b,k,c.x,c.y); i++; }
  }
  function killB(b,d) { d.hp=0; d.dead=true; b.deadW += d.w*d.h; if (isHall(d)) b.thDown=true; const c=bCenter(d); addFx(b,{type:"boom",x:c.x,y:c.y,r:Math.max(10,CELL*0.8),ttl:.45}); }
  const starsFor = (pct, th) => (pct>=50?1:0) + (th?1:0) + (pct>=100?1:0);
  const heroOf = (b) => b.troops.find(t=>t.k==="hero");
  const rageOn = (b,t) => b.rage > b.clock && (()=>{ const h=heroOf(b); return h && dist(h.x,h.y,t.x,t.y)<=3.5; })();

  function tickBattle(b, dt) {
    b.clock += dt;
    if (!flags.freeze) b.time -= dt;
    if (b.auto && b.clock >= b.nextDeploy) {
      b.nextDeploy = b.clock + 0.9;
      const cells = freeRing(b);
      if (cells.length) { const k = b.army.hero>0?"hero":KINDS.find(k=>b.army[k]>0); if (k) deploy(b,k,cells[0].x,cells[0].y); }
      const h = heroOf(b);
      if (h && !b.rageUsed && (h.hp < h.maxHp*0.6 || b.clock > 15)) { b.rage = b.clock + 6; b.rageUsed = true; addFx(b,{type:"rage",x:h.x,y:h.y,ttl:.8}); }
    }
    for (const t of b.troops) {
      let tg = b.buildings.find(d=>d.id===t.tgt && !d.dead);
      if (!tg) {
        let pool = b.buildings.filter(d=>!d.dead);
        if (t.k === "giant") { const defs = pool.filter(d=>d.cat==="def"||isHall(d)); if (defs.length) pool = defs; }
        let bd = Infinity;
        for (const d of pool) { const dd = bDist(t.x,t.y,d); if (dd < bd) { bd=dd; tg=d; } }
        t.tgt = tg ? tg.id : 0;
      }
      if (!tg) continue;
      const tc = bCenter(tg); const d = dist(t.x,t.y,tc.x,tc.y); const reach = t.range + Math.max(tg.w,tg.h)*0.35;
      const boost = rageOn(b,t);
      if (d <= reach) {
        t.cd -= dt;
        if (t.cd <= 0) {
          t.cd = t.rate;
          let dmg = t.dps * t.rate * (boost?2:1);
          if (!b.auto && flags.onehit) dmg = 99999;
          if (!(b.auto && flags.god)) tg.hp -= dmg;
          if (t.k === "arch") addFx(b,{type:"shot",kind:"arrow",x0:t.x,y0:t.y,x1:tc.x,y1:tc.y,ttl:Math.max(.12,d*CELL/500)});
          else addFx(b,{type:"slash",x:tc.x,y:tc.y,ang:Math.atan2(tc.y-t.y,tc.x-t.x)*180/Math.PI,ttl:.3});
          if (tg.hp <= 0) killB(b,tg);
        }
      } else {
        const mv = Math.min(t.spd * (boost?1.3:1) * dt, d - reach*0.9);
        t.x += (tc.x-t.x)/d*mv; t.y += (tc.y-t.y)/d*mv;
      }
    }
    for (const d of b.buildings) {
      if (d.dead || !d.dps || !d.range) continue;
      d.cd -= dt; if (d.cd > 0) continue;
      let bestT=null, bd=d.range; const dc=bCenter(d);
      for (const t of b.troops) { const dd=dist(dc.x,dc.y,t.x,t.y); if (dd<=bd){ bd=dd; bestT=t; } }
      if (bestT) {
        d.cd = 1.0;
        if (!(flags.god && !b.auto)) bestT.hp -= d.dps;
        addFx(b,{type:"shot",kind:d.def==="cannon"||d.def==="ricochet"?"ball":"bolt",x0:dc.x,y0:dc.y,x1:bestT.x,y1:bestT.y,ttl:Math.max(.12,bd*CELL/400)});
        addFx(b,{type:"ring",x:dc.x,y:dc.y,r:d.range,ttl:.4});
        if (d.def==="cannon"||d.def==="mortar"||d.def==="bombtower") addFx(b,{type:"splash",x:bestT.x,y:bestT.y,ttl:.35});
      }
    }
    for (let i=b.troops.length-1;i>=0;i--) { const t=b.troops[i]; if (t.hp<=0){ addFx(b,{type:"boom",x:t.x,y:t.y,r:8,ttl:.35}); b.troops.splice(i,1); } }
    b.fx = b.fx.filter(f=>f.born+f.ttl > b.clock);
    const left = armyTotal(b.army) + b.army.hero;
    if (b.buildings.every(d=>d.dead) || b.time<=0 || (b.troops.length===0 && left===0)) finishBattle(b);
  }
  function finishBattle(b) { if (b.done) return; b.done=true; b.pct = b.totalW ? Math.round(100*b.deadW/b.totalW) : 0; b.stars = starsFor(b.pct, b.thDown); }



  /* ---------------- campaign missions (100 handcrafted + 101+ endless) ---------------- */
  const CAMPAIGN_LEVELS = [
  {
    id: 1,
    name: "Village Scout",
    mode: "hv",
    hall: 1,
    district: "peak",
    arch: "ring",
    seed: "cv-m01-ring-hv1",
    objective: {
      starsMin: 1,
      pctMin: 20
    },
    startGold: 1030,
    startElixir: 1030,
    lootMult: 0.91,
    enemyScale: 0.61
  },
  {
    id: 2,
    name: "Farmyard Raid",
    mode: "hv",
    hall: 1,
    district: "peak",
    arch: "comp",
    seed: "cv-m02-comp-hv1",
    objective: {
      starsMin: 1,
      pctMin: 25
    },
    startGold: 1060,
    startElixir: 1060,
    lootMult: 0.92,
    enemyScale: 0.63
  },
  {
    id: 3,
    name: "Broken Fence",
    mode: "hv",
    hall: 1,
    district: "peak",
    arch: "anti2",
    seed: "cv-m03-anti2-hv1",
    objective: {
      starsMin: 1,
      pctMin: 30
    },
    startGold: 1090,
    startElixir: 1090,
    lootMult: 0.93,
    enemyScale: 0.65
  },
  {
    id: 4,
    name: "Goblin Outpost",
    mode: "hv",
    hall: 1,
    district: "peak",
    arch: "antiground",
    seed: "cv-m04-antiground-hv1",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 1120,
    startElixir: 1120,
    lootMult: 0.94,
    enemyScale: 0.66
  },
  {
    id: 5,
    name: "Cannon Yard",
    mode: "hv",
    hall: 2,
    district: "peak",
    arch: "ring",
    seed: "cv-m05-ring-hv2",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 1150,
    startElixir: 1150,
    lootMult: 0.95,
    enemyScale: 0.67
  },
  {
    id: 6,
    name: "Storehouse Hit",
    mode: "hv",
    hall: 2,
    district: "peak",
    arch: "comp",
    seed: "cv-m06-comp-hv2",
    objective: {
      starsMin: 1,
      pctMin: 20
    },
    startGold: 1180,
    startElixir: 1180,
    lootMult: 0.96,
    enemyScale: 0.69
  },
  {
    id: 7,
    name: "Wall Gap",
    mode: "hv",
    hall: 2,
    district: "peak",
    arch: "anti2",
    seed: "cv-m07-anti2-hv2",
    objective: {
      starsMin: 1,
      pctMin: 25
    },
    startGold: 1210,
    startElixir: 1210,
    lootMult: 0.97,
    enemyScale: 0.7
  },
  {
    id: 8,
    name: "Archer Post",
    mode: "hv",
    hall: 2,
    district: "peak",
    arch: "antiground",
    seed: "cv-m08-antiground-hv2",
    objective: {
      starsMin: 1,
      pctMin: 30
    },
    startGold: 1240,
    startElixir: 1240,
    lootMult: 0.98,
    enemyScale: 0.72
  },
  {
    id: 9,
    name: "River Camp",
    mode: "hv",
    hall: 3,
    district: "peak",
    arch: "ring",
    seed: "cv-m09-ring-hv3",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 1270,
    startElixir: 1270,
    lootMult: 0.99,
    enemyScale: 0.73
  },
  {
    id: 10,
    name: "Supply Run",
    mode: "hv",
    hall: 3,
    district: "peak",
    arch: "comp",
    seed: "cv-m10-comp-hv3",
    objective: {
      starsMin: 2,
      pctMin: 40
    },
    startGold: 1300,
    startElixir: 1300,
    lootMult: 1,
    enemyScale: 0.75
  },
  {
    id: 11,
    name: "Twin Cannons",
    mode: "hv",
    hall: 3,
    district: "peak",
    arch: "anti2",
    seed: "cv-m11-anti2-hv3",
    objective: {
      starsMin: 2,
      pctMin: 20
    },
    startGold: 1330,
    startElixir: 1330,
    lootMult: 1.01,
    enemyScale: 0.76
  },
  {
    id: 12,
    name: "Mortar Hill",
    mode: "hv",
    hall: 3,
    district: "peak",
    arch: "antiground",
    seed: "cv-m12-antiground-hv3",
    objective: {
      starsMin: 2,
      pctMin: 25
    },
    startGold: 1360,
    startElixir: 1360,
    lootMult: 1.02,
    enemyScale: 0.78
  },
  {
    id: 13,
    name: "Gold Grab",
    mode: "hv",
    hall: 4,
    district: "peak",
    arch: "ring",
    seed: "cv-m13-ring-hv4",
    objective: {
      starsMin: 2,
      pctMin: 30
    },
    startGold: 1390,
    startElixir: 1390,
    lootMult: 1.03,
    enemyScale: 0.79
  },
  {
    id: 14,
    name: "Elixir Rush",
    mode: "hv",
    hall: 4,
    district: "peak",
    arch: "comp",
    seed: "cv-m14-comp-hv4",
    objective: {
      starsMin: 2,
      pctMin: 35
    },
    startGold: 1420,
    startElixir: 1420,
    lootMult: 1.04,
    enemyScale: 0.81
  },
  {
    id: 15,
    name: "Watchtower",
    mode: "hv",
    hall: 4,
    district: "peak",
    arch: "anti2",
    seed: "cv-m15-anti2-hv4",
    objective: {
      starsMin: 2,
      pctMin: 40
    },
    startGold: 1450,
    startElixir: 1450,
    lootMult: 1.05,
    enemyScale: 0.82
  },
  {
    id: 16,
    name: "Barracks Raid",
    mode: "hv",
    hall: 4,
    district: "peak",
    arch: "antiground",
    seed: "cv-m16-antiground-hv4",
    objective: {
      starsMin: 2,
      pctMin: 20
    },
    startGold: 1480,
    startElixir: 1480,
    lootMult: 1.06,
    enemyScale: 0.84
  },
  {
    id: 17,
    name: "Stone Ring",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "ring",
    seed: "cv-m17-ring-hv5",
    objective: {
      starsMin: 2,
      pctMin: 25
    },
    startGold: 1510,
    startElixir: 1510,
    lootMult: 1.07,
    enemyScale: 0.85
  },
  {
    id: 18,
    name: "Hidden Trap",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "comp",
    seed: "cv-m18-comp-hv5",
    objective: {
      starsMin: 2,
      pctMin: 30
    },
    startGold: 1540,
    startElixir: 1540,
    lootMult: 1.08,
    enemyScale: 0.87
  },
  {
    id: 19,
    name: "Outer Yard",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "anti2",
    seed: "cv-m19-anti2-hv5",
    objective: {
      starsMin: 2,
      pctMin: 35
    },
    startGold: 1570,
    startElixir: 1570,
    lootMult: 1.09,
    enemyScale: 0.89
  },
  {
    id: 20,
    name: "Hall Probe",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "antiground",
    seed: "cv-m20-antiground-hv5",
    objective: {
      starsMin: 2,
      pctMin: 40
    },
    startGold: 1600,
    startElixir: 1600,
    lootMult: 1.1,
    enemyScale: 0.9
  },
  {
    id: 21,
    name: "Northern Ridge",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "noring",
    seed: "cv-m21-noring-hv5",
    objective: {
      starsMin: 1,
      pctMin: 30
    },
    startGold: 1440,
    startElixir: 1440,
    lootMult: 1.01,
    enemyScale: 0.76
  },
  {
    id: 22,
    name: "Sand Wall",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "df",
    seed: "cv-m22-df-hv5",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 1480,
    startElixir: 1480,
    lootMult: 1.02,
    enemyScale: 0.77
  },
  {
    id: 23,
    name: "Bomb Alley",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "ring",
    seed: "cv-m23-ring-hv5",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 1520,
    startElixir: 1520,
    lootMult: 1.03,
    enemyScale: 0.79
  },
  {
    id: 24,
    name: "Air Scout",
    mode: "hv",
    hall: 5,
    district: "peak",
    arch: "comp",
    seed: "cv-m24-comp-hv5",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 1560,
    startElixir: 1560,
    lootMult: 1.04,
    enemyScale: 0.8
  },
  {
    id: 25,
    name: "Spring Trap",
    mode: "hv",
    hall: 6,
    district: "peak",
    arch: "anti2",
    seed: "cv-m25-anti2-hv6",
    objective: {
      starsMin: 1,
      pctMin: 50
    },
    startGold: 1600,
    startElixir: 1600,
    lootMult: 1.05,
    enemyScale: 0.81
  },
  {
    id: 26,
    name: "Tesla Corner",
    mode: "hv",
    hall: 6,
    district: "peak",
    arch: "antiground",
    seed: "cv-m26-antiground-hv6",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 1640,
    startElixir: 1640,
    lootMult: 1.06,
    enemyScale: 0.82
  },
  {
    id: 27,
    name: "Wizard Post",
    mode: "hv",
    hall: 6,
    district: "peak",
    arch: "antiair",
    seed: "cv-m27-antiair-hv6",
    objective: {
      starsMin: 1,
      pctMin: 30
    },
    startGold: 1680,
    startElixir: 1680,
    lootMult: 1.07,
    enemyScale: 0.83
  },
  {
    id: 28,
    name: "Crossfire",
    mode: "hv",
    hall: 6,
    district: "peak",
    arch: "spread",
    seed: "cv-m28-spread-hv6",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 1720,
    startElixir: 1720,
    lootMult: 1.08,
    enemyScale: 0.85
  },
  {
    id: 29,
    name: "Split Base",
    mode: "hv",
    hall: 7,
    district: "peak",
    arch: "noring",
    seed: "cv-m29-noring-hv7",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 1760,
    startElixir: 1760,
    lootMult: 1.09,
    enemyScale: 0.86
  },
  {
    id: 30,
    name: "Balloon Bait",
    mode: "hv",
    hall: 7,
    district: "peak",
    arch: "df",
    seed: "cv-m30-df-hv7",
    objective: {
      starsMin: 2,
      pctMin: 45
    },
    startGold: 1800,
    startElixir: 1800,
    lootMult: 1.1,
    enemyScale: 0.87
  },
  {
    id: 31,
    name: "Giant Push",
    mode: "hv",
    hall: 7,
    district: "peak",
    arch: "ring",
    seed: "cv-m31-ring-hv7",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 1840,
    startElixir: 1840,
    lootMult: 1.11,
    enemyScale: 0.88
  },
  {
    id: 32,
    name: "Archer Rain",
    mode: "hv",
    hall: 7,
    district: "peak",
    arch: "comp",
    seed: "cv-m32-comp-hv7",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 1880,
    startElixir: 1880,
    lootMult: 1.12,
    enemyScale: 0.89
  },
  {
    id: 33,
    name: "Mining Camp",
    mode: "hv",
    hall: 8,
    district: "peak",
    arch: "anti2",
    seed: "cv-m33-anti2-hv8",
    objective: {
      starsMin: 2,
      pctMin: 30
    },
    startGold: 1920,
    startElixir: 1920,
    lootMult: 1.13,
    enemyScale: 0.91
  },
  {
    id: 34,
    name: "Storages Out",
    mode: "hv",
    hall: 8,
    district: "peak",
    arch: "antiground",
    seed: "cv-m34-antiground-hv8",
    objective: {
      starsMin: 2,
      pctMin: 35
    },
    startGold: 1960,
    startElixir: 1960,
    lootMult: 1.14,
    enemyScale: 0.92
  },
  {
    id: 35,
    name: "Ring Trap",
    mode: "hv",
    hall: 8,
    district: "peak",
    arch: "antiair",
    seed: "cv-m35-antiair-hv8",
    objective: {
      starsMin: 2,
      pctMin: 40
    },
    startGold: 2000,
    startElixir: 2000,
    lootMult: 1.15,
    enemyScale: 0.93
  },
  {
    id: 36,
    name: "Open Core",
    mode: "hv",
    hall: 8,
    district: "peak",
    arch: "spread",
    seed: "cv-m36-spread-hv8",
    objective: {
      starsMin: 2,
      pctMin: 45
    },
    startGold: 2040,
    startElixir: 2040,
    lootMult: 1.16,
    enemyScale: 0.94
  },
  {
    id: 37,
    name: "Double Mortar",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "noring",
    seed: "cv-m37-noring-hv9",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2080,
    startElixir: 2080,
    lootMult: 1.17,
    enemyScale: 0.95
  },
  {
    id: 38,
    name: "Sweeper Lane",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "df",
    seed: "cv-m38-df-hv9",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 2120,
    startElixir: 2120,
    lootMult: 1.18,
    enemyScale: 0.97
  },
  {
    id: 39,
    name: "XBow Test",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "ring",
    seed: "cv-m39-ring-hv9",
    objective: {
      starsMin: 2,
      pctMin: 30
    },
    startGold: 2160,
    startElixir: 2160,
    lootMult: 1.19,
    enemyScale: 0.98
  },
  {
    id: 40,
    name: "Queen Yard",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "comp",
    seed: "cv-m40-comp-hv9",
    objective: {
      starsMin: 2,
      pctMin: 35
    },
    startGold: 2200,
    startElixir: 2200,
    lootMult: 1.2,
    enemyScale: 0.99
  },
  {
    id: 41,
    name: "War Entry",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "antiair",
    seed: "cv-m41-antiair-hv9",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 1835,
    startElixir: 1835,
    lootMult: 1.21,
    enemyScale: 0.96
  },
  {
    id: 42,
    name: "Anti Hog",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "spread",
    seed: "cv-m42-spread-hv9",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 1870,
    startElixir: 1870,
    lootMult: 1.22,
    enemyScale: 0.97
  },
  {
    id: 43,
    name: "Lava Bait",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "noring",
    seed: "cv-m43-noring-hv9",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 1905,
    startElixir: 1905,
    lootMult: 1.24,
    enemyScale: 0.98
  },
  {
    id: 44,
    name: "Inferno Edge",
    mode: "hv",
    hall: 9,
    district: "peak",
    arch: "df",
    seed: "cv-m44-df-hv9",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 1940,
    startElixir: 1940,
    lootMult: 1.25,
    enemyScale: 0.99
  },
  {
    id: 45,
    name: "Core Vault",
    mode: "bb",
    hall: 2,
    district: "peak",
    arch: "ring",
    seed: "cv-m45-ring-bb2",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 1975,
    startElixir: 1975,
    lootMult: 1.26,
    enemyScale: 1
  },
  {
    id: 46,
    name: "Scatter Shot",
    mode: "hv",
    hall: 10,
    district: "peak",
    arch: "comp",
    seed: "cv-m46-comp-hv10",
    objective: {
      starsMin: 1,
      pctMin: 60
    },
    startGold: 2010,
    startElixir: 2010,
    lootMult: 1.27,
    enemyScale: 1.01
  },
  {
    id: 47,
    name: "Eagle Nest",
    mode: "hv",
    hall: 10,
    district: "peak",
    arch: "anti2",
    seed: "cv-m47-anti2-hv10",
    objective: {
      starsMin: 1,
      pctMin: 65
    },
    startGold: 2045,
    startElixir: 2045,
    lootMult: 1.28,
    enemyScale: 1.02
  },
  {
    id: 48,
    name: "Hero Dive",
    mode: "hv",
    hall: 10,
    district: "peak",
    arch: "antiground",
    seed: "cv-m48-antiground-hv10",
    objective: {
      starsMin: 2,
      pctMin: 35
    },
    startGold: 2080,
    startElixir: 2080,
    lootMult: 1.3,
    enemyScale: 1.03
  },
  {
    id: 49,
    name: "Grand Warden",
    mode: "hv",
    hall: 10,
    district: "peak",
    arch: "antiair",
    seed: "cv-m49-antiair-hv10",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 2115,
    startElixir: 2115,
    lootMult: 1.31,
    enemyScale: 1.04
  },
  {
    id: 50,
    name: "Capital Gate",
    mode: "bb",
    hall: 2,
    district: "peak",
    arch: "spread",
    seed: "cv-m50-spread-bb2",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2150,
    startElixir: 2150,
    lootMult: 1.32,
    enemyScale: 1.05
  },
  {
    id: 51,
    name: "Builder Trial",
    mode: "hv",
    hall: 11,
    district: "peak",
    arch: "noring",
    seed: "cv-m51-noring-hv11",
    objective: {
      starsMin: 1,
      pctMin: 50
    },
    startGold: 2185,
    startElixir: 2185,
    lootMult: 1.33,
    enemyScale: 1.06
  },
  {
    id: 52,
    name: "Clockwork Yard",
    mode: "hv",
    hall: 11,
    district: "peak",
    arch: "df",
    seed: "cv-m52-df-hv11",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 2220,
    startElixir: 2220,
    lootMult: 1.34,
    enemyScale: 1.07
  },
  {
    id: 53,
    name: "Crusher Lane",
    mode: "hv",
    hall: 11,
    district: "peak",
    arch: "ring",
    seed: "cv-m53-ring-hv11",
    objective: {
      starsMin: 1,
      pctMin: 60
    },
    startGold: 2255,
    startElixir: 2255,
    lootMult: 1.36,
    enemyScale: 1.08
  },
  {
    id: 54,
    name: "Gem Mine",
    mode: "hv",
    hall: 11,
    district: "peak",
    arch: "comp",
    seed: "cv-m54-comp-hv11",
    objective: {
      starsMin: 1,
      pctMin: 65
    },
    startGold: 2290,
    startElixir: 2290,
    lootMult: 1.37,
    enemyScale: 1.09
  },
  {
    id: 55,
    name: "Double Perimeter",
    mode: "bb",
    hall: 3,
    district: "peak",
    arch: "anti2",
    seed: "cv-m55-anti2-bb3",
    objective: {
      starsMin: 1,
      pctMin: 35
    },
    startGold: 2325,
    startElixir: 2325,
    lootMult: 1.38,
    enemyScale: 1.1
  },
  {
    id: 56,
    name: "Raged Barb",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "antiground",
    seed: "cv-m56-antiground-hv12",
    objective: {
      starsMin: 2,
      pctMin: 40
    },
    startGold: 2360,
    startElixir: 2360,
    lootMult: 1.39,
    enemyScale: 1.11
  },
  {
    id: 57,
    name: "Archer Tower Duo",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "antiair",
    seed: "cv-m57-antiair-hv12",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2395,
    startElixir: 2395,
    lootMult: 1.4,
    enemyScale: 1.12
  },
  {
    id: 58,
    name: "Multi Mortar",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "spread",
    seed: "cv-m58-spread-hv12",
    objective: {
      starsMin: 1,
      pctMin: 50
    },
    startGold: 2430,
    startElixir: 2430,
    lootMult: 1.42,
    enemyScale: 1.13
  },
  {
    id: 59,
    name: "Air Bomb Run",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "noring",
    seed: "cv-m59-noring-hv12",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 2465,
    startElixir: 2465,
    lootMult: 1.43,
    enemyScale: 1.14
  },
  {
    id: 60,
    name: "Builder Hall Push",
    mode: "bb",
    hall: 3,
    district: "peak",
    arch: "df",
    seed: "cv-m60-df-bb3",
    objective: {
      starsMin: 2,
      pctMin: 60
    },
    startGold: 2500,
    startElixir: 2500,
    lootMult: 1.44,
    enemyScale: 1.15
  },
  {
    id: 61,
    name: "Capital Peak",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "anti2",
    seed: "cv-m61-anti2-hv12",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 2230,
    startElixir: 2230,
    lootMult: 1.51,
    enemyScale: 1.06
  },
  {
    id: 62,
    name: "Barbarian Camp",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "antiground",
    seed: "cv-m62-antiground-hv12",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2260,
    startElixir: 2260,
    lootMult: 1.53,
    enemyScale: 1.07
  },
  {
    id: 63,
    name: "Dragon Cliffs",
    mode: "bb",
    hall: 5,
    district: "peak",
    arch: "antiair",
    seed: "cv-m63-antiair-bb5",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2290,
    startElixir: 2290,
    lootMult: 1.54,
    enemyScale: 1.08
  },
  {
    id: 64,
    name: "Balloon Lagoon",
    mode: "cc",
    hall: 2,
    district: "balloon",
    arch: "spread",
    seed: "cv-m64-spread-cc2",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 2320,
    startElixir: 2320,
    lootMult: 1.56,
    enemyScale: 1.09
  },
  {
    id: 65,
    name: "Builder Workshop",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "noring",
    seed: "cv-m65-noring-hv12",
    objective: {
      starsMin: 1,
      pctMin: 60
    },
    startGold: 2350,
    startElixir: 2350,
    lootMult: 1.57,
    enemyScale: 1.1
  },
  {
    id: 66,
    name: "Goblin Valley",
    mode: "bb",
    hall: 5,
    district: "peak",
    arch: "df",
    seed: "cv-m66-df-bb5",
    objective: {
      starsMin: 2,
      pctMin: 65
    },
    startGold: 2380,
    startElixir: 2380,
    lootMult: 1.59,
    enemyScale: 1.11
  },
  {
    id: 67,
    name: "Capital Forge",
    mode: "hv",
    hall: 12,
    district: "peak",
    arch: "ring",
    seed: "cv-m67-ring-hv12",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 2410,
    startElixir: 2410,
    lootMult: 1.6,
    enemyScale: 1.12
  },
  {
    id: 68,
    name: "Clan Barracks",
    mode: "cc",
    hall: 2,
    district: "barbarian",
    arch: "comp",
    seed: "cv-m68-comp-cc2",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2440,
    startElixir: 2440,
    lootMult: 1.62,
    enemyScale: 1.13
  },
  {
    id: 69,
    name: "Super Giant",
    mode: "bb",
    hall: 6,
    district: "peak",
    arch: "anti2",
    seed: "cv-m69-anti2-bb6",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2470,
    startElixir: 2470,
    lootMult: 1.64,
    enemyScale: 1.14
  },
  {
    id: 70,
    name: "Rocket Spear",
    mode: "hv",
    hall: 13,
    district: "peak",
    arch: "antiground",
    seed: "cv-m70-antiground-hv13",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 2500,
    startElixir: 2500,
    lootMult: 1.65,
    enemyScale: 1.15
  },
  {
    id: 71,
    name: "Inferno Capital",
    mode: "hv",
    hall: 13,
    district: "peak",
    arch: "antiair",
    seed: "cv-m71-antiair-hv13",
    objective: {
      starsMin: 1,
      pctMin: 60
    },
    startGold: 2530,
    startElixir: 2530,
    lootMult: 1.67,
    enemyScale: 1.16
  },
  {
    id: 72,
    name: "Raid Capital",
    mode: "cc",
    hall: 3,
    district: "goblin",
    arch: "spread",
    seed: "cv-m72-spread-cc3",
    objective: {
      starsMin: 2,
      pctMin: 65
    },
    startGold: 2560,
    startElixir: 2560,
    lootMult: 1.68,
    enemyScale: 1.17
  },
  {
    id: 73,
    name: "Mega Mine",
    mode: "hv",
    hall: 13,
    district: "peak",
    arch: "noring",
    seed: "cv-m73-noring-hv13",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 2590,
    startElixir: 2590,
    lootMult: 1.7,
    enemyScale: 1.18
  },
  {
    id: 74,
    name: "Hog Raider",
    mode: "hv",
    hall: 13,
    district: "peak",
    arch: "df",
    seed: "cv-m74-df-hv13",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2620,
    startElixir: 2620,
    lootMult: 1.71,
    enemyScale: 1.19
  },
  {
    id: 75,
    name: "Power PEKKA",
    mode: "bb",
    hall: 7,
    district: "peak",
    arch: "ring",
    seed: "cv-m75-ring-bb7",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2650,
    startElixir: 2650,
    lootMult: 1.73,
    enemyScale: 1.2
  },
  {
    id: 76,
    name: "War Base Alpha",
    mode: "cc",
    hall: 3,
    district: "balloon",
    arch: "comp",
    seed: "cv-m76-comp-cc3",
    objective: {
      starsMin: 1,
      pctMin: 55
    },
    startGold: 2680,
    startElixir: 2680,
    lootMult: 1.74,
    enemyScale: 1.21
  },
  {
    id: 77,
    name: "War Base Beta",
    mode: "hv",
    hall: 14,
    district: "peak",
    arch: "anti2",
    seed: "cv-m77-anti2-hv14",
    objective: {
      starsMin: 1,
      pctMin: 60
    },
    startGold: 2710,
    startElixir: 2710,
    lootMult: 1.75,
    enemyScale: 1.22
  },
  {
    id: 78,
    name: "War Base Gamma",
    mode: "bb",
    hall: 7,
    district: "peak",
    arch: "antiground",
    seed: "cv-m78-antiground-bb7",
    objective: {
      starsMin: 2,
      pctMin: 65
    },
    startGold: 2740,
    startElixir: 2740,
    lootMult: 1.77,
    enemyScale: 1.23
  },
  {
    id: 79,
    name: "War Base Delta",
    mode: "hv",
    hall: 14,
    district: "peak",
    arch: "antiair",
    seed: "cv-m79-antiair-hv14",
    objective: {
      starsMin: 1,
      pctMin: 40
    },
    startGold: 2770,
    startElixir: 2770,
    lootMult: 1.78,
    enemyScale: 1.24
  },
  {
    id: 80,
    name: "War Base Epsilon",
    mode: "cc",
    hall: 4,
    district: "barbarian",
    arch: "spread",
    seed: "cv-m80-spread-cc4",
    objective: {
      starsMin: 1,
      pctMin: 45
    },
    startGold: 2800,
    startElixir: 2800,
    lootMult: 1.8,
    enemyScale: 1.25
  },
  {
    id: 81,
    name: "Siege Yard",
    mode: "cc",
    hall: 6,
    district: "peak",
    arch: "antiground",
    seed: "cv-m81-antiground-cc6",
    objective: {
      starsMin: 2,
      pctMin: 45
    },
    startGold: 2625,
    startElixir: 2625,
    lootMult: 1.82,
    enemyScale: 1.16
  },
  {
    id: 82,
    name: "Dark Elixir",
    mode: "bb",
    hall: 8,
    district: "peak",
    arch: "antiair",
    seed: "cv-m82-antiair-bb8",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2650,
    startElixir: 2650,
    lootMult: 1.84,
    enemyScale: 1.17
  },
  {
    id: 83,
    name: "Scatter Maze",
    mode: "hv",
    hall: 14,
    district: "peak",
    arch: "spread",
    seed: "cv-m83-spread-hv14",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 2675,
    startElixir: 2675,
    lootMult: 1.86,
    enemyScale: 1.19
  },
  {
    id: 84,
    name: "Monolith Gate",
    mode: "cc",
    hall: 6,
    district: "balloon",
    arch: "noring",
    seed: "cv-m84-noring-cc6",
    objective: {
      starsMin: 2,
      pctMin: 60
    },
    startGold: 2700,
    startElixir: 2700,
    lootMult: 1.88,
    enemyScale: 1.2
  },
  {
    id: 85,
    name: "Spell Tower",
    mode: "hv",
    hall: 14,
    district: "peak",
    arch: "df",
    seed: "cv-m85-df-hv14",
    objective: {
      starsMin: 2,
      pctMin: 65
    },
    startGold: 2725,
    startElixir: 2725,
    lootMult: 1.9,
    enemyScale: 1.21
  },
  {
    id: 86,
    name: "Hero Hall",
    mode: "bb",
    hall: 8,
    district: "peak",
    arch: "ring",
    seed: "cv-m86-ring-bb8",
    objective: {
      starsMin: 2,
      pctMin: 70
    },
    startGold: 2750,
    startElixir: 2750,
    lootMult: 1.92,
    enemyScale: 1.22
  },
  {
    id: 87,
    name: "Multi Inferno",
    mode: "cc",
    hall: 6,
    district: "peak",
    arch: "comp",
    seed: "cv-m87-comp-cc6",
    objective: {
      starsMin: 2,
      pctMin: 75
    },
    startGold: 2775,
    startElixir: 2775,
    lootMult: 1.94,
    enemyScale: 1.23
  },
  {
    id: 88,
    name: "Ricochet Lane",
    mode: "bb",
    hall: 8,
    district: "peak",
    arch: "anti2",
    seed: "cv-m88-anti2-bb8",
    objective: {
      starsMin: 2,
      pctMin: 80
    },
    startGold: 2800,
    startElixir: 2800,
    lootMult: 1.96,
    enemyScale: 1.25
  },
  {
    id: 89,
    name: "Firespitter",
    mode: "hv",
    hall: 14,
    district: "peak",
    arch: "antiground",
    seed: "cv-m89-antiground-hv14",
    objective: {
      starsMin: 2,
      pctMin: 45
    },
    startGold: 2825,
    startElixir: 2825,
    lootMult: 1.98,
    enemyScale: 1.26
  },
  {
    id: 90,
    name: "Poison Trap",
    mode: "cc",
    hall: 7,
    district: "balloon",
    arch: "antiair",
    seed: "cv-m90-antiair-cc7",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 2850,
    startElixir: 2850,
    lootMult: 2,
    enemyScale: 1.27
  },
  {
    id: 91,
    name: "Champion Yard",
    mode: "hv",
    hall: 15,
    district: "peak",
    arch: "spread",
    seed: "cv-m91-spread-hv15",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 2875,
    startElixir: 2875,
    lootMult: 2.02,
    enemyScale: 1.28
  },
  {
    id: 92,
    name: "Legend Raid",
    mode: "bb",
    hall: 9,
    district: "peak",
    arch: "noring",
    seed: "cv-m92-noring-bb9",
    objective: {
      starsMin: 2,
      pctMin: 60
    },
    startGold: 2900,
    startElixir: 2900,
    lootMult: 2.04,
    enemyScale: 1.29
  },
  {
    id: 93,
    name: "Master League",
    mode: "cc",
    hall: 7,
    district: "peak",
    arch: "df",
    seed: "cv-m93-df-cc7",
    objective: {
      starsMin: 2,
      pctMin: 65
    },
    startGold: 2925,
    startElixir: 2925,
    lootMult: 2.06,
    enemyScale: 1.31
  },
  {
    id: 94,
    name: "Titan Push",
    mode: "bb",
    hall: 9,
    district: "peak",
    arch: "ring",
    seed: "cv-m94-ring-bb9",
    objective: {
      starsMin: 2,
      pctMin: 70
    },
    startGold: 2950,
    startElixir: 2950,
    lootMult: 2.08,
    enemyScale: 1.32
  },
  {
    id: 95,
    name: "Warden Walk",
    mode: "hv",
    hall: 15,
    district: "peak",
    arch: "comp",
    seed: "cv-m95-comp-hv15",
    objective: {
      starsMin: 2,
      pctMin: 75
    },
    startGold: 2975,
    startElixir: 2975,
    lootMult: 2.1,
    enemyScale: 1.33
  },
  {
    id: 96,
    name: "Electro Siege",
    mode: "cc",
    hall: 8,
    district: "balloon",
    arch: "anti2",
    seed: "cv-m96-anti2-cc8",
    objective: {
      starsMin: 2,
      pctMin: 80
    },
    startGold: 3000,
    startElixir: 3000,
    lootMult: 2.12,
    enemyScale: 1.34
  },
  {
    id: 97,
    name: "Dragon Lair",
    mode: "hv",
    hall: 15,
    district: "peak",
    arch: "antiground",
    seed: "cv-m97-antiground-hv15",
    objective: {
      starsMin: 2,
      pctMin: 45
    },
    startGold: 3025,
    startElixir: 3025,
    lootMult: 2.14,
    enemyScale: 1.35
  },
  {
    id: 98,
    name: "Smash & Grab",
    mode: "bb",
    hall: 10,
    district: "peak",
    arch: "antiair",
    seed: "cv-m98-antiair-bb10",
    objective: {
      starsMin: 2,
      pctMin: 50
    },
    startGold: 3050,
    startElixir: 3050,
    lootMult: 2.16,
    enemyScale: 1.37
  },
  {
    id: 99,
    name: "Final Stand",
    mode: "cc",
    hall: 8,
    district: "peak",
    arch: "spread",
    seed: "cv-m99-spread-cc8",
    objective: {
      starsMin: 2,
      pctMin: 55
    },
    startGold: 3075,
    startElixir: 3075,
    lootMult: 2.18,
    enemyScale: 1.38
  },
  {
    id: 100,
    name: "Eternal Siege",
    mode: "bb",
    hall: 10,
    district: "peak",
    arch: "noring",
    seed: "cv-m100-noring-bb10",
    objective: {
      starsMin: 2,
      pctMin: 60
    },
    startGold: 3100,
    startElixir: 3100,
    lootMult: 2.2,
    enemyScale: 1.39
  }
];

  function missionFor(n) {
    const num = Math.max(1, Math.floor(+n || 1));
    if (num <= CAMPAIGN_LEVELS.length) return CAMPAIGN_LEVELS[num - 1];
    return generateMission(num);
  }
  function currentMission() { return missionFor(state.mission || 1); }
  function generateMission(n) {
    const i = Math.max(0, Math.floor(n) - 101);
    const modes = ["hv", "bb", "cc"];
    const mode = modes[i % 3];
    const hallMax = LVLMAX[mode] || 10;
    const hall = Math.max(1, Math.min(hallMax, 1 + ((Math.floor(i / 3)) % hallMax)));
    const arch = (ARCH[(i + Math.floor(i / 3)) % ARCH.length] || ARCH[0]).id;
    const district = mode === "cc" ? (DISTRICTS[i % DISTRICTS.length].id || "peak") : "peak";
    const starsMin = i % 4 === 0 ? 2 : 1;
    const pctMin = Math.min(95, 35 + ((i * 7) % 55));
    const lootMult = +(1.8 + Math.min(2.5, i * 0.01)).toFixed(2);
    const startGold = 2600 + (i % 6) * 120;
    const startElixir = 2600 + ((i + 2) % 6) * 120;
    const enemyScale = +(1.15 + Math.min(1.2, i * 0.004)).toFixed(2);
    return {
      id: n,
      name: "Endless Raid " + n,
      mode, hall, district, arch,
      seed: "cv-endless-" + n + "-" + arch + "-" + mode + hall,
      objective: { starsMin, pctMin: Math.max(pctMin, starsMin >= 2 ? 50 : pctMin) },
      startGold, startElixir, lootMult, enemyScale,
      endless: true,
    };
  }
  function isMissionCleared(m, b) {
    if (!m || !b) return false;
    const obj = m.objective || { starsMin: 1, pctMin: 30 };
    return (b.stars || 0) >= (obj.starsMin || 1) && (b.pct || 0) >= (obj.pctMin || 0);
  }
  function applyMissionStart(m) {
    if (!m) return;
    // Grant mission starting resources as a baseline (keeps it playable; does not remove build progress)
    state.gold = Math.max(state.gold || 0, m.startGold || 0);
    state.elixir = Math.max(state.elixir || 0, m.startElixir || 0);
  }
  /* ---------------- enemy generation (GBIS-powered) ---------------- */
  function armyStats(army) { let hp=TROOPS.hero.hp,dps=TROOPS.hero.dps; for(const k of KINDS){ hp+=(army[k]||0)*TROOPS[k].hp; dps+=(army[k]||0)*TROOPS[k].dps; } return {hp,dps}; }
  function genEnemy() {
    const m = currentMission();
    const mode = m?.mode || curMode();
    const lvl = clamp(m?.hall || curLevel(), 1, LVLMAX[mode] || 10);
    const dist = mode === "cc" ? (m?.district || curDistrict()) : "peak";
    const arch = m?.arch || (ARCH[state.round % ARCH.length] || ARCH[0]).id;
    const seed = m?.seed || `cv-enemy-${mode}-${lvl}-${dist}-${state.round}-${Date.now()}`;
    let buildings = generateLayout(mode, lvl, dist, arch, seed);
    // Scale enemy for fairness: keep it beatable by current army, then apply mission tuning.
    const A = armyStats(state.army);
    const bList = battleFromLayout(buildings, mode);
    const totalHP = bList.reduce((s,b)=>s+b.hp,0);
    const targetHP = Math.max(800, A.dps * ATK_TIME * 0.65);
    const baseScale = clamp(targetHP / Math.max(1,totalHP), 0.45, 1.25);
    const missionScale = clamp(+m?.enemyScale || 1, 0.5, 2.5);
    const scale = clamp(baseScale * missionScale, 0.35, 2.2);
    for (const b of bList) { b.hp = Math.max(1, Math.round(b.hp*scale)); b.maxHp=b.hp; b.dps = Math.max(1, Math.round(b.dps*clamp((0.7 + state.round*0.03) * (0.9 + missionScale*0.15),0.6,2.0))); }
    const lootBase = 300 + 250*lvl + 120*state.round;
    const loot = Math.round(lootBase * (m?.lootMult || 1));
    return { buildings: bList, pool:{ gold:loot, elixir:loot }, arch, seed, missionId: m?.id || state.mission || 1, mode, lvl, dist };
  }
  function genAiArmy() {
    const mode = curMode(), lvl = curLevel();
    // scale by player's defense rating
    const an = analyze(bs(), mode, lvl, curDistrict(), weightsFor());
    let power = 80 + an.rating*4 + lvl*40 + state.round*30;
    let budget = power * 0.55;
    const army = { barb:0, arch:0, giant:0 }; let hero = thLvl()>=3;
    if (hero) budget -= 320;
    const price = { barb:45, arch:65, giant:170 };
    const cap = Math.min(30, 6 + Math.floor(state.round*1.5));
    let total=0;
    while (budget>45 && total<cap) { const k = KINDS[(Math.random()*3)|0]; if (budget>=price[k]) { army[k]++; budget-=price[k]; total++; } }
    if (army.barb<2) army.barb=2;
    return { army, hero };
  }

  /* ---------------- phase flow ---------------- */
  function startAttack() {
    const m = currentMission();
    // Align active mode/level/district to mission scenario so board dims match enemy layout.
    if (m) {
      state.mode = m.mode || state.mode;
      state.levels[state.mode] = clamp(m.hall || state.levels[state.mode] || 1, 1, LVLMAX[state.mode] || 10);
      if (state.mode === "cc") state.district = m.district || state.district || "peak";
    }
    syncBoardDims();
    applyMissionStart(m);
    state.enemy = genEnemy();
    state.battle = makeBattle(state.enemy.buildings, { ...state.army, hero:true }, false, ATK_TIME, { kind:"attack", arch: state.enemy.arch });
    state.phase = "attack";
  }
  function startDefense() {
    syncBoardDims();
    state.aiArmy = genAiArmy();
    const defBuildings = battleFromLayout(bs(), curMode());
    state.battle = makeBattle(defBuildings, { ...state.aiArmy.army, hero: state.aiArmy.hero }, true, DEF_TIME, { kind:"defense" });
    state.phase = "defense";
  }
  function settleAttack() {
    const b = state.battle; const f = b.pct/100;
    const gold = Math.round(state.enemy.pool.gold*f), elixir = Math.round(state.enemy.pool.elixir*f);
    const cap = resCap(); state.gold = Math.min(cap, state.gold+gold); state.elixir = Math.min(cap, state.elixir+elixir);
    state.army = { barb:b.army.barb, arch:b.army.arch, giant:b.army.giant };
    const mission = currentMission();
    const cleared = isMissionCleared(mission, b);
    state.lastResult = { kind:"attack", pct:b.pct, stars:b.stars, loot:{gold,elixir}, missionId: mission?.id || state.mission || 1, cleared, objective: mission?.objective || null, missionName: mission?.name || "" };
    state.phase = "final";
  }
  function settleDefense() {
    const b = state.battle;
    const survived = !b.thDown;
    const defWin = survived && b.stars <= 1; // defender win if attacker got <=1 star
    if (!survived) {
      state.lastResult = { kind:"defense", survived:false, pct:b.pct, stars:b.stars };
      recordAutoBattle(gbis, { mode:curMode(), level:curLevel(), district:curDistrict(), arch:"defense", result:"loss", stars:b.stars, dest:b.pct, attacker:"ai", note:`Defense failed round ${state.round}` });
      saveGbisState(gbis);
      state.phase = "gameover"; return;
    }
    const bonus = 120 + 35*state.round; const cap = resCap();
    state.gold = Math.min(cap, state.gold+bonus); state.elixir = Math.min(cap, state.elixir+bonus);
    state.lastResult = { kind:"defense", survived:true, pct:b.pct, stars:b.stars, bonus, defWin };
    recordAutoBattle(gbis, { mode:curMode(), level:curLevel(), district:curDistrict(), arch:"defense", result: defWin?"win":"loss", stars:b.stars, dest:b.pct, attacker:"ai", note:`Defense round ${state.round}` });
    saveGbisState(gbis);
    state.phase = "final";
  }
  function toBuild() {
    const last = state.lastResult;
    const clearedMission = !!(last && last.kind === "attack" && last.cleared);
    if (clearedMission) state.mission = Math.max(1, (+state.mission || 1)) + 1;
    state.battle=null; state.enemy=null; state.aiArmy=null; state.lastResult=null;
    updateBest();
    // Hall-goal victory is kept as info only; mission campaign continues (101+ endless).
    if (goalReached() && !state._goalNoted) { state._goalNoted = true; note("Hall goal tercapai! Campaign mission tetap lanjut."); }
    state.round++; state.phase="build";
    // Ensure next mission is playable (starting resources baseline). Does not wipe build progress.
    applyMissionStart(currentMission());
    saveState();
  }

  /* ---------------- UI state ---------------- */
  let buildDef = null, sel = null, moveFrom = null, selTroop = "barb";
  let cursor = { x:0, y:0 }, padOn = false, cheatOpen = false, helpOpen = true, paused = false, gbisOpen = false;
  let gbisTab = "analysis"; // analysis | generate | optimize | templates | battles | data
  let analysis = null, heatMap = null;
  let panelSig = "", cellsSig = "", boardMode = "", battleKey = "", noteTimer = null;
  const bNodes = new Map(), tNodes = new Map(), fNodes = new Map(); const fxTimers = new Set();
  try { padOn = matchMedia("(pointer:coarse)").matches; } catch {}

  const liveTimers = new Map(); let deferredTimers = [];
  function setT(fn, ms) { const token={}; const arm=(wait)=>{ const id=setTimeout(()=>{ liveTimers.delete(token); fn(); }, wait); liveTimers.set(token,{fn,due:Date.now()+wait,id}); }; token.arm=arm; if(paused) deferredTimers.push({token,fn,wait:Math.max(0,ms)}); else arm(ms); return token; }
  function clearT(token){ if(!token) return; const rec=liveTimers.get(token); if(rec){ clearTimeout(rec.id); liveTimers.delete(token); } deferredTimers = deferredTimers.filter(d=>d.token!==token); }
  function pauseTimers(){ const now=Date.now(); for(const [token,rec] of liveTimers){ clearTimeout(rec.id); deferredTimers.push({token,fn:rec.fn,wait:Math.max(0,rec.due-now)}); } liveTimers.clear(); }
  function resumeTimers(){ const q=deferredTimers; deferredTimers=[]; for(const d of q) d.token.arm(d.wait); }

  /* ---------------- shell ---------------- */
  createGameShell(root, {
    prefix: "cv", dataKey: "cv", category: context.category || META.category,
    hud: { hiddenChips: ["turn","score","best"], values: { gold: "0" } },
    info: [
      { raw: '<span class="gui-chip e">ELIXIR <b data-hud="elixir">0</b></span>' },
      { raw: '<span class="gui-chip">ARMY <b data-hud="army">0</b>/<b data-hud="cap">0</b></span>' },
      { raw: '<span class="gui-chip" data-hud="gbisscore">GBIS <b data-hud="gbisval">-</b> <span data-hud="gbisgrade" class="cv-grade">-</span></span>' },
      { raw: '<span class="gui-chip" data-hud="meta">ROUND <b data-hud="round">1</b> · BEST <b data-hud="best">0</b></span>' },
      { raw: '<span class="gui-chip" data-hud="time" hidden>TIME <b data-hud="timeval">0s</b></span>' },
      { raw: '<span class="gui-chip" data-hud="pct" hidden>DEST <b data-hud="pctval">0%</b></span>' },
      { raw: '<span class="gui-chip"><i class="game-status-dot"></i><span data-status>Ready</span></span>' },
    ],
    controls: [
      { label: "Attack (A)", attrs: ' data-act="primary" data-el="primary" title="Primary action (A)"', variant: "primary" },
      { label: "GBIS", icon: "chart", attrs: ' data-act="gbis" data-el="gbisbtn" title="GBIS Lab"' },
      { label: "Heat", icon: "flame", attrs: ' data-act="heat" data-el="heatbtn" title="Heatmap ground/air"' },
      { label: "Range", icon: "target", attrs: ' data-act="ranges" data-el="rangebtn" title="Defense ranges"' },
      { label: "Pad", icon: "gamepad2", attrs: ' data-act="pad" data-el="padbtn" title="Virtual pad (V)"' },
    ],
    board: {
      type: "builder",
      build(boardEl, { mk }) {
        const svg = mk("svg", { class:"cv-bsvg", viewBox:"0 0 460 460", preserveAspectRatio:"xMidYMid meet", "data-el":"board", role:"img", "aria-label":"Village battlefield" }, boardEl);
        for (const name of ["cells","heat","ranges","marks","builds","troops","prev","fx"]) mk("g", { "data-g": name }, svg);
        return { svg };
      },
    },
    overlays: {
      status: { title:"Match", body:'<div data-el="ovcard"></div>', footHTML:'<div class="gui-foot" data-el="ovfoot"></div>' },
      pause: { title:"Paused", primary:"Resume", primaryAction:"resume" },
      cheat: {
        title:"Cheats", closeLabel:"Close", closeAction:"cheat-close", note:"Singleplayer only",
        toggles:[
          { key:"cheat", value:"god", label:"God mode" },
          { key:"cheat", value:"onehit", label:"One-hit buildings" },
          { key:"cheat", value:"freeze", label:"Freeze battle time" },
        ],
        cardActions:[
          { key:"cheat", value:"res", label:"Max resources" },
          { key:"cheat", value:"maxv", label:"Max village" },
          { key:"cheat", value:"army", label:"Full army" },
          { key:"cheat", value:"hall", label:"+1 all halls" },
          { key:"cheat", value:"win", label:"Win current battle" },
        ],
      },
      help: {
        title:"How to play", closeLabel:"Close", closeAction:"help-close",
        sections: [
          { title:"Campaign", items:[
            "Goal: TH 19, BH 10, CH 10. Build -> Attack -> Defense -> Build.",
            "Grid besar ala GBIS (HV 44x44, BB 48x24, CC 28x28). Katalog penuh HV/BB/CC.",
            "Battle campaign otomatis dicatat ke GBIS confidence (Verified >=3 battle & confidence>=70).",
          ]},
          { title:"Build & GBIS", items:[
            "Pilih bangunan dari katalog, klik grid untuk place. Pilih bangunan untuk upgrade/move/delete.",
            "GBIS: analisis rating/grade, heatmap, range, generator, optimizer, template, battle log, bobot.",
            "Hotkey: A attack, G heatmap, T ranges, B GBIS, H help, C cheats, P pause, R restart, Z undo.",
          ]},
          { title:"Battle", items:[
            "Attack: deploy di ring luar, 1-4 pilih troop, D auto deploy, F rage, X end.",
            "Defense: AI menyerang base kamu. TH/hall jatuh = game over.",
          ]},
        ],
        note:"GBIS Lab terintegrasi di panel samping + overlay GBIS",
        primary:"Got it", primaryAction:"help-close",
      },
      gbis: {
        title:"GBIS Lab", closeLabel:"Close", closeAction:"gbis-close",
        body:'<div class="cv-gbis" data-el="gbisbody"></div>',
      },
    },
    pad: {
      build(padEl, { mk }) {
        const arrow = (dir,d)=>{ const btn=mk("button",{class:"gui-key",type:"button","data-vk":dir,"aria-label":dir},padEl); const svg=mk("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"2.4","stroke-linecap":"round","stroke-linejoin":"round"},btn); mk("path",{d},svg); };
        arrow("up","M12 19V5M6 11l6-6 6 6"); arrow("left","M19 12H5M11 6l-6 6 6 6"); arrow("down","M12 5v14M6 13l6 6 6-6"); arrow("right","M5 12h14M13 6l6 6-6 6");
        mk("button",{class:"gui-key",type:"button","data-vk":"ok","aria-label":"Confirm",text:"A"},padEl);
        mk("button",{class:"gui-key",type:"button","data-vk":"cancel","aria-label":"Cancel",text:"B"},padEl);
      },
    },
    onBuild(ui) {
      const side = ui.mk("div", { class:"cv-side", "data-el":"side" }, ui.app);
      ui.mk("div", { class:"cv-card", "data-el":"panel" }, side);
      ui.mk("div", { class:"cv-note", "data-el":"note" }, side);
    },
  });
  root.querySelectorAll("[data-cheat-close]").forEach((b)=>{ b.dataset.cheat="close"; });

  const wrap = $(".cv"), board = $('[data-el="board"]');
  const gCells=$('[data-g="cells"]'), gHeat=$('[data-g="heat"]'), gRanges=$('[data-g="ranges"]'), gMarks=$('[data-g="marks"]'), gBuilds=$('[data-g="builds"]'), gTroops=$('[data-g="troops"]'), gPrev=$('[data-g="prev"]'), gFx=$('[data-g="fx"]');
  const panelEl=$('[data-el="panel"]'), noteEl=$('[data-el="note"]'), statusEl=$("[data-status]");
  const ovEl=$('[data-ov="status"]'), ovHead=$('[data-ov="status"] .gui-head h3'), ovCard=$('[data-el="ovcard"]'), ovFoot=$('[data-el="ovfoot"]');
  const cheatsEl=$('[data-ov="cheat"]'), pauseEl=$('[data-ov="pause"]'), helpEl=$('[data-ov="help"]'), gbisEl=$('[data-ov="gbis"]'), gbisBody=$('[data-el="gbisbody"]');
  const primaryBtn=$('[data-el="primary"]'), padBtn=$('[data-el="padbtn"]'), gbisBtn=$('[data-el="gbisbtn"]'), heatBtn=$('[data-el="heatbtn"]'), rangeBtn=$('[data-el="rangebtn"]');
  const hud = { gold:$('[data-hud="gold"]'), elixir:$('[data-hud="elixir"]'), army:$('[data-hud="army"]'), cap:$('[data-hud="cap"]'), mission:$('[data-hud="mission"]'), round:$('[data-hud="round"]'), best:$('[data-hud="best"]'), time:$('[data-hud="time"]'), timeval:$('[data-hud="timeval"]'), pct:$('[data-hud="pct"]'), pctval:$('[data-hud="pctval"]'), gbisval:$('[data-hud="gbisval"]'), gbisgrade:$('[data-hud="gbisgrade"]') };

  function note(msg) { noteEl.textContent = msg; clearT(noteTimer); noteTimer = setT(()=>{ noteEl.textContent=""; }, 2600); }
  function clearBoard() { for (const m of [bNodes,tNodes,fNodes]) { for (const n of m.values()) n.remove(); m.clear(); } for (const t of fxTimers) clearT(t); fxTimers.clear(); gBuilds.innerHTML=""; gTroops.innerHTML=""; gFx.innerHTML=""; gPrev.innerHTML=""; gMarks.innerHTML=""; gHeat.innerHTML=""; gRanges.innerHTML=""; }

  function defColor(d) { return CATS[d.cat]?.color || "#94a3b8"; }
  function shortName(d) { return d.name.split(/[\s']+/).map(w=>w[0]).join("").slice(0,2).toUpperCase(); }
  function buildingSvg(d, lvl, battle, dead, hpPct) {
    const c = defColor(d);
    const sz = Math.max(CELL*d.w, CELL*d.h);
    const font = Math.max(5, Math.min(10, CELL*0.55));
    const stroke = "rgba(0,0,0,.35)";
    let inner = `<rect x="${-d.w*CELL/2+1}" y="${-d.h*CELL/2+1}" width="${d.w*CELL-2}" height="${d.h*CELL-2}" rx="${Math.max(2,CELL*0.2)}" fill="${dead?"#3f3f46":c}" stroke="${stroke}" stroke-width="1" opacity="${dead?0.7:0.92}"/>`;
    if (!dead) {
      inner += `<text x="0" y="${font*0.35}" text-anchor="middle" font-size="${font}" font-weight="700" fill="rgba(10,15,30,.85)" font-family="ui-monospace,monospace">${shortName(d)}</text>`;
      if (lvl>1 && sz>=20) inner += `<circle cx="${d.w*CELL/2-5}" cy="${-d.h*CELL/2+5}" r="4" fill="#0d1220" stroke="#f2b23e" stroke-width="0.8"/><text x="${d.w*CELL/2-5}" y="${-d.h*CELL/2+6.5}" text-anchor="middle" font-size="5" fill="#fde68a">${lvl}</text>`;
    } else {
      inner += `<path d="M${-8} ${-4} l5 6 M${2} ${-5} l5 7" stroke="#71717a" stroke-width="1.5" fill="none"/>`;
    }
    if (battle && !dead) {
      const bw = d.w*CELL-4, bh = Math.max(2,CELL*0.18), by = -d.h*CELL/2+2;
      inner += `<rect x="${-bw/2}" y="${by}" width="${bw}" height="${bh}" rx="1" fill="#0d1220"/><rect class="cv-hp" x="${-bw/2}" y="${by}" width="${bw*hpPct}" height="${bh}" rx="1" fill="${hpPct>.4?"#41d98d":"#f26d6d"}"/>`;
    }
    return inner;
  }

  function drawCells() {
    const b = state.battle; const myRaid = b && !b.auto && !b.done;
    const sig = [curMode(),curKey(),state.phase,buildDef?.id||"",moveFrom?1:0,myRaid?1:0,selTroop,state.round,W,H,CELL].join("|");
    if (sig===cellsSig) return; cellsSig=sig;
    let s = `<rect width="${VIEW_W}" height="${VIEW_H}" rx="10" fill="${b?"#241a1c":"#16211c"}"/>`;
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      let cls="cv-cell", fill=b?"#2c2123":((x+y)%2?"#1e2b24":"#223228");
      if (b) { if (ringCell(x,y,W,H)) cls += " dep" + (myRaid?" on":""); }
      else if (moveFrom) { if (!bs().some(bb=>x>=bb.x&&x<bb.x+bb.w&&y>=bb.y&&y<bb.y+bb.h)) cls += " ok"; }
      else if (buildDef) { const ok = !collides(bs(),x,y,buildDef.w,buildDef.h,W,H,null,curMode()); cls += ok?" ok":" no"; }
      const pad = Math.max(0.5, CELL*0.06);
      s += `<rect class="${cls}" data-x="${x}" data-y="${y}" x="${MARGIN+x*CELL+pad}" y="${MARGIN+y*CELL+pad}" width="${CELL-pad*2}" height="${CELL-pad*2}" rx="${Math.max(1,CELL*0.15)}" fill="${fill}" stroke="#ffffff08"/>`;
    }
    if (curMode()==="bb") {
      const rx = MARGIN + 24*CELL;
      s += `<rect x="${rx-2}" y="${MARGIN}" width="4" height="${H*CELL}" fill="#1d4d86" opacity="0.7"/>`;
    }
    gCells.innerHTML = s;
  }

  function syncBuildings(list, battleMode) {
    const seen = new Set();
    for (const b of list) {
      const id = b.id; seen.add(id);
      const d = getDef(curMode(), b.def) || { id:b.def, name:b.def, cat:b.cat||"spec", w:b.w, h:b.h };
      let n = bNodes.get(id);
      const hpPct = battleMode ? clamp((b.hp||0)/(b.maxHp||1),0,1) : 1;
      if (!n) {
        n = document.createElementNS(NS,"g");
        n.innerHTML = buildingSvg(d, b.l||1, battleMode, !!b.dead, hpPct);
        n.style.transform = tr(b.x + b.w/2 - 0.5, b.y + b.h/2 - 0.5);
        gBuilds.appendChild(n); bNodes.set(id,n); n._dead=!!b.dead; n._hpPct=hpPct; n._lvl=b.l||1;
      } else {
        n.style.transform = tr(b.x + b.w/2 - 0.5, b.y + b.h/2 - 0.5);
        if (battleMode) {
          if (b.dead && !n._dead) { n.innerHTML = buildingSvg(d,b.l||1,true,true,0); n._dead=true; }
          else if (!b.dead && Math.abs(hpPct-(n._hpPct||1))>0.01) { const hp=n.querySelector(".cv-hp"); if(hp){ const bw=d.w*CELL-4; hp.setAttribute("width",(bw*hpPct).toFixed(1)); hp.setAttribute("fill",hpPct>.4?"#41d98d":"#f26d6d"); } n._hpPct=hpPct; }
        } else if ((b.l||1)!==n._lvl) { n.innerHTML = buildingSvg(d,b.l||1,false,false,1); n._lvl=b.l||1; }
      }
    }
    for (const [id,n] of bNodes) if (!seen.has(id)) { n.remove(); bNodes.delete(id); }
  }

  function syncTroops(b) {
    const seen = new Set();
    for (const t of b.troops) {
      seen.add(t.id); let n=tNodes.get(t.id);
      const color = t.k==="hero"?"#f2b23e":t.k==="giant"?"#6366f1":t.k==="arch"?"#ec4899":"#f97316";
      const r = t.k==="giant"?Math.max(4,CELL*0.45):t.k==="hero"?Math.max(4,CELL*0.4):Math.max(3,CELL*0.32);
      if (!n) { n=document.createElementNS(NS,"g"); n.innerHTML=`<circle r="${r}" fill="${color}" stroke="#fff" stroke-width="1"/><rect class="cv-hp" x="${-r}" y="${-r-4}" width="${r*2}" height="2.5" rx="1" fill="#41d98d"/>`; n.style.transform=tr(t.x,t.y); gTroops.appendChild(n); tNodes.set(t.id,n); }
      n.style.transform = tr(t.x,t.y);
      const hp=n.querySelector(".cv-hp"); if(hp){ const pct=clamp(t.hp/t.maxHp,0,1); hp.setAttribute("width",(r*2*pct).toFixed(1)); hp.setAttribute("fill",pct>.4?"#41d98d":"#f26d6d"); }
    }
    for (const [id,n] of tNodes) if (!seen.has(id)) { n.remove(); tNodes.delete(id); }
  }

  function makeFx(f) {
    const g=document.createElementNS(NS,"g");
    if (f.type==="shot") { const col=f.kind==="arrow"?"#f9a8d4":f.kind==="ball"?"#fbbf24":"#c084fc"; g.innerHTML=`<line x1="0" y1="0" x2="${(f.x1-f.x0)*CELL}" y2="${(f.y1-f.y0)*CELL}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`; g.style.transform=tr(f.x0,f.y0); g.style.opacity="1"; g.style.transition=`opacity ${f.ttl}s linear`; requestAnimationFrame(()=>requestAnimationFrame(()=>{ g.style.opacity="0"; })); return g; }
    if (f.type==="boom") { g.innerHTML=`<circle r="${f.r}" fill="rgba(251,146,60,.35)" stroke="#fb923c"/>`; g.style.transform=tr(f.x,f.y); return g; }
    if (f.type==="splash") { g.innerHTML=`<circle r="${Math.max(8,CELL*0.6)}" fill="rgba(248,113,113,.25)" stroke="#f87171"/>`; g.style.transform=tr(f.x,f.y); return g; }
    if (f.type==="dep") { g.innerHTML=`<circle r="${Math.max(8,CELL*0.7)}" fill="none" stroke="#f2b23e" stroke-width="2"/>`; g.style.transform=tr(f.x,f.y); return g; }
    if (f.type==="ring") { g.innerHTML=`<circle r="${f.r*CELL}" fill="none" stroke="#fca5a5" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/>`; g.style.transform=tr(f.x,f.y); return g; }
    if (f.type==="rage") { g.innerHTML=`<circle r="${3.5*CELL}" fill="rgba(255,107,107,.12)" stroke="#ff6b6b" stroke-width="2"/>`; g.style.transform=tr(f.x,f.y); return g; }
    if (f.type==="slash") { g.innerHTML=`<path d="M-8 0 A8 8 0 0 1 8 0" fill="none" stroke="#fef3c7" stroke-width="2.5" transform="rotate(${f.ang||0})"/>`; g.style.transform=tr(f.x,f.y); return g; }
    return null;
  }
  function syncFx(b) {
    for (const f of b.fx) { if (fNodes.has(f.id)) continue; const n = makeFx(f); if (!n) continue; fNodes.set(f.id,n); gFx.appendChild(n); const to=setT(()=>{ n.remove(); fNodes.delete(f.id); fxTimers.delete(to); }, (f.ttl+0.2)*1000); fxTimers.add(to); }
  }
  /* ---------------- heatmap / ranges / preview ---------------- */
  function drawHeat() {
    gHeat.innerHTML = "";
    if (!state.heat) return;
    const a = analysis || analyze(bs(), curMode(), curLevel(), curDistrict(), weightsFor());
    const field = state.heat === 1 ? a.ground : a.air;
    const max = Math.max(0.001, a.maxRef || 1);
    const { w:Wg,h:Hg } = dims();
    let s = "";
    for (let y=0;y<Hg;y++) for (let x=0;x<Wg;x++) {
      const v = field[y*Wg+x] || 0; if (v <= 0) continue;
      const t = clamp(v/max,0,1);
      const col = state.heat===1 ? `rgba(255,107,74,${(0.08+t*0.45).toFixed(3)})` : `rgba(56,189,248,${(0.08+t*0.45).toFixed(3)})`;
      s += `<rect x="${MARGIN+x*CELL}" y="${MARGIN+y*CELL}" width="${CELL}" height="${CELL}" fill="${col}"/>`;
    }
    gHeat.innerHTML = s;
  }
  function drawRanges() {
    gRanges.innerHTML = "";
    if (!state.showRanges) return;
    let s = "";
    for (const b of bs()) {
      const d = getDef(curMode(), b.def); if (!d?.range) continue;
      const cx = px(b.x+b.w/2-0.5), cy = px(b.y+b.h/2-0.5), r = d.range*CELL;
      const col = d.hits==="A"?"#38bdf8":d.hits==="g"?"#ff6b4a":"#a78bfa";
      s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="3 3" opacity="0.45"/>`;
    }
    gRanges.innerHTML = s;
  }
  function drawMarks() {
    let s = "";
    // cursor
    if (state.phase==="build") {
      const c = cursor;
      s += `<rect x="${MARGIN+c.x*CELL}" y="${MARGIN+c.y*CELL}" width="${CELL}" height="${CELL}" fill="none" stroke="#f2b23e" stroke-width="2" pointer-events="none"/>`;
    }
    // selection
    if (sel && state.phase==="build") {
      const b = bs().find(x=>x.id===sel); if (b) s += `<rect x="${MARGIN+b.x*CELL-1}" y="${MARGIN+b.y*CELL-1}" width="${b.w*CELL+2}" height="${b.h*CELL+2}" fill="none" stroke="#60a5fa" stroke-width="2" pointer-events="none"/>`;
    }
    // build preview
    if (buildDef && state.phase==="build") {
      const ok = canPlaceDef(buildDef, cursor.x, cursor.y).ok;
      const col = ok ? "rgba(61,220,132,.35)" : "rgba(242,109,109,.35)";
      s += `<rect x="${MARGIN+cursor.x*CELL}" y="${MARGIN+cursor.y*CELL}" width="${buildDef.w*CELL}" height="${buildDef.h*CELL}" fill="${col}" stroke="${ok?"#3ddc84":"#f26d6d"}" stroke-width="1.5" pointer-events="none"/>`;
    }
    // move preview
    if (moveFrom && state.phase==="build") {
      const b = bs().find(x=>x.id===moveFrom);
      if (b) { const ok = !collides(bs().filter(x=>x.id!==moveFrom), cursor.x, cursor.y, b.w, b.h, W, H, null, curMode()); const col = ok?"rgba(96,165,250,.35)":"rgba(242,109,109,.35)"; s += `<rect x="${MARGIN+cursor.x*CELL}" y="${MARGIN+cursor.y*CELL}" width="${b.w*CELL}" height="${b.h*CELL}" fill="${col}" stroke="${ok?"#60a5fa":"#f26d6d"}" stroke-width="1.5" pointer-events="none"/>`; }
    }
    gMarks.innerHTML = s;
  }
  /* ---------------- undo/redo ---------------- */
  const hist = { past: [], future: [], cap: 60 };
  function snap() { hist.past.push(JSON.stringify({ layouts: state.layouts, gold: state.gold, elixir: state.elixir, army: state.army })); if (hist.past.length>hist.cap) hist.past.shift(); hist.future.length=0; }
  function undo() { if (!hist.past.length || state.phase!=="build") return; hist.future.push(JSON.stringify({ layouts: state.layouts, gold: state.gold, elixir: state.elixir, army: state.army })); const p = JSON.parse(hist.past.pop()); Object.assign(state, p); sel=null; moveFrom=null; buildDef=null; panelSig=""; note("Undo"); refreshAnalysis(true); saveState(); }
  function redo() { if (!hist.future.length || state.phase!=="build") return; hist.past.push(JSON.stringify({ layouts: state.layouts, gold: state.gold, elixir: state.elixir, army: state.army })); const p = JSON.parse(hist.future.pop()); Object.assign(state, p); sel=null; moveFrom=null; buildDef=null; panelSig=""; note("Redo"); refreshAnalysis(true); saveState(); }

  /* ---------------- analysis cache ---------------- */
  let anTimer = null;
  function refreshAnalysis(sync=false) {
    const run = () => { analysis = analyze(bs(), curMode(), curLevel(), curDistrict(), weightsFor()); };
    if (sync) { clearTimeout(anTimer); run(); drawHeat(); drawRanges(); updateHud(); return; }
    clearTimeout(anTimer); anTimer = setTimeout(() => { run(); drawHeat(); drawRanges(); updateHud(); renderGbis(); }, 80);
  }

  /* ---------------- HUD ---------------- */
  function updateHud() {
    hud.gold.textContent = Math.floor(state.gold);
    hud.elixir.textContent = Math.floor(state.elixir);
    hud.army.textContent = armyTotal(state.army);
    hud.cap.textContent = armyCap();
    if (hud.mission) hud.mission.textContent = state.mission || 1;
    hud.round.textContent = state.round;
    hud.best.textContent = best;
    const b = state.battle;
    hud.time.hidden = !b; hud.pct.hidden = !b;
    if (b) { hud.timeval.textContent = Math.max(0, Math.ceil(b.time)) + "s"; hud.pctval.textContent = b.pct + "%"; }
    const a = analysis;
    if (a) { hud.gbisval.textContent = a.rating; hud.gbisgrade.textContent = a.grade[0]; hud.gbisgrade.style.color = a.grade[1]; }
    statusEl.textContent = state.phase==="build" ? "Build" : state.phase==="attack" ? "Attack" : state.phase==="defense" ? "Defense" : state.phase;
    primaryBtn.querySelector(".gui-btn-label").textContent = state.phase==="build" ? "Attack (A)" : state.phase==="attack" ? "End (X)" : state.phase==="defense" ? "Skip" : state.phase==="final" ? ((state.lastResult?.kind==="attack" && state.lastResult?.cleared) ? "Next Mission" : "Next Round") : "Build";
    heatBtn.classList.toggle("on", !!state.heat);
    rangeBtn.classList.toggle("on", !!state.showRanges);
    padBtn.classList.toggle("on", !!padOn);
  }

  /* ---------------- panel ---------------- */
  function modeLabel(m) { return m==="hv"?"Home Village":m==="bb"?"Builder Base":"Clan Capital"; }
  function renderPanel() {
    const b = state.battle;
    const sig = [state.phase, curMode(), curLevel(), curDistrict(), state.gold|0, state.elixir|0, armyTotal(state.army), sel||"", buildDef?.id||"", moveFrom||"", b?b.clock.toFixed(0):"", analysis?.rating||0, gbis.profile, state.mission||1, state.lastResult?.cleared?"1":"0"].join("|");
    if (sig===panelSig) return; panelSig=sig;
    if (state.phase==="build") return renderBuildPanel();
    if (state.phase==="attack" || state.phase==="defense") return renderBattlePanel();
    return renderInfoPanel();
  }
  function renderBuildPanel() {
    const mode=curMode(), lvl=curLevel(), dist=curDistrict();
    const defs = shopDefs();
    const byCat = {}; for (const d of defs) { (byCat[d.cat] ||= []).push(d); }
    const selB = sel ? bs().find(x=>x.id===sel) : null;
    const selD = selB ? getDef(mode, selB.def) : null;
    const m = currentMission();
    const obj = m?.objective || { starsMin:1, pctMin:30 };
    const endlessTag = m?.endless ? ' <span class="cv-pill">ENDLESS</span>' : '';
    let h = `<div class="cv-panel-head"><b>${modeLabel(mode)}</b><span class="cv-pill">${LVLNAME[mode]} ${lvl}</span></div>`;
    h += `<div class="cv-sec">Mission ${m?.id || state.mission || 1}/100+${endlessTag}</div><div class="cv-ins"><b>${esc(m?.name||"Mission")}</b><br>Target: ${obj.starsMin}? & ${obj.pctMin}%<br>Enemy: ${modeLabel(m?.mode||mode)} ${LVLNAME[m?.mode||mode]||"TH"} ${m?.hall||lvl} ? ${esc(m?.arch||"ring")}</div>`;
    h += `<div class="cv-row cv-gap"><select class="cv-sel" data-act="mode">`;
    for (const m of ["hv","bb","cc"]) h += `<option value="${m}" ${m===mode?"selected":""}>${modeLabel(m)}</option>`;
    h += `</select><select class="cv-sel" data-act="level">`;
    for (let i=1;i<=LVLMAX[mode];i++) h += `<option value="${i}" ${i===lvl?"selected":""}>${LVLNAME[mode]} ${i}</option>`;
    h += `</select></div>`;
    if (mode==="cc") { h += `<select class="cv-sel" data-act="district">`; for (const d of DISTRICTS) h += `<option value="${d.id}" ${d.id===dist?"selected":""}>${d.name}</option>`; h += `</select>`; }
    h += `<div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="profile">${gbis.profile==="war"?"War":"Farm"}</button><button class="gui-btn gui-btn-small" data-act="undo">Undo</button><button class="gui-btn gui-btn-small" data-act="redo">Redo</button></div>`;
    // shop
    h += `<div class="cv-sec">Build Catalog</div><div class="cv-shop">`;
    for (const cat of ["def","res","army","trap","spec"]) {
      const arr = byCat[cat]; if (!arr?.length) continue;
      h += `<div class="cv-cat"><span class="cv-cat-dot" style="background:${CATS[cat].color}"></span>${CATS[cat].label}</div><div class="cv-shop-grid">`;
      for (const d of arr) {
        const n = countOf(bs(), d.id), mx = maxAt(d, lvl, dist);
        const on = buildDef?.id===d.id;
        h += `<button class="cv-shop-btn${on?" on":""}" data-act="pick" data-def="${d.id}" title="${d.name} ${d.w}x${d.h}"><span class="cv-shop-name">${d.name}</span><span class="cv-shop-meta">${n}/${mx}</span></button>`;
      }
      h += `</div>`;
    }
    h += `</div>`;
    // inspector
    h += `<div class="cv-sec">Inspector</div>`;
    if (selB && selD) {
      const cost = upCost(selD, selB.lvl||1);
      h += `<div class="cv-ins"><b>${selD.name}</b> <span class="cv-pill">Lv ${selB.lvl||1}</span><div class="cv-dim">${selD.w}x${selD.h} · ${CATS[selD.cat]?.label||selD.cat}</div>`;
      h += `<div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="up" data-id="${selB.id}">Up ${cost.gold}g/${cost.elixir}e</button><button class="gui-btn gui-btn-small" data-act="move" data-id="${selB.id}">Move</button><button class="gui-btn gui-btn-small danger" data-act="del" data-id="${selB.id}">Del</button></div></div>`;
    } else {
      h += `<div class="cv-muted">Pilih bangunan di board atau dari katalog untuk place.</div>`;
    }
    // training
    h += `<div class="cv-sec">Army</div><div class="cv-train">`;
    for (const k of KINDS) { const t=TROOPS[k]; h += `<button class="gui-btn gui-btn-small" data-act="train" data-troop="${k}">${t.label} ${state.army[k]} (+${t.cost}e)</button>`; }
    h += `</div><div class="cv-muted">Cap ${armyTotal(state.army)}/${armyCap()}</div>`;
    panelEl.innerHTML = h;
  }
  function renderBattlePanel() {
    const b = state.battle; if (!b) return;
    const isAtk = state.phase==="attack";
    let h = `<div class="cv-panel-head"><b>${isAtk?"Raid":"Defense"}</b><span class="cv-pill">${b.pct}% · ${b.stars}★</span></div>`;
    h += `<div class="cv-muted">Time ${Math.max(0,Math.ceil(b.time))}s · Troops on field ${b.troops.length}</div>`;
    if (isAtk) {
      h += `<div class="cv-sec">Deploy</div><div class="cv-train">`;
      for (const k of KINDS) { const on=selTroop===k; h += `<button class="gui-btn gui-btn-small${on?" on":""}" data-act="troop" data-troop="${k}">${TROOPS[k].label} ${b.army[k]}</button>`; }
      h += `<button class="gui-btn gui-btn-small${selTroop==="hero"?" on":""}" data-act="troop" data-troop="hero">Hero ${b.army.hero||0}</button>`;
      h += `</div><div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="deployall">Deploy All (D)</button><button class="gui-btn gui-btn-small" data-act="rage">Rage (F)</button></div>`;
      h += `<div class="cv-muted">Klik ring luar untuk deploy. 1-4 pilih troop.</div>`;
    } else {
      h += `<div class="cv-muted">AI menyerang base kamu. Bertahan agar TH/hall tidak hancur.</div>`;
    }
    h += `<div class="cv-sec">GBIS</div><div class="cv-muted">Rating ${analysis?.rating??"-"} (${analysis?.grade?.[0]||"-"}) · Confidence ${battleConfidence(gbis.battles, curKey())}% ${battleStatus(gbis.battles, curKey())}</div>`;
    panelEl.innerHTML = h;
  }
  function renderInfoPanel() {
    const r = state.lastResult;
    let h = `<div class="cv-panel-head"><b>${state.phase.toUpperCase()}</b></div>`;
    if (r) {
      if (r.kind==="attack") h += `<div class="cv-ins">Destruction ${r.pct}% · ${r.stars}★<br>Loot +${r.loot.gold}g / +${r.loot.elixir}e</div>`;
      if (r.kind==="defense") h += `<div class="cv-ins">${r.survived?"Survived":"Fallen"} · Enemy ${r.pct}% ${r.stars}★${r.bonus?`<br>Bonus +${r.bonus}g/+${r.bonus}e`:""}</div>`;
    }
    if (state.phase==="gameover") h += `<div class="cv-ins">Hall hancur. Campaign berakhir di round ${state.round}. Tekan Restart.</div>`;
    if (state.phase==="victory") h += `<div class="cv-ins">Goal tercapai: TH ${thLvl()}/${LVLMAX.hv}, BH ${bhLvl()}/${LVLMAX.bb}, CH ${chLvl()}/${LVLMAX.cc}.</div>`;
    h += `<div class="cv-sec">GBIS Confidence</div><div class="cv-muted">${battleConfidence(gbis.battles, curKey())}% · ${battleStatus(gbis.battles, curKey())} · ${gbis.battles.filter(b=>b.key===curKey()).length} battles</div>`;
    panelEl.innerHTML = h;
  }
  /* ---------------- GBIS overlay ---------------- */
  function renderGbis() {
    if (!gbisEl || gbisEl.hidden) return;
    const a = analysis || analyze(bs(), curMode(), curLevel(), curDistrict(), weightsFor());
    const tabs = [["analysis","Analysis"],["generate","Generate"],["optimize","Optimize"],["templates","Templates"],["battles","Battles"],["data","Data"]];
    let h = `<div class="cv-gbis-tabs">`;
    for (const [id,lab] of tabs) h += `<button class="gui-btn gui-btn-small${gbisTab===id?" on":""}" data-act="gbistab" data-tab="${id}">${lab}</button>`;
    h += `</div><div class="cv-gbis-body">`;
    if (gbisTab==="analysis") {
      h += `<div class="cv-gbis-score"><span class="cv-big">${a.rating}</span><span class="cv-grade" style="color:${a.grade[1]}">${a.grade[0]}</span><span class="cv-muted">${modeLabel(curMode())} ${LVLNAME[curMode()]} ${curLevel()}</span></div>`;
      h += `<div class="cv-metrics">`; for (const m of METRICS) { const v=a.scores[m.k]||0; h += `<div class="cv-metric"><span>${m.label}</span><div class="cv-bar"><i style="width:${v}%;background:${m.color}"></i></div><b>${v}</b></div>`; } h += `</div>`;
      h += `<div class="cv-sec">Rekomendasi</div><ul class="cv-list">`; for (const r of (a.recs||[]).slice(0,5)) h += `<li>${esc(r)}</li>`; h += `</ul>`;
      h += `<div class="cv-sec">Matrix</div><div class="cv-matrix">`; for (const m of (a.matrix||[])) h += `<span class="cv-pill">${m.name}: ${m.val} ${m.label}</span>`; h += `</div>`;
    } else if (gbisTab==="generate") {
      h += `<div class="cv-sec">Generate Layout</div>`;
      h += `<div class="cv-row cv-gap"><select class="cv-sel" data-el="genarch">`; for (const ar of ARCH) h += `<option value="${ar.id}">${ar.name}</option>`; h += `<option value="mix">Mix</option></select>`;
      h += `<input class="cv-sel" data-el="genseed" placeholder="Seed (opsional)" value="cv-${Date.now().toString(36)}"/></div>`;
      h += `<div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="gen">Generate</button><button class="gui-btn gui-btn-small" data-act="genapply">Apply to Current</button></div>`;
      h += `<div class="cv-muted" data-el="genstatus">Generate layout GBIS untuk mode/level aktif.</div>`;
    } else if (gbisTab==="optimize") {
      h += `<div class="cv-sec">Optimizer</div><div class="cv-muted">Hill-climb layout aktif. Fokus: overall/ground/air/blind/paths/resource.</div>`;
      h += `<div class="cv-row cv-gap"><select class="cv-sel" data-el="optfocus"><option value="overall">Overall</option>${METRICS.map(m=>`<option value="${m.k}">${m.label}</option>`).join("")}</select>`;
      h += `<select class="cv-sel" data-el="optsteps"><option value="60">60 steps</option><option value="120" selected>120 steps</option><option value="240">240 steps</option></select></div>`;
      h += `<div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="optstart">Start Optimize</button><button class="gui-btn gui-btn-small" data-act="optcancel">Cancel</button></div>`;
      h += `<div class="cv-muted" data-el="optstatus">${optRun?"Running...":"Idle"}</div>`;
    } else if (gbisTab==="templates") {
      const key = curKey();
      const conf = battleConfidence(gbis.battles, key), st = battleStatus(gbis.battles, key);
      h += `<div class="cv-sec">Template / Confidence</div>`;
      h += `<div class="cv-ins">Key <b>${esc(key)}</b><br>Confidence <b>${conf}%</b> · <span class="cv-pill">${st}</span><br>Battles: ${gbis.battles.filter(b=>b.key===key).length}</div>`;
      h += `<div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="tplsave">Save Template</button><button class="gui-btn gui-btn-small" data-act="tplload">Load Template</button></div>`;
      h += `<div class="cv-muted">Template disimpan per mode-level-district. Confidence dihitung dari battle campaign otomatis.</div>`;
    } else if (gbisTab==="battles") {
      const key = curKey();
      const logs = gbis.battles.filter(b=>b.key===key).slice(0,20);
      h += `<div class="cv-sec">Battle Log (${gbis.battles.filter(b=>b.key===key).length})</div>`;
      if (!logs.length) h += `<div class="cv-muted">Belum ada battle campaign untuk layout ini.</div>`;
      else { h += `<div class="cv-log">`; for (const b of logs) h += `<div class="cv-log-row"><span class="cv-pill ${b.defenseWin?"on":""}">${b.defenseWin?"DEF WIN":"DEF LOSS"}</span><span>${b.dest}% · ${b.stars}★</span><span class="cv-muted">${esc(b.date)} ${esc(b.attacker||"")}</span></div>`; h += `</div>`; }
    } else if (gbisTab==="data") {
      h += `<div class="cv-sec">Weights (${curWkey()})</div><div class="cv-weights">`;
      const w = weightsFor();
      for (const m of METRICS) h += `<label class="cv-wrow"><span>${m.label}</span><input type="range" min="0" max="50" value="${w[m.k]||0}" data-act="weight" data-k="${m.k}"/><b data-wv="${m.k}">${w[m.k]||0}</b></label>`;
      h += `</div><div class="cv-row cv-gap"><button class="gui-btn gui-btn-small" data-act="wreset">Reset Weights</button><button class="gui-btn gui-btn-small" data-act="backup">Backup JSON</button></div>`;
      h += `<div class="cv-row cv-gap"><label class="gui-btn gui-btn-small" style="cursor:pointer">Import<input type="file" accept=".json,application/json" data-act="import" hidden></label><button class="gui-btn gui-btn-small" data-act="selftest">Self Test</button></div>`;
      h += `<div class="cv-muted" data-el="datastatus">Backup berisi campaign state + GBIS state.</div>`;
    }
    h += `</div>`;
    gbisBody.innerHTML = h;
  }
  const esc = (s) => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  /* ---------------- GBIS actions state ---------------- */
  let optRun = null, genPreview = null;

  function openGbis(tab) { gbisTab = tab || gbisTab; gbisEl.hidden = false; renderGbis(); }
  function closeGbis() { gbisEl.hidden = true; }
  function openHelp() { helpEl.hidden = false; helpOpen = true; }
  function closeHelp() { helpEl.hidden = true; helpOpen = false; }
  function openCheat() { cheatsEl.hidden = false; cheatOpen = true; syncCheats(); }
  function closeCheat() { cheatsEl.hidden = true; cheatOpen = false; }
  function togglePause() { if (state.phase==="gameover"||state.phase==="victory") return; paused=!paused; pauseEl.hidden=!paused; if(paused) pauseTimers(); else resumeTimers(); }
  function syncCheats() {
    cheatsEl.querySelectorAll('[data-cheat]').forEach(el => {
      const v = el.dataset.cheat;
      if (v==="god"||v==="onehit"||v==="freeze") { el.classList.toggle("on", !!flags[v]); const em=el.querySelector("em"); if(em) em.textContent = flags[v]?"ON":"OFF"; }
    });
  }

  function doAction(act, el) {
    if (act==="primary") return primaryAction();
    if (act==="gbis") { if (gbisEl.hidden) openGbis(gbisTab); else closeGbis(); return; }
    if (act==="heat") { state.heat = (state.heat+1)%3; note(state.heat===0?"Heatmap off":state.heat===1?"Heatmap ground":"Heatmap air"); drawHeat(); updateHud(); return; }
    if (act==="ranges") { state.showRanges=!state.showRanges; drawRanges(); updateHud(); return; }
    if (act==="pad") { padOn=!padOn; const padEl=wrap.querySelector("[data-gui-pad]"); if(padEl){padEl.hidden=!padOn; padEl.style.display=padOn?"":"none";} updateHud(); return; }
    if (act==="gbis-close" || act==="close-gbis") { closeGbis(); return; }
    if (act==="help-close" || act==="close-help") { closeHelp(); return; }
    if (act==="cheat-close" || act==="close-cheat") { closeCheat(); return; }
    if (act==="resume") { if (paused) togglePause(); return; }
    if (act==="gbistab") { gbisTab = el.dataset.tab; renderGbis(); return; }
    if (act==="mode") { if (el.tagName==="SELECT") { setMode(el.value); } return; }
    if (act==="level") { if (el.tagName==="SELECT") { setLevel(+el.value); } return; }
    if (act==="district") { if (el.tagName==="SELECT") { setDistrict(el.value); } return; }
    if (act==="profile") { gbis.profile = gbis.profile==="war"?"farm":"war"; saveGbisState(gbis); refreshAnalysis(true); panelSig=""; renderPanel(); return; }
    if (act==="pick") { const d=getDef(curMode(), el.dataset.def); if(d){ buildDef=d; sel=null; moveFrom=null; note(`Place ${d.name} (${d.w}x${d.h})`); cellsSig=""; drawCells(); drawMarks(); } return; }
    if (act==="up") { upgradeBuilding(el.dataset.id); return; }
    if (act==="move") { moveFrom = el.dataset.id; buildDef=null; note("Pilih sel tujuan move"); cellsSig=""; drawCells(); drawMarks(); return; }
    if (act==="del") { deleteBuilding(el.dataset.id); return; }
    if (act==="train") { trainTroop(el.dataset.troop); return; }
    if (act==="troop") { selTroop = el.dataset.troop; panelSig=""; renderPanel(); return; }
    if (act==="deployall") { if (state.battle && state.phase==="attack") { deployAll(state.battle); } return; }
    if (act==="rage") { if (state.battle && state.phase==="attack" && !state.battle.rageUsed) { const h=heroOf(state.battle); if(h){ state.battle.rage=state.battle.clock+6; state.battle.rageUsed=true; addFx(state.battle,{type:"rage",x:h.x,y:h.y,ttl:.8}); note("Rage!"); } } return; }
    if (act==="undo") { undo(); return; }
    if (act==="redo") { redo(); return; }
    if (act==="gen") { doGenerate(); return; }
    if (act==="genapply") { if (genPreview) { snap(); L().buildings = genPreview.map(b=>({...b})); genPreview=null; refreshAnalysis(true); panelSig=""; cellsSig=""; drawCells(); drawMarks(); renderPanel(); saveState(); note("Generated layout applied"); const gs=gbisBody?.querySelector('[data-el="genstatus"]'); if(gs) gs.textContent="Applied."; } return; }
    if (act==="optstart") { doOptimize(); return; }
    if (act==="optcancel") { if (optRun) { optRun.cancel(); optRun=null; } return; }
    if (act==="tplsave") { gbis.templates[curKey()] = { buildings: deepCopy(bs()), savedAt: Date.now() }; saveGbisState(gbis); note("Template saved"); renderGbis(); return; }
    if (act==="tplload") { const t=gbis.templates[curKey()]; if(t?.buildings){ snap(); L().buildings = deepCopy(t.buildings); refreshAnalysis(true); panelSig=""; cellsSig=""; drawCells(); renderPanel(); saveState(); note("Template loaded"); } else note("No template for this key"); return; }
    if (act==="wreset") { gbis.weights[curWkey()] = { ...DEFAULT_WEIGHTS[curWkey()] }; saveGbisState(gbis); refreshAnalysis(true); renderGbis(); return; }
    if (act==="backup") { doBackup(); return; }
    if (act==="selftest") { doSelfTest(); return; }
  }

  function primaryAction() {
    if (state.phase==="build") startAttack();
    else if (state.phase==="attack") { if (state.battle && !state.battle.done) finishBattle(state.battle); settleAttack(); }
    else if (state.phase==="defense") { if (state.battle && !state.battle.done) { state.battle.time=0; } }
    else if (state.phase==="final") toBuild();
    else if (state.phase==="gameover" || state.phase==="victory") restart();
    panelSig=""; cellsSig=""; boardMode="";
  }
  function setMode(m) { if (!GRID[m]) return; state.mode=m; sel=null; buildDef=null; moveFrom=null; genPreview=null; syncBoardDims(); panelSig=""; cellsSig=""; boardMode=""; refreshAnalysis(true); renderPanel(); }
  function setLevel(l) { l=clamp(+l||1,1,LVLMAX[curMode()]); state.levels[curMode()]=l; sel=null; buildDef=null; moveFrom=null; panelSig=""; cellsSig=""; refreshAnalysis(true); renderPanel(); saveState(); }
  function setDistrict(d) { if (curMode()!=="cc") return; state.district=d; sel=null; buildDef=null; moveFrom=null; panelSig=""; cellsSig=""; refreshAnalysis(true); renderPanel(); saveState(); }
  function restart() { state=freshState(); gbis=loadGbisState(); seedStarter(); sel=null; buildDef=null; moveFrom=null; genPreview=null; hist.past.length=0; hist.future.length=0; cheated=false; flags.god=flags.onehit=flags.freeze=false; syncBoardDims(); panelSig=""; cellsSig=""; boardMode=""; clearBoard(); refreshAnalysis(true); renderAll(); saveState(); note("Restarted (campaign reset to Mission 1)"); }
  function clearSel() { sel=null; buildDef=null; moveFrom=null; panelSig=""; cellsSig=""; drawCells(); drawMarks(); renderPanel(); }

  function placeBuilding(d, x, y) {
    const chk = canPlaceDef(d,x,y);
    if (!chk.ok) { note(chk.reason==="limit"?"Limit reached":chk.reason==="resource"?"Not enough resources":"Blocked"); return; }
    snap();
    const cost = buildCost(d);
    state.gold -= cost.gold; state.elixir -= cost.elixir;
    bs().push({ id:uid(), def:d.id, x, y, w:d.w, h:d.h, rot:0, lvl:1 });
    panelSig=""; cellsSig=""; refreshAnalysis(); renderPanel(); saveState();
  }
  function selectBuildingAt(x,y) {
    const b = bs().find(bb => x>=bb.x && x<bb.x+bb.w && y>=bb.y && y<bb.y+bb.h);
    sel = b ? b.id : null; panelSig=""; drawMarks(); renderPanel();
  }
  function upgradeBuilding(id) {
    const b = bs().find(x=>x.id===id); if(!b) return;
    const d = getDef(curMode(), b.def); if(!d) return;
    const cost = upCost(d, b.lvl||1);
    if (state.gold<cost.gold || state.elixir<cost.elixir) { note("Not enough resources"); return; }
    snap(); state.gold-=cost.gold; state.elixir-=cost.elixir; b.lvl=(b.lvl||1)+1;
    panelSig=""; refreshAnalysis(); renderPanel(); saveState(); note(`${d.name} upgraded to Lv ${b.lvl}`);
  }
  function deleteBuilding(id) {
    const i = bs().findIndex(x=>x.id===id); if(i<0) return;
    const b = bs()[i]; const d=getDef(curMode(),b.def);
    if (isHall(b)) { note("Hall cannot be deleted"); return; }
    snap(); bs().splice(i,1); if(sel===id) sel=null; if(moveFrom===id) moveFrom=null;
    panelSig=""; cellsSig=""; refreshAnalysis(); renderPanel(); saveState(); note(`${d?.name||"Building"} deleted`);
  }
  function moveBuilding(id, x, y) {
    const b = bs().find(x=>x.id===id); if(!b) return;
    const others = bs().filter(x=>x.id!==id);
    if (collides(others,x,y,b.w,b.h,W,H,null,curMode())) { note("Cannot move there"); return; }
    snap(); b.x=x; b.y=y; moveFrom=null; sel=b.id; panelSig=""; cellsSig=""; refreshAnalysis(); renderPanel(); saveState();
  }
  function trainTroop(k) {
    const t=TROOPS[k]; if(!t) return;
    if (armyTotal(state.army)>=armyCap()) { note("Army cap reached"); return; }
    if (state.elixir < t.cost) { note("Not enough elixir"); return; }
    snap(); state.elixir -= t.cost; state.army[k]=(state.army[k]||0)+1; panelSig=""; renderPanel(); saveState(); updateHud();
  }

  function doGenerate() {
    const arch = gbisBody?.querySelector('[data-el="genarch"]')?.value || "ring";
    const seed = gbisBody?.querySelector('[data-el="genseed"]')?.value || ("cv-"+Date.now());
    genPreview = generateLayout(curMode(), curLevel(), curDistrict(), arch, seed);
    const sc = scoreLayout(genPreview, curMode(), curLevel(), curDistrict(), weightsFor());
    const gs = gbisBody?.querySelector('[data-el="genstatus"]');
    if (gs) gs.textContent = `Preview: rating ${sc.rating} (${sc.grade[0]}). Click Apply to use.`;
    note(`Generated ${arch} rating ${sc.rating}`);
  }
  function doOptimize() {
    if (optRun) return;
    const focus = gbisBody?.querySelector('[data-el="optfocus"]')?.value || "overall";
    const steps = +gbisBody?.querySelector('[data-el="optsteps"]')?.value || 120;
    const os = gbisBody?.querySelector('[data-el="optstatus"]');
    if (os) os.textContent = "Running...";
    optRun = optimizeLayout({ buildings: deepCopy(bs()), mode: curMode(), level: curLevel(), district: curDistrict(), weights: weightsFor(), focus, seed: "cvopt", steps, onStep: ({step,steps,score}) => { const el=gbisBody?.querySelector('[data-el="optstatus"]'); if(el) el.textContent=`${step}/${steps} · score ${score}`; } });
    optRun.promise.then((res) => {
      optRun = null;
      if (res.reason === "cancelled") { const el=gbisBody?.querySelector('[data-el="optstatus"]'); if(el) el.textContent="Cancelled"; return; }
      snap(); L().buildings = res.buildings; refreshAnalysis(true); panelSig=""; cellsSig=""; drawCells(); renderPanel(); saveState();
      const el=gbisBody?.querySelector('[data-el="optstatus"]'); if(el) el.textContent=`Done: ${res.startScore} -> ${res.rating} (+${res.rating-res.startScore})`;
      note(`Optimized ${res.startScore} -> ${res.rating}`);
      renderGbis();
    });
  }
  function doBackup() {
    const payload = { v:1, exportedAt: new Date().toISOString(), campaign: state, gbis };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type:"application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `clash-village-backup-${Date.now()}.json`; a.click(); URL.revokeObjectURL(a.href);
    note("Backup downloaded");
  }
  function doSelfTest() {
    const tests = [];
    const t = (name, fn) => { try { fn(); tests.push([name,true]); } catch(e){ tests.push([name,false,e.message]); } };
    t("catalog hv", ()=>{ if(Object.keys(DEF.hv).length<20) throw new Error("small"); });
    t("catalog bb", ()=>{ if(Object.keys(DEF.bb).length<10) throw new Error("small"); });
    t("catalog cc", ()=>{ if(Object.keys(DEF.cc).length<10) throw new Error("small"); });
    t("generate hv", ()=>{ const l=generateLayout("hv",6,"peak","ring","test"); if(!l.length) throw new Error("empty"); });
    t("analyze", ()=>{ const a=analyze(generateLayout("hv",6,"peak","comp","t2"),"hv",6,"peak",DEFAULT_WEIGHTS.hvWar); if(typeof a.rating!=="number") throw new Error("bad"); });
    t("confidence", ()=>{ const c=battleConfidence([{key:"k",result:"win",dest:30},{key:"k",result:"win",dest:20},{key:"k",result:"win",dest:10}],"k"); if(c<70) throw new Error(String(c)); });
    const ok = tests.filter(x=>x[1]).length;
    const ds = gbisBody?.querySelector('[data-el="datastatus"]');
    if (ds) ds.textContent = `Self test: ${ok}/${tests.length} passed. ${tests.filter(x=>!x[1]).map(x=>x[0]).join(", ")}`;
    note(`Self test ${ok}/${tests.length}`);
  }
  /* ---------------- input ---------------- */
  function gridFromEvent(e) {
    const rect = board.getBoundingClientRect();
    const sx = (VIEW_W / rect.width), sy = (VIEW_H / rect.height);
    const x = Math.floor((e.clientX - rect.left) * sx - MARGIN) / CELL;
    const y = Math.floor((e.clientY - rect.top) * sy - MARGIN) / CELL;
    return { x: Math.floor(x), y: Math.floor(y) };
  }
  function handleBoardClick(e) {
    if (paused) return;
    const {x,y} = gridFromEvent(e);
    if (x<0||y<0||x>=W||y>=H) return;
    cursor.x = clamp(x,0,W-1); cursor.y = clamp(y,0,H-1);
    if (state.phase==="build") {
      if (buildDef) placeBuilding(buildDef, cursor.x, cursor.y);
      else if (moveFrom) moveBuilding(moveFrom, cursor.x, cursor.y);
      else selectBuildingAt(cursor.x, cursor.y);
      drawCells(); drawMarks(); return;
    }
    if (state.phase==="attack" && state.battle && !state.battle.done) {
      const ok = deploy(state.battle, selTroop==="hero"?"hero":selTroop, cursor.x, cursor.y);
      if (ok) { cellsSig=""; drawCells(); } else note("Deploy gagal (harus di ring luar / kosong / kuota).");
    }
  }
  board.addEventListener("click", handleBoardClick);
  board.addEventListener("contextmenu", (e)=>{ e.preventDefault(); clearSel(); });

  // click delegation
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (btn) {
      e.preventDefault();
      doAction(btn.dataset.act, btn);
      panelSig=""; renderPanel(); drawMarks(); if (!gbisEl.hidden) renderGbis(); updateHud(); return;
    }
    const uia = e.target.closest("[data-ui-action]");
    if (uia) {
      e.preventDefault();
      const act = uia.dataset.uiAction;
      if (act==="pause"||act==="pause-toggle") togglePause();
      else if (act==="restart") restart();
      else if (act==="exit") onExit?.();
      else if (act==="help") openHelp();
      else if (act==="cheats") openCheat();
      else doAction(act, uia);
      panelSig=""; renderPanel(); if (!gbisEl.hidden) renderGbis(); updateHud();
    }
  });
  // cheat toggles
  root.addEventListener("click", (e) => {
    const ct = e.target.closest("[data-cheat]");
    if (!ct) return;
    const v = ct.dataset.cheat;
    if (v==="god"||v==="onehit"||v==="freeze") { flags[v]=!flags[v]; cheated=cheated||flags[v]; syncCheats(); note(`${v} ${flags[v]?"on":"off"}`); }
    if (v==="res") { state.gold=resCap(); state.elixir=resCap(); cheated=true; panelSig=""; renderPanel(); updateHud(); note("Max resources"); }
    if (v==="maxv") { state.gold=resCap(); state.elixir=resCap(); state.army={barb:20,arch:20,giant:10}; cheated=true; panelSig=""; renderPanel(); updateHud(); note("Max village/army"); }
    if (v==="army") { const cap=armyCap(); let c=cap; state.army={barb:Math.floor(c*0.5),arch:Math.floor(c*0.35),giant:Math.ceil(c*0.15)}; cheated=true; panelSig=""; renderPanel(); updateHud(); note("Full army"); }
    if (v==="hall") { const mode=curMode(); const hid=hallIdForMode(mode,curDistrict()); const list=bs(); const b=list.find(x=>x.def===hid); if(b){ snap(); b.lvl=Math.min((b.lvl||1)+1,20); refreshAnalysis(true); panelSig=""; renderPanel(); } note("Hall +1"); }
    if (v==="win") { if (state.battle && !state.battle.done){ state.battle.buildings.forEach(d=>{ if(!d.dead) killB(state.battle,d); }); finishBattle(state.battle); } note("Battle forced win"); }
    if (v==="close") closeCheat();
  });
  // weights input
  root.addEventListener("input", (e) => {
    const w = e.target.closest('[data-act="weight"]');
    if (!w) return;
    const k = w.dataset.k, v=+w.value;
    const wk = curWkey();
    gbis.weights[wk][k] = v;
    const label = gbisBody?.querySelector(`[data-wv="${k}"]`); if (label) label.textContent = v;
    refreshAnalysis();
    saveGbisState(gbis);
  });
  // import file / selects
  root.addEventListener("change", (e) => {
    const selEl = e.target.closest('select[data-act]');
    if (selEl) { doAction(selEl.dataset.act, selEl); panelSig=""; renderPanel(); if(!gbisEl.hidden) renderGbis(); updateHud(); return; }
    const inp = e.target.closest('[data-act="import"]'); if (!inp?.files?.[0]) return;
    const f = inp.files[0]; const reader = new FileReader();
    reader.onload = () => { try { const p=JSON.parse(String(reader.result)); if (p.gbis) gbis = { ...defaultGbisState(), ...p.gbis }; if (p.campaign) state = { ...freshState(), ...p.campaign }; syncBoardDims(); refreshAnalysis(true); panelSig=""; cellsSig=""; saveState(); saveGbisState(gbis); renderAll(); note("Imported"); } catch(err){ note("Import failed"); } };
    reader.readAsText(f); inp.value="";
  });
  // keyboard
  const onKey = (e) => {
    if (e.target?.closest?.("input,textarea,select")) return;
    const k = e.key.toLowerCase();
    if (k==="h") { e.preventDefault(); helpEl.hidden ? openHelp() : closeHelp(); return; }
    if (k==="c" && !e.ctrlKey) { e.preventDefault(); cheatOpen ? closeCheat() : openCheat(); return; }
    if (k==="p") { e.preventDefault(); togglePause(); return; }
    if (k==="r" && !e.ctrlKey) { e.preventDefault(); restart(); return; }
    if (k==="b") { e.preventDefault(); doAction("gbis"); updateHud(); return; }
    if (k==="g") { e.preventDefault(); doAction("heat"); return; }
    if (k==="t" && state.phase==="build") { e.preventDefault(); doAction("ranges"); return; }
    if (k==="z" && e.ctrlKey) { e.preventDefault(); undo(); renderAll(); return; }
    if (k==="y" && e.ctrlKey) { e.preventDefault(); redo(); renderAll(); return; }
    if (k==="escape") { if (!gbisEl.hidden) { closeGbis(); return; } if (!helpEl.hidden) { closeHelp(); return; } if (cheatOpen) { closeCheat(); return; } if (paused) { togglePause(); return; } clearSel(); return; }
    if (state.phase==="build") {
      if (["arrowup","arrowdown","arrowleft","arrowright","w","a","s","d"].includes(k)) {
        e.preventDefault();
        const dx = (k==="arrowleft"||k==="a")?-1:(k==="arrowright"||k==="d")?1:0;
        const dy = (k==="arrowup"||k==="w")?-1:(k==="arrowdown"||k==="s")?1:0;
        cursor.x = clamp(cursor.x+dx,0,W-1); cursor.y = clamp(cursor.y+dy,0,H-1); drawMarks();
      }
      if (k==="enter"||k===" ") { e.preventDefault(); if (buildDef) placeBuilding(buildDef,cursor.x,cursor.y); else if (moveFrom) moveBuilding(moveFrom,cursor.x,cursor.y); else selectBuildingAt(cursor.x,cursor.y); drawCells(); drawMarks(); }
      if (k==="a") { e.preventDefault(); primaryAction(); panelSig=""; renderAll(); }
    } else if (state.phase==="attack") {
      if (k>="1"&&k<="4") { selTroop=["barb","arch","giant","hero"][+k-1]; panelSig=""; renderPanel(); }
      if (k==="d") { e.preventDefault(); if (state.battle) deployAll(state.battle); }
      if (k==="f") { e.preventDefault(); doAction("rage"); }
      if (k==="x") { e.preventDefault(); primaryAction(); panelSig=""; renderAll(); }
      if (["arrowup","arrowdown","arrowleft","arrowright"].includes(k)) { e.preventDefault(); const dx=k==="arrowleft"?-1:k==="arrowright"?1:0; const dy=k==="arrowup"?-1:k==="arrowdown"?1:0; cursor.x=clamp(cursor.x+dx,0,W-1); cursor.y=clamp(cursor.y+dy,0,H-1); drawMarks(); }
      if (k==="enter"||k===" ") { e.preventDefault(); if(state.battle) deploy(state.battle, selTroop, cursor.x, cursor.y); }
    } else if (state.phase==="defense") {
      if (k==="x") { e.preventDefault(); primaryAction(); }
    } else if (state.phase==="final" || state.phase==="gameover" || state.phase==="victory") {
      if (k==="enter"||k===" "||k==="a") { e.preventDefault(); primaryAction(); panelSig=""; renderAll(); }
    }
  };
  window.addEventListener("keydown", onKey);

  // pad
  root.addEventListener("click", (e) => {
    const vk = e.target.closest("[data-vk]"); if(!vk) return;
    const dir = vk.dataset.vk;
    if (dir==="up"||dir==="down"||dir==="left"||dir==="right") {
      const dx=dir==="left"?-1:dir==="right"?1:0, dy=dir==="up"?-1:dir==="down"?1:0;
      cursor.x=clamp(cursor.x+dx,0,W-1); cursor.y=clamp(cursor.y+dy,0,H-1); drawMarks();
      if (state.phase==="attack" && state.battle && !state.battle.done) { /* cursor only */ }
    } else if (dir==="ok") {
      if (state.phase==="build") { if (buildDef) placeBuilding(buildDef,cursor.x,cursor.y); else if (moveFrom) moveBuilding(moveFrom,cursor.x,cursor.y); else selectBuildingAt(cursor.x,cursor.y); drawCells(); drawMarks(); renderPanel(); }
      else if (state.phase==="attack" && state.battle) { deploy(state.battle, selTroop, cursor.x, cursor.y); }
      else primaryAction();
    } else if (dir==="cancel") { clearSel(); }
  });

  /* ---------------- render / loop ---------------- */
  function renderAll() {
    syncBoardDims();
    drawCells(); drawHeat(); drawRanges(); drawMarks();
    if (state.battle) { syncBuildings(state.battle.buildings, true); syncTroops(state.battle); syncFx(state.battle); }
    else { syncBuildings(bs(), false); for (const n of tNodes.values()) n.remove(); tNodes.clear(); gFx.innerHTML=""; fNodes.clear(); }
    renderPanel(); updateHud();
    renderOverlays();
  }
  function renderOverlays() {
    ovEl.hidden = !["final","gameover","victory"].includes(state.phase);
    if (!ovEl.hidden) {
      const r = state.lastResult;
      ovHead.textContent = state.phase==="gameover" ? "Game Over" : state.phase==="victory" ? "Victory" : r?.kind==="attack" ? "Raid Result" : "Defense Result";
      let body = "";
      if (r?.kind==="attack") body = `<div class="cv-ovstat"><b>${r.pct}%</b> destroyed · ${r.stars}★</div><div class="cv-ovstat">Loot +${r.loot.gold}g / +${r.loot.elixir}e</div>`;
      else if (r?.kind==="defense") body = `<div class="cv-ovstat">${r.survived?"Base bertahan":"Hall hancur"}</div><div class="cv-ovstat">Enemy ${r.pct}% · ${r.stars}★</div>`;
      if (state.phase==="gameover") body += `<div class="cv-ovstat">Round ${state.round}. TH ${thLvl()} BH ${bhLvl()} CH ${chLvl()}</div>`;
      if (state.phase==="victory") body += `<div class="cv-ovstat">Semua hall goal tercapai!</div>`;
      const conf = battleConfidence(gbis.battles, curKey());
      body += `<div class="cv-ovstat cv-muted">GBIS ${analysis?.rating??"-"} (${analysis?.grade?.[0]||"-"}) · Confidence ${conf}% ${battleStatus(gbis.battles,curKey())}</div>`;
      ovCard.innerHTML = body;
      ovFoot.innerHTML = `<button class="gui-btn gui-primary" type="button" data-act="primary">${state.phase==="final"?"Next Round":"Restart"}</button>`;
    }
  }

  let last = 0, raf = 0;
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!last) { last = ts; return; }
    const dt = Math.min(0.05, (ts-last)/1000); last = ts;
    if (paused) return;
    const b = state.battle;
    if (b && !b.done && (state.phase==="attack"||state.phase==="defense")) {
      tickBattle(b, dt);
      syncBuildings(b.buildings, true); syncTroops(b); syncFx(b);
      updateHud();
      if (b.done) {
        if (state.phase==="attack") settleAttack();
        else if (state.phase==="defense") settleDefense();
        panelSig=""; cellsSig=""; boardMode=""; renderAll(); saveState();
      }
    }
  }

  /* ---------------- init ---------------- */
  loadState();
  syncBoardDims();
  refreshAnalysis(true);
  // restore pad visibility
  const padEl=wrap.querySelector("[data-gui-pad]"); if(padEl){padEl.hidden=!padOn; padEl.style.display=padOn?"":"none";}
  // close overlays initial
  gbisEl.hidden = true; cheatsEl.hidden = true; pauseEl.hidden = true; helpEl.hidden = !helpOpen;
  renderAll();
  raf = requestAnimationFrame(frame);

  return () => { removeGameStyle(((typeof META!=="undefined"&&META.id)||"clash-village")); cancelAnimationFrame(raf); clearTimeout(anTimer); for (const t of fxTimers) clearT(t); for (const rec of liveTimers.values()) clearTimeout(rec.id); window.removeEventListener("keydown", onKey); };
}









