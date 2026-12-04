/*
  Tangram — geometric silhouette puzzle (singleplayer).
  Arrange all pieces to fill the silhouette exactly. 60 levels, 4 packages.
  Controls: drag pieces, rotate 45° (R / button / double-tap), flip (F / button),
  undo (Ctrl+Z), reset, hint (3/level), H help, C cheats, P pause.
*/

import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "tangram",
  name: "Tangram",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Arrange geometric pieces to fill the silhouette. 100 handcrafted levels + endless from 101.",
  bg: ["#fde68a", "#f59e0b"],
  bestKey: "tangramBest",
};

const GAME_CSS = `
/* ---- tangram (.tg-) ---- */
.tg-board{position:relative;display:flex;flex-direction:column;min-height:0;padding:12px;border:1px solid var(--gui-line);border-radius:14px;background:var(--gui-surface-soft);overflow:hidden}
.tg.game-fill>.tg-board{flex:1 1 auto;min-height:0}
.tg-board:has(.gui-board-top){padding-top:72px}
.tg-board:has(.gui-ov:not([hidden])){min-height:min(72dvh,640px)}
.tg-wrap{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:12px;flex:1 1 auto;min-height:0;width:100%}
.tg-play{position:relative;min-height:320px;border-radius:14px;background:linear-gradient(180deg,#fffbeb,#fef3c7);border:1px solid rgba(245,158,11,.2);overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
:root[data-theme="dark"] .tg-play{background:linear-gradient(180deg,#1f2937,#111827);border-color:rgba(245,158,11,.15)}
.tg-play canvas{display:block;width:100%;height:100%}
.tg-side{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto}
.tg-card{background:rgba(255,255,255,.72);border:1px solid rgba(148,163,184,.22);border-radius:12px;padding:10px 12px}
:root[data-theme="dark"] .tg-card{background:rgba(15,23,42,.45);border-color:rgba(148,163,184,.18)}
.tg-card h4{margin:0 0 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--gui-muted)}
.tg-packs{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.tg-pack{border:1px solid rgba(148,163,184,.28);background:rgba(255,255,255,.7);color:var(--gui-ink);border-radius:10px;padding:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;text-align:left}
.tg-pack small{display:block;font-weight:600;color:var(--gui-muted);margin-top:2px;font-size:11px}
.tg-pack.is-on{border-color:rgba(245,158,11,.7);background:rgba(245,158,11,.14);color:#92400e}
:root[data-theme="dark"] .tg-pack{background:rgba(15,23,42,.4);border-color:rgba(148,163,184,.2);color:var(--gui-ink)}
:root[data-theme="dark"] .tg-pack.is-on{color:#fde68a;background:rgba(245,158,11,.18);border-color:rgba(245,158,11,.5)}
.tg-pack:disabled{opacity:.45;cursor:not-allowed}
.tg-levels{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.tg-lvl{height:34px;border-radius:8px;border:1px solid rgba(148,163,184,.28);background:rgba(255,255,255,.75);font:inherit;font-size:12px;font-weight:700;color:var(--gui-ink);cursor:pointer;padding:0}
.tg-lvl.is-solved{background:rgba(34,197,94,.14);border-color:rgba(34,197,94,.45);color:#166534}
.tg-lvl.is-cur{outline:2px solid rgba(245,158,11,.8);outline-offset:1px}
.tg-lvl.is-lock{opacity:.45;cursor:not-allowed}
:root[data-theme="dark"] .tg-lvl{background:rgba(15,23,42,.4);border-color:rgba(148,163,184,.2)}
:root[data-theme="dark"] .tg-lvl.is-solved{color:#86efac}
.tg-note{font-size:12px;line-height:1.5;color:var(--gui-muted);margin:0}
.tg-statrow{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--gui-muted);padding:3px 0}
.tg-statrow b{color:var(--gui-ink)}
.tg-sel{font-size:12px;color:var(--gui-muted);line-height:1.5;min-height:36px}
.tg-sel b{color:var(--gui-ink)}
@media (max-width:900px){.tg-wrap{grid-template-columns:1fr}.tg-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));overflow:visible}.tg-side .tg-card:last-child{grid-column:1/-1}.tg-play{min-height:340px}}
@media (max-width:640px){.tg-board:has(.gui-board-top){padding-top:96px}.tg-side{grid-template-columns:1fr}.tg-play{min-height:300px}}
`;

/* ===================== geometry ===================== */
const DEG45 = Math.PI / 4;
const SNAP_DIST = 30;
const RASTER = 360;
const HINT_MAX = 3;
const CAMPAIGN_MAX = 100;
const ENDLESS_START = 101;
const PROG_VERSION = 2;

function rotatePt([x, y], rad) { const c = Math.cos(rad), s = Math.sin(rad); return [x * c - y * s, x * s + y * c]; }
function normRot(r) { return ((r % 8) + 8) % 8; }
function transformPoly(poly, { x, y, rot, flip }) {
  const rad = normRot(rot) * DEG45;
  return poly.map((p) => { let q = [flip ? -p[0] : p[0], p[1]]; q = rotatePt(q, rad); return [q[0] + x, q[1] + y]; });
}
function centroid(poly) { let x = 0, y = 0; for (const p of poly) { x += p[0]; y += p[1]; } return [x / poly.length, y / poly.length]; }
function bbox(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
function polyArea(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]); return Math.abs(a / 2); }
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    const hit = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}
function polysOverlap(a, b) {
  const axes = [];
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) { const p1 = poly[i], p2 = poly[(i + 1) % poly.length]; axes.push([-(p2[1] - p1[1]), p2[0] - p1[0]]); }
  for (const [ax, ay] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
    for (const [x, y] of a) { const p = x * ax + y * ay; if (p < aMin) aMin = p; if (p > aMax) aMax = p; }
    for (const [x, y] of b) { const p = x * ax + y * ay; if (p < bMin) bMin = p; if (p > bMax) bMax = p; }
    if (aMax <= bMin + 0.7 || bMax <= aMin + 0.7) return false;
  }
  return true;
}
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function normalizePiece(poly) { const c = centroid(poly); return poly.map(([x, y]) => [+(x - c[0]).toFixed(4), +(y - c[1]).toFixed(4)]); }
function drawPoly(ctx, poly, fill, stroke, lw = 2) {
  if (!poly.length) return;
  ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = "round"; ctx.stroke(); }
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }

/* ===================== levels ===================== */
const PACKS = [
  { id: "easy", name: "Easy", desc: "Large pieces, clear edges.", rotStep: 2, unlockAfter: null },
  { id: "medium", name: "Medium", desc: "More pieces, 45° rotation.", rotStep: 1, unlockAfter: "easy" },
  { id: "hard", name: "Hard", desc: "Tricky fits, similar pieces.", rotStep: 1, unlockAfter: "medium" },
  { id: "veryhard", name: "Very Hard", desc: "Many pieces, flip required.", rotStep: 1, unlockAfter: "hard" },
  { id: "endless", name: "Endless", desc: "Procedural silhouettes from level 101+.", rotStep: 1, unlockAfter: "veryhard" },
];
const PACK_BY_ID = Object.fromEntries(PACKS.map((p) => [p.id, p]));

const COLORS = ["#ef4444","#f97316","#f59e0b","#84cc16","#22c55e","#14b8a6","#06b6d4","#3b82f6","#6366f1","#8b5cf6","#a855f7","#ec4899","#f43f5e","#10b981","#eab308","#0ea5e9"];

// Build deterministic levels by subdividing rectangles/shapes into polygons.
// Each level: { id, pack, name, pieces:[{shape, color, flippable, solution:{x,y,rot,flip}}], silhouette }
// shape and silhouette are in world coords centered around origin-ish; solution positions place shape into silhouette.
function makeLevel(pack, index, name, piecesDef) {
  // piecesDef: [{poly:[[x,y]...], color, flippable, sol:{x,y,rot,flip}}] where poly is in solution world coords
  const pieces = piecesDef.map((p, i) => {
    const solPoly = p.poly.map(([x, y]) => [x, y]);
    const c = centroid(solPoly);
    const shape = solPoly.map(([x, y]) => [+(x - c[0]).toFixed(4), +(y - c[1]).toFixed(4)]);
    return {
      id: i,
      shape,
      color: p.color || COLORS[i % COLORS.length],
      flippable: !!p.flippable,
      solution: { x: +c[0].toFixed(4), y: +c[1].toFixed(4), rot: normRot(p.rot || 0), flip: !!p.flip },
    };
  });
  // silhouette is union outline; for raster validation we keep all solution polys
  const solPolys = pieces.map((p) => transformPoly(p.shape, p.solution));
  const allPts = solPolys.flat();
  const bb = bbox(allPts);
  const cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
  // center everything
  for (const p of pieces) { p.solution.x = +(p.solution.x - cx).toFixed(4); p.solution.y = +(p.solution.y - cy).toFixed(4); }
  const centeredSol = pieces.map((p) => transformPoly(p.shape, p.solution));
  return { id: `${pack}-${index + 1}`, pack, index, name, pieces, solPolys: centeredSol, silhouetteBB: bbox(centeredSol.flat()) };
}

function makeLevelFromPolys(id, pack, index, name, polys, flippables = []) {
  const piecesDef = polys.map((poly, i) => ({ poly, color: COLORS[i % COLORS.length], flippable: flippables.includes(i) }));
  const lvl = makeLevel(pack, index, name, piecesDef);
  lvl.id = id;
  return lvl;
}

/* ---- endless generator (101+) ---- */
function lcg(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }

function generateEndlessLevel(levelNum) {
  const n = Math.max(ENDLESS_START, levelNum | 0);
  const seed = (n * 1103515245 + 12345) >>> 0;
  const rnd = lcg(seed);
  const difficulty = Math.min(1, (n - ENDLESS_START) / 120); // 0..1
  const W = 4 + Math.floor(difficulty * 2); // 4..6
  const H = 4 + Math.floor(difficulty * 2); // 4..6
  const targetPieces = Math.min(12, 6 + Math.floor(difficulty * 6) + (n % 3));
  const U = 44;

  // Guillotine split: list of rects {x,y,w,h}
  let rects = [{ x: 0, y: 0, w: W, h: H }];
  function canSplit(r, axis) { return axis === "h" ? r.h >= 2 : r.w >= 2; }
  let guard = 0;
  while (rects.length < targetPieces && guard++ < 500) {
    // pick largest splittable rect
    let bestIdx = -1, bestArea = -1;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const area = r.w * r.h;
      if (area > bestArea && (canSplit(r, "h") || canSplit(r, "v"))) { bestArea = area; bestIdx = i; }
    }
    if (bestIdx < 0) break;
    const r = rects.splice(bestIdx, 1)[0];
    const canH = canSplit(r, "h"), canV = canSplit(r, "v");
    let axis = canH && canV ? (r.h > r.w ? "h" : r.w > r.h ? "v" : (rnd() < 0.5 ? "h" : "v")) : (canH ? "h" : "v");
    if (axis === "h") {
      const cut = 1 + Math.floor(rnd() * (r.h - 1));
      rects.push({ x: r.x, y: r.y, w: r.w, h: cut });
      rects.push({ x: r.x, y: r.y + cut, w: r.w, h: r.h - cut });
    } else {
      const cut = 1 + Math.floor(rnd() * (r.w - 1));
      rects.push({ x: r.x, y: r.y, w: cut, h: r.h });
      rects.push({ x: r.x + cut, y: r.y, w: r.w - cut, h: r.h });
    }
  }

  // Optionally convert some rects to triangles by diagonal split (keeps coverage)
  const polys = [];
  for (const r of rects) {
    const x = r.x * U, y = r.y * U, w = r.w * U, h = r.h * U;
    const diagChance = 0.25 + difficulty * 0.2;
    const canDiag = r.w >= 1 && r.h >= 1 && (w >= 40 && h >= 40);
    if (canDiag && rnd() < diagChance) {
      if (rnd() < 0.5) { polys.push([[x,y],[x+w,y],[x+w,y+h]]); polys.push([[x,y],[x+w,y+h],[x,y+h]]); }
      else { polys.push([[x,y],[x+w,y],[x,y+h]]); polys.push([[x+w,y],[x+w,y+h],[x,y+h]]); }
    } else {
      polys.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
    }
  }

  // If diagonal splits made too many pieces or too few, regenerate as rect-only tiling (guaranteed valid).
  if (polys.length > 14 || polys.length < 4) {
    const rnd2 = lcg(seed ^ 0x9e3779b9);
    const rects2 = [{ x: 0, y: 0, w: W, h: H }];
    const target2 = Math.max(5, Math.min(10, targetPieces));
    let g2 = 0;
    while (rects2.length < target2 && g2++ < 500) {
      let bi = -1, ba = -1;
      for (let i = 0; i < rects2.length; i++) { const r = rects2[i]; const a = r.w * r.h; if (a > ba && (r.w >= 2 || r.h >= 2)) { ba = a; bi = i; } }
      if (bi < 0) break;
      const r = rects2.splice(bi, 1)[0];
      const canH2 = r.h >= 2, canV2 = r.w >= 2;
      const axis2 = canH2 && canV2 ? (r.h > r.w ? "h" : r.w > r.h ? "v" : (rnd2() < 0.5 ? "h" : "v")) : (canH2 ? "h" : "v");
      if (axis2 === "h") { const cut = 1 + Math.floor(rnd2() * (r.h - 1)); rects2.push({ x: r.x, y: r.y, w: r.w, h: cut }); rects2.push({ x: r.x, y: r.y + cut, w: r.w, h: r.h - cut }); }
      else { const cut = 1 + Math.floor(rnd2() * (r.w - 1)); rects2.push({ x: r.x, y: r.y, w: cut, h: r.h }); rects2.push({ x: r.x + cut, y: r.y, w: r.w - cut, h: r.h }); }
    }
    polys.length = 0;
    for (const r of rects2) { const x = r.x * U, y = r.y * U, w = r.w * U, h = r.h * U; polys.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]); }
  }

  // Mark some pieces flippable for variety (triangles benefit from flip)
  const flippables = [];
  for (let i = 0; i < polys.length; i++) {
    if (polys[i].length === 3 && rnd() < 0.45) flippables.push(i);
  }

  const name = `Endless ${n}`;
  const lvl = makeLevelFromPolys(`endless-${n}`, "endless", n - ENDLESS_START, name, polys, flippables);
  lvl.levelNum = n;
  return lvl;
}

const endlessCache = new Map();
function getEndlessLevel(n) {
  const key = Math.max(ENDLESS_START, n | 0);
  if (!endlessCache.has(key)) endlessCache.set(key, generateEndlessLevel(key));
  return endlessCache.get(key);
}

function rect(x, y, w, h) { return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]; }
function tri(x1,y1,x2,y2,x3,y3) { return [[x1,y1],[x2,y2],[x3,y3]]; }
function poly(...pts) { return pts.map(([x,y]) => [x,y]); }

// Deterministic level recipes. Each returns piecesDef for makeLevel.
function easyLevels() {
  const U = 60;
  return [
    { name: "Square", pieces: [
      { poly: tri(0,0,2*U,0,0,2*U), color: "#ef4444" },
      { poly: tri(2*U,0,2*U,2*U,0,2*U), color: "#3b82f6" },
      { poly: rect(-U,0,U,U), color: "#22c55e" },
    ]},
    { name: "House", pieces: [
      { poly: tri(0,0,2*U,0,U,-U), color: "#ef4444" },
      { poly: rect(0,0,2*U,2*U), color: "#f59e0b" },
      { poly: tri(0,0,0,2*U,-U,U), color: "#3b82f6" },
      { poly: tri(2*U,0,3*U,U,2*U,2*U), color: "#22c55e" },
    ]},
    { name: "Arrow", pieces: [
      { poly: tri(0,0,2*U,U,0,2*U), color: "#ef4444" },
      { poly: rect(2*U,0.5*U,2*U,U), color: "#3b82f6" },
      { poly: tri(4*U,0,5*U,U,4*U,2*U), color: "#22c55e" },
    ]},
    { name: "Boat", pieces: [
      { poly: tri(U,0,2*U,-1.5*U,2*U,0), color: "#ef4444" },
      { poly: rect(0,0,3*U,U), color: "#3b82f6" },
      { poly: tri(0,0,0,U,-U,U), color: "#f59e0b" },
      { poly: tri(3*U,0,4*U,U,3*U,U), color: "#22c55e" },
    ]},
    { name: "Fish", pieces: [
      { poly: tri(0,0,2*U,U,0,2*U), color: "#06b6d4" },
      { poly: rect(2*U,0.25*U,1.5*U,1.5*U), color: "#3b82f6" },
      { poly: tri(3.5*U,0.25*U,4.5*U,U,3.5*U,1.75*U), color: "#22c55e" },
      { poly: tri(-U,0.5*U,0,U,-U,1.5*U), color: "#f59e0b" },
    ]},
    { name: "Stairs", pieces: [
      { poly: rect(0,0,U,U), color: "#ef4444" },
      { poly: rect(U,0,U,2*U), color: "#3b82f6" },
      { poly: rect(2*U,0,U,3*U), color: "#22c55e" },
      { poly: tri(0,0,0,-U,U,0), color: "#f59e0b" },
    ]},
    { name: "Tree", pieces: [
      { poly: tri(U,0,2*U,-1.5*U,0,-1.5*U), color: "#22c55e" },
      { poly: tri(U,-1.5*U,2*U,-3*U,0,-3*U), color: "#16a34a" },
      { poly: rect(0.6*U,0,0.8*U,1.2*U), color: "#92400e" },
    ]},
    { name: "T Shape", pieces: [
      { poly: rect(0,0,3*U,U), color: "#3b82f6" },
      { poly: rect(U,U,U,2*U), color: "#ef4444" },
      { poly: tri(0,0,U,0,0,-U), color: "#22c55e" },
      { poly: tri(2*U,0,3*U,0,3*U,-U), color: "#f59e0b" },
    ]},
    { name: "Bridge", pieces: [
      { poly: rect(0,0,U,2*U), color: "#64748b" },
      { poly: rect(U,0,2*U,U), color: "#3b82f6" },
      { poly: rect(3*U,0,U,2*U), color: "#64748b" },
      { poly: tri(U,0,2*U,-U,3*U,0), color: "#ef4444" },
    ]},
    { name: "Rocket", pieces: [
      { poly: tri(U,0,2*U,0,1.5*U,-1.5*U), color: "#ef4444" },
      { poly: rect(U,0,U,2.5*U), color: "#3b82f6" },
      { poly: tri(0,2*U,U,1.5*U,U,2.5*U), color: "#f59e0b" },
      { poly: tri(2*U,1.5*U,3*U,2*U,2*U,2.5*U), color: "#f59e0b" },
    ]},
    { name: "Diamond", pieces: [
      { poly: tri(0,0,U,-U,2*U,0), color: "#8b5cf6" },
      { poly: tri(0,0,2*U,0,U,U), color: "#3b82f6" },
      { poly: tri(0,0,0,2*U,-U,U), color: "#ec4899" },
      { poly: tri(2*U,0,3*U,U,2*U,2*U), color: "#f59e0b" },
    ]},
    { name: "Cat", pieces: [
      { poly: rect(0,0,2*U,1.5*U), color: "#f59e0b" },
      { poly: tri(0,0,0.6*U,-0.8*U,0.6*U,0), color: "#ef4444" },
      { poly: tri(1.4*U,0,2*U,-0.8*U,2*U,0), color: "#ef4444" },
      { poly: tri(2*U,0.5*U,3*U,0,3*U,U), color: "#22c55e" },
    ]},
    { name: "Lightning", pieces: [
      { poly: [[0,0],[44,0],[44,132],[0,132]], color: COLORS[0%COLORS.length] },
      { poly: [[44,88],[132,88],[132,132],[44,132]], color: COLORS[1%COLORS.length] },
      { poly: [[44,0],[88,0],[88,88],[44,88]], color: COLORS[2%COLORS.length] },
      { poly: [[88,0],[132,0],[132,88],[88,88]], color: COLORS[3%COLORS.length] },
      { poly: [[0,132],[88,132],[88,176],[0,176]], color: COLORS[4%COLORS.length] },
      { poly: [[88,132],[132,132],[132,176],[88,176]], color: COLORS[5%COLORS.length] }
    ]},
    { name: "Cup", pieces: [
      { poly: [[0,176],[176,176],[176,220],[0,220]], color: COLORS[0%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88],[0,88]], color: COLORS[1%COLORS.length] },
      { poly: [[0,88],[88,88],[88,176],[0,176]], color: COLORS[2%COLORS.length] },
      { poly: [[88,88],[176,88],[176,176],[88,176]], color: COLORS[3%COLORS.length] },
      { poly: [[44,0],[132,0],[132,88],[44,88]], color: COLORS[4%COLORS.length] },
      { poly: [[132,0],[176,0],[176,88],[132,88]], color: COLORS[5%COLORS.length] }
    ]},
    { name: "Plane", pieces: [
      { poly: rect(U,0,U,3*U), color: "#3b82f6" },
      { poly: tri(0,U,U,U,U,2*U), color: "#ef4444" },
      { poly: tri(2*U,U,3*U,U,2*U,2*U), color: "#ef4444" },
      { poly: tri(U,0,2*U,0,1.5*U,-U), color: "#22c55e" },
      { poly: tri(U,3*U,1.5*U,3.8*U,2*U,3*U), color: "#f59e0b" },
    ]},
    { name: "Mushroom", pieces: [
      { poly: tri(0,0,3*U,0,1.5*U,-1.5*U), color: "#ef4444" },
      { poly: rect(0,0,3*U,0.8*U), color: "#fca5a5" },
      { poly: rect(U,0.8*U,U,1.6*U), color: "#f59e0b" },
      { poly: rect(0.8*U,2.4*U,1.4*U,0.5*U), color: "#92400e" },
    ]},
    { name: "Kite", pieces: [
      { poly: tri(U,0,2*U,U,U,2*U), color: "#3b82f6" },
      { poly: tri(U,0,0,U,U,2*U), color: "#22c55e" },
      { poly: tri(U,2*U,1.6*U,2.8*U,0.4*U,2.8*U), color: "#f59e0b" },
      { poly: tri(U,2.8*U,1.3*U,3.6*U,0.7*U,3.6*U), color: "#ef4444" },
    ]},
    { name: "Flag", pieces: [
      { poly: rect(0,0,0.4*U,3.5*U), color: "#64748b" },
      { poly: tri(0.4*U,0,2.4*U,0.6*U,0.4*U,1.2*U), color: "#ef4444" },
      { poly: rect(0.4*U,1.2*U,1.4*U,0.8*U), color: "#3b82f6" },
      { poly: rect(0,3.5*U,1.2*U,0.4*U), color: "#475569" },
    ]},
    { name: "Boot", pieces: [
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[0%COLORS.length] },
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[1%COLORS.length] },
      { poly: [[88,44],[132,44],[132,132],[88,132]], color: COLORS[2%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[3%COLORS.length] },
      { poly: [[88,0],[132,0],[132,44]], color: COLORS[4%COLORS.length] },
      { poly: [[88,0],[132,44],[88,44]], color: COLORS[5%COLORS.length], flippable:true },
      { poly: [[0,132],[44,132],[44,176],[0,176]], color: COLORS[6%COLORS.length] },
      { poly: [[44,132],[132,132],[132,176],[44,176]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Envelope", pieces: [
      { poly: [[0,44],[176,44],[176,88],[0,88]], color: COLORS[0%COLORS.length] },
      { poly: [[132,88],[176,88],[176,220],[132,220]], color: COLORS[1%COLORS.length] },
      { poly: [[0,176],[132,176],[132,220],[0,220]], color: COLORS[2%COLORS.length] },
      { poly: [[0,88],[88,88],[88,176],[0,176]], color: COLORS[3%COLORS.length] },
      { poly: [[88,88],[132,88],[132,176],[88,176]], color: COLORS[4%COLORS.length] },
      { poly: [[0,0],[132,0],[132,44],[0,44]], color: COLORS[5%COLORS.length] },
      { poly: [[132,0],[176,0],[176,44],[132,44]], color: COLORS[6%COLORS.length] }
    ]},
    { name: "Tent", pieces: [
      { poly: [[44,0],[176,0],[176,44],[44,44]], color: COLORS[0%COLORS.length] },
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[1%COLORS.length] },
      { poly: [[88,44],[176,44],[176,88],[88,88]], color: COLORS[2%COLORS.length] },
      { poly: [[88,88],[176,88],[176,132],[88,132]], color: COLORS[3%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88],[0,88]], color: COLORS[4%COLORS.length] },
      { poly: [[0,88],[44,88],[44,132],[0,132]], color: COLORS[5%COLORS.length] },
      { poly: [[176,0],[220,0],[220,44],[176,44]], color: COLORS[6%COLORS.length] },
      { poly: [[176,44],[220,44],[220,132],[176,132]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Candle", pieces: [
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[0%COLORS.length] },
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[1%COLORS.length] },
      { poly: [[0,0],[44,0],[44,44],[0,44]], color: COLORS[2%COLORS.length] },
      { poly: [[44,0],[132,0],[132,44],[44,44]], color: COLORS[3%COLORS.length] },
      { poly: [[88,44],[132,44],[132,132],[88,132]], color: COLORS[4%COLORS.length] },
      { poly: [[88,132],[132,132],[132,176],[88,176]], color: COLORS[5%COLORS.length] },
      { poly: [[0,132],[44,132],[44,176],[0,176]], color: COLORS[6%COLORS.length] },
      { poly: [[44,132],[88,132],[88,176],[44,176]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Wrench", pieces: [
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[0%COLORS.length] },
      { poly: [[88,44],[176,44],[176,132],[88,132]], color: COLORS[1%COLORS.length] },
      { poly: [[44,132],[88,132],[88,220],[44,220]], color: COLORS[2%COLORS.length] },
      { poly: [[88,132],[176,132],[176,220],[88,220]], color: COLORS[3%COLORS.length] },
      { poly: [[0,0],[132,0],[132,44],[0,44]], color: COLORS[4%COLORS.length] },
      { poly: [[132,0],[176,0],[176,44],[132,44]], color: COLORS[5%COLORS.length] },
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[6%COLORS.length] },
      { poly: [[0,132],[44,132],[44,220]], color: COLORS[7%COLORS.length], flippable:true },
      { poly: [[0,132],[44,220],[0,220]], color: COLORS[8%COLORS.length] }
    ]},
    { name: "Bird", pieces: [
      { poly: [[44,88],[132,88],[132,132],[44,132]], color: COLORS[0%COLORS.length] },
      { poly: [[132,0],[220,0],[220,44],[132,44]], color: COLORS[1%COLORS.length] },
      { poly: [[44,0],[132,0],[132,44],[44,44]], color: COLORS[2%COLORS.length] },
      { poly: [[44,44],[132,44],[132,88],[44,88]], color: COLORS[3%COLORS.length] },
      { poly: [[132,44],[176,44],[176,132],[132,132]], color: COLORS[4%COLORS.length] },
      { poly: [[176,44],[220,44],[220,132],[176,132]], color: COLORS[5%COLORS.length] },
      { poly: [[0,0],[44,0],[44,44],[0,44]], color: COLORS[6%COLORS.length] },
      { poly: [[0,44],[44,44],[0,132]], color: COLORS[7%COLORS.length] },
      { poly: [[44,44],[44,132],[0,132]], color: COLORS[8%COLORS.length], flippable:true }
    ]},
    { name: "TV", pieces: [
      { poly: [[0,88],[44,88],[0,176]], color: COLORS[0%COLORS.length], flippable:true },
      { poly: [[44,88],[44,176],[0,176]], color: COLORS[1%COLORS.length] },
      { poly: [[44,88],[88,88],[88,176],[44,176]], color: COLORS[2%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[3%COLORS.length] },
      { poly: [[88,0],[132,0],[132,44],[88,44]], color: COLORS[4%COLORS.length] },
      { poly: [[0,44],[44,44],[44,88],[0,88]], color: COLORS[5%COLORS.length] },
      { poly: [[44,44],[132,44],[132,88],[44,88]], color: COLORS[6%COLORS.length] },
      { poly: [[88,88],[132,88],[132,132],[88,132]], color: COLORS[7%COLORS.length] },
      { poly: [[88,132],[132,132],[88,176]], color: COLORS[8%COLORS.length] },
      { poly: [[132,132],[132,176],[88,176]], color: COLORS[9%COLORS.length] }
    ]},
  ];
}

function mediumLevels() {
  const U = 52;
  return [
    { name: "Swan", pieces: [
      { poly: tri(0,0,2*U,0,U,1.5*U), color:"#3b82f6" },
      { poly: tri(0,0,U,1.5*U,-U,1.5*U), color:"#60a5fa" },
      { poly: rect(-U,1.5*U,2.5*U,0.8*U), color:"#93c5fd" },
      { poly: tri(1.5*U,1.5*U,2.5*U,1.5*U,2.5*U,2.3*U), color:"#22c55e" },
      { poly: tri(-1*U,0.5*U,0,0,-0.5*U,-1*U), color:"#ef4444" },
      { poly: tri(-0.5*U,-1*U,0.5*U,-1.5*U,0,0), color:"#f59e0b", flippable:true },
    ]},
    { name: "Runner", pieces: [
      { poly: [[88,0],[176,0],[176,132],[88,132]], color: COLORS[0%COLORS.length] },
      { poly: [[0,132],[44,132],[44,220],[0,220]], color: COLORS[1%COLORS.length] },
      { poly: [[44,132],[176,132],[176,220],[44,220]], color: COLORS[2%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[3%COLORS.length] },
      { poly: [[0,44],[88,44],[88,132],[0,132]], color: COLORS[4%COLORS.length] }
    ]},
    { name: "Fox", pieces: [
      { poly: [[0,88],[132,88],[132,132],[0,132]], color: COLORS[0%COLORS.length] },
      { poly: [[132,0],[220,0],[220,88]], color: COLORS[1%COLORS.length] },
      { poly: [[132,0],[220,88],[132,88]], color: COLORS[2%COLORS.length], flippable:true },
      { poly: [[132,88],[220,88],[220,132],[132,132]], color: COLORS[3%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88]], color: COLORS[4%COLORS.length] },
      { poly: [[0,0],[44,88],[0,88]], color: COLORS[5%COLORS.length] },
      { poly: [[44,0],[132,0],[132,88],[44,88]], color: COLORS[6%COLORS.length] }
    ]},
    { name: "Key", pieces: [
      { poly: rect(0,0,3*U,0.8*U), color:"#64748b" },
      { poly: rect(-0.2*U,-0.6*U,1.4*U,0.6*U), color:"#94a3b8" },
      { poly: rect(-0.2*U,0.8*U,1.4*U,0.6*U), color:"#94a3b8" },
      { poly: tri(3*U,0,3.8*U,0.4*U,3*U,0.8*U), color:"#f59e0b" },
      { poly: rect(2.2*U,0.8*U,0.5*U,0.8*U), color:"#475569" },
      { poly: rect(1.2*U,0.8*U,0.5*U,0.5*U), color:"#475569" },
    ]},
    { name: "Duck", pieces: [
      { poly: tri(0,0,2*U,0,U,1.5*U), color:"#f59e0b" },
      { poly: rect(-0.5*U,1.5*U,3*U,U), color:"#fbbf24" },
      { poly: tri(-0.5*U,1.5*U,-1.5*U,2*U,-0.5*U,2.5*U), color:"#22c55e" },
      { poly: tri(2.5*U,1.5*U,3.5*U,1*U,3.2*U,2.2*U), color:"#ef4444", flippable:true },
      { poly: rect(0.2*U,2.5*U,0.6*U,0.8*U), color:"#92400e" },
      { poly: rect(1.6*U,2.5*U,0.6*U,0.8*U), color:"#92400e" },
    ]},
    { name: "Crown", pieces: [
      { poly: rect(0,1*U,4*U,1.2*U), color:"#f59e0b" },
      { poly: tri(0,1*U,0.8*U,1*U,0,-0.2*U), color:"#ef4444" },
      { poly: tri(1.6*U,1*U,2.4*U,1*U,2*U,-0.5*U), color:"#3b82f6" },
      { poly: tri(3.2*U,1*U,4*U,1*U,4*U,-0.2*U), color:"#22c55e" },
      { poly: rect(0.8*U,0.5*U,0.8*U,0.5*U), color:"#a855f7" },
      { poly: rect(2.4*U,0.5*U,0.8*U,0.5*U), color:"#ec4899" },
    ]},
    { name: "Pyramid", pieces: [
      { poly: [[0,0],[132,0],[132,44],[0,44]], color: COLORS[0%COLORS.length] },
      { poly: [[0,44],[44,44],[44,132]], color: COLORS[1%COLORS.length] },
      { poly: [[0,44],[44,132],[0,132]], color: COLORS[2%COLORS.length], flippable:true },
      { poly: [[44,44],[88,44],[44,132]], color: COLORS[3%COLORS.length] },
      { poly: [[88,44],[88,132],[44,132]], color: COLORS[4%COLORS.length], flippable:true },
      { poly: [[88,44],[132,44],[132,132],[88,132]], color: COLORS[5%COLORS.length] },
      { poly: [[0,132],[44,132],[44,176],[0,176]], color: COLORS[6%COLORS.length] },
      { poly: [[44,132],[132,132],[132,176]], color: COLORS[7%COLORS.length], flippable:true },
      { poly: [[44,132],[132,176],[44,176]], color: COLORS[8%COLORS.length], flippable:true }
    ]},
    { name: "Hammer", pieces: [
      { poly: rect(0,0,2.5*U,1.2*U), color:"#64748b" },
      { poly: rect(0.8*U,1.2*U,0.9*U,2.5*U), color:"#92400e" },
      { poly: tri(0,0,0,1.2*U,-0.6*U,0.6*U), color:"#ef4444" },
      { poly: tri(2.5*U,0,3.1*U,0.6*U,2.5*U,1.2*U), color:"#3b82f6" },
      { poly: rect(0.6*U,3.7*U,1.3*U,0.5*U), color:"#78350f" },
      { poly: tri(0,0,0.8*U,0,0.4*U,-0.6*U), color:"#f59e0b", flippable:true },
    ]},
    { name: "Whale", pieces: [
      { poly: [[176,0],[220,0],[220,132],[176,132]], color: COLORS[0%COLORS.length] },
      { poly: [[0,0],[44,0],[44,132],[0,132]], color: COLORS[1%COLORS.length] },
      { poly: [[44,0],[176,0],[176,44],[44,44]], color: COLORS[2%COLORS.length] },
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[3%COLORS.length] },
      { poly: [[88,44],[132,44],[132,132],[88,132]], color: COLORS[4%COLORS.length] },
      { poly: [[132,44],[176,44],[176,132],[132,132]], color: COLORS[5%COLORS.length] }
    ]},
    { name: "Letter A", pieces: [
      { poly: [[88,0],[132,0],[132,132],[88,132]], color: COLORS[0%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44]], color: COLORS[1%COLORS.length], flippable:true },
      { poly: [[0,0],[88,44],[0,44]], color: COLORS[2%COLORS.length], flippable:true },
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[3%COLORS.length] },
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[4%COLORS.length] },
      { poly: [[0,132],[88,132],[0,176]], color: COLORS[5%COLORS.length] },
      { poly: [[88,132],[88,176],[0,176]], color: COLORS[6%COLORS.length] },
      { poly: [[88,132],[132,132],[132,176],[88,176]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Pinwheel", pieces: [
      { poly: [[132,0],[176,0],[176,176],[132,176]], color: COLORS[0%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88],[0,88]], color: COLORS[1%COLORS.length] },
      { poly: [[44,0],[132,0],[132,88],[44,88]], color: COLORS[2%COLORS.length] },
      { poly: [[0,88],[88,88],[88,176],[0,176]], color: COLORS[3%COLORS.length] },
      { poly: [[88,88],[132,88],[132,176],[88,176]], color: COLORS[4%COLORS.length] },
      { poly: [[0,176],[88,176],[88,220],[0,220]], color: COLORS[5%COLORS.length] },
      { poly: [[88,176],[176,176],[176,220],[88,220]], color: COLORS[6%COLORS.length] }
    ]},
    { name: "Crab", pieces: [
      { poly: rect(0,0.5*U,3*U,1.2*U), color:"#ef4444" },
      { poly: tri(0,0.5*U,0.8*U,0.5*U,0,0), color:"#f97316" },
      { poly: tri(2.2*U,0.5*U,3*U,0.5*U,3*U,0), color:"#f97316" },
      { poly: tri(-0.8*U,1.2*U,0,1*U,0,1.7*U), color:"#22c55e", flippable:true },
      { poly: tri(3.8*U,1.2*U,3*U,1*U,3*U,1.7*U), color:"#22c55e" },
      { poly: tri(0.8*U,1.7*U,1.2*U,2.5*U,0.4*U,2.5*U), color:"#3b82f6" },
      { poly: tri(2.2*U,1.7*U,2.6*U,2.5*U,1.8*U,2.5*U), color:"#3b82f6" },
    ]},
    { name: "Guitar", pieces: [
      { poly: rect(1*U,0,0.6*U,2.5*U), color:"#92400e" },
      { poly: tri(0.5*U,2.5*U,2.1*U,2.5*U,1.3*U,3.8*U), color:"#f59e0b" },
      { poly: tri(0.5*U,2.5*U,1.3*U,3.8*U,0,3.5*U), color:"#ef4444" },
      { poly: tri(2.1*U,2.5*U,1.3*U,3.8*U,2.6*U,3.5*U), color:"#3b82f6" },
      { poly: rect(1*U,-0.8*U,0.6*U,0.8*U), color:"#78350f" },
      { poly: tri(1*U,-0.8*U,1.3*U,-1.3*U,1.6*U,-0.8*U), color:"#22c55e", flippable:true },
    ]},
    { name: "Lamp", pieces: [
      { poly: [[0,0],[176,0],[176,44],[0,44]], color: COLORS[0%COLORS.length] },
      { poly: [[0,44],[88,44],[88,88],[0,88]], color: COLORS[1%COLORS.length] },
      { poly: [[0,88],[88,88],[88,176],[0,176]], color: COLORS[2%COLORS.length] },
      { poly: [[88,44],[176,44],[176,88],[88,88]], color: COLORS[3%COLORS.length] },
      { poly: [[88,88],[176,88],[176,176],[88,176]], color: COLORS[4%COLORS.length] },
      { poly: [[0,176],[132,176],[0,220]], color: COLORS[5%COLORS.length] },
      { poly: [[132,176],[132,220],[0,220]], color: COLORS[6%COLORS.length] },
      { poly: [[132,176],[176,176],[132,220]], color: COLORS[7%COLORS.length] },
      { poly: [[176,176],[176,220],[132,220]], color: COLORS[8%COLORS.length], flippable:true }
    ]},
    { name: "Heart", pieces: [
      { poly: [[176,0],[220,0],[220,132],[176,132]], color: COLORS[0%COLORS.length] },
      { poly: [[132,0],[176,0],[176,132],[132,132]], color: COLORS[1%COLORS.length] },
      { poly: [[44,88],[132,88],[132,132],[44,132]], color: COLORS[2%COLORS.length] },
      { poly: [[44,0],[88,0],[44,88]], color: COLORS[3%COLORS.length] },
      { poly: [[88,0],[88,88],[44,88]], color: COLORS[4%COLORS.length] },
      { poly: [[88,0],[132,0],[132,88],[88,88]], color: COLORS[5%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88],[0,88]], color: COLORS[6%COLORS.length] },
      { poly: [[0,88],[44,88],[0,132]], color: COLORS[7%COLORS.length], flippable:true },
      { poly: [[44,88],[44,132],[0,132]], color: COLORS[8%COLORS.length], flippable:true }
    ]},
    { name: "Anchor", pieces: [
      { poly: [[44,44],[88,44],[88,132],[44,132]], color: COLORS[0%COLORS.length] },
      { poly: [[88,44],[132,44],[132,132],[88,132]], color: COLORS[1%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[2%COLORS.length] },
      { poly: [[88,0],[132,0],[132,44],[88,44]], color: COLORS[3%COLORS.length] },
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[4%COLORS.length] },
      { poly: [[0,132],[44,132],[44,176],[0,176]], color: COLORS[5%COLORS.length] },
      { poly: [[44,132],[88,132],[88,176],[44,176]], color: COLORS[6%COLORS.length] },
      { poly: [[88,132],[132,132],[132,176],[88,176]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Teapot", pieces: [
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[0%COLORS.length] },
      { poly: [[0,132],[44,132],[44,220]], color: COLORS[1%COLORS.length] },
      { poly: [[0,132],[44,220],[0,220]], color: COLORS[2%COLORS.length] },
      { poly: [[44,44],[132,44],[132,132],[44,132]], color: COLORS[3%COLORS.length] },
      { poly: [[132,44],[176,44],[176,132],[132,132]], color: COLORS[4%COLORS.length] },
      { poly: [[44,132],[88,132],[88,220],[44,220]], color: COLORS[5%COLORS.length] },
      { poly: [[88,132],[176,132],[176,220],[88,220]], color: COLORS[6%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[7%COLORS.length] },
      { poly: [[88,0],[176,0],[176,44],[88,44]], color: COLORS[8%COLORS.length] }
    ]},
    { name: "Shark", pieces: [
      { poly: [[176,0],[220,0],[220,132],[176,132]], color: COLORS[0%COLORS.length] },
      { poly: [[88,88],[176,88],[176,132],[88,132]], color: COLORS[1%COLORS.length] },
      { poly: [[88,0],[176,0],[176,44],[88,44]], color: COLORS[2%COLORS.length] },
      { poly: [[88,44],[176,44],[176,88],[88,88]], color: COLORS[3%COLORS.length] },
      { poly: [[0,0],[44,0],[44,44],[0,44]], color: COLORS[4%COLORS.length] },
      { poly: [[0,44],[44,44],[44,132],[0,132]], color: COLORS[5%COLORS.length] },
      { poly: [[44,0],[88,0],[88,88],[44,88]], color: COLORS[6%COLORS.length] },
      { poly: [[44,88],[88,88],[88,132]], color: COLORS[7%COLORS.length] },
      { poly: [[44,88],[88,132],[44,132]], color: COLORS[8%COLORS.length], flippable:true }
    ]},
    { name: "Seesaw", pieces: [
      { poly: [[44,88],[88,88],[88,176],[44,176]], color: COLORS[0%COLORS.length] },
      { poly: [[88,88],[132,88],[132,176],[88,176]], color: COLORS[1%COLORS.length] },
      { poly: [[0,0],[88,0],[88,44],[0,44]], color: COLORS[2%COLORS.length] },
      { poly: [[88,0],[132,0],[132,44],[88,44]], color: COLORS[3%COLORS.length] },
      { poly: [[0,44],[44,44],[44,88],[0,88]], color: COLORS[4%COLORS.length] },
      { poly: [[0,88],[44,88],[44,176],[0,176]], color: COLORS[5%COLORS.length] },
      { poly: [[44,44],[88,44],[88,88],[44,88]], color: COLORS[6%COLORS.length] },
      { poly: [[88,44],[132,44],[132,88],[88,88]], color: COLORS[7%COLORS.length] }
    ]},
    { name: "Snail", pieces: [
      { poly: tri(0.5*U,1*U,2.5*U,1*U,1.5*U,0), color:"#a855f7" },
      { poly: rect(0.5*U,1*U,2*U,1.2*U), color:"#c084fc" },
      { poly: tri(0.5*U,2.2*U,2.5*U,2.2*U,1.5*U,3.2*U), color:"#7c3aed" },
      { poly: rect(2.5*U,1.8*U,1.2*U,0.4*U), color:"#94a3b8" },
      { poly: tri(2.5*U,1.8*U,3*U,1.2*U,3.2*U,1.8*U), color:"#22c55e", flippable:true },
      { poly: rect(-0.2*U,2.2*U,0.7*U,0.4*U), color:"#64748b" },
    ]},
    { name: "Cactus 2", pieces: [
      { poly: rect(1.2*U,0.5*U,1*U,3*U), color:"#22c55e" },
      { poly: rect(0,1.2*U,1.2*U,0.7*U), color:"#16a34a" },
      { poly: rect(0,0.5*U,0.6*U,0.7*U), color:"#15803d" },
      { poly: rect(2.2*U,1.6*U,1.2*U,0.7*U), color:"#16a34a", flippable:true },
      { poly: rect(2.8*U,0.9*U,0.6*U,0.7*U), color:"#15803d" },
      { poly: rect(0.8*U,3.5*U,1.8*U,0.6*U), color:"#92400e" },
    ]},
    { name: "Sailboat", pieces: [
      { poly: tri(1.8*U,0,1.8*U,2.2*U,0.2*U,2.2*U), color:"#3b82f6" },
      { poly: tri(1.8*U,0.4*U,3*U,2.2*U,1.8*U,2.2*U), color:"#60a5fa", flippable:true },
      { poly: rect(1.7*U,2.2*U,0.3*U,0.8*U), color:"#92400e" },
      { poly: rect(0,3*U,3.6*U,0.6*U), color:"#78350f" },
      { poly: tri(0,3*U,0,3.6*U,-0.6*U,3.6*U), color:"#ef4444" },
      { poly: tri(3.6*U,3*U,4.2*U,3.6*U,3.6*U,3.6*U), color:"#ef4444" },
    ]},
    { name: "Frog", pieces: [
      { poly: [[0,88],[44,88],[44,220],[0,220]], color: COLORS[0%COLORS.length] },
      { poly: [[132,88],[176,88],[176,220],[132,220]], color: COLORS[1%COLORS.length] },
      { poly: [[0,0],[44,0],[44,88],[0,88]], color: COLORS[2%COLORS.length] },
      { poly: [[44,176],[132,176],[132,220],[44,220]], color: COLORS[3%COLORS.length] },
      { poly: [[44,0],[88,0],[88,88],[44,88]], color: COLORS[4%COLORS.length] },
      { poly: [[44,88],[88,88],[88,176],[44,176]], color: COLORS[5%COLORS.length] },
      { poly: [[88,88],[132,88],[132,176],[88,176]], color: COLORS[6%COLORS.length] },
      { poly: [[88,0],[176,0],[176,44],[88,44]], color: COLORS[7%COLORS.length] },
      { poly: [[88,44],[176,44],[176,88],[88,88]], color: COLORS[8%COLORS.length] }
    ]},
    { name: "Magnifier", pieces: [
      { poly: tri(0.5*U,0,2.5*U,0,1.5*U,1*U), color:"#60a5fa" },
      { poly: tri(0.5*U,2*U,2.5*U,2*U,1.5*U,1*U), color:"#60a5fa" },
      { poly: rect(0,0.5*U,0.5*U,1*U), color:"#3b82f6" },
      { poly: rect(2.5*U,0.5*U,0.5*U,1*U), color:"#3b82f6" },
      { poly: rect(1.3*U,2*U,0.4*U,1.8*U), color:"#92400e", flippable:true },
      { poly: rect(1*U,3.8*U,1*U,0.4*U), color:"#78350f" },
    ]},
    { name: "House 2", pieces: [
      { poly: [[44,0],[88,0],[88,88],[44,88]], color: COLORS[0%COLORS.length] },
      { poly: [[0,88],[88,88],[88,132],[0,132]], color: COLORS[1%COLORS.length] },
      { poly: [[0,132],[88,132],[88,176],[0,176]], color: COLORS[2%COLORS.length] },
      { poly: [[88,0],[132,0],[132,44],[88,44]], color: COLORS[3%COLORS.length] },
      { poly: [[88,44],[132,44],[132,88],[88,88]], color: COLORS[4%COLORS.length] },
      { poly: [[88,88],[132,88],[132,132],[88,132]], color: COLORS[5%COLORS.length] },
      { poly: [[88,132],[132,132],[88,176]], color: COLORS[6%COLORS.length] },
      { poly: [[132,132],[132,176],[88,176]], color: COLORS[7%COLORS.length], flippable:true },
      { poly: [[0,0],[44,0],[44,44],[0,44]], color: COLORS[8%COLORS.length] },
      { poly: [[0,44],[44,44],[44,88],[0,88]], color: COLORS[9%COLORS.length] }
    ]},
  ];
}

function hardLevels() {
  const U = 46;
  return [
    { name: "Camel", pieces: Array.from({length:0}) }, // fill below
  ];
}
// I'll build hard/very hard with a generator to keep code compact and valid.
function makeSplitLevel(name, cols, rows, splits, flippables = [], rot = 0) {
  // splits: array of polygons as [ [x,y],... ] in grid units (U)
  const U = 44;
  return { name, pieces: splits.map((pts, i) => ({ poly: pts.map(([x,y]) => [x*U,y*U]), color: COLORS[i % COLORS.length], flippable: flippables.includes(i), rot: 0 })) };
}

function genPackLevels(packId) {
  const U = 44;
  const L = [];
  const P = (pts) => pts.map(([x,y])=>[x*U,y*U]);
  const mk = (name, polys, flips=[]) => ({ name, pieces: polys.map((poly,i)=>({ poly: P(poly), color: COLORS[i%COLORS.length], flippable: flips.includes(i) })) });

  if (packId === "hard") {
    L.push(mk("Castle", [[[0,0],[1,0],[1,1],[0,1]],[[1,0],[3,0],[3,1],[1,1]],[[3,0],[4,0],[4,1],[3,1]],[[0,1],[1,1],[1,3],[0,3]],[[1,1],[2,2],[1,3]],[[2,2],[3,1],[3,3],[1,3]],[[3,1],[4,1],[4,3],[3,3]],[[0,3],[2,3],[2,4],[0,4]],[[2,3],[4,3],[4,4],[2,4]]], [4,7]));
    L.push(mk("Helicopter", [[[132,0],[176,0],[132,132]],[[176,0],[176,132],[132,132]],[[0,0],[44,0],[44,132],[0,132]],[[0,132],[44,132],[44,220]],[[0,132],[44,220],[0,220]],[[44,132],[176,132],[176,220],[44,220]],[[44,0],[132,0],[132,44],[44,44]],[[44,44],[132,44],[132,132],[44,132]]], []));
    L.push(mk("Turtle", [[[1,0],[3,0],[3.5,1],[0.5,1]],[[0.5,1],[3.5,1],[4,2],[0,2]],[[0,2],[4,2],[3.5,3],[0.5,3]],[[0.5,3],[1.5,3],[1,3.8]],[[2.5,3],[3.5,3],[3,3.8]],[[0,2],[-0.8,1.5],[0.5,1]],[[4,2],[4.8,1.5],[3.5,1]],[[1.5,0],[2.5,0],[2.2,-0.6],[1.8,-0.6]],[[1.5,3],[2.5,3],[2,3.5]]], [5,6,8]));
    L.push(mk("Robot", [[[1,0],[2,0],[2,1],[1,1]],[[0.5,1],[2.5,1],[2.5,1.5],[0.5,1.5]],[[0.5,1.5],[1.5,1.5],[1.5,3],[0.5,3]],[[1.5,1.5],[2.5,1.5],[2.5,3],[1.5,3]],[[0,1.5],[0.5,1.5],[0.5,2.8],[0,2.8]],[[2.5,1.5],[3,1.5],[3,2.8],[2.5,2.8]],[[0.5,3],[1.2,3],[1.2,4],[0.5,4]],[[1.8,3],[2.5,3],[2.5,4],[1.8,4]],[[1.2,3],[1.8,3],[1.5,3.5]]], [4,5]));
    L.push(mk("Scorpion", [[[2,0],[3,0],[3.5,1],[1.5,1]],[[1.5,1],[3.5,1],[4,2],[1,2]],[[1,2],[4,2],[3.5,3],[1.5,3]],[[3.5,1],[4.5,0.5],[4.8,1.2],[4,2]],[[4,2],[4.8,2.8],[4.2,3.2],[3.5,3]],[[1.5,1],[1,0.5],[0.2,0.8],[1,2]],[[1,2],[0.2,2.5],[0.5,3.2],[1.5,3]],[[2.2,3],[2.8,3],[2.5,3.8]],[[1.5,3],[2.2,3],[1.8,3.6]],[[2.8,3],[3.5,3],[3.2,3.6]]], [2,5,6]));
    L.push(mk("Train", [[[0,1],[1,1],[1,2.5],[0,2.5]],[[1,1],[3,1],[3,2.5],[1,2.5]],[[3,1],[5,1],[5,2.5],[3,2.5]],[[0.2,0],[0.8,0],[0.8,1],[0.2,1]],[[1.5,0.3],[2.5,0.3],[2.5,1],[1.5,1]],[[3.5,0.3],[4.5,0.3],[4.5,1],[3.5,1]],[[0.3,2.5],[0.9,2.5],[0.9,3.1],[0.3,3.1]],[[2.1,2.5],[2.7,2.5],[2.7,3.1],[2.1,3.1]],[[4.1,2.5],[4.7,2.5],[4.7,3.1],[4.1,3.1]]], [0,3]));
    L.push(mk("Dragonfly", [[[2,1],[3,1],[2.5,2]],[[1,2],[2,1],[2.5,2],[2,3],[1,3]],[[3,2],[4,3],[3,3],[2.5,2],[3,1]],[[2,3],[2.5,2],[3,3],[2.5,4]],[[2.5,4],[2.7,5],[2.3,5]],[[0,0.5],[2,1],[1,2]],[[3,1],[5,0.5],[4,2]],[[1,3],[2,3],[0.5,4.5]],[[3,3],[4.5,4.5],[3,3]]], [5,6,7,8]));
    L.push(mk("Throne", [[[0,2],[4,2],[4,4],[0,4]],[[0,0],[1,0],[1,2],[0,2]],[[3,0],[4,0],[4,2],[3,2]],[[1,0.5],[2,0.5],[2,2],[1,2]],[[2,0.5],[3,0.5],[3,2],[2,2]],[[0,4],[1,4],[0.5,5]],[[3,4],[4,4],[3.5,5]],[[1,4],[1.8,4],[1.4,4.8]],[[2.2,4],[3,4],[2.6,4.8]]], [4,8]));
    L.push(mk("Lobster", [[[1.5,1],[3.5,1],[4,2],[1,2]],[[1,2],[4,2],[3.5,3],[1.5,3]],[[1.5,1],[1,0],[0.5,0.5],[1,2]],[[3.5,1],[4,0],[4.5,0.5],[4,2]],[[1,2],[0,2.5],[0.5,3.2],[1.5,3]],[[4,2],[5,2.5],[4.5,3.2],[3.5,3]],[[1.8,3],[2.2,3],[2,3.8]],[[2.8,3],[3.2,3],[3,3.8]],[[2.2,0.2],[2.8,0.2],[2.5,1]]], [2,3,4,5]));
    L.push(mk("Windmill", [[[1.5,1.5],[2.5,1.5],[2.5,2.5],[1.5,2.5]],[[1.5,0],[2.5,0],[2.5,1.5],[1.5,1.5]],[[2.5,1.5],[4,1.5],[4,2.5],[2.5,2.5]],[[1.5,2.5],[2.5,2.5],[2.5,4],[1.5,4]],[[0,1.5],[1.5,1.5],[1.5,2.5],[0,2.5]],[[0.5,0],[1.5,0],[1.5,1.5]],[[2.5,0],[3.5,0],[2.5,1.5]],[[2.5,2.5],[4,3.5],[2.5,4]],[[0,3.5],[1.5,2.5],[1.5,4]]], [5,6,7,8]));
    L.push(mk("Spider", [[[1.5,1.5],[2.5,1.5],[3,2.5],[1,2.5]],[[1,2.5],[3,2.5],[2.5,3.5],[1.5,3.5]],[[1.5,1.5],[1,0.5],[0,0.8],[1,2.5]],[[2.5,1.5],[3,0.5],[4,0.8],[3,2.5]],[[1,2.5],[0,2],[0,3],[1.5,3.5]],[[3,2.5],[4,2],[4,3],[2.5,3.5]],[[1.5,3.5],[0.8,4.5],[1.5,4.8],[2,3.5]],[[2.5,3.5],[3.2,4.5],[2.5,4.8],[2,3.5]],[[1.8,0.8],[2.2,0.8],[2,1.5]]], [2,3,4,5,6,7]));
    L.push(mk("Ship", [[[2,0],[3,0],[3.5,1],[1.5,1]],[[1.5,1],[3.5,1],[4,2],[1,2]],[[1,2],[4,2],[4.5,3],[0.5,3]],[[0.5,3],[4.5,3],[4,3.8],[1,3.8]],[[2.3,0],[2.7,0],[2.7,-1],[2.3,-1]],[[2.7,-1],[3.5,-0.5],[2.7,0]],[[0,2.5],[-0.8,3.2],[0.5,3]],[[4.5,3],[5.3,3.2],[5,2.5]],[[1.8,3.8],[2.4,3.8],[2.1,4.5]],[[2.6,3.8],[3.2,3.8],[2.9,4.5]]], [5,6,7]));
    L.push(mk("Owl", [[[44,0],[132,0],[132,44],[44,44]],[[44,44],[132,44],[132,88],[44,88]],[[0,132],[88,132],[88,176]],[[0,132],[88,176],[0,176]],[[88,132],[132,132],[132,176],[88,176]],[[0,0],[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,132]],[[0,44],[44,132],[0,132]],[[44,88],[88,88],[88,132],[44,132]],[[88,88],[132,88],[132,132],[88,132]]], [2]));
    L.push(mk("Motorcycle", [[[0,44],[44,44],[0,176]],[[44,44],[44,176],[0,176]],[[132,44],[176,44],[176,176],[132,176]],[[44,44],[132,44],[132,132],[44,132]],[[44,132],[132,132],[132,176],[44,176]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[176,0],[176,44],[44,44]],[[0,176],[132,176],[132,220],[0,220]],[[132,176],[176,176],[176,220],[132,220]]], [1]));
    L.push(mk("Cactus", [[[88,88],[220,88],[220,132],[88,132]],[[176,0],[220,0],[220,88],[176,88]],[[88,0],[176,0],[176,44],[88,44]],[[88,44],[176,44],[176,88],[88,88]],[[0,0],[44,0],[0,44]],[[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,132],[0,132]],[[44,0],[88,0],[88,44],[44,44]],[[44,44],[88,44],[88,132],[44,132]]], [5]));
    L.push(mk("Treasure", [[[44,88],[132,88],[132,132],[44,132]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[132,0],[132,44],[44,44]],[[0,132],[88,132],[88,176],[0,176]],[[88,132],[132,132],[132,176],[88,176]],[[0,44],[44,44],[44,88],[0,88]],[[0,88],[44,88],[44,132],[0,132]],[[44,44],[88,44],[88,88],[44,88]],[[88,44],[132,44],[132,88],[88,88]]], []));
    L.push(mk("Galleon", [[[1,2],[4,2],[4.5,3],[0.5,3]],[[0.5,3],[4.5,3],[4,3.8],[1,3.8]],[[2,0],[2.5,0],[2.5,2],[2,2]],[[2.5,0.2],[3.8,1],[2.5,1.8]],[[1,0.5],[2,0.5],[2,1.5],[1,1.5]],[[0,2.5],[-0.6,3],[0.5,3]],[[4.5,3],[5.1,3],[4.5,2.5]],[[1.5,3.8],[2.2,3.8],[1.8,4.5]],[[2.8,3.8],[3.5,3.8],[3.2,4.5]]], [3,5,6]));
    L.push(mk("Piano", [[[132,0],[176,0],[176,88],[132,88]],[[44,0],[88,0],[88,88],[44,88]],[[88,0],[132,0],[132,88],[88,88]],[[0,0],[44,0],[44,88]],[[0,0],[44,88],[0,88]],[[0,88],[44,88],[44,132],[0,132]],[[176,0],[220,0],[220,44],[176,44]],[[176,44],[220,44],[220,132],[176,132]],[[44,88],[88,88],[88,132],[44,132]],[[88,88],[176,88],[176,132],[88,132]]], [3]));
    L.push(mk("Beetle", [[[1,1],[3,1],[3.5,2],[0.5,2]],[[0.5,2],[3.5,2],[3,3],[1,3]],[[0.5,2],[0,1],[0,2.5],[1,3]],[[3.5,2],[4,1],[4,2.5],[3,3]],[[1.2,0.2],[1.8,0.2],[1.5,1]],[[2.2,0.2],[2.8,0.2],[2.5,1]],[[1,3],[0.5,3.8],[1,4],[1.5,3]],[[2.5,3],[3,4],[3.5,3.8],[3,3]],[[1.7,3],[2.3,3],[2,3.6]]], [2,3,6,7]));
    L.push(mk("Fountain", [[[0,88],[44,88],[44,220]],[[0,88],[44,220],[0,220]],[[44,176],[176,176],[176,220],[44,220]],[[132,0],[176,0],[176,88],[132,88]],[[132,88],[176,88],[176,176],[132,176]],[[88,0],[132,0],[132,88]],[[88,0],[132,88],[88,88]],[[44,88],[132,88],[132,132],[44,132]],[[44,132],[132,132],[132,176],[44,176]],[[0,0],[44,0],[0,88]],[[44,0],[44,88],[0,88]],[[44,0],[88,0],[88,88],[44,88]]], [10]));
    L.push(mk("Submarine", [[[0,44],[88,44],[88,88]],[[0,44],[88,88],[0,88]],[[0,88],[88,88],[88,132],[0,132]],[[132,0],[220,0],[220,44],[132,44]],[[132,44],[220,44],[220,88],[132,88]],[[88,88],[132,88],[132,132],[88,132]],[[132,88],[220,88],[220,132],[132,132]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[88,0],[44,44]],[[88,0],[88,44],[44,44]],[[88,0],[132,0],[132,44],[88,44]],[[88,44],[132,44],[132,88],[88,88]]], []));
    L.push(mk("Trophy", [[[44,0],[88,0],[88,88],[44,88]],[[44,88],[88,88],[88,176],[44,176]],[[88,88],[132,88],[132,176],[88,176]],[[88,0],[132,0],[132,44],[88,44]],[[88,44],[132,44],[132,88],[88,88]],[[0,88],[44,88],[44,132],[0,132]],[[0,132],[44,132],[44,176],[0,176]],[[0,0],[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,88],[0,88]]], []));
    L.push(mk("Kangaroo", [[[0,176],[132,176],[132,220],[0,220]],[[132,0],[176,0],[176,88],[132,88]],[[0,88],[44,88],[44,176],[0,176]],[[0,0],[44,0],[44,88],[0,88]],[[44,88],[132,88],[132,132],[44,132]],[[44,132],[132,132],[132,176],[44,176]],[[44,0],[132,0],[132,44],[44,44]],[[44,44],[132,44],[132,88],[44,88]],[[132,88],[176,88],[132,132]],[[176,88],[176,132],[132,132]],[[132,132],[176,132],[176,220],[132,220]]], []));
    L.push(mk("Dinosaur", [[[1,1],[3,1],[3.5,2],[0.5,2]],[[0.5,2],[3.5,2],[4,3],[0,3]],[[0,3],[1.5,3],[1,4],[0,4]],[[2.5,3],[4,3],[4,4],[3,4]],[[3.5,1],[4.5,0.5],[5,1.5],[4,2]],[[1,0.2],[2,0.2],[2.5,1],[1,1]],[[0.5,2],[-0.5,1.5],[-0.3,2.5],[0,3]],[[4,3],[4.8,3.5],[4.5,4],[4,4]],[[2,0], [2.5,-0.5],[2.8,0.2],[2.5,1]]], [4,6,8]));
    L.push(mk("Bridge 2", [[[0,2],[1,2],[1,4],[0,4]],[[4,2],[5,2],[5,4],[4,4]],[[1,2],[4,2],[4,2.8],[1,2.8]],[[1,1.2],[2,0.5],[3,0.5],[4,1.2],[4,2],[1,2]],[[0,4],[1,4],[0.5,4.8]],[[4,4],[5,4],[4.5,4.8]],[[1.8,2.8],[2.2,2.8],[2.2,3.5],[1.8,3.5]],[[2.8,2.8],[3.2,2.8],[3.2,3.5],[2.8,3.5]],[[2.3,0],[2.7,0],[2.5,0.5]]], [3,8]));
  }

  if (packId === "veryhard") {
    L.push(mk("Eagle", [[[0,0],[44,0],[44,132]],[[0,0],[44,132],[0,132]],[[44,88],[132,88],[132,132],[44,132]],[[44,0],[132,0],[132,44],[44,44]],[[44,44],[132,44],[132,88],[44,88]],[[0,132],[88,132],[88,176]],[[0,132],[88,176],[0,176]],[[88,132],[132,132],[132,176]],[[88,132],[132,176],[88,176]]], [1,8]));
    L.push(mk("Dragon", [[[2,1],[3,1],[3.5,2],[1.5,2]],[[1.5,2],[3.5,2],[4,3],[1,3]],[[1,3],[4,3],[3,4],[2,4]],[[3.5,2],[4.5,1],[5,2],[4,3]],[[1.5,2],[0.5,1],[0,2],[1,3]],[[2,4],[2.5,5],[1.5,5]],[[3,4],[3.5,5],[2.5,5]],[[4,3],[5,3.5],[4.5,4.2],[3.5,3.5]],[[1,3],[0,3.5],[0.5,4.2],[1.5,3.5]],[[2.3,0],[2.7,0],[2.8,1],[2.2,1]],[[2.7,0],[3.3,-0.3],[3.2,0.5],[2.8,1]],[[1.7,0],[2.3,0],[2.2,1],[1.8,0.5]]], [4,5,8,10,11]));
    L.push(mk("Pagoda", [[[0,0],[44,0],[44,132],[0,132]],[[44,0],[132,0],[132,44],[44,44]],[[132,0],[220,0],[220,44]],[[132,0],[220,44],[132,44]],[[132,44],[220,44],[220,132],[132,132]],[[44,44],[132,44],[44,88]],[[132,44],[132,88],[44,88]],[[44,88],[132,88],[132,132],[44,132]]], [6]));
    L.push(mk("Lighthouse", [[[0,44],[132,44],[132,88],[0,88]],[[88,88],[132,88],[132,176],[88,176]],[[0,88],[88,88],[88,132],[0,132]],[[0,132],[88,132],[88,176],[0,176]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[132,0],[132,44],[44,44]]], []));
    L.push(mk("Bulldozer", [[[0,1.5],[3,1.5],[3,3],[0,3]],[[3,1],[4.5,1],[4.5,3],[3,3]],[[0,0.5],[1.5,0.5],[1.5,1.5],[0,1.5]],[[0.3,3],[1.2,3],[1.2,3.8],[0.3,3.8]],[[1.8,3],[2.7,3],[2.7,3.8],[1.8,3.8]],[[3.3,3],[4.2,3],[4.2,3.8],[3.3,3.8]],[[4.5,1.8],[5.5,2.5],[4.5,3]],[[ -0.5,2],[0,1.5],[0,3],[-0.5,2.8]],[[1.5,0.8],[2.5,0.8],[2.5,1.5],[1.5,1.5]],[[2.5,1],[3,1],[3,1.5],[2.5,1.5]]], [6,7]));
    L.push(mk("Butterfly", [[[176,0],[220,0],[176,132]],[[220,0],[220,132],[176,132]],[[44,88],[176,88],[176,132],[44,132]],[[44,0],[88,0],[88,88],[44,88]],[[88,0],[176,0],[176,44],[88,44]],[[88,44],[176,44],[176,88],[88,88]],[[0,0],[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,132]],[[0,44],[44,132],[0,132]]], [1,7]));
    L.push(mk("Tractor", [[[0.5,1],[3,1],[3,2.5],[0.5,2.5]],[[3,1.5],[4.2,1.5],[4.2,2.5],[3,2.5]],[[0.8,0],[2,0],[2,1],[0.8,1]],[[0,2.5],[1.2,2.5],[1.2,3.5],[0,3.5]],[[2.8,2.5],[4,2.5],[4,3.5],[2.8,3.5]],[[4.2,2],[5,2.2],[4.2,2.5]],[[2,0.3],[2.8,0.3],[2.8,1],[2,1]],[[0.2,0.8],[0.8,0.8],[0.8,1],[0.2,1]],[[1.2,2.5],[1.8,2.5],[1.5,3]],[[2.2,2.5],[2.8,2.5],[2.5,3]],[[0.5,3.5],[0.8,3.8],[0.2,3.8]]], [5,7,10]));
    L.push(mk("Phoenix", [[[0,44],[44,44],[44,220],[0,220]],[[44,176],[176,176],[176,220],[44,220]],[[44,44],[88,44],[88,176],[44,176]],[[88,44],[176,44],[176,88],[88,88]],[[88,88],[176,88],[176,176],[88,176]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[176,0],[176,44]],[[44,0],[176,44],[44,44]]], [7]));
    L.push(mk("Fortress", [[[88,88],[220,88],[220,132],[88,132]],[[0,88],[88,88],[88,132],[0,132]],[[88,0],[132,0],[132,88],[88,88]],[[0,0],[44,0],[0,88]],[[44,0],[44,88],[0,88]],[[44,0],[88,0],[88,88],[44,88]],[[132,0],[220,0],[220,44],[132,44]],[[132,44],[220,44],[220,88],[132,88]]], [4]));
    L.push(mk("Manta Ray", [[[0,44],[44,44],[44,132],[0,132]],[[44,44],[88,44],[44,132]],[[88,44],[88,132],[44,132]],[[88,44],[132,44],[88,132]],[[132,44],[132,132],[88,132]],[[0,0],[44,0],[44,44],[0,44]],[[44,0],[132,0],[132,44],[44,44]],[[0,132],[88,132],[88,176],[0,176]],[[88,132],[132,132],[132,176],[88,176]]], [1,2,3]));
    L.push(mk("Steam Train", [[[0,1.5],[1.5,1.5],[1.5,3],[0,3]],[[1.5,1.8],[4,1.8],[4,3],[1.5,3]],[[4,1.5],[5.5,1.5],[5.5,3],[4,3]],[[0.3,0.5],[1.2,0.5],[1.2,1.5],[0.3,1.5]],[[2,1],[3,1],[3,1.8],[2,1.8]],[[4.3,0.8],[5.2,0.8],[5.2,1.5],[4.3,1.5]],[[0.3,3],[1,3],[1,3.7],[0.3,3.7]],[[2,3],[2.7,3],[2.7,3.7],[2,3.7]],[[3.3,3],[4,3],[4,3.7],[3.3,3.7]],[[4.8,3],[5.5,3],[5.5,3.7],[4.8,3.7]],[[1.5,1.5],[2,1.5],[2,1.8],[1.5,1.8]],[[5.5,2],[6.2,2.3],[5.5,2.6]]], [4,11]));
    L.push(mk("Samurai", [[[0,0],[88,0],[88,44],[0,44]],[[88,0],[176,0],[176,44]],[[88,0],[176,44],[88,44]],[[0,44],[44,44],[44,132],[0,132]],[[44,44],[88,44],[88,132],[44,132]],[[88,44],[132,44],[132,132],[88,132]],[[132,44],[176,44],[176,132],[132,132]],[[176,0],[220,0],[220,44],[176,44]],[[176,44],[220,44],[220,132]],[[176,44],[220,132],[176,132]]], [1]));
    L.push(mk("Chameleon", [[[0.5,1.5],[3.5,1.5],[4,2.5],[0,2.5]],[[0,2.5],[4,2.5],[3.5,3.2],[0.5,3.2]],[[4,2.5],[5,2],[5.5,2.5],[4.8,3],[4,2.8]],[[0,2.5],[-0.8,2],[-0.5,2.8],[0.5,3.2]],[[0.8,3.2],[1.2,3.2],[1,4]],[[1.8,3.2],[2.2,3.2],[2,4]],[[2.8,3.2],[3.2,3.2],[3,4]],[[1,1.5],[1.8,0.8],[2.2,1.5]],[[2.2,1.5],[2.8,0.8],[3.4,1.5]],[[4.5,1.5],[5,2],[4.2,2.2]],[[ -0.5,2.8],[0,3.2],[-0.3,3.8]],[[5.5,2.5],[6,2.3],[5.8,2.8]]], [2,3,9,10,11]));
    L.push(mk("Spacecraft", [[[0,88],[88,88],[88,176],[0,176]],[[0,176],[88,176],[88,220],[0,220]],[[88,88],[176,88],[176,132],[88,132]],[[88,132],[176,132],[176,220],[88,220]],[[0,0],[44,0],[44,88],[0,88]],[[44,0],[88,0],[44,88]],[[88,0],[88,88],[44,88]],[[88,0],[176,0],[176,44]],[[88,0],[176,44],[88,44]],[[88,44],[176,44],[176,88],[88,88]]], [5,6,7]));
    L.push(mk("Mammoth", [[[0,0],[88,0],[88,44],[0,44]],[[88,44],[132,44],[132,132],[88,132]],[[0,44],[88,44],[88,88],[0,88]],[[0,88],[88,88],[88,132],[0,132]],[[132,44],[220,44],[132,88]],[[220,44],[220,88],[132,88]],[[132,88],[220,88],[220,132],[132,132]],[[88,0],[176,0],[176,44],[88,44]],[[176,0],[220,0],[220,44],[176,44]]], [4,5]));
    L.push(mk("Crane", [[[0,132],[88,132],[88,176],[0,176]],[[0,0],[88,0],[88,44],[0,44]],[[88,0],[132,0],[132,44],[88,44]],[[88,44],[132,44],[132,88],[88,88]],[[88,88],[132,88],[132,176],[88,176]],[[0,44],[44,44],[44,88],[0,88]],[[44,44],[88,44],[88,88],[44,88]],[[0,88],[44,88],[44,132],[0,132]],[[44,88],[88,88],[88,132],[44,132]]], []));
    L.push(mk("Pegasus", [[[132,0],[176,0],[176,132]],[[132,0],[176,132],[132,132]],[[0,0],[44,0],[44,132],[0,132]],[[44,0],[132,0],[132,44],[44,44]],[[0,132],[44,132],[44,220],[0,220]],[[44,132],[88,132],[88,220],[44,220]],[[88,132],[132,132],[132,220],[88,220]],[[132,132],[176,132],[176,220],[132,220]],[[44,44],[88,44],[44,132]],[[88,44],[88,132],[44,132]],[[88,44],[132,44],[132,132],[88,132]]], []));
    L.push(mk("Cathedral", [[[44,0],[132,0],[132,44],[44,44]],[[132,0],[176,0],[176,88],[132,88]],[[176,0],[220,0],[220,88],[176,88]],[[44,44],[88,44],[88,132],[44,132]],[[88,44],[132,44],[132,132],[88,132]],[[0,0],[44,0],[44,88],[0,88]],[[0,88],[44,88],[0,132]],[[44,88],[44,132],[0,132]],[[132,88],[176,88],[176,132],[132,132]],[[176,88],[220,88],[220,132]],[[176,88],[220,132],[176,132]]], [9]));
    L.push(mk("Scorpion 2", [[[1.5,1],[3.5,1],[4,2],[1,2]],[[1,2],[4,2],[3.5,3],[1.5,3]],[[3.5,1],[4.5,0.2],[5,1],[4,2]],[[4,2],[5,3],[4.5,3.8],[3.5,3]],[[1.5,1],[0.5,0.2],[0,1],[1,2]],[[1,2],[0,3],[0.5,3.8],[1.5,3]],[[2,3],[2.5,3],[2.2,4]],[[2.5,3],[3,3],[2.8,4]],[[2.2,0.2],[2.8,0.2],[2.5,1]],[[4.5,0.2],[5, -0.5],[5.2,0.2],[5,1]],[[0,1],[-0.2,0.2],[0.5, -0.5],[0.5,0.2]]], [2,3,4,5,9,10]));
    L.push(mk("Airship", [[[0,0],[44,0],[44,132],[0,132]],[[44,0],[176,0],[44,44]],[[176,0],[176,44],[44,44]],[[132,44],[176,44],[176,132]],[[132,44],[176,132],[132,132]],[[0,132],[88,132],[0,176]],[[88,132],[88,176],[0,176]],[[0,176],[88,176],[88,220],[0,220]],[[88,132],[176,132],[176,176],[88,176]],[[88,176],[176,176],[176,220],[88,220]],[[44,44],[88,44],[88,132],[44,132]],[[88,44],[132,44],[132,132],[88,132]]], [1,2,3,5,6]));
    L.push(mk("Knight", [[[44,88],[132,88],[132,132],[44,132]],[[44,0],[88,0],[88,88],[44,88]],[[88,0],[132,0],[132,88],[88,88]],[[0,0],[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,132],[0,132]],[[176,0],[220,0],[220,44],[176,44]],[[176,44],[220,44],[220,132],[176,132]],[[132,0],[176,0],[176,88],[132,88]],[[132,88],[176,88],[176,132],[132,132]]], []));
    L.push(mk("Lobster 2", [[[1,1.5],[4,1.5],[4.5,2.5],[0.5,2.5]],[[0.5,2.5],[4.5,2.5],[4,3.5],[1,3.5]],[[1,1.5],[0.2,0.8],[0,1.5],[0.5,2.5]],[[4,1.5],[4.8,0.8],[5,1.5],[4.5,2.5]],[[0.5,2.5],[-0.3,3],[0.2,3.8],[1,3.5]],[[4.5,2.5],[5.3,3],[4.8,3.8],[4,3.5]],[[1.5,3.5],[1.9,4.2],[1.3,4.2]],[[2.3,3.5],[2.7,4.2],[2.1,4.2]],[[3.1,3.5],[3.7,4.2],[3.1,4.2]],[[1.8,0.8],[2.2,0.8],[2,1.5]],[[2.8,0.8],[3.2,0.8],[3,1.5]]], [2,3,4,5,9,10]));
    L.push(mk("Observatory", [[[0,132],[88,132],[88,176],[0,176]],[[88,0],[176,0],[176,44]],[[88,0],[176,44],[88,44]],[[0,0],[88,0],[88,44],[0,44]],[[88,132],[176,132],[176,176],[88,176]],[[0,176],[44,176],[44,220],[0,220]],[[44,176],[176,176],[176,220],[44,220]],[[0,44],[88,44],[88,88],[0,88]],[[0,88],[88,88],[88,132],[0,132]],[[88,44],[132,44],[132,132],[88,132]],[[132,44],[176,44],[176,132],[132,132]]], [2]));
    L.push(mk("Trex", [[[88,0],[132,0],[132,88]],[[88,0],[132,88],[88,88]],[[132,0],[176,0],[176,88],[132,88]],[[176,0],[220,0],[220,44],[176,44]],[[176,44],[220,44],[220,132],[176,132]],[[0,0],[44,0],[44,44],[0,44]],[[0,44],[44,44],[44,132],[0,132]],[[44,0],[88,0],[88,44],[44,44]],[[44,44],[88,44],[88,132],[44,132]],[[88,88],[132,88],[132,132],[88,132]],[[132,88],[176,88],[176,132],[132,132]]], []));
    L.push(mk("Warship", [[[0,2],[5,2],[5.5,3],[ -0.5,3]],[[ -0.5,3],[5.5,3],[5,3.8],[0,3.8]],[[1,1],[2,1],[2,2],[1,2]],[[3,0.5],[4,0.5],[4,2],[3,2]],[[2,1.2],[3,1.2],[3,2],[2,2]],[[0.5,3.8],[1.2,3.8],[0.8,4.5]],[[2.2,3.8],[2.8,3.8],[2.5,4.5]],[[3.8,3.8],[4.5,3.8],[4.2,4.5]],[[4.5,1.2],[5,1.5],[4.5,2]],[[0,1.5],[0.5,1.2],[1,2],[0.5,2]],[[1.4,0.5],[1.6,0.5],[1.6,1],[1.4,1]]], [8,9,10]));
  }
  return L;
}

function buildAllLevels() {
  const all = [];
  const easy = easyLevels();
  const medium = mediumLevels();
  const hard = genPackLevels("hard");
  const very = genPackLevels("veryhard");
  const packs = [["easy", easy], ["medium", medium], ["hard", hard], ["veryhard", very]];
  for (const [packId, defs] of packs) {
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      all.push(makeLevel(packId, i, d.name, d.pieces));
    }
  }
  return all;
}

const LEVELS = buildAllLevels();
const LEVELS_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
const LEVELS_BY_PACK = Object.fromEntries(PACKS.map((p) => [p.id, LEVELS.filter((l) => l.pack === p.id)]));


/* ===================== persistence ===================== */
const PROG_KEY = "tangramProgressV2";
const LEGACY_PROG_KEYS = ["tangramProgress"];
const SETTINGS_KEY = "tangramSettings";

function loadJSON(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
function saveJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }

function clearLegacyProgress() {
  try {
    for (const k of LEGACY_PROG_KEYS) localStorage.removeItem(k);
    // reset old best tied to pre-campaign random/old progression
    localStorage.removeItem(META.bestKey);
  } catch {}
}

function defaultProgress() {
  return { version: PROG_VERSION, solved: {}, selectedPack: "easy", selectedLevel: LEVELS[0].id, hintUsed: {}, endlessBest: 0 };
}
function loadProgress() {
  const raw = loadJSON(PROG_KEY, null);
  if (!raw || typeof raw !== "object" || raw.version !== PROG_VERSION) {
    clearLegacyProgress();
    const fresh = defaultProgress();
    saveProgress(fresh);
    return fresh;
  }
  const p = raw;
  if (!p.solved || typeof p.solved !== "object") p.solved = {};
  if (!p.hintUsed || typeof p.hintUsed !== "object") p.hintUsed = {};
  if (!Number.isFinite(p.endlessBest)) p.endlessBest = 0;
  if (!PACK_BY_ID[p.selectedPack] && p.selectedPack !== "endless") p.selectedPack = "easy";
  if (p.selectedPack === "endless" || (typeof p.selectedLevel === "string" && p.selectedLevel.startsWith("endless-"))) {
    p.selectedPack = "endless";
    const n = parseInt(String(p.selectedLevel || "").replace("endless-", ""), 10);
    if (!Number.isFinite(n) || n < ENDLESS_START) p.selectedLevel = "endless-" + ENDLESS_START;
  } else if (!LEVELS_BY_ID[p.selectedLevel]) {
    p.selectedLevel = LEVELS[0].id;
  }
  return p;
}
function saveProgress(p) { saveJSON(PROG_KEY, p); }

function loadSettings() {
  const s = loadJSON(SETTINGS_KEY, {});
  return { showHints: s.showHints !== false };
}
function saveSettings(s) { saveJSON(SETTINGS_KEY, s); }

function isEndlessId(id) { return typeof id === "string" && id.startsWith("endless-"); }
function endlessNum(id) { const n = parseInt(String(id).replace("endless-", ""), 10); return Number.isFinite(n) ? n : ENDLESS_START; }
function getLevelById(id) {
  if (isEndlessId(id)) return getEndlessLevel(endlessNum(id));
  return LEVELS_BY_ID[id] || null;
}
function levelNumOf(level) {
  if (!level) return 1;
  if (level.pack === "endless") return level.levelNum || (ENDLESS_START + (level.index || 0));
  return (level.index || 0) + 1 + PACKS.filter((p) => p.id !== "endless").slice(0, PACKS.findIndex((p) => p.id === level.pack)).reduce((a, p) => a + (LEVELS_BY_PACK[p.id]?.length || 0), 0);
}
function campaignSolvedCount(progress) { return LEVELS.filter((l) => progress.solved[l.id]).length; }
function isCampaignComplete(progress) { return campaignSolvedCount(progress) >= CAMPAIGN_MAX; }

function packSolvedCount(packId, progress) {
  if (packId === "endless") return Math.max(0, progress.endlessBest || 0);
  return (LEVELS_BY_PACK[packId] || []).filter((l) => progress.solved[l.id]).length;
}
function isPackUnlocked(packId, progress) {
  const pack = PACK_BY_ID[packId];
  if (!pack || !pack.unlockAfter) return true;
  if (packId === "endless") return isCampaignComplete(progress);
  return packSolvedCount(pack.unlockAfter, progress) >= (LEVELS_BY_PACK[pack.unlockAfter] || []).length;
}
function isLevelUnlocked(level, progress) {
  if (!level) return false;
  if (level.pack === "endless") {
    if (!isCampaignComplete(progress)) return false;
    const n = level.levelNum || endlessNum(level.id);
    if (n <= ENDLESS_START) return true;
    return (progress.endlessBest || 0) >= (n - 1);
  }
  if (!isPackUnlocked(level.pack, progress)) return false;
  if (level.index === 0) return true;
  const prev = LEVELS_BY_PACK[level.pack][level.index - 1];
  return !!(prev && progress.solved[prev.id]);
}
function isLevelIdUnlocked(id, progress) {
  const l = getLevelById(id);
  return !!l && isLevelUnlocked(l, progress);
}

/* ===================== raster win check ===================== */
function rasterCheck(solPolys, placedPolys) {
  // Render silhouette and pieces on a grid; check coverage/overlap/outside.
  const all = solPolys.flat();
  const bb = bbox(all);
  const pad = 20;
  const scale = Math.min((RASTER - pad * 2) / Math.max(1, bb.w), (RASTER - pad * 2) / Math.max(1, bb.h));
  const ox = pad - bb.minX * scale + (RASTER - pad * 2 - bb.w * scale) / 2;
  const oy = pad - bb.minY * scale + (RASTER - pad * 2 - bb.h * scale) / 2;
  const W = RASTER, H = RASTER;
  const sil = new Uint8Array(W * H);
  const fill = new Int16Array(W * H);
  fill.fill(-1);

  function paint(poly, target, val) {
    const b = bbox(poly);
    const x0 = Math.max(0, Math.floor(b.minX * scale + ox));
    const x1 = Math.min(W - 1, Math.ceil(b.maxX * scale + ox));
    const y0 = Math.max(0, Math.floor(b.minY * scale + oy));
    const y1 = Math.min(H - 1, Math.ceil(b.maxY * scale + oy));
    const scaled = poly.map(([x, y]) => [x * scale + ox, y * scale + oy]);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        if (pointInPoly(xx + 0.5, yy + 0.5, scaled)) {
          const idx = yy * W + xx;
          if (target === "sil") { sil[idx] = 1; continue; }
          if (fill[idx] === -1) fill[idx] = val;
          else if (fill[idx] !== val && fill[idx] !== -2) {
            const prev = fill[idx];
            if (polysOverlap(placedPolys[prev], placedPolys[val])) fill[idx] = -2;
            // else edge-touching boundary pixel: keep first assignment
          }
        }
      }
    }
  }

  for (const p of solPolys) paint(p, "sil", 1);
  for (let i = 0; i < placedPolys.length; i++) paint(placedPolys[i], "fill", i);

  let silTotal = 0, covered = 0, outside = 0, overlap = 0;
  for (let i = 0; i < W * H; i++) {
    if (sil[i]) { silTotal++; if (fill[i] >= 0) covered++; }
    if (fill[i] >= 0 && !sil[i]) outside++;
    if (fill[i] === -2) overlap++;
  }
  const uncovered = silTotal - covered;
  const ok = silTotal > 0 && uncovered <= silTotal * 0.025 && outside <= silTotal * 0.025 && overlap === 0;
  return { ok, uncovered, outside, overlap, silTotal };
}

/* ===================== mount ===================== */
export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {}, category = META.category } = context;

  let destroyed = false;
  let progress = loadProgress();
  let settings = loadSettings();
  let level = getLevelById(progress.selectedLevel) || LEVELS[0];
  if (!isPackUnlocked(level.pack, progress)) level = LEVELS[0];
  if (!isLevelUnlocked(level, progress)) {
    if (level.pack === "endless") level = isCampaignComplete(progress) ? getEndlessLevel(Math.max(ENDLESS_START, (progress.endlessBest || 0) + 1)) : LEVELS[0];
    else level = (LEVELS_BY_PACK[level.pack] || []).find((l) => isLevelUnlocked(l, progress)) || LEVELS_BY_PACK[level.pack][0] || LEVELS[0];
  }

  let pieces = [];
  let selectedId = -1;
  let dragging = null;
  let moves = 0;
  let startMs = Date.now();
  let pauseAccum = 0;
  let pauseAt = 0;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let overOpen = false;
  let overTitle = "";
  let overBody = "";
  let hintFlash = null; // { id, until }
  let solvedNow = false;
  let bestScore = Number(localStorage.getItem(META.bestKey) || 0) || 0;
  let tickTimer = null;

  const ui = createGameShell(root, {
    prefix: "tg",
    boardClass: "tg-board",
    category,
    hud: { keys: { score: "score", best: "best", time: "time", moves: "moves", level: "level" } },
    info: [
      { raw: '<span class="gui-chip gui-chip">PACK <b data-hud="pack">Easy</b></span>' },
      { raw: '<span class="gui-chip gui-chip">HINTS <b data-hud="hints">3</b></span>' },
      { raw: '<span class="gui-chip gui-chip" data-hud="note">Arrange all pieces into the silhouette.</span>' },
    ],
    controls: [
      { label: "Rotate", icon: "rotateCw", attrs: ' data-act="rotate" aria-label="Rotate selected piece"' },
      { label: "Flip", icon: "arrowLeftRight", attrs: ' data-act="flip" aria-label="Flip selected piece"' },
      { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" aria-label="Undo last move"' },
      { label: "Reset", icon: "refresh", attrs: ' data-act="reset" aria-label="Reset level"' },
      { label: "Hint", icon: "lightbulb", attrs: ' data-act="hint" aria-label="Use hint"' },
    ],
    board: {
      type: "builder",
      build(board) {
        board.insertAdjacentHTML("beforeend", `
          <div class="tg-wrap">
            <div class="tg-play" data-play><canvas data-cv></canvas></div>
            <aside class="tg-side">
              <div class="tg-card"><h4>Packages</h4><div class="tg-packs" data-packs></div></div>
              <div class="tg-card"><h4>Levels</h4><div class="tg-levels" data-levels></div></div>
              <div class="tg-card">
                <h4>Selected Piece</h4>
                <div class="tg-sel" data-sel>Tap or click a piece to select it.</div>
                <p class="tg-note" style="margin-top:8px">Drag to move. Double-tap or R to rotate. F to flip. Hints highlight one correct piece position.</p>
              </div>
            </aside>
          </div>`);
        return { cv: board.querySelector("[data-cv]"), play: board.querySelector("[data-play]") };
      },
    },
    overlays: {
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "Goal", items: [
            "Fill the dark silhouette completely using every piece.",
            "Pieces cannot overlap, go outside the outline, or leave gaps.",
            "Any valid arrangement that fills the silhouette is accepted.",
          ] },
          { title: "Desktop", items: [
            '<span class="gui-kbd">Drag</span> to move a piece.',
            '<span class="gui-kbd">R</span> or Rotate button to rotate 45 degrees.',
            '<span class="gui-kbd">F</span> or Flip button for flippable pieces.',
            '<span class="gui-kbd">Ctrl/Cmd+Z</span> undo, <span class="gui-kbd">H</span> hint, <span class="gui-kbd">P</span> pause.',
          ] },
          { title: "Mobile", items: [
            "Drag pieces with touch.",
            "Double-tap a selected piece to rotate.",
            "Use Rotate/Flip/Undo/Reset/Hint buttons in the board controls.",
          ] },
          { title: "Rules", items: [
            "Easy pack allows 90-degree rotation steps; other packs allow 45-degree steps.",
            "Hints show the correct position of one unplaced piece. Max 3 per level.",
            "Complete a pack to unlock the next pack. Progress is saved locally.",
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
      cheats: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheat-close",
        cardActions: [
          { key: "cheatact", value: "solve", label: "Solve level" },
          { key: "cheatact", value: "unlock", label: "Unlock all packs" },
          { key: "cheatact", value: "resetprog", label: "Reset progress" },
        ],
        note: "Cheats are for testing and do not affect normal play rules.",
      },
      pause: { title: "Paused", primary: "Resume", primaryAction: "resume" },
      over: {
        title: '<span data-ov-title>Level Complete</span>',
        body: '<p class="tg-note" data-ov-body></p>',
        primary: "Next Level", primaryAction: "next",
        actions: [{ label: "Replay", attrs: ' data-act="replay"' }, { label: "Menu", attrs: ' data-act="menu"' }],
      },
    },
  });

  const cv = ui.cv;
  const ctx2d = cv.getContext("2d");
  const playEl = ui.play;
  const packsEl = ui.board.querySelector("[data-packs]");
  const levelsEl = ui.board.querySelector("[data-levels]");
  const selEl = ui.board.querySelector("[data-sel]");
  const noteEl = ui.board.querySelector('[data-hud="note"]');
  const packHudEl = ui.board.querySelector('[data-hud="pack"]');
  const hintsHudEl = ui.board.querySelector('[data-hud="hints"]');
  const ovTitleEl = ui.board.querySelector("[data-ov-title]");
  const ovBodyEl = ui.board.querySelector("[data-ov-body]");

  let hist = [];
  let view = { scale: 1, ox: 0, oy: 0, w: 800, h: 600 };
  let raf = 0;

  function currentPack() { return PACK_BY_ID[level.pack]; }
  function hintsUsed() { return progress.hintUsed[level.id] | 0; }
  function hintsLeft() { return Math.max(0, HINT_MAX - hintsUsed()); }
  function isFrozen() { return paused || helpOpen || cheatsOpen || overOpen; }
  function elapsedMs() { return (pauseAt || Date.now()) - startMs - pauseAccum; }
  function fmtTime(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

  function syncFreeze() {
    const frozen = isFrozen();
    if (frozen && !pauseAt) pauseAt = Date.now();
    if (!frozen && pauseAt) { pauseAccum += Date.now() - pauseAt; pauseAt = 0; }
  }

  function computeView() {
    const r = playEl.getBoundingClientRect();
    const w = Math.max(320, Math.floor(r.width));
    const h = Math.max(280, Math.floor(r.height));
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
      cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr);
      cv.style.width = w + "px"; cv.style.height = h + "px";
    }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bb = level.silhouetteBB;
    const margin = 40;
    const targetW = w * 0.52;
    const targetH = h * 0.62;
    const scale = Math.min(targetW / Math.max(1, bb.w), targetH / Math.max(1, bb.h));
    const silCx = w * 0.38;
    const silCy = h * 0.5;
    view = { scale, ox: silCx, oy: silCy, w, h, dpr };
  }

  function worldToScreen([x, y]) { return [x * view.scale + view.ox, y * view.scale + view.oy]; }
  function screenToWorld(sx, sy) { return [(sx - view.ox) / view.scale, (sy - view.oy) / view.scale]; }

  function trayPos(i, total) {
    const r = playEl.getBoundingClientRect();
    const w = Math.max(320, r.width), h = Math.max(280, r.height);
    const trayX = w * 0.8;
    const top = 50, bottom = h - 30;
    const step = (bottom - top) / Math.max(1, total);
    return screenToWorld(trayX, top + step * i + step * 0.5);
  }

  function resetLevel(keepTime = false) {
    hist = [];
    moves = 0;
    solvedNow = false;
    overOpen = false;
    hintFlash = null;
    selectedId = -1;
    if (!keepTime) { startMs = Date.now(); pauseAccum = 0; pauseAt = isFrozen() ? Date.now() : 0; }
    computeView();
    pieces = level.pieces.map((p, i) => {
      const [tx, ty] = trayPos(i, level.pieces.length);
      const spreadRot = (i * 2) % 8;
      return { ...clone(p), x: +tx.toFixed(2), y: +ty.toFixed(2), rot: spreadRot, flip: false, placed: false, inTray: true };
    });
    // Shuffle tray positions deterministically by level
    const seed = level.id.split("").reduce((a,c)=>a+c.charCodeAt(0),0);
    for (let i = pieces.length - 1; i > 0; i--) { const j = (seed * (i + 7) * 13) % (i + 1); const tmp = pieces[i].x; pieces[i].x = pieces[j].x; pieces[j].x = tmp; const tmpy = pieces[i].y; pieces[i].y = pieces[j].y; pieces[j].y = tmpy; }
    renderSide();
    render();
  }

  function pushHist() {
    hist.push({ pieces: clone(pieces.map(({id,shape,color,flippable,solution,...r})=>({id,x:r.x,y:r.y,rot:r.rot,flip:r.flip,placed:r.placed,inTray:r.inTray}))), moves, selectedId });
    if (hist.length > 60) hist.shift();
  }
  function undo() {
    if (isFrozen() || solvedNow) return;
    const h = hist.pop();
    if (!h) return;
    for (const s of h.pieces) { const p = pieces.find((x)=>x.id===s.id); if (p) Object.assign(p, {x:s.x,y:s.y,rot:s.rot,flip:s.flip,placed:s.placed,inTray:s.inTray}); }
    moves = h.moves; selectedId = h.selectedId;
    renderSide(); render();
  }

  function pieceWorldPoly(p) { return transformPoly(p.shape, p); }
  function placedPolys() { return pieces.map(pieceWorldPoly); }

  function isCorrectPlacement(p) {
    const sol = p.solution;
    const sameRotFlip = normRot(p.rot) === normRot(sol.rot) && !!p.flip === !!sol.flip;
    return sameRotFlip && dist(p.x, p.y, sol.x, sol.y) < SNAP_DIST;
  }

  function trySnap(p) {
    const sol = p.solution;
    const sameRotFlip = normRot(p.rot) === normRot(sol.rot) && !!p.flip === !!sol.flip;
    if (sameRotFlip && dist(p.x, p.y, sol.x, sol.y) < SNAP_DIST) {
      p.x = sol.x; p.y = sol.y; p.rot = normRot(sol.rot); p.flip = !!sol.flip; p.placed = true; p.inTray = false;
      return true;
    }
    // allow identical-shape swap: check other solutions with same shape area/verts count
    for (const other of level.pieces) {
      if (other.id === p.id) continue;
      const sameShape = other.shape.length === p.shape.length && Math.abs(polyArea(other.shape) - polyArea(p.shape)) < 1;
      if (!sameShape) continue;
      const occ = pieces.some((q) => q.id !== p.id && q.placed && dist(q.x,q.y,other.solution.x,other.solution.y)<2);
      if (occ) continue;
      if (normRot(p.rot) === normRot(other.solution.rot) && !!p.flip === !!other.solution.flip && dist(p.x,p.y,other.solution.x,other.solution.y) < SNAP_DIST) {
        p.x = other.solution.x; p.y = other.solution.y; p.rot = normRot(other.solution.rot); p.flip = !!other.solution.flip; p.placed = true; p.inTray = false;
        return true;
      }
    }
    p.placed = false;
    return false;
  }

  function checkWin() {
    const allPlaced = pieces.every((p) => !p.inTray);
    if (!allPlaced) return false;
    // overlap check
    const polys = pieces.map(pieceWorldPoly);
    for (let i=0;i<polys.length;i++) for (let j=i+1;j<polys.length;j++) if (polysOverlap(polys[i], polys[j])) return false;
    const res = rasterCheck(level.solPolys, polys);
    return res.ok;
  }

  function onWin() {
    if (solvedNow) return;
    solvedNow = true;
    overOpen = true;
    overTitle = level.pack === "endless" ? "Endless Level Complete" : "Level Complete";
    const pack = currentPack();
    progress.solved[level.id] = true;
    if (level.pack === "endless") {
      const n = level.levelNum || endlessNum(level.id);
      progress.endlessBest = Math.max(progress.endlessBest || 0, n);
      progress.selectedLevel = `endless-${n + 1}`;
      progress.selectedPack = "endless";
    } else {
      const solvedCount = packSolvedCount(pack.id, progress);
      const next = (LEVELS_BY_PACK[pack.id] || [])[level.index + 1] || null;
      if (next) {
        progress.selectedLevel = next.id;
      } else {
        const nextPack = PACKS[PACKS.findIndex((p) => p.id === pack.id) + 1];
        if (nextPack && nextPack.id === "endless" && isCampaignComplete(progress)) {
          progress.selectedLevel = `endless-${ENDLESS_START}`;
          progress.selectedPack = "endless";
        } else if (nextPack && isPackUnlocked(nextPack.id, progress)) {
          progress.selectedLevel = (LEVELS_BY_PACK[nextPack.id] || [])[0]?.id || progress.selectedLevel;
        }
      }
    }
    saveProgress(progress);
    // best score: simple score based on time+moves+hints
    const t = Math.max(1, Math.floor(elapsedMs() / 1000));
    const score = Math.max(100, 5000 - t * 5 - moves * 10 - hintsUsed() * 100);
    if (score > bestScore) { bestScore = score; try { localStorage.setItem(META.bestKey, String(bestScore)); } catch {} }

    let msg = "";
    if (level.pack === "endless") {
      const n = level.levelNum || endlessNum(level.id);
      msg = `Endless ${n} cleared. Your endless best is ${Math.max(progress.endlessBest || 0, n)}. Next: Endless ${n + 1}.`;
    } else {
      const solvedCount = packSolvedCount(pack.id, progress);
      const next = (LEVELS_BY_PACK[pack.id] || [])[level.index + 1] || null;
      const nextPack = PACKS[PACKS.findIndex((p) => p.id === pack.id) + 1];
      msg = `${pack.name}: ${solvedCount}/${(LEVELS_BY_PACK[pack.id] || []).length} solved.`;
      if (next) msg += ` Next: ${next.name}.`;
      else if (nextPack && nextPack.id === "endless" && isCampaignComplete(progress)) msg += " Campaign complete! Endless mode unlocked.";
      else if (nextPack && isPackUnlocked(nextPack.id, progress)) msg += ` ${nextPack.name} unlocked.`;
      else msg += " Pack complete!";
    }
    overBody = msg;
    ovTitleEl.textContent = overTitle;
    ovBodyEl.textContent = overBody;
    ui.show("over");
    renderSide(); render();
  }

  function renderSide() {
    packsEl.innerHTML = PACKS.map((p) => {
      const unlocked = isPackUnlocked(p.id, progress);
      const on = p.id === level.pack ? " is-on" : "";
      let small = "Locked";
      if (unlocked) {
        if (p.id === "endless") {
          const best = Math.max(0, progress.endlessBest || 0);
          small = best >= ENDLESS_START ? `Best ${best}` : "From 101+";
        } else {
          const solved = packSolvedCount(p.id, progress);
          const total = (LEVELS_BY_PACK[p.id] || []).length;
          small = `${solved}/${total} solved`;
        }
      }
      return `<button type="button" class="tg-pack${on}" data-pack="${p.id}" ${unlocked ? "" : "disabled"}>${p.name}<small>${small}</small></button>`;
    }).join("");

    if (level.pack === "endless") {
      const curN = level.levelNum || endlessNum(level.id);
      const best = Math.max(0, progress.endlessBest || 0);
      const start = Math.max(ENDLESS_START, curN - 2);
      const btns = [];
      for (let n = start; n <= curN + 4; n++) {
        const unlocked = n <= ENDLESS_START ? true : best >= (n - 1);
        const solved = best >= n || !!progress.solved[`endless-${n}`];
        const cur = n === curN ? " is-cur" : "";
        const lock = !unlocked ? " is-lock" : "";
        const done = solved ? " is-solved" : "";
        btns.push(`<button type="button" class="tg-lvl${cur}${lock}${done}" data-level="endless-${n}" ${unlocked ? "" : "disabled"} aria-label="Level ${n}${solved ? " solved" : ""}">${n}</button>`);
      }
      levelsEl.innerHTML = `<div style="grid-column:1/-1;font-size:12px;color:var(--gui-muted);margin-bottom:2px">Endless campaign: procedural silhouettes, deterministic by level number.</div>${btns.join("")}`;
    } else {
      levelsEl.innerHTML = (LEVELS_BY_PACK[level.pack] || []).map((l) => {
        const unlocked = isLevelUnlocked(l, progress);
        const solved = !!progress.solved[l.id];
        const cur = l.id === level.id ? " is-cur" : "";
        const lock = !unlocked ? " is-lock" : "";
        const done = solved ? " is-solved" : "";
        return `<button type="button" class="tg-lvl${cur}${lock}${done}" data-level="${l.id}" ${unlocked ? "" : "disabled"} aria-label="Level ${l.index + 1}${solved ? " solved" : ""}">${l.index + 1}</button>`;
      }).join("");
    }
    updateHud();
    updateSel();
  }

  function updateHud() {
    const lvlNum = level.pack === "endless" ? (level.levelNum || endlessNum(level.id)) : (level.index + 1);
    ui.setChip("level", lvlNum);
    ui.setChip("score", progress.solved[level.id] ? "Solved" : "—");
    ui.setChip("best", bestScore || "—");
    ui.setChip("time", fmtTime(elapsedMs()));
    ui.setChip("moves", moves);
    if (packHudEl) packHudEl.textContent = currentPack().name;
    if (hintsHudEl) hintsHudEl.textContent = String(hintsLeft());
    if (noteEl) noteEl.textContent = solvedNow ? "Level complete." : "Arrange all pieces into the silhouette.";
  }

  function updateSel() {
    const p = pieces.find((x) => x.id === selectedId);
    if (!p) { selEl.innerHTML = "Tap or click a piece to select it."; return; }
    const flipNote = p.flippable ? "Flippable" : "Not flippable";
    selEl.innerHTML = `<b>Piece ${p.id + 1}</b><br>${flipNote} · Rotation ${normRot(p.rot) * 45}°${p.flip ? " · Flipped" : ""}`;
  }

  function render() {
    if (destroyed) return;
    computeView();
    const W = view.w, H = view.h;
    ctx2d.clearRect(0, 0, W, H);

    // tray area
    ctx2d.save();
    ctx2d.fillStyle = "rgba(255,255,255,0.35)";
    const trayX = W * 0.68;
    ctx2d.fillRect(trayX, 10, W - trayX - 10, H - 20);
    ctx2d.strokeStyle = "rgba(148,163,184,0.25)";
    ctx2d.lineWidth = 1;
    ctx2d.strokeRect(trayX, 10, W - trayX - 10, H - 20);
    ctx2d.fillStyle = "rgba(100,116,139,0.7)";
    ctx2d.font = "12px sans-serif";
    ctx2d.fillText("Pieces", trayX + 12, 28);
    ctx2d.restore();

    // silhouette
    ctx2d.save();
    for (const sp of level.solPolys) {
      const poly = sp.map(worldToScreen);
      drawPoly(ctx2d, poly, "rgba(30,41,59,0.18)", "rgba(30,41,59,0.55)", 2.5);
    }
    ctx2d.restore();

    // hint flash
    if (hintFlash && hintFlash.until > Date.now()) {
      const p = pieces.find((x) => x.id === hintFlash.id);
      if (p) {
        const solPoly = transformPoly(p.shape, p.solution).map(worldToScreen);
        drawPoly(ctx2d, solPoly, "rgba(250,204,21,0.25)", "rgba(234,179,8,0.95)", 3);
      }
    }

    // pieces
    const drawList = pieces.map((p, i) => ({ p, i, sel: p.id === selectedId }));
    drawList.sort((a,b) => (a.sel?1:0) - (b.sel?1:0));
    for (const { p, sel } of drawList) {
      const poly = pieceWorldPoly(p).map(worldToScreen);
      const fill = p.placed ? p.color : p.color;
      ctx2d.save();
      ctx2d.globalAlpha = p.placed ? 0.95 : 0.92;
      drawPoly(ctx2d, poly, fill, sel ? "#111827" : "rgba(255,255,255,0.9)", sel ? 3 : 1.5);
      if (sel) {
        // selection handle
        const c = worldToScreen([p.x, p.y]);
        ctx2d.fillStyle = "#111827";
        ctx2d.beginPath(); ctx2d.arc(c[0], c[1], 4, 0, Math.PI*2); ctx2d.fill();
      }
      ctx2d.restore();
    }

    updateHud();
  }

  function screenPos(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function pickPiece(sx, sy) {
    const [wx, wy] = screenToWorld(sx, sy);
    // topmost first: selected last, then reverse draw order
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      const poly = pieceWorldPoly(p);
      if (pointInPoly(wx, wy, poly)) return p;
    }
    return null;
  }

  function rotateSelected(dir = 1) {
    if (isFrozen() || solvedNow) return;
    const p = pieces.find((x) => x.id === selectedId);
    if (!p) return;
    pushHist();
    const step = currentPack().rotStep || 1;
    p.rot = normRot(p.rot + dir * step);
    p.placed = false;
    moves++;
    trySnap(p);
    updateSel(); render();
    if (checkWin()) onWin();
  }

  function flipSelected() {
    if (isFrozen() || solvedNow) return;
    const p = pieces.find((x) => x.id === selectedId);
    if (!p || !p.flippable) return;
    pushHist();
    p.flip = !p.flip;
    p.placed = false;
    moves++;
    trySnap(p);
    updateSel(); render();
    if (checkWin()) onWin();
  }

  function useHint() {
    if (isFrozen() || solvedNow) return;
    if (hintsLeft() <= 0) { if (noteEl) noteEl.textContent = "No hints left for this level."; return; }
    // find an unplaced/incorrect piece
    const candidate = pieces.find((p) => !isCorrectPlacement(p));
    if (!candidate) return;
    progress.hintUsed[level.id] = hintsUsed() + 1;
    saveProgress(progress);
    hintFlash = { id: candidate.id, until: Date.now() + 2200 };
    selectedId = candidate.id;
    updateSel(); renderSide(); render();
  }

  function resetCurrent() {
    if (isFrozen()) { paused = false; helpOpen = false; cheatsOpen = false; overOpen = false; ui.hide("pause"); ui.hide("help"); ui.hide("cheats"); ui.hide("over"); syncFreeze(); }
    resetLevel(false);
  }

  function loadLevel(id) {
    const l = getLevelById(id);
    if (!l) return;
    if (!isLevelUnlocked(l, progress)) return;
    level = l;
    progress.selectedPack = l.pack;
    progress.selectedLevel = l.id;
    saveProgress(progress);
    paused = false; helpOpen = false; cheatsOpen = false; overOpen = false;
    ui.hide("pause"); ui.hide("help"); ui.hide("cheats"); ui.hide("over");
    syncFreeze();
    resetLevel(false);
  }

  function nextLevel() {
    if (level.pack === "endless") {
      const n = (level.levelNum || endlessNum(level.id)) + 1;
      loadLevel(`endless-${n}`);
      return;
    }
    const list = LEVELS_BY_PACK[level.pack] || [];
    const next = list[level.index + 1];
    if (next) { loadLevel(next.id); return; }
    const pIdx = PACKS.findIndex((p) => p.id === level.pack);
    const nextPack = PACKS[pIdx + 1];
    if (nextPack) {
      if (nextPack.id === "endless") {
        if (isCampaignComplete(progress)) loadLevel(`endless-${ENDLESS_START}`);
        else loadLevel(level.id);
        return;
      }
      if (isPackUnlocked(nextPack.id, progress)) { loadLevel((LEVELS_BY_PACK[nextPack.id] || [])[0].id); return; }
    }
    if (isCampaignComplete(progress)) { loadLevel(`endless-${ENDLESS_START}`); return; }
    loadLevel(level.id);
  }

  function showOverlay(name) {
    if (name === "help") { helpOpen = true; cheatsOpen = false; paused = false; }
    if (name === "cheats") { cheatsOpen = true; helpOpen = false; paused = false; }
    if (name === "pause") { paused = true; helpOpen = false; cheatsOpen = false; }
    syncFreeze();
    ui.show("help"); ui.hide("help");
    ui.show("cheats"); ui.hide("cheats");
    ui.show("pause"); ui.hide("pause");
    ui.show("over"); ui.hide("over");
    if (helpOpen) ui.show("help");
    if (cheatsOpen) ui.show("cheats");
    if (paused) ui.show("pause");
    if (overOpen) { ovTitleEl.textContent = overTitle; ovBodyEl.textContent = overBody; ui.show("over"); }
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", active: paused });
    render();
  }
  function hideOverlay(name) {
    if (name === "help") helpOpen = false;
    if (name === "cheats") cheatsOpen = false;
    if (name === "pause") paused = false;
    if (name === "over") overOpen = false;
    syncFreeze();
    ui.hide(name);
    ui.setButton("pause", { label: paused ? "Resume" : "Pause", icon: paused ? "play" : "pause", active: paused });
    render();
  }
  function toggleOverlay(name) {
    const isOpen = (name === "help" && helpOpen) || (name === "cheats" && cheatsOpen) || (name === "pause" && paused);
    if (isOpen) hideOverlay(name); else showOverlay(name);
  }

  function closeAllTransient() {
    helpOpen = false; cheatsOpen = false; paused = false;
    syncFreeze();
    ui.hide("help"); ui.hide("cheats"); ui.hide("pause");
    ui.setButton("pause", { label: "Pause", icon: "pause", active: false });
  }

  // ---- pointer drag ----
  let lastTap = { t: 0, id: -1 };
  function onPointerDown(e) {
    if (destroyed) return;
    if (e.button !== undefined && e.button !== 0) return;
    const t = e.target;
    if (t && t.closest && t.closest(".gui-board-top,[data-ov],button")) return;
    if (isFrozen() || solvedNow) return;
    const pos = screenPos(e);
    const p = pickPiece(pos.x, pos.y);
    if (!p) { selectedId = -1; updateSel(); render(); return; }
    selectedId = p.id;
    const now = Date.now();
    if (lastTap.id === p.id && now - lastTap.t < 320) {
      rotateSelected(1);
      lastTap = { t: 0, id: -1 };
      return;
    }
    lastTap = { t: now, id: p.id };
    pushHist();
    const [wx, wy] = screenToWorld(pos.x, pos.y);
    dragging = { id: p.id, dx: p.x - wx, dy: p.y - wy, moved: false, sx: pos.x, sy: pos.y };
    p.inTray = false; p.placed = false;
    // bring to end
    pieces = pieces.filter((x) => x.id !== p.id).concat([p]);
    playEl.setPointerCapture?.(e.pointerId);
    updateSel(); render();
  }
  function onPointerMove(e) {
    if (!dragging) return;
    const p = pieces.find((x) => x.id === dragging.id);
    if (!p) return;
    const pos = screenPos(e);
    if (Math.abs(pos.x - dragging.sx) + Math.abs(pos.y - dragging.sy) > 4) dragging.moved = true;
    const [wx, wy] = screenToWorld(pos.x, pos.y);
    p.x = wx + dragging.dx;
    p.y = wy + dragging.dy;
    render();
  }
  function onPointerUp(e) {
    if (!dragging) return;
    const p = pieces.find((x) => x.id === dragging.id);
    dragging = null;
    if (!p) return;
    if (!p.moved && false) {}
    moves++;
    trySnap(p);
    updateSel(); render();
    if (checkWin()) onWin();
  }

  // ---- clicks / UI ----
  function handleClick(e) {
    if (destroyed) return;
    const t = e.target;
    if (!t || !t.closest) return;

    const packBtn = t.closest("[data-pack]");
    if (packBtn) {
      const pid = packBtn.dataset.pack;
      if (!isPackUnlocked(pid, progress)) return;
      progress.selectedPack = pid;
      if (pid === "endless") {
        const n = Math.max(ENDLESS_START, (progress.endlessBest || ENDLESS_START - 1) + 1);
        loadLevel(`endless-${n}`);
        return;
      }
      const first = (LEVELS_BY_PACK[pid] || []).find((l) => isLevelUnlocked(l, progress)) || (LEVELS_BY_PACK[pid] || [])[0];
      if (first) loadLevel(first.id);
      return;
    }
    const lvlBtn = t.closest("[data-level]");
    if (lvlBtn) { loadLevel(lvlBtn.dataset.level); return; }

    const act = t.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "rotate") rotateSelected(1);
      else if (a === "flip") flipSelected();
      else if (a === "undo") undo();
      else if (a === "reset") resetCurrent();
      else if (a === "hint") useHint();
      else if (a === "replay") { overOpen = false; ui.hide("over"); syncFreeze(); resetLevel(false); }
      else if (a === "menu") { overOpen = false; ui.hide("over"); syncFreeze(); renderSide(); render(); }
      return;
    }

    const cheatAct = t.closest("[data-cheatact]");
    if (cheatAct) {
      const v = cheatAct.dataset.cheatact;
      if (v === "solve") {
        if (!solvedNow) {
          pushHist();
          for (const p of pieces) { Object.assign(p, clone(p.solution), { placed: true, inTray: false }); }
          renderSide(); render(); if (checkWin()) onWin();
        }
      } else if (v === "unlock") {
        for (const l of LEVELS) progress.solved[l.id] = true;
        progress.endlessBest = Math.max(progress.endlessBest || 0, ENDLESS_START - 1);
        saveProgress(progress); renderSide(); render();
      } else if (v === "resetprog") {
        progress = defaultProgress(); saveProgress(progress); bestScore = 0; try { localStorage.removeItem(META.bestKey); } catch {} loadLevel("easy-1");
      }
      return;
    }

    const uiAct = t.closest("[data-ui-action]");
    if (uiAct) {
      const a = uiAct.dataset.uiAction;
      if (a === "help") toggleOverlay("help");
      else if (a === "cheats") toggleOverlay("cheats");
      else if (a === "pause") toggleOverlay("pause");
      else if (a === "restart") resetCurrent();
      else if (a === "exit") onExit();
      else if (a === "help-close") hideOverlay("help");
      else if (a === "cheat-close") hideOverlay("cheats");
      else if (a === "resume") hideOverlay("pause");
      else if (a === "next") { hideOverlay("over"); nextLevel(); }
      return;
    }
  }

  function handleKey(e) {
    if (destroyed || !root.isConnected) return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); undo(); }
      return;
    }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
    const k = e.key.toLower();
    const code = e.code;

    if (code === "KeyH") { toggleOverlay("help"); e.preventDefault(); return; }
    if (helpOpen) { if (code === "Escape" || code === "Enter") { hideOverlay("help"); e.preventDefault(); } return; }
    if (code === "KeyC") { toggleOverlay("cheats"); e.preventDefault(); return; }
    if (cheatsOpen) { if (code === "Escape" || code === "Enter") { hideOverlay("cheats"); e.preventDefault(); } return; }
    if (code === "KeyP") { toggleOverlay("pause"); e.preventDefault(); return; }
    if (code === "Escape") { if (paused) hideOverlay("pause"); else if (overOpen) { /* no-op */ } else showOverlay("pause"); e.preventDefault(); return; }
    if (isFrozen() || solvedNow) return;
    if (code === "KeyR") { rotateSelected(1); e.preventDefault(); }
    else if (code === "KeyF") { flipSelected(); e.preventDefault(); }
  }

  playEl.addEventListener("pointerdown", onPointerDown);
  playEl.addEventListener("pointermove", onPointerMove);
  playEl.addEventListener("pointerup", onPointerUp);
  playEl.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { computeView(); render(); }) : null;
  if (ro) ro.observe(playEl);
  window.addEventListener("resize", () => { computeView(); render(); }, { passive: true });

  tickTimer = setInterval(() => { if (!destroyed && !isFrozen()) updateHud(); }, 500);

  // init
  resetLevel(false);
  // show help on first visit
  const seenKey = "tangramHelpSeen";
  let seen = false; try { seen = localStorage.getItem(seenKey) === "1"; } catch {}
  if (!seen) { try { localStorage.setItem(seenKey, "1"); } catch {} showOverlay("help"); }

  return {
    destroy() {
      destroyed = true;
      clearInterval(tickTimer);
      if (ro) ro.disconnect();
      playEl.removeEventListener("pointerdown", onPointerDown);
      playEl.removeEventListener("pointermove", onPointerMove);
      playEl.removeEventListener("pointerup", onPointerUp);
      playEl.removeEventListener("pointercancel", onPointerUp);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      removeGameStyle(META.id);
      root.classList.remove("tg-app");
    },
  };
}
