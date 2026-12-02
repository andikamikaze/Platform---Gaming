/* =============================================================== */
/* clash-village-gbis.js — GBIS engine/data for Clash Village        */
/* Pure logic: catalog, analysis, generator, optimizer, confidence.  */
/* No DOM. Imported by clash-village.js.                             */
/* =============================================================== */

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const deepCopy = (o) => JSON.parse(JSON.stringify(o));
export const uid = () => "b" + Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36);
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const u = (from, per, max) => (l) => (l < from ? 0 : Math.min(max, Math.floor((l - from) / per) + 1));

export const CATS = {
  def: { label: "Defense", color: "#ff6b4a" },
  res: { label: "Resource", color: "#ffc93c" },
  army: { label: "Army", color: "#4aa3ff" },
  trap: { label: "Trap", color: "#e05ce0" },
  wall: { label: "Wall", color: "#9aa3b2" },
  spec: { label: "Special", color: "#3ed6b5" },
};
const D = (id, name, cat, th, w, h, icon, max, x = {}) => ({ id, name, cat, th, w, h, icon, max, ...x });

const HV = [
  D("townhall","Town Hall","spec",1,4,4,"hall",()=>1,{core:1}),
  D("clan_castle","Clan Castle","spec",3,3,3,"flag",(l)=>(l>=3?1:0),{core:1}),
  D("bob_hut","B.O.B's Hut","spec",9,2,2,"gear",(l)=>l>=9?1:0),
  D("herohall","Hero Hall","spec",17,3,3,"hall",(l)=>(l>=17?1:0),{flag:1}),
  D("cannon","Cannon","def",1,3,3,"turret",u(1,2,7),{range:5.5,hits:"g",dps:2}),
  D("archer","Archer Tower","def",2,3,3,"tower",u(2,2,8),{range:6.5,hits:"a",dps:2}),
  D("mortar","Mortar","def",3,3,3,"mortar",u(3,3,5),{range:7,hits:"g",dps:2.4}),
  D("airdef","Air Defense","def",4,3,3,"rocket",u(4,2,6),{range:8,hits:"A",dps:3}),
  D("wizard","Wizard Tower","def",5,3,3,"flame",u(5,2,6),{range:5.5,hits:"b",dps:2.6}),
  D("sweeper","Air Sweeper","def",6,2,2,"wind",u(6,4,2),{range:7,hits:"A",dps:1}),
  D("tesla","Hidden Tesla","def",7,2,2,"bolt",u(7,2,5),{range:5,hits:"b",dps:2.4}),
  D("bombtower","Bomb Tower","def",8,3,3,"bomb",u(8,3,3),{range:5,hits:"g",dps:2.6}),
  D("xbow","X-Bow","def",9,3,3,"cross",(l)=>(l>=9?Math.min(5,l-7):0),{range:9,hits:"b",dps:3.4}),
  D("inferno","Inferno Tower","def",10,2,2,"flame",(l)=>(l>=10?Math.min(4,l-8):0),{range:7,hits:"b",dps:3.6}),
  D("eagle","Eagle Artillery","def",11,4,4,"wings",(l)=>(l>=11?1:0),{range:12,hits:"b",dps:4.5}),
  D("scatter","Scattershot","def",13,3,3,"dots",(l)=>(l>=13?Math.min(3,l-11):0),{range:8,hits:"b",dps:4}),
  D("buildhut","Builder's Hut","def",14,2,2,"hammer",u(14,1,5),{range:5,hits:"b",dps:1.6}),
  D("spelltower","Spell Tower","def",15,2,2,"flask",(l)=>(l>=15?Math.min(3,l-13):0),{range:6,hits:"b",dps:2.8}),
  D("monolith","Monolith","def",15,3,3,"mono",(l)=>(l>=15?1:0),{range:8,hits:"b",dps:4.6}),
  D("multiarcher","Multi-Archer Tower","def",16,3,3,"tower",(l)=>(l>=16?Math.min(3,l-14):0),{range:7,hits:"b",dps:3.4,flag:1}),
  D("ricochet","Ricochet Cannon","def",16,3,3,"turret",(l)=>(l>=16?Math.min(3,l-14):0),{range:6,hits:"g",dps:3.4,flag:1}),
  D("multigear","Multi-Gear Tower","def",17,3,3,"gear",(l)=>(l>=17?1:0),{range:7,hits:"b",dps:4,flag:1}),
  D("goldmine","Gold Mine","res",1,3,3,"pick",u(1,2,7),{res:1}),
  D("collector","Elixir Collector","res",1,3,3,"flask",u(1,2,7),{res:1}),
  D("drill","Dark Elixir Drill","res",7,3,3,"drop",u(7,2,3),{res:1}),
  D("goldstorage","Gold Storage","res",1,3,3,"coin",(l)=>Math.min(4,1+Math.floor((l-1)/3)),{res:2,core:1}),
  D("elixirstorage","Elixir Storage","res",1,3,3,"flask",(l)=>Math.min(4,1+Math.floor((l-1)/3)),{res:2,core:1}),
  D("darkstorage","Dark Elixir Storage","res",7,2,2,"drop",(l)=>(l>=7?1:0),{res:2,core:1}),
  D("camp","Army Camp","army",1,4,4,"tent",(l)=>Math.min(4,1+Math.floor(l/3))),
  D("barracks","Barracks","army",1,3,3,"sword",u(1,4,4)),
  D("lab","Laboratory","army",3,3,3,"flask",(l)=>l>=3?1:0),
  D("spellfactory","Spell Factory","army",5,3,3,"flask",(l)=>l>=5?1:0),
  D("darkbarracks","Dark Barracks","army",7,3,3,"sword",u(7,3,2)),
  D("darkspell","Dark Spell Factory","army",8,3,3,"flask",(l)=>l>=8?1:0),
  D("workshop","Workshop","army",12,4,4,"gear",(l)=>l>=12?1:0),
  D("pethouse","Pet House","army",14,3,3,"star",(l)=>l>=14?1:0),
  D("blacksmith","Blacksmith","army",16,3,3,"hammer",(l)=>(l>=16?1:0),{flag:1}),
  D("king","Barbarian King Altar","army",7,3,3,"star",(l)=>(l>=7?1:0),{core:1}),
  D("queen","Archer Queen Altar","army",9,3,3,"star",(l)=>(l>=9?1:0),{core:1}),
  D("warden","Grand Warden Altar","army",11,3,3,"star",(l)=>(l>=11?1:0),{core:1}),
  D("champion","Royal Champion Altar","army",13,3,3,"star",(l)=>(l>=13?1:0),{core:1}),
  D("bomb","Bomb","trap",3,1,1,"bomb",u(3,1,8),{hits:"g"}),
  D("spring","Spring Trap","trap",4,1,1,"spring",u(4,1,8),{hits:"g"}),
  D("airbomb","Air Bomb","trap",5,1,1,"bomb",u(5,1,6),{hits:"A"}),
  D("giantbomb","Giant Bomb","trap",6,1,1,"bomb",u(6,2,6),{hits:"g"}),
  D("airmine","Seeking Air Mine","trap",7,1,1,"rocket",u(7,1,6),{hits:"A"}),
  D("skeltrap","Skeleton Trap","trap",8,1,1,"skull",u(8,2,4),{hits:"g"}),
  D("tornado","Tornado Trap","trap",11,1,1,"wind",(l)=>(l>=11?1:0),{hits:"b"}),
  D("wall","Wall","wall",2,1,1,"wall",(l)=>l>=2?Math.min(325,25*l):0),
];
const BB = [
  D("builderhall","Builder Hall","spec",1,4,4,"hall",()=>1,{core:1}),
  D("otto","O.T.T.O's Outpost","spec",6,3,3,"gear",(l)=>(l>=6?1:0),{core:1,stage2:1}),
  D("clocktower","Clock Tower","spec",4,3,3,"clock",(l)=>l>=4?1:0),
  D("cannon","Cannon","def",1,3,3,"turret",u(1,2,4),{range:5,hits:"g",dps:2}),
  D("doublecannon","Double Cannon","def",2,3,2,"turret",u(2,2,4),{range:4.5,hits:"g",dps:3}),
  D("archer","Archer Tower","def",2,3,3,"tower",u(2,2,4),{range:6,hits:"a",dps:2}),
  D("firecrackers","Firecrackers","def",3,2,2,"rocket",u(3,2,4),{range:7,hits:"A",dps:2.6}),
  D("crusher","Crusher","def",3,3,3,"gear",u(3,2,3),{range:3,hits:"g",dps:3.4}),
  D("guardpost","Guard Post","def",4,2,2,"flag",u(4,3,2),{range:5,hits:"b",dps:1.8}),
  D("airbombs","Air Bombs","def",4,2,2,"bomb",u(4,2,3),{range:6,hits:"A",dps:2.6}),
  D("multimortar","Multi Mortar","def",5,3,3,"mortar",u(5,2,2),{range:8,hits:"g",dps:3.2}),
  D("roaster","Roaster","def",6,3,3,"flame",u(6,2,2),{range:6,hits:"b",dps:3.2}),
  D("giantcannon","Giant Cannon","def",7,3,3,"turret",u(7,2,2),{range:7,hits:"g",dps:3.6}),
  D("megatelsa","Mega Tesla","def",8,3,3,"bolt",u(8,2,2),{range:7,hits:"b",dps:3.8}),
  D("lavalauncher","Lava Launcher","def",9,3,3,"mortar",u(9,2,2),{range:9,hits:"g",dps:4}),
  D("reinforcement","Reinforcement Camp","army",4,3,3,"tent",u(4,3,2)),
  D("camp","Army Camp","army",1,4,4,"tent",u(1,2,4)),
  D("barracks","Builder Barracks","army",1,3,3,"sword",u(1,3,2)),
  D("battlemachine","Battle Machine","army",5,3,3,"gear",(l)=>(l>=5?1:0),{core:1}),
  D("battlecopter","Battle Copter","army",8,3,3,"wind",(l)=>(l>=8?1:0),{core:1}),
  D("gemmine","Gem Mine","res",3,3,3,"gem",(l)=>(l>=3?1:0),{res:1}),
  D("goldmine","Gold Mine","res",1,3,3,"pick",u(1,3,3),{res:1}),
  D("collector","Elixir Collector","res",1,3,3,"flask",u(1,3,3),{res:1}),
  D("goldstorage","Gold Storage","res",2,3,3,"coin",(l)=>(l>=2?1:0),{res:2,core:1}),
  D("elixirstorage","Elixir Storage","res",2,3,3,"flask",(l)=>(l>=2?1:0),{res:2,core:1}),
  D("pushtrap","Push Trap","trap",3,1,1,"spring",u(3,1,6),{hits:"g"}),
  D("spring","Spring Trap","trap",4,1,1,"spring",u(4,1,6),{hits:"g"}),
  D("mine","Mine","trap",3,1,1,"bomb",u(3,1,6),{hits:"g"}),
  D("megamine","Mega Mine","trap",5,1,1,"bomb",u(5,2,4),{hits:"g"}),
  D("wall","Wall","wall",2,1,1,"wall",(l)=>l>=2?Math.min(200,20*l):0),
];

export const DISTRICTS = [
  { id:"peak", name:"Capital Peak", ch:1 },
  { id:"barb", name:"Barbarian Camp", ch:2 },
  { id:"wiz", name:"Wizard Valley", ch:3 },
  { id:"balloon", name:"Balloon Lagoon", ch:4 },
  { id:"builder", name:"Builder's Workshop", ch:5 },
  { id:"dragon", name:"Dragon Cliffs", ch:6 },
  { id:"golem", name:"Golem Quarry", ch:7 },
  { id:"skel", name:"Skeleton Park", ch:8 },
  { id:"goblin", name:"Goblin Mines", ch:9 },
];

const CC = [
  D("capitalhall","Capital Hall","spec",1,4,4,"hall",(l,d)=>(d==="peak"?1:0),{core:1}),
  D("districthall","District Hall","spec",1,3,3,"hall",(l,d)=>(d!=="peak"?1:0),{core:1}),
  D("forge","Forge","spec",2,2,2,"hammer",(l,d)=>d==="peak"&&l>=2?1:0),
  D("cannon","Cannon","def",1,3,3,"turret",u(1,1,4),{range:5,hits:"g",dps:2}),
  D("spearhut","Spear Goblin Hut","def",2,3,3,"tent",u(2,2,3),{range:5,hits:"b",dps:2}),
  D("airdef","Air Defense","def",3,3,3,"rocket",u(3,2,3),{range:8,hits:"A",dps:3}),
  D("superwizard","Super Wizard Tower","def",4,3,3,"flame",u(4,2,3),{range:6,hits:"b",dps:3}),
  D("blastbow","Blast Bow","def",5,3,3,"cross",u(5,2,2),{range:7,hits:"b",dps:3.6}),
  D("rocketartillery","Rocket Artillery","def",6,3,3,"rocket",u(6,3,2),{range:9,hits:"g",dps:3.8}),
  D("cgoldstorage","Capital Gold Storage","res",2,3,3,"coin",u(2,2,2),{res:2,core:1}),
  D("sneakyarcher","Sneaky Archer Barracks","army",2,3,3,"sword",(l,d)=>(d==="barb"?1:0)),
  D("supergiant","Super Giant Barracks","army",5,3,3,"sword",(l,d)=>(d==="builder"?1:0)),
  D("rocketballoon","Rocket Balloon Lagoon","army",4,3,3,"balloon",(l,d)=>(d==="balloon"?1:0)),
  D("superdragon","Super Dragon Sanctum","army",6,3,3,"flame",(l,d)=>(d==="dragon"?1:0),{flag:1}),
  D("mountaingolem","Mountain Golem Quarry","army",7,3,3,"mono",(l,d)=>(d==="golem"?1:0),{flag:1}),
  D("skelbarrel","Skeleton Barrel Yard","army",8,3,3,"skull",(l,d)=>(d==="skel"?1:0),{flag:1}),
  D("hogglider","Hog Glider Post","army",9,3,3,"wind",(l,d)=>(d==="goblin"?1:0),{flag:1}),
  D("mine","Mine","trap",2,1,1,"bomb",u(2,1,6),{hits:"g"}),
  D("megamine","Mega Mine","trap",3,1,1,"bomb",u(3,2,4),{hits:"g"}),
  D("wall","Wall","wall",1,1,1,"wall",(l)=>Math.min(150,15*l)),
];

export const DEF = { hv: {}, bb: {}, cc: {} };
for (const [m, arr] of [["hv", HV], ["bb", BB], ["cc", CC]]) for (const d of arr) { d.mode = m; DEF[m][d.id] = d; }

export const ARCH = [
  { id:"ring", name:"Ring Konsentris" },
  { id:"comp", name:"Kompartemen" },
  { id:"island", name:"Pulau Inti" },
  { id:"funnel", name:"Anti-Funnel" },
  { id:"hybrid", name:"Hybrid Lab" },
];
export const METRICS = [
  { k:"ground", label:"Ground coverage", color:"#ff6b4a" },
  { k:"air", label:"Air coverage", color:"#38bdf8" },
  { k:"blind", label:"Blind spots", color:"#c840ff" },
  { k:"paths", label:"Attack paths", color:"#ffb020" },
  { k:"resource", label:"Resource risk", color:"#3ddc84" },
];
export const DEFAULT_WEIGHTS = {
  hvWar:  { ground:25, air:25, blind:20, paths:20, resource:10 },
  hvFarm: { ground:20, air:15, blind:15, paths:15, resource:35 },
  bb:     { ground:25, air:20, blind:20, paths:20, resource:15 },
  cc:     { ground:25, air:20, blind:20, paths:20, resource:15 },
};
export const GRADE = (v) => v>=88?["S","#ffd66b"]:v>=76?["A","#3ddc84"]:v>=62?["B","#38bdf8"]:v>=48?["C","#ffb020"]:["D","#ff4d5e"];
export const GRID = { hv:{w:44,h:44}, bb:{w:48,h:24}, cc:{w:28,h:28} };
export const LVLMAX = { hv:17, bb:10, cc:10 };
export const LVLNAME = { hv:"TH", bb:"BH", cc:"CH" };
export const modeKeyOf = (mode, prof) => mode === "hv" ? (prof === "farm" ? "hvFarm" : "hvWar") : mode;
export const STORE_KEY = "cv_gbis_v1";

/* ---------------- layout ops ---------------- */
export function collides(list, x, y, w, h, W, H, ignoreId = null, mode = "hv") {
  if (x < 0 || y < 0 || x + w > W || y + h > H) return true;
  if (mode === "bb" && x < 24 && x + w > 24) return true;
  for (const b of list) {
    if (ignoreId && b.id === ignoreId) continue;
    if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return true;
  }
  return false;
}
export function countOf(list, defId) { let n = 0; for (const b of list) if (b.def === defId) n++; return n; }
export function getDef(mode, id) { return DEF[mode]?.[id] || null; }
export function maxAt(d, level, district = "peak") { return d.max(level, district); }
export function findFree(list, W, H, w, h, tx, ty, mode, maxR = 14) {
  tx = clamp(Math.round(tx), 0, W - w); ty = clamp(Math.round(ty), 0, H - h);
  if (!collides(list, tx, ty, w, h, W, H, null, mode)) return { x: tx, y: ty };
  for (let r = 1; r <= maxR; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = clamp(tx + dx, 0, W - w), y = clamp(ty + dy, 0, H - h);
    if (!collides(list, x, y, w, h, W, H, null, mode)) return { x, y };
  }
  return null;
}
export function layoutKey(mode, level, district = "peak") { return mode === "cc" ? `cc-${level}-${district}` : `${mode}-${level}`; }
export function normalizeLayout(raw, mode, level, district = "peak") {
  const { w: W, h: H } = GRID[mode] || GRID.hv;
  const out = [];
  let skipped = 0;
  for (const it of (raw || [])) {
    const d = getDef(mode, it.def); if (!d) { skipped++; continue; }
    const rot = ((it.rot || 0) % 4 + 4) % 4;
    const w = rot % 2 ? d.h : d.w, h = rot % 2 ? d.w : d.h;
    const x = Math.round(+it.x || 0), y = Math.round(+it.y || 0);
    const lvl = clamp(Math.round(+it.lvl || 1), 1, 20);
    if (collides(out, x, y, w, h, W, H, null, mode)) { skipped++; continue; }
    if (countOf(out, d.id) >= maxAt(d, level, district)) { skipped++; continue; }
    out.push({ id: it.id || uid(), def: d.id, x, y, w, h, rot, lvl });
  }
  return { buildings: out, skipped };
}

/* ---------------- analysis ---------------- */
export function analyze(list, mode, level, district, weights) {
  const { w: W, h: H } = GRID[mode];
  const N = W * H;
  const ground = new Float32Array(N), air = new Float32Array(N);
  const nonWall = list.filter((b) => getDef(mode, b.def)?.cat !== "wall");
  const walls = list.filter((b) => getDef(mode, b.def)?.cat === "wall");
  const defs = [];
  let maxRef = 1;
  for (const b of list) {
    const d = getDef(mode, b.def); if (!d || !d.range) continue;
    const wgt = (d.dps || 2) * (1 + 0.05 * ((b.lvl || 1) - 1));
    defs.push({ b, d, wgt }); maxRef = Math.max(maxRef, wgt * 2.2);
  }
  for (const { b, d, wgt } of defs) {
    const r = d.range, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r * r) continue;
      const f = 1 - (0.35 * Math.sqrt(dx * dx + dy * dy)) / r;
      const i = y * W + x;
      if (d.hits === "g" || d.hits === "b") ground[i] += wgt * f;
      if (d.hits === "a" || d.hits === "b" || d.hits === "A") air[i] += wgt * f;
    }
  }
  let hx0 = W, hy0 = H, hx1 = -1, hy1 = -1;
  for (const b of nonWall) { hx0 = Math.min(hx0, b.x); hy0 = Math.min(hy0, b.y); hx1 = Math.max(hx1, b.x + b.w - 1); hy1 = Math.max(hy1, b.y + b.h - 1); }
  const counts = { def:0, res:0, army:0, trap:0, wall:walls.length, spec:0 };
  for (const b of list) { const c = getDef(mode, b.def)?.cat; if (c) counts[c]++; }
  if (hx1 < 0 || !defs.length) {
    return { ok:false, rating:0, grade:["–","#6f7da0"], scores:{ground:0,air:0,blind:0,paths:0,resource:0}, counts, ground, air, hull:null, maxRef, recs:["Tempatkan Town Hall dan defense untuk memulai analisis GBIS."], strengths:[], weaknesses:[], matrix:[], blind:{pct:0,clusters:0,worst:null}, detail:{} };
  }
  hx0 = Math.max(0, hx0 - 2); hy0 = Math.max(0, hy0 - 2); hx1 = Math.min(W - 1, hx1 + 2); hy1 = Math.min(H - 1, hy1 + 2);
  let core = 0, cg = 0, ca = 0;
  const blindMask = new Uint8Array(N);
  for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++) {
    const i = y * W + x; core++; if (ground[i] > 0) cg++; else blindMask[i] = 1; if (air[i] > 0) ca++;
  }
  const gPct = 100 * cg / core, aPct = 100 * ca / core, bPct = 100 * (core - cg) / core;
  const seen = new Uint8Array(N); let clusters = 0, worst = null, worstSize = 0;
  for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++) {
    const i = y * W + x; if (!blindMask[i] || seen[i]) continue; clusters++;
    let size = 0, sx = 0, sy = 0; const st = [i]; seen[i] = 1;
    while (st.length) { const c = st.pop(); const cx = c % W, cy = (c / W) | 0; size++; sx += cx; sy += cy;
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx=cx+dx, ny=cy+dy; if (nx<hx0||nx>hx1||ny<hy0||ny>hy1) continue; const ni=ny*W+nx; if (blindMask[ni] && !seen[ni]) { seen[ni]=1; st.push(ni); } }
    }
    if (size > worstSize) { worstSize = size; worst = { x: Math.round(sx/size), y: Math.round(sy/size), size }; }
  }
  let lanes = 0, open = 0; const depth = 6;
  const laneOk = (x,y,dx,dy) => { for (let s=0;s<depth;s++){ const nx=x+dx*s, ny=y+dy*s; if (nx<0||nx>=W||ny<0||ny>=H) return true; if (ground[ny*W+nx]>0) return false; } return true; };
  for (let y=1;y<H;y+=2){ lanes+=2; if (laneOk(0,y,1,0)) open++; if (laneOk(W-1,y,-1,0)) open++; }
  for (let x=1;x<W;x+=2){ lanes+=2; if (laneOk(x,0,0,1)) open++; if (laneOk(x,H-1,0,-1)) open++; }
  const openRatio = open / lanes;
  const resB = list.filter((b) => getDef(mode, b.def)?.res);
  let riskSum = 0, rw = 0; const risky = [];
  for (const b of resB) { const d = getDef(mode, b.def); const wgt = d.res || 1; const cov = Math.min(1, ground[(b.y|0)*W+(b.x|0)]/maxRef); const edge = Math.min(b.x,b.y,W-(b.x+b.w),H-(b.y+b.h)); const prox = 1-clamp(edge/(Math.min(W,H)/2),0,1); const risk = (1-cov)*(0.45+0.55*prox); riskSum += risk*wgt; rw += wgt; if (risk>0.55) risky.push({name:d.name,x:b.x,y:b.y}); }
  const risk = rw ? riskSum / rw : 0;
  const wallSet = new Set(walls.map((b)=>b.y*W+b.x)); const vis = new Uint8Array(N); let rooms = 0;
  for (let y=hy0;y<=hy1;y++) for (let x=hx0;x<=hx1;x++) { const i=y*W+x; if (vis[i]||wallSet.has(i)) continue; let size=0,touchEdge=false; const st=[i]; vis[i]=1;
    while(st.length){ const c=st.pop(); const cx=c%W, cy=(c/W)|0; size++; if (cx===hx0||cx===hx1||cy===hy0||cy===hy1) touchEdge=true; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=cx+dx,ny=cy+dy; if(nx<hx0||nx>hx1||ny<hy0||ny>hy1) continue; const ni=ny*W+nx; if(!vis[ni]&&!wallSet.has(ni)){vis[ni]=1; st.push(ni);} } }
    if (size>=6 && !touchEdge) rooms++; }
  const structure = Math.min(100, rooms*16 + Math.min(30, walls.length/4));
  const thB = list.find((b)=>["townhall","builderhall","capitalhall","districthall"].includes(b.def));
  let thSafety = 0; if (thB) { const cov = Math.min(1, ground[(thB.y|0)*W+(thB.x|0)]/maxRef); const edge = Math.min(thB.x,thB.y,W-(thB.x+thB.w),H-(thB.y+thB.h)); thSafety = 100*(0.6*cov + 0.4*clamp(edge/(Math.min(W,H)/2.4),0,1)); }
  const scores = { ground:Math.round(clamp(gPct,0,100)), air:Math.round(clamp(aPct,0,100)), blind:Math.round(clamp(100-bPct*1.5,0,100)), paths:Math.round(clamp(100-openRatio*130,0,100)), resource:Math.round(clamp(100-risk*115,0,100)) };
  let rating=0, wsum=0; for (const m of METRICS) { const w=weights?.[m.k]||0; rating+=scores[m.k]*w; wsum+=w; } rating = wsum?Math.round(rating/wsum):0;
  const grade = GRADE(rating);
  const sorted = METRICS.map((m)=>({...m,v:scores[m.k]})).sort((a,b)=>b.v-a.v);
  const S_TEXT = { ground:"Coverage darat merata — mayoritas inti terlindungi defense darat.", air:"Payung udara kuat — pertahanan udara saling tumpang tindih.", blind:"Hampir tidak ada kantong buta di area inti.", paths:"Jalur serang dari tepi cepat masuk zona tembak.", resource:"Resource berada dalam kompartemen terlindungi." };
  const W_TEXT = { ground:"Banyak area inti tanpa perlindungan defense darat.", air:"Coverage udara tipis — celah lebar untuk serangan udara.", blind:"Terdapat kantong buta yang bisa dimanfaatkan.", paths:"Terlalu banyak lane terbuka dari tepi map.", resource:"Storage/mine rentan — dekat tepi atau tanpa coverage." };
  const strengths = sorted.filter(s=>s.v>=62).slice(0,3).map(s=>S_TEXT[s.k]);
  const weaknesses = sorted.filter(s=>s.v<62).slice(-3).reverse().map(s=>W_TEXT[s.k]);
  const recs = [];
  if (scores.air < 58) recs.push("Tambah/geser pertahanan udara agar menutup inti dari semua arah.");
  if (worst && worst.size >= 4) recs.push(`Geser defense dekat ke (${worst.x}, ${worst.y}) — kantong buta terbesar (${worst.size} sel).`);
  if (scores.resource < 60 && risky.length) recs.push(`Pindahkan ${risky[0].name} di (${risky[0].x}, ${risky[0].y}) ke kompartemen dalam.`);
  if (scores.paths < 58) recs.push("Rapatkan dinding luar dan tambah trap di gerbang untuk mempersempit lane.");
  if (rooms < 2 && walls.length > 10) recs.push("Bentuk minimal 2-3 kompartemen tertutup.");
  if (thSafety < 55) recs.push("Perkuat zona Town Hall: coverage tinggi + jarak dari tepi.");
  if (!recs.length) recs.push("Layout solid. Uji variasi kecil via Optimizer dan validasi dengan battle nyata.");
  const matrix = [
    { name:"Ground rush", val:Math.round(0.5*scores.ground+0.3*scores.paths+0.2*structure) },
    { name:"Air raid", val:Math.round(0.6*scores.air+0.25*scores.paths+0.15*scores.blind) },
    { name:"Hybrid", val:Math.round(0.35*scores.ground+0.35*scores.air+0.3*scores.blind) },
    { name:"Queen charge", val:Math.round(0.4*scores.blind+0.3*structure+0.3*scores.resource) },
    { name:"Siege push", val:Math.round(0.4*scores.ground+0.3*structure+0.3*thSafety) },
  ];
  for (const m of matrix) m.label = m.val>=78?"Kuat":m.val>=60?"Baik":m.val>=42?"Sedang":"Rentan";
  return { ok:true, rating, grade, scores, counts, ground, air, hull:{x0:hx0,y0:hy0,x1:hx1,y1:hy1}, maxRef, strengths, weaknesses, recs, matrix, blind:{pct:Math.round(bPct),clusters,worst}, detail:{gPct:Math.round(gPct),aPct:Math.round(aPct),open,lanes,risk:Math.round(risk*100),rooms,thSafety:Math.round(thSafety)} };
}

/* ---------------- generator ---------------- */
export function planFor(mode, level, district) {
  const out = [];
  for (const d of Object.values(DEF[mode])) { const n = maxAt(d, level, district); if (n > 0) out.push({ d, n: Math.min(n, d.cat === "wall" ? 200 : n) }); }
  return out;
}
export function generateLayout(mode, level, district, arch, seed) {
  const rng = mulberry32(hashStr(String(seed)));
  const { w: W, h: H } = GRID[mode];
  const list = []; let idc = 0;
  const add = (d, x, y) => { list.push({ id: "g" + idc++ + "_" + ((rng()*1e6)|0).toString(36), def: d.id, x, y, w: d.w, h: d.h, rot:0, lvl:1 }); return true; };
  const tryAt = (d, tx, ty) => { const p = findFree(list, W, H, d.w, d.h, Math.round(tx), Math.round(ty), mode, 16); if (p) return add(d, p.x, p.y); return false; };
  const plan = planFor(mode, level, district);
  const groups = { hall:[], spec:[], core:[], def:[], army:[], res:[], trap:[], wall:[] };
  for (const { d, n } of plan) for (let i=0;i<n;i++) {
    if (["townhall","builderhall","capitalhall","districthall"].includes(d.id)) groups.hall.push(d);
    else if (d.cat === "wall") groups.wall.push(d);
    else if (d.cat === "trap") groups.trap.push(d);
    else if (d.cat === "def") groups.def.push(d);
    else if (d.core || d.cat === "spec") groups.core.push(d);
    else if (d.cat === "army") groups.army.push(d);
    else groups.res.push(d);
  }
  groups.def.sort((a,b)=>a.range-b.range);
  const centers = mode === "bb" ? (level >= 6 ? [{x:12,y:12},{x:36,y:12}] : [{x:12,y:12}]) : [{x:W/2,y:H/2}];
  const GA = 2.399963;
  const ringPos = (c,r,i,jit=1.5) => { const a=i*GA+rng()*jit*0.3; return { x:c.x+Math.cos(a)*r-1.5, y:c.y+Math.sin(a)*r-1.5 }; };
  const compRooms = (c) => { const s=mode==="cc"?7:9; const rooms=[]; for(let gy=-1;gy<=1;gy++) for(let gx=-1;gx<=1;gx++) rooms.push({x:c.x+gx*s,y:c.y+gy*s}); return rooms; };
  const quad = (c,i) => { const q=[[1,1],[-1,1],[1,-1],[-1,-1]][i%4]; const m=mode==="bb"?6:9; return {x:c.x+q[0]*m,y:c.y+q[1]*m}; };
  const place = (arr, targetFn) => { arr.forEach((d,i)=>{ const c=centers[i%centers.length]; const t=targetFn(c,i,Math.floor(i/centers.length)); tryAt(d,t.x,t.y); }); };
  groups.hall.forEach((d)=>{ const c = (mode==="bb" && d.stage2) ? centers[centers.length-1] : centers[0]; tryAt(d, c.x-d.w/2, c.y-d.h/2); });
  const archOf = arch === "mix" ? ARCH[(rng()*ARCH.length)|0].id : arch;
  const coreT = (c,i,li) => archOf==="funnel"?quad(c,li):archOf==="comp"?compRooms(c)[1+(li%8)]:ringPos(c,3.2,li,0.8);
  const defT = (c,i,li) => {
    switch(archOf){
      case "ring": return ringPos(c,5.5+Math.floor(li/5)*3.4,li);
      case "comp": { const rooms=compRooms(c); const r=rooms[li%rooms.length]; return {x:r.x-1.5+(rng()*3-1.5), y:r.y-1.5+(rng()*3-1.5)}; }
      case "island": return ringPos(c,8.5+Math.floor(li/7)*3,li);
      case "funnel": { const q=quad(c,li); return {x:q.x+(rng()*5-2.5), y:q.y+(rng()*5-2.5)}; }
      default: return li%2 ? ringPos(c,6+Math.floor(li/6)*3.2,li) : compRooms(c)[li%9];
    }
  };
  const resT = (c,i,li) => archOf==="funnel"?quad(c,li+2):ringPos(c, mode==="bb"?9:14+Math.floor(li/6)*3, li, 2.5);
  const armyT = (c,i,li) => { const corners=[[2,2],[W-6,2],[2,H-6],[W-6,H-6]]; const k=corners[li%4]; return {x:k[0]+(rng()*2-1), y:k[1]+(rng()*2-1)}; };
  place(groups.core, coreT); place(groups.def, defT); place(groups.res, resT); place(groups.army, armyT);
  const defB = list.filter((b)=>getDef(mode,b.def)?.range);
  groups.trap.forEach((d)=>{ if(!defB.length){ tryAt(d,rng()*(W-2),rng()*(H-2)); return; } const t=defB[(rng()*defB.length)|0]; tryAt(d,t.x+(rng()*6-3),t.y+(rng()*6-3)); });
  const wallD = getDef(mode,"wall"); const wallCells=[];
  const ringCells = (c,r,gm) => { for(let y=Math.max(0,(c.y-r)|0);y<=Math.min(H-1,(c.y+r)|0);y++) for(let x=Math.max(0,(c.x-r)|0);x<=Math.min(W-1,(c.x+r)|0);x++){ if(Math.max(Math.abs(x-c.x),Math.abs(y-c.y))!==r) continue; if((x+y)%gm<2) continue; wallCells.push([x,y]); } };
  const compCells = (c) => { const s=mode==="cc"?7:9; for(let k=-1;k<=2;k++){ const lx=Math.round(c.x+k*s-s/2), ly=Math.round(c.y+k*s-s/2); for(let y=Math.max(0,(c.y-1.5*s)|0);y<=Math.min(H-1,(c.y+1.5*s)|0);y++) if(y%9<7) wallCells.push([lx,y]); for(let x=Math.max(0,(c.x-1.5*s)|0);x<=Math.min(W-1,(c.x+1.5*s)|0);x++) if(x%9<7) wallCells.push([x,ly]); } };
  for (const c of centers) {
    switch(archOf){
      case "ring": ringCells(c,mode==="bb"?5:6,7); ringCells(c,mode==="bb"?9:11,9); break;
      case "comp": compCells(c); break;
      case "island": ringCells(c,mode==="bb"?5:7,9); ringCells(c,mode==="bb"?9:13,6); break;
      case "funnel": for(let q=0;q<4;q++){ const t=quad(c,q); ringCells({x:t.x+1,y:t.y+1},3,5); } break;
      default: compCells(c); ringCells(c,mode==="bb"?9:12,8);
    }
  }
  let wn=0; const wmax = groups.wall.length;
  for (const [x,y] of wallCells) { if (wn>=wmax) break; if (x<0||y<0||x>=W||y>=H) continue; if (!collides(list,x,y,1,1,W,H,null,mode)) { add(wallD,x,y); wn++; } }
  return list;
}
export function scoreLayout(list, mode, level, district, weights) {
  const a = analyze(list, mode, level, district, weights);
  return { rating: a.rating, grade: a.grade, scores: { ...a.scores }, analysis: a };
}

/* ---------------- optimizer ---------------- */
export function mutateOnce(list, mode, rng) {
  const { w: W, h: H } = GRID[mode];
  const movable = list.filter((b) => {
    const d = getDef(mode, b.def);
    return d && d.cat !== "wall" && !["townhall","builderhall","capitalhall","districthall"].includes(b.def);
  });
  if (movable.length < 2) return null;
  const b = movable[(rng()*movable.length)|0];
  const roll = rng();
  const copy = list.map((x)=>({...x}));
  const me = copy.find((x)=>x.id===b.id); if (!me) return null;
  if (roll < 0.6) {
    const p = findFree(copy.filter((x)=>x.id!==b.id), W, H, b.w, b.h, b.x+Math.round(rng()*12-6), b.y+Math.round(rng()*12-6), mode, 10);
    if (!p || (p.x===b.x && p.y===b.y)) return null; me.x=p.x; me.y=p.y;
  } else if (roll < 0.85) {
    const o = movable[(rng()*movable.length)|0]; if (o.id===b.id) return null;
    const other = copy.find((x)=>x.id===o.id); if (!other) return null;
    const ax=b.x, ay=b.y; me.x=other.x; me.y=other.y; other.x=ax; other.y=ay;
    for (const t of [me, other]) if (collides(copy.filter((x)=>x.id!==t.id), t.x,t.y,t.w,t.h,W,H,null,mode)) return null;
  } else {
    if (b.w===b.h) return null; const nw=b.h, nh=b.w;
    if (collides(copy.filter((x)=>x.id!==b.id), b.x,b.y,nw,nh,W,H,null,mode)) return null;
    me.w=nw; me.h=nh; me.rot=((b.rot||0)+1)%4;
  }
  return copy;
}
export function optimizeLayout({ buildings, mode, level, district = "peak", weights, focus = "overall", seed = "", steps = 90, onStep }) {
  const base = { ...(weights || DEFAULT_WEIGHTS[modeKeyOf(mode,"war")]) };
  const temp = { ...base };
  if (focus !== "overall" && temp[focus] != null) temp[focus] = base[focus] * 1.6;
  let cur = buildings.map((b)=>({...b}));
  let curScore = analyze(cur, mode, level, district, temp).rating;
  const startScore = curScore;
  const rng = mulberry32(hashStr(String(seed || "opt") + "-opt-" + Date.now()));
  let step = 0, accepted = 0; const run = { cancelled: false };
  const promise = new Promise((resolve) => {
    const finish = (reason) => {
      const final = scoreLayout(cur, mode, level, district, weights || DEFAULT_WEIGHTS[modeKeyOf(mode,"war")]);
      resolve({ buildings: cur, ...final, startScore, accepted, steps: step, reason });
    };
    const batch = () => {
      if (run.cancelled) { finish("cancelled"); return; }
      for (let k=0;k<6 && step<steps;k++,step++) {
        const next = mutateOnce(cur, mode, rng); if (!next) continue;
        const sc = analyze(next, mode, level, district, temp).rating;
        if (sc >= curScore) { cur = next; curScore = sc; accepted++; }
      }
      onStep?.({ step, steps, score: curScore, accepted });
      if (step >= steps) finish("done"); else setTimeout(batch, 0);
    };
    setTimeout(batch, 0);
  });
  return { cancel() { run.cancelled = true; }, promise };
}

/* ---------------- confidence / battle log ---------------- */
export function battleConfidence(battles, key) {
  const bt = battles.filter((b) => b.key === key);
  if (!bt.length) return 0;
  const wins = bt.filter((b) => b.result === "win" || b.defenseWin === true).length;
  const avgD = bt.reduce((s, b) => s + (Number(b.dest) || 0), 0) / bt.length;
  // For defense battles: higher destruction is bad for defender, so invert for confidence? 
  // We treat "win" as defense survived (good). avgD is attacker destruction.
  return clamp(Math.round(bt.length * 10 + (wins / bt.length) * 45 + (100 - avgD) * 0.35), 0, 100);
}
export function battleStatus(battles, key) {
  const n = battles.filter((b) => b.key === key).length;
  return n >= 3 && battleConfidence(battles, key) >= 70 ? "verified" : "predicted";
}
export function recordAutoBattle(state, { mode, level, district = "peak", arch = "campaign", result, stars, dest, attacker = "mixed", note = "", key: explicitKey }) {
  const key = explicitKey || layoutKey(mode, level, district);
  const entry = { id: uid(), key, mode, level, district, arch, date: new Date().toISOString().slice(0,10), result, defenseWin: result === "win", stars: clamp(Math.round(+stars||0),0,3), dest: clamp(Math.round(+dest||0),0,100), attacker, note: String(note||"").slice(0,140), source: "campaign" };
  state.battles.unshift(entry);
  if (state.battles.length > 200) state.battles.length = 200;
  return entry;
}

/* ---------------- storage ---------------- */
export function defaultGbisState() {
  return {
    v: 1,
    weights: deepCopy(DEFAULT_WEIGHTS),
    battles: [],
    templates: {},
    candidates: [],
    profile: "war",
  };
}
export function loadGbisState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultGbisState();
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object") return defaultGbisState();
    const s = defaultGbisState();
    if (p.weights && typeof p.weights === "object") s.weights = { ...s.weights, ...p.weights };
    if (Array.isArray(p.battles)) s.battles = p.battles.slice(0,200);
    if (p.templates && typeof p.templates === "object") s.templates = p.templates;
    if (Array.isArray(p.candidates)) s.candidates = p.candidates.slice(0,12);
    if (p.profile === "farm" || p.profile === "war") s.profile = p.profile;
    return s;
  } catch { return defaultGbisState(); }
}
export function saveGbisState(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch {} }

