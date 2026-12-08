/*
 * Train Simulator - hentikan kereta tepat di stasiun dan capai target uang.
 *
 * Campaign: 100 level handcrafted (LEVELS) lalu generator endless 101+.
 * Semua data level disimpan di file ini (tidak ada file data terpisah).
 */

import { createGameShell } from "../JS/game-ui.js";

export const META = {
  id: "train-simulator",
  name: "Train Simulator",
  category: "simulation",
  catLabel: "Simulation",
  desc: "Kendalikan kereta api, atur kecepatan, dan berhenti tepat di stasiun!",
  bg: ["#1e3a8a", "#3b82f6"],
  bestKey: "trainSimulatorBest",
};

/* ===================== campaign: 100 handcrafted + endless 101+ ===================== */
const CAMPAIGN_SCHEMA = 1;
const CAMPAIGN_KEY = "trainSimulatorCampaignV1";
const MAX_PREDEFINED = 100;
// Kunci prototipe lama dibersihkan supaya progres acak lama tidak bocor ke campaign.
const LEGACY_KEYS = ["trainSimulatorCampaign", "trainSimulatorLevel", "trainSimulatorProgress", "trainSimulatorMoney", "trainSimulatorBest"];

const BASE_FRICTION = 1.5; // km/h per detik
const GAS_STEP = 5;
const BRAKE_STEP = 10;
const DEFAULT_MAX_SPEED = 120;
const DECISION_CADENCE = 0.2; // detik per aksi referensi bot

const ECONOMY = Object.freeze({
  fareBase: 240,
  farePerM: 0.14,
  accuracyMax: 320,
  punctualPerSec: 1.5,
  costPerSec: 1.6,
  costPerM: 0.02,
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function fmtRp(value) {
  const n = Math.round(Number(value) || 0);
  return (n < 0 ? "-Rp" : "Rp") + Math.abs(n).toLocaleString("id-ID");
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Profil cuaca deterministik dari eventBias (-1..1). */
function eventProfile(bias) {
  const b = clamp(Number(bias) || 0, -1, 1);
  if (b >= 0.62) return { key: "storm", label: "Badai", frictionMul: 1.28, brakeMul: 0.8, bonusMul: 0.9 };
  if (b >= 0.3) return { key: "rain", label: "Hujan", frictionMul: 1.16, brakeMul: 0.88, bonusMul: 0.96 };
  if (b >= 0.1) return { key: "fog", label: "Kabut", frictionMul: 1.04, brakeMul: 0.94, bonusMul: 0.98 };
  if (b > -0.1) return { key: "clear", label: "Cerah", frictionMul: 1, brakeMul: 1, bonusMul: 1 };
  if (b > -0.3) return { key: "breeze", label: "Angin Punggung", frictionMul: 0.92, brakeMul: 1, bonusMul: 1.02 };
  if (b > -0.62) return { key: "tailwind", label: "Angin Kencang", frictionMul: 0.84, brakeMul: 1.02, bonusMul: 1.04 };
  return { key: "night", label: "Malam", frictionMul: 1.06, brakeMul: 0.96, bonusMul: 1.06 };
}

/** Jarak yang dibutuhkan untuk berhenti bila rem ditekan tiap DECISION_CADENCE. */
function brakeDistance(speed, ev, cadence = DECISION_CADENCE) {
  let v = Math.max(0, speed);
  let d = 0;
  let guard = 0;
  while (v > 0 && guard++ < 300) {
    v = Math.max(0, v - BRAKE_STEP * ev.brakeMul);
    v = Math.max(0, v - BASE_FRICTION * ev.frictionMul * cadence);
    d += (v / 3.6) * cadence;
  }
  return d;
}

/**
 * Bot referensi untuk validasi solvability: menjelajah sesuai aggression,
 * lalu menekan rem saat sisa jarak cukup. Error berhenti membesar saat skill rendah.
 */
function simulateBot(level) {
  const ev = eventProfile(level.modifiers?.eventBias || 0);
  const ai = level.ai || { skill: 0.7, aggression: 0.5 };
  const maxSpeed = level.maxSpeed || DEFAULT_MAX_SPEED;
  const cruise = Math.max(20, maxSpeed * (0.5 + 0.4 * ai.aggression));
  const tol = level.platformHalfWidth || 50;
  const aim = (1 - ai.skill) * tol * 0.55;
  const dt = 1 / 60;
  let speed = 0;
  let dist = 0;
  let t = 0;
  let cool = 0;
  while (t < 1200) {
    if (cool <= 0) {
      const remaining = level.distance - dist;
      const stopD = brakeDistance(speed, ev);
      if (remaining <= stopD + aim) speed = Math.max(0, speed - BRAKE_STEP * ev.brakeMul);
      else if (speed < cruise) speed = Math.min(maxSpeed, speed + GAS_STEP);
      cool = DECISION_CADENCE;
    }
    if (speed > 0) speed = Math.max(0, speed - BASE_FRICTION * ev.frictionMul * dt);
    dist += (speed / 3.6) * dt;
    t += dt;
    cool -= dt;
    if (speed <= 0 && Math.abs(level.distance - dist) <= tol) break;
    if (speed <= 0 && level.distance - dist > tol) speed = 1; // berhenti terlalu awal: jalan lagi
    if (dist > level.distance + 600) break;
  }
  return { timeSec: t, errorM: dist - level.distance };
}

/** Pendapatan satu perjalanan: tarif + bonus ketepatan + bonus waktu - biaya operasional. */
function computeEarnings(level, errorM, timeSec) {
  const ev = eventProfile(level.modifiers?.eventBias || 0);
  const tol = Math.max(10, level.platformHalfWidth || 50);
  const incomeMul = level.modifiers?.incomeMul || 1;
  const accuracy = Math.max(0, 1 - Math.abs(errorM) / tol);
  const fare = Math.round((ECONOMY.fareBase + level.distance * ECONOMY.farePerM) * incomeMul * ev.bonusMul);
  const accBonus = Math.round(ECONOMY.accuracyMax * accuracy * incomeMul);
  const punctual = Math.max(0, Math.round(((level.timeLimitSec || 0) - timeSec) * ECONOMY.punctualPerSec * incomeMul));
  const cost = operatingCost(timeSec, level.distance, level);
  return { fare, accBonus, punctual, cost, money: Math.round((level.startMoney || 0) + fare + accBonus + punctual - cost) };
}

function operatingCost(timeSec, distance, level) {
  const costMul = level.modifiers?.costMul || 1;
  return Math.round((timeSec * ECONOMY.costPerSec + distance * ECONOMY.costPerM) * costMul);
}

function precisionScore(level, errorM) {
  const tol = Math.max(10, level.platformHalfWidth || 50);
  return Math.max(0, Math.round(1000 - Math.abs(errorM) * (500 / tol)));
}

/*
 * 100 level campaign. Shape:
 * { id, name, startMoney, targetMoney, timeLimitSec, distance, maxSpeed, platformHalfWidth,
 *   modifiers:{ incomeMul, costMul, eventBias }, ai:{ skill, aggression }, note }
 * targetMoney divalidasi terhadap hasil bot referensi (target <= 75% hasil bot).
 */
const LEVELS = [
  { id:1, name:"Kereta Pertama", startMoney:100, targetMoney:440, timeLimitSec:158, distance:1500, maxSpeed:80, platformHalfWidth:70, modifiers:{incomeMul:1, costMul:0.8, eventBias:0}, ai:{skill:0.5, aggression:0.35}, note:"Tutorial: gas, rem, lalu berhenti di tengah peron." },
  { id:2, name:"Stasiun Kecil", startMoney:100, targetMoney:458, timeLimitSec:163, distance:1700, maxSpeed:85, platformHalfWidth:66, modifiers:{incomeMul:1, costMul:0.8, eventBias:0}, ai:{skill:0.52, aggression:0.38}, note:"Peron lebar; latih rem bertahap." },
  { id:3, name:"Pulang Sore", startMoney:100, targetMoney:489, timeLimitSec:172, distance:1900, maxSpeed:88, platformHalfWidth:62, modifiers:{incomeMul:1.02, costMul:0.85, eventBias:0}, ai:{skill:0.55, aggression:0.4}, note:"Kecepatan naik; jangan lupa rem." },
  { id:4, name:"Jalur Ganda", startMoney:120, targetMoney:520, timeLimitSec:178, distance:2100, maxSpeed:92, platformHalfWidth:60, modifiers:{incomeMul:1.02, costMul:0.9, eventBias:0}, ai:{skill:0.57, aggression:0.42}, note:"Rute lebih panjang, waktu masih longgar." },
  { id:5, name:"Rem Pertama", startMoney:120, targetMoney:554, timeLimitSec:183, distance:2300, maxSpeed:95, platformHalfWidth:58, modifiers:{incomeMul:1.04, costMul:0.9, eventBias:0}, ai:{skill:0.6, aggression:0.44}, note:"Target uang mulai naik." },
  { id:6, name:"Hujan Tipis", startMoney:120, targetMoney:548, timeLimitSec:194, distance:2500, maxSpeed:95, platformHalfWidth:56, modifiers:{incomeMul:1.04, costMul:0.95, eventBias:0.32}, ai:{skill:0.62, aggression:0.46}, note:"Hujan: rem sedikit kurang pakem." },
  { id:7, name:"Sinyal Pagi", startMoney:140, targetMoney:613, timeLimitSec:197, distance:2700, maxSpeed:98, platformHalfWidth:54, modifiers:{incomeMul:1.06, costMul:0.95, eventBias:0}, ai:{skill:0.64, aggression:0.48}, note:"Jarak makin jauh; atur kecepatan jelajah." },
  { id:8, name:"Angin Laut", startMoney:140, targetMoney:630, timeLimitSec:202, distance:2900, maxSpeed:100, platformHalfWidth:52, modifiers:{incomeMul:1.06, costMul:1, eventBias:-0.2}, ai:{skill:0.66, aggression:0.5}, note:"Angin punggung: kereta meluncur lebih jauh." },
  { id:9, name:"Peron Sempit", startMoney:140, targetMoney:650, timeLimitSec:209, distance:3100, maxSpeed:100, platformHalfWidth:48, modifiers:{incomeMul:1.08, costMul:1, eventBias:0}, ai:{skill:0.68, aggression:0.52}, note:"Area berhenti lebih sempit." },
  { id:10, name:"Ujian Rute 1", startMoney:160, targetMoney:673, timeLimitSec:208, distance:3300, maxSpeed:104, platformHalfWidth:50, modifiers:{incomeMul:1.08, costMul:1.05, eventBias:0.12}, ai:{skill:0.7, aggression:0.54}, note:"Ujian pertama: target uang lebih serius." },
  { id:11, name:"Rute Lokal", startMoney:160, targetMoney:702, timeLimitSec:213, distance:3400, maxSpeed:104, platformHalfWidth:50, modifiers:{incomeMul:1.1, costMul:1.05, eventBias:0}, ai:{skill:0.71, aggression:0.55}, note:"Rute harian dengan target stabil." },
  { id:12, name:"Pasar Pagi", startMoney:160, targetMoney:709, timeLimitSec:214, distance:3500, maxSpeed:105, platformHalfWidth:49, modifiers:{incomeMul:1.1, costMul:1.05, eventBias:0.1}, ai:{skill:0.72, aggression:0.56}, note:"Penumpang ramai: jaga ketepatan." },
  { id:13, name:"Tikungan Sungai", startMoney:170, targetMoney:736, timeLimitSec:217, distance:3600, maxSpeed:105, platformHalfWidth:48, modifiers:{incomeMul:1.1, costMul:1.08, eventBias:-0.12}, ai:{skill:0.73, aggression:0.57}, note:"Angin ringan membantu pengereman." },
  { id:14, name:"Gerbong Penuh", startMoney:170, targetMoney:741, timeLimitSec:219, distance:3700, maxSpeed:106, platformHalfWidth:47, modifiers:{incomeMul:1.12, costMul:1.08, eventBias:0.2}, ai:{skill:0.74, aggression:0.58}, note:"Beban penuh: jangan terlambat." },
  { id:15, name:"Kabut Stasiun", startMoney:170, targetMoney:744, timeLimitSec:222, distance:3800, maxSpeed:106, platformHalfWidth:46, modifiers:{incomeMul:1.12, costMul:1.1, eventBias:0.15}, ai:{skill:0.75, aggression:0.59}, note:"Kabut tipis menutup peron." },
  { id:16, name:"Jembatan Tua", startMoney:180, targetMoney:776, timeLimitSec:222, distance:3900, maxSpeed:107, platformHalfWidth:45, modifiers:{incomeMul:1.12, costMul:1.1, eventBias:0}, ai:{skill:0.76, aggression:0.6}, note:"Jembatan panjang: rem lebih awal." },
  { id:17, name:"Langsir Kanan", startMoney:180, targetMoney:814, timeLimitSec:225, distance:4000, maxSpeed:107, platformHalfWidth:44, modifiers:{incomeMul:1.14, costMul:1.12, eventBias:0}, ai:{skill:0.77, aggression:0.61}, note:"Peron bergeser; baca jarak HUD." },
  { id:18, name:"Sinyal Kuning", startMoney:180, targetMoney:798, timeLimitSec:226, distance:4100, maxSpeed:108, platformHalfWidth:44, modifiers:{incomeMul:1.14, costMul:1.12, eventBias:0.25}, ai:{skill:0.78, aggression:0.62}, note:"Kabut tipis: andalkan jarak di HUD." },
  { id:19, name:"Terlambat Sedikit", startMoney:190, targetMoney:814, timeLimitSec:228, distance:4200, maxSpeed:108, platformHalfWidth:43, modifiers:{incomeMul:1.14, costMul:1.15, eventBias:0.1}, ai:{skill:0.79, aggression:0.63}, note:"Biaya operasional naik: jangan buang waktu." },
  { id:20, name:"Ujian Rute 2", startMoney:190, targetMoney:854, timeLimitSec:227, distance:4300, maxSpeed:110, platformHalfWidth:44, modifiers:{incomeMul:1.16, costMul:1.15, eventBias:-0.15}, ai:{skill:0.8, aggression:0.64}, note:"Ujian tengah: target dan waktu seimbang." },
  { id:21, name:"Stasiun Kota", startMoney:190, targetMoney:852, timeLimitSec:229, distance:4400, maxSpeed:110, platformHalfWidth:43, modifiers:{incomeMul:1.16, costMul:1.15, eventBias:0}, ai:{skill:0.8, aggression:0.65}, note:"Jalur kota padat." },
  { id:22, name:"Jam Sibuk", startMoney:200, targetMoney:856, timeLimitSec:233, distance:4500, maxSpeed:110, platformHalfWidth:42, modifiers:{incomeMul:1.16, costMul:1.18, eventBias:0.2}, ai:{skill:0.81, aggression:0.66}, note:"Waktu sibuk: biaya per detik naik." },
  { id:23, name:"Hujan Deras", startMoney:200, targetMoney:863, timeLimitSec:235, distance:4600, maxSpeed:110, platformHalfWidth:42, modifiers:{incomeMul:1.18, costMul:1.18, eventBias:0.45}, ai:{skill:0.82, aggression:0.67}, note:"Rem basah: berhenti lebih awal." },
  { id:24, name:"Rel Basah", startMoney:200, targetMoney:876, timeLimitSec:235, distance:4700, maxSpeed:111, platformHalfWidth:41, modifiers:{incomeMul:1.18, costMul:1.2, eventBias:0.38}, ai:{skill:0.82, aggression:0.68}, note:"Traksi turun di rel basah." },
  { id:25, name:"Peron Melengkung", startMoney:210, targetMoney:912, timeLimitSec:238, distance:4800, maxSpeed:111, platformHalfWidth:40, modifiers:{incomeMul:1.18, costMul:1.2, eventBias:0}, ai:{skill:0.83, aggression:0.69}, note:"Toleransi 40 m." },
  { id:26, name:"Angin Kencang", startMoney:210, targetMoney:970, timeLimitSec:238, distance:4900, maxSpeed:112, platformHalfWidth:40, modifiers:{incomeMul:1.2, costMul:1.2, eventBias:-0.5}, ai:{skill:0.84, aggression:0.7}, note:"Angin kencang: kereta sulit melambat." },
  { id:27, name:"Malam Panjang", startMoney:210, targetMoney:996, timeLimitSec:240, distance:5000, maxSpeed:112, platformHalfWidth:39, modifiers:{incomeMul:1.2, costMul:1.22, eventBias:-0.75}, ai:{skill:0.84, aggression:0.71}, note:"Malam: bonus pendapatan lebih tinggi." },
  { id:28, name:"Lampu Depot", startMoney:220, targetMoney:923, timeLimitSec:241, distance:5100, maxSpeed:112, platformHalfWidth:39, modifiers:{incomeMul:1.2, costMul:1.22, eventBias:0.1}, ai:{skill:0.85, aggression:0.72}, note:"Depot sempit di ujung jalur." },
  { id:29, name:"Rel Bergelombang", startMoney:220, targetMoney:944, timeLimitSec:241, distance:5200, maxSpeed:113, platformHalfWidth:38, modifiers:{incomeMul:1.22, costMul:1.25, eventBias:0.3}, ai:{skill:0.86, aggression:0.73}, note:"Guncangan membuat kecepatan sulit stabil." },
  { id:30, name:"Ujian Rute 3", startMoney:220, targetMoney:926, timeLimitSec:242, distance:5300, maxSpeed:113, platformHalfWidth:39, modifiers:{incomeMul:1.22, costMul:1.25, eventBias:0.5}, ai:{skill:0.86, aggression:0.74}, note:"Hujan pertama: rem 12% lebih lemah." },
  { id:31, name:"Stasiun Pegunungan", startMoney:230, targetMoney:990, timeLimitSec:244, distance:5300, maxSpeed:113, platformHalfWidth:38, modifiers:{incomeMul:1.22, costMul:1.25, eventBias:-0.2}, ai:{skill:0.87, aggression:0.74}, note:"Turunan gunung: kereta lebih cepat." },
  { id:32, name:"Terowongan Panjang", startMoney:230, targetMoney:1011, timeLimitSec:243, distance:5400, maxSpeed:114, platformHalfWidth:38, modifiers:{incomeMul:1.24, costMul:1.28, eventBias:0}, ai:{skill:0.87, aggression:0.75}, note:"Terowongan: fokus ke jarak." },
  { id:33, name:"Hujan Badai", startMoney:230, targetMoney:889, timeLimitSec:245, distance:5450, maxSpeed:114, platformHalfWidth:37, modifiers:{incomeMul:1.24, costMul:1.28, eventBias:0.7}, ai:{skill:0.88, aggression:0.76}, note:"Badai penuh: rem paling lemah." },
  { id:34, name:"Sinyal Rusak", startMoney:240, targetMoney:979, timeLimitSec:244, distance:5500, maxSpeed:114, platformHalfWidth:37, modifiers:{incomeMul:1.24, costMul:1.3, eventBias:0.2}, ai:{skill:0.88, aggression:0.76}, note:"Biaya tinggi: efisiensi penting." },
  { id:35, name:"Jalur Tunggal", startMoney:240, targetMoney:1043, timeLimitSec:243, distance:5550, maxSpeed:115, platformHalfWidth:36, modifiers:{incomeMul:1.26, costMul:1.3, eventBias:0}, ai:{skill:0.89, aggression:0.77}, note:"Tidak ada ruang untuk salah." },
  { id:36, name:"Pemberhentian Kilat", startMoney:240, targetMoney:1077, timeLimitSec:243, distance:5600, maxSpeed:115, platformHalfWidth:36, modifiers:{incomeMul:1.26, costMul:1.32, eventBias:-0.35}, ai:{skill:0.89, aggression:0.77}, note:"Angin punggung kencang: mulai rem lebih awal." },
  { id:37, name:"Stasiun Lama", startMoney:250, targetMoney:985, timeLimitSec:244, distance:5650, maxSpeed:115, platformHalfWidth:35, modifiers:{incomeMul:1.26, costMul:1.32, eventBias:0.1}, ai:{skill:0.9, aggression:0.78}, note:"Peron tua yang sempit." },
  { id:38, name:"Hujan Senja", startMoney:250, targetMoney:1003, timeLimitSec:242, distance:5700, maxSpeed:116, platformHalfWidth:35, modifiers:{incomeMul:1.28, costMul:1.34, eventBias:0.55}, ai:{skill:0.9, aggression:0.78}, note:"Hujan dan biaya tinggi: kombinasi sulit." },
  { id:39, name:"Rel Menanjak", startMoney:250, targetMoney:1057, timeLimitSec:243, distance:5750, maxSpeed:116, platformHalfWidth:35, modifiers:{incomeMul:1.28, costMul:1.34, eventBias:-0.1}, ai:{skill:0.91, aggression:0.79}, note:"Tanjakkan membuat rem terasa beda." },
  { id:40, name:"Ujian Paruh Jalan", startMoney:260, targetMoney:1025, timeLimitSec:244, distance:5800, maxSpeed:116, platformHalfWidth:36, modifiers:{incomeMul:1.28, costMul:1.35, eventBias:0.15}, ai:{skill:0.91, aggression:0.8}, note:"Level 40: separuh campaign." },
  { id:41, name:"Ekspres Pagi", startMoney:260, targetMoney:1056, timeLimitSec:246, distance:5850, maxSpeed:116, platformHalfWidth:35, modifiers:{incomeMul:1.3, costMul:1.35, eventBias:0}, ai:{skill:0.91, aggression:0.8}, note:"Ekspres: jarak tempuh tinggi." },
  { id:42, name:"Ekspres Sore", startMoney:260, targetMoney:1063, timeLimitSec:243, distance:5900, maxSpeed:117, platformHalfWidth:34, modifiers:{incomeMul:1.3, costMul:1.36, eventBias:0.2}, ai:{skill:0.92, aggression:0.81}, note:"Target uang naik." },
  { id:43, name:"Rel Baja", startMoney:270, targetMoney:1126, timeLimitSec:245, distance:5950, maxSpeed:117, platformHalfWidth:34, modifiers:{incomeMul:1.3, costMul:1.36, eventBias:-0.25}, ai:{skill:0.92, aggression:0.81}, note:"Angin samping di jalur terbuka." },
  { id:44, name:"Hujan Es", startMoney:270, targetMoney:973, timeLimitSec:246, distance:6000, maxSpeed:117, platformHalfWidth:34, modifiers:{incomeMul:1.32, costMul:1.38, eventBias:0.65}, ai:{skill:0.92, aggression:0.82}, note:"Hujan es: rem tidak responsif." },
  { id:45, name:"Lampu Merah", startMoney:270, targetMoney:1101, timeLimitSec:246, distance:6050, maxSpeed:117, platformHalfWidth:33, modifiers:{incomeMul:1.32, costMul:1.38, eventBias:0.2}, ai:{skill:0.93, aggression:0.82}, note:"Biaya operasional tinggi." },
  { id:46, name:"Jembatan Baja", startMoney:280, targetMoney:1094, timeLimitSec:245, distance:6100, maxSpeed:118, platformHalfWidth:33, modifiers:{incomeMul:1.32, costMul:1.4, eventBias:0}, ai:{skill:0.93, aggression:0.83}, note:"Jembatan panjang tanpa peron lebar." },
  { id:47, name:"Stasiun Bawah Tanah", startMoney:280, targetMoney:1112, timeLimitSec:247, distance:6150, maxSpeed:118, platformHalfWidth:33, modifiers:{incomeMul:1.34, costMul:1.4, eventBias:0.1}, ai:{skill:0.93, aggression:0.83}, note:"Ruang berhenti sempit." },
  { id:48, name:"Malam Berbintang", startMoney:280, targetMoney:1167, timeLimitSec:245, distance:6200, maxSpeed:118, platformHalfWidth:32, modifiers:{incomeMul:1.34, costMul:1.42, eventBias:-0.8}, ai:{skill:0.94, aggression:0.84}, note:"Malam cerah: bonus tinggi." },
  { id:49, name:"Kabut Tebal", startMoney:290, targetMoney:1093, timeLimitSec:247, distance:6250, maxSpeed:118, platformHalfWidth:32, modifiers:{incomeMul:1.34, costMul:1.42, eventBias:0.15}, ai:{skill:0.94, aggression:0.84}, note:"Kabut tebal: andalkan HUD." },
  { id:50, name:"Setengah Abad", startMoney:290, targetMoney:1101, timeLimitSec:248, distance:6300, maxSpeed:118, platformHalfWidth:33, modifiers:{incomeMul:1.36, costMul:1.45, eventBias:0.3}, ai:{skill:0.94, aggression:0.85}, note:"Level 50: ujian setengah campaign." },
  { id:51, name:"Rute Hujan", startMoney:290, targetMoney:1052, timeLimitSec:250, distance:6350, maxSpeed:118, platformHalfWidth:32, modifiers:{incomeMul:1.34, costMul:1.45, eventBias:0.4}, ai:{skill:0.94, aggression:0.85}, note:"Hujan panjang dan biaya tinggi." },
  { id:52, name:"Stasiun Hantu", startMoney:300, targetMoney:1125, timeLimitSec:250, distance:6400, maxSpeed:119, platformHalfWidth:32, modifiers:{incomeMul:1.34, costMul:1.46, eventBias:0.2}, ai:{skill:0.95, aggression:0.85}, note:"Peron sepi dan sempit." },
  { id:53, name:"Rel Licin", startMoney:300, targetMoney:1093, timeLimitSec:249, distance:6450, maxSpeed:119, platformHalfWidth:32, modifiers:{incomeMul:1.34, costMul:1.48, eventBias:0.55}, ai:{skill:0.95, aggression:0.86}, note:"Rel licin: rem 12% lebih lemah." },
  { id:54, name:"Angin Badai", startMoney:300, targetMoney:986, timeLimitSec:251, distance:6500, maxSpeed:119, platformHalfWidth:31, modifiers:{incomeMul:1.36, costMul:1.48, eventBias:0.75}, ai:{skill:0.95, aggression:0.86}, note:"Badai penuh." },
  { id:55, name:"Terowongan Gelap", startMoney:310, targetMoney:1127, timeLimitSec:251, distance:6550, maxSpeed:119, platformHalfWidth:31, modifiers:{incomeMul:1.36, costMul:1.5, eventBias:0.1}, ai:{skill:0.95, aggression:0.87}, note:"Biaya tinggi: setiap detik berarti." },
  { id:56, name:"Stasiun Terakhir", startMoney:310, targetMoney:1205, timeLimitSec:251, distance:6600, maxSpeed:120, platformHalfWidth:31, modifiers:{incomeMul:1.36, costMul:1.5, eventBias:-0.3}, ai:{skill:0.96, aggression:0.87}, note:"Peron sangat sempit." },
  { id:57, name:"Malam Badai", startMoney:310, targetMoney:1074, timeLimitSec:250, distance:6650, maxSpeed:120, platformHalfWidth:31, modifiers:{incomeMul:1.38, costMul:1.52, eventBias:0.68}, ai:{skill:0.96, aggression:0.88}, note:"Malam badai terburuk." },
  { id:58, name:"Rel Retak", startMoney:320, targetMoney:1136, timeLimitSec:251, distance:6700, maxSpeed:120, platformHalfWidth:31, modifiers:{incomeMul:1.38, costMul:1.52, eventBias:0.3}, ai:{skill:0.96, aggression:0.88}, note:"Hati-hati di akhir jalur." },
  { id:59, name:"Sinyal Terakhir", startMoney:320, targetMoney:1165, timeLimitSec:252, distance:6750, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.38, costMul:1.54, eventBias:0.2}, ai:{skill:0.96, aggression:0.89}, note:"Toleransi 30 m." },
  { id:60, name:"Gerbang Utara", startMoney:320, targetMoney:1153, timeLimitSec:254, distance:6800, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.4, costMul:1.55, eventBias:0.5}, ai:{skill:0.96, aggression:0.89}, note:"Level 60: gerbang utara." },
  { id:61, name:"Jalur Pegunungan", startMoney:330, targetMoney:1270, timeLimitSec:254, distance:6800, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.4, costMul:1.55, eventBias:-0.4}, ai:{skill:0.97, aggression:0.89}, note:"Turunan panjang." },
  { id:62, name:"Jembatan Gantung", startMoney:330, targetMoney:1167, timeLimitSec:252, distance:6850, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.4, costMul:1.56, eventBias:0.35}, ai:{skill:0.97, aggression:0.9}, note:"Jembatan sempit." },
  { id:63, name:"Hujan Tropis", startMoney:330, targetMoney:1189, timeLimitSec:254, distance:6900, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.4, costMul:1.56, eventBias:0.6}, ai:{skill:0.97, aggression:0.9}, note:"Hujan tropis lebat." },
  { id:64, name:"Kota Tua", startMoney:340, targetMoney:1233, timeLimitSec:256, distance:6950, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.42, costMul:1.58, eventBias:0.1}, ai:{skill:0.97, aggression:0.9}, note:"Bangunan tua di sisi rel." },
  { id:65, name:"Peron Emas", startMoney:340, targetMoney:1259, timeLimitSec:256, distance:7000, maxSpeed:120, platformHalfWidth:30, modifiers:{incomeMul:1.42, costMul:1.58, eventBias:-0.2}, ai:{skill:0.97, aggression:0.91}, note:"Peron emas: target tinggi." },
  { id:66, name:"Badai Tropis", startMoney:340, targetMoney:1113, timeLimitSec:256, distance:7050, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.42, costMul:1.6, eventBias:0.8}, ai:{skill:0.98, aggression:0.91}, note:"Badai tropis." },
  { id:67, name:"Malam Tanpa Lampu", startMoney:350, targetMoney:1195, timeLimitSec:257, distance:7100, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.44, costMul:1.6, eventBias:0.2}, ai:{skill:0.98, aggression:0.92}, note:"Lampu redup." },
  { id:68, name:"Rel Berkarat", startMoney:350, targetMoney:1230, timeLimitSec:258, distance:7150, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.44, costMul:1.62, eventBias:0.4}, ai:{skill:0.98, aggression:0.92}, note:"Rel berkarat." },
  { id:69, name:"Stasiun Puncak", startMoney:350, targetMoney:1314, timeLimitSec:260, distance:7200, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.44, costMul:1.62, eventBias:-0.5}, ai:{skill:0.98, aggression:0.92}, note:"Puncak gunung." },
  { id:70, name:"Ujian 70", startMoney:360, targetMoney:1223, timeLimitSec:261, distance:7250, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.46, costMul:1.64, eventBias:0.3}, ai:{skill:0.98, aggression:0.93}, note:"Level 70: ujian berat." },
  { id:71, name:"Lereng Curam", startMoney:360, targetMoney:1256, timeLimitSec:261, distance:7250, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.46, costMul:1.64, eventBias:0.1}, ai:{skill:0.98, aggression:0.93}, note:"Lereng curam." },
  { id:72, name:"Hutan Gelap", startMoney:360, targetMoney:1255, timeLimitSec:260, distance:7300, maxSpeed:120, platformHalfWidth:29, modifiers:{incomeMul:1.46, costMul:1.66, eventBias:0.2}, ai:{skill:0.98, aggression:0.93}, note:"Hutan gelap." },
  { id:73, name:"Embun Pagi", startMoney:370, targetMoney:1388, timeLimitSec:260, distance:7350, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.48, costMul:1.66, eventBias:-0.3}, ai:{skill:0.98, aggression:0.94}, note:"Embun: rel licin." },
  { id:74, name:"Terowongan Sempit", startMoney:370, targetMoney:1275, timeLimitSec:262, distance:7400, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.48, costMul:1.68, eventBias:0.3}, ai:{skill:0.98, aggression:0.94}, note:"Terowongan sempit." },
  { id:75, name:"Stasiun Pelabuhan", startMoney:370, targetMoney:1266, timeLimitSec:264, distance:7450, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.48, costMul:1.68, eventBias:0.1}, ai:{skill:0.99, aggression:0.94}, note:"Pelabuhan sibuk." },
  { id:76, name:"Hujan Badai Besar", startMoney:380, targetMoney:1222, timeLimitSec:265, distance:7500, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.5, costMul:1.7, eventBias:0.85}, ai:{skill:0.99, aggression:0.95}, note:"Badai besar." },
  { id:77, name:"Jalur Berkelok", startMoney:380, targetMoney:1311, timeLimitSec:264, distance:7550, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.5, costMul:1.7, eventBias:0.2}, ai:{skill:0.99, aggression:0.95}, note:"Jalur berkelok." },
  { id:78, name:"Malam Kelam", startMoney:380, targetMoney:1277, timeLimitSec:266, distance:7600, maxSpeed:120, platformHalfWidth:28, modifiers:{incomeMul:1.5, costMul:1.72, eventBias:0.4}, ai:{skill:0.99, aggression:0.95}, note:"Malam kelam." },
  { id:79, name:"Rel Terjal", startMoney:390, targetMoney:1359, timeLimitSec:266, distance:7650, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.52, costMul:1.72, eventBias:-0.2}, ai:{skill:0.99, aggression:0.96}, note:"Rel terjal." },
  { id:80, name:"Gerbang Selatan", startMoney:390, targetMoney:1307, timeLimitSec:268, distance:7700, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.52, costMul:1.74, eventBias:0.5}, ai:{skill:0.99, aggression:0.96}, note:"Level 80: gerbang selatan." },
  { id:81, name:"Ngarai Dalam", startMoney:390, targetMoney:1334, timeLimitSec:268, distance:7700, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.52, costMul:1.74, eventBias:0.2}, ai:{skill:0.99, aggression:0.96}, note:"Ngarai dalam." },
  { id:82, name:"Jembatan Api", startMoney:400, targetMoney:1284, timeLimitSec:270, distance:7750, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.54, costMul:1.76, eventBias:0.6}, ai:{skill:0.99, aggression:0.96}, note:"Jembatan panas." },
  { id:83, name:"Banjir Rel", startMoney:400, targetMoney:1329, timeLimitSec:267, distance:7800, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.54, costMul:1.76, eventBias:0.6}, ai:{skill:0.99, aggression:0.97}, note:"Air di rel." },
  { id:84, name:"Tanah Longsor", startMoney:410, targetMoney:1283, timeLimitSec:269, distance:7850, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.54, costMul:1.78, eventBias:0.4}, ai:{skill:0.99, aggression:0.97}, note:"Jalur sempit." },
  { id:85, name:"Stasiun Megah", startMoney:410, targetMoney:1415, timeLimitSec:271, distance:7900, maxSpeed:120, platformHalfWidth:27, modifiers:{incomeMul:1.56, costMul:1.78, eventBias:-0.1}, ai:{skill:0.99, aggression:0.97}, note:"Stasiun megah." },
  { id:86, name:"Rel Ganda Cepat", startMoney:410, targetMoney:1349, timeLimitSec:271, distance:7950, maxSpeed:120, platformHalfWidth:26, modifiers:{incomeMul:1.56, costMul:1.8, eventBias:0.2}, ai:{skill:0.99, aggression:0.98}, note:"Rel ganda cepat." },
  { id:87, name:"Badai Malam", startMoney:420, targetMoney:1156, timeLimitSec:274, distance:8000, maxSpeed:120, platformHalfWidth:26, modifiers:{incomeMul:1.56, costMul:1.8, eventBias:0.8}, ai:{skill:0.99, aggression:0.98}, note:"Badai malam." },
  { id:88, name:"Puncak Terakhir", startMoney:420, targetMoney:1342, timeLimitSec:272, distance:8050, maxSpeed:120, platformHalfWidth:26, modifiers:{incomeMul:1.58, costMul:1.82, eventBias:0.3}, ai:{skill:0.99, aggression:0.98}, note:"Puncak terakhir." },
  { id:89, name:"Peron Sempit Sekali", startMoney:420, targetMoney:1422, timeLimitSec:274, distance:8100, maxSpeed:120, platformHalfWidth:26, modifiers:{incomeMul:1.58, costMul:1.82, eventBias:-0.2}, ai:{skill:0.99, aggression:0.98}, note:"Peron sangat sempit." },
  { id:90, name:"Ujian 90", startMoney:430, targetMoney:1373, timeLimitSec:276, distance:8150, maxSpeed:120, platformHalfWidth:26, modifiers:{incomeMul:1.58, costMul:1.84, eventBias:0.4}, ai:{skill:0.99, aggression:0.98}, note:"Level 90." },
  { id:91, name:"Jalur Terakhir", startMoney:430, targetMoney:1436, timeLimitSec:275, distance:8150, maxSpeed:120, platformHalfWidth:25, modifiers:{incomeMul:1.6, costMul:1.84, eventBias:0.2}, ai:{skill:0.99, aggression:0.98}, note:"Jalur terakhir." },
  { id:92, name:"Stasiun Induk", startMoney:430, targetMoney:1422, timeLimitSec:276, distance:8200, maxSpeed:120, platformHalfWidth:25, modifiers:{incomeMul:1.6, costMul:1.86, eventBias:0.5}, ai:{skill:0.99, aggression:0.99}, note:"Stasiun induk." },
  { id:93, name:"Hujan Tanpa Henti", startMoney:440, targetMoney:1302, timeLimitSec:278, distance:8250, maxSpeed:120, platformHalfWidth:25, modifiers:{incomeMul:1.6, costMul:1.86, eventBias:0.7}, ai:{skill:0.99, aggression:0.99}, note:"Hujan tanpa henti." },
  { id:94, name:"Rel Maut", startMoney:440, targetMoney:1369, timeLimitSec:277, distance:8300, maxSpeed:120, platformHalfWidth:25, modifiers:{incomeMul:1.62, costMul:1.88, eventBias:0.3}, ai:{skill:0.99, aggression:0.99}, note:"Rel maut." },
  { id:95, name:"Hujan Terakhir", startMoney:440, targetMoney:1404, timeLimitSec:278, distance:8350, maxSpeed:120, platformHalfWidth:25, modifiers:{incomeMul:1.62, costMul:1.88, eventBias:0.4}, ai:{skill:0.99, aggression:0.99}, note:"Hujan terakhir sebelum puncak." },
  { id:96, name:"Badai Final", startMoney:450, targetMoney:1269, timeLimitSec:280, distance:8400, maxSpeed:120, platformHalfWidth:24, modifiers:{incomeMul:1.62, costMul:1.9, eventBias:0.9}, ai:{skill:0.99, aggression:0.99}, note:"Badai final." },
  { id:97, name:"Gerbang Legenda", startMoney:450, targetMoney:1473, timeLimitSec:281, distance:8450, maxSpeed:120, platformHalfWidth:24, modifiers:{incomeMul:1.64, costMul:1.9, eventBias:0.2}, ai:{skill:0.99, aggression:0.99}, note:"Gerbang legenda." },
  { id:98, name:"Rel Nusantara", startMoney:450, targetMoney:1434, timeLimitSec:283, distance:8500, maxSpeed:120, platformHalfWidth:24, modifiers:{incomeMul:1.64, costMul:1.92, eventBias:0.5}, ai:{skill:0.99, aggression:0.99}, note:"Rel Nusantara." },
  { id:99, name:"Penentuan", startMoney:460, targetMoney:1502, timeLimitSec:285, distance:8550, maxSpeed:120, platformHalfWidth:24, modifiers:{incomeMul:1.66, costMul:1.92, eventBias:0.6}, ai:{skill:0.99, aggression:0.99}, note:"Penentuan." },
  { id:100, name:"Legenda Rel Nusantara", startMoney:500, targetMoney:1421, timeLimitSec:289, distance:8700, maxSpeed:120, platformHalfWidth:24, modifiers:{incomeMul:1.7, costMul:1.95, eventBias:0.75}, ai:{skill:1, aggression:1}, note:"Level 100: legenda rel Nusantara." },
];

const ONLINE_LEVEL = Object.freeze({
  id: 0,
  name: "Online Run",
  startMoney: 0,
  targetMoney: 0,
  timeLimitSec: 0,
  distance: 5000,
  maxSpeed: DEFAULT_MAX_SPEED,
  platformHalfWidth: 50,
  modifiers: { incomeMul: 1, costMul: 1, eventBias: 0 },
  ai: { skill: 0.7, aggression: 0.5 },
  note: "Mode online: hentikan kereta di stasiun.",
});

/** Generator endless 101+: deterministik per nomor level, target dari par bot. */
function endlessLevel(levelNum) {
  const n = Math.max(MAX_PREDEFINED + 1, Math.floor(levelNum) || MAX_PREDEFINED + 1);
  const over = n - MAX_PREDEFINED;
  const rng = mulberry32(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
  const distance = Math.min(9000, 6400 + Math.floor(rng() * 500) + Math.min(2000, over * 22));
  const maxSpeed = DEFAULT_MAX_SPEED;
  const platformHalfWidth = Math.max(30, 36 - Math.floor(over / 14));
  const eventBias = +(rng() * 2 - 1).toFixed(2);
  const incomeMul = +(0.95 + rng() * 0.25).toFixed(2);
  const costMul = +(1 + Math.min(1, over * 0.008) + rng() * 0.2).toFixed(2);
  const skill = Math.min(0.98, 0.78 + over * 0.003);
  const aggression = Math.min(0.95, 0.55 + over * 0.004);
  const startMoney = 100 + Math.min(400, over * 4);
  const names = ["Endless Line", "Rute Tanpa Ujung", "Rel Malam", "Ekspres Abadi", "Jalur Badai", "Lin Legenda"];
  const base = {
    id: n,
    name: `${names[over % names.length]} ${over}`,
    startMoney,
    targetMoney: 0,
    timeLimitSec: 0,
    distance,
    maxSpeed,
    platformHalfWidth,
    modifiers: { incomeMul, costMul, eventBias },
    ai: { skill: +skill.toFixed(2), aggression: +aggression.toFixed(2) },
    note: "Rute endless: target dihitung dari par bot referensi.",
    endless: true,
  };
  const bot = simulateBot(base);
  const timeLimitSec = Math.max(45, Math.ceil(bot.timeSec * Math.max(1.08, 1.4 - over * 0.003)));
  const earn = computeEarnings({ ...base, timeLimitSec }, bot.errorM, bot.timeSec);
  const targetMoney = Math.max(
    startMoney + 50,
    Math.min(Math.floor(earn.money * 0.72), Math.round(startMoney + 0.65 * Math.max(0, earn.money - startMoney)))
  );
  return { ...base, timeLimitSec, targetMoney };
}

function getLevelDef(levelNum) {
  const n = Math.max(1, Math.floor(levelNum) || 1);
  if (n <= LEVELS.length) {
    const def = LEVELS[n - 1];
    return { ...def, modifiers: { ...def.modifiers }, ai: { ...def.ai }, endless: false };
  }
  return endlessLevel(n);
}

function defaultCampaignProgress() {
  return { schema: CAMPAIGN_SCHEMA, unlocked: 1, bestByLevel: {}, bestScore: 0 };
}

function cleanupLegacyProgress() {
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  } catch (e) {
    /* localStorage tidak tersedia */
  }
}

function loadCampaignProgress() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) {
      cleanupLegacyProgress();
      return defaultCampaignProgress();
    }
    const data = JSON.parse(raw);
    if (!data || data.schema !== CAMPAIGN_SCHEMA) return defaultCampaignProgress();
    const bestByLevel = {};
    if (data.bestByLevel && typeof data.bestByLevel === "object") {
      for (const [key, value] of Object.entries(data.bestByLevel)) {
        const id = Math.floor(Number(key));
        const money = Math.floor(Number(value));
        if (id >= 1 && id <= 9999 && money > 0) bestByLevel[id] = money;
      }
    }
    return {
      schema: CAMPAIGN_SCHEMA,
      unlocked: clamp(Math.floor(Number(data.unlocked) || 1), 1, 9999),
      bestByLevel,
      bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)),
    };
  } catch (e) {
    return defaultCampaignProgress();
  }
}

function saveCampaignProgress(progress) {
  try {
    localStorage.setItem(
      CAMPAIGN_KEY,
      JSON.stringify({
        schema: CAMPAIGN_SCHEMA,
        unlocked: clamp(Math.floor(progress.unlocked || 1), 1, 9999),
        bestByLevel: progress.bestByLevel || {},
        bestScore: Math.max(0, Math.floor(progress.bestScore || 0)),
      })
    );
  } catch (e) {
    /* localStorage tidak tersedia */
  }
}

/* ================================ MOUNT ================================ */

export function mount(root, context = {}) {
  const { mode = "ai", room = null, category = META.category, playerName = "Player", onExit = () => {} } = context;
  const online = mode === "room" && Boolean(room);
  const playerIndex = online && !room.isHost ? 1 : 0;
  let roomData = room?.room || null;

  const solo = !online;
  let campaign = solo ? loadCampaignProgress() : defaultCampaignProgress();
  let levelNum = solo ? Math.max(1, campaign.unlocked || 1) : MAX_PREDEFINED + 1;
  let level = solo ? getLevelDef(levelNum) : ONLINE_LEVEL;
  let state = null;
  let botPar = null;
  let paused = false;
  let helpOpen = false;
  let cheatsOpen = false;
  let animationFrameId = null;
  let lastTime = 0;
  let lastPublishTime = 0;

  const ui = createGameShell(root, {
    prefix: "train-simulator",
    category,
    hud: {
      chips: [
        { key: "level", label: "LEVEL" },
        { key: "money", label: "SALDO" },
        { key: "target", label: "TARGET" },
        { key: "time", label: "WAKTU", priority: "low" },
      ],
      values: { level: "1", money: fmtRp(0), target: fmtRp(0), time: "--:--" },
    },
    info: [
      { raw: '<span class="gui-chip">KECEPATAN <b data-hud="speed">0 km/h</b></span>' },
      { raw: '<span class="gui-chip">JARAK <b data-hud="distance">0 m</b></span>' },
      { raw: '<span class="gui-chip">CUACA <b data-hud="weather">Cerah</b></span>' },
    ],
    controls: [
      { label: "Gas (↑)", attrs: { "data-action": "gas" } },
      { label: "Rem (↓)", attrs: { "data-action": "brake" } },
      { label: "Main Lagi", attrs: { "data-action": "reset" }, hidden: true },
    ],
    pad: { actions: [{ pad: "gas", label: "Gas" }, { pad: "brake", label: "Rem" }] },
    board: { type: "canvas", width: 960, height: 540 },
    overlays: {
      help: {
        title: "Cara Bermain",
        closeLabel: "Tutup",
        closeAction: "help-close",
        wide: true,
        sections: [
          {
            title: "Tujuan",
            items: [
              "Hentikan kereta di area peron, sedekat mungkin dengan pusat stasiun.",
              "Capai TARGET uang level sebelum WAKTU habis. Berhenti di luar peron, melewati stasiun, atau kehabisan waktu = gagal.",
            ],
          },
          {
            title: "Kontrol",
            items: [
              "Gas / Panah Atas / W: tambah kecepatan (+5 km/h).",
              "Rem / Panah Bawah / S: kurangi kecepatan (-10 km/h, dikurangi efek cuaca).",
              "R: ulangi level · H: bantuan · P: jeda.",
            ],
          },
          {
            title: "Ekonomi",
            items: [
              "Pendapatan = tarif rute + bonus ketepatan + bonus waktu.",
              "SALDO di HUD adalah proyeksi akhir bila berhenti sekarang; TARGET adalah syarat lulus level.",
              "Biaya operasional bertambah tiap detik dan tiap meter; level sulit punya biaya lebih tinggi.",
              "Hujan/badai mengurangi daya rem; angin punggung membuat kereta lebih sulit melambat.",
            ],
          },
          {
            title: "Campaign",
            items: [
              "100 level handcrafted, lalu mode endless dari level 101+.",
              "Progres tersimpan saat level diselesaikan tanpa cheat. Menyelesaikan level 100 membuka endless 101.",
            ],
          },
        ],
        note: "Tekan H untuk membuka lagi",
        primary: "Mengerti",
        primaryAction: "help-close",
      },
      pause: { title: "Dijeda", primary: "Lanjut", primaryAction: "resume" },
      cheat: {
        title: "Cheat",
        closeLabel: "Tutup",
        closeAction: "cheat-close",
        body: '<p class="gui-sub">Cheat hanya untuk bersenang-senang: progres campaign tidak disimpan.</p>',
        cardActions: [
          { key: "cheat", value: "time", label: "+30 detik", hint: "RUN" },
          { key: "cheat", value: "money", label: "+Rp500 saldo", hint: "RUN" },
        ],
      },
      over: {
        title: '<span data-ov="title">Hasil</span>',
        body: '<p data-ov="reason"></p><div class="gui-stats" data-ov="stats"></div><p class="gui-sub" data-ov="levelnote"></p>',
        footHTML:
          '<div class="gui-foot"><span class="gui-note" data-ov="overnote"></span>' +
          '<button class="gui-btn" type="button" data-retry>Retry</button>' +
          '<button class="gui-btn gui-primary" type="button" data-next>Next level</button></div>',
      },
    },
  });

  const canvas = ui.canvas;
  const ctx = canvas ? canvas.getContext("2d") : null;
  const $ = (selector) => root.querySelector(selector);

  const ov = {
    help: $('[data-ov="help"]'),
    pause: $('[data-ov="pause"]'),
    cheat: $('[data-ov="cheat"]'),
    over: $('[data-ov="over"]'),
  };
  const ovTitle = $('[data-ov="title"]');
  const ovReason = $('[data-ov="reason"]');
  const ovStats = $('[data-ov="stats"]');
  const ovLevelNote = $('[data-ov="levelnote"]');
  const ovOverNote = $('[data-ov="overnote"]');
  const nextBtn = $("[data-next]");
  const resetBtn = $('[data-action="reset"]');

  function getInitialState(def, num) {
    return {
      levelNum: num,
      level: def,
      speed: 0,
      distance: 0,
      targetDistance: def.distance,
      status: "playing",
      time: 0,
      timeLimit: def.timeLimitSec || 0,
      startMoney: def.startMoney || 0,
      money: def.startMoney || 0,
      cost: 0,
      earnings: null,
      score: 0,
      reason: "",
      cheated: false,
      pixelsPerMeter: clamp((0.5 * 2600) / Math.max(1200, def.distance), 0.25, 0.65),
    };
  }

  function botResultFor(def) {
    if (!def || !def.targetMoney || def.targetMoney <= 0) return null;
    const bot = simulateBot(def);
    const earn = computeEarnings(def, bot.errorM, bot.timeSec);
    return { ...bot, ...earn };
  }

  function hideOverlays() {
    helpOpen = false;
    cheatsOpen = false;
    paused = false;
    syncOverlays();
  }

  function startLevel(num) {
    if (online) {
      levelNum = MAX_PREDEFINED + 1;
      level = ONLINE_LEVEL;
    } else {
      levelNum = clamp(Math.floor(num) || 1, 1, 9999);
      level = getLevelDef(levelNum);
    }
    botPar = botResultFor(level);
    state = getInitialState(level, levelNum);
    hideOverlays();
    render();
  }

  function retryLevel() {
    if (online) {
      if (room.isHost) applyAction("reset", 0);
      else room.sendAction("reset").catch(console.warn);
      return;
    }
    startLevel(levelNum);
  }

  function recordCampaignWin() {
    if (!state || !solo) return;
    const cleared = state.levelNum;
    const prevBest = campaign.bestByLevel?.[cleared] || 0;
    campaign = {
      schema: CAMPAIGN_SCHEMA,
      unlocked: Math.max(campaign.unlocked || 1, cleared + 1),
      bestByLevel: { ...(campaign.bestByLevel || {}), [cleared]: Math.max(prevBest, state.money) },
      bestScore: Math.max(campaign.bestScore || 0, state.score),
    };
    saveCampaignProgress(campaign);
  }

  function finish(status, reason) {
    if (!state || state.status !== "playing") return;
    state.status = status;
    state.reason = reason;
    if (status === "won") {
      if (!state.cheated) {
        try {
          const prevBest = parseInt(localStorage.getItem(META.bestKey) || "0", 10) || 0;
          if (state.score > prevBest) localStorage.setItem(META.bestKey, String(state.score));
        } catch (e) {
          /* localStorage tidak tersedia */
        }
        recordCampaignWin();
      }
    }
    renderResult();
    syncOverlays();
  }

  function evaluateStop() {
    const tol = Math.max(10, state.level.platformHalfWidth || 50);
    const err = state.distance - state.targetDistance;
    if (Math.abs(err) > tol) {
      finish("lost", err < 0 ? `Berhenti ${Math.round(-err)} m sebelum peron.` : `Berhenti ${Math.round(err)} m melewati peron.`);
      return;
    }
    const earn = computeEarnings(state.level, err, state.time);
    state.earnings = earn;
    state.money = earn.money;
    state.score = precisionScore(state.level, err);
    if (!online && state.level.targetMoney > 0 && state.money < state.level.targetMoney) {
      finish("lost", `Target uang belum tercapai: ${fmtRp(state.money)} dari ${fmtRp(state.level.targetMoney)}.`);
      return;
    }
    finish("won", `Berhenti ${Math.abs(Math.round(err))} m dari pusat peron.`);
  }

  function update(dt) {
    if (!state || state.status !== "playing") return;
    const ev = eventProfile(state.level.modifiers?.eventBias || 0);
    if (state.speed > 0) state.speed = Math.max(0, state.speed - BASE_FRICTION * ev.frictionMul * dt);
    state.speed = Math.min(state.speed, state.level.maxSpeed || DEFAULT_MAX_SPEED);
    state.distance += (state.speed / 3.6) * dt;
    state.time += dt;
    state.cost = operatingCost(state.time, state.distance, state.level);
    state.money = Math.round(state.startMoney - state.cost);

    if (state.timeLimit > 0 && state.time >= state.timeLimit) {
      finish("lost", "Waktu habis sebelum kereta berhenti di stasiun.");
      return;
    }
    const overshoot = Math.max(200, (state.level.platformHalfWidth || 50) * 4);
    if (state.distance > state.targetDistance + overshoot) {
      finish("lost", "Kereta melewati stasiun.");
      return;
    }
    if (state.speed < 0.5) {
      const err = state.distance - state.targetDistance;
      const tol = Math.max(10, state.level.platformHalfWidth || 50);
      if (Math.abs(err) <= tol) evaluateStop();
      else if (err > tol) finish("lost", `Berhenti ${Math.round(err)} m melewati peron.`);
      // err < -tol: masih di belakang peron, pemain boleh jalan lagi.
    }
  }

  function publish() {
    render();
    if (online && room.isHost) room.publishState(state).catch(console.warn);
  }

  function applyAction(action, actor) {
    if (!state) return;
    if (action === "reset") {
      state = getInitialState(level, levelNum);
      syncOverlays();
      publish();
      return;
    }
    if (state.status !== "playing" || paused || helpOpen || cheatsOpen) return;
    if (action === "gas") {
      state.speed = Math.min(state.level.maxSpeed || DEFAULT_MAX_SPEED, state.speed + GAS_STEP);
    } else if (action === "brake") {
      const ev = eventProfile(state.level.modifiers?.eventBias || 0);
      state.speed = Math.max(0, state.speed - BRAKE_STEP * ev.brakeMul);
    } else {
      return;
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

  function runCheat(kind) {
    if (!state || online) return;
    if (kind === "time") {
      state.timeLimit = Math.max(30, (state.timeLimit || 0) + 30);
      state.cheated = true;
    } else if (kind === "money") {
      state.startMoney += 500;
      state.money += 500;
      state.cheated = true;
    }
    cheatsOpen = false;
    syncOverlays();
    render();
  }

  function toggleHelp(on) {
    helpOpen = on === undefined ? !helpOpen : Boolean(on);
    if (helpOpen) cheatsOpen = false;
    syncOverlays();
  }

  function togglePause(on) {
    paused = on === undefined ? !paused : Boolean(on);
    syncOverlays();
  }

  function toggleCheats(on) {
    if (online) return;
    cheatsOpen = on === undefined ? !cheatsOpen : Boolean(on);
    if (cheatsOpen) helpOpen = false;
    syncOverlays();
  }

  function syncOverlays() {
    const modal = helpOpen || cheatsOpen;
    if (ov.help) ov.help.hidden = !helpOpen;
    if (ov.cheat) ov.cheat.hidden = !cheatsOpen || helpOpen;
    if (ov.pause) ov.pause.hidden = !paused || modal;
    if (ov.over) ov.over.hidden = !state || state.status === "playing" || modal || paused;
    const pauseBtn = $('[data-ui-action="pause"]');
    if (pauseBtn) {
      const label = pauseBtn.querySelector(".gui-btn-label");
      if (label) label.textContent = paused ? "Resume" : "Pause";
      pauseBtn.classList.toggle("on", paused);
    }
    const cheatBtn = $('[data-ui-action="cheats"]');
    if (cheatBtn) cheatBtn.hidden = online;
    if (resetBtn) resetBtn.hidden = !state || state.status === "playing";
  }

  function renderResult() {
    if (!state) return;
    const won = state.status === "won";
    const lvl = state.levelNum;
    if (ovTitle) ovTitle.textContent = won ? `Level ${lvl} selesai!` : `Level ${lvl} gagal`;
    if (ovReason) ovReason.textContent = state.reason || "";
    const tol = Math.max(10, state.level.platformHalfWidth || 50);
    const err = Math.round(state.distance - state.targetDistance);
    const rows = [
      ["Target", fmtRp(state.level.targetMoney)],
      ["Hasil", fmtRp(state.money)],
      ["Selisih peron", `${err >= 0 ? "+" : ""}${err} m (toleransi ±${tol})`],
      ["Waktu", fmtClock(state.time) + (state.timeLimit ? ` / ${fmtClock(state.timeLimit)}` : "")],
    ];
    if (state.earnings) {
      const e = state.earnings;
      rows.push(["Rincian", `tarif ${fmtRp(e.fare)} + tepat ${fmtRp(e.accBonus)} + waktu ${fmtRp(e.punctual)} - biaya ${fmtRp(e.cost)}`]);
    }
    if (botPar) rows.push(["Par bot", fmtRp(botPar.money)]);
    if (ovStats) {
      ovStats.innerHTML = rows
        .map(([label, value]) => `<div class="gui-stat-box"><u>${label}</u><b>${value}</b></div>`)
        .join("");
    }
    if (ovLevelNote) {
      if (won && lvl === MAX_PREDEFINED) ovLevelNote.textContent = "Level 100 selesai! Mode endless terbuka dari level 101+.";
      else if (won && lvl > MAX_PREDEFINED) ovLevelNote.textContent = "Level endless selesai. Progres tersimpan dan level berikutnya terbuka.";
      else if (won) ovLevelNote.textContent = "Progres campaign tersimpan. Level berikutnya terbuka.";
      else ovLevelNote.textContent = "Ulangi level ini untuk membuka level berikutnya.";
    }
    if (ovOverNote) {
      ovOverNote.textContent = online
        ? "Mode online"
        : state.cheated
          ? "Cheat aktif - progres tidak disimpan"
          : "Progres campaign tersimpan lokal";
    }
    if (nextBtn) {
      nextBtn.hidden = !won || online;
      nextBtn.textContent = lvl >= MAX_PREDEFINED ? "Next endless" : "Next level";
    }
  }

  /** Proyeksi saldo akhir bila berhenti sekarang (tarif + ketepatan + waktu - biaya). */
  function projectedBalance() {
    if (!state) return 0;
    const ev = eventProfile(state.level.modifiers?.eventBias || 0);
    const tol = Math.max(10, state.level.platformHalfWidth || 50);
    const incomeMul = state.level.modifiers?.incomeMul || 1;
    const fare = Math.round((ECONOMY.fareBase + state.level.distance * ECONOMY.farePerM) * incomeMul * ev.bonusMul);
    const accuracy = Math.max(0, 1 - Math.abs(state.distance - state.targetDistance) / tol);
    const accBonus = Math.round(ECONOMY.accuracyMax * accuracy * incomeMul);
    const punctual = state.timeLimit > 0
      ? Math.max(0, Math.round((state.timeLimit - state.time) * ECONOMY.punctualPerSec * incomeMul))
      : 0;
    return Math.round(state.startMoney + fare + accBonus + punctual - operatingCost(state.time, state.distance, state.level));
  }

  function renderHud() {
    const lv = state?.levelNum ?? levelNum;
    ui.setChip("level", online ? "ONLINE" : lv > MAX_PREDEFINED ? `${lv}+` : String(lv));
    ui.setChip("money", online ? "" : fmtRp(state && state.status === "playing" ? projectedBalance() : (state?.money ?? 0)), { hidden: online });
    ui.setChip("target", online ? "" : fmtRp(state?.level?.targetMoney ?? 0), { hidden: online });
    const timeText = !state
      ? "--:--"
      : state.timeLimit > 0
        ? fmtClock(Math.max(0, state.timeLimit - state.time))
        : fmtClock(state.time);
    ui.setChip("time", timeText);
    ui.setChip("speed", `${Math.round(state?.speed || 0)} km/h`);
    ui.setChip("distance", `${Math.max(0, Math.round((state?.targetDistance || 0) - (state?.distance || 0)))} m`);
    ui.setChip("weather", eventProfile(state?.level?.modifiers?.eventBias || 0).label);
  }

  function renderCanvas() {
    if (!canvas || !ctx || !state) return;
    const width = canvas.width;
    const height = canvas.height;
    const ev = eventProfile(state.level.modifiers?.eventBias || 0);

    // Langit + cuaca
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    if (ev.key === "night") {
      gradient.addColorStop(0, "#0b1026");
      gradient.addColorStop(1, "#1e293b");
    } else if (ev.key === "storm") {
      gradient.addColorStop(0, "#334155");
      gradient.addColorStop(1, "#64748b");
    } else if (ev.key === "rain") {
      gradient.addColorStop(0, "#475569");
      gradient.addColorStop(1, "#94a3b8");
    } else if (ev.key === "fog") {
      gradient.addColorStop(0, "#94a3b8");
      gradient.addColorStop(1, "#cbd5e1");
    } else {
      gradient.addColorStop(0, "#60a5fa");
      gradient.addColorStop(1, "#bfdbfe");
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    if (ev.key === "night") {
      ctx.fillStyle = "rgba(255,255,255,.8)";
      for (let i = 0; i < 42; i++) ctx.fillRect((i * 97) % width, ((i * 53) % 200) + 18, 2, 2);
    }

    // Gunung (parallax)
    ctx.fillStyle = ev.key === "night" ? "#334155" : "#6b7280";
    for (let i = 0; i < 6; i++) {
      const x = (i * 250 - state.distance * 0.1) % (width + 250);
      const drawX = x < -125 ? x + width + 250 : x;
      ctx.beginPath();
      ctx.moveTo(drawX, height);
      ctx.lineTo(drawX + 125, height - 180);
      ctx.lineTo(drawX + 250, height);
      ctx.fill();
    }

    // Tanah + rel
    ctx.fillStyle = ev.key === "night" ? "#14532d" : "#4ade80";
    ctx.fillRect(0, height - 100, width, 100);
    ctx.fillStyle = "#78350f";
    ctx.fillRect(0, height - 80, width, 40);
    ctx.fillStyle = "#92400e";
    const offset = -((state.distance * state.pixelsPerMeter) % 40);
    for (let i = 0; i < width / 40 + 2; i++) ctx.fillRect(i * 40 + offset, height - 80, 12, 40);
    ctx.fillStyle = "#9ca3af";
    ctx.fillRect(0, height - 76, width, 4);
    ctx.fillRect(0, height - 44, width, 4);

    // Stasiun + zona peron (zoom halus saat mendekat agar peron sempit tetap terbaca)
    const trainX = width * 0.2;
    const distToStation = state.targetDistance - state.distance;
    const zoom = clamp(1 - Math.max(0, distToStation) / 900, 0, 1);
    const ppm = state.pixelsPerMeter + (Math.max(state.pixelsPerMeter, 0.5) - state.pixelsPerMeter) * zoom;
    const stationX = trainX + distToStation * ppm;
    if (stationX > -320 && stationX < width + 320) {
      const tol = Math.max(10, state.level.platformHalfWidth || 50);
      const halfPx = Math.max(8, tol * ppm);
      ctx.fillStyle = "#9ca3af";
      ctx.fillRect(stationX - halfPx, height - 100, halfPx * 2, 20);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(stationX - 2, height - 118, 4, 38);
      ctx.fillStyle = "#f87171";
      ctx.fillRect(stationX + halfPx + 12, height - 230, 180, 130);
      ctx.fillStyle = "#991b1b";
      ctx.beginPath();
      ctx.moveTo(stationX + halfPx - 8, height - 230);
      ctx.lineTo(stationX + halfPx + 102, height - 280);
      ctx.lineTo(stationX + halfPx + 212, height - 230);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(stationX + halfPx + 62, height - 210, 80, 40);
      ctx.fillStyle = "#000000";
      ctx.font = "bold 14px Arial";
      ctx.textAlign = "center";
      ctx.fillText("STASIUN", stationX + halfPx + 102, height - 186);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 13px Arial";
      ctx.fillText(`PERON ±${tol} m`, stationX, height - 104);
      ctx.textAlign = "left";
    }

    // Kereta
    const trainY = height - 160;
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(trainX, trainY, 160, 80);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(trainX + 20, trainY - 20, 100, 20);
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(trainX + 10, trainY + 10, 30, 30);
    ctx.fillRect(trainX + 50, trainY + 10, 30, 30);
    ctx.fillRect(trainX + 90, trainY + 10, 30, 30);
    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.arc(trainX + 30, trainY + 80, 20, 0, Math.PI * 2);
    ctx.arc(trainX + 90, trainY + 80, 20, 0, Math.PI * 2);
    ctx.arc(trainX + 140, trainY + 80, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9ca3af";
    ctx.beginPath();
    ctx.arc(trainX + 30, trainY + 80, 8, 0, Math.PI * 2);
    ctx.arc(trainX + 90, trainY + 80, 8, 0, Math.PI * 2);
    ctx.arc(trainX + 140, trainY + 80, 6, 0, Math.PI * 2);
    ctx.fill();

    // Bar progres rute
    const barX = 24;
    const barY = height - 128;
    const barW = Math.min(420, width * 0.45);
    const barH = 8;
    const frac = clamp(state.distance / Math.max(1, state.targetDistance), 0, 1);
    ctx.fillStyle = "rgba(15,23,42,.45)";
    ctx.fillRect(barX - 6, barY - 22, barW + 12, barH + 30);
    ctx.fillStyle = "rgba(255,255,255,.25)";
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(barX, barY, barW * frac, barH);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(barX + barW - 2, barY - 4, 4, barH + 8);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 12px Arial";
    ctx.fillText(`RUTE ${Math.round(frac * 100)}%  ·  ${ev.label}`, barX, barY - 6);

    // Hujan / kabut overlay
    if (ev.key === "rain" || ev.key === "storm") {
      ctx.strokeStyle = "rgba(226,232,240,.55)";
      ctx.lineWidth = 1;
      const shift = (state.time * 420) % 60;
      for (let i = 0; i < 60; i++) {
        const x = (i * 83 + shift * 3) % width;
        const y = (i * 47 + shift * 5) % height;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 18);
        ctx.stroke();
      }
    } else if (ev.key === "fog") {
      ctx.fillStyle = "rgba(226,232,240,.28)";
      ctx.fillRect(0, 0, width, height);
    }
  }

  function render() {
    renderHud();
    renderCanvas();
    syncOverlays();
  }

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    if (dt > 0.1) dt = 0.1;
    const modal = paused || helpOpen || cheatsOpen;
    if (!modal) update(dt);
    render();
    if (online && room.isHost && timestamp - lastPublishTime > 100) {
      room.publishState(state).catch(console.warn);
      lastPublishTime = timestamp;
    }
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  function handleClick(event) {
    const target = event.target;
    const uiBtn = target.closest("[data-ui-action]");
    if (uiBtn) {
      const action = uiBtn.dataset.uiAction;
      if (action === "help") toggleHelp(true);
      else if (action === "help-close") toggleHelp(false);
      else if (action === "cheats") toggleCheats();
      else if (action === "cheat-close") toggleCheats(false);
      else if (action === "pause") togglePause();
      else if (action === "resume") togglePause(false);
      else if (action === "restart") retryLevel();
      else if (action === "exit") onExit();
      return;
    }
    if (target.closest("[data-exit]")) {
      onExit();
      return;
    }
    const cheatBtn = target.closest("[data-cheat]");
    if (cheatBtn) {
      runCheat(cheatBtn.dataset.cheat);
      return;
    }
    if (target.closest("[data-retry]")) {
      retryLevel();
      return;
    }
    if (target.closest("[data-next]")) {
      startLevel((state?.levelNum || levelNum) + 1);
      return;
    }
    const pad = target.closest("[data-pad]");
    if (pad) {
      const key = pad.dataset.pad;
      if (key === "u" || key === "gas") submitAction("gas");
      else if (key === "d" || key === "brake") submitAction("brake");
      return;
    }
    if (target.closest('[data-action="gas"]')) submitAction("gas");
    else if (target.closest('[data-action="brake"]')) submitAction("brake");
    else if (target.closest('[data-action="reset"]')) retryLevel();
  }

  function handleKeydown(event) {
    if (event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
      event.preventDefault();
      submitAction("gas");
    } else if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
      event.preventDefault();
      submitAction("brake");
    } else if (event.key === "r" || event.key === "R") {
      retryLevel();
    } else if (event.key === "h" || event.key === "H") {
      toggleHelp();
    } else if (event.key === "p" || event.key === "P") {
      togglePause();
    } else if (event.key === "Escape") {
      toggleHelp(false);
      toggleCheats(false);
      togglePause(false);
    }
  }

  root.addEventListener("click", handleClick);
  window.addEventListener("keydown", handleKeydown);

  if (online) {
    room.onRoom((nextRoom) => {
      roomData = nextRoom;
      render();
    });
    if (room.isHost) {
      state = getInitialState(level, levelNum);
      render();
      room.onAction((action) => applyAction(action, 1));
      animationFrameId = requestAnimationFrame(gameLoop);
    } else {
      room.onState((nextState) => {
        state = nextState;
        render();
      });
    }
  } else {
    startLevel(levelNum);
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  return {
    destroy() {
      root.removeEventListener("click", handleClick);
      window.removeEventListener("keydown", handleKeydown);
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      root.replaceChildren();
    },
  };
}

mount._test = {
  LEVELS,
  CAMPAIGN_KEY,
  CAMPAIGN_SCHEMA,
  MAX_PREDEFINED,
  ECONOMY,
  eventProfile,
  brakeDistance,
  simulateBot,
  computeEarnings,
  operatingCost,
  precisionScore,
  endlessLevel,
  getLevelDef,
  defaultCampaignProgress,
  loadCampaignProgress,
  saveCampaignProgress,
};
