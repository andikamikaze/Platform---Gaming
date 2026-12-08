/*
 * Car Driving Simulator - arcade lane dodger.
 *
 * Campaign: 100 handcrafted levels live as static LEVELS data in this file;
 * level 101+ is served by a deterministic endless generator. The campaign runs
 * in solo mode and keeps the legacy "room" multiplayer flow untouched.
 */

import { createGameShell, ensureGameStyle, removeGameStyle } from "../JS/game-ui.js";

export const META = {
  id: "car-driving-simulator",     // harus sama dengan nama file (tanpa .js)
  name: "Car Driving Simulator",
  category: "arcade",              // id kategori, mis. arcade / sports / puzzle
  catLabel: "Arcade",              // label tampil di kartu
  desc: "Mengemudikan mobil, hindari rintangan, dan raih skor tertinggi!",
  bg: ["#1e293b", "#334155"],      // 2 warna hex kartu (opsional)
  bestKey: "carDrivingSimulatorBest", // localStorage key untuk skor terbaik
};

const GAME_CSS = `
.cdo-win{color:var(--gui-green,#22c55e)}
.cdo-lose{color:var(--gui-danger,#ef4444)}
[data-car-driving-simulator] canvas{max-width:100%;height:auto}
`;

/* =============================================================
   CAMPAIGN CORE - pure functions, testable without DOM
============================================================= */
const CAMPAIGN_TOTAL = 100;
const CAMPAIGN_KEY = "carDrivingSimCampaignV1";
const CAMPAIGN_SCHEMA = 1;
/* Progres pra-kampanye (skor acak/endless lama) dibuang sekali saat migrasi. */
const LEGACY_PROGRESS_KEYS = [
  "carDrivingSimulatorBest",
  "carDrivingSimulatorProgress",
  "carDrivingSimulatorLevel",
  "car-driving-simulator-best",
];
const MIN_SPAWN_MS = 380;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clampLevel = (v) => clamp(Math.floor(Number(v) || 1), 1, 9999);

const MOD_CODES = ["trucks", "rush", "narrow", "night", "weave", "fast"];
const MOD_LABELS = {
  trucks: "Truk",
  rush: "Arus cepat",
  narrow: "Jalan sempit",
  night: "Malam",
  weave: "Angin samping",
  fast: "Akselerasi",
};

/* RNG deterministik: level yang sama selalu memberi urutan rintangan sama. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedForLevel(n) {
  return (Math.imul(clampLevel(n), 2654435761) ^ 0x9e3779b9) >>> 0;
}

/* Satu level = misi terukur: capai target skor sebelum waktu habis.
   - target.score  : skor yang harus dikumpulkan (10 per mobil terlewati).
   - timeLimitSec  : batas waktu dalam detik.
   - traffic       : pengali interval spawn (<1 = lebih padat).
   - speedMul      : pengali kecepatan awal rintangan.
   - mods          : trucks(lebar) / rush(arus) / narrow(sempit) /
                     night(gelap) / weave(bergeser) / fast(akselerasi). */
const lv = (name, target, timeLimitSec, traffic, speedMul, mods = [], note = "") => ({
  name,
  target: { score: target },
  timeLimitSec,
  traffic,
  speedMul,
  mods: mods.slice(),
  note,
});

const LEVELS = [
  /* Tier 1 - 1-10 - Start Engine: mekanik dasar, lalu modifier pertama. */
  lv("Mulai Menyetir", 40, 40, 1.15, 0.80, [], "Gas pelan: hindari mobil biru dan jaga lajur."),
  lv("Ganti Lajur", 50, 40, 1.12, 0.82, [], "Latih pindah lajur kiri-kanan."),
  lv("Mobil Biru", 60, 40, 1.10, 0.84, [], "Rintangan biru datang dari depan."),
  lv("Sisi Kanan", 70, 41, 1.08, 0.86, [], "Biasakan bermain di sisi kanan jalan."),
  lv("Sisi Kiri", 80, 41, 1.06, 0.88, [], "Sekarang giliran sisi kiri."),
  lv("Celah Kecil", 90, 42, 1.04, 0.90, [], "Cari celah terkecil dengan tenang."),
  lv("Truk Pertama", 100, 42, 1.02, 0.92, ["trucks"], "Truk lebih lebar: beri ruang ekstra."),
  lv("Malam Pertama", 110, 43, 1.00, 0.94, ["night"], "Lampu jalan menyala, fokus ke rintangan."),
  lv("Jalan Menyempit", 120, 43, 0.98, 0.96, ["narrow"], "Batas jalan lebih sempit - jangan mentok tepi."),
  lv("Gerbang Kota", 130, 45, 0.96, 0.98, ["trucks"], "Gerbang level 10: truk dan arus kota."),

  /* Tier 2 - 11-20 - Kota Pertama: target naik, arus kota mulai padat. */
  lv("Arus Pagi", 140, 45, 0.96, 0.98, [], "Arus pagi mulai padat."),
  lv("Klakson", 150, 45, 0.94, 1.00, [], "Makin banyak mobil, makin cepat."),
  lv("Zebra Cross", 160, 46, 0.94, 1.00, [], "Seperti menyeberang: lihat dua arah."),
  lv("Bus Kota", 170, 46, 0.92, 1.02, ["trucks"], "Bus dan truk mengambil ruang lebih."),
  lv("Lampu Merah", 180, 46, 0.92, 1.02, ["rush"], "Arus cepat: jangan berhenti di tengah."),
  lv("Jalur Cepat", 190, 47, 0.90, 1.04, [], "Jalur cepat menuntut refleks."),
  lv("Malam Kota", 200, 47, 0.90, 1.04, ["night"], "Kota malam: rintangan tetap biru."),
  lv("Gang Sempit", 210, 48, 0.88, 1.06, ["narrow"], "Gang sempit: presisi lebih penting."),
  lv("Hujan Ringan", 220, 48, 0.88, 1.06, ["weave"], "Angin samping membuat rintangan bergeser."),
  lv("Kota Pertama", 240, 50, 0.86, 1.08, ["trucks", "rush"], "Tamat kota pertama: truk + arus cepat."),

  /* Tier 3 - 21-30 - Toll Road: kecepatan naik, kombinasi mulai muncul. */
  lv("Masuk Tol", 250, 50, 0.86, 1.08, [], "Masuk tol: kecepatan naik."),
  lv("Lajur Cepat", 260, 50, 0.84, 1.10, [], "Lajur cepat, jangan ragu."),
  lv("Truk Kontainer", 270, 51, 0.84, 1.10, ["trucks"], "Kontainer panjang: lewati dengan sabar."),
  lv("Tol Malam", 280, 51, 0.84, 1.10, ["night"], "Tol malam: garis jalan jadi patokan."),
  lv("Arus Deras", 290, 51, 0.82, 1.12, ["rush"], "Arus deras: ritme spawn makin cepat."),
  lv("Jembatan Panjang", 300, 52, 0.82, 1.12, [], "Jembatan panjang tanpa tepi aman."),
  lv("Sempit Lagi", 310, 52, 0.82, 1.12, ["narrow"], "Batas jalan menyempit di jembatan."),
  lv("Angin Samping", 320, 52, 0.82, 1.12, ["weave"], "Angin samping: rintangan bergeser pelan."),
  lv("Kecepatan Tinggi", 330, 53, 0.82, 1.14, ["fast"], "Akselerasi ekstra setelah tiap rintangan."),
  lv("Tol Pertama", 350, 54, 0.80, 1.14, ["rush", "fast"], "Tamat tol pertama: arus cepat + akselerasi."),

  /* Tier 4 - 31-40 - Mountain Pass: ruang menyempit, pandangan gelap. */
  lv("Lereng Awal", 360, 54, 0.82, 1.14, [], "Mulai menanjak: jaga kendali."),
  lv("Tikungan", 370, 54, 0.82, 1.14, [], "Tikungan buta, jangan panik."),
  lv("Truk Gunung", 380, 55, 0.82, 1.14, ["trucks"], "Truk gunung lebih lebar."),
  lv("Kabut", 390, 55, 0.82, 1.14, ["night"], "Kabut tipis: andalkan HUD dan garis jalan."),
  lv("Jalur Sempit", 400, 55, 0.80, 1.16, ["narrow"], "Jalur pegunungan sempit."),
  lv("Batu Jatuh", 410, 55, 0.80, 1.16, ["weave"], "Rintangan bergeser seperti batu jatuh."),
  lv("Turunan Curam", 420, 56, 0.80, 1.16, ["fast"], "Turunan membuat ritme makin cepat."),
  lv("Arus Gunung", 430, 56, 0.80, 1.16, ["rush"], "Arus pegunungan tidak pernah berhenti."),
  lv("Jembatan Gantung", 440, 56, 0.80, 1.16, ["narrow", "weave"], "Jembatan sempit dan bergoyang."),
  lv("Puncak Pertama", 450, 57, 0.78, 1.18, ["trucks", "rush"], "Puncak pertama: truk + arus cepat."),

  /* Tier 5 - 41-50 - Midpoint: kurva menengah, semua mekanik bercampur. */
  lv("Setengah Jalan", 460, 57, 0.80, 1.18, [], "Setengah perjalanan kampanye."),
  lv("Kota Kecil", 470, 57, 0.80, 1.18, [], "Kota kecil dengan ritme stabil."),
  lv("Pasar Malam", 480, 58, 0.80, 1.18, ["night"], "Pasar malam: ramai dan gelap."),
  lv("Truk Pasar", 490, 58, 0.80, 1.18, ["trucks"], "Truk pasar menghalangi lajur."),
  lv("Jalan Licin", 500, 58, 0.78, 1.20, ["weave"], "Licin: rintangan bergeser."),
  lv("Lampu Kuning", 510, 58, 0.78, 1.20, ["rush"], "Lampu kuning: percepat atau tunggu celah."),
  lv("Gang Pasar", 520, 59, 0.78, 1.20, ["narrow"], "Gang pasar sempit."),
  lv("Kejar Setoran", 530, 59, 0.78, 1.20, ["fast"], "Kejar setoran: akselerasi ekstra."),
  lv("Malam Panjang", 540, 59, 0.78, 1.20, ["night", "rush"], "Malam panjang dengan arus cepat."),
  lv("Setengah Abad", 550, 60, 0.76, 1.22, ["rush", "fast"], "Level 50: setengah abad kampanye."),

  /* Tier 6 - 51-60 - Rain Highway: tekanan naik, target makin tinggi. */
  lv("Hujan Deras", 560, 60, 0.78, 1.22, ["weave"], "Hujan deras: rintangan bergeser."),
  lv("Kilat", 570, 60, 0.78, 1.22, ["fast"], "Kilat: ritme makin cepat."),
  lv("Banjir Jalan", 580, 60, 0.78, 1.22, ["narrow"], "Banjir mempersempit jalan."),
  lv("Truk Air", 590, 61, 0.78, 1.22, ["trucks"], "Truk air berbadan lebar."),
  lv("Malam Hujan", 600, 61, 0.76, 1.24, ["night"], "Malam hujan: fokus ke garis jalan."),
  lv("Arus Banjir", 610, 61, 0.76, 1.24, ["rush"], "Arus banjir makin deras."),
  lv("Jalan Berlubang", 620, 61, 0.76, 1.24, ["weave", "fast"], "Lubang dan akselerasi sekaligus."),
  lv("Jembatan Basah", 630, 62, 0.76, 1.24, ["narrow", "weave"], "Jembatan basah: sempit dan bergeser."),
  lv("Badai Kecil", 640, 62, 0.76, 1.24, ["rush", "trucks"], "Badai kecil: truk di arus cepat."),
  lv("Enam Puluh", 650, 63, 0.74, 1.26, ["rush", "fast"], "Level 60: tekanan terus naik."),

  /* Tier 7 - 61-70 - Long Night: visibilitas gelap, kecepatan tinggi. */
  lv("Malam Kelam", 660, 63, 0.76, 1.26, ["night"], "Malam kelam tanpa lampu jalan."),
  lv("Lampu Sorot", 670, 63, 0.76, 1.26, ["night", "fast"], "Sorot lampu, kecepatan naik."),
  lv("Truk Malam", 680, 63, 0.76, 1.26, ["trucks"], "Truk malam lebih sering muncul."),
  lv("Tikungan Buta", 690, 64, 0.76, 1.26, ["narrow"], "Tikungan buta dan sempit."),
  lv("Arus Malam", 700, 64, 0.74, 1.28, ["rush"], "Arus malam tidak tidur."),
  lv("Kabut Tebal", 710, 64, 0.74, 1.28, ["night", "weave"], "Kabut tebal: rintangan bergeser samar."),
  lv("Jalan Sunyi", 720, 64, 0.74, 1.28, ["weave"], "Jalan sunyi tapi angin kencang."),
  lv("Kecepatan Malam", 730, 65, 0.74, 1.28, ["fast"], "Kecepatan malam terus meningkat."),
  lv("Jembatan Malam", 740, 65, 0.74, 1.28, ["narrow", "night"], "Jembatan malam yang sempit."),
  lv("Tujuh Puluh", 750, 66, 0.72, 1.30, ["rush", "fast"], "Level 70: tinggal tiga puluh."),

  /* Tier 8 - 71-80 - Desert Run: ruang lega tapi tempo tanpa ampun. */
  lv("Gurun Panas", 760, 66, 0.74, 1.30, [], "Gurun panas: jalan lurus panjang."),
  lv("Debu", 770, 66, 0.74, 1.30, ["weave"], "Debu membuat rintangan bergeser."),
  lv("Truk Gurun", 780, 66, 0.74, 1.30, ["trucks"], "Truk gurun lebih lebar."),
  lv("Mirage", 790, 67, 0.74, 1.30, ["night"], "Mirage: jalan tampak gelap."),
  lv("Jalan Panas", 800, 67, 0.72, 1.32, ["fast"], "Aspal panas, akselerasi cepat."),
  lv("Badai Debu", 810, 67, 0.72, 1.32, ["weave", "rush"], "Badai debu: bergeser dan cepat."),
  lv("Lereng Pasir", 820, 67, 0.72, 1.32, ["narrow"], "Lereng pasir menyempit."),
  lv("Kecepatan Gurun", 830, 68, 0.72, 1.32, ["rush"], "Kecepatan gurun penuh tekanan."),
  lv("Oasis", 840, 68, 0.72, 1.32, ["trucks", "night"], "Oasis: truk di bawah cahaya bulan."),
  lv("Delapan Puluh", 850, 69, 0.70, 1.34, ["rush", "fast"], "Level 80: dua puluh level terakhir."),

  /* Tier 9 - 81-90 - Storm Front: kombinasi modifier paling padat. */
  lv("Awan Hitam", 860, 69, 0.72, 1.34, ["night"], "Awan hitam menutup jalan."),
  lv("Hujan Badai", 870, 69, 0.72, 1.34, ["weave"], "Hujan badai: rintangan bergeser."),
  lv("Angin Kencang", 880, 69, 0.72, 1.34, ["fast"], "Angin kencang, ritme cepat."),
  lv("Jalan Sempit", 890, 70, 0.72, 1.34, ["narrow"], "Jalan sangat sempit."),
  lv("Arus Badai", 900, 70, 0.70, 1.36, ["rush"], "Arus badai tanpa henti."),
  lv("Truk Badai", 910, 70, 0.70, 1.36, ["trucks"], "Truk badai berjajar."),
  lv("Malam Badai", 920, 70, 0.70, 1.36, ["night", "weave"], "Malam badai: gelap dan bergeser."),
  lv("Kilat Cepat", 930, 71, 0.70, 1.36, ["fast", "rush"], "Kilat cepat: dua tekanan sekaligus."),
  lv("Gerbang Badai", 940, 71, 0.70, 1.36, ["narrow", "trucks"], "Gerbang badai: sempit dan lebar."),
  lv("Sembilan Puluh", 950, 72, 0.68, 1.38, ["rush", "fast"], "Level 90: sepuluh level terakhir."),

  /* Tier 10 - 91-100 - Legend Road: final kampanye, semua mekanik menyala. */
  lv("Legenda Awal", 960, 72, 0.70, 1.38, ["night"], "Legenda dimulai malam ini."),
  lv("Jalan Terakhir", 970, 72, 0.70, 1.38, ["weave", "trucks"], "Jalan terakhir: bergeser dan lebar."),
  lv("Kecepatan Akhir", 980, 72, 0.70, 1.38, ["fast"], "Kecepatan akhir tanpa kompromi."),
  lv("Malam Terakhir", 990, 73, 0.70, 1.38, ["night", "rush"], "Malam terakhir dengan arus cepat."),
  lv("Sempit Terakhir", 1000, 73, 0.68, 1.40, ["narrow"], "Sempit terakhir: presisi penuh."),
  lv("Truk Terakhir", 1010, 73, 0.68, 1.40, ["trucks", "fast"], "Truk terakhir: lebar dan cepat."),
  lv("Arus Terakhir", 1020, 74, 0.68, 1.40, ["rush", "weave"], "Arus terakhir: cepat dan bergeser."),
  lv("Badai Terakhir", 1030, 74, 0.68, 1.40, ["night", "rush", "trucks"], "Badai terakhir: tiga modifier."),
  lv("Sembilan Sembilan", 1040, 75, 0.68, 1.40, ["rush", "fast", "narrow"], "Hampir legenda: tiga modifier."),
  lv("Jalan Legenda", 1100, 78, 0.66, 1.42, ["rush", "fast", "trucks"], "Level 100: menang untuk membuka Endless 101."),
];
LEVELS.forEach((level, i) => { level.id = i + 1; });

/* Par referensi = skor pemain sempurna yang melewati setiap rintangan yang
   dihasilkan sampai batas waktu. Target handcrafted selalu di bawah 70% par,
   sehingga level pasti bisa diselesaikan dengan skill wajar. */
function referencePar(level) {
  const mods = level.mods || [];
  const rush = mods.includes("rush") ? 0.82 : 1;
  const growth = mods.includes("fast") ? 4 : 2;
  let speed = 300 * level.speedMul;
  let score = 0;
  let t = 600 / speed; // rintangan pertama butuh 600px untuk melewati layar
  let guard = 0;
  while (t <= level.timeLimitSec && guard++ < 5000) {
    score += 10;
    const interval = Math.max(MIN_SPAWN_MS, (1000 - score * 1.6) * level.traffic * rush) / 1000;
    t += interval;
    speed += growth;
  }
  return score;
}

/* 101+ tetap endless: tema berulang, tekanan naik perlahan dan dibatasi. */
const ENDLESS_THEMES = [
  { mods: ["rush"], traffic: 0.70, speedMul: 1.40 },
  { mods: ["trucks", "night"], traffic: 0.72, speedMul: 1.38 },
  { mods: ["weave", "rush"], traffic: 0.69, speedMul: 1.42 },
  { mods: ["narrow", "fast"], traffic: 0.71, speedMul: 1.44 },
  { mods: ["rush", "fast", "trucks"], traffic: 0.68, speedMul: 1.46 },
];
function genEndlessLevel(n) {
  const num = clampLevel(n);
  const k = num - CAMPAIGN_TOTAL;
  const tier = Math.floor((k - 1) / 10);
  const theme = ENDLESS_THEMES[(k - 1) % ENDLESS_THEMES.length];
  const level = {
    id: num,
    name: "Endless " + k + " - Tier " + (tier + 1),
    target: { score: 0 },
    /* Waktu tetap 66 detik: tekanan endless naik lewat kecepatan, traffic,
       dan modifier - bukan dengan memotong waktu sampai tidak adil. */
    timeLimitSec: 66,
    traffic: Math.max(0.62, theme.traffic - tier * 0.001),
    speedMul: Math.min(1.72, theme.speedMul + tier * 0.004),
    mods: theme.mods.slice(),
    note: "Endless generator - deterministik dari nomor level.",
    endless: true,
  };
  /* Jangan turun di bawah target level 100: transisi 100 -> 101 terasa naik. */
  level.target.score = Math.max(
    LEVELS[CAMPAIGN_TOTAL - 1].target.score,
    Math.floor((referencePar(level) * 0.66) / 10) * 10,
  );
  return level;
}

function levelDef(n) {
  const num = clampLevel(n);
  return num <= CAMPAIGN_TOTAL ? LEVELS[num - 1] : genEndlessLevel(num);
}
function levelLabel(n) {
  const num = clampLevel(n);
  return num <= CAMPAIGN_TOTAL ? "Lv " + num + "/" + CAMPAIGN_TOTAL : "Endless " + (num - CAMPAIGN_TOTAL);
}

/* Validasi data kampanye: dipakai cek Node, bukan beban runtime. */
function validateLevel(level) {
  const issues = [];
  const id = level.id;
  if (!level.name) issues.push(id + ":name");
  if (!level.target || !(level.target.score > 0) || level.target.score % 10 !== 0) issues.push(id + ":target");
  if (!(level.timeLimitSec >= 20 && level.timeLimitSec <= 180)) issues.push(id + ":time");
  if (!(level.traffic >= 0.55 && level.traffic <= 1.6)) issues.push(id + ":traffic");
  if (!(level.speedMul >= 0.6 && level.speedMul <= 2)) issues.push(id + ":speed");
  if (!Array.isArray(level.mods)) issues.push(id + ":mods");
  else for (const m of level.mods) if (!MOD_CODES.includes(m)) issues.push(id + ":mod:" + m);
  const par = referencePar(level);
  if (level.target.score > par * 0.7) issues.push(id + ":hard " + level.target.score + ">70% par " + par);
  return issues;
}
function validateLevels() {
  const issues = [];
  if (LEVELS.length !== CAMPAIGN_TOTAL) issues.push("count:" + LEVELS.length);
  const ids = new Set(), names = new Set();
  let prevTarget = 0;
  for (const level of LEVELS) {
    if (ids.has(level.id)) issues.push("dup-id:" + level.id);
    ids.add(level.id);
    if (names.has(level.name)) issues.push("dup-name:" + level.name);
    names.add(level.name);
    issues.push(...validateLevel(level));
    if (level.target.score < prevTarget) issues.push("order:" + level.id);
    prevTarget = level.target.score;
  }
  /* Sampel endless harus tetap fair dan deterministik. */
  for (let n = CAMPAIGN_TOTAL + 1; n <= CAMPAIGN_TOTAL + 300; n++) {
    const a = genEndlessLevel(n), b = genEndlessLevel(n);
    if (a.target.score !== b.target.score) issues.push("endless-nondet:" + n);
    issues.push(...validateLevel(a));
  }
  return issues;
}

/* ---------- progress storage (versioned) ---------- */
function freshCampaign() {
  return { schemaVersion: CAMPAIGN_SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}
/* Migrasi sekali: buang progres lama supaya tidak bocor ke kampanye baru. */
function clearLegacyProgress() {
  try {
    if (localStorage.getItem(CAMPAIGN_KEY)) return;
    for (const key of LEGACY_PROGRESS_KEYS) localStorage.removeItem(key);
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(freshCampaign()));
  } catch (_) { /* storage blocked */ }
}
function loadCampaign() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || "null");
    if (raw && raw.schemaVersion === CAMPAIGN_SCHEMA) {
      return {
        schemaVersion: CAMPAIGN_SCHEMA,
        unlocked: clampLevel(raw.unlocked),
        bestLevel: clamp(Math.floor(Number(raw.bestLevel) || 0), 0, 9999),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
        clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
      };
    }
  } catch (_) { /* corrupt save */ }
  return freshCampaign();
}
function saveCampaign(c) {
  try {
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: CAMPAIGN_SCHEMA,
      unlocked: clampLevel(c.unlocked),
      bestLevel: clamp(Math.floor(Number(c.bestLevel) || 0), 0, 9999),
      bestScore: Math.max(0, Math.floor(Number(c.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(c.clears) || 0)),
    }));
  } catch (_) { /* storage blocked */ }
}

export const _test = {
  LEVELS, CAMPAIGN_TOTAL, CAMPAIGN_KEY, CAMPAIGN_SCHEMA, MOD_CODES,
  levelDef, genEndlessLevel, levelLabel, referencePar,
  validateLevel, validateLevels, loadCampaign, saveCampaign, clearLegacyProgress,
  seedForLevel, mulberry32,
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

  let keys = { left: false, right: false };
  let rafId = null;
  let lastPublish = 0;
  let destroyed = false;

  /* ---------- campaign (solo) ----------
     Online tetap memakai alur room lama tanpa campaign. Key baru
     carDrivingSimCampaignV1 memastikan progres acak lama tidak bocor. */
  clearLegacyProgress();
  let campaign = online ? null : loadCampaign();
  let levelNum = campaign ? clampLevel(campaign.unlocked) : 1;
  let currentLevel = online ? null : levelDef(levelNum);
  let best = campaign ? campaign.bestScore : readBestKey();
  let spawnRng = currentLevel ? mulberry32(seedForLevel(currentLevel.id)) : null;
  let paused = false;
  let helpPaused = false;

  function readBestKey() {
    try { return parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0; } catch (_) { return 0; }
  }

  const ui = createGameShell(root, {
    prefix: "car-driving-simulator",
    category,
    hud: {
      hiddenChips: ["wave", "hp"],
      hiddenActions: ["cheats"],
      disabledActions: online ? ["pause", "restart"] : [],
      values: { level: online ? "Online" : levelLabel(levelNum), score: "0", best: String(best) },
    },
    info: [
      { raw: '<span class="gui-chip">Target <b data-info-target>-</b></span>' },
      { raw: '<span class="gui-chip">Waktu <b data-info-time>-</b></span>' },
      { raw: '<span class="gui-chip" data-info-level-name>Level 1</span>' },
    ],
    board: { type: "canvas", width: 960, height: 540 },
    controls: [
      { label: "Mulai", attrs: { "data-action": "start" } },
      { label: "\u25C0 Kiri", attrs: { "data-action": "left-down" } },
      { label: "Kanan \u25B6", attrs: { "data-action": "right-down" } },
    ],
    overlays: {
      end: {
        title: '<span data-end-title>Level selesai</span>',
        body: '<p data-end-line>-</p>',
        footHTML: '<div class="gui-foot"><span class="gui-note">R untuk ulangi level</span><div class="gui-actions">' +
          '<button class="gui-btn gui-primary" type="button" data-act="next" hidden>Lanjut</button>' +
          '<button class="gui-btn" type="button" data-act="retry">Ulangi Level</button>' +
          '<button class="gui-btn" type="button" data-exit>Keluar</button></div></div>',
      },
      pause: {
        title: "Jeda",
        body: "<p>Permainan dijeda. Waktu berhenti sampai kamu lanjut.</p>",
        footHTML: '<div class="gui-foot"><span class="gui-note">P untuk lanjut</span><div class="gui-actions">' +
          '<button class="gui-btn gui-primary" type="button" data-act="resume">Lanjut</button>' +
          '<button class="gui-btn" type="button" data-act="retry">Ulangi</button></div></div>',
      },
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        sections: [
          {
            title: "Kampanye",
            items: [
              "100 level handcrafted: tiap level punya target skor dan batas waktu.",
              "Capai target sebelum waktu habis untuk membuka level berikutnya.",
              "Level 101+ memakai generator endless yang makin menantang.",
              "Progres level tersimpan otomatis dan dilanjutkan saat game dibuka lagi.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "Panah Kiri/Kanan atau A/D untuk berpindah lajur.",
              "Spasi/Enter memulai. H panduan, P jeda, R ulangi level.",
              "Tombol \u25C0/\u25B6 di layar untuk perangkat sentuh.",
            ],
          },
          {
            title: "Aturan",
            items: [
              "Hindari mobil rintangan (biru) yang datang dari depan.",
              "Setiap rintangan yang terlewati memberi 10 skor.",
              "Kecepatan naik seiring skor. Truk lebih lebar, malam mengubah tampilan, jalan sempit mengurangi ruang, angin samping menggeser rintangan.",
              "Menabrak atau kehabisan waktu membuat level gagal - ulangi level atau lanjut jika target sudah tercapai.",
            ],
          },
        ],
        primary: "Mengerti",
        primaryAction: "help-close",
      },
    },
  });

  ensureGameStyle(META.id, GAME_CSS);

  /* ---------- cached HUD refs ---------- */
  const hudEls = {
    level: ui.value("level"),
    score: ui.value("score"),
    best: ui.value("best"),
    target: root.querySelector("[data-info-target]"),
    time: root.querySelector("[data-info-time]"),
    levelName: root.querySelector("[data-info-level-name]"),
  };
  const overlayEl = (name) => root.querySelector('[data-ov="' + name + '"]');
  const showOverlay = (name) => { const el = overlayEl(name); if (el) el.hidden = false; };
  const hideOverlay = (name) => { const el = overlayEl(name); if (el) el.hidden = true; };

  function syncHud() {
    const endless = levelNum > CAMPAIGN_TOTAL;
    if (hudEls.level) hudEls.level.textContent = online ? "Online" : levelLabel(levelNum);
    if (hudEls.score) hudEls.score.textContent = String(state ? state.score : 0);
    if (hudEls.best) hudEls.best.textContent = String(best);
    if (hudEls.target) hudEls.target.textContent = online || !currentLevel ? "-" : String(currentLevel.target.score);
    if (hudEls.time) hudEls.time.textContent = online || !state || !state.timeLeftMs ? "-" : String(Math.ceil(state.timeLeftMs / 1000));
    if (hudEls.levelName) {
      hudEls.levelName.textContent = online
        ? "Duel Online"
        : endless
          ? "Endless " + (levelNum - CAMPAIGN_TOTAL)
          : currentLevel.name;
    }
  }

  function updateBestScore(score) {
    const currentBest = readBestKey();
    if (score > currentBest) {
      try { localStorage.setItem(META.bestKey, score.toString()); } catch (_) { /* storage blocked */ }
    }
  }

  /* ---------- rules helpers ---------- */
  function roadBounds() {
    if (currentLevel && currentLevel.mods.includes("narrow")) return { min: 180, max: 780 };
    return { min: 60, max: 900 };
  }
  function spawnIntervalMs(score) {
    if (!currentLevel) return Math.max(400, 1000 - score * 2); // perilaku online lama
    const rush = currentLevel.mods.includes("rush") ? 0.82 : 1;
    return Math.max(MIN_SPAWN_MS, (1000 - score * 1.6) * currentLevel.traffic * rush);
  }
  function currentGrowth() {
    return currentLevel && currentLevel.mods.includes("fast") ? 4 : 2;
  }

  /* ---------- canvas render ---------- */
  function render() {
    if (!state) return;
    const canvas = root.querySelector("canvas[data-canvas]");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const night = Boolean(currentLevel && currentLevel.mods.includes("night"));
    const road = roadBounds();

    ctx.fillStyle = night ? "#0b1220" : "#334155";
    ctx.fillRect(0, 0, 960, 540);

    ctx.fillStyle = night ? "#1e293b" : "#475569";
    ctx.fillRect(40, 0, 880, 540);

    ctx.strokeStyle = night ? "#475569" : "#64748b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 0); ctx.lineTo(40, 540);
    ctx.moveTo(920, 0); ctx.lineTo(920, 540);
    ctx.stroke();

    if (road.min > 60) {
      ctx.strokeStyle = "#f59e0b";
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(road.min - 20, 0); ctx.lineTo(road.min - 20, 540);
      ctx.moveTo(road.max + 20, 0); ctx.lineTo(road.max + 20, 540);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = night ? "#64748b" : "#ffffff";
    ctx.setLineDash([20, 20]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(333, 0); ctx.lineTo(333, 540);
    ctx.moveTo(626, 0); ctx.lineTo(626, 540);
    ctx.stroke();
    ctx.setLineDash([]);

    /* player car (red) */
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(state.carX - 20, state.carY, 40, 60);
    ctx.fillStyle = "#93c5fd";
    ctx.fillRect(state.carX - 16, state.carY + 12, 32, 14);
    ctx.fillRect(state.carX - 16, state.carY + 38, 32, 10);
    ctx.fillStyle = "#fde047";
    ctx.fillRect(state.carX - 18, state.carY + 2, 8, 6);
    ctx.fillRect(state.carX + 10, state.carY + 2, 8, 6);
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(state.carX - 18, state.carY + 54, 8, 4);
    ctx.fillRect(state.carX + 10, state.carY + 54, 8, 4);

    /* obstacles (blue) */
    for (const obs of state.obstacles) {
      ctx.fillStyle = "#3b82f6";
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.fillStyle = "#93c5fd";
      ctx.fillRect(obs.x + 5, obs.y + obs.h - 25, obs.w - 10, 12);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(obs.x + 4, obs.y + obs.h - 6, 8, 4);
      ctx.fillRect(obs.x + obs.w - 12, obs.y + obs.h - 6, 8, 4);
    }

    /* timer bar (solo campaign) */
    if (!online && state.isPlaying && !state.levelOver && currentLevel) {
      const pct = clamp(state.timeLeftMs / (currentLevel.timeLimitSec * 1000), 0, 1);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(40, 0, 880, 8);
      ctx.fillStyle = pct < 0.25 ? "#ef4444" : "#22c55e";
      ctx.fillRect(40, 0, 880 * pct, 8);
    }

    if (state.isGameOver && online) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GAME OVER", 480, 250);
      ctx.font = "24px sans-serif";
      ctx.fillText("Skor Akhir: " + state.score, 480, 300);
      ctx.fillText('Klik "Mulai" untuk main lagi', 480, 350);
      ctx.textAlign = "start";
    } else if (!state.isPlaying && !state.levelOver) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      if (online) {
        ctx.font = "bold 36px sans-serif";
        ctx.fillText("Car Driving Simulator", 480, 250);
        ctx.font = "20px sans-serif";
        ctx.fillText('Klik "Mulai" untuk bermain', 480, 300);
      } else {
        ctx.font = "bold 34px sans-serif";
        ctx.fillText(levelNum > CAMPAIGN_TOTAL ? "Endless " + (levelNum - CAMPAIGN_TOTAL) : "Level " + levelNum + " / " + CAMPAIGN_TOTAL, 480, 210);
        ctx.font = "bold 24px sans-serif";
        ctx.fillText(currentLevel.name, 480, 258);
        ctx.font = "20px sans-serif";
        ctx.fillText("Target " + currentLevel.target.score + " skor - " + currentLevel.timeLimitSec + " detik", 480, 305);
        const mods = currentLevel.mods.map((m) => MOD_LABELS[m] || m).join(" + ");
        if (mods) ctx.fillText(mods, 480, 340);
        ctx.fillText('Klik "Mulai" untuk bermain', 480, 390);
      }
      ctx.textAlign = "start";
    }

    syncHud();
  }

  function publish() {
    render();
    /* Only the host writes canonical state to Firebase (throttled). */
    if (online && room.isHost) {
      const now = performance.now();
      if (now - lastPublish > 100) {
        lastPublish = now;
        room.publishState(state).catch(console.warn);
      }
    }
  }

  /* ---------- level flow ---------- */
  function cancelLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function startLevel(n) {
    if (online || !state) return;
    levelNum = clampLevel(n);
    currentLevel = levelDef(levelNum);
    spawnRng = mulberry32(seedForLevel(currentLevel.id));
    paused = false;
    helpPaused = false;
    hideOverlay("end");
    hideOverlay("pause");
    hideOverlay("help");
    state.isPlaying = true;
    state.isGameOver = false;
    state.levelOver = false;
    state.levelWon = false;
    state.score = 0;
    state.speed = 300 * currentLevel.speedMul;
    state.obstacles = [];
    state.carX = 480;
    state.spawnTimer = 0;
    state.levelNum = levelNum;
    state.targetScore = currentLevel.target.score;
    state.timeLeftMs = currentLevel.timeLimitSec * 1000;
    state.lastTime = 0;
    keys.left = false;
    keys.right = false;
    syncHud();
    if (!rafId) rafId = requestAnimationFrame(loop);
    publish();
  }

  function finishLevel(won, reason) {
    if (online || !state || state.levelOver) return;
    state.levelOver = true;
    state.levelWon = won;
    state.isPlaying = false;
    state.isGameOver = !won;
    if (won) {
      campaign.unlocked = Math.max(campaign.unlocked || 1, Math.min(9999, levelNum + 1));
      campaign.bestLevel = Math.max(campaign.bestLevel || 0, Math.min(9999, levelNum));
      campaign.clears = (campaign.clears || 0) + 1;
    }
    campaign.bestScore = Math.max(campaign.bestScore || 0, state.score);
    saveCampaign(campaign);
    best = campaign.bestScore;
    updateBestScore(state.score);
    showEndOverlay(won, reason);
    syncHud();
    render();
  }

  function showEndOverlay(won, reason) {
    const endEl = overlayEl("end");
    if (!endEl) return;
    const endless = levelNum > CAMPAIGN_TOTAL;
    const title = endEl.querySelector("[data-end-title]");
    const line = endEl.querySelector("[data-end-line]");
    const nextBtn = endEl.querySelector('[data-act="next"]');
    const retryBtn = endEl.querySelector('[data-act="retry"]');
    if (title) {
      title.textContent = won
        ? endless
          ? "Endless " + (levelNum - CAMPAIGN_TOTAL) + " selesai!"
          : levelNum === CAMPAIGN_TOTAL ? "Level 100 selesai!" : "Level " + levelNum + " selesai!"
        : endless ? "Endless " + (levelNum - CAMPAIGN_TOTAL) + " gagal" : "Level " + levelNum + " gagal";
      title.className = won ? "cdo-win" : "cdo-lose";
    }
    if (line) {
      const left = Math.max(0, Math.ceil(state.timeLeftMs / 1000));
      const reasonText = reason === "time" ? "waktu habis" : reason === "target" ? "target tercapai" : "mobil menabrak";
      line.textContent = "Skor " + state.score + " / target " + state.targetScore + " - " +
        reasonText + " - sisa " + left + "s - terbaik " + best;
    }
    if (nextBtn) {
      nextBtn.hidden = !won;
      nextBtn.textContent = endless
        ? "Endless Berikutnya"
        : levelNum === CAMPAIGN_TOTAL ? "Mulai Endless 101" : "Lanjut Level " + (levelNum + 1);
    }
    if (retryBtn) {
      retryBtn.classList.toggle("gui-primary", !won);
      retryBtn.textContent = "Ulangi Level";
    }
    showOverlay("end");
  }

  function setPaused(next) {
    if (online || !state || !state.isPlaying || state.levelOver || helpPaused) return;
    if (next === paused) return;
    paused = next;
    if (paused) {
      cancelLoop();
      showOverlay("pause");
    } else {
      hideOverlay("pause");
      state.lastTime = 0;
      if (!rafId) rafId = requestAnimationFrame(loop);
    }
  }

  function openHelp() {
    if (!online && state && state.isPlaying && !state.levelOver && !paused && !helpPaused) {
      helpPaused = true;
      cancelLoop();
    }
    showOverlay("help");
  }
  function closeHelp() {
    hideOverlay("help");
    if (helpPaused) {
      helpPaused = false;
      if (state) state.lastTime = 0;
      if (!rafId) rafId = requestAnimationFrame(loop);
    }
  }
  function restartLevel() {
    if (online) return;
    startLevel(levelNum);
  }

  /* ---------- actions ---------- */
  function applyAction(action, actor) {
    if (action.type === "start") {
      if (online) {
        /* Alur online lama dipertahankan apa adanya. */
        state.isPlaying = true;
        state.isGameOver = false;
        state.score = 0;
        state.speed = 300;
        state.obstacles = [];
        state.carX = 480;
        state.spawnTimer = 0;
        state.lastTime = performance.now();
        if (!rafId) rafId = requestAnimationFrame(loop);
      } else {
        startLevel(levelNum);
      }
    } else if (action.type === "move") {
      if (action.dir === "left") keys.left = action.pressed;
      if (action.dir === "right") keys.right = action.pressed;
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

  /* ---------- input ---------- */
  function handlePointerDown(event) {
    if (event.target.closest("[data-exit]")) return;
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const actionType = btn.dataset.action;
    if (actionType === "start") submitAction({ type: "start" });
    else if (actionType === "left-down") submitAction({ type: "move", dir: "left", pressed: true });
    else if (actionType === "right-down") submitAction({ type: "move", dir: "right", pressed: true });
  }
  function handlePointerUp(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const actionType = btn.dataset.action;
    if (actionType === "left-down") submitAction({ type: "move", dir: "left", pressed: false });
    else if (actionType === "right-down") submitAction({ type: "move", dir: "right", pressed: false });
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keys.left = true;
      submitAction({ type: "move", dir: "left", pressed: true });
      e.preventDefault();
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keys.right = true;
      submitAction({ type: "move", dir: "right", pressed: true });
      e.preventDefault();
    }
    if (e.key === " " || e.key === "Enter") {
      if (!e.repeat) {
        if (state && (!state.isPlaying || state.levelOver)) submitAction({ type: "start" });
        else if (paused) setPaused(false);
      }
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.key === "h" || e.key === "H") openHelp();
      if (e.key === "p" || e.key === "P") setPaused(!paused);
      if (e.key === "r" || e.key === "R") restartLevel();
      if (e.key === "Escape") {
        if (overlayEl("help") && !overlayEl("help").hidden) closeHelp();
        else if (paused) setPaused(false);
      }
    }
  }
  function handleKeyUp(e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keys.left = false;
      submitAction({ type: "move", dir: "left", pressed: false });
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keys.right = false;
      submitAction({ type: "move", dir: "right", pressed: false });
    }
  }

  function handleClick(event) {
    if (event.target.closest("[data-exit]")) { onExit(); return; }
    const actEl = event.target.closest("[data-act]");
    if (actEl) {
      const act = actEl.dataset.act;
      if (act === "retry") restartLevel();
      else if (act === "next") startLevel(levelNum + 1);
      else if (act === "resume") setPaused(false);
      return;
    }
    const uiBtn = event.target.closest("[data-ui-action]");
    if (!uiBtn) return;
    const action = uiBtn.dataset.uiAction;
    if (action === "help") openHelp();
    else if (action === "help-close") closeHelp();
    else if (action === "pause") setPaused(!paused);
    else if (action === "restart") restartLevel();
    else if (action === "exit") onExit();
  }

  root.addEventListener("click", handleClick);
  root.addEventListener("pointerdown", handlePointerDown);
  root.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  /* ---------- game loop ---------- */
  function spawnObstacle() {
    if (online) {
      /* Spawn online lama persis seperti sebelumnya. */
      state.obstacles.push({ x: 60 + Math.random() * 840, y: -60, w: 40, h: 60 });
      return;
    }
    const rand = spawnRng || Math.random;
    const road = roadBounds();
    const truck = currentLevel.mods.includes("trucks") && rand() < 0.35;
    const w = truck ? 60 : 40;
    const h = truck ? 84 : 60;
    let x = road.min + rand() * Math.max(1, road.max - road.min - w);
    /* Jaga lorong aman: rintangan baru tidak menutup sisi yang sama dengan
       rintangan yang masih dekat atas layar. */
    const near = state.obstacles.filter((o) => o.y < 180);
    if (near.length) {
      const blocker = near[near.length - 1];
      const bx = blocker.x + blocker.w / 2;
      const lo = bx < 480 ? 480 : road.min;
      const hi = bx < 480 ? road.max - w : 480 - w;
      if (hi > lo) x = lo + rand() * (hi - lo);
    }
    const weave = currentLevel.mods.includes("weave") && rand() < 0.5;
    state.obstacles.push({
      x, y: -h, w, h,
      vx: weave ? (rand() < 0.5 ? -1 : 1) * (18 + rand() * 28) : 0,
    });
  }

  function loop(timestamp) {
    rafId = null;
    if (!state || destroyed) return;
    if (!state.lastTime) state.lastTime = timestamp;
    const dt = Math.min(timestamp - state.lastTime, 50); // clamp saat tab tidak aktif
    state.lastTime = timestamp;

    if (state.isPlaying && !state.isGameOver) {
      const dtSec = dt / 1000;
      const moveSpeed = 500 * dtSec;
      if (keys.left) state.carX -= moveSpeed;
      if (keys.right) state.carX += moveSpeed;
      const road = roadBounds();
      state.carX = clamp(state.carX, road.min, road.max);

      if (!online) state.timeLeftMs = Math.max(0, state.timeLeftMs - dt);

      state.spawnTimer = (state.spawnTimer || 0) + dt;
      if (state.spawnTimer > spawnIntervalMs(state.score)) {
        state.spawnTimer = 0;
        spawnObstacle();
      }

      const moveObs = state.speed * dtSec;
      let passed = 0;
      let crashed = false;
      state.obstacles = state.obstacles.filter((obs) => {
        obs.y += moveObs;
        if (obs.vx) {
          obs.x += obs.vx * dtSec;
          if (obs.x < road.min) { obs.x = road.min; obs.vx = -obs.vx; }
          if (obs.x + obs.w > road.max) { obs.x = road.max - obs.w; obs.vx = -obs.vx; }
        }
        const carLeft = state.carX - 20;
        const carRight = state.carX + 20;
        const carTop = state.carY;
        const carBottom = state.carY + 60;
        if (carLeft < obs.x + obs.w && carRight > obs.x && carTop < obs.y + obs.h && carBottom > obs.y) {
          crashed = true;
          return false;
        }
        if (obs.y > 540) { passed++; return false; }
        return true;
      });

      if (crashed) {
        if (online) {
          state.isGameOver = true;
          state.isPlaying = false;
          updateBestScore(state.score);
          best = readBestKey();
        } else {
          finishLevel(false, "crash");
        }
      } else if (passed > 0) {
        state.score += passed * 10;
        state.speed += passed * currentGrowth();
        if (!online && state.score >= state.targetScore) finishLevel(true, "target");
      }
      if (!online && !state.levelOver && state.timeLeftMs <= 0) finishLevel(false, "time");
    }

    publish();
    if (state.isPlaying && !state.isGameOver && !paused) rafId = requestAnimationFrame(loop);
  }

  /* ---------- initial state ---------- */
  function newState() {
    return {
      carX: 480,
      carY: 450,
      obstacles: [],
      score: 0,
      speed: 300,
      isPlaying: false,
      isGameOver: false,
      lastTime: 0,
      spawnTimer: 0,
      levelNum: 0,
      targetScore: 0,
      timeLeftMs: 0,
      levelOver: false,
      levelWon: false,
    };
  }

  if (online) {
    room.onRoom((nextRoom) => { roomData = nextRoom; render(); });
    if (room.isHost) {
      state = newState();
      publish();
      room.onAction((action) => applyAction(action, 1));
    } else {
      state = newState();
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    state = newState();
    syncHud();
    render();
  }

  return {
    destroy() {
      destroyed = true;
      root.removeEventListener("click", handleClick);
      root.removeEventListener("pointerdown", handlePointerDown);
      root.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      cancelLoop();
      removeGameStyle(META.id);
    },
  };
}
