/*
 * Motorcycle Simulator - arcade dodge runner.
 * Campaign: 100 handcrafted missions (static LEVELS below) + endless 101+.
 * Progress lives in the versioned key motorcycleSimulatorCampaignV1.
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "motorcycle-simulator",      // harus sama dengan nama file (tanpa .js)
  name: "Motorcycle Simulator",
  category: "arcade",              // id kategori
  catLabel: "Arcade",              // label tampil di kartu
  desc: "Mengendarai sepeda motor, hindari rintangan, dan kumpulkan koin untuk skor tertinggi!",
  bg: ["#1e293b", "#0f172a"],      // warna latar belakang kartu (aspal gelap)
  bestKey: "motorcycleSimulatorBest",
};

/* =============================================================
   CORE CONSTANTS
============================================================= */
const VIEW_W = 960, VIEW_H = 540;
const ROAD_LEFT = 280, ROAD_RIGHT = 680;
const PLAYER_MIN = 290, PLAYER_MAX = 650;
const PLAYER_W = 30, PLAYER_H = 50, PLAYER_Y = 450;
const BASE_SPEED = 5, MAX_SPEED = 15;
const FRAME_MS = 1000 / 60;

const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "motorcycleSimulatorCampaignV1";
const CAMPAIGN_SCHEMA = 1;
const LEGACY_PROGRESS_KEYS = [
  "motorcycleSimulatorBest",
  "motorcycle-simulator-best",
  "motorcycleSimulatorProgress",
  "motorcycleSimulatorLevel",
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* Deterministic RNG (mulberry32): every campaign level spawns the same road. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const levelSeed = (id) => ((Math.imul(id, 2654435761) ^ 0x9e3779b9) >>> 0) || 1;

/* =============================================================
   CAMPAIGN - 100 handcrafted missions (static data) + endless 101+
============================================================= */
/*
   Satu level = satu misi bertahan:
   - target      : skor yang harus dicapai sebelum waktu habis.
   - timeLimitSec: batas waktu misi.
   - traffic     : kerapatan spawn rintangan/koin (1 = ritme dasar).
   - speedMul    : pengali kecepatan awal motor.
   - mods.coinChance: peluang spawn koin.
   - par         : skor reference bot (divalidasi lewat _campaign.validateLevel
                   di Node, lalu di-embed sebagai literal statis di LEVEL_PAR).
*/
function lv(name, def) {
  return {
    name,
    target: { score: def.target | 0 },
    timeLimitSec: def.time | 0,
    traffic: def.traffic ?? 1,
    speedMul: def.speed ?? 1,
    mods: { coinChance: def.coin ?? 0.3 },
    note: def.note || "",
    par: 0,
  };
}

const LEVELS = [
  /* ---- Tier 1 (1-10) · Rookie Road ---- */
  lv("First Ride", { target: 40, time: 18, traffic: 0.70, speed: 0.85, coin: 0.40, note: "Tutorial: satu rintangan, celah lebar. Kejar target skor." }),
  lv("Warm-Up Lap", { target: 48, time: 19, traffic: 0.72, speed: 0.87, coin: 0.40 }),
  lv("Weave", { target: 56, time: 20, traffic: 0.74, speed: 0.88, coin: 0.39 }),
  lv("Coin Line", { target: 64, time: 21, traffic: 0.76, speed: 0.90, coin: 0.42, note: "Banyak koin: ambil saat jalan sedang lengang." }),
  lv("Side Street", { target: 72, time: 22, traffic: 0.78, speed: 0.91, coin: 0.38 }),
  lv("First Traffic", { target: 80, time: 23, traffic: 0.80, speed: 0.93, coin: 0.37 }),
  lv("Night Lights", { target: 88, time: 24, traffic: 0.82, speed: 0.94, coin: 0.36 }),
  lv("Tight Turn", { target: 92, time: 25, traffic: 0.85, speed: 0.96, coin: 0.35 }),
  lv("Rush Minute", { target: 96, time: 26, traffic: 0.88, speed: 0.98, coin: 0.34 }),
  lv("Rookie Crown", { target: 100, time: 27, traffic: 0.92, speed: 1.00, coin: 0.33, note: "Tier 1 selesai: traffic mulai rapat." }),

  /* ---- Tier 2 (11-20) · City Commute ---- */
  lv("Downtown Dash", { target: 104, time: 28, traffic: 0.95, speed: 1.00, coin: 0.33 }),
  lv("Crosswalk", { target: 109, time: 28, traffic: 0.96, speed: 1.01, coin: 0.32 }),
  lv("Bus Lane", { target: 113, time: 29, traffic: 0.97, speed: 1.01, coin: 0.32 }),
  lv("Taxi Run", { target: 118, time: 29, traffic: 0.98, speed: 1.02, coin: 0.31 }),
  lv("Alley Hop", { target: 122, time: 30, traffic: 0.99, speed: 1.02, coin: 0.31 }),
  lv("Ring Road", { target: 127, time: 30, traffic: 1.00, speed: 1.03, coin: 0.30 }),
  lv("Horn Row", { target: 131, time: 31, traffic: 1.01, speed: 1.03, coin: 0.30 }),
  lv("Red Light", { target: 136, time: 31, traffic: 1.02, speed: 1.04, coin: 0.30 }),
  lv("City Limit", { target: 140, time: 32, traffic: 1.03, speed: 1.04, coin: 0.29 }),
  lv("Commuter Crown", { target: 145, time: 33, traffic: 1.05, speed: 1.05, coin: 0.28, note: "Tier 2: koin mulai penting untuk mengejar target." }),

  /* ---- Tier 3 (21-30) · Highway Heat ---- */
  lv("Merge Lane", { target: 149, time: 34, traffic: 1.06, speed: 1.06, coin: 0.30 }),
  lv("Truck Stop", { target: 154, time: 34, traffic: 1.07, speed: 1.06, coin: 0.29 }),
  lv("Fast Lane", { target: 158, time: 35, traffic: 1.08, speed: 1.07, coin: 0.29 }),
  lv("Toll Gate", { target: 163, time: 35, traffic: 1.08, speed: 1.07, coin: 0.29 }),
  lv("Rest Area", { target: 167, time: 35, traffic: 1.09, speed: 1.08, coin: 0.30, note: "Level santai: koin lebih sering muncul." }),
  lv("Overpass", { target: 172, time: 36, traffic: 1.10, speed: 1.08, coin: 0.28 }),
  lv("Rush Hour", { target: 176, time: 36, traffic: 1.11, speed: 1.09, coin: 0.28 }),
  lv("Beltway", { target: 181, time: 37, traffic: 1.12, speed: 1.09, coin: 0.27 }),
  lv("Exit Ramp", { target: 185, time: 37, traffic: 1.13, speed: 1.10, coin: 0.27 }),
  lv("Highway King", { target: 190, time: 38, traffic: 1.14, speed: 1.10, coin: 0.26, note: "Tier 3: kecepatan dan traffic naik bersamaan." }),

  /* ---- Tier 4 (31-40) · Night Shift ---- */
  lv("Neon Mile", { target: 194, time: 39, traffic: 1.15, speed: 1.10, coin: 0.28 }),
  lv("Headlights", { target: 199, time: 39, traffic: 1.15, speed: 1.11, coin: 0.27 }),
  lv("Midnight Oil", { target: 203, time: 40, traffic: 1.16, speed: 1.11, coin: 0.27 }),
  lv("Dark Asphalt", { target: 208, time: 40, traffic: 1.17, speed: 1.11, coin: 0.27 }),
  lv("Streetlights", { target: 212, time: 40, traffic: 1.17, speed: 1.12, coin: 0.28 }),
  lv("Late Delivery", { target: 217, time: 41, traffic: 1.18, speed: 1.12, coin: 0.26 }),
  lv("Sleepy Lane", { target: 221, time: 41, traffic: 1.19, speed: 1.12, coin: 0.27 }),
  lv("Moon Run", { target: 226, time: 42, traffic: 1.20, speed: 1.13, coin: 0.26 }),
  lv("Graveyard Shift", { target: 230, time: 42, traffic: 1.21, speed: 1.13, coin: 0.25 }),
  lv("Night Crown", { target: 235, time: 43, traffic: 1.22, speed: 1.14, coin: 0.25, note: "Tier 4: rintangan datang lebih rapat." }),

  /* ---- Tier 5 (41-50) · Midpoint ---- */
  lv("Halfway Marker", { target: 239, time: 44, traffic: 1.23, speed: 1.14, coin: 0.27, note: "Setengah jalan menuju level 100." }),
  lv("Long Haul", { target: 244, time: 44, traffic: 1.23, speed: 1.15, coin: 0.26 }),
  lv("Pothole Alley", { target: 248, time: 44, traffic: 1.24, speed: 1.15, coin: 0.26 }),
  lv("Roadworks", { target: 253, time: 45, traffic: 1.25, speed: 1.15, coin: 0.26 }),
  lv("Detour", { target: 257, time: 45, traffic: 1.25, speed: 1.16, coin: 0.26 }),
  lv("Service Road", { target: 262, time: 45, traffic: 1.26, speed: 1.16, coin: 0.25 }),
  lv("Fork Line", { target: 266, time: 46, traffic: 1.27, speed: 1.16, coin: 0.25 }),
  lv("Bridge Run", { target: 271, time: 46, traffic: 1.28, speed: 1.17, coin: 0.25 }),
  lv("Mile Marker", { target: 275, time: 47, traffic: 1.29, speed: 1.17, coin: 0.24 }),
  lv("Midpoint Crown", { target: 280, time: 48, traffic: 1.30, speed: 1.18, coin: 0.24, note: "Tier 5 selesai: paruh kedua jauh lebih cepat." }),

  /* ---- Tier 6 (51-60) · Outskirts ---- */
  lv("Dust Road", { target: 284, time: 49, traffic: 1.31, speed: 1.18, coin: 0.26 }),
  lv("Old Mill", { target: 289, time: 49, traffic: 1.31, speed: 1.19, coin: 0.25 }),
  lv("Scrapyard", { target: 293, time: 50, traffic: 1.32, speed: 1.19, coin: 0.25 }),
  lv("Quarry", { target: 298, time: 50, traffic: 1.33, speed: 1.19, coin: 0.25 }),
  lv("Warehouse Row", { target: 302, time: 50, traffic: 1.33, speed: 1.20, coin: 0.25 }),
  lv("Canal Lock", { target: 307, time: 51, traffic: 1.34, speed: 1.20, coin: 0.24 }),
  lv("Freight Yard", { target: 311, time: 51, traffic: 1.35, speed: 1.20, coin: 0.24 }),
  lv("Long Road", { target: 316, time: 52, traffic: 1.36, speed: 1.21, coin: 0.24 }),
  lv("Countryside", { target: 320, time: 52, traffic: 1.37, speed: 1.21, coin: 0.24 }),
  lv("Outskirts Crown", { target: 325, time: 53, traffic: 1.38, speed: 1.22, coin: 0.23, note: "Tier 6: edge kota, tempo tinggi." }),

  /* ---- Tier 7 (61-70) · Storm ---- */
  lv("Storm Front", { target: 329, time: 54, traffic: 1.39, speed: 1.22, coin: 0.25 }),
  lv("Headwind", { target: 334, time: 54, traffic: 1.39, speed: 1.23, coin: 0.25 }),
  lv("Thunder Pass", { target: 338, time: 55, traffic: 1.40, speed: 1.23, coin: 0.24 }),
  lv("Flash Flood", { target: 343, time: 55, traffic: 1.41, speed: 1.23, coin: 0.24 }),
  lv("Hail Road", { target: 347, time: 55, traffic: 1.41, speed: 1.24, coin: 0.24 }),
  lv("Gale", { target: 352, time: 56, traffic: 1.42, speed: 1.24, coin: 0.24 }),
  lv("Whiteout", { target: 356, time: 56, traffic: 1.43, speed: 1.24, coin: 0.23 }),
  lv("Eye of the Storm", { target: 361, time: 57, traffic: 1.43, speed: 1.25, coin: 0.23 }),
  lv("Lightning Row", { target: 365, time: 57, traffic: 1.44, speed: 1.25, coin: 0.23 }),
  lv("Storm Crown", { target: 370, time: 58, traffic: 1.45, speed: 1.26, coin: 0.22, note: "Tier 7: badai rintangan tanpa jeda." }),

  /* ---- Tier 8 (71-80) · Mountain ---- */
  lv("Summit Gate", { target: 374, time: 59, traffic: 1.46, speed: 1.26, coin: 0.24 }),
  lv("Thin Air", { target: 379, time: 59, traffic: 1.46, speed: 1.27, coin: 0.24 }),
  lv("Cliff Edge", { target: 383, time: 60, traffic: 1.47, speed: 1.27, coin: 0.23 }),
  lv("Ridge Line", { target: 388, time: 60, traffic: 1.48, speed: 1.27, coin: 0.23 }),
  lv("Avalanche", { target: 392, time: 60, traffic: 1.48, speed: 1.28, coin: 0.23 }),
  lv("High Pass", { target: 397, time: 61, traffic: 1.49, speed: 1.28, coin: 0.23 }),
  lv("Cold Snap", { target: 401, time: 61, traffic: 1.50, speed: 1.28, coin: 0.22 }),
  lv("Ice Peak", { target: 406, time: 61, traffic: 1.50, speed: 1.29, coin: 0.22 }),
  lv("Final Ridge", { target: 410, time: 62, traffic: 1.51, speed: 1.29, coin: 0.22 }),
  lv("Summit Crown", { target: 415, time: 62, traffic: 1.52, speed: 1.30, coin: 0.21, note: "Tier 8: puncak kecepatan, celah menipis." }),

  /* ---- Tier 9 (81-90) · Legend ---- */
  lv("Legend Gate", { target: 419, time: 63, traffic: 1.53, speed: 1.30, coin: 0.23 }),
  lv("Blackout", { target: 424, time: 63, traffic: 1.53, speed: 1.31, coin: 0.23 }),
  lv("Red Line", { target: 428, time: 64, traffic: 1.54, speed: 1.31, coin: 0.22 }),
  lv("Last Bridge", { target: 433, time: 64, traffic: 1.55, speed: 1.31, coin: 0.22 }),
  lv("Nightmare Run", { target: 437, time: 64, traffic: 1.55, speed: 1.32, coin: 0.22 }),
  lv("Iron Rain", { target: 442, time: 65, traffic: 1.56, speed: 1.32, coin: 0.22 }),
  lv("Overdrive", { target: 446, time: 65, traffic: 1.57, speed: 1.32, coin: 0.21 }),
  lv("Final Push", { target: 451, time: 65, traffic: 1.57, speed: 1.33, coin: 0.21 }),
  lv("Ninety-Nine", { target: 455, time: 66, traffic: 1.58, speed: 1.33, coin: 0.21 }),
  lv("Legend Crown", { target: 460, time: 66, traffic: 1.59, speed: 1.34, coin: 0.20, note: "Tier 9: hanya untuk pengendara berpengalaman." }),

  /* ---- Tier 10 (91-100) · Apex ---- */
  lv("Apex", { target: 464, time: 67, traffic: 1.60, speed: 1.34, coin: 0.22 }),
  lv("Crown Fall", { target: 469, time: 67, traffic: 1.60, speed: 1.35, coin: 0.22 }),
  lv("Red Horizon", { target: 473, time: 68, traffic: 1.61, speed: 1.35, coin: 0.21 }),
  lv("No Retreat", { target: 478, time: 68, traffic: 1.62, speed: 1.35, coin: 0.21 }),
  lv("Death Road", { target: 482, time: 69, traffic: 1.62, speed: 1.36, coin: 0.28 }),
  lv("Storm King", { target: 487, time: 69, traffic: 1.63, speed: 1.36, coin: 0.21 }),
  lv("Overlord", { target: 491, time: 69, traffic: 1.64, speed: 1.36, coin: 0.20 }),
  lv("Nightmare", { target: 496, time: 70, traffic: 1.64, speed: 1.37, coin: 0.20 }),
  lv("Last Ride", { target: 500, time: 70, traffic: 1.65, speed: 1.38, coin: 0.20 }),
  lv("The Long Road", { target: 505, time: 72, traffic: 1.66, speed: 1.40, coin: 0.20, note: "Level 100: selesaikan untuk membuka endless 101+." }),
];

/* Reference-bot par per level (skor penuh sebelum waktu habis). Diisi dari
   simulasi deterministik lalu divalidasi ulang oleh _campaign.validateLevel. */
const LEVEL_PAR = [
  118, 124, 140, 176, 182, 158, 164, 170, 226, 212,
  228, 208, 194, 234, 240, 210, 216, 276, 222, 238,
  254, 234, 250, 270, 270, 316, 286, 312, 282, 268,
  284, 294, 380, 270, 340, 256, 316, 342, 362, 378,
  344, 334, 324, 420, 350, 330, 346, 376, 372, 338,
  354, 364, 390, 400, 390, 446, 436, 402, 422, 438,
  424, 444, 430, 400, 490, 426, 476, 462, 462, 478,
  514, 504, 500, 490, 540, 526, 536, 516, 552, 492,
  538, 478, 534, 584, 534, 500, 540, 600, 586, 506,
  552, 642, 528, 568, 604, 584, 564, 600, 630, 672,
];

LEVELS.forEach((level, i) => {
  level.id = i + 1;
  level.seed = levelSeed(level.id);
  level.par = LEVEL_PAR[i] || 0;
});

function endlessLevel(num) {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(Number(num) || 0));
  const k = n - CAMPAIGN_TOTAL;
  const tier = Math.floor((k - 1) / 10);
  const cycle = (k - 1) % 5;
  const traffic = Math.min(1.9, 1.62 + tier * 0.012 + cycle * 0.008);
  const speedMul = Math.min(1.6, 1.42 + tier * 0.006);
  const coinChance = Math.max(0.2, 0.26 - tier * 0.004);
  const timeLimitSec = Math.min(120, 76 + tier * 2);
  /* Estimasi par konservatif (bot rata-rata ~8.5 px/frame). Target endless
     sengaja jauh di bawah estimasi; par statis hanya dipakai untuk 1-100. */
  const estPar = Math.round(timeLimitSec * (6 + 8.5 * traffic * coinChance));
  const target = Math.round(Math.min(estPar * 0.68, 500 + (k - 1) * 4));
  return {
    id: n,
    name: `Endless ${k} · Tier ${tier + 1}`,
    endless: true,
    seed: levelSeed(n),
    traffic,
    speedMul,
    mods: { coinChance },
    timeLimitSec,
    target: { score: target },
    par: 0,
    note: "Misi endless dari generator deterministik: jalan terus datang.",
  };
}

function levelFor(num) {
  const n = Math.max(1, Math.floor(Number(num) || 1));
  return n <= CAMPAIGN_TOTAL ? LEVELS[n - 1] : endlessLevel(n);
}

/* =============================================================
   PROGRESS (versioned; old random progress is discarded)
============================================================= */
function defaultCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 1, bestScore: 0 };
}

function clearLegacyProgress() {
  try { for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
}

function loadCampaign() {
  clearLegacyProgress();
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
      return {
        schemaVersion: CAMPAIGN_SCHEMA,
        unlocked: clamp(Math.floor(raw.unlocked || 1), 1, 9999),
        bestLevel: clamp(Math.floor(raw.bestLevel || 1), 1, 9999),
        bestScore: Math.max(0, Math.floor(raw.bestScore || 0)),
      };
    }
  } catch (e) { /* corrupt or blocked -> fresh campaign */ }
  return defaultCampaign();
}

function saveCampaign(campaign) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: clamp(campaign.unlocked | 0, 1, 9999),
      bestLevel: clamp(campaign.bestLevel | 0, 1, 9999),
      bestScore: Math.max(0, campaign.bestScore | 0),
    }));
  } catch (e) { /* storage blocked */ }
}

/* =============================================================
   ROAD GENERATION (shared by gameplay and the Node validator)
============================================================= */
function runSpeed(level, score) {
  const base = BASE_SPEED * (level?.speedMul || 1);
  return Math.min(MAX_SPEED, base + score / 500);
}

function spawnIntervalMs(speed, level) {
  return 10000 / Math.max(0.5, speed * (level?.traffic || 1));
}

/*
   Corridor spawner: rintangan selalu ditempatkan di salah satu sisi garis
   aman yang bergeser pelan, jadi selalu ada celah; koin mengikuti garis itu.
   Deterministik lewat RNG level.
*/
function spawnEntity(run, level) {
  const r = run.rng;
  run.safeX = clamp(run.safeX + (r() * 2 - 1) * 62, PLAYER_MIN + 45, PLAYER_MAX - 45);
  if (r() < (level.mods?.coinChance ?? 0.3)) {
    run.coins.push({ x: clamp(run.safeX + (r() * 2 - 1) * 46, PLAYER_MIN, PLAYER_MAX), y: -50, r: 15 });
  } else {
    const side = r() < 0.5 ? -1 : 1;
    run.obstacles.push({
      x: clamp(run.safeX + side * (78 + r() * 32), PLAYER_MIN, PLAYER_MAX),
      y: -50, w: 40, h: 40,
    });
  }
}

const hitsObstacle = (x, o) =>
  x < o.x + o.w && x + PLAYER_W > o.x && PLAYER_Y < o.y + o.h && PLAYER_Y + PLAYER_H > o.y;

const touchesCoin = (x, c) =>
  x < c.x + c.r && x + PLAYER_W > c.x - c.r && PLAYER_Y < c.y + c.r && PLAYER_Y + PLAYER_H > c.y - c.r;

/* =============================================================
   REFERENCE BOT + SOLVABILITY VALIDATION
============================================================= */
function botTargetX(run) {
  const threat = run.obstacles
    .filter((o) => o.y + o.h > PLAYER_Y - 300 && o.y < PLAYER_Y + PLAYER_H + 60)
    .sort((a, b) => b.y - a.y)[0];
  const coin = run.coins
    .filter((c) => c.y > PLAYER_Y - 160 && c.y < PLAYER_Y + PLAYER_H)
    .sort((a, b) => b.y - a.y)[0];
  if (threat) {
    const leftEdge = threat.x - PLAYER_W;   // aman bila x <= leftEdge
    const rightEdge = threat.x + threat.w;  // aman bila x >= rightEdge
    if (run.x > leftEdge && run.x < rightEdge) {
      const leftRoom = leftEdge - PLAYER_MIN;
      const rightRoom = PLAYER_MAX - rightEdge;
      return leftRoom >= rightRoom ? leftEdge - 12 : rightEdge + 12;
    }
    /* Sudah aman: ambil koin yang tidak memaksa masuk zona rintangan. */
    if (coin) {
      if (run.x <= leftEdge && coin.x <= leftEdge - 5) return coin.x;
      if (run.x >= rightEdge && coin.x >= rightEdge + 5) return coin.x;
    }
    return run.x;
  }
  return coin ? coin.x : run.x;
}

/* Simulasi bot referensi pada aturan yang sama dengan game loop lokal.
   stopAtTarget=false dipakai untuk mengukur par (skor penuh sampai waktu habis). */
function simulateLevel(level, { stopAtTarget = true } = {}) {
  const run = {
    rng: mulberry32(level.seed), safeX: 480, x: 480,
    obstacles: [], coins: [], score: 0, speed: runSpeed(level, 0),
  };
  const target = level.target?.score || Infinity;
  let spawnAt = spawnIntervalMs(run.speed, level);
  let elapsed = 0;
  const limitMs = level.timeLimitSec * 1000;

  while (elapsed < limitMs) {
    elapsed += FRAME_MS;

    run.x = clamp(run.x + clamp(botTargetX(run) - run.x, -6, 6), PLAYER_MIN, PLAYER_MAX);

    if (elapsed >= spawnAt) {
      spawnEntity(run, level);
      spawnAt = elapsed + spawnIntervalMs(run.speed, level);
    }

    for (const o of run.obstacles) o.y += run.speed;
    for (const c of run.coins) c.y += run.speed;

    const crashed = run.obstacles.some((o) => hitsObstacle(run.x, o));
    run.obstacles = run.obstacles.filter((o) => o.y <= VIEW_H);
    run.coins = run.coins.filter((c) => {
      if (c.y > VIEW_H) return false;
      if (touchesCoin(run.x, c)) { run.score += 10; return false; }
      return true;
    });
    if (crashed) return { survived: false, score: run.score, timeMs: elapsed, targetReached: run.score >= target };

    run.score += 0.1;
    run.speed = runSpeed(level, run.score);
    if (stopAtTarget && run.score >= target) {
      return { survived: true, score: run.score, timeMs: elapsed, targetReached: true };
    }
  }
  return { survived: true, score: run.score, timeMs: elapsed, targetReached: run.score >= target };
}

function validateLevel(level) {
  const issues = [];
  const reach = simulateLevel(level, { stopAtTarget: true });
  const full = simulateLevel(level, { stopAtTarget: false });
  if (!reach.targetReached) {
    issues.push(`target ${level.target.score} tidak tercapai (bot ${Math.round(reach.score)}${reach.survived ? "" : " crash"})`);
  }
  if (!full.survived) issues.push(`reference bot crash di ${Math.round(full.score)}`);
  if (level.par > 0 && full.score < level.par - 2) {
    issues.push(`par ${level.par} di atas skor bot ${Math.round(full.score)}`);
  }
  if (level.par > 0 && level.target.score >= level.par) {
    issues.push(`target ${level.target.score} tidak di bawah par ${level.par}`);
  }
  return { issues, reach, full };
}

/* Exported for headless validation of the campaign data. */
export const _campaign = {
  LEVELS, LEVEL_PAR, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA,
  LEGACY_PROGRESS_KEYS, levelFor, endlessLevel, runSpeed, spawnIntervalMs,
  spawnEntity, simulateLevel, validateLevel, mulberry32, levelSeed,
};

/* =============================================================
   MOUNT
============================================================= */
export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;
  let state = null;
  const keys = {};

  /* Campaign only runs offline; online rooms keep the classic endless race. */
  let campaign = online ? null : loadCampaign();
  let levelNum = campaign ? campaign.unlocked : 1;
  let currentLevel = online ? null : levelFor(levelNum);
  let helpOpen = false;

  const campaignInfo = [
    { raw: '<span class="gui-chip"><span class="gui-chip-label">LEVEL</span> <b data-hud="lvlname">1</b></span>' },
    { raw: '<span class="gui-chip"><span class="gui-chip-label">TARGET</span> <b data-hud="target">0</b></span>' },
    { raw: '<span class="gui-chip"><span class="gui-chip-label">TIME</span> <b data-hud="time">0s</b></span>' },
    { raw: '<span class="gui-chip"><i class="gui-dot" data-status-dot></i><b data-hud="status">READY</b></span>' },
  ];

  /* Seluruh DOM statis dibuat kit. Game hanya mengirim data + logika. */
  const shell = createGameShell(root, {
    prefix: "motorcycle-simulator",
    category,
    hud: {
      hiddenChips: ["wave", "hp"],
      keys: { level: "level", score: "score", best: "best" },
      values: online
        ? { level: "Online", score: "0", best: "–" }
        : { level: `Lv ${levelNum}`, score: "0", best: String(campaign.bestScore) },
    },
    info: online
      ? [
          { key: "mode", label: "Mode", value: "Online room" },
          { key: "controls", label: "Kontrol", value: "Panah Kiri/Kanan atau A/D" },
        ]
      : campaignInfo,
    overlays: {
      result: {
        title: '<span data-res-title>Level clear</span>',
        body: '<p data-res-sub></p><div class="gui-stats">' +
          '<div class="gui-stat-box"><u>Level</u><b data-res-level>1</b></div>' +
          '<div class="gui-stat-box"><u>Score</u><b data-res-score>0</b></div>' +
          '<div class="gui-stat-box"><u>Target</u><b data-res-target>0</b></div>' +
          '<div class="gui-stat-box"><u>Best</u><b data-res-best>0</b></div></div>',
        footHTML: '<div class="gui-foot"><span class="gui-note" data-res-note></span>' +
          '<button class="gui-btn" type="button" data-act="retry">Retry</button>' +
          '<button class="gui-btn gui-primary" type="button" data-act="next" data-res-next>Next level</button></div>',
      },
      pause: {
        title: "Paused",
        primary: "Resume", primaryAction: "resume",
      },
      help: {
        title: "Cara Bermain",
        sections: online
          ? [
              {
                title: "Online room",
                items: [
                  "Mode online memakai aturan klasik tanpa campaign: bertahan selama mungkin.",
                  "Host menghitung dunia; pemain lain mengirim gerakan.",
                  "Hindari rintangan kotak oranye; ambil koin kuning (+10 skor).",
                ],
              },
              {
                title: "Kontrol",
                items: ["Panah Kiri/Kanan atau A/D untuk menggerakkan sepeda motor."],
              },
            ]
          : [
              {
                title: "Campaign",
                items: [
                  "Campaign berisi 100 level handcrafted, lalu endless dari level 101+.",
                  "Tiap level punya target skor dan batas waktu. Capai target sebelum waktu habis tanpa menabrak rintangan.",
                  "Menang membuka level berikutnya. Level 100 membuka endless 101+.",
                  "Progres tersimpan di perangkat ini (motorcycleSimulatorCampaignV1).",
                ],
              },
              {
                title: "Kontrol",
                items: [
                  "Panah Kiri/Kanan atau A/D untuk menggerakkan sepeda motor.",
                  "P = pause, R = restart, H = bantuan.",
                  "Hindari rintangan kotak oranye; ambil koin kuning (+10 skor).",
                  "Kecepatan naik seiring skor, dan tiap level punya traffic serta kecepatan awal sendiri.",
                ],
              },
            ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  /* ---------- refs ---------- */
  const $ = (sel) => root.querySelector(sel);
  const hud = {
    level: $('[data-hud="level"]'),
    score: $('[data-hud="score"]'),
    best: $('[data-hud="best"]'),
    lvlname: $('[data-hud="lvlname"]'),
    target: $('[data-hud="target"]'),
    time: $('[data-hud="time"]'),
    status: $('[data-hud="status"]'),
    statusDot: $("[data-status-dot]"),
  };
  const res = {
    title: $("[data-res-title]"),
    sub: $("[data-res-sub]"),
    level: $("[data-res-level]"),
    score: $("[data-res-score]"),
    target: $("[data-res-target]"),
    best: $("[data-res-best]"),
    next: $("[data-res-next]"),
    note: $("[data-res-note]"),
  };
  let lastHud = { score: "", time: "", status: "" };

  /* ---------- state ---------- */
  function newOnlineState() {
    return {
      playerX: 480, playerY: 450, speed: 5, score: 0,
      obstacles: [], coins: [], gameOver: false, lastSpawn: 0, lastTime: 0,
    };
  }

  function newLocalState(level) {
    return {
      playerX: 480, playerY: PLAYER_Y,
      speed: runSpeed(level, 0), score: 0,
      obstacles: [], coins: [], gameOver: false, lastSpawn: 0, lastTime: 0,
      levelId: level.id,
      target: level.target.score,
      timeLeft: level.timeLimitSec * 1000,
      safeX: 480,
      rng: mulberry32(level.seed),
      paused: false,
      cleared: false,
      failed: null,
      nextLevel: null,
    };
  }

  function updateHud(force = false) {
    if (!campaign || !state || !currentLevel) return;
    const score = String(Math.floor(state.score));
    const time = `${Math.max(0, Math.ceil(state.timeLeft / 1000))}s`;
    const status = state.gameOver
      ? (state.cleared ? "CLEAR" : state.failed === "time" ? "TIME UP" : "CRASH")
      : state.paused ? "PAUSED" : "RUNNING";
    if (!force && score === lastHud.score && time === lastHud.time && status === lastHud.status) return;
    lastHud = { score, time, status };
    if (hud.level) hud.level.textContent = `Lv ${levelNum}`;
    if (hud.score) hud.score.textContent = score;
    if (hud.best) hud.best.textContent = String(campaign.bestScore);
    if (hud.lvlname) hud.lvlname.textContent = `${levelNum} · ${currentLevel.name}`;
    if (hud.target) hud.target.textContent = String(state.target);
    if (hud.time) hud.time.textContent = time;
    if (hud.status) hud.status.textContent = status;
    if (hud.statusDot) hud.statusDot.style.background = status === "CRASH" || status === "TIME UP" ? "#ef4444" : status === "CLEAR" ? "#22c55e" : status === "PAUSED" ? "#f59e0b" : "#38bdf8";
  }

  function showResult(won, reason) {
    if (!res.title) return;
    res.title.textContent = won ? "Level clear!" : reason === "time" ? "Time up" : "Crashed";
    res.sub.textContent = won
      ? (levelNum >= CAMPAIGN_TOTAL
        ? "Level 100 selesai. Endless 101+ terbuka!"
        : `Level ${levelNum} selesai. Level ${levelNum + 1} terbuka.`)
      : reason === "time"
        ? `Waktu habis. Target ${state.target} skor.`
        : "Kamu menabrak rintangan. Coba lagi!";
    if (res.level) res.level.textContent = String(levelNum);
    if (res.score) res.score.textContent = String(Math.floor(state.score));
    if (res.target) res.target.textContent = String(state.target);
    if (res.best) res.best.textContent = String(campaign.bestScore);
    if (res.next) {
      res.next.hidden = !won;
      res.next.textContent = levelNum >= CAMPAIGN_TOTAL ? "Endless 101+" : "Next level";
    }
    if (res.note) res.note.textContent = won ? "" : "Hint: ikuti celah dan ambil koin saat aman.";
    shell.show("result");
  }

  function endRun(won, reason) {
    if (!state || state.gameOver) return;
    state.gameOver = true;
    state.cleared = won;
    state.failed = won ? null : reason;
    state.nextLevel = won ? levelNum + 1 : null;
    if (campaign) {
      campaign.bestScore = Math.max(campaign.bestScore, Math.floor(state.score));
      if (won) {
        /* Replay level lama tidak boleh menurunkan progres. */
        campaign.unlocked = Math.max(campaign.unlocked, levelNum + 1);
        campaign.bestLevel = Math.max(campaign.bestLevel, levelNum + 1);
      }
      saveCampaign(campaign);
    }
    updateHud(true);
    showResult(won, reason);
  }

  function startLevel(num) {
    levelNum = Math.max(1, Math.floor(Number(num) || 1));
    currentLevel = levelFor(levelNum);
    state = newLocalState(currentLevel);
    helpOpen = false;
    lastHud = { score: "", time: "", status: "" };
    shell.hide("result");
    shell.hide("pause");
    shell.hide("help");
    updateHud(true);
    render();
  }

  function togglePause(force) {
    if (online || !state || state.gameOver) return;
    state.paused = force !== undefined ? Boolean(force) : !state.paused;
    if (state.paused) shell.show("pause"); else shell.hide("pause");
    updateHud(true);
  }

  function openHelp() {
    helpOpen = true;
    shell.show("help");
  }

  function closeHelp() {
    helpOpen = false;
    shell.hide("help");
  }

  /* ---------- render ---------- */
  function render() {
    const canvas = root.querySelector("[data-board] canvas") || root.querySelector("canvas");
    if (!canvas || !state) return;
    const ctx = canvas.getContext("2d");

    /* Latar belakang (rumput / tepi jalan) */
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    /* Jalan aspal */
    ctx.fillStyle = "#475569";
    ctx.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, VIEW_H);

    /* Garis tengah jalan */
    ctx.strokeStyle = "#ffffff";
    ctx.setLineDash([20, 20]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(480, 0);
    ctx.lineTo(480, VIEW_H);
    ctx.stroke();
    ctx.setLineDash([]);

    /* Pemain (sepeda motor) */
    ctx.save();
    ctx.translate(state.playerX + 15, state.playerY + 25);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-10, -20, 20, 40);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-12, -22, 24, 8);
    ctx.fillRect(-12, 14, 24, 8);
    ctx.fillStyle = "#3b82f6";
    ctx.beginPath();
    ctx.arc(0, -5, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* Rintangan */
    state.obstacles.forEach((o) => {
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(o.x, o.y, o.w, o.h);
      ctx.fillStyle = "#b45309";
      ctx.fillRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
      ctx.fillStyle = "#f59e0b";
    });

    /* Koin */
    state.coins.forEach((c) => {
      ctx.fillStyle = "#eab308";
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a16207";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", c.x, c.y + 1);
      ctx.fillStyle = "#eab308";
    });

    /* Teks HUD di canvas */
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(`Skor: ${Math.floor(state.score)}`, 20, 40);
    ctx.fillText(`Kecepatan: ${state.speed.toFixed(1)}x`, 20, 70);

    if (campaign && currentLevel) {
      ctx.fillText(`Target: ${state.target}`, 20, 100);
      ctx.fillText(`Waktu: ${Math.max(0, Math.ceil(state.timeLeft / 1000))}s`, 20, 130);

      /* Progress bar target */
      const progress = clamp(state.score / Math.max(1, state.target), 0, 1);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(20, 148, 220, 10);
      ctx.fillStyle = progress >= 1 ? "#22c55e" : "#38bdf8";
      ctx.fillRect(20, 148, 220 * progress, 10);

      ctx.textAlign = "center";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(`LEVEL ${levelNum} · ${currentLevel.name}`, 480, 520);
      ctx.textAlign = "left";
    }

    /* Layar Game Over */
    if (state.gameOver) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.cleared ? "LEVEL CLEARED!" : "GAME OVER", 480, 250);
      ctx.font = "24px sans-serif";
      ctx.fillText(`Skor Akhir: ${Math.floor(state.score)}`, 480, 300);
      ctx.fillText(
        campaign
          ? (state.cleared ? "Lanjut lewat tombol di bawah" : "Klik kanvas atau Retry untuk main lagi")
          : "Klik di mana saja untuk main lagi",
        480, 350,
      );
      ctx.textAlign = "left";
    }
  }

  function publish() {
    render();
    /* Hanya host yang menulis state kanonik ke Firebase. */
    if (online && room?.isHost) {
      room.publishState(state).catch(console.warn);
    }
  }

  function applyAction(action, actor) {
    if (!action || typeof action.type !== "string") return;
    if (action.type === "restart") {
      if (online) {
        state = newOnlineState();
      } else {
        startLevel(levelNum);
        return;
      }
    } else if (action.type === "move" && state && !state.gameOver) {
      state.playerX = clamp(action.x, PLAYER_MIN, PLAYER_MAX);
    }
    publish();
  }

  function submitAction(action) {
    if (online && !room.isHost) {
      room.sendAction(action).catch(console.warn);
      return;
    }
    applyAction(action, playerIndex);
  }

  function handleClick(event) {
    const el = event.target instanceof Element ? event.target : null;
    if (!el) return;
    const uiBtn = el.closest("[data-ui-action]");
    const action = uiBtn?.dataset.uiAction;

    if (action === "exit" || el.closest("[data-exit]")) {
      onExit();
      return;
    }

    if (action === "help") { openHelp(); return; }
    if (action === "help-close") { closeHelp(); return; }

    if (!online) {
      if (action === "pause") { togglePause(); return; }
      if (action === "resume") { togglePause(false); return; }
      if (action === "restart") { startLevel(levelNum); return; }
      const dataAct = el.closest("[data-act]")?.dataset.act;
      if (dataAct === "next") { startLevel(levelNum + 1); return; }
      if (dataAct === "retry") { startLevel(levelNum); return; }
      if (el.closest("canvas") && state?.gameOver) { startLevel(levelNum); return; }
    }

    if (state?.gameOver) submitAction({ type: "restart" });
  }

  const handleKeyDown = (e) => {
    keys[e.key] = true;
    const key = String(e.key).toLowerCase();
    if (key === "h") { helpOpen ? closeHelp() : openHelp(); e.preventDefault(); return; }
    if (online) return;
    if (key === "p" || e.key === "Escape") { togglePause(); e.preventDefault(); }
    else if (key === "r") { startLevel(levelNum); e.preventDefault(); }
  };
  const handleKeyUp = (e) => { keys[e.key] = false; };

  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);
  root.addEventListener("click", handleClick);

  let animationFrameId;
  let clientLoopId;
  let lastPublish = 0;

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = newOnlineState();

      function gameLoop(timestamp) {
        if (!state.lastTime) state.lastTime = timestamp;
        state.lastTime = timestamp;

        if (!state.gameOver) {
          /* Logika AI jika mode room dijalankan sebagai AI */
          if (mode === "ai") {
            let targetX = state.playerX;
            const threat = state.obstacles.find((o) => o.y > state.playerY - 80 && o.y < state.playerY + 40 && Math.abs(o.x - state.playerX) < 40);
            if (threat) {
              targetX = threat.x > state.playerX ? state.playerX - 8 : state.playerX + 8;
            } else {
              const coin = state.coins.find((c) => c.y > state.playerY - 80 && c.y < state.playerY + 40 && Math.abs(c.x - state.playerX) < 60);
              if (coin) targetX = coin.x > state.playerX ? state.playerX + 6 : state.playerX - 6;
            }
            state.playerX = Math.max(290, Math.min(650, state.playerX + (targetX - state.playerX) * 0.2));
          }

          /* Spawn rintangan/koin */
          if (timestamp - state.lastSpawn > 10000 / state.speed) {
            state.lastSpawn = timestamp;
            const isCoin = Math.random() < 0.3;
            const x = 290 + Math.random() * 360;
            if (isCoin) state.coins.push({ x, y: -50, r: 15 });
            else state.obstacles.push({ x, y: -50, w: 40, h: 40 });
          }

          /* Gerakkan objek */
          state.obstacles.forEach((o) => o.y += state.speed);
          state.coins.forEach((c) => c.y += state.speed);

          /* Deteksi tabrakan rintangan */
          state.obstacles = state.obstacles.filter((o) => {
            if (o.y > 540) return false;
            if (state.playerX < o.x + o.w && state.playerX + 30 > o.x && state.playerY < o.y + o.h && state.playerY + 50 > o.y) {
              state.gameOver = true;
            }
            return true;
          });

          /* Deteksi pengambilan koin */
          state.coins = state.coins.filter((c) => {
            if (c.y > 540) return false;
            if (state.playerX < c.x + c.r && state.playerX + 30 > c.x - c.r && state.playerY < c.y + c.r && state.playerY + 50 > c.y - c.r) {
              state.score += 10;
              return false;
            }
            return true;
          });

          state.score += 0.1;
          state.speed = Math.min(15, 5 + state.score / 500);
        }

        render();
        /* Throttle publish state ke jaringan (sekitar 10fps) untuk menghemat bandwidth */
        if (timestamp - lastPublish > 100) {
          room.publishState(state).catch(console.warn);
          lastPublish = timestamp;
        }
        animationFrameId = requestAnimationFrame(gameLoop);
      }
      animationFrameId = requestAnimationFrame(gameLoop);
      room.onAction((action) => applyAction(action, 1));
    } else {
      /* Klien non-host hanya menerima state dan mengirim input */
      room.onState((nextState) => {
        state = nextState;
        render();
      });

      function clientLoop() {
        if (state && !state.gameOver) {
          let newX = state.playerX;
          if (keys["ArrowLeft"] || keys["a"] || keys["A"]) newX -= 6;
          if (keys["ArrowRight"] || keys["d"] || keys["D"]) newX += 6;
          newX = Math.max(290, Math.min(650, newX));
          if (newX !== state.playerX) {
            submitAction({ type: "move", x: newX });
          }
        }
        clientLoopId = requestAnimationFrame(clientLoop);
      }
      clientLoopId = requestAnimationFrame(clientLoop);
    }
  } else {
    /* Mode Lokal (Solo / AI): campaign 100 level + endless 101+. */
    startLevel(levelNum);

    function gameLoop(timestamp) {
      const dt = state.lastTime ? Math.min(50, timestamp - state.lastTime) : FRAME_MS;
      state.lastTime = timestamp;

      if (!state.gameOver && !state.paused && !helpOpen) {
        if (mode === "ai") {
          let targetX = state.playerX;
          const threat = state.obstacles.find((o) => o.y > state.playerY - 80 && o.y < state.playerY + 40 && Math.abs(o.x - state.playerX) < 40);
          if (threat) {
            targetX = threat.x > state.playerX ? state.playerX - 8 : state.playerX + 8;
          } else {
            const coin = state.coins.find((c) => c.y > state.playerY - 80 && c.y < state.playerY + 40 && Math.abs(c.x - state.playerX) < 60);
            if (coin) targetX = coin.x > state.playerX ? state.playerX + 6 : state.playerX - 6;
          }
          state.playerX = Math.max(290, Math.min(650, state.playerX + (targetX - state.playerX) * 0.2));
        } else {
          if (keys["ArrowLeft"] || keys["a"] || keys["A"]) state.playerX -= 6;
          if (keys["ArrowRight"] || keys["d"] || keys["D"]) state.playerX += 6;
          state.playerX = Math.max(290, Math.min(650, state.playerX));
        }

        if (timestamp - state.lastSpawn > spawnIntervalMs(state.speed, currentLevel)) {
          state.lastSpawn = timestamp;
          spawnEntity(state, currentLevel);
        }

        state.obstacles.forEach((o) => o.y += state.speed);
        state.coins.forEach((c) => c.y += state.speed);

        state.obstacles = state.obstacles.filter((o) => {
          if (o.y > VIEW_H) return false;
          if (hitsObstacle(state.playerX, o)) endRun(false, "crash");
          return true;
        });

        state.coins = state.coins.filter((c) => {
          if (c.y > VIEW_H) return false;
          if (touchesCoin(state.playerX, c)) {
            state.score += 10;
            return false;
          }
          return true;
        });

        if (!state.gameOver) {
          state.score += 0.1;
          state.speed = runSpeed(currentLevel, state.score);
          state.timeLeft -= dt;
          if (state.score >= state.target) endRun(true, "target");
          else if (state.timeLeft <= 0) endRun(false, "time");
        }
        updateHud();
      }

      render();
      animationFrameId = requestAnimationFrame(gameLoop);
    }
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  return {
    destroy() {
      cancelAnimationFrame(animationFrameId);
      cancelAnimationFrame(clientLoopId);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keyup", handleKeyUp);
      root.removeEventListener("click", handleClick);
    },
  };
}
