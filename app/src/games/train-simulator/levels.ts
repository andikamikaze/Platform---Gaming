/*
 * Campaign data for train-simulator. Levels 1-100 are the handcrafted LEVELS
 * table ported verbatim from Gaming/train-simulator.js; 101+ reuses the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_TOTAL,
  DEFAULT_MAX_SPEED,
  type TrainLevelDef,
  clampLevel,
  computeEarnings,
  mulberry32,
  simulateBot,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/train-simulator.js (LEVELS). */
const LEGACY_LEVELS: readonly TrainLevelDef[] = [
  { id: 1, name: "Kereta Pertama", startMoney: 100, targetMoney: 440, timeLimitSec: 158, distance: 1500, maxSpeed: 80, platformHalfWidth: 70, modifiers: { incomeMul: 1, costMul: 0.8, eventBias: 0 }, ai: { skill: 0.5, aggression: 0.35 }, note: "Tutorial: gas, rem, lalu berhenti di tengah peron." },
  { id: 2, name: "Stasiun Kecil", startMoney: 100, targetMoney: 458, timeLimitSec: 163, distance: 1700, maxSpeed: 85, platformHalfWidth: 66, modifiers: { incomeMul: 1, costMul: 0.8, eventBias: 0 }, ai: { skill: 0.52, aggression: 0.38 }, note: "Peron lebar; latih rem bertahap." },
  { id: 3, name: "Pulang Sore", startMoney: 100, targetMoney: 489, timeLimitSec: 172, distance: 1900, maxSpeed: 88, platformHalfWidth: 62, modifiers: { incomeMul: 1.02, costMul: 0.85, eventBias: 0 }, ai: { skill: 0.55, aggression: 0.4 }, note: "Kecepatan naik; jangan lupa rem." },
  { id: 4, name: "Jalur Ganda", startMoney: 120, targetMoney: 520, timeLimitSec: 178, distance: 2100, maxSpeed: 92, platformHalfWidth: 60, modifiers: { incomeMul: 1.02, costMul: 0.9, eventBias: 0 }, ai: { skill: 0.57, aggression: 0.42 }, note: "Rute lebih panjang, waktu masih longgar." },
  { id: 5, name: "Rem Pertama", startMoney: 120, targetMoney: 554, timeLimitSec: 183, distance: 2300, maxSpeed: 95, platformHalfWidth: 58, modifiers: { incomeMul: 1.04, costMul: 0.9, eventBias: 0 }, ai: { skill: 0.6, aggression: 0.44 }, note: "Target uang mulai naik." },
  { id: 6, name: "Hujan Tipis", startMoney: 120, targetMoney: 548, timeLimitSec: 194, distance: 2500, maxSpeed: 95, platformHalfWidth: 56, modifiers: { incomeMul: 1.04, costMul: 0.95, eventBias: 0.32 }, ai: { skill: 0.62, aggression: 0.46 }, note: "Hujan: rem sedikit kurang pakem." },
  { id: 7, name: "Sinyal Pagi", startMoney: 140, targetMoney: 613, timeLimitSec: 197, distance: 2700, maxSpeed: 98, platformHalfWidth: 54, modifiers: { incomeMul: 1.06, costMul: 0.95, eventBias: 0 }, ai: { skill: 0.64, aggression: 0.48 }, note: "Jarak makin jauh; atur kecepatan jelajah." },
  { id: 8, name: "Angin Laut", startMoney: 140, targetMoney: 630, timeLimitSec: 202, distance: 2900, maxSpeed: 100, platformHalfWidth: 52, modifiers: { incomeMul: 1.06, costMul: 1, eventBias: -0.2 }, ai: { skill: 0.66, aggression: 0.5 }, note: "Angin punggung: kereta meluncur lebih jauh." },
  { id: 9, name: "Peron Sempit", startMoney: 140, targetMoney: 650, timeLimitSec: 209, distance: 3100, maxSpeed: 100, platformHalfWidth: 48, modifiers: { incomeMul: 1.08, costMul: 1, eventBias: 0 }, ai: { skill: 0.68, aggression: 0.52 }, note: "Area berhenti lebih sempit." },
  { id: 10, name: "Ujian Rute 1", startMoney: 160, targetMoney: 673, timeLimitSec: 208, distance: 3300, maxSpeed: 104, platformHalfWidth: 50, modifiers: { incomeMul: 1.08, costMul: 1.05, eventBias: 0.12 }, ai: { skill: 0.7, aggression: 0.54 }, note: "Ujian pertama: target uang lebih serius." },
  { id: 11, name: "Rute Lokal", startMoney: 160, targetMoney: 702, timeLimitSec: 213, distance: 3400, maxSpeed: 104, platformHalfWidth: 50, modifiers: { incomeMul: 1.1, costMul: 1.05, eventBias: 0 }, ai: { skill: 0.71, aggression: 0.55 }, note: "Rute harian dengan target stabil." },
  { id: 12, name: "Pasar Pagi", startMoney: 160, targetMoney: 709, timeLimitSec: 214, distance: 3500, maxSpeed: 105, platformHalfWidth: 49, modifiers: { incomeMul: 1.1, costMul: 1.05, eventBias: 0.1 }, ai: { skill: 0.72, aggression: 0.56 }, note: "Penumpang ramai: jaga ketepatan." },
  { id: 13, name: "Tikungan Sungai", startMoney: 170, targetMoney: 736, timeLimitSec: 217, distance: 3600, maxSpeed: 105, platformHalfWidth: 48, modifiers: { incomeMul: 1.1, costMul: 1.08, eventBias: -0.12 }, ai: { skill: 0.73, aggression: 0.57 }, note: "Angin ringan membantu pengereman." },
  { id: 14, name: "Gerbong Penuh", startMoney: 170, targetMoney: 741, timeLimitSec: 219, distance: 3700, maxSpeed: 106, platformHalfWidth: 47, modifiers: { incomeMul: 1.12, costMul: 1.08, eventBias: 0.2 }, ai: { skill: 0.74, aggression: 0.58 }, note: "Beban penuh: jangan terlambat." },
  { id: 15, name: "Kabut Stasiun", startMoney: 170, targetMoney: 744, timeLimitSec: 222, distance: 3800, maxSpeed: 106, platformHalfWidth: 46, modifiers: { incomeMul: 1.12, costMul: 1.1, eventBias: 0.15 }, ai: { skill: 0.75, aggression: 0.59 }, note: "Kabut tipis menutup peron." },
  { id: 16, name: "Jembatan Tua", startMoney: 180, targetMoney: 776, timeLimitSec: 222, distance: 3900, maxSpeed: 107, platformHalfWidth: 45, modifiers: { incomeMul: 1.12, costMul: 1.1, eventBias: 0 }, ai: { skill: 0.76, aggression: 0.6 }, note: "Jembatan panjang: rem lebih awal." },
  { id: 17, name: "Langsir Kanan", startMoney: 180, targetMoney: 814, timeLimitSec: 225, distance: 4000, maxSpeed: 107, platformHalfWidth: 44, modifiers: { incomeMul: 1.14, costMul: 1.12, eventBias: 0 }, ai: { skill: 0.77, aggression: 0.61 }, note: "Peron bergeser; baca jarak HUD." },
  { id: 18, name: "Sinyal Kuning", startMoney: 180, targetMoney: 798, timeLimitSec: 226, distance: 4100, maxSpeed: 108, platformHalfWidth: 44, modifiers: { incomeMul: 1.14, costMul: 1.12, eventBias: 0.25 }, ai: { skill: 0.78, aggression: 0.62 }, note: "Kabut tipis: andalkan jarak di HUD." },
  { id: 19, name: "Terlambat Sedikit", startMoney: 190, targetMoney: 814, timeLimitSec: 228, distance: 4200, maxSpeed: 108, platformHalfWidth: 43, modifiers: { incomeMul: 1.14, costMul: 1.15, eventBias: 0.1 }, ai: { skill: 0.79, aggression: 0.63 }, note: "Biaya operasional naik: jangan buang waktu." },
  { id: 20, name: "Ujian Rute 2", startMoney: 190, targetMoney: 854, timeLimitSec: 227, distance: 4300, maxSpeed: 110, platformHalfWidth: 44, modifiers: { incomeMul: 1.16, costMul: 1.15, eventBias: -0.15 }, ai: { skill: 0.8, aggression: 0.64 }, note: "Ujian tengah: target dan waktu seimbang." },
  { id: 21, name: "Stasiun Kota", startMoney: 190, targetMoney: 852, timeLimitSec: 229, distance: 4400, maxSpeed: 110, platformHalfWidth: 43, modifiers: { incomeMul: 1.16, costMul: 1.15, eventBias: 0 }, ai: { skill: 0.8, aggression: 0.65 }, note: "Jalur kota padat." },
  { id: 22, name: "Jam Sibuk", startMoney: 200, targetMoney: 856, timeLimitSec: 233, distance: 4500, maxSpeed: 110, platformHalfWidth: 42, modifiers: { incomeMul: 1.16, costMul: 1.18, eventBias: 0.2 }, ai: { skill: 0.81, aggression: 0.66 }, note: "Waktu sibuk: biaya per detik naik." },
  { id: 23, name: "Hujan Deras", startMoney: 200, targetMoney: 863, timeLimitSec: 235, distance: 4600, maxSpeed: 110, platformHalfWidth: 42, modifiers: { incomeMul: 1.18, costMul: 1.18, eventBias: 0.45 }, ai: { skill: 0.82, aggression: 0.67 }, note: "Rem basah: berhenti lebih awal." },
  { id: 24, name: "Rel Basah", startMoney: 200, targetMoney: 876, timeLimitSec: 235, distance: 4700, maxSpeed: 111, platformHalfWidth: 41, modifiers: { incomeMul: 1.18, costMul: 1.2, eventBias: 0.38 }, ai: { skill: 0.82, aggression: 0.68 }, note: "Traksi turun di rel basah." },
  { id: 25, name: "Peron Melengkung", startMoney: 210, targetMoney: 912, timeLimitSec: 238, distance: 4800, maxSpeed: 111, platformHalfWidth: 40, modifiers: { incomeMul: 1.18, costMul: 1.2, eventBias: 0 }, ai: { skill: 0.83, aggression: 0.69 }, note: "Toleransi 40 m." },
  { id: 26, name: "Angin Kencang", startMoney: 210, targetMoney: 970, timeLimitSec: 238, distance: 4900, maxSpeed: 112, platformHalfWidth: 40, modifiers: { incomeMul: 1.2, costMul: 1.2, eventBias: -0.5 }, ai: { skill: 0.84, aggression: 0.7 }, note: "Angin kencang: kereta sulit melambat." },
  { id: 27, name: "Malam Panjang", startMoney: 210, targetMoney: 996, timeLimitSec: 240, distance: 5000, maxSpeed: 112, platformHalfWidth: 39, modifiers: { incomeMul: 1.2, costMul: 1.22, eventBias: -0.75 }, ai: { skill: 0.84, aggression: 0.71 }, note: "Malam: bonus pendapatan lebih tinggi." },
  { id: 28, name: "Lampu Depot", startMoney: 220, targetMoney: 923, timeLimitSec: 241, distance: 5100, maxSpeed: 112, platformHalfWidth: 39, modifiers: { incomeMul: 1.2, costMul: 1.22, eventBias: 0.1 }, ai: { skill: 0.85, aggression: 0.72 }, note: "Depot sempit di ujung jalur." },
  { id: 29, name: "Rel Bergelombang", startMoney: 220, targetMoney: 944, timeLimitSec: 241, distance: 5200, maxSpeed: 113, platformHalfWidth: 38, modifiers: { incomeMul: 1.22, costMul: 1.25, eventBias: 0.3 }, ai: { skill: 0.86, aggression: 0.73 }, note: "Guncangan membuat kecepatan sulit stabil." },
  { id: 30, name: "Ujian Rute 3", startMoney: 220, targetMoney: 926, timeLimitSec: 242, distance: 5300, maxSpeed: 113, platformHalfWidth: 39, modifiers: { incomeMul: 1.22, costMul: 1.25, eventBias: 0.5 }, ai: { skill: 0.86, aggression: 0.74 }, note: "Hujan pertama: rem 12% lebih lemah." },
  { id: 31, name: "Stasiun Pegunungan", startMoney: 230, targetMoney: 990, timeLimitSec: 244, distance: 5300, maxSpeed: 113, platformHalfWidth: 38, modifiers: { incomeMul: 1.22, costMul: 1.25, eventBias: -0.2 }, ai: { skill: 0.87, aggression: 0.74 }, note: "Turunan gunung: kereta lebih cepat." },
  { id: 32, name: "Terowongan Panjang", startMoney: 230, targetMoney: 1011, timeLimitSec: 243, distance: 5400, maxSpeed: 114, platformHalfWidth: 38, modifiers: { incomeMul: 1.24, costMul: 1.28, eventBias: 0 }, ai: { skill: 0.87, aggression: 0.75 }, note: "Terowongan: fokus ke jarak." },
  { id: 33, name: "Hujan Badai", startMoney: 230, targetMoney: 889, timeLimitSec: 245, distance: 5450, maxSpeed: 114, platformHalfWidth: 37, modifiers: { incomeMul: 1.24, costMul: 1.28, eventBias: 0.7 }, ai: { skill: 0.88, aggression: 0.76 }, note: "Badai penuh: rem paling lemah." },
  { id: 34, name: "Sinyal Rusak", startMoney: 240, targetMoney: 979, timeLimitSec: 244, distance: 5500, maxSpeed: 114, platformHalfWidth: 37, modifiers: { incomeMul: 1.24, costMul: 1.3, eventBias: 0.2 }, ai: { skill: 0.88, aggression: 0.76 }, note: "Biaya tinggi: efisiensi penting." },
  { id: 35, name: "Jalur Tunggal", startMoney: 240, targetMoney: 1043, timeLimitSec: 243, distance: 5550, maxSpeed: 115, platformHalfWidth: 36, modifiers: { incomeMul: 1.26, costMul: 1.3, eventBias: 0 }, ai: { skill: 0.89, aggression: 0.77 }, note: "Tidak ada ruang untuk salah." },
  { id: 36, name: "Pemberhentian Kilat", startMoney: 240, targetMoney: 1077, timeLimitSec: 243, distance: 5600, maxSpeed: 115, platformHalfWidth: 36, modifiers: { incomeMul: 1.26, costMul: 1.32, eventBias: -0.35 }, ai: { skill: 0.89, aggression: 0.77 }, note: "Angin punggung kencang: mulai rem lebih awal." },
  { id: 37, name: "Stasiun Lama", startMoney: 250, targetMoney: 985, timeLimitSec: 244, distance: 5650, maxSpeed: 115, platformHalfWidth: 35, modifiers: { incomeMul: 1.26, costMul: 1.32, eventBias: 0.1 }, ai: { skill: 0.9, aggression: 0.78 }, note: "Peron tua yang sempit." },
  { id: 38, name: "Hujan Senja", startMoney: 250, targetMoney: 1003, timeLimitSec: 242, distance: 5700, maxSpeed: 116, platformHalfWidth: 35, modifiers: { incomeMul: 1.28, costMul: 1.34, eventBias: 0.55 }, ai: { skill: 0.9, aggression: 0.78 }, note: "Hujan dan biaya tinggi: kombinasi sulit." },
  { id: 39, name: "Rel Menanjak", startMoney: 250, targetMoney: 1057, timeLimitSec: 243, distance: 5750, maxSpeed: 116, platformHalfWidth: 35, modifiers: { incomeMul: 1.28, costMul: 1.34, eventBias: -0.1 }, ai: { skill: 0.91, aggression: 0.79 }, note: "Tanjakkan membuat rem terasa beda." },
  { id: 40, name: "Ujian Paruh Jalan", startMoney: 260, targetMoney: 1025, timeLimitSec: 244, distance: 5800, maxSpeed: 116, platformHalfWidth: 36, modifiers: { incomeMul: 1.28, costMul: 1.35, eventBias: 0.15 }, ai: { skill: 0.91, aggression: 0.8 }, note: "Level 40: separuh campaign." },
  { id: 41, name: "Ekspres Pagi", startMoney: 260, targetMoney: 1056, timeLimitSec: 246, distance: 5850, maxSpeed: 116, platformHalfWidth: 35, modifiers: { incomeMul: 1.3, costMul: 1.35, eventBias: 0 }, ai: { skill: 0.91, aggression: 0.8 }, note: "Ekspres: jarak tempuh tinggi." },
  { id: 42, name: "Ekspres Sore", startMoney: 260, targetMoney: 1063, timeLimitSec: 243, distance: 5900, maxSpeed: 117, platformHalfWidth: 34, modifiers: { incomeMul: 1.3, costMul: 1.36, eventBias: 0.2 }, ai: { skill: 0.92, aggression: 0.81 }, note: "Target uang naik." },
  { id: 43, name: "Rel Baja", startMoney: 270, targetMoney: 1126, timeLimitSec: 245, distance: 5950, maxSpeed: 117, platformHalfWidth: 34, modifiers: { incomeMul: 1.3, costMul: 1.36, eventBias: -0.25 }, ai: { skill: 0.92, aggression: 0.81 }, note: "Angin samping di jalur terbuka." },
  { id: 44, name: "Hujan Es", startMoney: 270, targetMoney: 973, timeLimitSec: 246, distance: 6000, maxSpeed: 117, platformHalfWidth: 34, modifiers: { incomeMul: 1.32, costMul: 1.38, eventBias: 0.65 }, ai: { skill: 0.92, aggression: 0.82 }, note: "Hujan es: rem tidak responsif." },
  { id: 45, name: "Lampu Merah", startMoney: 270, targetMoney: 1101, timeLimitSec: 246, distance: 6050, maxSpeed: 117, platformHalfWidth: 33, modifiers: { incomeMul: 1.32, costMul: 1.38, eventBias: 0.2 }, ai: { skill: 0.93, aggression: 0.82 }, note: "Biaya operasional tinggi." },
  { id: 46, name: "Jembatan Baja", startMoney: 280, targetMoney: 1094, timeLimitSec: 245, distance: 6100, maxSpeed: 118, platformHalfWidth: 33, modifiers: { incomeMul: 1.32, costMul: 1.4, eventBias: 0 }, ai: { skill: 0.93, aggression: 0.83 }, note: "Jembatan panjang tanpa peron lebar." },
  { id: 47, name: "Stasiun Bawah Tanah", startMoney: 280, targetMoney: 1112, timeLimitSec: 247, distance: 6150, maxSpeed: 118, platformHalfWidth: 33, modifiers: { incomeMul: 1.34, costMul: 1.4, eventBias: 0.1 }, ai: { skill: 0.93, aggression: 0.83 }, note: "Ruang berhenti sempit." },
  { id: 48, name: "Malam Berbintang", startMoney: 280, targetMoney: 1167, timeLimitSec: 245, distance: 6200, maxSpeed: 118, platformHalfWidth: 32, modifiers: { incomeMul: 1.34, costMul: 1.42, eventBias: -0.8 }, ai: { skill: 0.94, aggression: 0.84 }, note: "Malam cerah: bonus tinggi." },
  { id: 49, name: "Kabut Tebal", startMoney: 290, targetMoney: 1093, timeLimitSec: 247, distance: 6250, maxSpeed: 118, platformHalfWidth: 32, modifiers: { incomeMul: 1.34, costMul: 1.42, eventBias: 0.15 }, ai: { skill: 0.94, aggression: 0.84 }, note: "Kabut tebal: andalkan HUD." },
  { id: 50, name: "Setengah Abad", startMoney: 290, targetMoney: 1101, timeLimitSec: 248, distance: 6300, maxSpeed: 118, platformHalfWidth: 33, modifiers: { incomeMul: 1.36, costMul: 1.45, eventBias: 0.3 }, ai: { skill: 0.94, aggression: 0.85 }, note: "Level 50: ujian setengah campaign." },
  { id: 51, name: "Rute Hujan", startMoney: 290, targetMoney: 1052, timeLimitSec: 250, distance: 6350, maxSpeed: 118, platformHalfWidth: 32, modifiers: { incomeMul: 1.34, costMul: 1.45, eventBias: 0.4 }, ai: { skill: 0.94, aggression: 0.85 }, note: "Hujan panjang dan biaya tinggi." },
  { id: 52, name: "Stasiun Hantu", startMoney: 300, targetMoney: 1125, timeLimitSec: 250, distance: 6400, maxSpeed: 119, platformHalfWidth: 32, modifiers: { incomeMul: 1.34, costMul: 1.46, eventBias: 0.2 }, ai: { skill: 0.95, aggression: 0.85 }, note: "Peron sepi dan sempit." },
  { id: 53, name: "Rel Licin", startMoney: 300, targetMoney: 1093, timeLimitSec: 249, distance: 6450, maxSpeed: 119, platformHalfWidth: 32, modifiers: { incomeMul: 1.34, costMul: 1.48, eventBias: 0.55 }, ai: { skill: 0.95, aggression: 0.86 }, note: "Rel licin: rem 12% lebih lemah." },
  { id: 54, name: "Angin Badai", startMoney: 300, targetMoney: 986, timeLimitSec: 251, distance: 6500, maxSpeed: 119, platformHalfWidth: 31, modifiers: { incomeMul: 1.36, costMul: 1.48, eventBias: 0.75 }, ai: { skill: 0.95, aggression: 0.86 }, note: "Badai penuh." },
  { id: 55, name: "Terowongan Gelap", startMoney: 310, targetMoney: 1127, timeLimitSec: 251, distance: 6550, maxSpeed: 119, platformHalfWidth: 31, modifiers: { incomeMul: 1.36, costMul: 1.5, eventBias: 0.1 }, ai: { skill: 0.95, aggression: 0.87 }, note: "Biaya tinggi: setiap detik berarti." },
  { id: 56, name: "Stasiun Terakhir", startMoney: 310, targetMoney: 1205, timeLimitSec: 251, distance: 6600, maxSpeed: 120, platformHalfWidth: 31, modifiers: { incomeMul: 1.36, costMul: 1.5, eventBias: -0.3 }, ai: { skill: 0.96, aggression: 0.87 }, note: "Peron sangat sempit." },
  { id: 57, name: "Malam Badai", startMoney: 310, targetMoney: 1074, timeLimitSec: 250, distance: 6650, maxSpeed: 120, platformHalfWidth: 31, modifiers: { incomeMul: 1.38, costMul: 1.52, eventBias: 0.68 }, ai: { skill: 0.96, aggression: 0.88 }, note: "Malam badai terburuk." },
  { id: 58, name: "Rel Retak", startMoney: 320, targetMoney: 1136, timeLimitSec: 251, distance: 6700, maxSpeed: 120, platformHalfWidth: 31, modifiers: { incomeMul: 1.38, costMul: 1.52, eventBias: 0.3 }, ai: { skill: 0.96, aggression: 0.88 }, note: "Hati-hati di akhir jalur." },
  { id: 59, name: "Sinyal Terakhir", startMoney: 320, targetMoney: 1165, timeLimitSec: 252, distance: 6750, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.38, costMul: 1.54, eventBias: 0.2 }, ai: { skill: 0.96, aggression: 0.89 }, note: "Toleransi 30 m." },
  { id: 60, name: "Gerbang Utara", startMoney: 320, targetMoney: 1153, timeLimitSec: 254, distance: 6800, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.4, costMul: 1.55, eventBias: 0.5 }, ai: { skill: 0.96, aggression: 0.89 }, note: "Level 60: gerbang utara." },
  { id: 61, name: "Jalur Pegunungan", startMoney: 330, targetMoney: 1270, timeLimitSec: 254, distance: 6800, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.4, costMul: 1.55, eventBias: -0.4 }, ai: { skill: 0.97, aggression: 0.89 }, note: "Turunan panjang." },
  { id: 62, name: "Jembatan Gantung", startMoney: 330, targetMoney: 1167, timeLimitSec: 252, distance: 6850, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.4, costMul: 1.56, eventBias: 0.35 }, ai: { skill: 0.97, aggression: 0.9 }, note: "Jembatan sempit." },
  { id: 63, name: "Hujan Tropis", startMoney: 330, targetMoney: 1189, timeLimitSec: 254, distance: 6900, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.4, costMul: 1.56, eventBias: 0.6 }, ai: { skill: 0.97, aggression: 0.9 }, note: "Hujan tropis lebat." },
  { id: 64, name: "Kota Tua", startMoney: 340, targetMoney: 1233, timeLimitSec: 256, distance: 6950, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.42, costMul: 1.58, eventBias: 0.1 }, ai: { skill: 0.97, aggression: 0.9 }, note: "Bangunan tua di sisi rel." },
  { id: 65, name: "Peron Emas", startMoney: 340, targetMoney: 1259, timeLimitSec: 256, distance: 7000, maxSpeed: 120, platformHalfWidth: 30, modifiers: { incomeMul: 1.42, costMul: 1.58, eventBias: -0.2 }, ai: { skill: 0.97, aggression: 0.91 }, note: "Peron emas: target tinggi." },
  { id: 66, name: "Badai Tropis", startMoney: 340, targetMoney: 1113, timeLimitSec: 256, distance: 7050, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.42, costMul: 1.6, eventBias: 0.8 }, ai: { skill: 0.98, aggression: 0.91 }, note: "Badai tropis." },
  { id: 67, name: "Malam Tanpa Lampu", startMoney: 350, targetMoney: 1195, timeLimitSec: 257, distance: 7100, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.44, costMul: 1.6, eventBias: 0.2 }, ai: { skill: 0.98, aggression: 0.92 }, note: "Lampu redup." },
  { id: 68, name: "Rel Berkarat", startMoney: 350, targetMoney: 1230, timeLimitSec: 258, distance: 7150, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.44, costMul: 1.62, eventBias: 0.4 }, ai: { skill: 0.98, aggression: 0.92 }, note: "Rel berkarat." },
  { id: 69, name: "Stasiun Puncak", startMoney: 350, targetMoney: 1314, timeLimitSec: 260, distance: 7200, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.44, costMul: 1.62, eventBias: -0.5 }, ai: { skill: 0.98, aggression: 0.92 }, note: "Puncak gunung." },
  { id: 70, name: "Ujian 70", startMoney: 360, targetMoney: 1223, timeLimitSec: 261, distance: 7250, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.46, costMul: 1.64, eventBias: 0.3 }, ai: { skill: 0.98, aggression: 0.93 }, note: "Level 70: ujian berat." },
  { id: 71, name: "Lereng Curam", startMoney: 360, targetMoney: 1256, timeLimitSec: 261, distance: 7250, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.46, costMul: 1.64, eventBias: 0.1 }, ai: { skill: 0.98, aggression: 0.93 }, note: "Lereng curam." },
  { id: 72, name: "Hutan Gelap", startMoney: 360, targetMoney: 1255, timeLimitSec: 260, distance: 7300, maxSpeed: 120, platformHalfWidth: 29, modifiers: { incomeMul: 1.46, costMul: 1.66, eventBias: 0.2 }, ai: { skill: 0.98, aggression: 0.93 }, note: "Hutan gelap." },
  { id: 73, name: "Embun Pagi", startMoney: 370, targetMoney: 1388, timeLimitSec: 260, distance: 7350, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.48, costMul: 1.66, eventBias: -0.3 }, ai: { skill: 0.98, aggression: 0.94 }, note: "Embun: rel licin." },
  { id: 74, name: "Terowongan Sempit", startMoney: 370, targetMoney: 1275, timeLimitSec: 262, distance: 7400, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.48, costMul: 1.68, eventBias: 0.3 }, ai: { skill: 0.98, aggression: 0.94 }, note: "Terowongan sempit." },
  { id: 75, name: "Stasiun Pelabuhan", startMoney: 370, targetMoney: 1266, timeLimitSec: 264, distance: 7450, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.48, costMul: 1.68, eventBias: 0.1 }, ai: { skill: 0.99, aggression: 0.94 }, note: "Pelabuhan sibuk." },
  { id: 76, name: "Hujan Badai Besar", startMoney: 380, targetMoney: 1222, timeLimitSec: 265, distance: 7500, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.5, costMul: 1.7, eventBias: 0.85 }, ai: { skill: 0.99, aggression: 0.95 }, note: "Badai besar." },
  { id: 77, name: "Jalur Berkelok", startMoney: 380, targetMoney: 1311, timeLimitSec: 264, distance: 7550, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.5, costMul: 1.7, eventBias: 0.2 }, ai: { skill: 0.99, aggression: 0.95 }, note: "Jalur berkelok." },
  { id: 78, name: "Malam Kelam", startMoney: 380, targetMoney: 1277, timeLimitSec: 266, distance: 7600, maxSpeed: 120, platformHalfWidth: 28, modifiers: { incomeMul: 1.5, costMul: 1.72, eventBias: 0.4 }, ai: { skill: 0.99, aggression: 0.95 }, note: "Malam kelam." },
  { id: 79, name: "Rel Terjal", startMoney: 390, targetMoney: 1359, timeLimitSec: 266, distance: 7650, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.52, costMul: 1.72, eventBias: -0.2 }, ai: { skill: 0.99, aggression: 0.96 }, note: "Rel terjal." },
  { id: 80, name: "Gerbang Selatan", startMoney: 390, targetMoney: 1307, timeLimitSec: 268, distance: 7700, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.52, costMul: 1.74, eventBias: 0.5 }, ai: { skill: 0.99, aggression: 0.96 }, note: "Level 80: gerbang selatan." },
  { id: 81, name: "Ngarai Dalam", startMoney: 390, targetMoney: 1334, timeLimitSec: 268, distance: 7700, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.52, costMul: 1.74, eventBias: 0.2 }, ai: { skill: 0.99, aggression: 0.96 }, note: "Ngarai dalam." },
  { id: 82, name: "Jembatan Api", startMoney: 400, targetMoney: 1284, timeLimitSec: 270, distance: 7750, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.54, costMul: 1.76, eventBias: 0.6 }, ai: { skill: 0.99, aggression: 0.96 }, note: "Jembatan panas." },
  { id: 83, name: "Banjir Rel", startMoney: 400, targetMoney: 1329, timeLimitSec: 267, distance: 7800, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.54, costMul: 1.76, eventBias: 0.6 }, ai: { skill: 0.99, aggression: 0.97 }, note: "Air di rel." },
  { id: 84, name: "Tanah Longsor", startMoney: 410, targetMoney: 1283, timeLimitSec: 269, distance: 7850, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.54, costMul: 1.78, eventBias: 0.4 }, ai: { skill: 0.99, aggression: 0.97 }, note: "Jalur sempit." },
  { id: 85, name: "Stasiun Megah", startMoney: 410, targetMoney: 1415, timeLimitSec: 271, distance: 7900, maxSpeed: 120, platformHalfWidth: 27, modifiers: { incomeMul: 1.56, costMul: 1.78, eventBias: -0.1 }, ai: { skill: 0.99, aggression: 0.97 }, note: "Stasiun megah." },
  { id: 86, name: "Rel Ganda Cepat", startMoney: 410, targetMoney: 1349, timeLimitSec: 271, distance: 7950, maxSpeed: 120, platformHalfWidth: 26, modifiers: { incomeMul: 1.56, costMul: 1.8, eventBias: 0.2 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Rel ganda cepat." },
  { id: 87, name: "Badai Malam", startMoney: 420, targetMoney: 1156, timeLimitSec: 274, distance: 8000, maxSpeed: 120, platformHalfWidth: 26, modifiers: { incomeMul: 1.56, costMul: 1.8, eventBias: 0.8 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Badai malam." },
  { id: 88, name: "Puncak Terakhir", startMoney: 420, targetMoney: 1342, timeLimitSec: 272, distance: 8050, maxSpeed: 120, platformHalfWidth: 26, modifiers: { incomeMul: 1.58, costMul: 1.82, eventBias: 0.3 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Puncak terakhir." },
  { id: 89, name: "Peron Sempit Sekali", startMoney: 420, targetMoney: 1422, timeLimitSec: 274, distance: 8100, maxSpeed: 120, platformHalfWidth: 26, modifiers: { incomeMul: 1.58, costMul: 1.82, eventBias: -0.2 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Peron sangat sempit." },
  { id: 90, name: "Ujian 90", startMoney: 430, targetMoney: 1373, timeLimitSec: 276, distance: 8150, maxSpeed: 120, platformHalfWidth: 26, modifiers: { incomeMul: 1.58, costMul: 1.84, eventBias: 0.4 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Level 90." },
  { id: 91, name: "Jalur Terakhir", startMoney: 430, targetMoney: 1436, timeLimitSec: 275, distance: 8150, maxSpeed: 120, platformHalfWidth: 25, modifiers: { incomeMul: 1.6, costMul: 1.84, eventBias: 0.2 }, ai: { skill: 0.99, aggression: 0.98 }, note: "Jalur terakhir." },
  { id: 92, name: "Stasiun Induk", startMoney: 430, targetMoney: 1422, timeLimitSec: 276, distance: 8200, maxSpeed: 120, platformHalfWidth: 25, modifiers: { incomeMul: 1.6, costMul: 1.86, eventBias: 0.5 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Stasiun induk." },
  { id: 93, name: "Hujan Tanpa Henti", startMoney: 440, targetMoney: 1302, timeLimitSec: 278, distance: 8250, maxSpeed: 120, platformHalfWidth: 25, modifiers: { incomeMul: 1.6, costMul: 1.86, eventBias: 0.7 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Hujan tanpa henti." },
  { id: 94, name: "Rel Maut", startMoney: 440, targetMoney: 1369, timeLimitSec: 277, distance: 8300, maxSpeed: 120, platformHalfWidth: 25, modifiers: { incomeMul: 1.62, costMul: 1.88, eventBias: 0.3 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Rel maut." },
  { id: 95, name: "Hujan Terakhir", startMoney: 440, targetMoney: 1404, timeLimitSec: 278, distance: 8350, maxSpeed: 120, platformHalfWidth: 25, modifiers: { incomeMul: 1.62, costMul: 1.88, eventBias: 0.4 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Hujan terakhir sebelum puncak." },
  { id: 96, name: "Badai Final", startMoney: 450, targetMoney: 1269, timeLimitSec: 280, distance: 8400, maxSpeed: 120, platformHalfWidth: 24, modifiers: { incomeMul: 1.62, costMul: 1.9, eventBias: 0.9 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Badai final." },
  { id: 97, name: "Gerbang Legenda", startMoney: 450, targetMoney: 1473, timeLimitSec: 281, distance: 8450, maxSpeed: 120, platformHalfWidth: 24, modifiers: { incomeMul: 1.64, costMul: 1.9, eventBias: 0.2 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Gerbang legenda." },
  { id: 98, name: "Rel Nusantara", startMoney: 450, targetMoney: 1434, timeLimitSec: 283, distance: 8500, maxSpeed: 120, platformHalfWidth: 24, modifiers: { incomeMul: 1.64, costMul: 1.92, eventBias: 0.5 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Rel Nusantara." },
  { id: 99, name: "Penentuan", startMoney: 460, targetMoney: 1502, timeLimitSec: 285, distance: 8550, maxSpeed: 120, platformHalfWidth: 24, modifiers: { incomeMul: 1.66, costMul: 1.92, eventBias: 0.6 }, ai: { skill: 0.99, aggression: 0.99 }, note: "Penentuan." },
  { id: 100, name: "Legenda Rel Nusantara", startMoney: 500, targetMoney: 1421, timeLimitSec: 289, distance: 8700, maxSpeed: 120, platformHalfWidth: 24, modifiers: { incomeMul: 1.7, costMul: 1.95, eventBias: 0.75 }, ai: { skill: 1, aggression: 1 }, note: "Level 100: legenda rel Nusantara." },
];

/* ---------------------- endless generator (101+) ------------------------- */

const ENDLESS_NAMES = [
  "Endless Line",
  "Rute Tanpa Ujung",
  "Rel Malam",
  "Ekspres Abadi",
  "Jalur Badai",
  "Lin Legenda",
] as const;

/**
 * Legacy endlessLevel: deterministic from the level number. The target is
 * derived from the reference bot's earnings so every generated route stays
 * fair, and the time limit keeps a shrinking but positive slack.
 */
export function generateEndlessLevel(levelNum: number): TrainLevelDef {
  const n = Math.max(CAMPAIGN_TOTAL + 1, Math.floor(levelNum) || CAMPAIGN_TOTAL + 1);
  const over = n - CAMPAIGN_TOTAL;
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
  const base: TrainLevelDef = {
    id: n,
    name: `${ENDLESS_NAMES[over % ENDLESS_NAMES.length] ?? "Endless Line"} ${over}`,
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
    Math.min(Math.floor(earn.money * 0.72), Math.round(startMoney + 0.65 * Math.max(0, earn.money - startMoney))),
  );
  return { ...base, timeLimitSec, targetMoney };
}

/** Legacy getLevelDef: static 1-100, generated 101+, clamped to 1..9999. */
export function getLevelDef(levelNum: number): TrainLevelDef {
  const n = clampLevel(levelNum);
  if (n <= CAMPAIGN_TOTAL) {
    const def = LEGACY_LEVELS[n - 1];
    if (def) return def;
  }
  return generateEndlessLevel(n);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

/** "Lv 12/100" for the campaign, "Endless 112" past level 100. */
export function levelLabel(levelNum: number): string {
  const n = clampLevel(levelNum);
  return n <= CAMPAIGN_TOTAL ? `Lv ${n}/${CAMPAIGN_TOTAL}` : `Endless ${n}`;
}

export const trainSimulatorCampaign: LevelCampaign<TrainLevelDef> = {
  gameId: "train-simulator",
  levels: staticLevels("train-simulator", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `train-simulator-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): TrainLevelDef {
  return getLevel(trainSimulatorCampaign, clampLevel(index)).data;
}
