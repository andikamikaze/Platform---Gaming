/*
  Nuts Sort - sorting puzzle: bolts hold nuts (capacity 4). Tap a bolt to pick
  its TOP nut, tap another bolt with free space to place it (any color, any
  bolt). Win when every color is gathered on one bolt.
  100 handcrafted campaign levels are stored as static literals below; level
  101+ uses a deterministic, solver-validated endless generator.
  Solo only. Progress: nutsSortCampaignV1 (schema 1).
*/
import { iconSVG } from "../JS/icons.js";
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "nuts-sort",
  name: "Nuts Sort",
  category: "puzzle",
  catLabel: "Puzzle",
  desc: "Sort nuts onto bolts: tap a bolt to pick its top nut, then tap another bolt with free space. 100 handcrafted campaign levels, then endless 101+.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M24 4v40"/><path d="M15 10h18l-3 6H18z"/><path d="M15 22h18l-3 6H18z"/><path d="M15 34h18l-3 6H18z"/></svg>',
  bg: ["#dbeafe", "#3b82f6"],
  bestKey: "nutsSortBest",
};

/* ---------------- konfigurasi campaign / penyimpanan ---------------- */

const STORAGE_KEY = "nutsSortCampaignV1";
const SETTINGS_KEY = "nutsSortSettingsV1";
/* Game baru: key lama (jika ada dari versi eksperimen) dibersihkan agar tidak bocor. */
const LEGACY_STORAGE_KEYS = ["nutsSortProgress", "nutsSortProgressV1", "nutsSortLevel", "nutsSortBestLevel", "nutsSortCampaign"];
const SCHEMA = 1;

const CAP = 4;              // kapasitas tiap baut
const MAX_COLORS = 16;
const HINTS_PER_LEVEL = 3;

/* Palet 16 warna + simbol untuk mode colorblind. */
const NUT_COLORS = [
  { name: "Red", hex: "#ef4444", sym: "●" },
  { name: "Orange", hex: "#f97316", sym: "▲" },
  { name: "Yellow", hex: "#facc15", sym: "■" },
  { name: "Lime", hex: "#84cc16", sym: "◆" },
  { name: "Green", hex: "#16a34a", sym: "★" },
  { name: "Teal", hex: "#0d9488", sym: "♥" },
  { name: "Cyan", hex: "#06b6d4", sym: "✚" },
  { name: "Blue", hex: "#3b82f6", sym: "◉" },
  { name: "Indigo", hex: "#4f46e5", sym: "◼" },
  { name: "Purple", hex: "#9333ea", sym: "✦" },
  { name: "Magenta", hex: "#d946ef", sym: "⬟" },
  { name: "Pink", hex: "#f472b6", sym: "◒" },
  { name: "Rose", hex: "#e11d48", sym: "⌗" },
  { name: "Brown", hex: "#92400e", sym: "☰" },
  { name: "Gray", hex: "#64748b", sym: "◐" },
  { name: "Navy", hex: "#1e293b", sym: "◗" },
];

/* ================= aturan murni (tanpa DOM) ================= */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

const cloneBolts = (bolts) => bolts.map((b) => b.slice());

/* Kunci kanonik: urutan baut tidak penting. */
const stateKey = (bolts) => bolts.map((b) => b.join(",")).sort().join("|");

function isDoneBolt(b, per = CAP) {
  return b.length === per && b.every((v) => v === b[0]);
}

function isSolved(bolts, per = CAP) {
  const seen = new Set();
  for (const b of bolts) {
    if (!b.length) continue;
    if (b.some((v) => v !== b[0])) return false;
    if (b.length !== per) return false;
    if (seen.has(b[0])) return false;
    seen.add(b[0]);
  }
  return true;
}

function legalMoves(bolts) {
  const out = [];
  for (let s = 0; s < bolts.length; s++) {
    const src = bolts[s];
    if (!src.length) continue;
    for (let d = 0; d < bolts.length; d++) {
      if (s === d) continue;
      if (bolts[d].length >= CAP) continue;
      out.push([s, d]);
    }
  }
  return out;
}

const hasLegalMove = (bolts) => legalMoves(bolts).length > 0;

function applyMove(bolts, s, d) {
  const next = cloneBolts(bolts);
  next[d].push(next[s].pop());
  return next;
}

function applySolution(bolts, path) {
  let b = cloneBolts(bolts);
  for (const [s, d] of path) b = applyMove(b, s, d);
  return b;
}

/* Heuristik admissible: tiap warna minimal (per - mur terbanyak di satu baut). */
function nutHeuristic(bolts, per) {
  const colors = new Set();
  for (const b of bolts) for (const v of b) colors.add(v);
  let h = 0;
  for (const c of colors) {
    let mx = 0;
    for (const b of bolts) {
      let n = 0;
      for (const v of b) if (v === c) n++;
      if (n > mx) mx = n;
    }
    h += per - mx;
  }
  return h;
}

/* Gerakan untuk solver: jangan bongkar baut yang sudah selesai. */
function solverMoves(bolts, per) {
  const out = [];
  for (let s = 0; s < bolts.length; s++) {
    const src = bolts[s];
    if (!src.length || isDoneBolt(src, per)) continue;
    for (let d = 0; d < bolts.length; d++) {
      if (d === s || bolts[d].length >= CAP) continue;
      out.push([s, d]);
    }
  }
  return out;
}

/*
  Beam search deterministik dengan heuristik. Lebih andal dari DFS murni untuk
  papan besar (16 warna). Mengembalikan [[s,d],...] atau null.
*/
function solve(start, opts = {}) {
  const per = opts.nutsPerColor || CAP;
  const width = opts.width || 40;
  const maxDepth = opts.maxDepth || 200;
  const startB = cloneBolts(start);
  if (isSolved(startB, per)) return [];
  let layer = [{ b: startB, p: [] }];
  const seen = new Set([stateKey(startB)]);
  for (let depth = 0; depth < maxDepth; depth++) {
    const cand = [];
    for (const node of layer) {
      for (const [s, d] of solverMoves(node.b, per)) {
        const nx = applyMove(node.b, s, d);
        const k = stateKey(nx);
        if (seen.has(k)) continue;
        seen.add(k);
        const p = node.p.concat([[s, d]]);
        if (isSolved(nx, per)) return p;
        cand.push({ b: nx, h: nutHeuristic(nx, per), p });
      }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a.h - b.h);
    layer = cand.slice(0, width);
  }
  return null;
}

/* Panjang tiap baut saat start: total mur dibagi rata, tiap baut min 1. */
function boltLengths(nonEmpty, total, cap) {
  const lens = Array(nonEmpty).fill(cap);
  let deficit = nonEmpty * cap - total;
  let i = 0, guard = 0;
  while (deficit > 0 && guard++ < 10000) {
    const k = i % nonEmpty;
    if (lens[k] > 1) { lens[k]--; deficit--; }
    i++;
  }
  return lens;
}

function fallbackStart(colors, per, nonEmpty, emptyBolts, rng) {
  const out = [];
  for (let c = 0; c < colors; c++) out.push(Array(per).fill(c));
  while (out.length < nonEmpty) out.push([]);
  for (let e = 0; e < emptyBolts; e++) out.push([]);
  for (let k = 0; k < colors * per * 2; k++) {
    const a = Math.floor(rng() * nonEmpty), b = Math.floor(rng() * nonEmpty);
    if (a === b || !out[a].length || !out[b].length) continue;
    const ia = Math.floor(rng() * out[a].length), ib = Math.floor(rng() * out[b].length);
    const t = out[a][ia]; out[a][ia] = out[b][ib]; out[b][ib] = t;
  }
  return out;
}

/*
  Bangun susunan awal deterministik dari spec level:
  { colors, nutsPerColor, bolts (total baut), emptyBolts, seed }.
  Ditolak jika sudah selesai / ada baut jadi / terlalu banyak baut seragam.
*/
function makeStart(spec) {
  const colors = Math.max(1, spec.colors | 0);
  const per = Math.max(1, Math.min(CAP, spec.nutsPerColor || CAP));
  const emptyBolts = Math.max(0, spec.emptyBolts | 0);
  const totalBolts = Math.max(colors + emptyBolts, spec.bolts | 0);
  const nonEmpty = totalBolts - emptyBolts;
  const total = colors * per;
  const rng = mulberry32((spec.seed >>> 0) || 1);
  const lens = boltLengths(nonEmpty, total, CAP);
  const minMixed = Math.ceil(nonEmpty * 0.7);

  for (let attempt = 0; attempt < 500; attempt++) {
    const pool = [];
    for (let c = 0; c < colors; c++) for (let k = 0; k < per; k++) pool.push(c);
    shuffleInPlace(pool, rng);
    const out = [];
    let idx = 0;
    for (const len of lens) { out.push(pool.slice(idx, idx + len)); idx += len; }
    for (let e = 0; e < emptyBolts; e++) out.push([]);
    if (isSolved(out, per)) continue;
    if (out.some((b) => b.length === per && b.every((v) => v === b[0]))) continue;
    const mixed = out.filter((b) => new Set(b).size > 1).length;
    if (mixed < minMixed) continue;
    return out;
  }
  return fallbackStart(colors, per, nonEmpty, emptyBolts, rng);
}

/* ================= 100 level campaign (statis) ================= */

const LEVELS = [
{ id: 1, name: "First Bolt", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 16, timeLimitSec: 0, seed: 2654435761, par: 6 },
  { id: 2, name: "Loose Nut", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 24, timeLimitSec: 0, seed: 1013904226, par: 9 },
  { id: 3, name: "Brass Basics", colors: 3, nutsPerColor: 4, bolts: 5, emptyBolts: 2, moveLimit: 26, timeLimitSec: 0, seed: 3668339987, par: 10 },
  { id: 4, name: "Twist & Turn", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 39, timeLimitSec: 0, seed: 2027808452, par: 15 },
  { id: 5, name: "Tight Fit", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 26, timeLimitSec: 0, seed: 387276917, par: 10 },
  { id: 6, name: "Mixed Metal", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 34, timeLimitSec: 0, seed: 3041712678, par: 13 },
  { id: 7, name: "Short Thread", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 34, timeLimitSec: 0, seed: 1401181143, par: 13 },
  { id: 8, name: "Spanner Ready", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 42, timeLimitSec: 0, seed: 4055616904, par: 16 },
  { id: 9, name: "Bench Test", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 39, timeLimitSec: 0, seed: 2415085369, par: 15 },
  { id: 10, name: "First Torque", colors: 4, nutsPerColor: 4, bolts: 6, emptyBolts: 2, moveLimit: 32, timeLimitSec: 0, seed: 774553834, par: 12 },
  { id: 11, name: "Five Shades", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 42, timeLimitSec: 0, seed: 3428989595, par: 18 },
  { id: 12, name: "Copper Coil", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 35, timeLimitSec: 0, seed: 1788458060, par: 15 },
  { id: 13, name: "Hex Head", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 37, timeLimitSec: 0, seed: 147926525, par: 16 },
  { id: 14, name: "Spring Load", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 46, timeLimitSec: 0, seed: 2802362286, par: 20 },
  { id: 15, name: "Washer Woes", colors: 5, nutsPerColor: 4, bolts: 7, emptyBolts: 2, moveLimit: 44, timeLimitSec: 0, seed: 1161830751, par: 19 },
  { id: 16, name: "Six Pack", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 56, timeLimitSec: 0, seed: 3816266512, par: 24 },
  { id: 17, name: "Rusty Stack", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 63, timeLimitSec: 0, seed: 2175734977, par: 27 },
  { id: 18, name: "Lock Washer", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 49, timeLimitSec: 0, seed: 535203442, par: 21 },
  { id: 19, name: "Socket Set", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 46, timeLimitSec: 0, seed: 3189639203, par: 20 },
  { id: 20, name: "Seven Bolts", colors: 6, nutsPerColor: 4, bolts: 8, emptyBolts: 2, moveLimit: 58, timeLimitSec: 0, seed: 1549107668, par: 25 },
  { id: 21, name: "Gear Grind", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 65, timeLimitSec: 0, seed: 4203543429, par: 28 },
  { id: 22, name: "Chrome Line", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 63, timeLimitSec: 0, seed: 2563011894, par: 27 },
  { id: 23, name: "Ratchet Run", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 76, timeLimitSec: 0, seed: 922480359, par: 33 },
  { id: 24, name: "Iron Grip", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 69, timeLimitSec: 0, seed: 3576916120, par: 30 },
  { id: 25, name: "Workbench", colors: 7, nutsPerColor: 4, bolts: 9, emptyBolts: 2, moveLimit: 72, timeLimitSec: 0, seed: 1936384585, par: 31 },
  { id: 26, name: "Steel Garden", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 64, timeLimitSec: 0, seed: 295853050, par: 32 },
  { id: 27, name: "Blue Collar", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 64, timeLimitSec: 0, seed: 2950288811, par: 32 },
  { id: 28, name: "Thread Count", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 66, timeLimitSec: 0, seed: 1309757276, par: 33 },
  { id: 29, name: "Nutcase", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 68, timeLimitSec: 0, seed: 3964193037, par: 34 },
  { id: 30, name: "Bolted Up", colors: 8, nutsPerColor: 4, bolts: 10, emptyBolts: 2, moveLimit: 62, timeLimitSec: 0, seed: 2323661502, par: 31 },
  { id: 31, name: "Nine Iron", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 90, timeLimitSec: 0, seed: 683129967, par: 45 },
  { id: 32, name: "Heavy Duty", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 82, timeLimitSec: 0, seed: 3337565728, par: 41 },
  { id: 33, name: "Torque Wrench", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 86, timeLimitSec: 0, seed: 1697034193, par: 43 },
  { id: 34, name: "Assembly Line", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 88, timeLimitSec: 0, seed: 56502658, par: 44 },
  { id: 35, name: "Ten Penny", colors: 9, nutsPerColor: 4, bolts: 11, emptyBolts: 2, moveLimit: 80, timeLimitSec: 0, seed: 2710938419, par: 40 },
  { id: 36, name: "Machine Shop", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 92, timeLimitSec: 0, seed: 1070406884, par: 46 },
  { id: 37, name: "Hardened", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 90, timeLimitSec: 0, seed: 3724842645, par: 45 },
  { id: 38, name: "Galvanized", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 74, timeLimitSec: 0, seed: 2084311110, par: 37 },
  { id: 39, name: "Cross Thread", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 116, timeLimitSec: 0, seed: 443779575, par: 58 },
  { id: 40, name: "Foundry", colors: 10, nutsPerColor: 4, bolts: 12, emptyBolts: 2, moveLimit: 94, timeLimitSec: 0, seed: 3098215336, par: 47 },
  { id: 41, name: "Dozen Bolts", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 99, timeLimitSec: 475, seed: 1457683801, par: 53 },
  { id: 42, name: "Fine Thread", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 95, timeLimitSec: 460, seed: 4112119562, par: 51 },
  { id: 43, name: "Precision Fit", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 110, timeLimitSec: 530, seed: 2471588027, par: 59 },
  { id: 44, name: "Lock Nut", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 102, timeLimitSec: 495, seed: 831056492, par: 55 },
  { id: 45, name: "Overdrive", colors: 11, nutsPerColor: 4, bolts: 13, emptyBolts: 2, moveLimit: 108, timeLimitSec: 520, seed: 3485492253, par: 58 },
  { id: 46, name: "Eleven Heaven", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 106, timeLimitSec: 515, seed: 1844960718, par: 57 },
  { id: 47, name: "Metric Mix", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 495, seed: 204429183, par: 55 },
  { id: 48, name: "Industrial", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 110, timeLimitSec: 530, seed: 2858864944, par: 59 },
  { id: 49, name: "Power Tool", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 111, timeLimitSec: 540, seed: 1218333409, par: 60 },
  { id: 50, name: "Midnight Shift", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 121, timeLimitSec: 585, seed: 3872769170, par: 65 },
  { id: 51, name: "Copper Rush", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 97, timeLimitSec: 515, seed: 2232237635, par: 57 },
  { id: 52, name: "Brass Band", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 540, seed: 591706100, par: 60 },
  { id: 53, name: "Silver Lining", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 102, timeLimitSec: 540, seed: 3246141861, par: 60 },
  { id: 54, name: "Torque Test", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 94, timeLimitSec: 495, seed: 1605610326, par: 55 },
  { id: 55, name: "Wrench Time", colors: 12, nutsPerColor: 4, bolts: 14, emptyBolts: 2, moveLimit: 114, timeLimitSec: 605, seed: 4260046087, par: 67 },
  { id: 56, name: "Thirteen Coils", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 675, seed: 2619514552, par: 75 },
  { id: 57, name: "Nutty Professor", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 140, timeLimitSec: 740, seed: 978983017, par: 82 },
  { id: 58, name: "Bolt Cutter", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 135, timeLimitSec: 710, seed: 3633418778, par: 79 },
  { id: 59, name: "Spring Steel", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 126, timeLimitSec: 665, seed: 1992887243, par: 74 },
  { id: 60, name: "High Tension", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 135, timeLimitSec: 710, seed: 352355708, par: 79 },
  { id: 61, name: "Gear Works", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 152, timeLimitSec: 625, seed: 3006791469, par: 89 },
  { id: 62, name: "Chrome Dome", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 525, seed: 1366259934, par: 75 },
  { id: 63, name: "Fourteen Carat", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 142, timeLimitSec: 580, seed: 4020695695, par: 83 },
  { id: 64, name: "Alloy", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 125, timeLimitSec: 510, seed: 2380164160, par: 73 },
  { id: 65, name: "Rivet Run", colors: 13, nutsPerColor: 4, bolts: 14, emptyBolts: 1, moveLimit: 128, timeLimitSec: 525, seed: 739632625, par: 75 },
  { id: 66, name: "Nutmeg", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 128, timeLimitSec: 560, seed: 3394068386, par: 80 },
  { id: 67, name: "Bearing Point", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 124, timeLimitSec: 540, seed: 1753536851, par: 77 },
  { id: 68, name: "Fast Lane", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 127, timeLimitSec: 555, seed: 113005316, par: 79 },
  { id: 69, name: "Turn Screw", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 111, timeLimitSec: 485, seed: 2767441077, par: 69 },
  { id: 70, name: "Workshop Floor", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 125, timeLimitSec: 545, seed: 1126909542, par: 78 },
  { id: 71, name: "Fifteen Fathoms", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 148, timeLimitSec: 645, seed: 3781345303, par: 92 },
  { id: 72, name: "Titanium", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 112, timeLimitSec: 490, seed: 2140813768, par: 70 },
  { id: 73, name: "Hex Mix", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 140, timeLimitSec: 610, seed: 500282233, par: 87 },
  { id: 74, name: "Bolt Action", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 133, timeLimitSec: 580, seed: 3154717994, par: 83 },
  { id: 75, name: "Pressure Plate", colors: 14, nutsPerColor: 4, bolts: 15, emptyBolts: 1, moveLimit: 133, timeLimitSec: 580, seed: 1514186459, par: 83 },
  { id: 76, name: "Machine Oil", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 143, timeLimitSec: 625, seed: 4168622220, par: 89 },
  { id: 77, name: "Ratchet City", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 151, timeLimitSec: 660, seed: 2528090685, par: 94 },
  { id: 78, name: "Socket Wrench", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 141, timeLimitSec: 615, seed: 887559150, par: 88 },
  { id: 79, name: "Steel Mill", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 128, timeLimitSec: 560, seed: 3541994911, par: 80 },
  { id: 80, name: "Thread Mill", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 143, timeLimitSec: 625, seed: 1901463376, par: 89 },
  { id: 81, name: "Grand Assembly", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 137, timeLimitSec: 485, seed: 260931841, par: 88 },
  { id: 82, name: "Blue Bolt", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 142, timeLimitSec: 500, seed: 2915367602, par: 91 },
  { id: 83, name: "Iron Works", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 1274836067, par: 86 },
  { id: 84, name: "Nut Stack", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 3929271828, par: 86 },
  { id: 85, name: "Torque Master", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 145, timeLimitSec: 510, seed: 2288740293, par: 93 },
  { id: 86, name: "Brass Tack", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 142, timeLimitSec: 500, seed: 648208758, par: 91 },
  { id: 87, name: "Gear Shift", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 134, timeLimitSec: 475, seed: 3302644519, par: 86 },
  { id: 88, name: "Bolt Bucket", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 146, timeLimitSec: 515, seed: 1662112984, par: 94 },
  { id: 89, name: "Wrench & Co", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 140, timeLimitSec: 495, seed: 21581449, par: 90 },
  { id: 90, name: "Final Fit", colors: 15, nutsPerColor: 4, bolts: 16, emptyBolts: 1, moveLimit: 132, timeLimitSec: 470, seed: 2676017210, par: 85 },
  { id: 91, name: "Master Mechanic", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 155, timeLimitSec: 550, seed: 1035485675, par: 100 },
  { id: 92, name: "Full House", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 213, timeLimitSec: 755, seed: 3689921436, par: 137 },
  { id: 93, name: "Alloy Storm", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 166, timeLimitSec: 590, seed: 2049389901, par: 107 },
  { id: 94, name: "Bolt Baron", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 149, timeLimitSec: 530, seed: 408858366, par: 96 },
  { id: 95, name: "Nut Tycoon", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 160, timeLimitSec: 565, seed: 3063294127, par: 103 },
  { id: 96, name: "Endless Thread", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 148, timeLimitSec: 525, seed: 1422762592, par: 95 },
  { id: 97, name: "Chrome Crown", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 171, timeLimitSec: 605, seed: 4077198353, par: 110 },
  { id: 98, name: "Grand Torque", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 165, timeLimitSec: 585, seed: 2436666818, par: 106 },
  { id: 99, name: "Last Nut", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 152, timeLimitSec: 540, seed: 796135283, par: 98 },
  { id: 100, name: "Bolt for Glory", colors: 16, nutsPerColor: 4, bolts: 17, emptyBolts: 1, moveLimit: 159, timeLimitSec: 560, seed: 3450571044, par: 102 },
];

const LEVEL_BY_ID = new Map(LEVELS.map((l) => [l.id, l]));

function starsFor(moves, par, moveLimit) {
  if (moves <= Math.ceil(par * 1.2)) return 3;
  if (moves <= Math.ceil(par * 1.5)) return 2;
  if (moves <= moveLimit) return 1;
  return 0;
}

function getLevel(n) {
  const num = Math.max(1, Math.floor(n));
  if (num <= LEVELS.length) {
    const spec = LEVEL_BY_ID.get(num) || LEVELS[num - 1];
    return { ...spec, start: makeStart(spec), endless: false };
  }
  return generateEndlessLevel(num);
}

/* ================= generator endless 101+ (deterministik) ================= */

const ENDLESS_CACHE = new Map();

function endlessColors(n) {
  return Math.min(MAX_COLORS, 6 + Math.floor((n - 101) / 6));
}

function generateEndlessLevel(n) {
  const num = Math.max(101, Math.floor(n));
  if (ENDLESS_CACHE.has(num)) return ENDLESS_CACHE.get(num);
  const colors = endlessColors(num);
  const emptyBolts = num >= 130 ? 1 : 2;
  let result = null;
  for (let attempt = 0; attempt < 40 && !result; attempt++) {
    const seed = ((num * 2654435761) ^ (attempt * 2246822519)) >>> 0;
    const spec = {
      id: num, name: `Endless ${num}`, colors, nutsPerColor: CAP,
      bolts: colors + emptyBolts, emptyBolts, seed, par: 0, moveLimit: 0, timeLimitSec: 0,
    };
    const start = makeStart(spec);
    const sol = solve(start, { width: 48 });
    if (sol && sol.length >= colors + 2 && sol.length <= colors * 18) {
      result = {
        ...spec, start, par: sol.length,
        moveLimit: Math.ceil(sol.length * 1.6), endless: true,
      };
    }
  }
  if (!result) {
    const spec = {
      id: num, name: `Endless ${num}`, colors, nutsPerColor: CAP,
      bolts: colors + emptyBolts, emptyBolts, seed: ((num * 2654435761) >>> 0),
      par: colors * 3, moveLimit: colors * 6, timeLimitSec: 0,
    };
    const start = makeStart(spec);
    const sol = solve(start, { width: 80 });
    result = { ...spec, start, par: sol ? sol.length : colors * 3, moveLimit: Math.ceil((sol ? sol.length : colors * 3) * 1.6), endless: true };
  }
  ENDLESS_CACHE.set(num, result);
  return result;
}

export const _test = {
  CAP, MAX_COLORS, NUT_COLORS, mulberry32, makeStart, isSolved, isDoneBolt,
  legalMoves, hasLegalMove, applyMove, applySolution, solve, stateKey,
  starsFor, LEVELS, getLevel, generateEndlessLevel,
};

/* ================================ CSS ================================ */

const GAME_CSS = `
/* ---- nuts-sort (.ns-) ---- */
.ns-game{width:100%;max-width:760px;margin:0 auto;padding:0 10px calc(10px + env(safe-area-inset-bottom));color:var(--ink)}
.ns-game.game-fill{display:flex;flex-direction:column}
.ns-game [hidden]{display:none!important}
.ns-game button{font-family:inherit}
.ns-board{position:relative;flex:1 1 auto;min-height:0;border-radius:16px;overflow:hidden;background:var(--surface-soft);display:flex;flex-direction:column}
.ns-wrap{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;padding:8px}
.ns-bolts{flex:1 1 auto;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(56px,1fr));gap:8px 4px;align-content:start;justify-items:center;padding:10px 2px 18px;overscroll-behavior:contain;scrollbar-width:thin}
.ns-bolt{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;width:100%;max-width:64px;min-height:172px;padding:8px 3px 6px;border:0;background:transparent;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;font:inherit;color:inherit;border-radius:14px}
.ns-bolt:focus-visible{outline:2px solid var(--acc,#0ea5e9);outline-offset:-2px}
.ns-bolt.cur{outline:2px dashed var(--acc,#0ea5e9);outline-offset:-4px;border-radius:14px}
.ns-rod{position:absolute;left:50%;top:10px;bottom:22px;width:10px;transform:translateX(-50%);border-radius:8px;background:linear-gradient(90deg,#475569,#e2e8f0 42%,#94a3b8 62%,#334155);box-shadow:0 0 0 1px rgba(15,23,42,.14);transition:background .15s}
.ns-base{position:relative;z-index:1;width:74%;height:12px;border-radius:5px 5px 10px 10px;background:linear-gradient(180deg,#e2e8f0,#64748b);box-shadow:inset 0 -2px 0 rgba(0,0,0,.28),0 2px 4px rgba(15,23,42,.18);margin-top:2px}
.ns-stack{position:relative;z-index:2;display:flex;flex-direction:column-reverse;align-items:center;gap:2px;width:100%;padding-bottom:2px;transition:transform .15s ease}
.ns-slot{width:min(100%,36px);aspect-ratio:1/1;border-radius:50%;border:2px dashed rgba(100,116,139,.35);background:rgba(255,255,255,.28);flex:none}
.ns-nut{position:relative;width:min(100%,36px);aspect-ratio:1/1;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;background:
  radial-gradient(circle at 32% 26%, rgba(255,255,255,.65), rgba(255,255,255,0) 42%),
  radial-gradient(circle at 50% 52%, #0f172a 0 13%, rgba(15,23,42,0) 14%),
  var(--c);
  box-shadow:inset 0 -3px 4px rgba(0,0,0,.28),inset 0 2px 3px rgba(255,255,255,.35),0 1px 2px rgba(15,23,42,.28);
  border:1px solid rgba(255,255,255,.42);
  transition:transform .18s ease,box-shadow .18s ease}
.ns-nut.top{box-shadow:inset 0 -3px 4px rgba(0,0,0,.28),inset 0 2px 3px rgba(255,255,255,.35),0 2px 5px rgba(15,23,42,.35)}
.ns-nut .ns-sym{display:none;font-style:normal;font-size:13px;line-height:1;color:rgba(255,255,255,.95);text-shadow:0 1px 2px rgba(0,0,0,.55);pointer-events:none}
.ns-symbols .ns-nut .ns-sym{display:block}
.ns-bolt.sel .ns-rod{background:linear-gradient(90deg,#0369a1,#7dd3fc 45%,#0ea5e9 65%,#075985)}
.ns-bolt.sel .ns-nut.top{transform:translateY(-7px) scale(1.04)}
.ns-bolt.sel .ns-stack{filter:drop-shadow(0 0 6px rgba(14,165,233,.55))}
.ns-bolt.done .ns-rod{background:linear-gradient(90deg,#15803d,#bbf7d0 45%,#22c55e 65%,#166534)}
.ns-bolt.done .ns-stack{filter:drop-shadow(0 0 6px rgba(34,197,94,.6))}
.ns-bolt.hint{animation:nsPulse 1s ease-in-out infinite}
.ns-bolt.hint-d{animation:nsPulse 1s ease-in-out infinite;animation-delay:.15s}
.ns-bolt.bad{animation:nsShake .3s ease}
.ns-bolt.hint .ns-rod,.ns-bolt.hint-d .ns-rod{background:linear-gradient(90deg,#b45309,#fde68a 45%,#f59e0b 65%,#92400e)}
.ns-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:var(--ink);color:var(--bg);font-size:12px;font-weight:600;padding:7px 14px;border-radius:999px;z-index:8;pointer-events:none;max-width:92%;text-align:center;box-shadow:0 6px 18px rgb(15 23 42 / .25);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ns-game .gui-card p,.ns-game .gui-card ul{font-size:12.5px;line-height:1.55;color:var(--mut)}
.ns-game .gui-card b{color:var(--ink)}
.ns-stars{font-size:30px;letter-spacing:3px;color:#f59e0b;text-align:center;margin:2px 0 10px}
.ns-end-meta{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--mut)}
.ns-end-meta span{padding:4px 9px;border:1px solid var(--line);border-radius:999px;background:var(--surface)}
.ns-game .gui-controls .gui-btn.on{background:var(--acc,#0ea5e9);border-color:var(--acc,#0ea5e9);color:#fff}
@keyframes nsPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}
@keyframes nsShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}50%{transform:translateX(4px)}75%{transform:translateX(-2px)}}
@media (prefers-reduced-motion:reduce){.ns-game *{animation:none!important;transition:none!important}}
@media (max-width:560px){
  .ns-bolts{grid-template-columns:repeat(auto-fit,minmax(48px,1fr));gap:6px 2px}
  .ns-bolt{min-height:156px}
  .ns-slot,.ns-nut{width:min(100%,31px)}
}
`;

/* ================================ GAME ================================ */

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function defaultProgress() {
  return { schema: SCHEMA, unlocked: 1, stars: {}, bestMoves: {} };
}

function loadProgress() {
  for (const key of LEGACY_STORAGE_KEYS) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }
  const raw = readJSON(STORAGE_KEY, null);
  if (!raw || raw.schema !== SCHEMA || !Number.isFinite(raw.unlocked)) return defaultProgress();
  return {
    schema: SCHEMA,
    unlocked: Math.max(1, Math.floor(raw.unlocked)),
    stars: raw.stars && typeof raw.stars === "object" ? raw.stars : {},
    bestMoves: raw.bestMoves && typeof raw.bestMoves === "object" ? raw.bestMoves : {},
  };
}

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { category = META.category, onExit = () => {} } = context;

  let progress = loadProgress();
  let settings = readJSON(SETTINGS_KEY, { symbols: false });
  if (!settings || typeof settings.symbols !== "boolean") settings = { symbols: false };

  let destroyed = false;
  let levelNum = Math.max(1, progress.unlocked || 1);
  let level = getLevel(levelNum);
  let bolts = cloneBolts(level.start);
  let selected = -1;
  let history = [];
  let moves = 0;
  let hintsLeft = HINTS_PER_LEVEL;
  let addBoltLeft = levelNum <= 20 ? 2 : 1;
  let phase = "playing"; // playing | won | lost
  let lossReason = "";
  let earnedStars = 0;
  let endOpen = false;
  let showHelp = true;
  let paused = false;
  let hint = null;
  let bad = -1;
  let toastMsg = "";
  let cursor = 0;
  let showCursor = false;

  let clockStart = Date.now(), pauseStart = 0, pauseTotal = 0;
  let tickId = null, hintTimer = null, badTimer = null, toastTimer = null;

  createGameShell(root, {
    prefix: "ns-game",
    boardClass: "ns-board",
    category,
    hud: {
      keys: { score: "stars" },
      values: { stars: "★★★" },
      hiddenChips: ["best"],
      hiddenActions: ["cheats"],
    },
    info: [
      { raw: '<span class="gui-chip" data-hud="mode">CAMPAIGN</span>' },
      { raw: '<span class="gui-chip">PAR <b data-hud="par">0</b></span>' },
      { raw: '<span class="gui-chip">HINT <b data-hud="hints">3</b></span>' },
      { raw: '<span class="gui-chip">ADD <b data-hud="adds">1</b></span>' },
    ],
    controls: [
      { label: "Undo", icon: "rotateCcw", attrs: ' data-act="undo" data-btn="undo"' },
      { label: "Add Bolt", icon: "plus", attrs: ' data-act="add" data-btn="add"' },
      { label: "Hint", icon: "spark", attrs: ' data-act="hint" data-btn="hint"' },
      { label: "Symbols", icon: "eye", attrs: ' data-act="symbols" data-btn="symbols"' },
    ],
    board: {
      type: "builder",
      build(board, { mk }) {
        const wrap = mk("div", { class: "ns-wrap" }, board);
        mk("div", { class: "ns-bolts", "data-bolts": "" }, wrap);
        mk("div", { class: "ns-toast", "data-toast": "", hidden: "" }, wrap);
        return {};
      },
    },
    overlays: {
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup", closeAction: "help-close",
        sections: [
          { title: "Tujuan", paragraphs: [
            "Kumpulkan semua mur satu warna pada satu baut. Baut lain harus kosong.",
          ], items: [
            "Ketuk baut untuk mengambil <b>mur paling atas</b>, lalu ketuk baut lain yang masih punya ruang.",
            "Mur boleh ditaruh di baut warna apa pun selama ada ruang kosong (tidak harus warna sama).",
            "Salah langkah? Pakai <b>Undo</b>. Buntu? Pakai <b>Add Bolt</b> atau <b>Hint</b>.",
          ] },
          { title: "Bintang & batas", items: [
            "★★★: selesai dalam par +20% langkah.",
            "★★: selesai dalam par +50% langkah.",
            "★: selesai sebelum batas langkah.",
            "Level tertentu punya batas waktu. Waktu berhenti saat jeda atau membuka menu.",
          ] },
          { title: "Campaign", paragraphs: [
            "100 level campaign dibuat tangan. Setelah level 100, mode endless berlanjut dari level 101+.",
          ] },
          { title: "Desktop", items: [
            '<span class="gui-kbd">←/→</span> pilih baut · <span class="gui-kbd">Enter/Spasi</span> ambil–taruh · <span class="gui-kbd">U</span> undo · <span class="gui-kbd">A</span> tambah baut · <span class="gui-kbd">I</span> hint · <span class="gui-kbd">R</span> ulangi · <span class="gui-kbd">S</span> simbol · <span class="gui-kbd">P</span> jeda · <span class="gui-kbd">H</span> bantuan.',
          ] },
        ],
        note: "Tekan H untuk membuka panduan ini lagi",
        primary: "Mengerti", primaryAction: "help-close",
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      end: {
        title: '<span data-end-title></span>',
        body: '<div data-end-body></div>',
        footHTML: '<div class="gui-foot" data-end-actions></div>',
      },
    },
    pad: { enabled: false },
  });

  const $ = (sel) => root.querySelector(sel);
  const boltsEl = $("[data-bolts]");
  const toastEl = $("[data-toast]");
  const hud = {
    level: $("[data-hud='level']"),
    stars: $("[data-hud='stars']"),
    time: $("[data-hud='time']"),
    moves: $("[data-hud='moves']"),
    mode: $("[data-hud='mode']"),
    par: $("[data-hud='par']"),
    hints: $("[data-hud='hints']"),
    adds: $("[data-hud='adds']"),
  };
  const ov = {
    help: $('[data-ov="help"]'),
    pause: $('[data-ov="pause"]'),
    end: $('[data-ov="end"]'),
  };
  const endTitle = $("[data-end-title]");
  const endBody = $("[data-end-body]");
  const endActions = $("[data-end-actions]");
  const undoBtn = $('[data-btn="undo"]');
  const addBtn = $('[data-btn="add"]');
  const hintBtn = $('[data-btn="hint"]');
  const symbolsBtn = $('[data-btn="symbols"]');

  root.classList.toggle("ns-symbols", Boolean(settings.symbols));

  /* ---------- clock ---------- */
  const clockFrozen = () => paused || showHelp || endOpen || phase !== "playing";
  function elapsedMs() {
    const now = Date.now();
    return now - clockStart - pauseTotal - (pauseStart ? now - pauseStart : 0);
  }
  function setClockPaused(on) {
    if (on && !pauseStart) pauseStart = Date.now();
    else if (!on && pauseStart) { pauseTotal += Date.now() - pauseStart; pauseStart = 0; }
  }
  function fmtClock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function remainingMs() {
    return level.timeLimitSec > 0 ? level.timeLimitSec * 1000 - elapsedMs() : 0;
  }

  /* ---------- progress ---------- */
  function saveProgress() {
    writeJSON(STORAGE_KEY, progress);
    try { localStorage.setItem(META.bestKey, String(progress.unlocked)); } catch { /* ignore */ }
  }
  function saveSettings() { writeJSON(SETTINGS_KEY, settings); }

  /* ---------- toast & timers ---------- */
  function toast(msg) {
    toastMsg = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastMsg = ""; toastTimer = null; render(); }, 2400);
    render();
  }
  function flashBad(i) {
    bad = i;
    clearTimeout(badTimer);
    badTimer = setTimeout(() => { bad = -1; badTimer = null; render(); }, 340);
  }

  /* ---------- level lifecycle ---------- */
  function loadLevel(n) {
    levelNum = Math.max(1, Math.floor(n));
    level = getLevel(levelNum);
    bolts = cloneBolts(level.start);
    selected = -1; cursor = 0; showCursor = false;
    history = []; moves = 0;
    hintsLeft = HINTS_PER_LEVEL;
    addBoltLeft = levelNum <= 20 ? 2 : 1;
    phase = "playing"; lossReason = ""; earnedStars = 0;
    endOpen = false; hint = null; bad = -1;
    clockStart = Date.now(); pauseStart = 0; pauseTotal = 0;
    clearTimeout(hintTimer); hintTimer = null;
    clearTimeout(badTimer); badTimer = null;
    render();
  }

  function restartLevel() {
    if (paused) paused = false;
    loadLevel(levelNum);
  }

  function win() {
    phase = "won";
    endOpen = true;
    earnedStars = starsFor(moves, level.par, level.moveLimit);
    const key = String(levelNum);
    const prev = Number(progress.stars[key] || 0);
    if (earnedStars > prev) progress.stars[key] = earnedStars;
    const prevBest = Number(progress.bestMoves[key] || 0);
    if (!prevBest || moves < prevBest) progress.bestMoves[key] = moves;
    if (levelNum >= progress.unlocked) progress.unlocked = levelNum + 1;
    saveProgress();
    render();
  }

  function lose(reason) {
    if (phase !== "playing") return;
    phase = "lost";
    lossReason = reason;
    endOpen = true;
    selected = -1;
    render();
  }

  function afterMove() {
    if (isSolved(bolts, level.nutsPerColor)) { win(); return; }
    if (moves >= level.moveLimit) { lose("limit"); return; }
    if (!hasLegalMove(bolts)) {
      if (addBoltLeft <= 0 && !history.length) lose("stuck");
      else lose("blocked");
    }
  }

  function place(s, d) {
    history.push({ bolts: cloneBolts(bolts), moves });
    bolts = applyMove(bolts, s, d);
    moves++;
    selected = -1;
    hint = null;
    afterMove();
    render();
  }

  function undoMove() {
    if (!history.length) return;
    const snap = history.pop();
    bolts = snap.bolts;
    moves = snap.moves;
    selected = -1; hint = null;
    if (phase !== "playing") { phase = "playing"; endOpen = false; lossReason = ""; }
    render();
  }

  function addBolt() {
    if (addBoltLeft <= 0) { toast("Add Bolt sudah habis"); return; }
    if (phase !== "playing" && phase !== "lost") return;
    if (phase === "lost" && lossReason !== "blocked" && lossReason !== "stuck") return;
    bolts.push([]);
    addBoltLeft--;
    selected = -1;
    if (phase === "lost") { phase = "playing"; endOpen = false; lossReason = ""; }
    render();
  }

  function doHint() {
    if (phase !== "playing") return;
    if (hintsLeft <= 0) { toast("Hint sudah habis"); return; }
    const path = solve(bolts, { nutsPerColor: level.nutsPerColor, width: 40, maxDepth: 140 });
    if (!path || !path.length) { toast("Tidak ada solusi dari posisi ini — coba Undo"); return; }
    hintsLeft--;
    hint = { s: path[0][0], d: path[0][1] };
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint = null; hintTimer = null; render(); }, 2600);
    render();
  }

  function toggleSymbols() {
    settings.symbols = !settings.symbols;
    saveSettings();
    root.classList.toggle("ns-symbols", settings.symbols);
    render();
  }

  /* ---------- interaction ---------- */
  const isDone = (b) => isDoneBolt(b, level.nutsPerColor);

  function tapBolt(i) {
    if (phase !== "playing" || clockFrozen()) return;
    if (!bolts[i]) return;
    if (selected === i) { selected = -1; render(); return; }
    if (selected < 0) {
      if (!bolts[i].length) { toast("Baut kosong"); return; }
      if (isDone(bolts[i])) { toast("Baut ini sudah selesai"); return; }
      selected = i;
      cursor = i;
      render();
      return;
    }
    if (bolts[i].length >= CAP) { flashBad(i); toast("Baut penuh"); return; }
    const s = selected;
    place(s, i);
  }

  /* ---------- render ---------- */
  function boltHTML(i, b) {
    const done = isDone(b);
    const cls = ["ns-bolt"];
    if (selected === i) cls.push("sel");
    if (done) cls.push("done");
    if (showCursor && cursor === i && selected !== i) cls.push("cur");
    if (hint && hint.s === i) cls.push("hint");
    if (hint && hint.d === i) cls.push("hint-d");
    if (bad === i) cls.push("bad");
    let slots = "";
    for (let j = 0; j < CAP; j++) {
      if (j < b.length) {
        const col = NUT_COLORS[b[j] % NUT_COLORS.length];
        const top = j === b.length - 1;
        slots += `<span class="ns-nut${top ? " top" : ""}" style="--c:${col.hex}" title="${col.name}"><i class="ns-sym">${col.sym}</i></span>`;
      } else {
        slots += '<span class="ns-slot"></span>';
      }
    }
    const label = b.length ? `${b.length} mur` : "kosong";
    return `<button type="button" class="${cls.join(" ")}" data-bolt="${i}" aria-label="Baut ${i + 1}, ${label}">
      <span class="ns-rod"></span>
      <span class="ns-stack">${slots}</span>
      <span class="ns-base"></span>
    </button>`;
  }

  function renderBolts() {
    cursor = Math.max(0, Math.min(cursor, bolts.length - 1));
    boltsEl.innerHTML = bolts.map((b, i) => boltHTML(i, b)).join("");
  }

  function syncHud() {
    hud.level.textContent = levelNum;
    hud.mode.textContent = level.endless ? "ENDLESS" : `CAMPAIGN ${levelNum}/100`;
    hud.par.textContent = level.par;
    hud.hints.textContent = hintsLeft;
    hud.adds.textContent = addBoltLeft;
    hud.moves.textContent = `${moves}/${level.moveLimit}`;
    const potential = phase === "won" ? earnedStars : starsFor(moves, level.par, level.moveLimit);
    hud.stars.textContent = "★".repeat(potential) + "☆".repeat(3 - potential);
    const ms = level.timeLimitSec > 0 ? Math.max(0, remainingMs()) : elapsedMs();
    hud.time.textContent = fmtClock(ms);
    undoBtn.disabled = !history.length || paused || (phase === "lost" && lossReason === "time");
    addBtn.disabled = addBoltLeft <= 0 || paused || !(phase === "playing" || (phase === "lost" && (lossReason === "blocked" || lossReason === "stuck")));
    hintBtn.disabled = hintsLeft <= 0 || phase !== "playing" || paused;
    symbolsBtn.classList.toggle("on", settings.symbols);
    toastEl.hidden = !toastMsg;
    toastEl.textContent = toastMsg;
  }

  function syncOverlays() {
    ov.help.hidden = !showHelp;
    ov.pause.hidden = !paused || showHelp || endOpen;
    ov.end.hidden = !endOpen || showHelp || paused;
  }

  function endContent() {
    if (phase === "won") {
      endTitle.textContent = levelNum === 100 ? "Campaign selesai! 🎉" : "Selesai! 🎉";
      endBody.innerHTML =
        `<div class="ns-stars">${"★".repeat(earnedStars)}${"☆".repeat(3 - earnedStars)}</div>` +
        `<div class="ns-end-meta"><span>${moves} langkah</span><span>par ${level.par}</span><span>batas ${level.moveLimit}</span></div>` +
        `<p>${levelNum === 100 ? "Level 100 tamat. Mode endless dari level 101+ terbuka." : `Level ${levelNum} selesai. Level ${levelNum + 1} terbuka.`}</p>`;
      endActions.innerHTML =
        `<button class="gui-btn gui-primary" type="button" data-act="next">${levelNum === 100 ? "▶ Mulai Endless 101" : "▶ Level berikutnya"}</button>` +
        `<button class="gui-btn" type="button" data-act="retry">⟳ Ulangi</button>`;
    } else {
      const reason = lossReason === "time" ? "Waktu habis ⏰"
        : lossReason === "limit" ? "Batas langkah tercapai"
        : lossReason === "blocked" ? "Tidak ada langkah legal"
        : "Buntu 😅";
      endTitle.textContent = reason;
      endBody.innerHTML = `<div class="ns-end-meta"><span>${moves} langkah</span><span>par ${level.par}</span></div>` +
        `<p>${lossReason === "time" ? "Coba lagi dengan ritme lebih cepat, atau gunakan Hint."
          : lossReason === "limit" ? "Undo langkah terakhir atau ulangi level."
          : "Undo langkah terakhir, tambah baut kosong, atau ulangi level."}</p>`;
      const canUndo = history.length && lossReason !== "time";
      const canAdd = addBoltLeft > 0 && (lossReason === "blocked" || lossReason === "stuck");
      endActions.innerHTML =
        (canUndo ? '<button class="gui-btn gui-primary" type="button" data-act="undo">↩ Undo</button>' : "") +
        (canAdd ? '<button class="gui-btn" type="button" data-act="add">+ Add Bolt</button>' : "") +
        '<button class="gui-btn" type="button" data-act="retry">⟳ Ulangi</button>';
    }
  }

  function render() {
    if (destroyed) return;
    renderBolts();
    syncHud();
    syncOverlays();
    if (endOpen) endContent();
  }

  /* ---------- timer loop ---------- */
  function tick() {
    if (destroyed) return;
    setClockPaused(clockFrozen());
    if (phase === "playing" && level.timeLimitSec > 0 && remainingMs() <= 0) {
      lose("time");
      return;
    }
    const ms = level.timeLimitSec > 0 ? Math.max(0, remainingMs()) : elapsedMs();
    if (hud.time) hud.time.textContent = fmtClock(ms);
  }

  /* ---------- actions ---------- */
  function toggleHelp(on) {
    showHelp = typeof on === "boolean" ? on : !showHelp;
    if (showHelp) paused = false;
    render();
  }

  function togglePause(on) {
    if (phase !== "playing" && !paused) return;
    paused = typeof on === "boolean" ? on : !paused;
    if (paused) showHelp = false;
    render();
  }

  function handleAct(act) {
    if (act === "undo") { undoMove(); return; }
    if (act === "add") { addBolt(); return; }
    if (act === "hint") { doHint(); return; }
    if (act === "symbols") { toggleSymbols(); return; }
    if (act === "retry") { restartLevel(); return; }
    if (act === "next") { loadLevel(levelNum + 1); return; }
  }

  function handleUiAction(action) {
    if (action === "help") { toggleHelp(); return; }
    if (action === "help-close") { toggleHelp(false); return; }
    if (action === "pause") { togglePause(); return; }
    if (action === "resume") { togglePause(false); return; }
    if (action === "restart") { restartLevel(); return; }
    if (action === "exit") { onExit(); return; }
  }

  function handleClick(event) {
    const t = event.target;
    if (!t || !t.closest) return;
    const boltBtn = t.closest("[data-bolt]");
    if (boltBtn) { tapBolt(Number(boltBtn.dataset.bolt)); return; }
    const uiBtn = t.closest("[data-ui-action]");
    if (uiBtn) { handleUiAction(uiBtn.dataset.uiAction); return; }
    const actBtn = t.closest("[data-act]");
    if (actBtn) { handleAct(actBtn.dataset.act); return; }
  }

  function handleKey(e) {
    if (destroyed || !root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (tag === "BUTTON" && (e.key === "Enter" || e.key === " ")) return;
    const code = e.code;
    if (code === "KeyH") { toggleHelp(); e.preventDefault(); return; }
    if (code === "KeyP" || e.key === "Escape") {
      if (showHelp) toggleHelp(false);
      else if (endOpen) { /* biarkan overlay */ }
      else togglePause();
      e.preventDefault(); return;
    }
    if (code === "KeyR") { restartLevel(); e.preventDefault(); return; }
    if (code === "KeyS") { toggleSymbols(); e.preventDefault(); return; }
    if (showHelp || paused || endOpen) return;
    if (code === "KeyU") { undoMove(); e.preventDefault(); return; }
    if (code === "KeyA") { addBolt(); e.preventDefault(); return; }
    if (code === "KeyI") { doHint(); e.preventDefault(); return; }
    if (phase !== "playing") return;
    if (e.key === "ArrowLeft") { cursor = (cursor + bolts.length - 1) % bolts.length; showCursor = true; render(); e.preventDefault(); }
    else if (e.key === "ArrowRight") { cursor = (cursor + 1) % bolts.length; showCursor = true; render(); e.preventDefault(); }
    else if (e.key === "Enter" || e.key === " ") { showCursor = true; tapBolt(cursor); e.preventDefault(); }
    else if (/^[1-9]$/.test(e.key)) { const i = Number(e.key) - 1; if (i < bolts.length) { cursor = i; showCursor = true; tapBolt(i); } e.preventDefault(); }
  }

  root.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKey);
  tickId = setInterval(tick, 500);

  /* ---------- init ---------- */
  levelNum = Math.max(1, Math.min(progress.unlocked || 1, 1000000));
  loadLevel(levelNum);
  render();

  return {
    destroy() {
      removeGameStyle(META.id);
      destroyed = true;
      clearInterval(tickId);
      clearTimeout(hintTimer); clearTimeout(badTimer); clearTimeout(toastTimer);
      root.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
      root.classList.remove("ns-root", "ns-symbols");
    },
  };
}
