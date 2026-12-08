/* ==== slot-cars.js ==== */
/*
 * Slot Cars — one-button slot racing (hold gas, read the curves) vs bots.
 * Campaign: 100 handcrafted levels in this file + endless generator from 101.
 * Template-compliant ESM module (META + mount). id = file name without .js.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

const GAME_CSS = `
/* ---- slot-cars (.slc-) ---- */
.slc.game-fill > .slc-board[data-board]{position:relative;display:flex;align-items:center;justify-content:center;flex:1 1 auto;min-width:0;min-height:0;aspect-ratio:auto;padding:52px 8px 8px;overflow:hidden;border-radius:12px;background:#0d1117;box-sizing:border-box}
.slc.game-fill > .slc-board[data-board]:has(.gui-ov:not([hidden])){flex:0 0 auto;min-height:min(70dvh,620px)}
.slc-board[data-board] .gui-board-top{z-index:3}
.slc-board[data-board] .gui-ov{z-index:4}
.slc-canvas{display:block;width:100%;height:auto;max-width:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.slc-pad{width:100%;justify-content:center;align-items:center}
.slc-gas{min-width:168px;height:64px;font-weight:800;font-size:16px;letter-spacing:.14em;border-radius:18px}
.slc-gas:active,.slc-gas.on{transform:translateY(1px);filter:brightness(1.25)}
.slc-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--gui-line)}
.slc-row:last-child{border-bottom:0}
.slc-pos{font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted)}
.slc-name{flex:1;min-width:0;color:var(--gui-ink);font-weight:600}
.slc-time{font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gui-muted);font-variant-numeric:tabular-nums}
.slc-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
@media (max-width:640px){
  .slc.game-fill > .slc-board[data-board]{flex:0 0 auto;aspect-ratio:880/520;padding:42px 6px 6px}
  .slc.game-fill > .slc-board[data-board]:has(.gui-ov:not([hidden])){aspect-ratio:auto}
}
`;

export const META = {
  id: "slot-cars",
  name: "Slot Cars",
  category: "racing",
  catLabel: "Racing",
  desc: "One-button slot racing: feed the gas, read the curves, beat the bots.",
  art: '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 30c4-6 8-6 12 0s8 6 12 0 6-4 8-2"/><rect x="16" y="14" width="16" height="9" rx="3"/><circle cx="19" cy="25" r="2.5"/><circle cx="29" cy="25" r="2.5"/><path d="M24 14v-3"/></svg>',
  bg: ["#7c2d12", "#1c1917"],
};

/* =============================================================
 * CAMPAIGN CORE (pure, deterministic, exported for validation)
 * ============================================================= */

export const CAMPAIGN_LEVELS = 100;
const PROGRESS_KEY = "slotCarsCampaignV1";
const PROGRESS_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = ["slotCarsBest", "slot-cars-best", "slotCarsCampaign", "slotCarsProgress"];
const TOP_SPEED = 250;
const ACCEL = 150;
const DECEL = 118;
const CRASH_MS = 2000;
const CRASH_TOL = 4;
const RACE_TIMEOUT_MS = 5 * 60 * 1000;
const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v * 10) / 10;
const rad = (deg) => (deg * Math.PI) / 180;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- track segment primitives & templates ----------------
 * A track is { segments:[{type:"straight"|"curve", len, safeSpeed, radius?, dir?}] }.
 * Every template below is constructed so the loop closes exactly:
 *  - oval: two identical 180° halves (any radius profile) → closed.
 *  - rounded: four identical 90° corners + matching straights → closed.
 *  - hairpin: half-path with net 180° turn, repeated → closed.
 *  - figure8: two closed 360° lobes with opposite rotation → closed.
 */
const segStraight = (len, safeSpeed = TOP_SPEED) => ({ type: "straight", len: round1(len), safeSpeed: Math.round(safeSpeed) });

function turn(totalDeg, radius, safes = [140], dir = 1) {
  const n = Math.max(1, safes.length);
  const per = totalDeg / n;
  const r = Math.round(radius * 10) / 10;
  // len is derived from the stored radius/angle (never rounded) so the loop
  // closes exactly: dA = len / radius recovers the intended angle.
  const len = r * rad(Math.abs(per));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ type: "curve", len, safeSpeed: Math.round(safes[i]), radius: r, dir: totalDeg < 0 ? -dir : dir });
  }
  return out;
}

export const TRACK_TEMPLATES = {
  oval({ straight = 320, radius = 150, safesA = [180, 140], safesB = [170, 135], straightSafe = TOP_SPEED } = {}) {
    return [
      segStraight(straight, straightSafe),
      ...turn(180, radius, safesA, 1),
      segStraight(straight, straightSafe),
      ...turn(180, radius, safesB, 1),
    ];
  },
  rounded({ w = 420, h = 230, radius = 95, cornerPieces = 2, cornerSafes = [170, 130], straightSafe = TOP_SPEED } = {}) {
    const corner = (k) => turn(90, radius, Array.from({ length: cornerPieces }, (_, i) => cornerSafes[(k + i) % cornerSafes.length]), 1);
    return [
      segStraight(w, straightSafe), ...corner(0),
      segStraight(h, straightSafe), ...corner(1),
      segStraight(w, straightSafe), ...corner(2),
      segStraight(h, straightSafe), ...corner(3),
    ];
  },
  hairpin({ w = 380, h = 230, r1 = 95, r2 = 44, safesW = [150], safesH = [95, 82], straightSafe = TOP_SPEED } = {}) {
    // Half-loop with a 180° net turn, repeated: closes exactly and gives a
    // rounded rectangle with two wide corners and two tight hairpin corners.
    const half = [
      segStraight(w, straightSafe),
      ...turn(90, r1, safesW, 1),
      segStraight(h, straightSafe),
      ...turn(90, r2, safesH, 1),
    ];
    return [...half, ...half];
  },
  figure8({ straight = 200, radius = 100, straight2 = 200, radius2 = 100, safes1 = [160, 120], safes2 = [150, 110], safes3 = [145, 105], safes4 = [135, 98], straightSafe = TOP_SPEED } = {}) {
    const lobe = (a, r, sa, sb, dir) => [
      segStraight(a, straightSafe),
      ...turn(180, r, sa, dir),
      segStraight(a, straightSafe),
      ...turn(180, r, sb, dir),
    ];
    return [...lobe(straight, radius, safes1, safes2, 1), ...lobe(straight2, radius2, safes3, safes4, -1)];
  },
};

/**
 * Build the drivable centerline from a segment list and fit it to the canvas.
 * Returns { pts, cum, L, m, spans, scale, closed, gap, headingError }.
 */
export function buildTrackPath(track, width = 880, height = 520, padX = 76, padY = 72) {
  const segs = track && Array.isArray(track.segments) ? track.segments : [];
  const raw = [{ x: 0, y: 0, s: 0 }];
  let x = 0, y = 0, h = 0, s = 0;
  const spans = [];
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si];
    const len = Math.max(1, Number(seg.len) || 1);
    const isCurve = seg.type === "curve";
    const radius = isCurve ? Math.max(8, Number(seg.radius) || 60) : 0;
    const dir = isCurve && Number(seg.dir) < 0 ? -1 : 1;
    const R = radius * dir;
    const dA = isCurve ? len / R : 0;
    const n = Math.max(2, Math.ceil(len / 2));
    const startS = s;
    for (let i = 0; i < n; i++) {
      if (isCurve) {
        const da = dA / n;
        const a = h;
        x += R * (Math.sin(a + da) - Math.sin(a));
        y += R * (Math.cos(a) - Math.cos(a + da));
        h += da;
      } else {
        const dl = len / n;
        x += Math.cos(h) * dl;
        y += Math.sin(h) * dl;
      }
      s += len / n;
      raw.push({ x, y, s });
    }
    spans.push({
      index: si,
      type: isCurve ? "curve" : "straight",
      safeSpeed: Math.max(40, Number(seg.safeSpeed) || (isCurve ? 140 : TOP_SPEED)),
      radius, dir, startS, endS: s,
    });
  }
  const gap = Math.hypot(x, y);
  const hn = ((h % TAU) + TAU) % TAU;
  const headingError = Math.min(hn, TAU - hn);
  const loop = raw.slice(0, -1);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of loop) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  const scale = Math.min((width - padX * 2) / bw, (height - padY * 2) / bh);
  const ox = width / 2 - ((minX + maxX) / 2) * scale;
  const oy = height / 2 - ((minY + maxY) / 2) * scale;
  const pts = loop.map((p) => ({ x: p.x * scale + ox, y: p.y * scale + oy }));
  const m = pts.length;
  const cum = loop.map((p) => p.s * scale);
  const L = s * scale;
  const spansScaled = spans.map((sp) => ({ ...sp, startS: sp.startS * scale, endS: sp.endS * scale }));
  return { pts, cum, L, m, spans: spansScaled, scale, turns: Math.round(h / TAU), closed: gap < 1e-6 && headingError < 1e-6, gap, headingError };
}

function pointAt(T, s) {
  s = ((s % T.L) + T.L) % T.L;
  let lo = 0, hi = T.m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (T.cum[mid] <= s) lo = mid; else hi = mid - 1;
  }
  const a = T.pts[lo], b = T.pts[(lo + 1) % T.m];
  const next = lo + 1 < T.m ? T.cum[lo + 1] : T.L;
  const segLen = next - T.cum[lo];
  const t = segLen > 0 ? (s - T.cum[lo]) / segLen : 0;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
    tx: dx / d, ty: dy / d, nx: -dy / d, ny: dx / d,
  };
}

function spanIndexAt(T, s) {
  s = ((s % T.L) + T.L) % T.L;
  const spans = T.spans;
  let lo = 0, hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (spans[mid].startS <= s) lo = mid; else hi = mid - 1;
  }
  return lo;
}

function nextCurve(T, s) {
  s = ((s % T.L) + T.L) % T.L;
  const spans = T.spans;
  const cur = spanIndexAt(T, s);
  for (let k = 0; k < spans.length; k++) {
    const sp = spans[(cur + k) % spans.length];
    if (sp.type !== "curve") continue;
    const dist = k === 0 ? 0 : (((sp.startS - s) % T.L) + T.L) % T.L;
    return { ...sp, dist };
  }
  return null;
}

/** Nearest speed limit within `horizon` px (handles chained curves). */
function lookahead(T, s, horizon) {
  let best = { limit: TOP_SPEED, dist: Infinity };
  const spans = T.spans;
  const cur = spanIndexAt(T, s);
  for (let k = 0; k < spans.length; k++) {
    const sp = spans[(cur + k) % spans.length];
    if (sp.type !== "curve") continue;
    const inside = k === 0 && s >= sp.startS && s < sp.endS;
    const dist = inside ? 0 : (((sp.startS - s) % T.L) + T.L) % T.L;
    if (dist > horizon) break;
    if (sp.safeSpeed < best.limit) best = { limit: sp.safeSpeed, dist };
  }
  return best;
}

function brakeDistance(from, to) {
  return Math.max(0, (from * from - to * to) / (2 * DECEL));
}

function autoGas(car, T) {
  const { limit, dist } = lookahead(T, car.s, 320);
  const target = Math.min(car.top, limit);
  if (car.speed >= target - 0.5) return false;
  // already at the limiting curve: feed gas up to its safe speed
  if (dist <= 1) return true;
  return dist > brakeDistance(car.speed, target) + 16;
}

function makeCar(i, opts = {}) {
  return {
    i,
    lane: opts.lane ?? 0,
    s: 0, speed: 0, lap: 0, spanIdx: 0,
    fin: false, finMs: 0, crashes: 0, crashMs: 0,
    top: opts.top ?? TOP_SPEED,
    skill: opts.skill ?? 0.9,
    deslotRate: opts.deslotRate ?? 0,
    isPlayer: Boolean(opts.isPlayer),
    lapStartMs: 0, bestLapMs: Infinity, lastLapMs: 0,
  };
}

function stepCar(car, T, dt, gas, ctx = {}) {
  if (car.fin) return;
  if (car.crashMs > 0) {
    car.crashMs = Math.max(0, car.crashMs - dt * 1000);
    car.speed = 0;
    return;
  }
  const span = T.spans[car.spanIdx] || T.spans[0];
  const safeHere = span.type === "curve" ? span.safeSpeed : null;
  const cap = Math.min(car.top, safeHere != null ? safeHere : TOP_SPEED);
  if (gas) car.speed = Math.min(cap, car.speed + ACCEL * dt);
  else car.speed = Math.max(0, car.speed - DECEL * dt);
  if (safeHere != null) car.speed = Math.min(car.speed, safeHere);
  car.s += car.speed * dt;
  while (car.s >= T.L) {
    car.s -= T.L;
    car.lap++;
    if (ctx.nowMs !== undefined) {
      car.lastLapMs = ctx.nowMs - car.lapStartMs;
      if (car.lap > 0) car.bestLapMs = Math.min(car.bestLapMs, car.lastLapMs);
      car.lapStartMs = ctx.nowMs;
    }
    ctx.onLap?.(car);
  }
  const idx = spanIndexAt(T, car.s);
  if (idx !== car.spanIdx) {
    const ns = T.spans[idx];
    if (ns.type === "curve" && (ctx.shouldCrash?.(car, ns) ?? false)) {
      car.crashMs = CRASH_MS;
      car.speed = 0;
      car.crashes++;
      car.s = ns.startS;
      car.spanIdx = idx;
      ctx.onCrash?.(car, ns);
      return;
    }
    car.spanIdx = idx;
  }
}

const progressOf = (car, T) => car.lap * T.L + car.s;

/**
 * Deterministic reference race: a clean reference driver (never deslots) vs the
 * level's bots (seeded deslot rolls). Used to prove targets are achievable and
 * to derive endless targets.
 */
export function simulateLevel(level, opts = {}) {
  const T = buildTrackPath(level.track);
  const laps = Math.max(1, level.laps | 0 || 3);
  const rnd = mulberry32((opts.seed ?? 1) >>> 0);
  const b = level.bots || { count: 3, skill: 0.9, deslotRate: 0.07 };
  const botCount = clamp(b.count | 0 || 3, 1, 5);
  const cars = [makeCar(0, { top: TOP_SPEED, deslotRate: 0, isPlayer: true })];
  for (let i = 0; i < botCount; i++) {
    cars.push(makeCar(i + 1, {
      top: TOP_SPEED * (b.skill ?? 0.9),
      skill: b.skill ?? 0.9,
      deslotRate: b.deslotRate ?? 0,
    }));
  }
  const dt = 1 / 60;
  let ms = 0;
  while (ms < RACE_TIMEOUT_MS) {
    ms += dt * 1000;
    for (const car of cars) {
      if (car.fin) continue;
      stepCar(car, T, dt, autoGas(car, T), {
        shouldCrash(car, span) {
          const tooFast = car.speed > span.safeSpeed + CRASH_TOL;
          const unlucky = car.deslotRate > 0 && rnd() < car.deslotRate;
          return tooFast || unlucky;
        },
      });
      if (car.lap >= laps) {
        car.fin = true;
        car.finMs = ms;
      }
    }
    if (cars[0].fin) break;
  }
  const ref = cars[0];
  let position;
  if (ref.fin) {
    position = 1 + cars.filter((c) => c !== ref && c.fin && c.finMs < ref.finMs).length;
  } else {
    position = 1 + cars.filter((c) => c !== ref && progressOf(c, T) > progressOf(ref, T)).length;
  }
  return {
    ms: ref.fin ? ref.finMs : RACE_TIMEOUT_MS,
    position,
    crashes: ref.crashes,
    finished: ref.fin,
    bots: cars.slice(1).map((c) => ({ fin: c.fin, ms: c.fin ? c.finMs : null, crashes: c.crashes })),
  };
}

/** Self-overlap metric (figure-8 tracks intentionally cross). */
export function trackQuality(track) {
  const T = buildTrackPath(track);
  const pts = T.pts, cum = T.cum, n = pts.length;
  let minDist = Infinity;
  for (let i = 0; i < n; i += 3) {
    for (let j = i + 3; j < n; j += 3) {
      const arc = Math.abs(cum[j] - cum[i]);
      if (Math.min(arc, T.L - arc) < 140) continue; // near neighbours along the groove
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < minDist) minDist = d;
    }
  }
  return { minDist, closed: T.closed, scale: T.scale, length: T.L };
}

/* =============================================================
 * LEVEL DATA — 100 handcrafted levels (static literals)
 * ============================================================= */

export const LEVELS = [
  {"id":1,"name":"Rookie Groove","track":{"segments":[{"type":"straight","len":330,"safeSpeed":250},{"type":"curve","len":259.1813939211579,"safeSpeed":199,"radius":165,"dir":1},{"type":"curve","len":259.1813939211579,"safeSpeed":183,"radius":165,"dir":1},{"type":"straight","len":330,"safeSpeed":250},{"type":"curve","len":259.1813939211579,"safeSpeed":183,"radius":165,"dir":1},{"type":"curve","len":259.1813939211579,"safeSpeed":176,"radius":165,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.8,"deslotRate":0.15},"target":{"position":3,"timeSec":41.3}},
  {"id":2,"name":"Wide Line","track":{"segments":[{"type":"straight","len":329,"safeSpeed":250},{"type":"curve","len":257.610597594363,"safeSpeed":196,"radius":164,"dir":1},{"type":"curve","len":257.610597594363,"safeSpeed":180,"radius":164,"dir":1},{"type":"straight","len":329,"safeSpeed":250},{"type":"curve","len":257.610597594363,"safeSpeed":180,"radius":164,"dir":1},{"type":"curve","len":257.610597594363,"safeSpeed":173,"radius":164,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.802,"deslotRate":0.15},"target":{"position":3,"timeSec":41.7}},
  {"id":3,"name":"Gentle Bend","track":{"segments":[{"type":"straight","len":327,"safeSpeed":250},{"type":"curve","len":171.740398396242,"safeSpeed":193,"radius":164,"dir":1},{"type":"curve","len":171.740398396242,"safeSpeed":186,"radius":164,"dir":1},{"type":"curve","len":171.740398396242,"safeSpeed":170,"radius":164,"dir":1},{"type":"straight","len":327,"safeSpeed":250},{"type":"curve","len":171.740398396242,"safeSpeed":186,"radius":164,"dir":1},{"type":"curve","len":171.740398396242,"safeSpeed":170,"radius":164,"dir":1},{"type":"curve","len":171.740398396242,"safeSpeed":163,"radius":164,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.804,"deslotRate":0.15},"target":{"position":3,"timeSec":42.9}},
  {"id":4,"name":"First Flame","track":{"segments":[{"type":"straight","len":326,"safeSpeed":250},{"type":"curve","len":256.0398012675681,"safeSpeed":190,"radius":163,"dir":1},{"type":"curve","len":256.0398012675681,"safeSpeed":183,"radius":163,"dir":1},{"type":"straight","len":326,"safeSpeed":250},{"type":"curve","len":256.0398012675681,"safeSpeed":183,"radius":163,"dir":1},{"type":"curve","len":256.0398012675681,"safeSpeed":167,"radius":163,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.805,"deslotRate":0.15},"target":{"position":3,"timeSec":41.8}},
  {"id":5,"name":"Paperclip","track":{"segments":[{"type":"straight","len":325,"safeSpeed":250},{"type":"curve","len":256.0398012675681,"safeSpeed":196,"radius":163,"dir":1},{"type":"curve","len":256.0398012675681,"safeSpeed":180,"radius":163,"dir":1},{"type":"straight","len":325,"safeSpeed":250},{"type":"curve","len":256.0398012675681,"safeSpeed":180,"radius":163,"dir":1},{"type":"curve","len":256.0398012675681,"safeSpeed":173,"radius":163,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.807,"deslotRate":0.14},"target":{"position":3,"timeSec":41.5}},
  {"id":6,"name":"Speed Bowl","track":{"segments":[{"type":"straight","len":323,"safeSpeed":250},{"type":"curve","len":169.64600329384882,"safeSpeed":194,"radius":162,"dir":1},{"type":"curve","len":169.64600329384882,"safeSpeed":178,"radius":162,"dir":1},{"type":"curve","len":169.64600329384882,"safeSpeed":171,"radius":162,"dir":1},{"type":"straight","len":323,"safeSpeed":250},{"type":"curve","len":169.64600329384882,"safeSpeed":178,"radius":162,"dir":1},{"type":"curve","len":169.64600329384882,"safeSpeed":171,"radius":162,"dir":1},{"type":"curve","len":169.64600329384882,"safeSpeed":155,"radius":162,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.809,"deslotRate":0.14},"target":{"position":3,"timeSec":43.3}},
  {"id":7,"name":"Twin Sweep","track":{"segments":[{"type":"straight","len":322,"safeSpeed":250},{"type":"curve","len":252.89820861397834,"safeSpeed":191,"radius":161,"dir":1},{"type":"curve","len":252.89820861397834,"safeSpeed":184,"radius":161,"dir":1},{"type":"straight","len":322,"safeSpeed":250},{"type":"curve","len":252.89820861397834,"safeSpeed":184,"radius":161,"dir":1},{"type":"curve","len":252.89820861397834,"safeSpeed":168,"radius":161,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.811,"deslotRate":0.14},"target":{"position":3,"timeSec":41.4}},
  {"id":8,"name":"Long Way","track":{"segments":[{"type":"straight","len":321,"safeSpeed":250},{"type":"curve","len":252.89820861397834,"safeSpeed":188,"radius":161,"dir":1},{"type":"curve","len":252.89820861397834,"safeSpeed":181,"radius":161,"dir":1},{"type":"straight","len":321,"safeSpeed":250},{"type":"curve","len":252.89820861397834,"safeSpeed":181,"radius":161,"dir":1},{"type":"curve","len":252.89820861397834,"safeSpeed":165,"radius":161,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.813,"deslotRate":0.14},"target":{"position":3,"timeSec":41.9}},
  {"id":9,"name":"Oval Office","track":{"segments":[{"type":"straight","len":319,"safeSpeed":250},{"type":"curve","len":167.5516081914556,"safeSpeed":185,"radius":160,"dir":1},{"type":"curve","len":167.5516081914556,"safeSpeed":178,"radius":160,"dir":1},{"type":"curve","len":167.5516081914556,"safeSpeed":171,"radius":160,"dir":1},{"type":"straight","len":319,"safeSpeed":250},{"type":"curve","len":167.5516081914556,"safeSpeed":178,"radius":160,"dir":1},{"type":"curve","len":167.5516081914556,"safeSpeed":171,"radius":160,"dir":1},{"type":"curve","len":167.5516081914556,"safeSpeed":155,"radius":160,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.815,"deslotRate":0.14},"target":{"position":2,"timeSec":43.2}},
  {"id":10,"name":"Copper Ring","track":{"segments":[{"type":"straight","len":318,"safeSpeed":250},{"type":"curve","len":251.32741228718345,"safeSpeed":191,"radius":160,"dir":1},{"type":"curve","len":251.32741228718345,"safeSpeed":175,"radius":160,"dir":1},{"type":"straight","len":318,"safeSpeed":250},{"type":"curve","len":251.32741228718345,"safeSpeed":175,"radius":160,"dir":1},{"type":"curve","len":251.32741228718345,"safeSpeed":168,"radius":160,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.816,"deslotRate":0.14},"target":{"position":2,"timeSec":42}},
  {"id":11,"name":"Square One","track":{"segments":[{"type":"straight","len":446,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":188,"radius":105,"dir":1},{"type":"straight","len":243,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":172,"radius":105,"dir":1},{"type":"straight","len":446,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":165,"radius":105,"dir":1},{"type":"straight","len":243,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":158,"radius":105,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.818,"deslotRate":0.14},"target":{"position":2,"timeSec":39.6}},
  {"id":12,"name":"Dock Loop","track":{"segments":[{"type":"straight","len":444,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":185,"radius":104,"dir":1},{"type":"straight","len":242,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":178,"radius":104,"dir":1},{"type":"straight","len":444,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":162,"radius":104,"dir":1},{"type":"straight","len":242,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":155,"radius":104,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.82,"deslotRate":0.14},"target":{"position":2,"timeSec":39.6}},
  {"id":13,"name":"Four Corners","track":{"segments":[{"type":"straight","len":443,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":182,"radius":104,"dir":1},{"type":"straight","len":242,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":175,"radius":104,"dir":1},{"type":"straight","len":443,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":159,"radius":104,"dir":1},{"type":"straight","len":242,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":152,"radius":104,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.822,"deslotRate":0.13},"target":{"position":2,"timeSec":40}},
  {"id":14,"name":"Rounded Run","track":{"segments":[{"type":"straight","len":442,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":188,"radius":103,"dir":1},{"type":"straight","len":241,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":172,"radius":103,"dir":1},{"type":"straight","len":442,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":165,"radius":103,"dir":1},{"type":"straight","len":241,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":149,"radius":103,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.824,"deslotRate":0.13},"target":{"position":2,"timeSec":39.9}},
  {"id":15,"name":"Box Seat","track":{"segments":[{"type":"straight","len":440,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":186,"radius":103,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":170,"radius":103,"dir":1},{"type":"straight","len":440,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":163,"radius":103,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":147,"radius":103,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.825,"deslotRate":0.13},"target":{"position":2,"timeSec":40.2}},
  {"id":16,"name":"Bronze Block","track":{"segments":[{"type":"straight","len":439,"safeSpeed":250},{"type":"curve","len":160.22122533307945,"safeSpeed":183,"radius":102,"dir":1},{"type":"straight","len":239,"safeSpeed":250},{"type":"curve","len":160.22122533307945,"safeSpeed":176,"radius":102,"dir":1},{"type":"straight","len":439,"safeSpeed":250},{"type":"curve","len":160.22122533307945,"safeSpeed":160,"radius":102,"dir":1},{"type":"straight","len":239,"safeSpeed":250},{"type":"curve","len":160.22122533307945,"safeSpeed":153,"radius":102,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.827,"deslotRate":0.13},"target":{"position":2,"timeSec":39.6}},
  {"id":17,"name":"Hairpin Intro","track":{"segments":[{"type":"straight","len":381,"safeSpeed":250},{"type":"curve","len":73.82742735936014,"safeSpeed":180,"radius":94,"dir":1},{"type":"curve","len":73.82742735936014,"safeSpeed":157,"radius":94,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":173,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":150,"radius":53,"dir":1},{"type":"straight","len":381,"safeSpeed":250},{"type":"curve","len":73.82742735936014,"safeSpeed":180,"radius":94,"dir":1},{"type":"curve","len":73.82742735936014,"safeSpeed":157,"radius":94,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":173,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":150,"radius":53,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.829,"deslotRate":0.13},"target":{"position":2,"timeSec":41.1}},
  {"id":18,"name":"Needle Point","track":{"segments":[{"type":"straight","len":379,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":177,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":163,"radius":93,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":170,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":147,"radius":53,"dir":1},{"type":"straight","len":379,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":177,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":163,"radius":93,"dir":1},{"type":"straight","len":240,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":170,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":147,"radius":53,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.831,"deslotRate":0.13},"target":{"position":2,"timeSec":40.9}},
  {"id":19,"name":"Hook Line","track":{"segments":[{"type":"straight","len":378,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":183,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":160,"radius":93,"dir":1},{"type":"straight","len":239,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":167,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":144,"radius":53,"dir":1},{"type":"straight","len":378,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":183,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":160,"radius":93,"dir":1},{"type":"straight","len":239,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":167,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":144,"radius":53,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.833,"deslotRate":0.13},"target":{"position":2,"timeSec":41.3}},
  {"id":20,"name":"Tight Turn","track":{"segments":[{"type":"straight","len":377,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":180,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":157,"radius":93,"dir":1},{"type":"straight","len":238,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":164,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":150,"radius":53,"dir":1},{"type":"straight","len":377,"safeSpeed":250},{"type":"curve","len":73.04202919596268,"safeSpeed":180,"radius":93,"dir":1},{"type":"curve","len":73.04202919596268,"safeSpeed":157,"radius":93,"dir":1},{"type":"straight","len":238,"safeSpeed":250},{"type":"curve","len":41.62610266006476,"safeSpeed":164,"radius":53,"dir":1},{"type":"curve","len":41.62610266006476,"safeSpeed":150,"radius":53,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.835,"deslotRate":0.13},"target":{"position":2,"timeSec":40.9}},
  {"id":21,"name":"Sling Back","track":{"segments":[{"type":"straight","len":376,"safeSpeed":250},{"type":"curve","len":72.25663103256524,"safeSpeed":177,"radius":92,"dir":1},{"type":"curve","len":72.25663103256524,"safeSpeed":154,"radius":92,"dir":1},{"type":"straight","len":238,"safeSpeed":250},{"type":"curve","len":40.840704496667314,"safeSpeed":170,"radius":52,"dir":1},{"type":"curve","len":40.840704496667314,"safeSpeed":147,"radius":52,"dir":1},{"type":"straight","len":376,"safeSpeed":250},{"type":"curve","len":72.25663103256524,"safeSpeed":177,"radius":92,"dir":1},{"type":"curve","len":72.25663103256524,"safeSpeed":154,"radius":92,"dir":1},{"type":"straight","len":238,"safeSpeed":250},{"type":"curve","len":40.840704496667314,"safeSpeed":170,"radius":52,"dir":1},{"type":"curve","len":40.840704496667314,"safeSpeed":147,"radius":52,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.836,"deslotRate":0.12},"target":{"position":1,"timeSec":41.4}},
  {"id":22,"name":"Silver Hook","track":{"segments":[{"type":"straight","len":375,"safeSpeed":250},{"type":"curve","len":72.25663103256524,"safeSpeed":174,"radius":92,"dir":1},{"type":"curve","len":72.25663103256524,"safeSpeed":151,"radius":92,"dir":1},{"type":"straight","len":237,"safeSpeed":250},{"type":"curve","len":40.840704496667314,"safeSpeed":167,"radius":52,"dir":1},{"type":"curve","len":40.840704496667314,"safeSpeed":144,"radius":52,"dir":1},{"type":"straight","len":375,"safeSpeed":250},{"type":"curve","len":72.25663103256524,"safeSpeed":174,"radius":92,"dir":1},{"type":"curve","len":72.25663103256524,"safeSpeed":151,"radius":92,"dir":1},{"type":"straight","len":237,"safeSpeed":250},{"type":"curve","len":40.840704496667314,"safeSpeed":167,"radius":52,"dir":1},{"type":"curve","len":40.840704496667314,"safeSpeed":144,"radius":52,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.838,"deslotRate":0.12},"target":{"position":1,"timeSec":42}},
  {"id":23,"name":"Figure Eight","track":{"segments":[{"type":"straight","len":228,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":180,"radius":105,"dir":1},{"type":"curve","len":164.93361431346415,"safeSpeed":157,"radius":105,"dir":1},{"type":"straight","len":228,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":164,"radius":105,"dir":1},{"type":"curve","len":164.93361431346415,"safeSpeed":141,"radius":105,"dir":1},{"type":"straight","len":214,"safeSpeed":250},{"type":"curve","len":150.79644737231007,"safeSpeed":164,"radius":96,"dir":-1},{"type":"curve","len":150.79644737231007,"safeSpeed":180,"radius":96,"dir":-1},{"type":"straight","len":214,"safeSpeed":250},{"type":"curve","len":150.79644737231007,"safeSpeed":141,"radius":96,"dir":-1},{"type":"curve","len":150.79644737231007,"safeSpeed":157,"radius":96,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.84,"deslotRate":0.12},"target":{"position":1,"timeSec":48.9}},
  {"id":24,"name":"Crossing","track":{"segments":[{"type":"straight","len":227,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":178,"radius":105,"dir":1},{"type":"curve","len":164.93361431346415,"safeSpeed":155,"radius":105,"dir":1},{"type":"straight","len":227,"safeSpeed":250},{"type":"curve","len":164.93361431346415,"safeSpeed":162,"radius":105,"dir":1},{"type":"curve","len":164.93361431346415,"safeSpeed":139,"radius":105,"dir":1},{"type":"straight","len":213,"safeSpeed":250},{"type":"curve","len":150.79644737231007,"safeSpeed":162,"radius":96,"dir":-1},{"type":"curve","len":150.79644737231007,"safeSpeed":178,"radius":96,"dir":-1},{"type":"straight","len":213,"safeSpeed":250},{"type":"curve","len":150.79644737231007,"safeSpeed":139,"radius":96,"dir":-1},{"type":"curve","len":150.79644737231007,"safeSpeed":155,"radius":96,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.842,"deslotRate":0.12},"target":{"position":1,"timeSec":49.2}},
  {"id":25,"name":"Lobe Left","track":{"segments":[{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":175,"radius":104,"dir":1},{"type":"curve","len":163.36281798666926,"safeSpeed":152,"radius":104,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":168,"radius":104,"dir":1},{"type":"curve","len":163.36281798666926,"safeSpeed":145,"radius":104,"dir":1},{"type":"straight","len":212,"safeSpeed":250},{"type":"curve","len":149.22565104551518,"safeSpeed":168,"radius":95,"dir":-1},{"type":"curve","len":149.22565104551518,"safeSpeed":175,"radius":95,"dir":-1},{"type":"straight","len":212,"safeSpeed":250},{"type":"curve","len":149.22565104551518,"safeSpeed":145,"radius":95,"dir":-1},{"type":"curve","len":149.22565104551518,"safeSpeed":152,"radius":95,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.844,"deslotRate":0.12},"target":{"position":1,"timeSec":48.4}},
  {"id":26,"name":"Tangled","track":{"segments":[{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":172,"radius":104,"dir":1},{"type":"curve","len":163.36281798666926,"safeSpeed":149,"radius":104,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":163.36281798666926,"safeSpeed":165,"radius":104,"dir":1},{"type":"curve","len":163.36281798666926,"safeSpeed":142,"radius":104,"dir":1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":149.22565104551518,"safeSpeed":165,"radius":95,"dir":-1},{"type":"curve","len":149.22565104551518,"safeSpeed":172,"radius":95,"dir":-1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":149.22565104551518,"safeSpeed":142,"radius":95,"dir":-1},{"type":"curve","len":149.22565104551518,"safeSpeed":149,"radius":95,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.845,"deslotRate":0.12},"target":{"position":1,"timeSec":49.1}},
  {"id":27,"name":"Knot Speed","track":{"segments":[{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":169,"radius":103,"dir":1},{"type":"curve","len":161.79202165987434,"safeSpeed":155,"radius":103,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":162,"radius":103,"dir":1},{"type":"curve","len":161.79202165987434,"safeSpeed":139,"radius":103,"dir":1},{"type":"straight","len":210,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":162,"radius":94,"dir":-1},{"type":"curve","len":147.6548547187203,"safeSpeed":169,"radius":94,"dir":-1},{"type":"straight","len":210,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":139,"radius":94,"dir":-1},{"type":"curve","len":147.6548547187203,"safeSpeed":155,"radius":94,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.847,"deslotRate":0.12},"target":{"position":1,"timeSec":49.2}},
  {"id":28,"name":"Gold Eight","track":{"segments":[{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":175,"radius":103,"dir":1},{"type":"curve","len":161.79202165987434,"safeSpeed":152,"radius":103,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":161.79202165987434,"safeSpeed":159,"radius":103,"dir":1},{"type":"curve","len":161.79202165987434,"safeSpeed":136,"radius":103,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":159,"radius":94,"dir":-1},{"type":"curve","len":147.6548547187203,"safeSpeed":175,"radius":94,"dir":-1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":136,"radius":94,"dir":-1},{"type":"curve","len":147.6548547187203,"safeSpeed":152,"radius":94,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.849,"deslotRate":0.11},"target":{"position":1,"timeSec":49.8}},
  {"id":29,"name":"Sweeping Oval","track":{"segments":[{"type":"straight","len":293,"safeSpeed":250},{"type":"curve","len":232.4778563656447,"safeSpeed":172,"radius":148,"dir":1},{"type":"curve","len":232.4778563656447,"safeSpeed":156,"radius":148,"dir":1},{"type":"straight","len":293,"safeSpeed":250},{"type":"curve","len":232.4778563656447,"safeSpeed":156,"radius":148,"dir":1},{"type":"curve","len":232.4778563656447,"safeSpeed":149,"radius":148,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.851,"deslotRate":0.11},"target":{"position":1,"timeSec":44.3}},
  {"id":30,"name":"Big Ring","track":{"segments":[{"type":"straight","len":292,"safeSpeed":250},{"type":"curve","len":153.93804002589985,"safeSpeed":169,"radius":147,"dir":1},{"type":"curve","len":153.93804002589985,"safeSpeed":162,"radius":147,"dir":1},{"type":"curve","len":153.93804002589985,"safeSpeed":146,"radius":147,"dir":1},{"type":"straight","len":292,"safeSpeed":250},{"type":"curve","len":153.93804002589985,"safeSpeed":162,"radius":147,"dir":1},{"type":"curve","len":153.93804002589985,"safeSpeed":146,"radius":147,"dir":1},{"type":"curve","len":153.93804002589985,"safeSpeed":139,"radius":147,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.853,"deslotRate":0.11},"target":{"position":1,"timeSec":45.9}},
  {"id":31,"name":"Fast Bank","track":{"segments":[{"type":"straight","len":291,"safeSpeed":250},{"type":"curve","len":230.9070600388498,"safeSpeed":166,"radius":147,"dir":1},{"type":"curve","len":230.9070600388498,"safeSpeed":159,"radius":147,"dir":1},{"type":"straight","len":291,"safeSpeed":250},{"type":"curve","len":230.9070600388498,"safeSpeed":159,"radius":147,"dir":1},{"type":"curve","len":230.9070600388498,"safeSpeed":143,"radius":147,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.855,"deslotRate":0.11},"target":{"position":1,"timeSec":44.5}},
  {"id":32,"name":"Outer Line","track":{"segments":[{"type":"straight","len":289,"safeSpeed":250},{"type":"curve","len":229.3362637120549,"safeSpeed":172,"radius":146,"dir":1},{"type":"curve","len":229.3362637120549,"safeSpeed":156,"radius":146,"dir":1},{"type":"straight","len":289,"safeSpeed":250},{"type":"curve","len":229.3362637120549,"safeSpeed":156,"radius":146,"dir":1},{"type":"curve","len":229.3362637120549,"safeSpeed":149,"radius":146,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.856,"deslotRate":0.11},"target":{"position":1,"timeSec":44}},
  {"id":33,"name":"Flat Out","track":{"segments":[{"type":"straight","len":288,"safeSpeed":250},{"type":"curve","len":152.89084247470325,"safeSpeed":170,"radius":146,"dir":1},{"type":"curve","len":152.89084247470325,"safeSpeed":154,"radius":146,"dir":1},{"type":"curve","len":152.89084247470325,"safeSpeed":147,"radius":146,"dir":1},{"type":"straight","len":288,"safeSpeed":250},{"type":"curve","len":152.89084247470325,"safeSpeed":154,"radius":146,"dir":1},{"type":"curve","len":152.89084247470325,"safeSpeed":147,"radius":146,"dir":1},{"type":"curve","len":152.89084247470325,"safeSpeed":131,"radius":146,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.858,"deslotRate":0.11},"target":{"position":1,"timeSec":46.5}},
  {"id":34,"name":"Platinum Oval","track":{"segments":[{"type":"straight","len":287,"safeSpeed":250},{"type":"curve","len":227.76546738526,"safeSpeed":167,"radius":145,"dir":1},{"type":"curve","len":227.76546738526,"safeSpeed":160,"radius":145,"dir":1},{"type":"straight","len":287,"safeSpeed":250},{"type":"curve","len":227.76546738526,"safeSpeed":160,"radius":145,"dir":1},{"type":"curve","len":227.76546738526,"safeSpeed":144,"radius":145,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.86,"deslotRate":0.11},"target":{"position":1,"timeSec":44}},
  {"id":35,"name":"Corner Office","track":{"segments":[{"type":"straight","len":412,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":164,"radius":93,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":157,"radius":93,"dir":1},{"type":"straight","len":412,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":141,"radius":93,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":134,"radius":93,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.862,"deslotRate":0.11},"target":{"position":1,"timeSec":41.9}},
  {"id":36,"name":"Long Box","track":{"segments":[{"type":"straight","len":411,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":161,"radius":92,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":154,"radius":92,"dir":1},{"type":"straight","len":411,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":147,"radius":92,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":131,"radius":92,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.864,"deslotRate":0.1},"target":{"position":1,"timeSec":42.1}},
  {"id":37,"name":"Wide Apex","track":{"segments":[{"type":"straight","len":409,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":167,"radius":92,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":151,"radius":92,"dir":1},{"type":"straight","len":409,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":144,"radius":92,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":128,"radius":92,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.865,"deslotRate":0.1},"target":{"position":1,"timeSec":42.4}},
  {"id":38,"name":"Short Chute","track":{"segments":[{"type":"straight","len":408,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":164,"radius":91,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":148,"radius":91,"dir":1},{"type":"straight","len":408,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":141,"radius":91,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":134,"radius":91,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.867,"deslotRate":0.1},"target":{"position":1,"timeSec":42.3}},
  {"id":39,"name":"Grid Lock","track":{"segments":[{"type":"straight","len":406,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":161,"radius":91,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":154,"radius":91,"dir":1},{"type":"straight","len":406,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":138,"radius":91,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":142.94246573833559,"safeSpeed":131,"radius":91,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.869,"deslotRate":0.1},"target":{"position":1,"timeSec":42.3}},
  {"id":40,"name":"Diamond Box","track":{"segments":[{"type":"straight","len":405,"safeSpeed":250},{"type":"curve","len":141.3716694115407,"safeSpeed":158,"radius":90,"dir":1},{"type":"straight","len":222,"safeSpeed":250},{"type":"curve","len":141.3716694115407,"safeSpeed":151,"radius":90,"dir":1},{"type":"straight","len":405,"safeSpeed":250},{"type":"curve","len":141.3716694115407,"safeSpeed":135,"radius":90,"dir":1},{"type":"straight","len":222,"safeSpeed":250},{"type":"curve","len":141.3716694115407,"safeSpeed":128,"radius":90,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.871,"deslotRate":0.1},"target":{"position":1,"timeSec":42.9}},
  {"id":41,"name":"Double Hairpin","track":{"segments":[{"type":"straight","len":352,"safeSpeed":250},{"type":"curve","len":66.7588438887831,"safeSpeed":164,"radius":85,"dir":1},{"type":"curve","len":66.7588438887831,"safeSpeed":141,"radius":85,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":38.48451000647496,"safeSpeed":148,"radius":49,"dir":1},{"type":"curve","len":38.48451000647496,"safeSpeed":125,"radius":49,"dir":1},{"type":"straight","len":352,"safeSpeed":250},{"type":"curve","len":66.7588438887831,"safeSpeed":164,"radius":85,"dir":1},{"type":"curve","len":66.7588438887831,"safeSpeed":141,"radius":85,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":38.48451000647496,"safeSpeed":148,"radius":49,"dir":1},{"type":"curve","len":38.48451000647496,"safeSpeed":125,"radius":49,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.873,"deslotRate":0.1},"target":{"position":1,"timeSec":43.9}},
  {"id":42,"name":"Pin Down","track":{"segments":[{"type":"straight","len":350,"safeSpeed":250},{"type":"curve","len":65.97344572538566,"safeSpeed":162,"radius":84,"dir":1},{"type":"curve","len":65.97344572538566,"safeSpeed":139,"radius":84,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":38.48451000647496,"safeSpeed":146,"radius":49,"dir":1},{"type":"curve","len":38.48451000647496,"safeSpeed":123,"radius":49,"dir":1},{"type":"straight","len":350,"safeSpeed":250},{"type":"curve","len":65.97344572538566,"safeSpeed":162,"radius":84,"dir":1},{"type":"curve","len":65.97344572538566,"safeSpeed":139,"radius":84,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":38.48451000647496,"safeSpeed":146,"radius":49,"dir":1},{"type":"curve","len":38.48451000647496,"safeSpeed":123,"radius":49,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.875,"deslotRate":0.1},"target":{"position":1,"timeSec":44.4}},
  {"id":43,"name":"Switch Hook","track":{"segments":[{"type":"straight","len":349,"safeSpeed":250},{"type":"curve","len":65.97344572538566,"safeSpeed":159,"radius":84,"dir":1},{"type":"curve","len":65.97344572538566,"safeSpeed":136,"radius":84,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":152,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":129,"radius":48,"dir":1},{"type":"straight","len":349,"safeSpeed":250},{"type":"curve","len":65.97344572538566,"safeSpeed":159,"radius":84,"dir":1},{"type":"curve","len":65.97344572538566,"safeSpeed":136,"radius":84,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":152,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":129,"radius":48,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.876,"deslotRate":0.09},"target":{"position":1,"timeSec":43.8}},
  {"id":44,"name":"Needle Thread","track":{"segments":[{"type":"straight","len":348,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":156,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":133,"radius":83,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":149,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":126,"radius":48,"dir":1},{"type":"straight","len":348,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":156,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":133,"radius":83,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":149,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":126,"radius":48,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.878,"deslotRate":0.09},"target":{"position":1,"timeSec":44.5}},
  {"id":45,"name":"Snap Back","track":{"segments":[{"type":"straight","len":347,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":153,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":139,"radius":83,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":146,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":123,"radius":48,"dir":1},{"type":"straight","len":347,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":153,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":139,"radius":83,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":146,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":123,"radius":48,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.88,"deslotRate":0.09},"target":{"position":1,"timeSec":44.3}},
  {"id":46,"name":"Master Hook","track":{"segments":[{"type":"straight","len":345,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":159,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":136,"radius":83,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":143,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":120,"radius":48,"dir":1},{"type":"straight","len":345,"safeSpeed":250},{"type":"curve","len":65.18804756198821,"safeSpeed":159,"radius":83,"dir":1},{"type":"curve","len":65.18804756198821,"safeSpeed":136,"radius":83,"dir":1},{"type":"straight","len":223,"safeSpeed":250},{"type":"curve","len":37.69911184307752,"safeSpeed":143,"radius":48,"dir":1},{"type":"curve","len":37.69911184307752,"safeSpeed":120,"radius":48,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.882,"deslotRate":0.09},"target":{"position":1,"timeSec":44.8}},
  {"id":47,"name":"Eight Again","track":{"segments":[{"type":"straight","len":204,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":156,"radius":94,"dir":1},{"type":"curve","len":147.6548547187203,"safeSpeed":133,"radius":94,"dir":1},{"type":"straight","len":204,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":140,"radius":94,"dir":1},{"type":"curve","len":147.6548547187203,"safeSpeed":126,"radius":94,"dir":1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":140,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":156,"radius":86,"dir":-1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":126,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":133,"radius":86,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.884,"deslotRate":0.09},"target":{"position":1,"timeSec":52.8}},
  {"id":48,"name":"Double Cross","track":{"segments":[{"type":"straight","len":203,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":153,"radius":94,"dir":1},{"type":"curve","len":147.6548547187203,"safeSpeed":130,"radius":94,"dir":1},{"type":"straight","len":203,"safeSpeed":250},{"type":"curve","len":147.6548547187203,"safeSpeed":146,"radius":94,"dir":1},{"type":"curve","len":147.6548547187203,"safeSpeed":123,"radius":94,"dir":1},{"type":"straight","len":190,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":146,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":153,"radius":86,"dir":-1},{"type":"straight","len":190,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":123,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":130,"radius":86,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.885,"deslotRate":0.09},"target":{"position":1,"timeSec":53.2}},
  {"id":49,"name":"Lobe Right","track":{"segments":[{"type":"straight","len":202,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":150,"radius":93,"dir":1},{"type":"curve","len":146.08405839192537,"safeSpeed":127,"radius":93,"dir":1},{"type":"straight","len":202,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":143,"radius":93,"dir":1},{"type":"curve","len":146.08405839192537,"safeSpeed":120,"radius":93,"dir":1},{"type":"straight","len":189,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":143,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":150,"radius":86,"dir":-1},{"type":"straight","len":189,"safeSpeed":250},{"type":"curve","len":135.0884841043611,"safeSpeed":120,"radius":86,"dir":-1},{"type":"curve","len":135.0884841043611,"safeSpeed":127,"radius":86,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.887,"deslotRate":0.09},"target":{"position":1,"timeSec":54.2}},
  {"id":50,"name":"Weave","track":{"segments":[{"type":"straight","len":201,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":156,"radius":93,"dir":1},{"type":"curve","len":146.08405839192537,"safeSpeed":133,"radius":93,"dir":1},{"type":"straight","len":201,"safeSpeed":250},{"type":"curve","len":146.08405839192537,"safeSpeed":140,"radius":93,"dir":1},{"type":"curve","len":146.08405839192537,"safeSpeed":117,"radius":93,"dir":1},{"type":"straight","len":188,"safeSpeed":250},{"type":"curve","len":133.5176877775662,"safeSpeed":140,"radius":85,"dir":-1},{"type":"curve","len":133.5176877775662,"safeSpeed":156,"radius":85,"dir":-1},{"type":"straight","len":188,"safeSpeed":250},{"type":"curve","len":133.5176877775662,"safeSpeed":117,"radius":85,"dir":-1},{"type":"curve","len":133.5176877775662,"safeSpeed":133,"radius":85,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.889,"deslotRate":0.09},"target":{"position":1,"timeSec":54.2}},
  {"id":51,"name":"Tangle Two","track":{"segments":[{"type":"straight","len":199,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":154,"radius":92,"dir":1},{"type":"curve","len":144.51326206513048,"safeSpeed":131,"radius":92,"dir":1},{"type":"straight","len":199,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":138,"radius":92,"dir":1},{"type":"curve","len":144.51326206513048,"safeSpeed":115,"radius":92,"dir":1},{"type":"straight","len":187,"safeSpeed":250},{"type":"curve","len":133.5176877775662,"safeSpeed":138,"radius":85,"dir":-1},{"type":"curve","len":133.5176877775662,"safeSpeed":154,"radius":85,"dir":-1},{"type":"straight","len":187,"safeSpeed":250},{"type":"curve","len":133.5176877775662,"safeSpeed":115,"radius":85,"dir":-1},{"type":"curve","len":133.5176877775662,"safeSpeed":131,"radius":85,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.891,"deslotRate":0.08},"target":{"position":1,"timeSec":54.9}},
  {"id":52,"name":"Elite Eight","track":{"segments":[{"type":"straight","len":198,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":151,"radius":92,"dir":1},{"type":"curve","len":144.51326206513048,"safeSpeed":128,"radius":92,"dir":1},{"type":"straight","len":198,"safeSpeed":250},{"type":"curve","len":144.51326206513048,"safeSpeed":144,"radius":92,"dir":1},{"type":"curve","len":144.51326206513048,"safeSpeed":121,"radius":92,"dir":1},{"type":"straight","len":186,"safeSpeed":250},{"type":"curve","len":131.94689145077132,"safeSpeed":144,"radius":84,"dir":-1},{"type":"curve","len":131.94689145077132,"safeSpeed":151,"radius":84,"dir":-1},{"type":"straight","len":186,"safeSpeed":250},{"type":"curve","len":131.94689145077132,"safeSpeed":121,"radius":84,"dir":-1},{"type":"curve","len":131.94689145077132,"safeSpeed":128,"radius":84,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.893,"deslotRate":0.08},"target":{"position":1,"timeSec":53.6}},
  {"id":53,"name":"Oval Rush","track":{"segments":[{"type":"straight","len":262,"safeSpeed":250},{"type":"curve","len":139.2772743091475,"safeSpeed":148,"radius":133,"dir":1},{"type":"curve","len":139.2772743091475,"safeSpeed":141,"radius":133,"dir":1},{"type":"curve","len":139.2772743091475,"safeSpeed":125,"radius":133,"dir":1},{"type":"straight","len":262,"safeSpeed":250},{"type":"curve","len":139.2772743091475,"safeSpeed":141,"radius":133,"dir":1},{"type":"curve","len":139.2772743091475,"safeSpeed":125,"radius":133,"dir":1},{"type":"curve","len":139.2772743091475,"safeSpeed":118,"radius":133,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.895,"deslotRate":0.08},"target":{"position":1,"timeSec":50.1}},
  {"id":54,"name":"Banking","track":{"segments":[{"type":"straight","len":260,"safeSpeed":250},{"type":"curve","len":104.45795573186062,"safeSpeed":145,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":138,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":131,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":115,"radius":133,"dir":1},{"type":"straight","len":260,"safeSpeed":250},{"type":"curve","len":104.45795573186062,"safeSpeed":138,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":131,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":115,"radius":133,"dir":1},{"type":"curve","len":104.45795573186062,"safeSpeed":108,"radius":133,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.896,"deslotRate":0.08},"target":{"position":1,"timeSec":52.8}},
  {"id":55,"name":"Speed Ring","track":{"segments":[{"type":"straight","len":259,"safeSpeed":250},{"type":"curve","len":138.23007675795088,"safeSpeed":151,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":135,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":128,"radius":132,"dir":1},{"type":"straight","len":259,"safeSpeed":250},{"type":"curve","len":138.23007675795088,"safeSpeed":135,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":128,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":112,"radius":132,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.898,"deslotRate":0.08},"target":{"position":1,"timeSec":50.6}},
  {"id":56,"name":"Long Haul","track":{"segments":[{"type":"straight","len":258,"safeSpeed":250},{"type":"curve","len":138.23007675795088,"safeSpeed":148,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":132,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":125,"radius":132,"dir":1},{"type":"straight","len":258,"safeSpeed":250},{"type":"curve","len":138.23007675795088,"safeSpeed":132,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":125,"radius":132,"dir":1},{"type":"curve","len":138.23007675795088,"safeSpeed":118,"radius":132,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.9,"deslotRate":0.08},"target":{"position":1,"timeSec":50.5}},
  {"id":57,"name":"Draft Line","track":{"segments":[{"type":"straight","len":256,"safeSpeed":250},{"type":"curve","len":102.88715940506573,"safeSpeed":145,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":138,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":122,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":115,"radius":131,"dir":1},{"type":"straight","len":256,"safeSpeed":250},{"type":"curve","len":102.88715940506573,"safeSpeed":138,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":122,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":115,"radius":131,"dir":1},{"type":"curve","len":102.88715940506573,"safeSpeed":99,"radius":131,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.902,"deslotRate":0.08},"target":{"position":1,"timeSec":54.3}},
  {"id":58,"name":"Legend Oval","track":{"segments":[{"type":"straight","len":255,"safeSpeed":250},{"type":"curve","len":136.1356816555577,"safeSpeed":142,"radius":130,"dir":1},{"type":"curve","len":136.1356816555577,"safeSpeed":135,"radius":130,"dir":1},{"type":"curve","len":136.1356816555577,"safeSpeed":119,"radius":130,"dir":1},{"type":"straight","len":255,"safeSpeed":250},{"type":"curve","len":136.1356816555577,"safeSpeed":135,"radius":130,"dir":1},{"type":"curve","len":136.1356816555577,"safeSpeed":119,"radius":130,"dir":1},{"type":"curve","len":136.1356816555577,"safeSpeed":112,"radius":130,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.904,"deslotRate":0.08},"target":{"position":1,"timeSec":51.9}},
  {"id":59,"name":"Box Rush","track":{"segments":[{"type":"straight","len":378,"safeSpeed":250},{"type":"curve","len":63.61725123519331,"safeSpeed":148,"radius":81,"dir":1},{"type":"curve","len":63.61725123519331,"safeSpeed":132,"radius":81,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":63.61725123519331,"safeSpeed":132,"radius":81,"dir":1},{"type":"curve","len":63.61725123519331,"safeSpeed":125,"radius":81,"dir":1},{"type":"straight","len":378,"safeSpeed":250},{"type":"curve","len":63.61725123519331,"safeSpeed":125,"radius":81,"dir":1},{"type":"curve","len":63.61725123519331,"safeSpeed":109,"radius":81,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":63.61725123519331,"safeSpeed":109,"radius":81,"dir":1},{"type":"curve","len":63.61725123519331,"safeSpeed":148,"radius":81,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.905,"deslotRate":0.07},"target":{"position":1,"timeSec":47.2}},
  {"id":60,"name":"Corner Carve","track":{"segments":[{"type":"straight","len":377,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":146,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":130,"radius":80,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":130,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":123,"radius":80,"dir":1},{"type":"straight","len":377,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":123,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":107,"radius":80,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":107,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":146,"radius":80,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.907,"deslotRate":0.07},"target":{"position":1,"timeSec":47.9}},
  {"id":61,"name":"Tight Box","track":{"segments":[{"type":"straight","len":375,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":143,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":136,"radius":80,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":136,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":120,"radius":80,"dir":1},{"type":"straight","len":375,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":120,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":113,"radius":80,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":62.83185307179586,"safeSpeed":113,"radius":80,"dir":1},{"type":"curve","len":62.83185307179586,"safeSpeed":143,"radius":80,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.909,"deslotRate":0.07},"target":{"position":1,"timeSec":46.8}},
  {"id":62,"name":"Apex Hunt","track":{"segments":[{"type":"straight","len":374,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":140,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":133,"radius":79,"dir":1},{"type":"straight","len":207,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":133,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":117,"radius":79,"dir":1},{"type":"straight","len":374,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":117,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":110,"radius":79,"dir":1},{"type":"straight","len":207,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":110,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":140,"radius":79,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.911,"deslotRate":0.07},"target":{"position":1,"timeSec":47.8}},
  {"id":63,"name":"Square Speed","track":{"segments":[{"type":"straight","len":372,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":137,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":130,"radius":79,"dir":1},{"type":"straight","len":206,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":130,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":123,"radius":79,"dir":1},{"type":"straight","len":372,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":123,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":107,"radius":79,"dir":1},{"type":"straight","len":206,"safeSpeed":250},{"type":"curve","len":62.04645490839842,"safeSpeed":107,"radius":79,"dir":1},{"type":"curve","len":62.04645490839842,"safeSpeed":137,"radius":79,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.913,"deslotRate":0.07},"target":{"position":1,"timeSec":47.8}},
  {"id":64,"name":"Final Box","track":{"segments":[{"type":"straight","len":371,"safeSpeed":250},{"type":"curve","len":61.261056745000964,"safeSpeed":143,"radius":78,"dir":1},{"type":"curve","len":61.261056745000964,"safeSpeed":127,"radius":78,"dir":1},{"type":"straight","len":205,"safeSpeed":250},{"type":"curve","len":61.261056745000964,"safeSpeed":127,"radius":78,"dir":1},{"type":"curve","len":61.261056745000964,"safeSpeed":120,"radius":78,"dir":1},{"type":"straight","len":371,"safeSpeed":250},{"type":"curve","len":61.261056745000964,"safeSpeed":120,"radius":78,"dir":1},{"type":"curve","len":61.261056745000964,"safeSpeed":104,"radius":78,"dir":1},{"type":"straight","len":205,"safeSpeed":250},{"type":"curve","len":61.261056745000964,"safeSpeed":104,"radius":78,"dir":1},{"type":"curve","len":61.261056745000964,"safeSpeed":143,"radius":78,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.915,"deslotRate":0.07},"target":{"position":1,"timeSec":48.7}},
  {"id":65,"name":"Hairpin Fury","track":{"segments":[{"type":"straight","len":322,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":140,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":117,"radius":75,"dir":1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":124,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":110,"radius":44,"dir":1},{"type":"straight","len":322,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":140,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":117,"radius":75,"dir":1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":124,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":110,"radius":44,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.916,"deslotRate":0.07},"target":{"position":1,"timeSec":47.8}},
  {"id":66,"name":"Pinch","track":{"segments":[{"type":"straight","len":321,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":137,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":114,"radius":75,"dir":1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":130,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":107,"radius":44,"dir":1},{"type":"straight","len":321,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":137,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":114,"radius":75,"dir":1},{"type":"straight","len":211,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":130,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":107,"radius":44,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.918,"deslotRate":0.06},"target":{"position":1,"timeSec":48.8}},
  {"id":67,"name":"Thread Needle","track":{"segments":[{"type":"straight","len":320,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":134,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":111,"radius":75,"dir":1},{"type":"straight","len":210,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":127,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":104,"radius":44,"dir":1},{"type":"straight","len":320,"safeSpeed":250},{"type":"curve","len":58.90486225480862,"safeSpeed":134,"radius":75,"dir":1},{"type":"curve","len":58.90486225480862,"safeSpeed":111,"radius":75,"dir":1},{"type":"straight","len":210,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":127,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":104,"radius":44,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.92,"deslotRate":0.06},"target":{"position":1,"timeSec":49.9}},
  {"id":68,"name":"Whip Back","track":{"segments":[{"type":"straight","len":319,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":140,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":117,"radius":74,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":124,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":101,"radius":44,"dir":1},{"type":"straight","len":319,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":140,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":117,"radius":74,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":124,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":101,"radius":44,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.922,"deslotRate":0.06},"target":{"position":1,"timeSec":49.5}},
  {"id":69,"name":"Knife Edge","track":{"segments":[{"type":"straight","len":318,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":138,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":115,"radius":74,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":122,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":99,"radius":44,"dir":1},{"type":"straight","len":318,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":138,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":115,"radius":74,"dir":1},{"type":"straight","len":209,"safeSpeed":250},{"type":"curve","len":34.55751918948772,"safeSpeed":122,"radius":44,"dir":1},{"type":"curve","len":34.55751918948772,"safeSpeed":99,"radius":44,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.924,"deslotRate":0.06},"target":{"position":1,"timeSec":50.1}},
  {"id":70,"name":"Final Hook","track":{"segments":[{"type":"straight","len":316,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":135,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":112,"radius":74,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":33.772121026090275,"safeSpeed":128,"radius":43,"dir":1},{"type":"curve","len":33.772121026090275,"safeSpeed":105,"radius":43,"dir":1},{"type":"straight","len":316,"safeSpeed":250},{"type":"curve","len":58.119464091411174,"safeSpeed":135,"radius":74,"dir":1},{"type":"curve","len":58.119464091411174,"safeSpeed":112,"radius":74,"dir":1},{"type":"straight","len":208,"safeSpeed":250},{"type":"curve","len":33.772121026090275,"safeSpeed":128,"radius":43,"dir":1},{"type":"curve","len":33.772121026090275,"safeSpeed":105,"radius":43,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.925,"deslotRate":0.06},"target":{"position":1,"timeSec":49.3}},
  {"id":71,"name":"Eight Fury","track":{"segments":[{"type":"straight","len":179,"safeSpeed":250},{"type":"curve","len":130.37609512397643,"safeSpeed":132,"radius":83,"dir":1},{"type":"curve","len":130.37609512397643,"safeSpeed":109,"radius":83,"dir":1},{"type":"straight","len":179,"safeSpeed":250},{"type":"curve","len":130.37609512397643,"safeSpeed":125,"radius":83,"dir":1},{"type":"curve","len":130.37609512397643,"safeSpeed":102,"radius":83,"dir":1},{"type":"straight","len":168,"safeSpeed":250},{"type":"curve","len":120.95131716320704,"safeSpeed":125,"radius":77,"dir":-1},{"type":"curve","len":120.95131716320704,"safeSpeed":132,"radius":77,"dir":-1},{"type":"straight","len":168,"safeSpeed":250},{"type":"curve","len":120.95131716320704,"safeSpeed":102,"radius":77,"dir":-1},{"type":"curve","len":120.95131716320704,"safeSpeed":109,"radius":77,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.927,"deslotRate":0.06},"target":{"position":1,"timeSec":60.3}},
  {"id":72,"name":"Cross Fire","track":{"segments":[{"type":"straight","len":178,"safeSpeed":250},{"type":"curve","len":130.37609512397643,"safeSpeed":129,"radius":83,"dir":1},{"type":"curve","len":130.37609512397643,"safeSpeed":115,"radius":83,"dir":1},{"type":"straight","len":178,"safeSpeed":250},{"type":"curve","len":130.37609512397643,"safeSpeed":122,"radius":83,"dir":1},{"type":"curve","len":130.37609512397643,"safeSpeed":99,"radius":83,"dir":1},{"type":"straight","len":167,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":122,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":129,"radius":76,"dir":-1},{"type":"straight","len":167,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":99,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":115,"radius":76,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.929,"deslotRate":0.06},"target":{"position":1,"timeSec":60.4}},
  {"id":73,"name":"Twin Lobe","track":{"segments":[{"type":"straight","len":177,"safeSpeed":250},{"type":"curve","len":128.8052987971815,"safeSpeed":135,"radius":82,"dir":1},{"type":"curve","len":128.8052987971815,"safeSpeed":112,"radius":82,"dir":1},{"type":"straight","len":177,"safeSpeed":250},{"type":"curve","len":128.8052987971815,"safeSpeed":119,"radius":82,"dir":1},{"type":"curve","len":128.8052987971815,"safeSpeed":96,"radius":82,"dir":1},{"type":"straight","len":166,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":119,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":135,"radius":76,"dir":-1},{"type":"straight","len":166,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":96,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":112,"radius":76,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.931,"deslotRate":0.06},"target":{"position":1,"timeSec":61.8}},
  {"id":74,"name":"Knot Work","track":{"segments":[{"type":"straight","len":176,"safeSpeed":250},{"type":"curve","len":128.8052987971815,"safeSpeed":132,"radius":82,"dir":1},{"type":"curve","len":128.8052987971815,"safeSpeed":109,"radius":82,"dir":1},{"type":"straight","len":176,"safeSpeed":250},{"type":"curve","len":128.8052987971815,"safeSpeed":116,"radius":82,"dir":1},{"type":"curve","len":128.8052987971815,"safeSpeed":102,"radius":82,"dir":1},{"type":"straight","len":165,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":116,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":132,"radius":76,"dir":-1},{"type":"straight","len":165,"safeSpeed":250},{"type":"curve","len":119.38052083641213,"safeSpeed":102,"radius":76,"dir":-1},{"type":"curve","len":119.38052083641213,"safeSpeed":109,"radius":76,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.933,"deslotRate":0.05},"target":{"position":1,"timeSec":60.7}},
  {"id":75,"name":"Weave Fast","track":{"segments":[{"type":"straight","len":175,"safeSpeed":250},{"type":"curve","len":127.23450247038662,"safeSpeed":129,"radius":81,"dir":1},{"type":"curve","len":127.23450247038662,"safeSpeed":106,"radius":81,"dir":1},{"type":"straight","len":175,"safeSpeed":250},{"type":"curve","len":127.23450247038662,"safeSpeed":122,"radius":81,"dir":1},{"type":"curve","len":127.23450247038662,"safeSpeed":99,"radius":81,"dir":1},{"type":"straight","len":164,"safeSpeed":250},{"type":"curve","len":117.80972450961724,"safeSpeed":122,"radius":75,"dir":-1},{"type":"curve","len":117.80972450961724,"safeSpeed":129,"radius":75,"dir":-1},{"type":"straight","len":164,"safeSpeed":250},{"type":"curve","len":117.80972450961724,"safeSpeed":99,"radius":75,"dir":-1},{"type":"curve","len":117.80972450961724,"safeSpeed":106,"radius":75,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.935,"deslotRate":0.05},"target":{"position":1,"timeSec":61.7}},
  {"id":76,"name":"Final Eight","track":{"segments":[{"type":"straight","len":174,"safeSpeed":250},{"type":"curve","len":127.23450247038662,"safeSpeed":126,"radius":81,"dir":1},{"type":"curve","len":127.23450247038662,"safeSpeed":103,"radius":81,"dir":1},{"type":"straight","len":174,"safeSpeed":250},{"type":"curve","len":127.23450247038662,"safeSpeed":119,"radius":81,"dir":1},{"type":"curve","len":127.23450247038662,"safeSpeed":96,"radius":81,"dir":1},{"type":"straight","len":163,"safeSpeed":250},{"type":"curve","len":117.80972450961724,"safeSpeed":119,"radius":75,"dir":-1},{"type":"curve","len":117.80972450961724,"safeSpeed":126,"radius":75,"dir":-1},{"type":"straight","len":163,"safeSpeed":250},{"type":"curve","len":117.80972450961724,"safeSpeed":96,"radius":75,"dir":-1},{"type":"curve","len":117.80972450961724,"safeSpeed":103,"radius":75,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.936,"deslotRate":0.05},"target":{"position":1,"timeSec":63.2}},
  {"id":77,"name":"Oval Master","track":{"segments":[{"type":"straight","len":230,"safeSpeed":250},{"type":"curve","len":124.61650859239512,"safeSpeed":132,"radius":119,"dir":1},{"type":"curve","len":124.61650859239512,"safeSpeed":116,"radius":119,"dir":1},{"type":"curve","len":124.61650859239512,"safeSpeed":109,"radius":119,"dir":1},{"type":"straight","len":230,"safeSpeed":250},{"type":"curve","len":124.61650859239512,"safeSpeed":116,"radius":119,"dir":1},{"type":"curve","len":124.61650859239512,"safeSpeed":109,"radius":119,"dir":1},{"type":"curve","len":124.61650859239512,"safeSpeed":93,"radius":119,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.938,"deslotRate":0.05},"target":{"position":1,"timeSec":56.8}},
  {"id":78,"name":"Ring Master","track":{"segments":[{"type":"straight","len":229,"safeSpeed":250},{"type":"curve","len":92.6769832808989,"safeSpeed":130,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":114,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":107,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":91,"radius":118,"dir":1},{"type":"straight","len":229,"safeSpeed":250},{"type":"curve","len":92.6769832808989,"safeSpeed":114,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":107,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":91,"radius":118,"dir":1},{"type":"curve","len":92.6769832808989,"safeSpeed":84,"radius":118,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.94,"deslotRate":0.05},"target":{"position":1,"timeSec":62.4}},
  {"id":79,"name":"Speed Master","track":{"segments":[{"type":"straight","len":228,"safeSpeed":250},{"type":"curve","len":123.56931104119852,"safeSpeed":127,"radius":118,"dir":1},{"type":"curve","len":123.56931104119852,"safeSpeed":120,"radius":118,"dir":1},{"type":"curve","len":123.56931104119852,"safeSpeed":104,"radius":118,"dir":1},{"type":"straight","len":228,"safeSpeed":250},{"type":"curve","len":123.56931104119852,"safeSpeed":120,"radius":118,"dir":1},{"type":"curve","len":123.56931104119852,"safeSpeed":104,"radius":118,"dir":1},{"type":"curve","len":123.56931104119852,"safeSpeed":97,"radius":118,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.942,"deslotRate":0.05},"target":{"position":1,"timeSec":56.8}},
  {"id":80,"name":"Line Master","track":{"segments":[{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":122.52211349000193,"safeSpeed":124,"radius":117,"dir":1},{"type":"curve","len":122.52211349000193,"safeSpeed":117,"radius":117,"dir":1},{"type":"curve","len":122.52211349000193,"safeSpeed":101,"radius":117,"dir":1},{"type":"straight","len":226,"safeSpeed":250},{"type":"curve","len":122.52211349000193,"safeSpeed":117,"radius":117,"dir":1},{"type":"curve","len":122.52211349000193,"safeSpeed":101,"radius":117,"dir":1},{"type":"curve","len":122.52211349000193,"safeSpeed":94,"radius":117,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.944,"deslotRate":0.05},"target":{"position":1,"timeSec":58.2}},
  {"id":81,"name":"Box Master","track":{"segments":[{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":91.89158511750145,"safeSpeed":121,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":114,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":107,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":91,"radius":117,"dir":1},{"type":"straight","len":225,"safeSpeed":250},{"type":"curve","len":91.89158511750145,"safeSpeed":114,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":107,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":91,"radius":117,"dir":1},{"type":"curve","len":91.89158511750145,"safeSpeed":84,"radius":117,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.945,"deslotRate":0.04},"target":{"position":1,"timeSec":62.5}},
  {"id":82,"name":"Corner Master","track":{"segments":[{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":121.47491593880532,"safeSpeed":127,"radius":116,"dir":1},{"type":"curve","len":121.47491593880532,"safeSpeed":111,"radius":116,"dir":1},{"type":"curve","len":121.47491593880532,"safeSpeed":104,"radius":116,"dir":1},{"type":"straight","len":224,"safeSpeed":250},{"type":"curve","len":121.47491593880532,"safeSpeed":111,"radius":116,"dir":1},{"type":"curve","len":121.47491593880532,"safeSpeed":104,"radius":116,"dir":1},{"type":"curve","len":121.47491593880532,"safeSpeed":88,"radius":116,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.947,"deslotRate":0.04},"target":{"position":1,"timeSec":59}},
  {"id":83,"name":"Hook Master","track":{"segments":[{"type":"straight","len":344,"safeSpeed":250},{"type":"curve","len":54.19247327442393,"safeSpeed":124,"radius":69,"dir":1},{"type":"curve","len":54.19247327442393,"safeSpeed":108,"radius":69,"dir":1},{"type":"straight","len":192,"safeSpeed":250},{"type":"curve","len":54.19247327442393,"safeSpeed":108,"radius":69,"dir":1},{"type":"curve","len":54.19247327442393,"safeSpeed":101,"radius":69,"dir":1},{"type":"straight","len":344,"safeSpeed":250},{"type":"curve","len":54.19247327442393,"safeSpeed":101,"radius":69,"dir":1},{"type":"curve","len":54.19247327442393,"safeSpeed":94,"radius":69,"dir":1},{"type":"straight","len":192,"safeSpeed":250},{"type":"curve","len":54.19247327442393,"safeSpeed":94,"radius":69,"dir":1},{"type":"curve","len":54.19247327442393,"safeSpeed":124,"radius":69,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.949,"deslotRate":0.04},"target":{"position":1,"timeSec":53}},
  {"id":84,"name":"Pin Master","track":{"segments":[{"type":"straight","len":343,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":121,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":114,"radius":68,"dir":1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":114,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":98,"radius":68,"dir":1},{"type":"straight","len":343,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":98,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":91,"radius":68,"dir":1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":91,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":121,"radius":68,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.951,"deslotRate":0.04},"target":{"position":1,"timeSec":53.7}},
  {"id":85,"name":"Eight Master","track":{"segments":[{"type":"straight","len":341,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":118,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":111,"radius":68,"dir":1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":111,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":95,"radius":68,"dir":1},{"type":"straight","len":341,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":95,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":88,"radius":68,"dir":1},{"type":"straight","len":191,"safeSpeed":250},{"type":"curve","len":53.40707511102649,"safeSpeed":88,"radius":68,"dir":1},{"type":"curve","len":53.40707511102649,"safeSpeed":118,"radius":68,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.953,"deslotRate":0.04},"target":{"position":1,"timeSec":55.1}},
  {"id":86,"name":"Cross Master","track":{"segments":[{"type":"straight","len":340,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":124,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":108,"radius":67,"dir":1},{"type":"straight","len":190,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":108,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":101,"radius":67,"dir":1},{"type":"straight","len":340,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":101,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":85,"radius":67,"dir":1},{"type":"straight","len":190,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":85,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":124,"radius":67,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.955,"deslotRate":0.04},"target":{"position":1,"timeSec":55}},
  {"id":87,"name":"Lobe Master","track":{"segments":[{"type":"straight","len":338,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":122,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":106,"radius":67,"dir":1},{"type":"straight","len":189,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":106,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":99,"radius":67,"dir":1},{"type":"straight","len":338,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":99,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":84,"radius":67,"dir":1},{"type":"straight","len":189,"safeSpeed":250},{"type":"curve","len":52.621676947629034,"safeSpeed":84,"radius":67,"dir":1},{"type":"curve","len":52.621676947629034,"safeSpeed":122,"radius":67,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.956,"deslotRate":0.04},"target":{"position":1,"timeSec":55.8}},
  {"id":88,"name":"Weave Master","track":{"segments":[{"type":"straight","len":337,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":119,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":112,"radius":66,"dir":1},{"type":"straight","len":188,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":112,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":96,"radius":66,"dir":1},{"type":"straight","len":337,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":96,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":89,"radius":66,"dir":1},{"type":"straight","len":188,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":89,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":119,"radius":66,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.958,"deslotRate":0.04},"target":{"position":1,"timeSec":54.3}},
  {"id":89,"name":"Grand Oval","track":{"segments":[{"type":"straight","len":293,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":116,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":93,"radius":66,"dir":1},{"type":"straight","len":197,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":109,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":86,"radius":40,"dir":1},{"type":"straight","len":293,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":116,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":93,"radius":66,"dir":1},{"type":"straight","len":197,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":109,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":86,"radius":40,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.96,"deslotRate":0.03},"target":{"position":1,"timeSec":56.9}},
  {"id":90,"name":"Grand Ring","track":{"segments":[{"type":"straight","len":292,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":113,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":99,"radius":66,"dir":1},{"type":"straight","len":196,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":106,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":84,"radius":40,"dir":1},{"type":"straight","len":292,"safeSpeed":250},{"type":"curve","len":51.83627878423159,"safeSpeed":113,"radius":66,"dir":1},{"type":"curve","len":51.83627878423159,"safeSpeed":99,"radius":66,"dir":1},{"type":"straight","len":196,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":106,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":84,"radius":40,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.962,"deslotRate":0.03},"target":{"position":1,"timeSec":56.2}},
  {"id":91,"name":"Grand Box","track":{"segments":[{"type":"straight","len":291,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":119,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":96,"radius":65,"dir":1},{"type":"straight","len":195,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":103,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":84,"radius":40,"dir":1},{"type":"straight","len":291,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":119,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":96,"radius":65,"dir":1},{"type":"straight","len":195,"safeSpeed":250},{"type":"curve","len":31.41592653589793,"safeSpeed":103,"radius":40,"dir":1},{"type":"curve","len":31.41592653589793,"safeSpeed":84,"radius":40,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.964,"deslotRate":0.03},"target":{"position":1,"timeSec":56.6}},
  {"id":92,"name":"Grand Corner","track":{"segments":[{"type":"straight","len":290,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":116,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":93,"radius":65,"dir":1},{"type":"straight","len":195,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":100,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":86,"radius":39,"dir":1},{"type":"straight","len":290,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":116,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":93,"radius":65,"dir":1},{"type":"straight","len":195,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":100,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":86,"radius":39,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.965,"deslotRate":0.03},"target":{"position":1,"timeSec":56.5}},
  {"id":93,"name":"Grand Hook","track":{"segments":[{"type":"straight","len":288,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":113,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":90,"radius":65,"dir":1},{"type":"straight","len":194,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":106,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":84,"radius":39,"dir":1},{"type":"straight","len":288,"safeSpeed":250},{"type":"curve","len":51.050880620834135,"safeSpeed":113,"radius":65,"dir":1},{"type":"curve","len":51.050880620834135,"safeSpeed":90,"radius":65,"dir":1},{"type":"straight","len":194,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":106,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":84,"radius":39,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.967,"deslotRate":0.03},"target":{"position":1,"timeSec":58}},
  {"id":94,"name":"Grand Pin","track":{"segments":[{"type":"straight","len":287,"safeSpeed":250},{"type":"curve","len":50.26548245743669,"safeSpeed":110,"radius":64,"dir":1},{"type":"curve","len":50.26548245743669,"safeSpeed":87,"radius":64,"dir":1},{"type":"straight","len":194,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":103,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":84,"radius":39,"dir":1},{"type":"straight","len":287,"safeSpeed":250},{"type":"curve","len":50.26548245743669,"safeSpeed":110,"radius":64,"dir":1},{"type":"curve","len":50.26548245743669,"safeSpeed":87,"radius":64,"dir":1},{"type":"straight","len":194,"safeSpeed":250},{"type":"curve","len":30.630528372500482,"safeSpeed":103,"radius":39,"dir":1},{"type":"curve","len":30.630528372500482,"safeSpeed":84,"radius":39,"dir":1}]},"laps":3,"bots":{"count":3,"skill":0.969,"deslotRate":0.03},"target":{"position":1,"timeSec":58.8}},
  {"id":95,"name":"Grand Eight","track":{"segments":[{"type":"straight","len":155,"safeSpeed":250},{"type":"curve","len":113.09733552923255,"safeSpeed":116,"radius":72,"dir":1},{"type":"curve","len":113.09733552923255,"safeSpeed":93,"radius":72,"dir":1},{"type":"straight","len":155,"safeSpeed":250},{"type":"curve","len":113.09733552923255,"safeSpeed":100,"radius":72,"dir":1},{"type":"curve","len":113.09733552923255,"safeSpeed":84,"radius":72,"dir":1},{"type":"straight","len":145,"safeSpeed":250},{"type":"curve","len":105.24335389525807,"safeSpeed":100,"radius":67,"dir":-1},{"type":"curve","len":105.24335389525807,"safeSpeed":116,"radius":67,"dir":-1},{"type":"straight","len":145,"safeSpeed":250},{"type":"curve","len":105.24335389525807,"safeSpeed":84,"radius":67,"dir":-1},{"type":"curve","len":105.24335389525807,"safeSpeed":93,"radius":67,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.971,"deslotRate":0.03},"target":{"position":1,"timeSec":69.9}},
  {"id":96,"name":"Grand Cross","track":{"segments":[{"type":"straight","len":154,"safeSpeed":250},{"type":"curve","len":113.09733552923255,"safeSpeed":114,"radius":72,"dir":1},{"type":"curve","len":113.09733552923255,"safeSpeed":91,"radius":72,"dir":1},{"type":"straight","len":154,"safeSpeed":250},{"type":"curve","len":113.09733552923255,"safeSpeed":98,"radius":72,"dir":1},{"type":"curve","len":113.09733552923255,"safeSpeed":84,"radius":72,"dir":1},{"type":"straight","len":144,"safeSpeed":250},{"type":"curve","len":105.24335389525807,"safeSpeed":98,"radius":67,"dir":-1},{"type":"curve","len":105.24335389525807,"safeSpeed":114,"radius":67,"dir":-1},{"type":"straight","len":144,"safeSpeed":250},{"type":"curve","len":105.24335389525807,"safeSpeed":84,"radius":67,"dir":-1},{"type":"curve","len":105.24335389525807,"safeSpeed":91,"radius":67,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.973,"deslotRate":0.03},"target":{"position":1,"timeSec":70.4}},
  {"id":97,"name":"Grand Lobe","track":{"segments":[{"type":"straight","len":153,"safeSpeed":250},{"type":"curve","len":111.52653920243766,"safeSpeed":111,"radius":71,"dir":1},{"type":"curve","len":111.52653920243766,"safeSpeed":88,"radius":71,"dir":1},{"type":"straight","len":153,"safeSpeed":250},{"type":"curve","len":111.52653920243766,"safeSpeed":104,"radius":71,"dir":1},{"type":"curve","len":111.52653920243766,"safeSpeed":84,"radius":71,"dir":1},{"type":"straight","len":143,"safeSpeed":250},{"type":"curve","len":103.67255756846318,"safeSpeed":104,"radius":66,"dir":-1},{"type":"curve","len":103.67255756846318,"safeSpeed":111,"radius":66,"dir":-1},{"type":"straight","len":143,"safeSpeed":250},{"type":"curve","len":103.67255756846318,"safeSpeed":84,"radius":66,"dir":-1},{"type":"curve","len":103.67255756846318,"safeSpeed":88,"radius":66,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.975,"deslotRate":0.02},"target":{"position":1,"timeSec":70.4}},
  {"id":98,"name":"Grand Weave","track":{"segments":[{"type":"straight","len":152,"safeSpeed":250},{"type":"curve","len":111.52653920243766,"safeSpeed":108,"radius":71,"dir":1},{"type":"curve","len":111.52653920243766,"safeSpeed":85,"radius":71,"dir":1},{"type":"straight","len":152,"safeSpeed":250},{"type":"curve","len":111.52653920243766,"safeSpeed":101,"radius":71,"dir":1},{"type":"curve","len":111.52653920243766,"safeSpeed":84,"radius":71,"dir":1},{"type":"straight","len":142,"safeSpeed":250},{"type":"curve","len":103.67255756846318,"safeSpeed":101,"radius":66,"dir":-1},{"type":"curve","len":103.67255756846318,"safeSpeed":108,"radius":66,"dir":-1},{"type":"straight","len":142,"safeSpeed":250},{"type":"curve","len":103.67255756846318,"safeSpeed":84,"radius":66,"dir":-1},{"type":"curve","len":103.67255756846318,"safeSpeed":85,"radius":66,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.976,"deslotRate":0.02},"target":{"position":1,"timeSec":71.4}},
  {"id":99,"name":"Grand Speed","track":{"segments":[{"type":"straight","len":151,"safeSpeed":250},{"type":"curve","len":109.95574287564276,"safeSpeed":105,"radius":70,"dir":1},{"type":"curve","len":109.95574287564276,"safeSpeed":91,"radius":70,"dir":1},{"type":"straight","len":151,"safeSpeed":250},{"type":"curve","len":109.95574287564276,"safeSpeed":98,"radius":70,"dir":1},{"type":"curve","len":109.95574287564276,"safeSpeed":84,"radius":70,"dir":1},{"type":"straight","len":141,"safeSpeed":250},{"type":"curve","len":102.10176124166827,"safeSpeed":98,"radius":65,"dir":-1},{"type":"curve","len":102.10176124166827,"safeSpeed":105,"radius":65,"dir":-1},{"type":"straight","len":141,"safeSpeed":250},{"type":"curve","len":102.10176124166827,"safeSpeed":84,"radius":65,"dir":-1},{"type":"curve","len":102.10176124166827,"safeSpeed":91,"radius":65,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.978,"deslotRate":0.02},"target":{"position":1,"timeSec":70.5}},
  {"id":100,"name":"Slot Car Legend","track":{"segments":[{"type":"straight","len":150,"safeSpeed":250},{"type":"curve","len":109.95574287564276,"safeSpeed":111,"radius":70,"dir":1},{"type":"curve","len":109.95574287564276,"safeSpeed":88,"radius":70,"dir":1},{"type":"straight","len":150,"safeSpeed":250},{"type":"curve","len":109.95574287564276,"safeSpeed":95,"radius":70,"dir":1},{"type":"curve","len":109.95574287564276,"safeSpeed":84,"radius":70,"dir":1},{"type":"straight","len":140,"safeSpeed":250},{"type":"curve","len":102.10176124166827,"safeSpeed":95,"radius":65,"dir":-1},{"type":"curve","len":102.10176124166827,"safeSpeed":111,"radius":65,"dir":-1},{"type":"straight","len":140,"safeSpeed":250},{"type":"curve","len":102.10176124166827,"safeSpeed":84,"radius":65,"dir":-1},{"type":"curve","len":102.10176124166827,"safeSpeed":88,"radius":65,"dir":-1}]},"laps":3,"bots":{"count":3,"skill":0.98,"deslotRate":0.02},"target":{"position":1,"timeSec":71.2}},
];

/* =============================================================
 * ENDLESS GENERATOR (101+), deterministic from the level number
 * ============================================================= */

const endlessCache = new Map();

function endlessTrack(rnd, t) {
  const family = Math.floor(rnd() * 4);
  const safeFloor = Math.round(150 - t * 45 + rnd() * 12);
  const safeCurve = () => clamp(Math.round(safeFloor - rnd() * 22), 80, 200);
  const pieces = 2 + Math.floor(rnd() * 3);
  const straightSafe = TOP_SPEED;
  if (family === 0) {
    return {
      family: "oval",
      segments: TRACK_TEMPLATES.oval({
        straight: Math.round(340 - t * 120 + rnd() * 40),
        radius: Math.round(165 - t * 65 + rnd() * 18),
        safesA: Array.from({ length: pieces }, safeCurve),
        safesB: Array.from({ length: pieces }, safeCurve),
        straightSafe,
      }),
    };
  }
  if (family === 1) {
    return {
      family: "rounded",
      segments: TRACK_TEMPLATES.rounded({
        w: Math.round(470 - t * 150 + rnd() * 30),
        h: Math.round(255 - t * 70 + rnd() * 20),
        radius: Math.round(115 - t * 52 + rnd() * 12),
        cornerPieces: 1 + Math.floor(rnd() * 2),
        cornerSafes: Array.from({ length: 4 }, safeCurve),
        straightSafe,
      }),
    };
  }
  if (family === 2) {
    return {
      family: "hairpin",
      segments: TRACK_TEMPLATES.hairpin({
        w: Math.round(400 - t * 120 + rnd() * 30),
        h: Math.round(250 - t * 60 + rnd() * 24),
        r1: Math.round(100 - t * 38 + rnd() * 10),
        r2: Math.round(56 - t * 18 + rnd() * 8),
        safesW: Array.from({ length: 1 + (rnd() < 0.5 ? 1 : 0) }, safeCurve),
        safesH: Array.from({ length: 2 }, safeCurve),
        straightSafe,
      }),
    };
  }
  return {
    family: "figure8",
    segments: TRACK_TEMPLATES.figure8({
      straight: Math.round(250 - t * 100 + rnd() * 30),
      radius: Math.round(112 - t * 44 + rnd() * 10),
      straight2: Math.round(235 - t * 95 + rnd() * 30),
      radius2: Math.round(104 - t * 40 + rnd() * 10),
      safes1: Array.from({ length: 2 }, safeCurve),
      safes2: Array.from({ length: 2 }, safeCurve),
      safes3: Array.from({ length: 2 }, safeCurve),
      safes4: Array.from({ length: 2 }, safeCurve),
      straightSafe,
    }),
  };
}

export function generateEndlessLevel(n) {
  const num = Math.max(CAMPAIGN_LEVELS + 1, n | 0);
  if (endlessCache.has(num)) return endlessCache.get(num);
  const t = Math.min(1, (num - CAMPAIGN_LEVELS) / 140);
  const seed = (num * 2654435761) >>> 0;
  const rnd = mulberry32(seed);
  let track = null, quality = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = endlessTrack(rnd, t);
    const q = trackQuality({ segments: candidate.segments });
    if (!q.closed) continue;
    if (candidate.family !== "figure8" && q.minDist < 46) continue;
    track = candidate;
    quality = q;
    break;
  }
  if (!track) {
    track = { family: "oval", segments: TRACK_TEMPLATES.oval({ straight: 300, radius: 140, safesA: [140, 120], safesB: [135, 115] }) };
    quality = trackQuality({ segments: track.segments });
  }
  const laps = 3 + Math.min(2, Math.floor((num - 101) / 40));
  const bots = {
    count: 3,
    skill: Math.round(Math.min(0.985, 0.86 + t * 0.115) * 1000) / 1000,
    deslotRate: Math.round(Math.max(0.02, 0.09 - t * 0.06) * 100) / 100,
  };
  const level = {
    id: num,
    name: "Endless " + (num - CAMPAIGN_LEVELS) + " · " + track.family,
    track: { segments: track.segments },
    laps,
    bots,
    target: { position: 1, timeSec: 60 },
    endless: true,
  };
  let worstPos = 1, worstMs = 0;
  for (const s of [num, num + 97, num + 211]) {
    const sim = simulateLevel(level, { seed: s });
    worstPos = Math.max(worstPos, sim.position);
    worstMs = Math.max(worstMs, sim.ms);
  }
  level.target = { position: worstPos, timeSec: Math.ceil((worstMs / 1000 + 3) * 10) / 10 };
  endlessCache.set(num, level);
  return level;
}

export function getLevelDef(n) {
  const num = Math.max(1, n | 0);
  if (num <= CAMPAIGN_LEVELS) return LEVELS[num - 1];
  return generateEndlessLevel(num);
}

/** Proves every campaign level is closed and its target is reachable. */
export function validateCampaignLevels(levels = LEVELS) {
  const report = { ok: true, checked: 0, failures: [] };
  levels.forEach((lv, i) => {
    report.checked++;
    const issues = [];
    if (!lv || lv.id !== i + 1) issues.push("id mismatch");
    const T = buildTrackPath(lv.track);
    if (!T.closed) issues.push("track not closed");
    if (!(lv.laps > 0)) issues.push("bad laps");
    if (!lv.target || !(lv.target.position >= 1)) issues.push("bad target");
    const sim = simulateLevel(lv, { seed: 1234 + i });
    if (sim.crashes > 0) issues.push("reference crashed " + sim.crashes);
    if (!sim.finished) issues.push("reference did not finish");
    if (sim.position > lv.target.position) issues.push("target P" + lv.target.position + " > reference P" + sim.position);
    if (sim.ms / 1000 > lv.target.timeSec) issues.push("target " + lv.target.timeSec + "s < reference " + (sim.ms / 1000).toFixed(1) + "s");
    if (issues.length) {
      report.ok = false;
      report.failures.push({ id: lv && lv.id, issues });
    }
  });
  return report;
}

/* =============================================================
 * GAME
 * ============================================================= */

const W = 880, H = 520;
const CAR_COLORS = ["#f59e0b", "#38bdf8", "#22c55e", "#f472b6"];
const BOT_NAMES = ["Rusty", "Viper", "Bolt", "Nitro"];
const LANES = [-19, -7, 7, 19];
const STEP = 1000 / 120;

export function mount(root, context = {}) {
  ensureGameStyle(META.id, GAME_CSS);
  const { onExit = () => {} } = context;

  /* ---------------- progress (versioned, legacy reset) ---------------- */
  try { for (const k of LEGACY_PROGRESS_KEYS) localStorage.removeItem(k); } catch { /* noop */ }
  function loadProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
      if (raw && raw.schemaVersion === PROGRESS_SCHEMA) {
        return {
          schemaVersion: PROGRESS_SCHEMA,
          unlocked: clamp(raw.unlocked | 0 || 1, 1, 99999),
          cleared: clamp(raw.cleared | 0, 0, 99999),
          bestByLevel: raw.bestByLevel && typeof raw.bestByLevel === "object" ? raw.bestByLevel : {},
          sound: raw.sound !== false,
        };
      }
    } catch { /* noop */ }
    return { schemaVersion: PROGRESS_SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {}, sound: true };
  }
  const progress = loadProgress();
  let soundOn = progress.sound !== false;
  function saveProgress() {
    progress.sound = soundOn;
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch { /* noop */ }
  }
  saveProgress();

  /* ---------------- audio ---------------- */
  let audioCtx = null;
  function beep(freq, dur = 0.08, type = "square", gain = 0.035) {
    if (!soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type;
      o.frequency.value = freq;
      const t = audioCtx.currentTime;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch { /* audio optional */ }
  }

  /* ---------------- shell ---------------- */
  const ui = createGameShell(root, {
    prefix: "slc",
    boardClass: "slc-board",
    category: context.category || META.category,
    hud: { hiddenChips: ["pen"], values: { lap: "1/3", time: "0.0", pos: "–" } },
    info: [
      { key: "level", label: "LEVEL", value: "1" },
      { key: "speed", label: "SPD", type: "bar" },
      { key: "curve", label: "CURVE", value: "–" },
      { raw: '<span class="gui-chip low" data-hud="target">Target P1</span>' },
      { raw: '<span class="gui-chip low" data-hud="status">Ready</span>' },
    ],
    board: { type: "canvas", className: "slc-canvas", width: W, height: H },
    overlays: {
      setup: {
        title: "Campaign",
        headExtra: '<span class="gui-tag">Solo vs bots</span>',
        body: '<div data-solo-setup><div class="gui-grid" style="grid-template-columns:auto 1fr auto;gap:8px;align-items:center"><button class="gui-btn" type="button" data-lvl="-1" aria-label="Previous level">◀</button><div style="text-align:center"><div class="gui-kicker" data-lvl-name>Level 1</div><div class="sub" data-lvl-meta></div></div><button class="gui-btn" type="button" data-lvl="1" aria-label="Next level">▶</button></div><div class="sub" data-lvl-target style="margin-top:8px"></div><div style="margin-top:8px"><button class="gui-btn gui-btn-small" type="button" data-sound>Sound: on</button></div></div>',
        note: "Best —",
        noteAttrs: " data-best",
        primary: "Start race",
        primaryAction: "start",
        primaryAttrs: ' data-act="start" data-start',
      },
      over: {
        title: '<span data-res-title>P1</span>',
        body: '<div class="gui-stats" data-rows></div><div class="sub" data-res-stats style="margin-top:8px"></div>',
        actions: [
          { label: "Next", variant: "gui-primary", attrs: ' data-act="next"' },
          { label: "Retry", attrs: ' data-act="restart"' },
          { label: "Levels", attrs: ' data-act="setup"' },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      cheat: {
        title: "Cheats",
        closeLabel: "Close", closeAction: "cheats-close",
        toggles: [["assist", "No-deslot assist"], ["slow", "Slow bots"], ["auto", "Autopilot"]]
          .map(([value, label]) => ({ key: "cheat", value, label })),
        note: "Assists void campaign progress",
      },
      help: {
        title: "How to play",
        closeLabel: "Close", closeAction: "help-close",
        sections: [
          { title: "One button", items: [
            "Hold <span class=\"gui-kbd\">Space</span> (or the GAS button / canvas) to accelerate.",
            "Release to coast down. There is no steering — the car follows the groove.",
          ] },
          { title: "Curves", items: [
            "Every curve has a safe speed. Flames from the exhaust mean you are too fast for the next curve.",
            "Enter a curve above its safe speed and you deslot: a 2 second stop at zero speed.",
            "The CURVE chip shows the next curve's safe speed and distance.",
          ] },
          { title: "Race", items: [
            "3 laps against 3 bots. Position is laps first, then track progress.",
            "Finish inside the target position and time to clear the level and unlock the next.",
            "The race ends after 5 minutes; positions are decided by progress.",
            "Cheats are optional assists and do not advance the campaign.",
            '<span class="gui-kbd">H</span> help · <span class="gui-kbd">C</span> cheats · <span class="gui-kbd">P</span> pause · <span class="gui-kbd">R</span> restart',
          ] },
        ],
        note: "Press H to reopen this guide",
        primary: "Got it", primaryAction: "help-close",
      },
    },
    pad: {
      build(padEl, { mk }) {
        const row = mk("div", { class: "gui-actions slc-pad" }, padEl);
        const btn = mk("button", { class: "gui-key slc-gas", type: "button", "data-gas": "", "aria-label": "Hold to accelerate" }, row);
        mk("span", { text: "GAS" }, btn);
      },
    },
  });

  const $ = (s) => root.querySelector(s);
  const board = $("[data-board]");
  const canvas = $("[data-canvas]");
  const ctx = canvas.getContext("2d");
  const hud = {
    level: $('[data-hud="level"]'), lap: $('[data-hud="lap"]'), pos: $('[data-hud="pos"]'),
    time: $('[data-hud="time"]'), speed: $('[data-hud="speed"]'), curve: $('[data-hud="curve"]'),
    target: $('[data-hud="target"]'), status: $('[data-hud="status"]'),
  };
  const ovSetup = $('[data-ov="setup"]'), ovOver = $('[data-ov="over"]');
  const ovPause = $('[data-ov="pause"]'), ovCheat = $('[data-ov="cheat"]'), ovHelp = $('[data-ov="help"]');
  const lvlNameEl = $("[data-lvl-name]"), lvlMetaEl = $("[data-lvl-meta]"), lvlTargetEl = $("[data-lvl-target]");
  const bestEl = $("[data-best]"), resTitle = $("[data-res-title]"), rowsEl = $("[data-rows]"), resStats = $("[data-res-stats]");
  const pauseBtn = $("[data-pause]"), cheatsBtn = $("[data-cheats]"), restartBtn = $("[data-restart]");
  const soundBtn = $("[data-sound]"), startBtn = $("[data-start]"), gasBtn = $("[data-gas]");

  /* ---------------- state ---------------- */
  let active = true;
  let state = null;
  let helpOpen = true, cheatsOpen = false;
  let cheated = false;
  let rafId = 0, lastT = 0, acc = 0;
  let flashCrash = 0;
  let lastFlame = false, lastFlameBeep = 0;
  const keys = new Set();
  let touchGas = false;
  const cheats = { assist: false, slow: false, auto: false };
  const trackCache = new Map();
  const staticCache = new Map();

  function runtimeTrack(def) {
    if (!trackCache.has(def.id)) trackCache.set(def.id, buildTrackPath(def.track));
    return trackCache.get(def.id);
  }

  function initialState() {
    const lvl = clamp(progress.unlocked || 1, 1, 99999);
    const def = getLevelDef(lvl);
    return {
      phase: "setup", levelNum: lvl, levelDef: def, track: runtimeTrack(def),
      cars: [], countMs: 0, raceMs: 0, paused: false, cleared: false,
      finalPos: 0, results: null, deslots: 0,
    };
  }

  function makeCars(def) {
    const cars = [makeCar(0, { lane: LANES[0], isPlayer: true, top: TOP_SPEED })];
    const count = clamp(def.bots.count | 0 || 3, 1, 4);
    for (let i = 0; i < count; i++) {
      const skill = clamp(def.bots.skill ?? 0.9, 0.5, 1);
      cars.push(makeCar(i + 1, {
        lane: LANES[(i + 1) % LANES.length],
        top: TOP_SPEED * skill,
        skill,
        deslotRate: clamp(def.bots.deslotRate ?? 0.05, 0, 0.5),
      }));
    }
    return cars;
  }

  function startRace() {
    const def = getLevelDef(state.levelNum);
    state.levelDef = def;
    state.track = runtimeTrack(def);
    state.cars = makeCars(def);
    state.phase = "count";
    state.countMs = 3000;
    state.raceMs = 0;
    state.paused = false;
    state.cleared = false;
    state.results = null;
    state.finalPos = 0;
    state.deslots = 0;
    cheated = Object.values(cheats).some(Boolean);
    acc = 0;
    lastT = performance.now();
    flashCrash = 0;
    lastFlame = false;
    staticDirty = true;
    syncUI();
  }

  function compareCars(a, b) {
    const T = state.track;
    if (a.fin && b.fin) return a.finMs - b.finMs;
    if (a.fin) return -1;
    if (b.fin) return 1;
    return progressOf(b, T) - progressOf(a, T);
  }

  function livePosition() {
    const T = state.track;
    const me = state.cars[0];
    let pos = 1;
    for (let i = 1; i < state.cars.length; i++) {
      const c = state.cars[i];
      if (c.fin && (!me.fin || c.finMs < me.finMs)) pos++;
      else if (!c.fin && !me.fin && progressOf(c, T) > progressOf(me, T)) pos++;
    }
    return pos;
  }

  function recordResult() {
    const def = state.levelDef;
    const me = state.cars[0];
    const ms = me.fin ? me.finMs : state.raceMs;
    const cleared = Boolean(me.fin && state.finalPos <= def.target.position && ms <= def.target.timeSec * 1000);
    state.cleared = cleared;
    state.deslots = me.crashes;
    if (!cheated && me.fin) {
      const key = String(def.id);
      const sec = Math.round(ms / 100) / 10;
      const prev = Number(progress.bestByLevel[key]);
      if (!Number.isFinite(prev) || sec < prev) progress.bestByLevel[key] = sec;
      if (cleared) {
        progress.cleared = Math.max(progress.cleared, def.id);
        progress.unlocked = Math.max(progress.unlocked, def.id + 1);
      }
      saveProgress();
    }
  }

  function endRace() {
    if (state.phase !== "race") return;
    state.phase = "over";
    const order = state.cars.slice().sort(compareCars);
    state.results = order.map((c) => c.i);
    state.finalPos = order.indexOf(state.cars[0]) + 1;
    recordResult();
    beep(state.cleared ? 990 : 220, 0.22, "triangle", 0.05);
    syncUI();
  }

  /* ---------------- fixed-step simulation ---------------- */
  function stepGame(dt) {
    if (state.phase === "count") {
      const before = Math.ceil(state.countMs / 1000);
      state.countMs -= dt * 1000;
      const after = Math.ceil(state.countMs / 1000);
      if (after !== before && after > 0) beep(440, 0.07, "square", 0.03);
      if (state.countMs <= 0) {
        state.phase = "race";
        state.raceMs = 0;
        state.cars.forEach((c) => { c.lapStartMs = 0; });
        beep(880, 0.16, "square", 0.04);
        syncUI();
      }
      return;
    }
    if (state.phase !== "race" || state.paused) return;
    state.raceMs += dt * 1000;
    const T = state.track;
    for (const car of state.cars) {
      if (car.fin) continue;
      let gas;
      if (car.isPlayer) gas = cheats.auto ? autoGas(car, T) : gasHeld();
      else gas = autoGas(car, T);
      stepCar(car, T, dt, gas, {
        nowMs: state.raceMs,
        shouldCrash(car, span) {
          if (car.isPlayer) return !cheats.assist && car.speed > span.safeSpeed + CRASH_TOL;
          const tooFast = car.speed > span.safeSpeed + CRASH_TOL;
          const unlucky = Math.random() < (car.deslotRate || 0);
          return tooFast || unlucky;
        },
        onCrash(car) {
          if (car.isPlayer) { flashCrash = 1; beep(110, 0.28, "sawtooth", 0.05); }
        },
        onLap(car) {
          if (car.isPlayer) beep(560, 0.08, "square", 0.03);
        },
      });
      if (car.lap >= state.levelDef.laps) {
        car.fin = true;
        car.finMs = state.raceMs;
      }
    }
    if (state.cars[0].fin || state.raceMs >= RACE_TIMEOUT_MS) endRace();
  }

  const gasHeld = () => keys.has("gas") || touchGas;

  /* ---------------- input ---------------- */
  const KEYMAP = { " ": "gas", ArrowUp: "gas", w: "gas", W: "gas" };
  function onKeyDown(e) {
    if (!active) return;
    const ch = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (ch === "h" || e.code === "KeyH") { if (!e.repeat) toggleHelp(); e.preventDefault(); return; }
    if (helpOpen) { if (!e.repeat && (e.key === "Escape" || e.key === "Enter")) toggleHelp(false); e.preventDefault(); return; }
    if (ch === "c" || e.code === "KeyC") { if (!e.repeat) toggleCheats(); e.preventDefault(); return; }
    if (cheatsOpen) { if (!e.repeat && (e.key === "Escape" || e.key === "Enter")) toggleCheats(false); e.preventDefault(); return; }
    if (e.key === "Escape" || ch === "p" || e.code === "KeyP") { if (!e.repeat) togglePause(); e.preventDefault(); return; }
    if (ch === "r" || e.code === "KeyR") { if (!e.repeat && state.phase !== "count") startRace(); e.preventDefault(); return; }
    if (e.key === "Enter" && !e.repeat) {
      if (state.phase === "setup") startRace();
      else if (state.phase === "over") nextOrRetry();
      e.preventDefault(); return;
    }
    const k = KEYMAP[e.key];
    if (k) { keys.add(k); e.preventDefault(); }
  }
  function onKeyUp(e) {
    const k = KEYMAP[e.key];
    if (k) keys.delete(k);
  }
  function onBlur() { keys.clear(); touchGas = false; }

  function onCanvasDown(e) {
    if (!active) return;
    e.preventDefault();
    touchGas = true;
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onCanvasUp(e) {
    if (!active) return;
    touchGas = false;
    try { canvas.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
  }

  function onGasDown(e) {
    e.preventDefault();
    touchGas = true;
    gasBtn?.classList.add("on");
    gasBtn?.setPointerCapture?.(e.pointerId);
  }
  function onGasUp(e) {
    touchGas = false;
    gasBtn?.classList.remove("on");
    try { gasBtn?.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
  }

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  canvas.addEventListener("pointerdown", onCanvasDown);
  canvas.addEventListener("pointerup", onCanvasUp);
  canvas.addEventListener("pointercancel", onCanvasUp);
  canvas.addEventListener("pointerleave", onCanvasUp);
  if (gasBtn) {
    gasBtn.addEventListener("pointerdown", onGasDown);
    gasBtn.addEventListener("pointerup", onGasUp);
    gasBtn.addEventListener("pointercancel", onGasUp);
    gasBtn.addEventListener("pointerleave", onGasUp);
  }

  /* ---------------- canvas sizing ---------------- */
  let scale = 1, staticDirty = true, staticLevel = -1;
  function fitCanvas() {
    const rect = board.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(320, rect.width || W);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssW * dpr * (H / W));
    scale = canvas.width / W;
    staticDirty = true;
    if (state) render();
  }

  /* ---------------- rendering ---------------- */
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function pathFor(T, from, to) {
    const p = new Path2D();
    const steps = Math.max(2, Math.ceil((to - from) / 8));
    for (let i = 0; i <= steps; i++) {
      const q = pointAt(T, from + ((to - from) * i) / steps);
      if (i === 0) p.moveTo(q.x, q.y); else p.lineTo(q.x, q.y);
    }
    return p;
  }

  function safeColor(safe) {
    const t = clamp((safe - 80) / 120, 0, 1);
    return `hsl(${Math.round(t * 130)}, 72%, 52%)`;
  }

  function rebuildStatic() {
    const T = state.track;
    const layer = document.createElement("canvas");
    layer.width = canvas.width;
    layer.height = canvas.height;
    const c = layer.getContext("2d");
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.fillStyle = "#0d1117";
    c.fillRect(0, 0, W, H);
    const path = new Path2D();
    path.moveTo(T.pts[0].x, T.pts[0].y);
    for (let i = 1; i < T.m; i++) path.lineTo(T.pts[i].x, T.pts[i].y);
    path.closePath();
    c.lineJoin = "round"; c.lineCap = "round";
    c.strokeStyle = "#1f2630"; c.lineWidth = 78; c.stroke(path);
    c.strokeStyle = "#2b3440"; c.lineWidth = 68; c.stroke(path);
    c.strokeStyle = "#151b23"; c.lineWidth = 60; c.stroke(path);
    // lane dividers
    c.strokeStyle = "rgba(148,163,184,.20)"; c.lineWidth = 1.5;
    for (const off of [-13, 0, 13]) {
      for (let i = 0; i < T.m; i++) {
        const p = T.pts[i];
        const q = T.pts[(i + 1) % T.m];
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
        c.beginPath();
        c.moveTo(p.x - (dy / d) * off, p.y + (dx / d) * off);
        c.lineTo(q.x - (dy / d) * off, q.y + (dx / d) * off);
        c.stroke();
      }
    }
    // curve segments colored by safe speed
    for (const sp of T.spans) {
      if (sp.type !== "curve") continue;
      c.strokeStyle = safeColor(sp.safeSpeed);
      c.globalAlpha = 0.5;
      c.lineWidth = 58;
      c.stroke(pathFor(T, sp.startS, sp.endS));
      c.globalAlpha = 1;
    }
    c.strokeStyle = "rgba(255,255,255,.16)"; c.lineWidth = 2; c.setLineDash([14, 20]); c.stroke(path); c.setLineDash([]);
    // start/finish checker
    const sp = pointAt(T, 0);
    c.save();
    c.translate(sp.x, sp.y);
    c.rotate(Math.atan2(sp.ty, sp.tx));
    for (let col = 0; col < 2; col++) {
      for (let row = 0; row < 8; row++) {
        c.fillStyle = (col + row) % 2 ? "#11151b" : "#e8eef6";
        c.fillRect(-8 + col * 8, -32 + row * 8, 8, 8);
      }
    }
    c.restore();
    staticCache.set(state.levelNum, layer);
    staticLevel = state.levelNum;
    staticDirty = false;
  }

  function drawCar(car, T, now) {
    const p = pointAt(T, car.s);
    const off = car.lane;
    const x = p.x + p.nx * off, y = p.y + p.ny * off;
    const ang = Math.atan2(p.ty, p.tx);
    const color = CAR_COLORS[car.i % CAR_COLORS.length];
    const crashing = car.crashMs > 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + (crashing ? Math.sin(now / 90) * 0.35 : 0));
    ctx.globalAlpha = crashing ? 0.55 : 1;
    if (car.isPlayer) {
      ctx.shadowColor = "#fbbf24";
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = "rgba(0,0,0,.35)";
    rr(ctx, -12, -6, 25, 13, 5); ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, -12, -6, 24, 12, 5); ctx.fill();
    ctx.strokeStyle = car.isPlayer ? "#fff7ed" : "rgba(8,12,18,.8)";
    ctx.lineWidth = car.isPlayer ? 2.2 : 1.2;
    ctx.stroke();
    ctx.fillStyle = "rgba(8,12,18,.78)";
    ctx.font = "800 8px ui-monospace, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(car.i + 1), -1, 0);
    ctx.restore();
    if (car.isPlayer) {
      ctx.save();
      ctx.strokeStyle = "rgba(251,191,36,.8)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (crashing) {
      ctx.save();
      ctx.fillStyle = "#fca5a5";
      ctx.font = "800 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DESLOT", x, y - 16);
      ctx.restore();
    }
  }

  function flameState() {
    const car = state.cars[0];
    if (!car || state.phase !== "race" || car.crashMs > 0) return null;
    const nc = nextCurve(state.track, car.s);
    if (!nc) return null;
    const warn = brakeDistance(car.speed, nc.safeSpeed) + 80;
    if (nc.dist > warn || car.speed <= nc.safeSpeed + 1) return null;
    return { excess: clamp((car.speed - nc.safeSpeed) / Math.max(40, nc.safeSpeed), 0, 1.6), nc };
  }

  function drawFlames(car, T, flame, now) {
    const p = pointAt(T, car.s);
    const x = p.x + p.nx * car.lane, y = p.y + p.ny * car.lane;
    const ang = Math.atan2(p.ty, p.tx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const base = 9 + flame.excess * 15;
    for (let i = 0; i < 3; i++) {
      const flick = 0.7 + 0.3 * Math.sin(now / 55 + i * 2.1);
      const len = base * flick * (1 - i * 0.18);
      ctx.beginPath();
      ctx.moveTo(-12, -4 + i * 4);
      ctx.lineTo(-12 - len, -1.5 + i * 3);
      ctx.lineTo(-12, 1 + i * 3);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? "#fbbf24" : i === 1 ? "#fb923c" : "#ef4444";
      ctx.globalAlpha = 0.9 - i * 0.18;
      ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    if (!state) return;
    const now = performance.now();
    if (staticDirty || staticLevel !== state.levelNum || !staticCache.has(state.levelNum)) rebuildStatic();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticCache.get(state.levelNum), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const T = state.track;
    // highlight next curve
    if (state.cars.length) {
      const nc = nextCurve(T, state.cars[0].s);
      if (nc && nc.dist < 320 && state.phase === "race") {
        ctx.strokeStyle = "rgba(255,255,255,.35)";
        ctx.lineWidth = 8;
        ctx.stroke(pathFor(T, nc.startS, nc.endS));
      }
    }
    for (let i = state.cars.length - 1; i >= 0; i--) {
      if (i === 0) continue;
      drawCar(state.cars[i], T, now);
    }
    if (state.cars[0]) {
      const flame = flameState();
      if (flame) drawFlames(state.cars[0], T, flame, now);
      drawCar(state.cars[0], T, now);
      if (flame && !lastFlame) beep(640, 0.06, "sawtooth", 0.03);
      if (flame && now - lastFlameBeep > 380) { lastFlameBeep = now; beep(600 + flame.excess * 220, 0.05, "sawtooth", 0.025); }
      lastFlame = Boolean(flame);
    }
    // countdown / crash flash
    if (state.phase === "count") {
      const cd = String(clamp(Math.ceil(state.countMs / 1000), 1, 3));
      ctx.save();
      ctx.font = "800 96px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 9; ctx.strokeStyle = "#0b0d10";
      ctx.strokeText(cd, W / 2, H / 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(cd, W / 2, H / 2);
      ctx.restore();
    } else if (state.phase === "race" && state.raceMs < 500) {
      ctx.save();
      ctx.globalAlpha = 1 - state.raceMs / 500;
      ctx.font = "800 88px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.lineWidth = 9; ctx.strokeStyle = "#0b0d10";
      ctx.strokeText("GO", W / 2, H / 2);
      ctx.fillStyle = "#4ade80";
      ctx.fillText("GO", W / 2, H / 2);
      ctx.restore();
    }
    if (flashCrash > 0) {
      flashCrash = Math.max(0, flashCrash - 0.02);
      ctx.save();
      ctx.fillStyle = `rgba(239,68,68,${flashCrash * 0.22})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    updateHud();
  }

  /* ---------------- HUD ---------------- */
  const setTxt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const fmt = (ms) => (ms / 1000).toFixed(1) + "s";

  function updateHud() {
    if (!state || !state.cars.length) return;
    const me = state.cars[0];
    const laps = state.levelDef.laps;
    setTxt(hud.lap, Math.min(me.lap + 1, laps) + "/" + laps);
    setTxt(hud.pos, livePosition() + "/" + state.cars.length);
    setTxt(hud.time, (state.raceMs / 1000).toFixed(1));
    if (hud.speed) hud.speed.style.width = Math.round(clamp(me.speed / TOP_SPEED, 0, 1) * 100) + "%";
    const nc = nextCurve(state.track, me.s);
    if (hud.curve) {
      setTxt(hud.curve, nc ? Math.round(nc.safeSpeed) + (nc.dist > 1 ? " · " + Math.round(nc.dist) : " · now") : "–");
    }
    setTxt(hud.level, String(state.levelDef.id));
    setTxt(hud.target, "Target P" + state.levelDef.target.position + " · " + state.levelDef.target.timeSec.toFixed(1) + "s");
    setTxt(hud.status, state.phase === "setup" ? "Ready" : state.phase === "count" ? "Set…" : state.phase === "race" ? (state.paused ? "Paused" : "Racing") : "Finished");
  }

  /* ---------------- overlays ---------------- */
  function syncCheats() {
    root.querySelectorAll("[data-cheat]").forEach((b) => {
      const on = Boolean(cheats[b.dataset.cheat]);
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("on", on);
      const em = b.querySelector("em");
      if (em) em.textContent = on ? "ON" : "OFF";
    });
  }

  function syncUI() {
    if (!state) return;
    const ph = state.phase;
    const blocked = cheatsOpen || helpOpen;
    ovSetup.hidden = ph !== "setup" || blocked;
    ovOver.hidden = ph !== "over" || blocked;
    ovPause.hidden = !state.paused || blocked;
    ovCheat.hidden = !cheatsOpen || helpOpen;
    ovHelp.hidden = !helpOpen;
    const cLabel = cheatsBtn.querySelector(".gui-btn-label");
    if (cLabel) setTxt(cLabel, Object.values(cheats).some(Boolean) ? "Cheats •" : "Cheats");
    const pLabel = pauseBtn.querySelector(".gui-btn-label");
    if (pLabel) setTxt(pLabel, state.paused ? "Resume" : "Pause");
    pauseBtn.setAttribute("aria-label", state.paused ? "Resume" : "Pause");
    restartBtn.disabled = ph === "count";
    startBtn.hidden = false;

    if (ph === "setup") {
      state.levelDef = getLevelDef(state.levelNum);
      state.track = runtimeTrack(state.levelDef);
      staticDirty = staticLevel !== state.levelNum;
      const def = state.levelDef;
      setTxt(lvlNameEl, `Level ${def.id}${def.endless ? " · Endless" : " / 100"} — ${def.name}`);
      const curves = def.track.segments.filter((s) => s.type === "curve").length;
      setTxt(lvlMetaEl, `${curves} curves · ${def.laps} laps · bots ${Math.round(def.bots.skill * 100)}% · deslot ${Math.round(def.bots.deslotRate * 100)}%`);
      setTxt(lvlTargetEl, `Target: finish P${def.target.position} or better in ${def.target.timeSec.toFixed(1)}s. Unlocked: ${progress.unlocked}`);
      const b = Number(progress.bestByLevel[String(def.id)]);
      const bestTxt = Number.isFinite(b) && b > 0 ? "Best " + b.toFixed(1) + "s" : "Best —";
      setTxt(bestEl, bestTxt);
    }
    setTxt(soundBtn, "Sound: " + (soundOn ? "on" : "off"));

    if (ph === "over" && state.results) {
      const def = state.levelDef;
      const me = state.cars[0];
      const ms = me.fin ? me.finMs : state.raceMs;
      setTxt(resTitle, state.cleared ? "Level Clear!" : "Try Again");
      const bestLap = Number.isFinite(me.bestLapMs) ? " · best lap " + fmt(me.bestLapMs) : "";
      setTxt(resStats, `${state.cleared ? "Cleared" : "Failed"} · P${state.finalPos} · ${fmt(ms)} · target P${def.target.position} ≤ ${def.target.timeSec.toFixed(1)}s · ${state.deslots} deslot${state.deslots === 1 ? "" : "s"}${bestLap}${cheated ? " · assist" : ""}`);
      rowsEl.innerHTML = state.results.map((idx, p) => {
        const car = state.cars[idx];
        const name = car.isPlayer ? "You" : BOT_NAMES[(idx - 1) % BOT_NAMES.length];
        const time = car.fin ? fmt(car.finMs) : "—";
        return `<div class="slc-row"><span class="slc-pos">P${p + 1}</span><i class="slc-dot" style="background:${CAR_COLORS[idx % CAR_COLORS.length]}"></i><span class="slc-name">${name}</span><span class="slc-time">${time}</span></div>`;
      }).join("");
      const nextBtn = ovOver.querySelector('[data-act="next"]');
      if (nextBtn) nextBtn.hidden = !state.cleared;
    }
    syncCheats();
  }

  function toggleHelp(on) {
    helpOpen = typeof on === "boolean" ? on : !helpOpen;
    if (helpOpen) cheatsOpen = false;
    syncUI();
  }
  function toggleCheats(on) {
    cheatsOpen = typeof on === "boolean" ? on : !cheatsOpen;
    if (cheatsOpen) helpOpen = false;
    syncUI();
  }
  function togglePause(on) {
    if (!state) return;
    const next = typeof on === "boolean" ? on : !state.paused;
    if (next === state.paused) return;
    state.paused = next;
    keys.clear();
    touchGas = false;
    acc = 0;
    lastT = performance.now();
    syncUI();
  }

  function nextOrRetry() {
    if (state.phase === "over" && state.cleared) {
      state.levelNum = Math.min(state.levelNum + 1, Math.max(progress.unlocked, state.levelNum + 1));
    }
    startRace();
  }

  /* ---------------- clicks ---------------- */
  function handleClick(e) {
    if (!active) return;
    const el = e.target.closest ? e.target.closest("[data-exit],[data-help],[data-help-close],[data-cheats],[data-cheats-close],[data-pause],[data-resume],[data-restart],[data-act],[data-cheat],[data-lvl],[data-sound]") : null;
    if (!el) return;
    el.blur?.();
    if (el.hasAttribute("data-exit")) { onExit(); return; }
    if (el.hasAttribute("data-help")) { toggleHelp(); return; }
    if (el.hasAttribute("data-help-close")) { toggleHelp(false); return; }
    if (el.hasAttribute("data-cheats")) { toggleCheats(); return; }
    if (el.hasAttribute("data-cheats-close")) { toggleCheats(false); return; }
    if (el.hasAttribute("data-pause")) { togglePause(); return; }
    if (el.hasAttribute("data-resume")) { togglePause(false); return; }
    if (el.hasAttribute("data-restart")) { if (state.phase !== "count") startRace(); return; }
    if (el.hasAttribute("data-sound")) { soundOn = !soundOn; saveProgress(); syncUI(); return; }
    if (el.hasAttribute("data-cheat")) {
      const k = el.dataset.cheat;
      cheats[k] = !cheats[k];
      if (cheats[k] && state.phase === "race") cheated = true;
      syncUI();
      return;
    }
    if (el.dataset.lvl) {
      const dir = parseInt(el.dataset.lvl, 10) || 0;
      const max = Math.max(progress.unlocked, state.levelNum);
      state.levelNum = clamp(state.levelNum + dir, 1, max);
      state.levelDef = getLevelDef(state.levelNum);
      state.track = runtimeTrack(state.levelDef);
      staticDirty = staticLevel !== state.levelNum;
      syncUI();
      return;
    }
    if (el.dataset.act === "start") startRace();
    else if (el.dataset.act === "restart") startRace();
    else if (el.dataset.act === "next") nextOrRetry();
    else if (el.dataset.act === "setup") { state.phase = "setup"; syncUI(); }
  }
  root.addEventListener("click", handleClick);

  /* ---------------- loop ---------------- */
  function advance(ms) {
    if (!state || state.paused || helpOpen || cheatsOpen) return;
    acc += ms;
    let n = 0;
    while (acc >= STEP && n < 20) {
      stepGame(STEP / 1000);
      acc -= STEP;
      n++;
      if (state.phase === "over") { acc = 0; break; }
    }
  }

  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(100, ts - lastT || 16);
    lastT = ts;
    advance(dt);
    render();
  }

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => fitCanvas()) : null;
  ro?.observe(board);

  /* ---------------- boot ---------------- */
  state = initialState();
  fitCanvas();
  syncUI();
  render();
  lastT = performance.now();
  rafId = requestAnimationFrame(frame);

  /* ---------------- destroy ---------------- */
  return {
    destroy() {
      removeGameStyle(META.id);
      active = false;
      cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      canvas.removeEventListener("pointerdown", onCanvasDown);
      canvas.removeEventListener("pointerup", onCanvasUp);
      canvas.removeEventListener("pointercancel", onCanvasUp);
      canvas.removeEventListener("pointerleave", onCanvasUp);
      if (gasBtn) {
        gasBtn.removeEventListener("pointerdown", onGasDown);
        gasBtn.removeEventListener("pointerup", onGasUp);
        gasBtn.removeEventListener("pointercancel", onGasUp);
        gasBtn.removeEventListener("pointerleave", onGasUp);
      }
      root.removeEventListener("click", handleClick);
      ro?.disconnect();
      root.replaceChildren();
    },
  };
}
