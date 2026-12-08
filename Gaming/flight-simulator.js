/*
 * Metadata wajib: dibaca oleh tools/build-games-manifest.mjs saat regenerate
 * JS/games-manifest.js. Tanpa ini, build akan gagal dengan error
 * "tambahkan \"export const META = {...}\"".
 *   - name, category, catLabel, desc : wajib terisi
 *   - art  : deprecated/diabaikan - cover art berasal dari JS/game-icons.js
 *   - bg   : 2 warna hex kartu (opsional - kosong = pakai warna default)
 *   - bestKey: (opsional) localStorage key untuk skor terbaik
 */
import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "flight-simulator",       // harus sama dengan nama file (tanpa .js)
  name: "Flight Simulator",
  category: "arcade",           // id kategori, mis. arcade / sports / puzzle
  catLabel: "Arcade",           // label tampil di kartu
  desc: "Mengemudikan pesawat, hindari rintangan, dan raih skor tertinggi!",
  bg: ["#0ea5e9", "#bae6fd"],   // Warna latar langit biru
  bestKey: "flightSimulatorBest",
};

const GAME_CSS = `
/* ---- flight-simulator ---- */
.flight-simulator-board{position:relative;width:100%;aspect-ratio:16/9;padding:0;border:0;overflow:hidden;box-sizing:border-box;background:#bae6fd;border-radius:12px}
.flight-simulator-board .board-canvas{display:block;width:100%;height:100%;touch-action:none}
.flight-simulator-board .gui-board-top{z-index:3}
.flight-simulator-board .gui-info{flex-wrap:wrap}
.flight-simulator-board .gui-ov{z-index:4}
.flight-simulator .gui-pad .gui-acts{display:flex;gap:8px}
.flight-simulator .gui-pad .gui-key{min-width:64px;min-height:46px;font-size:18px}
@media(max-width:640px){
  .flight-simulator-board[data-board]{aspect-ratio:auto}
  .flight-simulator-board .board-canvas{aspect-ratio:16/9;height:auto}
}
`;

/* =========================================================================
 * CAMPAIGN - 100 level handcrafted, generator endless mulai level 101.
 * -------------------------------------------------------------------------
 * Bentuk data statis LEVELS (di file ini, bukan file terpisah):
 *   id          nomor level 1..100 (unik)
 *   name        nama misi
 *   target      { distance } - jarak (meter) yang harus ditempuh
 *   timeLimitSec batas waktu (detik); selalu > waktu tempuh alami
 *   traffic     pengali kepadatan spawn rintangan (1 = asli)
 *   speedMul    pengali kecepatan gulir (1 = asli)
 *   mods        { bird, gap, wind, gust }
 *                 bird : peluang rintangan berupa burung (visual)
 *                 gap  : jarak vertikal minimum antar spawn berurutan (px)
 *                 wind : dorongan vertikal tetap (px/frame)
 *                 gust : amplitudo dorongan vertikal sinusoidal
 *   note        catatan intent level
 *
 * Solvability: setiap level disimulasikan dengan reference bot (lihat
 * botInput/simulateLevel) memakai fisika yang sama dengan game. Level lolos
 * bila bot mencapai target di semua seed uji dan waktu tempuh di bawah batas
 * waktu. Angka LEVELS di bawah adalah hasil validasi tersebut (literal statis).
 * ========================================================================= */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "flightSimulatorCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_KEYS = [META.bestKey]; // progres pra-campaign tidak dipakai ulang

const W = 960, H = 540;
const PLANE_X = 150, PLANE_MIN_Y = 40, PLANE_MAX_Y = 460;
const PLANE_HALF_W = 15, PLANE_HALF_H = 8;
const OBS_SIZE = 40, OBS_INSET = 5;
const BASE_SPEED = 5;
const SPAWN_RATE = 0.015;

const FREE_LEVEL = {
  id: 0, name: "Free Flight",
  target: { distance: Infinity },
  timeLimitSec: Infinity,
  traffic: 1, speedMul: 1,
  mods: { bird: 0.6, gap: 180, wind: 0, gust: 0 },
  note: "",
};

const clampNum = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- matematika level (dipakai game + validator) ---------------- */
function speedAt(def, distance) {
  return (BASE_SPEED + Math.floor(distance / 1000)) * (def.speedMul || 1);
}

function naturalTimeSec(distance, speedMul = 1) {
  const d = Math.max(0, Number(distance) || 0);
  return (1000 / (60 * speedMul)) * Math.log((BASE_SPEED + d / 1000) / BASE_SPEED);
}

function windAt(def, elapsed) {
  const m = def.mods || {};
  return (Number(m.wind) || 0) + Math.sin(elapsed * 2.2) * (Number(m.gust) || 0);
}

function fmtDist(meters) {
  const n = Number(meters);
  if (!Number.isFinite(n)) return "\u221e";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + " km";
  return Math.round(n) + " m";
}

/* ---------------- state run + step bersama (browser & validasi Node) ---------------- */
function makeRunState(def) {
  return {
    planeY: 270, planeVelY: 0, obstacles: [], score: 0, distance: 0,
    gameOver: false, cleared: false, failReason: "",
    speed: speedAt(def, 0), elapsed: 0, lastSpawnY: null,
  };
}

function planeHits(state, obs, prevX) {
  const planeLeft = PLANE_X - PLANE_HALF_W, planeRight = PLANE_X + PLANE_HALF_W;
  const planeTop = state.planeY - PLANE_HALF_H, planeBottom = state.planeY + PLANE_HALF_H;
  const obsLeft = obs.x + OBS_INSET;
  const obsRight = Math.max(prevX, obs.x) + OBS_SIZE - OBS_INSET; // swept: aman saat low-FPS
  const obsTop = obs.y + OBS_INSET;
  const obsBottom = obs.y + OBS_SIZE - OBS_INSET;
  return planeRight > obsLeft && planeLeft < obsRight && planeBottom > obsTop && planeTop < obsBottom;
}

function spawnTick(state, def, dt, rng) {
  const traffic = def.traffic || 1;
  const mods = def.mods || {};
  if (rng() >= SPAWN_RATE * traffic * dt) return;

  /* Jarak horizontal minimum supaya dua spawn tidak menumpuk jadi dinding. */
  const last = state.obstacles[state.obstacles.length - 1];
  const minSep = Math.max(70, 130 / Math.sqrt(traffic));
  if (last && last.x > W - minSep) return;

  /* Jarak vertikal minimum antar spawn berurutan: selalu ada celah terbang. */
  const gap = clampNum(mods.gap === undefined ? 180 : mods.gap, 0, 300);
  let y = PLANE_MIN_Y + rng() * (PLANE_MAX_Y - OBS_SIZE - PLANE_MIN_Y);
  if (state.lastSpawnY !== null && Math.abs(y - state.lastSpawnY) < gap) {
    y = state.lastSpawnY + (y >= state.lastSpawnY ? gap : -gap);
    if (y < PLANE_MIN_Y || y > PLANE_MAX_Y - OBS_SIZE) {
      y = state.lastSpawnY > (PLANE_MIN_Y + PLANE_MAX_Y - OBS_SIZE) / 2
        ? state.lastSpawnY - gap
        : state.lastSpawnY + gap;
    }
    y = clampNum(y, PLANE_MIN_Y, PLANE_MAX_Y - OBS_SIZE);
  }
  state.lastSpawnY = y;

  const birdChance = clampNum(mods.bird === undefined ? 0.6 : mods.bird, 0, 1);
  state.obstacles.push({
    x: W, y, width: OBS_SIZE, height: OBS_SIZE,
    type: rng() < birdChance ? "bird" : "cloud",
  });
}

function stepWorld(state, def, dt, rng, input = {}) {
  if (!state || state.gameOver) return state;

  /* Gerak pesawat: sama seperti versi asli + dorongan angin level. */
  if (input.up) state.planeVelY = -6;
  else if (input.down) state.planeVelY = 6;
  else state.planeVelY *= 0.9;
  state.planeY = clampNum(
    state.planeY + state.planeVelY * dt + windAt(def, state.elapsed) * dt,
    PLANE_MIN_Y, PLANE_MAX_Y
  );

  /* Progresi jarak: kecepatan naik seiring jarak, dikali speedMul level. */
  state.distance += state.speed * dt;
  state.score = Math.floor(state.distance / 10);
  state.speed = speedAt(def, state.distance);
  state.elapsed += dt / 60;

  spawnTick(state, def, dt, rng);

  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const obs = state.obstacles[i];
    const prevX = obs.x;
    obs.x -= state.speed * dt;
    if (planeHits(state, obs, prevX)) {
      state.gameOver = true;
      state.failReason = "Pesawat menabrak rintangan";
    }
    if (obs.x + obs.width < 0) state.obstacles.splice(i, 1);
  }

  const target = def.target && def.target.distance;
  if (!state.gameOver && Number.isFinite(target) && state.distance >= target) {
    state.cleared = true;
    state.gameOver = true;
  }
  if (!state.gameOver && Number.isFinite(def.timeLimitSec) && state.elapsed >= def.timeLimitSec) {
    state.gameOver = true;
    state.failReason = "Waktu habis";
  }
  return state;
}

/* ---------------- reference bot untuk validasi solvability ----------------
 * Heuristik celah: gabungkan area terlarang dari rintangan terdekat, lalu
 * arahkan pesawat ke celah aman terdekat. Hanya dipakai untuk validasi data. */
function botInput(state, def) {
  const speed = Math.max(1, state.speed);
  const horizon = Math.min(90, Math.max(18, ((W - PLANE_X) / speed) * 0.7));
  const near = [];
  for (const obs of state.obstacles) {
    if (obs.x + OBS_SIZE < PLANE_X - PLANE_HALF_W) continue; // sudah lewat pesawat
    const t = Math.max(0, (obs.x - (PLANE_X + PLANE_HALF_W)) / speed);
    if (t > horizon) continue;
    near.push({
      t,
      top: obs.y + OBS_INSET,
      bottom: obs.y + OBS_SIZE - OBS_INSET,
    });
  }
  if (!near.length) return {};
  near.sort((a, b) => a.t - b.t);

  /* Gabungkan area terlarang (dengan margin pesawat) lalu cari celah bebas. */
  const merged = [];
  for (const b of near.slice(0, 5)) {
    const lo = Math.max(PLANE_MIN_Y, b.top - 14);
    const hi = Math.min(PLANE_MAX_Y, b.bottom + 14);
    if (hi <= lo) continue;
    const last = merged[merged.length - 1];
    if (last && lo <= last[1] + 18) last[1] = Math.max(last[1], hi);
    else merged.push([lo, hi]);
  }
  const gaps = [];
  let cursor = PLANE_MIN_Y;
  for (const [lo, hi] of merged) {
    if (lo > cursor) gaps.push([cursor, lo]);
    cursor = Math.max(cursor, hi);
  }
  if (cursor < PLANE_MAX_Y) gaps.push([cursor, PLANE_MAX_Y]);
  if (!gaps.length) return {};

  const maxDelta = 6 * Math.max(1, near[0].t) * 0.9;
  const inGap = gaps.find(([lo, hi]) => state.planeY >= lo && state.planeY <= hi);
  let best = null;
  if (inGap && inGap[1] - inGap[0] >= 46) {
    /* Sudah aman di celah: tahan di tengah celah, jangan menyeberang koridor lain. */
    best = (inGap[0] + inGap[1]) / 2;
  } else {
    /* Pilih celah terdekat (bukan terlebar) supaya tidak menyeberang rintangan. */
    let bestScore = -Infinity;
    for (const [lo, hi] of gaps) {
      const width = hi - lo;
      if (width < 24) continue;
      const aim = clampNum(state.planeY, lo + 10, hi - 10);
      const delta = Math.abs(aim - state.planeY);
      const reachable = delta <= maxDelta;
      const score = Math.min(width, 160) - delta * 1.2 + (reachable ? 40 : 0);
      if (score > bestScore) { bestScore = score; best = aim; }
    }
  }
  if (best === null) best = (gaps[0][0] + gaps[0][1]) / 2;
  if (state.planeY < best - 1) return { down: true };
  if (state.planeY > best + 1) return { up: true };
  return {};
}

/* ---------------- validasi level (dipakai cek data Node) ---------------- */
export function simulateLevel(def, seed) {
  const state = makeRunState(def);
  const rng = mulberry32((seed >>> 0) || 1);
  const limit = Number.isFinite(def.timeLimitSec) ? def.timeLimitSec : 300;
  const maxFrames = Math.ceil(60 * (limit + 10));
  let frames = 0;
  while (!state.gameOver && frames < maxFrames) {
    stepWorld(state, def, 1, rng, botInput(state, def));
    frames++;
  }
  return {
    cleared: Boolean(state.cleared),
    distance: Math.floor(state.distance),
    score: state.score,
    timeSec: frames / 60,
    reason: state.failReason,
  };
}

export function validateLevel(def, { seeds = 8 } = {}) {
  const results = [];
  for (let i = 0; i < seeds; i++) {
    results.push(simulateLevel(def, (i + 1) * 2654435761 + 12345));
  }
  const cleared = results.filter((r) => r.cleared).length;
  const maxTime = Math.max(...results.map((r) => r.timeSec));
  const natural = naturalTimeSec(def.target && def.target.distance, def.speedMul || 1);
  return {
    id: def.id,
    cleared,
    seeds,
    ok: cleared === seeds && maxTime <= def.timeLimitSec * 0.9,
    maxTime: Math.round(maxTime * 10) / 10,
    natural: Math.round(natural * 10) / 10,
    limit: def.timeLimitSec,
  };
}

export function validateCampaign() {
  const errors = [];
  const ids = new Set();
  if (!Array.isArray(LEVELS) || LEVELS.length !== CAMPAIGN_TOTAL) {
    errors.push("LEVELS harus berisi " + CAMPAIGN_TOTAL + " level, ditemukan " + (LEVELS && LEVELS.length));
  }
  for (const def of LEVELS) {
    if (!def || typeof def !== "object") { errors.push("level bukan object"); continue; }
    if (!Number.isInteger(def.id) || def.id < 1 || def.id > CAMPAIGN_TOTAL) errors.push("id tidak valid: " + def.id);
    if (ids.has(def.id)) errors.push("id duplikat: " + def.id);
    ids.add(def.id);
    if (!def.name) errors.push("level " + def.id + " tanpa nama");
    const target = def.target && def.target.distance;
    if (!(target >= 1000 && target <= 100000)) errors.push("level " + def.id + " target di luar rentang: " + target);
    if (!(def.timeLimitSec >= 10 && def.timeLimitSec <= 400)) errors.push("level " + def.id + " timeLimit di luar rentang: " + def.timeLimitSec);
    if (!(def.traffic >= 0.5 && def.traffic <= 3)) errors.push("level " + def.id + " traffic di luar rentang: " + def.traffic);
    if (!(def.speedMul >= 0.8 && def.speedMul <= 1.5)) errors.push("level " + def.id + " speedMul di luar rentang: " + def.speedMul);
    const m = def.mods || {};
    if (!(m.gap >= 90 && m.gap <= 260)) errors.push("level " + def.id + " gap di luar rentang: " + m.gap);
    if (!(Math.abs(m.wind || 0) <= 1) || !((m.gust || 0) >= 0 && (m.gust || 0) <= 0.5)) errors.push("level " + def.id + " wind/gust di luar rentang");
    if (!(def.timeLimitSec > naturalTimeSec(target, def.speedMul || 1) * 1.1)) errors.push("level " + def.id + " batas waktu terlalu ketat");
    const r = validateLevel(def, { seeds: 8 });
    if (!r.ok) errors.push("level " + def.id + " tidak solvable (" + r.cleared + "/" + r.seeds + ", " + r.maxTime + "s / " + r.limit + "s)");
  }
  for (const n of [101, 102, 110, 125, 150, 200]) {
    const def = generateEndlessLevel(n);
    const r = validateLevel(def, { seeds: 6 });
    /* Endless memakai toleransi 5/6: reference bot bukan oracle di kecepatan
       tinggi, sedangkan campaign 1-100 tetap wajib lolos semua seed. */
    if (r.cleared < 5) errors.push("endless " + n + " tidak solvable (" + r.cleared + "/" + r.seeds + ")");
  }
  return { ok: errors.length === 0, levels: LEVELS.length, errors };
}

/* ---------------- generator endless 101+ (deterministik per nomor) ---------------- */
export function generateEndlessLevel(levelNum) {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(levelNum) || CAMPAIGN_TOTAL + 1));
  const tier = n - CAMPAIGN_TOTAL;
  const rng = mulberry32((n * 0x9E3779B1) >>> 0);
  /* Kesulitan naik lalu stabil di batas yang tetap adil (divalidasi reference bot). */
  const target = Math.min(18000, 16800 + tier * 100);
  const speedMul = Math.min(1.12, 1.08 + tier * 0.002);
  const traffic = Math.min(1.9, 1.4 + tier * 0.012);
  const gap = Math.max(132, 156 - tier * 0.5);
  const windMax = Math.min(0.25, 0.15 + tier * 0.004);
  const wind = Math.round((rng() * 2 - 1) * windMax * 100) / 100;
  const gust = tier > 4 ? Math.round(Math.min(0.12, 0.04 + tier * 0.002) * 100) / 100 : 0;
  const bird = Math.round((0.45 + rng() * 0.4) * 100) / 100;
  const natural = naturalTimeSec(target, speedMul);
  return {
    id: n,
    name: "Endless " + tier,
    endless: true,
    target: { distance: Math.round(target) },
    timeLimitSec: Math.ceil(natural * 1.45),
    traffic: Math.round(traffic * 100) / 100,
    speedMul: Math.round(speedMul * 100) / 100,
    mods: { bird, gap: Math.round(gap), wind, gust },
    note: "Langit endless: parameter naik perlahan lalu stabil di batas atas.",
  };
}

export function getLevelDef(levelNum) {
  const n = Math.max(1, Math.min(9999, Math.floor(Number(levelNum) || 1)));
  return n <= CAMPAIGN_TOTAL ? LEVELS[n - 1] : generateEndlessLevel(n);
}

/* ---------------- progress campaign (versioned; legacy dibersihkan) ---------------- */
function freshProgress() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}

function loadCampaignProgress() {
  try {
    if (typeof localStorage !== "undefined") {
      /* Key legacy selalu dibersihkan: progres pra-campaign tidak dipakai ulang. */
      for (const key of LEGACY_KEYS) localStorage.removeItem(key);
      const raw = localStorage.getItem(CAMPAIGN_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && data.schemaVersion === CAMPAIGN_SCHEMA) {
          return {
            schemaVersion: CAMPAIGN_SCHEMA,
            unlocked: Math.max(1, Math.min(9999, Math.floor(Number(data.unlocked)) || 1)),
            bestLevel: Math.max(0, Math.floor(Number(data.bestLevel)) || 0),
            bestScore: Math.max(0, Math.floor(Number(data.bestScore)) || 0),
            clears: Math.max(0, Math.floor(Number(data.clears)) || 0),
          };
        }
      }
    }
  } catch (_) { /* storage bisa diblokir */ }
  return freshProgress();
}

function saveCampaignProgress(progress) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
  } catch (_) { /* storage bisa diblokir */ }
}

/* =========================================================================
 * LEVELS 1-100 (statis, handcrafted, tervalidasi reference bot).
 * ========================================================================= */
export const LEVELS = [
  { id: 1, name: "Lepas Landas", target: { distance: 5000 }, timeLimitSec: 22, traffic: 0.7, speedMul: 0.95, mods: { bird: 0.3, gap: 240, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 2, name: "Awan Pertama", target: { distance: 5200 }, timeLimitSec: 23, traffic: 0.72, speedMul: 0.96, mods: { bird: 0.32, gap: 238, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 3, name: "Burung Pertama", target: { distance: 5400 }, timeLimitSec: 23, traffic: 0.73, speedMul: 0.96, mods: { bird: 0.38, gap: 236, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 4, name: "Celah Lebar", target: { distance: 5700 }, timeLimitSec: 24, traffic: 0.75, speedMul: 0.97, mods: { bird: 0.35, gap: 233, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 5, name: "Menanjak", target: { distance: 5900 }, timeLimitSec: 25, traffic: 0.77, speedMul: 0.97, mods: { bird: 0.37, gap: 231, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 6, name: "Angin Ringan", target: { distance: 6100 }, timeLimitSec: 25, traffic: 0.78, speedMul: 0.98, mods: { bird: 0.43, gap: 229, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 7, name: "Formasi Awan", target: { distance: 6300 }, timeLimitSec: 25, traffic: 0.8, speedMul: 0.98, mods: { bird: 0.4, gap: 227, wind: 0, gust: 0.04 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 8, name: "Burung Liar", target: { distance: 6600 }, timeLimitSec: 26, traffic: 0.82, speedMul: 0.99, mods: { bird: 0.42, gap: 224, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 9, name: "Kecepatan Naik", target: { distance: 6800 }, timeLimitSec: 27, traffic: 0.83, speedMul: 0.99, mods: { bird: 0.48, gap: 222, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan." },
  { id: 10, name: "Ujian Pertama", target: { distance: 7000 }, timeLimitSec: 27, traffic: 0.93, speedMul: 1, mods: { bird: 0.45, gap: 216, wind: 0, gust: 0 }, note: "Dasar: belajar naik/turun dan menghindari awan. Ujian seri." },
  { id: 11, name: "Pantai Berkabut", target: { distance: 7000 }, timeLimitSec: 26, traffic: 0.85, speedMul: 1, mods: { bird: 0.45, gap: 220, wind: 0.05, gust: 0 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 12, name: "Angin Laut", target: { distance: 7200 }, timeLimitSec: 27, traffic: 0.87, speedMul: 1, mods: { bird: 0.51, gap: 218, wind: 0.06, gust: 0 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 13, name: "Burung Camar", target: { distance: 7400 }, timeLimitSec: 27, traffic: 0.88, speedMul: 1.01, mods: { bird: 0.47, gap: 217, wind: 0.06, gust: 0.01 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 14, name: "Celah Pesisir", target: { distance: 7700 }, timeLimitSec: 27, traffic: 0.9, speedMul: 1.01, mods: { bird: 0.48, gap: 215, wind: 0.07, gust: 0.05 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 15, name: "Ombak Udara", target: { distance: 7900 }, timeLimitSec: 28, traffic: 0.92, speedMul: 1.01, mods: { bird: 0.54, gap: 213, wind: 0.07, gust: 0.01 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 16, name: "Awan Kumulus", target: { distance: 8100 }, timeLimitSec: 28, traffic: 0.93, speedMul: 1.02, mods: { bird: 0.51, gap: 212, wind: 0.09, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 17, name: "Terbang Rendah", target: { distance: 8300 }, timeLimitSec: 28, traffic: 0.95, speedMul: 1.02, mods: { bird: 0.52, gap: 210, wind: 0.08, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 18, name: "Angin Berubah", target: { distance: 8600 }, timeLimitSec: 29, traffic: 0.97, speedMul: 1.02, mods: { bird: 0.58, gap: 208, wind: 0.09, gust: 0.02 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 19, name: "Burung Elang", target: { distance: 8800 }, timeLimitSec: 29, traffic: 0.98, speedMul: 1.03, mods: { bird: 0.54, gap: 207, wind: 0.09, gust: 0.03 }, note: "Angin pesisir mulai mendorong pesawat." },
  { id: 20, name: "Bos Pesisir", target: { distance: 9000 }, timeLimitSec: 30, traffic: 1.08, speedMul: 1.03, mods: { bird: 0.55, gap: 201, wind: 0.11, gust: 0.03 }, note: "Angin pesisir mulai mendorong pesawat. Ujian seri." },
  { id: 21, name: "Kawanan Kecil", target: { distance: 9000 }, timeLimitSec: 29, traffic: 1, speedMul: 1.03, mods: { bird: 0.6, gap: 205, wind: -0.06, gust: 0.08 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 22, name: "Kawanan Rapat", target: { distance: 9200 }, timeLimitSec: 29, traffic: 1.01, speedMul: 1.03, mods: { bird: 0.56, gap: 203, wind: -0.07, gust: 0.04 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 23, name: "Awan Berlapis", target: { distance: 9400 }, timeLimitSec: 30, traffic: 1.03, speedMul: 1.03, mods: { bird: 0.57, gap: 202, wind: -0.07, gust: 0.04 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 24, name: "Celah Menyempit", target: { distance: 9700 }, timeLimitSec: 30, traffic: 1.04, speedMul: 1.04, mods: { bird: 0.63, gap: 200, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 25, name: "Burung Cepat", target: { distance: 9900 }, timeLimitSec: 30, traffic: 1.05, speedMul: 1.04, mods: { bird: 0.59, gap: 198, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 26, name: "Angin Silang", target: { distance: 10100 }, timeLimitSec: 31, traffic: 1.07, speedMul: 1.04, mods: { bird: 0.61, gap: 197, wind: -0.09, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 27, name: "Turbulensi Ringan", target: { distance: 10300 }, timeLimitSec: 31, traffic: 1.08, speedMul: 1.04, mods: { bird: 0.67, gap: 195, wind: -0.1, gust: 0.05 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 28, name: "Formasi V", target: { distance: 10600 }, timeLimitSec: 31, traffic: 1.09, speedMul: 1.05, mods: { bird: 0.63, gap: 193, wind: -0.12, gust: 0.1 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 29, name: "Kawanan Besar", target: { distance: 10800 }, timeLimitSec: 32, traffic: 1.11, speedMul: 1.05, mods: { bird: 0.64, gap: 192, wind: -0.11, gust: 0.06 }, note: "Formasi burung rapat: jaga jarak vertikal." },
  { id: 30, name: "Raja Kawanan", target: { distance: 11000 }, timeLimitSec: 32, traffic: 1.2, speedMul: 1.05, mods: { bird: 0.7, gap: 186, wind: -0.12, gust: 0.06 }, note: "Formasi burung rapat: jaga jarak vertikal. Ujian seri." },
  { id: 31, name: "Awan Tebal", target: { distance: 11000 }, timeLimitSec: 31, traffic: 1.12, speedMul: 1.05, mods: { bird: 0.5, gap: 190, wind: 0.1, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 32, name: "Kabut Ringan", target: { distance: 11200 }, timeLimitSec: 31, traffic: 1.13, speedMul: 1.05, mods: { bird: 0.51, gap: 188, wind: 0.12, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 33, name: "Hujan Awan", target: { distance: 11400 }, timeLimitSec: 32, traffic: 1.15, speedMul: 1.05, mods: { bird: 0.57, gap: 187, wind: 0.11, gust: 0.06 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 34, name: "Dinding Awan", target: { distance: 11700 }, timeLimitSec: 32, traffic: 1.16, speedMul: 1.06, mods: { bird: 0.53, gap: 185, wind: 0.12, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 35, name: "Celah Sempit", target: { distance: 11900 }, timeLimitSec: 32, traffic: 1.17, speedMul: 1.06, mods: { bird: 0.54, gap: 183, wind: 0.13, gust: 0.11 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 36, name: "Angin Badai", target: { distance: 12100 }, timeLimitSec: 32, traffic: 1.19, speedMul: 1.06, mods: { bird: 0.61, gap: 182, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 37, name: "Awan Berkejar", target: { distance: 12300 }, timeLimitSec: 33, traffic: 1.2, speedMul: 1.06, mods: { bird: 0.57, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 38, name: "Turbulensi Sedang", target: { distance: 12600 }, timeLimitSec: 33, traffic: 1.21, speedMul: 1.07, mods: { bird: 0.58, gap: 178, wind: 0.15, gust: 0.08 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 39, name: "Langit Kelabu", target: { distance: 12800 }, timeLimitSec: 33, traffic: 1.22, speedMul: 1.07, mods: { bird: 0.64, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik." },
  { id: 40, name: "Mata Badai", target: { distance: 13000 }, timeLimitSec: 33, traffic: 1.29, speedMul: 1.07, mods: { bird: 0.6, gap: 180, wind: 0.14, gust: 0.07 }, note: "Awan tebal dan kecepatan gulir naik. Ujian seri." },
  { id: 41, name: "Lorong Udara", target: { distance: 13000 }, timeLimitSec: 32, traffic: 1.24, speedMul: 1.07, mods: { bird: 0.6, gap: 175, wind: -0.14, gust: 0.08 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 42, name: "Celah Tipis", target: { distance: 13200 }, timeLimitSec: 33, traffic: 1.26, speedMul: 1.07, mods: { bird: 0.66, gap: 173, wind: -0.15, gust: 0.12 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 43, name: "Jarum Langit", target: { distance: 13400 }, timeLimitSec: 33, traffic: 1.23, speedMul: 1.07, mods: { bird: 0.62, gap: 184, wind: -0.12, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 44, name: "Burung di Lorong", target: { distance: 13700 }, timeLimitSec: 33, traffic: 1.27, speedMul: 1.08, mods: { bird: 0.63, gap: 176, wind: -0.15, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 45, name: "Angin Terowongan", target: { distance: 13900 }, timeLimitSec: 33, traffic: 1.27, speedMul: 1.08, mods: { bird: 0.69, gap: 177, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 46, name: "Awan Menjepit", target: { distance: 14100 }, timeLimitSec: 34, traffic: 1.29, speedMul: 1.08, mods: { bird: 0.66, gap: 176, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 47, name: "Jalur Zigzag", target: { distance: 14300 }, timeLimitSec: 34, traffic: 1.29, speedMul: 1.08, mods: { bird: 0.67, gap: 177, wind: -0.14, gust: 0.07 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 48, name: "Celah Kritis", target: { distance: 14600 }, timeLimitSec: 34, traffic: 1.35, speedMul: 1.09, mods: { bird: 0.73, gap: 163, wind: -0.21, gust: 0.1 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 49, name: "Turbulensi Kuat", target: { distance: 14800 }, timeLimitSec: 34, traffic: 1.36, speedMul: 1.09, mods: { bird: 0.69, gap: 162, wind: -0.19, gust: 0.14 }, note: "Lorong sempit: presisi lebih penting dari kecepatan." },
  { id: 50, name: "Penjaga Jurang", target: { distance: 15000 }, timeLimitSec: 34, traffic: 1.46, speedMul: 1.09, mods: { bird: 0.7, gap: 156, wind: -0.2, gust: 0.1 }, note: "Lorong sempit: presisi lebih penting dari kecepatan. Ujian seri." },
  { id: 51, name: "Angin Berganti", target: { distance: 15000 }, timeLimitSec: 33, traffic: 1.38, speedMul: 1.09, mods: { bird: 0.6, gap: 160, wind: 0.2, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 52, name: "Dorongan Barat", target: { distance: 15200 }, timeLimitSec: 34, traffic: 1.4, speedMul: 1.09, mods: { bird: 0.56, gap: 159, wind: 0.23, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 53, name: "Dorongan Timur", target: { distance: 15300 }, timeLimitSec: 34, traffic: 1.41, speedMul: 1.09, mods: { bird: 0.57, gap: 157, wind: 0.21, gust: 0.1 }, note: "Angin silang berganti arah." },
  { id: 54, name: "Pusaran", target: { distance: 15500 }, timeLimitSec: 34, traffic: 1.43, speedMul: 1.1, mods: { bird: 0.63, gap: 156, wind: 0.22, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 55, name: "Awan Berputar", target: { distance: 15700 }, timeLimitSec: 34, traffic: 1.44, speedMul: 1.1, mods: { bird: 0.59, gap: 155, wind: 0.23, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 56, name: "Burung Melayang", target: { distance: 15800 }, timeLimitSec: 34, traffic: 1.46, speedMul: 1.1, mods: { bird: 0.61, gap: 153, wind: 0.25, gust: 0.15 }, note: "Angin silang berganti arah." },
  { id: 57, name: "Celah Miring", target: { distance: 16000 }, timeLimitSec: 34, traffic: 1.47, speedMul: 1.1, mods: { bird: 0.67, gap: 152, wind: 0.24, gust: 0.11 }, note: "Angin silang berganti arah." },
  { id: 58, name: "Angin Ganda", target: { distance: 16200 }, timeLimitSec: 34, traffic: 1.49, speedMul: 1.11, mods: { bird: 0.63, gap: 151, wind: 0.25, gust: 0.12 }, note: "Angin silang berganti arah." },
  { id: 59, name: "Turbulensi Bergelombang", target: { distance: 16300 }, timeLimitSec: 34, traffic: 1.5, speedMul: 1.11, mods: { bird: 0.64, gap: 149, wind: 0.25, gust: 0.12 }, note: "Angin silang berganti arah." },
  { id: 60, name: "Penguasa Angin", target: { distance: 16500 }, timeLimitSec: 34, traffic: 1.6, speedMul: 1.11, mods: { bird: 0.7, gap: 144, wind: 0.28, gust: 0.12 }, note: "Angin silang berganti arah. Ujian seri." },
  { id: 61, name: "Senja", target: { distance: 16500 }, timeLimitSec: 33, traffic: 1.52, speedMul: 1.11, mods: { bird: 0.65, gap: 148, wind: -0.22, gust: 0.12 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 62, name: "Malam Pertama", target: { distance: 16700 }, timeLimitSec: 34, traffic: 1.54, speedMul: 1.11, mods: { bird: 0.66, gap: 147, wind: -0.23, gust: 0.12 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 63, name: "Bintang Jatuh", target: { distance: 16800 }, timeLimitSec: 34, traffic: 1.55, speedMul: 1.11, mods: { bird: 0.72, gap: 146, wind: -0.23, gust: 0.16 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 64, name: "Burung Malam", target: { distance: 17000 }, timeLimitSec: 34, traffic: 1.57, speedMul: 1.12, mods: { bird: 0.68, gap: 145, wind: -0.26, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 65, name: "Awan Gelap", target: { distance: 17200 }, timeLimitSec: 34, traffic: 1.58, speedMul: 1.12, mods: { bird: 0.69, gap: 144, wind: -0.25, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 66, name: "Angin Malam", target: { distance: 17300 }, timeLimitSec: 34, traffic: 1.6, speedMul: 1.12, mods: { bird: 0.76, gap: 142, wind: -0.25, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 67, name: "Lorong Gelap", target: { distance: 17500 }, timeLimitSec: 34, traffic: 1.61, speedMul: 1.12, mods: { bird: 0.72, gap: 141, wind: -0.26, gust: 0.13 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 68, name: "Kabut Malam", target: { distance: 17700 }, timeLimitSec: 34, traffic: 1.63, speedMul: 1.13, mods: { bird: 0.73, gap: 140, wind: -0.29, gust: 0.14 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 69, name: "Kejar-kejaran", target: { distance: 17800 }, timeLimitSec: 34, traffic: 1.64, speedMul: 1.13, mods: { bird: 0.79, gap: 139, wind: -0.27, gust: 0.14 }, note: "Misi malam yang lebih panjang dan melelahkan." },
  { id: 70, name: "Bulan Merah", target: { distance: 18000 }, timeLimitSec: 34, traffic: 1.74, speedMul: 1.13, mods: { bird: 0.75, gap: 134, wind: -0.28, gust: 0.18 }, note: "Misi malam yang lebih panjang dan melelahkan. Ujian seri." },
  { id: 71, name: "Getaran", target: { distance: 18000 }, timeLimitSec: 33, traffic: 1.66, speedMul: 1.13, mods: { bird: 0.6, gap: 138, wind: 0.26, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 72, name: "Gelombang Udara", target: { distance: 18200 }, timeLimitSec: 33, traffic: 1.67, speedMul: 1.13, mods: { bird: 0.66, gap: 140, wind: 0.28, gust: 0.13 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 73, name: "Awan Berpilin", target: { distance: 18300 }, timeLimitSec: 33, traffic: 1.7, speedMul: 1.13, mods: { bird: 0.62, gap: 136, wind: 0.27, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 74, name: "Kawanan Silang", target: { distance: 18500 }, timeLimitSec: 33, traffic: 1.71, speedMul: 1.14, mods: { bird: 0.63, gap: 135, wind: 0.28, gust: 0.15 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 75, name: "Celah Bergetar", target: { distance: 18700 }, timeLimitSec: 33, traffic: 1.73, speedMul: 1.14, mods: { bird: 0.69, gap: 134, wind: 0.29, gust: 0.15 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 76, name: "Angin Tak Stabil", target: { distance: 18800 }, timeLimitSec: 34, traffic: 1.74, speedMul: 1.14, mods: { bird: 0.66, gap: 135, wind: 0.3, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 77, name: "Turbulensi Ekstrem", target: { distance: 19000 }, timeLimitSec: 34, traffic: 1.77, speedMul: 1.14, mods: { bird: 0.67, gap: 131, wind: 0.3, gust: 0.19 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 78, name: "Lorong Bergoyang", target: { distance: 19200 }, timeLimitSec: 34, traffic: 1.78, speedMul: 1.15, mods: { bird: 0.73, gap: 130, wind: 0.31, gust: 0.16 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 79, name: "Badai Gabungan", target: { distance: 19300 }, timeLimitSec: 34, traffic: 1.8, speedMul: 1.15, mods: { bird: 0.69, gap: 129, wind: 0.31, gust: 0.16 }, note: "Turbulensi: angin dan kepadatan digabung." },
  { id: 80, name: "Pusat Turbulensi", target: { distance: 19500 }, timeLimitSec: 34, traffic: 1.88, speedMul: 1.15, mods: { bird: 0.7, gap: 130, wind: 0.33, gust: 0.14 }, note: "Turbulensi: angin dan kepadatan digabung. Ujian seri." },
  { id: 81, name: "Langit Baja", target: { distance: 19500 }, timeLimitSec: 33, traffic: 1.82, speedMul: 1.15, mods: { bird: 0.75, gap: 128, wind: -0.3, gust: 0.16 }, note: "Langit baja: parameter mendekati batas." },
  { id: 82, name: "Formasi Baja", target: { distance: 19700 }, timeLimitSec: 33, traffic: 1.83, speedMul: 1.15, mods: { bird: 0.71, gap: 130, wind: -0.3, gust: 0.15 }, note: "Langit baja: parameter mendekati batas." },
  { id: 83, name: "Celah Baja", target: { distance: 19800 }, timeLimitSec: 33, traffic: 1.84, speedMul: 1.15, mods: { bird: 0.72, gap: 132, wind: -0.29, gust: 0.14 }, note: "Langit baja: parameter mendekati batas." },
  { id: 84, name: "Angin Baja", target: { distance: 20000 }, timeLimitSec: 33, traffic: 1.86, speedMul: 1.16, mods: { bird: 0.78, gap: 131, wind: -0.33, gust: 0.19 }, note: "Langit baja: parameter mendekati batas." },
  { id: 85, name: "Awan Baja", target: { distance: 20200 }, timeLimitSec: 33, traffic: 1.9, speedMul: 1.16, mods: { bird: 0.74, gap: 124, wind: -0.33, gust: 0.17 }, note: "Langit baja: parameter mendekati batas." },
  { id: 86, name: "Kawanan Baja", target: { distance: 20300 }, timeLimitSec: 33, traffic: 1.92, speedMul: 1.16, mods: { bird: 0.76, gap: 122, wind: -0.33, gust: 0.17 }, note: "Langit baja: parameter mendekati batas." },
  { id: 87, name: "Lorong Baja", target: { distance: 20500 }, timeLimitSec: 33, traffic: 1.93, speedMul: 1.16, mods: { bird: 0.82, gap: 124, wind: -0.33, gust: 0.16 }, note: "Langit baja: parameter mendekati batas." },
  { id: 88, name: "Turbulensi Baja", target: { distance: 20700 }, timeLimitSec: 33, traffic: 1.85, speedMul: 1.17, mods: { bird: 0.78, gap: 153, wind: -0.26, gust: 0.07 }, note: "Langit baja: parameter mendekati batas." },
  { id: 89, name: "Badai Baja", target: { distance: 20800 }, timeLimitSec: 33, traffic: 1.87, speedMul: 1.17, mods: { bird: 0.79, gap: 152, wind: -0.24, gust: 0.07 }, note: "Langit baja: parameter mendekati batas." },
  { id: 90, name: "Penjaga Langit", target: { distance: 21000 }, timeLimitSec: 33, traffic: 1.87, speedMul: 1.17, mods: { bird: 0.85, gap: 168, wind: -0.18, gust: 0.07 }, note: "Langit baja: parameter mendekati batas. Ujian seri." },
  { id: 91, name: "Legenda Dimulai", target: { distance: 21000 }, timeLimitSec: 32, traffic: 1.9, speedMul: 1.17, mods: { bird: 0.65, gap: 148, wind: 0.24, gust: 0.11 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 92, name: "Sayap Emas", target: { distance: 21200 }, timeLimitSec: 32, traffic: 2, speedMul: 1.17, mods: { bird: 0.66, gap: 123, wind: 0.35, gust: 0.16 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 93, name: "Angin Legenda", target: { distance: 21400 }, timeLimitSec: 32, traffic: 2.07, speedMul: 1.18, mods: { bird: 0.72, gap: 116, wind: 0.35, gust: 0.18 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 94, name: "Celah Legenda", target: { distance: 21700 }, timeLimitSec: 32, traffic: 1.86, speedMul: 1.18, mods: { bird: 0.68, gap: 175, wind: 0.16, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 95, name: "Kawanan Legenda", target: { distance: 21900 }, timeLimitSec: 33, traffic: 2.09, speedMul: 1.18, mods: { bird: 0.69, gap: 120, wind: 0.35, gust: 0.17 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 96, name: "Badai Legenda", target: { distance: 22100 }, timeLimitSec: 32, traffic: 1.97, speedMul: 1.19, mods: { bird: 0.76, gap: 148, wind: 0.26, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 97, name: "Lorong Terakhir", target: { distance: 22300 }, timeLimitSec: 33, traffic: 1.97, speedMul: 1.19, mods: { bird: 0.72, gap: 153, wind: 0.23, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 98, name: "Langit Tanpa Batas", target: { distance: 22600 }, timeLimitSec: 33, traffic: 1.95, speedMul: 1.19, mods: { bird: 0.73, gap: 164, wind: 0.2, gust: 0.07 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 99, name: "Hampir Sempurna", target: { distance: 22800 }, timeLimitSec: 33, traffic: 2.27, speedMul: 1.2, mods: { bird: 0.79, gap: 109, wind: 0.39, gust: 0.2 }, note: "Legenda langit: ujian akhir campaign." },
  { id: 100, name: "Raja Langit", target: { distance: 23000 }, timeLimitSec: 33, traffic: 2.28, speedMul: 1.2, mods: { bird: 0.75, gap: 119, wind: 0.35, gust: 0.15 }, note: "Legenda langit: ujian akhir campaign. Ujian seri." },
]

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  let roomData = room?.room || null;
  let state = null;
  let keys = {};
  let padKeys = {};
  let animationFrameId = null;
  let lastTime = 0;
  let paused = false, helpOpen = false;
  let campaign = null;
  let curLevelNum = 1;
  let level = null;
  let runRng = Math.random;
  let bannerT = 0;

  ensureGameStyle(META.id, GAME_CSS);

  /* Seluruh DOM statis dibuat kit. Game hanya mengirim data + logika. */
  const ui = createGameShell(root, {
    prefix: "flight-simulator",
    category,
    hud: {
      hiddenChips: ["wave", "hp"],
      values: { level: "1/100", score: "0", best: "Lv 1" },
    },
    info: [
      { key: "distance", label: "Jarak", value: "0 m" },
      { key: "target", label: "Target", value: "0 m" },
      { key: "time", label: "Waktu", value: "0s" },
    ],
    controls: [
      { label: "Mulai Ulang", attrs: ' data-action="restart" title="Mulai ulang level (Space)"' },
    ],
    board: { type: "canvas", width: W, height: H },
    overlays: {
      over: {
        title: '<span data-over-title>Hasil Misi</span>',
        headExtra: '<span class="gui-tag" data-over-tag>LV 1</span>',
        stats: [
          { label: "Jarak", key: "dist" },
          { label: "Skor", key: "score" },
          { label: "Waktu", key: "time" },
        ],
        noteAttrs: ' data-over-note',
        actions: [
          { label: "Retry", attrs: ' data-act="retry"' },
          { label: "Next Level", variant: "gui-primary", attrs: ' data-act="next" data-over-next' },
        ],
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup", closeAction: "help-close",
        sections: [
          {
            title: "Kontrol",
            items: [
              "Panah Atas / Bawah atau W / S untuk menaikkan dan menurunkan pesawat.",
              "Hindari burung dan awan - tabrakan mengakhiri misi.",
              "SPASI untuk mengulang level (atau lanjut setelah level clear).",
              "<span class=\"gui-kbd\">H</span> help · <span class=\"gui-kbd\">P</span> pause · <span class=\"gui-kbd\">Esc</span> tutup overlay.",
              "Mobile: tombol ▲ / ▼ di bawah arena.",
            ],
          },
          {
            title: "Aturan Campaign",
            items: [
              "Campaign berisi 100 level handcrafted; level 101+ masuk mode endless.",
              "Target tiap level adalah jarak tertentu. Capai target sebelum waktu habis tanpa menabrak rintangan.",
              "Kesulitan naik lewat kecepatan gulir, kepadatan rintangan, celah yang menyempit, dan angin.",
              "Progress tersimpan otomatis (flightSimulatorCampaignV1). Level berikutnya terbuka setelah clear dan permainan lanjut dari level tertinggi yang terbuka.",
              "Level 100 clear membuka endless 101+. Mode online tetap memakai duel bebas tanpa campaign.",
            ],
          },
          {
            title: "Tips",
            items: [
              "Lihat rintangan dari ujung kanan layar dan ambil posisi di celah lebih awal.",
              "Angin mendorong pesawat ke atas/bawah - lawan dengan input arah.",
              "Kecepatan bertambah seiring jarak; makin jauh, makin cepat reaksinya harus.",
            ],
          },
        ],
        note: "Tekan H untuk membuka lagi",
        primary: "Mengerti", primaryAction: "help-close",
      },
    },
    pad: {
      dpad: false,
      actions: [
        { pad: "u", label: "\u25b2" },
        { pad: "d", label: "\u25bc" },
      ],
    },
  });

  const canvas = root.querySelector("[data-canvas]");
  const ctx = canvas ? canvas.getContext("2d") : null;

  /* ---------------- render ---------------- */
  function render() {
    if (!state) return;
    refreshHud();
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    drawBackground(ctx);
    drawBanner(ctx);
    state.obstacles.forEach((obs) => drawObstacle(ctx, obs));
    drawPlane(ctx, PLANE_X, state.planeY);
    drawMissionHud(ctx);
    if (state.gameOver && (online || !level)) drawEndText(ctx);
  }

  function drawBackground(g) {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0ea5e9");
    grad.addColorStop(1, "#bae6fd");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    g.fillStyle = "#7dd3fc";
    g.beginPath();
    g.moveTo(0, H);
    for (let i = 0; i <= W; i += 120) {
      const offset = (state.distance * 0.2) % 120;
      g.lineTo(i + 60 - offset, 400 - Math.sin((i + state.distance * 0.5) * 0.01) * 50);
      g.lineTo(i + 120 - offset, H);
    }
    g.fill();

    g.fillStyle = "#4ade80";
    g.fillRect(0, 480, W, 60);
    g.fillStyle = "#22c55e";
    g.fillRect(0, 480, W, 10);
  }

  function drawPlane(g, x, y) {
    g.save();
    g.translate(x, y);
    g.rotate(state.planeVelY * 0.04);

    g.fillStyle = "#e2e8f0";
    g.beginPath();
    g.ellipse(0, 0, 30, 10, 0, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = "#94a3b8";
    g.beginPath();
    g.moveTo(-10, 0);
    g.lineTo(10, 0);
    g.lineTo(0, 25);
    g.fill();

    g.beginPath();
    g.moveTo(-20, 0);
    g.lineTo(-30, 0);
    g.lineTo(-25, -15);
    g.fill();

    g.fillStyle = "#38bdf8";
    g.beginPath();
    g.ellipse(10, -5, 8, 5, 0, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  function drawObstacle(g, obs) {
    if (obs.type === "bird") {
      g.fillStyle = "#334155";
      g.beginPath();
      g.arc(obs.x + obs.width / 2, obs.y + obs.height / 2, obs.width / 2, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = "#334155";
      g.lineWidth = 3;
      g.beginPath();
      const wingY = Math.sin(Date.now() * 0.01) * 5;
      g.moveTo(obs.x, obs.y + obs.height / 2);
      g.quadraticCurveTo(obs.x + obs.width / 2, obs.y - 10 + wingY, obs.x + obs.width, obs.y + obs.height / 2);
      g.stroke();
    } else {
      g.fillStyle = "rgba(255, 255, 255, 0.8)";
      g.beginPath();
      g.arc(obs.x + 10, obs.y + 20, 15, 0, Math.PI * 2);
      g.arc(obs.x + 25, obs.y + 15, 20, 0, Math.PI * 2);
      g.arc(obs.x + 40, obs.y + 20, 15, 0, Math.PI * 2);
      g.fill();
    }
  }

  function drawMissionHud(g) {
    if (online || !level || !Number.isFinite(level.target.distance)) return;
    const frac = Math.max(0, Math.min(1, state.distance / level.target.distance));
    const x = 250, y = 64, w = 460, h = 14;
    g.save();
    g.fillStyle = "rgba(15,23,42,.35)";
    g.fillRect(x, y, w, h);
    g.fillStyle = "#22c55e";
    g.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * frac), h - 4);
    g.fillStyle = "#fff";
    g.font = "bold 11px sans-serif";
    g.textAlign = "center";
    g.fillText(Math.floor(state.distance) + " / " + level.target.distance + " m", x + w / 2, y + 11);

    const wind = windAt(level, state.elapsed);
    if (Math.abs(wind) > 0.02) {
      g.textAlign = "right";
      g.fillStyle = "rgba(15,23,42,.7)";
      g.font = "bold 12px sans-serif";
      g.fillText("ANGIN " + (wind > 0 ? "\u2193 " : "\u2191 ") + Math.abs(wind).toFixed(2), W - 16, 96);
    }
    g.restore();
  }

  function drawBanner(g) {
    if (online || !level || bannerT <= 0) return;
    const alpha = Math.min(1, bannerT / 0.6);
    g.save();
    g.globalAlpha = alpha;
    g.textAlign = "center";
    g.fillStyle = "rgba(15,23,42,.55)";
    g.fillRect(W / 2 - 280, 150, 560, 96);
    g.fillStyle = "#fff";
    g.font = "bold 27px sans-serif";
    g.fillText("LEVEL " + curLevelNum + (curLevelNum > CAMPAIGN_TOTAL ? " · ENDLESS" : "") + " · " + level.name, W / 2, 188);
    g.font = "15px sans-serif";
    g.fillText("Target " + fmtDist(level.target.distance) + " · batas " + level.timeLimitSec + " detik", W / 2, 214);
    g.font = "12px sans-serif";
    g.fillStyle = "rgba(255,255,255,.8)";
    g.fillText(level.note || "", W / 2, 236);
    g.restore();
  }

  function drawEndText(g) {
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(0, 0, W, H);

    g.fillStyle = "#ffffff";
    g.font = "bold 48px sans-serif";
    g.textAlign = "center";
    g.fillText(state.cleared ? "LEVEL CLEAR" : "GAME OVER", W / 2, 240);

    g.font = "24px sans-serif";
    g.fillText("Skor Akhir: " + state.score, W / 2, 290);
    g.fillText("Klik atau tekan SPASI untuk main lagi", W / 2, 340);
  }

  function refreshHud() {
    if (!state) return;
    ui.setChip("score", state.score);
    ui.setChip("distance", fmtDist(state.distance));
    if (online || !level) {
      ui.setChip("target", "\u221e");
      ui.setChip("time", "\u221e");
      return;
    }
    ui.setChip("target", fmtDist(level.target.distance));
    ui.setChip("time", Math.max(0, Math.ceil(level.timeLimitSec - state.elapsed)) + "s");
  }

  function updateLevelChip() {
    if (online) {
      ui.setChip("level", "Duel");
      ui.setChip("best", "\u2014");
      return;
    }
    ui.setChip("level", curLevelNum > CAMPAIGN_TOTAL ? curLevelNum + "+" : curLevelNum + "/" + CAMPAIGN_TOTAL);
    ui.setChip("best", "Lv " + ((campaign && campaign.unlocked) || 1));
  }

  /* ---------------- campaign flow ---------------- */
  function startLevel(levelNum) {
    if (online) return;
    curLevelNum = Math.max(1, Math.min(9999, Math.floor(Number(levelNum) || 1)));
    level = getLevelDef(curLevelNum);
    runRng = mulberry32((curLevelNum * 2654435761 + 12345) >>> 0);
    state = makeRunState(level);
    lastTime = 0;
    bannerT = 1.8;
    paused = false;
    helpOpen = false;
    ui.hide("over");
    ui.hide("pause");
    ui.hide("help");
    updateLevelChip();
    render();
  }

  function finishRun() {
    const cleared = Boolean(state && state.cleared);
    if (cleared) {
      const progress = campaign || loadCampaignProgress();
      if (curLevelNum >= progress.unlocked) progress.unlocked = Math.min(9999, curLevelNum + 1);
      progress.bestLevel = Math.max(progress.bestLevel || 0, curLevelNum);
      progress.bestScore = Math.max(progress.bestScore || 0, state.score);
      progress.clears = (progress.clears || 0) + 1;
      campaign = progress;
      saveCampaignProgress(progress);
      updateLevelChip();
    }
    showResult(cleared);
  }

  function showResult(cleared) {
    const q = (sel) => root.querySelector(sel);
    const title = q("[data-over-title]");
    const tag = q("[data-over-tag]");
    const note = q("[data-over-note]");
    const next = q("[data-over-next]");
    if (title) title.textContent = cleared ? "Level " + curLevelNum + " Clear!" : "Misi Gagal";
    if (tag) tag.textContent = curLevelNum > CAMPAIGN_TOTAL ? "ENDLESS " + curLevelNum : "LV " + curLevelNum + "/" + CAMPAIGN_TOTAL;
    const dist = q('[data-out="dist"]');
    if (dist) dist.textContent = fmtDist(state.distance);
    const score = q('[data-out="score"]');
    if (score) score.textContent = String(state.score);
    const time = q('[data-out="time"]');
    if (time) time.textContent = Math.round(state.elapsed) + "s";
    if (note) {
      note.textContent = cleared
        ? (curLevelNum === CAMPAIGN_TOTAL
          ? "Mode endless 101+ terbuka!"
          : curLevelNum > CAMPAIGN_TOTAL
            ? "Terus terbang tanpa batas."
            : "Lanjut ke level berikutnya?")
        : (state.failReason || "Coba lagi");
    }
    if (next) next.hidden = !cleared;
    ui.show("over");
  }

  /* ---------------- pause / help ---------------- */
  function togglePause(force) {
    if (online || (state && state.gameOver)) return;
    paused = force === undefined ? !paused : Boolean(force);
    if (paused) ui.show("pause"); else ui.hide("pause");
    lastTime = 0;
  }

  function toggleHelp(force) {
    helpOpen = force === undefined ? !helpOpen : Boolean(force);
    if (helpOpen) ui.show("help"); else ui.hide("help");
    lastTime = 0;
  }

  /* ---------------- aksi / loop ---------------- */
  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function applyAction(action) {
    if (!state) return;
    if (action.type === "restart") {
      state = makeRunState(online ? FREE_LEVEL : level || FREE_LEVEL);
      state.lastPublish = 0;
      lastTime = 0;
      ui.hide("over");
    }
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action);
  }

  function restartRun() {
    if (online) { submitAction({ type: "restart" }); return; }
    startLevel(curLevelNum);
  }

  function handleKeyDown(e) {
    keys[e.key] = true;
    const key = e.key;
    if (key === "h" || key === "H") { e.preventDefault(); toggleHelp(); }
    else if (key === "p" || key === "P") { e.preventDefault(); togglePause(); }
    else if (key === "ArrowUp" || key === "ArrowDown") { e.preventDefault(); }
    else if (key === "Escape") {
      if (helpOpen) toggleHelp(false);
      else if (paused) togglePause(false);
    } else if (key === " " && state && state.gameOver) {
      e.preventDefault();
      if (online) submitAction({ type: "restart" });
      else startLevel(state.cleared ? curLevelNum + 1 : curLevelNum);
    }
  }

  function handleKeyUp(e) {
    keys[e.key] = false;
  }

  function handleClick(event) {
    const el = event.target;
    if (el.closest("[data-exit]") || el.closest('[data-ui-action="exit"]')) { onExit(); return; }
    if (el.closest('[data-ui-action="help"]')) { toggleHelp(true); return; }
    if (el.closest('[data-ui-action="help-close"]') || el.closest("[data-help-close]")) { toggleHelp(false); return; }
    if (el.closest('[data-ui-action="pause"]')) { togglePause(true); return; }
    if (el.closest('[data-ui-action="resume"]') || el.closest("[data-resume]")) { togglePause(false); return; }
    if (el.closest('[data-ui-action="restart"]') || el.closest('[data-action="restart"]')) { restartRun(); return; }
    if (el.closest('[data-act="retry"]')) { startLevel(curLevelNum); return; }
    if (el.closest('[data-act="next"]')) { startLevel(curLevelNum + 1); return; }
    if (online && state && state.gameOver) { submitAction({ type: "restart" }); return; }
    if (!online && state && state.gameOver && !root.querySelector('[data-ov="over"]:not([hidden])')) startLevel(curLevelNum);
  }

  function handlePadDown(event) {
    const btn = event.target.closest("[data-pad]");
    if (!btn) return;
    event.preventDefault();
    padKeys[btn.dataset.pad] = true;
  }

  function handlePadUp() {
    padKeys = {};
  }

  function gameLoop(timestamp) {
    if (!state) return;
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 16.67, 3);
    lastTime = timestamp;

    if (!paused && !helpOpen) {
      if (bannerT > 0) bannerT = Math.max(0, bannerT - dt / 60);
      if (!state.gameOver) {
        const input = {
          up: Boolean(keys["ArrowUp"] || keys["w"] || keys["W"] || padKeys.u),
          down: Boolean(keys["ArrowDown"] || keys["s"] || keys["S"] || padKeys.d),
        };
        stepWorld(state, online ? FREE_LEVEL : (level || FREE_LEVEL), dt, runRng, input);
        if (!online && state.gameOver) finishRun();
      }
    }

    render();

    /* Throttle network updates for host */
    if (online && room.isHost && timestamp - (state.lastPublish || 0) > 50) {
      state.lastPublish = timestamp;
      room.publishState(state).catch(console.warn);
    }

    animationFrameId = requestAnimationFrame(gameLoop);
  }

  /* ---------------- listeners ---------------- */
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("pointerup", handlePadUp);
  window.addEventListener("pointercancel", handlePadUp);
  root.addEventListener("click", handleClick);
  root.addEventListener("pointerdown", handlePadDown);

  /* ---------------- start mode ---------------- */
  if (online) {
    updateLevelChip();
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = makeRunState(FREE_LEVEL);
      state.lastPublish = 0;
      publish();
      room.onAction((action) => applyAction(action));
      animationFrameId = requestAnimationFrame(gameLoop);
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    campaign = loadCampaignProgress();
    startLevel(campaign.unlocked);
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  return {
    destroy() {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("pointerup", handlePadUp);
      window.removeEventListener("pointercancel", handlePadUp);
      root.removeEventListener("click", handleClick);
      root.removeEventListener("pointerdown", handlePadDown);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      removeGameStyle(META.id);
    },
  };
}
